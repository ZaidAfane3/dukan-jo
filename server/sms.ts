/* Text messages (SMS) to Jordan mobiles, in their saved form (+9627XXXXXXXX). Today: the 2-step sign-in code by phone
   (server/emailVerify.ts sendCodeSms). (A forgotten password's code asked for by mobile still has its own stub,
   server/sendCode.ts smsSender, and goes to the account's email; it can send through sendSms once a provider is on.)

   No SMS provider is chosen yet (owner's decision, 15 Dec 2026). Until one is, sendSms has nothing to send through:
   - smsOn() is false, so nothing offers a code by text message in production (the 2-step phone option is not shown,
     whatever Diwan's two_step_phone switch says);
   - on the dev server the code is written to its console instead (emailVerify.ts), as emails are without Resend.

   Turning a provider on is this file only, with three settings in the server's environment:
   - SMS_PROVIDER_URL: the provider's "send a message" address;
   - SMS_PROVIDER_KEY: its API key, sent as "Authorization: Bearer <key>";
   - SMS_PROVIDER_FROM (optional): the sender name or number the provider registered for Dukkan.
   The request below is a plain JSON POST ({ to, from, text }); once the owner picks a provider, sendSms is rewritten to
   that provider's own request (most take this shape, some want other field names), nothing else changes. What is sent
   never goes to the log: a failure is logged with the provider's status only, never the number or the text.

   Diwan's daily cap (platform setting sms_daily_cap): every text sendSms sends counts, for all of Dukkan together, so a
   stream of "send a code" requests (to any numbers, from any accounts) can't spend the SMS credit past it. Past it,
   sendSms throws as when the provider fails: a 2-step code then goes to the account's email (server/twoStep.ts), and
   turning 2-step on with a phone answers that the text could not be sent. Counted in the server's memory, like the
   other caps (server/auth.ts reserveTry), over the last 24 hours. */

import { reserveTry } from "./auth";
import { readSetting } from "./settings";

const TIMEOUT_MS = 10_000;

/** A provider is set up: SMS_PROVIDER_URL and SMS_PROVIDER_KEY are both set */
export const smsOn = (): boolean => !!process.env.SMS_PROVIDER_URL?.trim() && !!process.env.SMS_PROVIDER_KEY?.trim();

/** Codes can go to a mobile now: through the provider, or (dev server only) the console */
export const smsCodesPossible = (): boolean => smsOn() || process.env.NODE_ENV === "development";

/** Sends one text message to a mobile (+9627XXXXXXXX). Throws when no provider is set up or it refuses the message (the
    caller logs it, never with the text). */
export async function sendSms(to: string, text: string): Promise<void> {
  const url = process.env.SMS_PROVIDER_URL?.trim();
  const key = process.env.SMS_PROVIDER_KEY?.trim();
  if (!url || !key) throw new Error("SMS is off (SMS_PROVIDER_URL / SMS_PROVIDER_KEY not set)");
  if (!/^\+9627\d{8}$/.test(to)) throw new Error("not a Jordan mobile");
  /* the day's allowance first, taken before anything is waited for, so texts asked for at the same moment can't all
     pass it; given back when the provider refused the message (nothing was spent). One that timed out stays counted:
     it may have gone out. */
  const { perDay } = await readSetting("sms_daily_cap");
  const back = reserveTry("sms-dukkan-day", perDay, 24 * 60);
  if (!back) {
    console.warn(`[sms] Dukkan reached its ${perDay} text messages for the day (Diwan: sms_daily_cap)`);
    throw new Error("the daily SMS cap is reached");
  }
  const from = process.env.SMS_PROVIDER_FROM?.trim() || undefined;
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ to, from, text }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!r.ok) {
    back();
    throw new Error(`the SMS provider refused the message (${r.status})`);
  }
}

/** A code's text message, in the merchant's language. Short (one SMS), the code first so phones can offer to fill it in. */
export function smsCodeText(purpose: "login" | "twostep", code: string, minutes: number, lang: "ar" | "en"): string {
  if (lang === "en") {
    const what = purpose === "login" ? "sign-in code" : "2-step sign-in code";
    return `${code} is your Dukkan ${what}. It works for ${minutes} minutes. Never share it with anyone.`;
  }
  const what = purpose === "login" ? "رمز تسجيل الدخول إلى دكان" : "رمز التحقق بخطوتين في دكان";
  return `${code} هو ${what}. صالح لمدة ${minutes} دقائق. لا تشاركه مع أي أحد.`;
}

/** "+962 7• ••• •567": a mobile shown to someone who may not have typed it (the sign-in's code page, turning 2-step
    off) */
export function maskPhone(phone: string): string {
  const d = phone.replace(/^\+962/, "");
  if (!/^7\d{8}$/.test(d)) return "•••";
  return `+962 ${d[0]}• ••• •${d.slice(-3)}`;
}
