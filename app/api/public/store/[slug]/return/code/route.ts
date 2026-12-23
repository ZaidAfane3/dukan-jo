import type { NextRequest } from "next/server";
import { answer, guarded, readJsonOr, reserveTry, sameOrigin, tooMany, unreadable, visitorIp } from "@/server/auth";
import { shopOf } from "@/server/campaigns";
import { db } from "@/server/db";
import { returnCodeEmail } from "@/server/emailWords";
import { CODE_MINUTES, longReturnRef, oneAtATime, RESEND_SECONDS, sendCodeOrLong, sendCodeTo, verifyLang } from "@/server/emailVerify";
import { formOk } from "@/server/forms";
import { LONG_MINUTES } from "@/server/longCodes";
import { orderAt, returnRef, storeReturns } from "@/server/returns";
import { mailLangOf } from "@/server/storeEnglish";

export const dynamic = "force-dynamic";

/* A customer without an account asks to open the return page of an order: POST /api/public/store/<link>/return/code
   { number, lang }. A code goes to the email SAVED on that order, never to one typed here, and the answer is always the
   same "sent", whether the order exists, has an email, or the code could not go: nothing is learned about any order (the
   email is sent after the answer, so its time says nothing either).
   Limits: per visitor 10 in 15 minutes; per order 10 six-digit codes really sent a day whoever asks, 4 of them for one
   visitor. Past those a long code goes instead, once an hour at most (server/emailVerify.ts sendCodeOrLong), so strangers
   never keep the customer from getting one. The page takes either, and the answer never says which; server/emailVerify.ts's own (3 per order
   and connection in 15 minutes, one a minute, 20 an hour per connection). */

const A_DAY = 10;
const A_DAY_EACH = 4;

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return guarded(async (r) => {
    if (!sameOrigin(r)) return answer({ result: "forbidden" }, 403);
    const read = await readJsonOr(r, 1_000);
    if (!("body" in read)) return unreadable(read.why);
    if (tooMany(r, "return-code", 10, 15)) return answer({ result: "slow-down" }, 429);
    if (!formOk("returnCode", read.body)) return answer({ result: "invalid" }, 400);
    const o = await orderAt(slug, read.body.number);
    const lang = verifyLang(r, read.body.lang);
    if (o?.email)
      /* an order's presses one after the other: a try is handed back (nothing sent, or the code of the last minute is
         still good) before the next press counts its own, so quick presses never use them up and bring a long code too */
      void oneAtATime(`return-code:${o.id}`, async () => {
        const s = await storeReturns(o.accountId);
        if (!s.on) return;
        /* the store stopped taking requests: only an order that has one already, to follow it */
        if (!s.ask && !(await (await db()).query(`SELECT 1 FROM order_returns WHERE store_order_id = $1 LIMIT 1`, [o.id])).rows.length) return;
        const mine = reserveTry(`return-code-each:${o.id}|${visitorIp(r)}`, A_DAY_EACH, 24 * 60);
        const all = mine && reserveTry(`return-code-order:${o.id}`, A_DAY, 24 * 60);
        const back = () => (all?.(), mine?.());
        const note: { reused?: boolean } = {};
        const shop = await shopOf(await db(), o.accountId);
        const to = (await mailLangOf(await db(), o.accountId, o.lang ?? lang)) ?? "ar";
        const words = (minutes: number) => returnCodeEmail(to, { store: shop?.store ?? "", number: o.number, minutes });
        const short = async () => (all ? sendCodeTo(r, "order-return", returnRef(o.id), { by: "email", to: o.email }, to, "", words(CODE_MINUTES), note) : ("slow-down" as const));
        const { sent, long } = await sendCodeOrLong(r, "order-return", short, longReturnRef(o.id), o.email, to, words(LONG_MINUTES));
        if (sent !== "sent" || long || note.reused) back();
      }).catch((e) => console.error("[returns] the code could not be sent:", (e as Error)?.message ?? e));
    return answer({ result: "sent", again: RESEND_SECONDS });
  })(req);
}
