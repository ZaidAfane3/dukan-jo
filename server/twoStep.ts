import type { NextRequest } from "next/server";
import { db } from "./db";
import { lockPerAccount, maskEmail, sendCodeTo, type CodeDest, type CodeLang, type SendResult } from "./emailVerify";
import { readSetting } from "./settings";
import { maskPhone, phoneCodesPossible } from "./whatsapp";

/* Where a merchant's 2-step sign-in codes go (owner, 15 Dec 2026): his email, or a phone he verified (two_step_method
   'phone', two_step_phone), the phone by WhatsApp (owner, 15 Dec 2026). The phone is used only while Diwan's
   two_step_phone switch is on and codes can go by WhatsApp (server/whatsapp.ts: set up, or the dev server's console).
   Otherwise an account that chose the phone gets its codes by email, so nobody is locked out when WhatsApp stops. And
   when a WhatsApp message fails this time (Meta refuses it, is down or slow, or Bastah's daily number of messages is
   reached: Diwan's sms_daily_cap), the code goes to the account's email instead (sendTwoStepCode), so a failing
   WhatsApp never keeps a merchant out either. Meta can also take a message the phone never gets (no WhatsApp on that
   number, the phone off): every code page that sent to the phone offers "Email me the code", which sends the same ref's
   code to the account's own email (sendTwoStepCodeByEmail). Wrong codes lock the account for that visitor whichever
   way they went (server/emailVerify.ts lockPerAccount), so asking for the email never gives new tries. Read by signing in (app/api/auth/login, app/api/auth/totp) and turning 2-step off
   (app/api/auth/totp/disable); turning it on with a phone is app/api/auth/totp/setup. */

/** The phone can be offered and used for 2-step codes right now */
export async function phoneMethodOn(): Promise<boolean> {
  return phoneCodesPossible() && (await readSetting("two_step_phone")).on;
}

/** Where a code goes, that place as the page may show it (partly hidden), and the account's email (where it goes when
    the WhatsApp message fails) */
export type TwoStepDest = CodeDest & { shown: string; email: string };

/** Where this account's 2-step codes go now */
export async function twoStepDest(accountId: string | number, email: string): Promise<TwoStepDest> {
  const { rows } = await (await db()).query(`SELECT two_step_method, two_step_phone FROM accounts WHERE id = $1`, [accountId]);
  const phone = rows[0]?.two_step_method === "phone" && rows[0]?.two_step_phone ? String(rows[0].two_step_phone) : "";
  if (phone && (await phoneMethodOn())) return { by: "phone", to: phone, shown: maskPhone(phone), email };
  return { by: "email", to: email, shown: maskEmail(email), email };
}

/** How a 2-step code was sent: `sent` as server/emailVerify.ts answers; `dest` where it went in the end; `instead`: the
    WhatsApp message failed, so it went to the account's email (the page says so) */
export type TwoStepSent = { sent: SendResult; dest: TwoStepDest; instead: boolean };

/** Sends a 2-step code ("login" at sign-in, "twostep" to turn it off) to wherever the account's codes go now. A
    WhatsApp message that fails goes to the account's email instead (same ref, so the code page takes it the same way) */
export async function sendTwoStepCode(req: NextRequest, purpose: "login" | "twostep", ref: string, dest: TwoStepDest, lang: CodeLang): Promise<TwoStepSent> {
  if (dest.email) lockPerAccount(ref, dest.email);
  const sent = await sendCodeTo(req, purpose, ref, { by: dest.by, to: dest.to }, lang);
  if (sent !== "failed" || dest.by !== "phone" || !dest.email) return { sent, dest, instead: false };
  const byEmail = emailDest(dest.email);
  const again = await sendCodeTo(req, purpose, ref, byEmail, lang);
  /* the email failed too (or was refused): what the page says is about the phone, as before */
  return again === "sent" ? { sent: again, dest: byEmail, instead: true } : { sent, dest, instead: false };
}

/* the account's own email as a place for a code */
const emailDest = (email: string): TwoStepDest => ({ by: "email", to: email, shown: maskEmail(email), email });

/** "Didn't get it on WhatsApp? Email me the code": the same ref's code ("login" at sign-in, "twostep" to turn it off)
    to the account's own email, asked for on the code page. `email` is always the account's (the one confirmed with a
    code when the account was made or its email changed), never anything the page sends. Same caps, locks and rules as
    every code (server/emailVerify.ts), as the automatic fallback above; a new code ends the WhatsApp one before it. */
export async function sendTwoStepCodeByEmail(req: NextRequest, purpose: "login" | "twostep", ref: string, email: string, lang: CodeLang): Promise<TwoStepSent> {
  const dest = emailDest(email);
  if (!email) return { sent: "failed", dest, instead: false };
  lockPerAccount(ref, email);
  return { sent: await sendCodeTo(req, purpose, ref, { by: "email", to: email }, lang), dest, instead: false };
}
