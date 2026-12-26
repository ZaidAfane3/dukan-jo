/* Recovery codes made before what is kept of them was keyed (server/recovery.ts): the start-up keys them, and each still
   works once, on a real Postgres. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the
   environment (never read from .env.local) of a database on this computer whose name ends in _test, made for it. */
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

describe.skipIf(!ok)("recovery codes from before", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  const account = async (kept: string[]) => {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash, totp_on, totp_recovery) VALUES ('T', $1, $2, 'none', true, $3) RETURNING id`, [`r${k}@example.test`, `+9627${k}`, kept]);
    return String(rows[0].id);
  };
  const kept = async (id: string) => (await pool.query(`SELECT totp_recovery FROM accounts WHERE id = $1`, [id])).rows[0].totp_recovery as string[];

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
  }, 120_000);
  afterAll(async () => {
    await pool?.end();
  });

  it("are keyed at the start, count as left, and each works once for its own account", async () => {
    const { recoveryLeft, useRecoveryCode } = await import("./recovery");
    const { encryptOldRows } = await import("./encryptData");
    const old = [sha("ABCD2345"), sha("EFGH6789")];
    const id = await account(old);
    const other = await account([]);
    await encryptOldRows(pool);
    const now = await kept(id);
    expect(now).toHaveLength(2);
    for (const h of old) expect(now).not.toContain(h);
    /* a later start leaves them as they are */
    await encryptOldRows(pool);
    expect(await kept(id)).toEqual(now);

    expect(await useRecoveryCode(other, "ABCD-2345")).toBe(false);
    expect(await useRecoveryCode(id, "ABCD-2345")).toBe(true);
    expect(await useRecoveryCode(id, "ABCD-2345")).toBe(false);
    expect(await recoveryLeft(id)).toBe(1);
  });

  it("codes made now are left alone by the start, and work", async () => {
    const { newRecoveryCodes, useRecoveryCode } = await import("./recovery");
    const id = await account([]);
    const { codes, hashes } = newRecoveryCodes(id);
    await pool.query(`UPDATE accounts SET totp_recovery = $2 WHERE id = $1`, [id, hashes]);
    await (await import("./encryptData")).encryptOldRows(pool);
    expect(await kept(id)).toEqual(hashes);
    expect(await useRecoveryCode(id, codes[0])).toBe(true);
  });
});
