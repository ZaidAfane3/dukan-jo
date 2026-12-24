import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { passwordProblem } from "@/components/safe";
import { answer, checkPassword, currentAccount, guarded, hashPassword, lockSignIns, otherAccount, readJson, sameOrigin, signedOut, tooMany, tooManyFor } from "@/server/auth";
import { db } from "@/server/db";
import { logMerchant } from "@/server/merchantLog";
import { freshSignInCodes } from "@/server/emailVerify";
import { onceByKey } from "@/server/onceKey";

export const dynamic = "force-dynamic";

/* Changes the merchant's password: { current, next }. The current password must match; the new one follows the same
   rule as signing up (passwordProblem). Every other session of the account ends (other browsers and devices must sign
   in again with the new password); this one stays. Every unused forgotten-password code and reset link ends too. Answers "ok", "wrong" (current password), "invalid", "slow-down",
   "other-account" (the page is another account's). Asked again after a lost answer it is "ok" again (onceKey.ts), never
   "wrong" about the password it has just changed itself. */
export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  if (tooMany(req, "account-password", 10, 15)) return answer({ result: "slow-down" }, 429);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  /* (a password reset since: changed now, never the old "ok" about a password that is not his any more) */
  return onceByKey(`account:${a.id}`, req, () => change(req, a), () => isNow(req.clone(), a.id));
});

async function isNow(req: Request, id: string): Promise<boolean> {
  const next = ((await req.json().catch(() => null)) as { next?: unknown } | null)?.next;
  const { rows } = await (await db()).query(`SELECT password_hash FROM accounts WHERE id = $1`, [id]);
  return typeof next === "string" && !!rows[0] && checkPassword(next, rows[0].password_hash);
}

async function change(req: NextRequest, a: { id: string }) {
  /* every check of this account's password inside a session shares one count, from any address */
  if (tooManyFor(`account-password:${a.id}`, 10, 15)) return answer({ result: "slow-down" }, 429);
  const body = await readJson(req, 2_000);
  const current = body?.current;
  const next = body?.next;
  if (typeof current !== "string" || current.length > 1_000 || typeof next !== "string" || passwordProblem(next)) return answer({ result: "invalid" }, 400);

  const pool = await db();
  const { rows } = await pool.query(`SELECT password_hash FROM accounts WHERE id = $1`, [a.id]);
  if (!rows[0] || !(await checkPassword(current, rows[0].password_hash))) return answer({ result: "wrong" }, 400);

  const token = req.cookies.get("bastah-session")?.value ?? "";
  const keep = createHash("sha256").update(token).digest("hex");
  const hash = await hashPassword(next);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await lockSignIns(client, a.id);
    /* only over the password just checked, and while this session still stands: a reset that finished meanwhile (which
       signed this browser out) is never undone by someone who still had the old password */
    const set = await client.query(
      `UPDATE accounts SET password_hash = $2 WHERE id = $1 AND password_hash = $3
          AND EXISTS (SELECT 1 FROM sessions s WHERE s.token_hash = $4 AND s.account_id = $1 AND s.replaced_at IS NULL AND NOT s.pending_totp)`,
      [a.id, hash, rows[0].password_hash, keep],
    );
    if (set.rowCount !== 1) {
      await client.query("ROLLBACK");
      return (await currentAccount(req)) ? answer({ result: "wrong" }, 400) : signedOut(req);
    }
    await client.query(`DELETE FROM sessions WHERE account_id = $1 AND token_hash <> $2`, [a.id, keep]);
    /* a forgotten-password code or reset link asked for before (by him, or by someone who knows his email or mobile) is
       of no use any more: it can't set a password over the one he just chose */
    await client.query(`UPDATE password_resets SET used_at = now() WHERE account_id = $1 AND used_at IS NULL`, [a.id]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
  logMerchant(a.id, "password.change");
  await freshSignInCodes(a.id).catch(() => {});
  return answer({ result: "ok" });
}
