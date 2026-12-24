import type { NextRequest } from "next/server";
import { onceByKey } from "@/server/onceKey";
import { latin } from "@/components/digits";
import { savedMobile } from "@/components/phone";
import { accountBusy, answer, checkPassword, currentAccount, guarded, readJson, sameOrigin, signedOut, tooMany, tooManyFor, otherAccount } from "@/server/auth";
import { phoneKey, seal } from "@/server/crypto";
import { db } from "@/server/db";
import { emailOn } from "@/server/email";
import { checkCodeFor, sendCodeWhatsApp, verifyLang } from "@/server/emailVerify";
import { newRecoveryCodes, recoveryHash, recoveryLeft, typedRecovery } from "@/server/recovery";
import { logMerchant } from "@/server/merchantLog";
import { notify } from "@/server/notify";
import { maskPhone } from "@/server/whatsapp";
import { phoneMethodOn, twoStepDest } from "@/server/twoStep";

export const dynamic = "force-dynamic";

/* Turning on 2-step sign-in (optional for merchants): after the password, every sign-in asks for a 6-digit code sent to
   the account's email (server/emailVerify.ts), or by WhatsApp to a phone the merchant verified (owner, 15 Dec 2026:
   server/twoStep.ts; only while Diwan's two_step_phone switch is on and WhatsApp is set up, server/whatsapp.ts).
   GET: { on, method, recoveryLeft, available, phone, mobile }. available: Bastah can send email now; phone: the phone
   can be chosen now; mobile: the account's own mobile, offered as the number to verify; method: where the codes go now
   ("email" or "phone").
   POST { password, method: "email" }: the account's password (a session someone else got hold of can't turn it on and
   lock the owner out). No emailed code: the email was confirmed with a code when the account was made (or when it was
   changed), so it is known to work.
   POST { method: "phone", phone, send: true, lang? }: a code by WhatsApp to that Jordan mobile (ref "tp:<account
   id>", with every rule of the emailed codes: 10 minutes, 5 tries, one use, locks and caps), answered with the number
   partly hidden. Asked again within a minute it sends nothing new: the code just sent still works.
   POST { method: "phone", phone, code, password }: the password and that code, for that same number (a code works only
   for the number it went to): the phone is verified and saved (sealed) as where the codes go.
   Either way, once right: on, and the answer carries 10 recovery codes, shown this once (for when the mailbox or phone
   can't be reached). The owner is told in the bell and by email (notify "twoStepOn", naming the way and the number
   partly hidden), so one who never asked for it (someone with the password set it to their own phone) knows at once. Answers "wrong-password", "wrong-code", "expired", "too-many", "locked", "bad-phone", "slow-down",
   "send-failed", "already-on", "unavailable". Turning it off asks for a code sent the same way
   (app/api/auth/totp/disable), so a code never does both. */

export const GET = guarded(async (req: NextRequest) => {
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (accountBusy(a.id, req)) return answer({ result: "slow-down" }, 429);
  const available = emailOn() || process.env.NODE_ENV === "development";
  const phone = await phoneMethodOn();
  const method = a.totpOn ? (await twoStepDest(a.id, a.email)).by : null;
  return answer({ result: "ok", on: a.totpOn, method, recoveryLeft: a.totpOn ? await recoveryLeft(a.id) : 0, available, phone, mobile: phone ? savedMobile(a.phone) : "" });
});

/* a send's refusal as the pages know it */
const sendAnswer = (sent: string) => answer({ result: sent === "failed" ? "send-failed" : sent === "locked" ? "locked" : sent === "off" ? "unavailable" : "slow-down" }, sent === "failed" ? 502 : sent === "off" ? 503 : 429);

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const a = await currentAccount(req);
  if (!a) return signedOut(req);
  if (otherAccount(req, a)) return answer({ result: "other-account" }, 409);
  /* (its recovery codes are shown once: asked again after a lost answer it gives them, never "already on"; turned off
     since, they are dead and it is turned on anew) */
  return onceByKey(`account:${a.id}`, req, () => turnOn(req, a), (kept) => onWith(a.id, JSON.parse(kept).recoveryCodes ?? []));
});

/* on, with one of these codes at least still to use */
const onWith = async (id: string, codes: string[]) =>
  !!(await (await db()).query(`SELECT 1 FROM accounts WHERE id = $1 AND totp_on AND totp_recovery && $2::text[]`, [id, codes.map((c) => recoveryHash(id, typedRecovery(c)))])).rows.length;

