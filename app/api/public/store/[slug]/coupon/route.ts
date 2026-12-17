import type { NextRequest } from "next/server";
import { answer, sameOrigin, storeForLimits, tooMany, tooManyAtStore, readJsonOr, unreadable } from "@/server/auth";
import { formOk } from "@/server/forms";
import { checkStoreCoupon } from "@/server/storeOrders";
import { couponTry } from "@/server/couponGuesses";

export const dynamic = "force-dynamic";

/* A coupon code a customer types in a store's cart: POST /api/public/store/<link name>/coupon { code }, without a
   session. Answers { result: "ok", coupon } with only what the cart needs to show the discount, or { result: "refused",
   why }. Placing the order checks the code again. Limited per visitor at this store (never across all stores: mobile
   carriers put many customers behind one address), so codes can't be guessed by trying many: only wrong codes count,
   and a right one is never refused for others' guesses (server/couponGuesses.ts). Nothing is counted for a store that
   doesn't exist (server/auth.ts storeForLimits), and one address has a generous ceiling across all stores, so made-up
   store names can't fill the lists of counts and push out a block. */

/* checks per address across every store together: far above what customers on one shared mobile address type in a
   while, low enough that one address can't make new keys without end */
const ALL_STORES = { max: 300, minutes: 15 };

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const p = await ctx.params;
  try {
    if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
    if (tooMany(req, "store-coupon-all", ALL_STORES.max, ALL_STORES.minutes)) return answer({ result: "slow-down" }, 429);
    const read = await readJsonOr(req, 500);
    if (!("body" in read)) return unreadable(read.why);
    if (!formOk("storeCoupon", read.body)) return answer({ result: "invalid" }, 400);
    const body = read.body;
    const shop = await storeForLimits(p.slug);
    if (!shop) return answer({ result: "none" }, 404);
    if (tooManyAtStore(req, "store-coupon", shop, 30, 15)) return answer({ result: "slow-down" }, 429);
    /* this visitor's wrong codes at this store (server/couponGuesses.ts): his try is taken before the code is checked, so guesses sent
       at the same moment can't all pass, and given back when the code wasn't a wrong one */
    const done = await couponTry(req, shop);
    if (!done) return answer({ result: "slow-down" }, 429);
    let wrong = false;
    try {
      const r = await checkStoreCoupon(p.slug, body.code);
      wrong = r.body.result === "refused" && r.body.why === "unknown";
      return answer(r.body, r.status);
    } finally {
      done(wrong);
    }
  } catch (e) {
    console.error("[store coupon]", p.slug, e);
    return answer({ result: "error" }, 503);
  }
}
