import type { NextRequest } from "next/server";
import { answer, sameOrigin, tooManyAtStore, readJsonOr, unreadable } from "@/server/auth";
import { checkStoreCoupon } from "@/server/storeOrders";
import { couponTry } from "@/server/couponGuesses";

export const dynamic = "force-dynamic";

/* A coupon code a customer types in a store's cart: POST /api/public/store/<link name>/coupon { code }, without a
   session. Answers { result: "ok", coupon } with only what the cart needs to show the discount, or { result: "refused",
   why }. Placing the order checks the code again. Limited per visitor at this store (never across all stores: mobile
   carriers put many customers behind one address), so codes can't be guessed by trying many: only wrong codes count,
   and a right one is never refused for others' guesses (server/couponGuesses.ts). */

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const p = await ctx.params;
  try {
    if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
    if (tooManyAtStore(req, "store-coupon", p.slug, 30, 15)) return answer({ result: "slow-down" }, 429);
    const read = await readJsonOr(req, 500);
    if (!("body" in read)) return unreadable(read.why);
    const body = read.body;
    /* this visitor's wrong codes at this store (server/couponGuesses.ts): his try is taken before the code is checked, so guesses sent
       at the same moment can't all pass, and given back when the code wasn't a wrong one */
    const done = await couponTry(req, p.slug);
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