async function turnOn(req: NextRequest, a: { id: string; email: string; totpOn: boolean }) {
  if (a.totpOn) return answer({ result: "already-on" }, 409);
  const body = await readJson(req, 500);
  const method = body?.method ?? "email";
  const pool = await db();

  if (method === "phone") {
    /* Diwan's switch, and WhatsApp set up: refused here whatever the page shows */
    if (!(await phoneMethodOn())) return answer({ result: "unavailable" }, 503);
    const phone = typeof body?.phone === "string" ? savedMobile(body.phone) : "";
    if (!phone) return answer({ result: "bad-phone" }, 400);
    const ref = `tp:${a.id}`;
    if (body?.send === true) {
      if (tooMany(req, "totp-setup-send", 10, 15)) return answer({ result: "slow-down" }, 429);
      const sent = await sendCodeWhatsApp(req, "twostep", ref, phone, verifyLang(req, body.lang));
      return sent === "sent" ? answer({ result: "ok", sent: true, to: maskPhone(phone) }) : sendAnswer(sent);
    }
    if (tooMany(req, "totp-setup", 10, 15) || tooManyFor(`account-password:${a.id}`, 10, 15)) return answer({ result: "slow-down" }, 429);
    /* the password first: a wrong one never uses the code up */
    const { rows } = await pool.query(`SELECT password_hash FROM accounts WHERE id = $1`, [a.id]);
    const password = typeof body?.password === "string" && body.password.length <= 128 ? body.password : "";
    if (!password || !rows[0] || !(await checkPassword(password, rows[0].password_hash))) return answer({ result: "wrong-password" }, 400);
    const code = typeof body?.code === "string" ? latin(body.code).replace(/\s+/g, "") : "";
    if (!/^\d{6}$/.test(code)) return answer({ result: "wrong-code" }, 400);
    const c = await checkCodeFor(ref, code);
    if (c.result !== "ok") return answer({ result: c.result === "wrong" ? "wrong-code" : c.result }, 400);
    /* the code went to another number than the one sent now (the field changed after it was sent): send a new one */
    if (c.emailHash !== phoneKey(phone)) return answer({ result: "expired" }, 400);
    const { codes, hashes } = newRecoveryCodes(a.id);
    const { rowCount } = await pool.query(
      `UPDATE accounts SET totp_on = true, two_step_method = 'phone', two_step_phone = $3, totp_secret = NULL, totp_recovery = $2 WHERE id = $1 AND NOT totp_on`,
      [a.id, hashes, seal(phone)],
    );
    if (!rowCount) return answer({ result: "already-on" }, 409);
    logMerchant(a.id, "twostep.on", { method: "phone" });
    await notify(a.id, "twoStepOn", { method: "phone", to: maskPhone(phone) });
    return answer({ result: "ok", on: true, method: "phone", recoveryCodes: codes });
  }

  /* the codes come by email: without a way to send email, 2-step can't be turned on (nobody could sign in) */
  if (!(emailOn() || process.env.NODE_ENV === "development")) return answer({ result: "unavailable" }, 503);
  if (method !== "email") return answer({ result: "unavailable" }, 400);
  if (tooMany(req, "totp-setup", 10, 15) || tooManyFor(`account-password:${a.id}`, 10, 15)) return answer({ result: "slow-down" }, 429);
  const { rows } = await pool.query(`SELECT password_hash FROM accounts WHERE id = $1`, [a.id]);
  const password = typeof body?.password === "string" && body.password.length <= 128 ? body.password : "";
  if (!password || !rows[0] || !(await checkPassword(password, rows[0].password_hash))) return answer({ result: "wrong-password" }, 400);
  const { codes, hashes } = newRecoveryCodes(a.id);
  /* only while still off: two requests at once turn it on (and tell the owner) once */
  const { rowCount } = await pool.query(
    `UPDATE accounts SET totp_on = true, two_step_method = 'email', two_step_phone = NULL, totp_secret = NULL, totp_recovery = $2 WHERE id = $1 AND NOT totp_on`,
    [a.id, hashes],
  );
  if (!rowCount) return answer({ result: "already-on" }, 409);
  logMerchant(a.id, "twostep.on", { method: "email" });
  await notify(a.id, "twoStepOn", { method: "email" });
  return answer({ result: "ok", on: true, method: "email", recoveryCodes: codes });
}
