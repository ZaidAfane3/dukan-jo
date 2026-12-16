import type { NextRequest } from "next/server";
import { savedMobile } from "@/components/phone";
import { answer, guarded, readJsonOr, sameOrigin, tooMany, tooManyFor, unreadable, visitorIp } from "@/server/auth";
import { RESEND_SECONDS, sendCodeTo, verifyLang } from "@/server/emailVerify";
import { shopperByPhone, shopperKey, shopperRef } from "@/server/shoppers";
import { phoneCodesPossible } from "@/server/whatsapp";

export const dynamic = "force-dynamic";

/* A shopper asks for his sign-in code: POST /api/shopper/code { phone, lang } (server/shoppers.ts). The 6-digit code goes
   to his mobile by WhatsApp (on the dev server, to its console), and only when that mobile has an account (an order on a
   Bastah store). The answer never says whether it has one: "sent" either way, at once (the message is sent without
   waiting for it, so the time taken says nothing either), and every limit below counts every request, account or not.
   Limits: Bastah's own pages only (sameOrigin), a small body, per visitor 10 an hour; per mobile and visitor 3 in 15
   minutes and 8 an hour ("slow-down": only that visitor's own requests used them). Per mobile from everyone 6 in 15
   minutes, 12 an hour and 20 a day: past those the answer is still "sent" and nothing is sent, so a stranger asking
   for codes to someone's mobile never gets him a "slow-down" (the codes the stranger had sent went to that mobile, and
   the newest still works). Then server/emailVerify.ts's own caps on codes really sent (per ref, per connection, per
   mobile: CODE_LIMITS "shopper-login") and server/whatsapp.ts's shoppers' share of the day's WhatsApp messages, whose
   refusals are never shown either.
   Answers: 200 "sent" (with the seconds before a new code can be asked for), 400 "invalid" (not a Jordan mobile),
   403 "forbidden", 413 "too-big", 429 "slow-down", 503 "off" (no way to send codes on this server). */

export const POST = guarded(async (req: NextRequest) => {
  if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
  const read = await readJsonOr(req, 1_000);
  if (!("body" in read)) return unreadable(read.why);
  if (tooMany(req, "shopper-code", 10, 60)) return answer({ result: "slow-down" }, 429);
  const phone = typeof read.body.phone === "string" ? savedMobile(read.body.phone.slice(0, 30)) : "";
  if (!phone) return answer({ result: "invalid" }, 400);
  if (!phoneCodesPossible()) return answer({ result: "off" }, 503);
  const h = shopperKey(phone);
  /* each list counted in full on every request (|| would stop counting at the first one over) */
  const mine = [tooManyFor(`shopper-code-mine-15:${h}|${visitorIp(req)}`, 3, 15), tooManyFor(`shopper-code-mine-60:${h}|${visitorIp(req)}`, 8, 60)];
  if (mine.some(Boolean)) return answer({ result: "slow-down" }, 429);
  const anyone = [tooManyFor(`shopper-code-15:${h}`, 6, 15), tooManyFor(`shopper-code-60:${h}`, 12, 60), tooManyFor(`shopper-code-day:${h}`, 20, 1440)];
  const account = anyone.some(Boolean) ? null : await shopperByPhone(phone);
  if (account) {
    const lang = verifyLang(req, read.body.lang);
    /* the words are for an email only; a shopper's code always goes to his mobile */
    const words = lang === "ar" ? { subject: "رمز الدخول إلى حسابك في بسطة", heading: "رمز الدخول", text: "" } : { subject: "Your Bastah sign-in code", heading: "Sign-in code", text: "" };
    void sendCodeTo(req, "shopper-login", shopperRef(phone), { by: "phone", to: phone }, lang, "", words).catch((e) =>
      console.error("[shopper] a sign-in code could not be sent:", (e as Error)?.message ?? "error"),
    );
  }
  return answer({ result: "sent", resend: RESEND_SECONDS });
});
