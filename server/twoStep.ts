import type { NextRequest } from "next/server";
import { db } from "./db";
import { maskEmail, sendCodeTo, type CodeDest, type CodeLang, type SendResult } from "./emailVerify";
import { readSetting } from "./settings";
import { maskPhone, smsCodesPossible } from "./sms";

/* Where a merchant's 2-step sign-in codes go (owner, 15 Dec 2026): his email, or a phone he verified (two_step_method
   'phone', two_step_phone). The phone is used only while Diwan's two_step_phone switch is on and codes can go by text
   message (server/sms.ts: a provider, or the dev server's console). Otherwise an account that chose the phone gets its
   codes by email, so nobody is locked out when texts stop. And when a text message fails this time (the provider is out
   of credit, down, slow, or Dukkan's daily number of texts is reached: Diwan's sms_daily_cap), the code goes to the account's email instead (sendTwoStepCode), so a failing provider never
   keeps a merchant out either. Read by signing in (app/api/auth/login, app/api/auth/totp) and turning 2-step off
   (app/api/auth/totp/disable); turning it on with a phone is app/api/auth/totp/setup. */

/** The phone can be offered and used for 2-step codes right now */
export async function phoneMethodOn(): Promise<boolean> {
  return smsCodesPossible() && (await readSetting("two_step_phone")).on;
}

/** Where a code goes, that place as the page may show it (partly hidden), and the account's email (where it goes when
    the text message fails) */
export type TwoStepDest = CodeDest & { shown: string; email: string };

/** Where this account's 2-step codes go now */
export async function twoStepDest(accountId: string | number, email: string): Promise<TwoStepDest> {
  const { rows } = await (await db()).query(`SELECT two_step_method, two_step_phone FROM accounts WHERE id = $1`, [accountId]);
  const phone = rows[0]?.two_step_method === "phone" && rows[0]?.two_step_phone ? String(rows[0].two_step_phone) : "";
  if (phone && (await phoneMethodOn())) return { by: "phone", to: phone, shown: maskPhone(phone), email };
  return { by: "email", to: email, shown: maskEmail(email), email };
}

/** How a 2-step code was sent: `sent` as server/emailVerify.ts answers; `dest` where it went in the end; `instead`: the
    text message failed, so it went to the account's email (the page says so) */
export type TwoStepSent = { sent: SendResult; dest: TwoStepDest; instead: boolean };

/** Sends a 2-step code ("login" at sign-in, "twostep" to turn it off) to wherever the account's codes go now. A text
    message that fails goes to the account's email instead (same ref, so the code page takes it the same way) */
export async function sendTwoStepCode(req: NextRequest, purpose: "login" | "twostep", ref: string, dest: TwoStepDest, lang: CodeLang): Promise<TwoStepSent> {
  const sent = await sendCodeTo(req, purpose, ref, { by: dest.by, to: dest.to }, lang);
  if (sent !== "failed" || dest.by !== "phone" || !dest.email) return { sent, dest, instead: false };
  const byEmail: TwoStepDest = { by: "email", to: dest.email, shown: maskEmail(dest.email), email: dest.email };
  const again = await sendCodeTo(req, purpose, ref, byEmail, lang);
  /* the email failed too (or was refused): what the page says is about the phone, as before */
  return again === "sent" ? { sent: again, dest: byEmail, instead: true } : { sent, dest, instead: false };
}
