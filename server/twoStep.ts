import type { NextRequest } from "next/server";
import { db } from "./db";
import { maskEmail, sendCodeTo, type CodeDest, type CodeLang, type SendResult } from "./emailVerify";
import { readSetting } from "./settings";
import { maskPhone, smsCodesPossible } from "./sms";

/* Where a merchant's 2-step sign-in codes go (owner, 15 Dec 2026): his email, or a phone he verified (two_step_method
   'phone', two_step_phone). The phone is used only while Diwan's two_step_phone switch is on and codes can go by text
   message (server/sms.ts: a provider, or the dev server's console). Otherwise an account that chose the phone gets its
   codes by email, so nobody is locked out when texts stop. Read by signing in (app/api/auth/login, app/api/auth/totp)
   and turning 2-step off (app/api/auth/totp/disable); turning it on with a phone is app/api/auth/totp/setup. */

/** The phone can be offered and used for 2-step codes right now */
export async function phoneMethodOn(): Promise<boolean> {
  return smsCodesPossible() && (await readSetting("two_step_phone")).on;
}

/** Where this account's 2-step codes go now, and that place as the page may show it (partly hidden) */
export async function twoStepDest(accountId: string | number, email: string): Promise<CodeDest & { shown: string }> {
  const { rows } = await (await db()).query(`SELECT two_step_method, two_step_phone FROM accounts WHERE id = $1`, [accountId]);
  const phone = rows[0]?.two_step_method === "phone" && rows[0]?.two_step_phone ? String(rows[0].two_step_phone) : "";
  if (phone && (await phoneMethodOn())) return { by: "phone", to: phone, shown: maskPhone(phone) };
  return { by: "email", to: email, shown: maskEmail(email) };
}

/** Sends a 2-step code ("login" at sign-in, "twostep" to turn it off) to wherever the account's codes go now */
export function sendTwoStepCode(req: NextRequest, purpose: "login" | "twostep", ref: string, dest: CodeDest, lang: CodeLang): Promise<SendResult> {
  return sendCodeTo(req, purpose, ref, { by: dest.by, to: dest.to }, lang);
}
