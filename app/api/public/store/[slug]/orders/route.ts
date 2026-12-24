import type { NextRequest } from "next/server";
import { latin } from "@/components/digits";
import { inboxKey } from "@/components/safeOrder";
import { answer, reserveTry, sameOrigin, storeForLimits, storeKey, tooMany, readJsonOr, unreadable } from "@/server/auth";
import { formProblems } from "@/server/forms";
import { STORE_ORDERS_HOUR, storeBusy } from "@/server/storeBusy";
import { findStoreAttempt, placeStoreOrder, previousAttempts, type PlacedOrder, type PlaceResult } from "@/server/storeOrders";
import { couponTry } from "@/server/couponGuesses";
import { nameFromOwnOrder } from "@/server/shoppers";

export const dynamic = "force-dynamic";

/* A customer places an order on a store's public page: POST /api/public/store/<link name>/orders, without a session.
   server/storeOrders.ts checks the store is open, prices everything again from the store's own saved products, checks
   the stock, the coupon and the customer's details, and saves the order for the merchant (it takes no stock: that happens when the merchant confirms it or marks its payment received, server/storeOrders.ts). No payment is
   taken: every order is a test order.

   Limits: only from Bastah's own pages (the same origin check as the other routes), a small body, and at most a few
   orders per visitor and per store in a while, so a script can't fill a store with orders or empty its stock.
   Answers: 200 { result: "ok", order }, 400 "invalid" (with the fields), 404 "none", 409 "closed" / "no-delivery" (no delivery choice and no pickup) / "changed" (with the
   cart priced again) / "coupon" (with why; "slow": this visitor is blocked from trying codes, so the cart takes the code
   off and he can place the order without it) / "too-big" (the order comes to more than a store amount can be), 403 "forbidden", 413 "too-big"
   (the request itself), 429 "slow-down" (this visitor, this mobile or this email sent too many) / "store-busy" (the store as a whole
   took as many orders as it can in an hour: said apart, so the checkout doesn't blame a customer who sent nothing). */

const MAX_BODY = 16_000;

export async function POST(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const p = await ctx.params;
  try {
    if (!sameOrigin(req)) return answer({ result: "forbidden" }, 403);
    /* looking up whether a checkout got in (below) only reads: it has its own, looser limit per visitor, so a customer
       whose order went in gets his thank-you even after trying many times, while a script still can't read without end */
    if (tooMany(req, "store-order-lookup", 120, 15)) return answer({ result: "slow-down" }, 429);
    const read = await readJsonOr(req, MAX_BODY);
    if (!("body" in read)) return unreadable(read.why);
    const bad = formProblems("storeOrder", read.body);
    if (bad) return answer({ result: "invalid", fields: bad }, 400);
    const body = read.body;
    /* { lookup: <key>, customer? }: only asks whether the order sent with that key got in (a reloaded checkout), places nothing */
    if (typeof body.lookup === "string") {
      const r = await findStoreAttempt(p.slug, body.lookup, body.customer);
      return answer(r.body, r.status);
    }
    /* a checkout sent again (its answer was lost, or the page was reloaded): its order, if it got in, comes back before
       the order limits below, and doesn't count again. One changed since (its order got in under an earlier key) goes on:
       placeStoreOrder writes the corrections on that order. It takes the same limits, as it may send an email to a new
       address, but past them he gets his order as it is, never a refusal. */
    let before: PlacedOrder | null = null;
    for (const key of [body.attempt, ...previousAttempts(body.previous, body.attempt)]) {
      const { body: found } = await findStoreAttempt(p.slug, key, body.customer);
      if (found.result !== "ok") continue;
      if (key === body.attempt) return answer(found, 200);
      before = found.order;
      break;
    }
    const slowDown = () => (before ? answer({ result: "ok", order: before }, 200) : answer({ result: "slow-down" }, 429));
    /* per visitor, for placing an order: enough for a team testing from one office, too few to empty a store */
    if (tooMany(req, "store-order", 20, 15)) return slowDown();
    /* the store first: nothing below is counted for a link name no store has (server/auth.ts storeForLimits) */
    const shop = await storeForLimits(p.slug);
    /* (his order got in before the store changed its link: he hears of it, never "this store is gone") */
    if (!shop) return before ? answer({ result: "ok", order: before }, 200) : answer({ result: "none" }, 404);
    /* per store, from every visitor together, per customer mobile and per customer email (a pickup or not-delivered
       order may have no mobile: owner, 15 Dec 2026): only orders that went in count, so a stranger sending empty or
       broken orders can't use up a store's allowance and lock its real customers out. The email counts even when a
       mobile is given: else a script giving one person's email and a new mobile each time could send him «وصلنا طلبك»
       without end under the store's name. */
    const shopKey = storeKey("store-order-shop", shop);
    const customer = body.customer && typeof body.customer === "object" ? (body.customer as Record<string, unknown>) : {};
    const mobile = typeof customer.phone === "string" ? latin(customer.phone).replace(/\D/g, "").slice(-9) : "";
    /* by the inbox it lands in (components/safeOrder.ts inboxKey): name+1@gmail.com and n.ame@gmail.com count as
       name@gmail.com, so a new "+tag" or dot each time doesn't make a new allowance for the same person */
    const mail = typeof customer.email === "string" ? inboxKey(customer.email.slice(0, 254)) : "";
    /* a list of their own (server/auth.ts: each kind of key is kept apart), so many customers' keys never push out the
       store's own count */
    const contactKey = storeKey("store-order-contact", shop);
    const phoneKey = mobile ? `${contactKey}:${mobile}` : null;
    const mailKey = mail ? `${contactKey}:@${mail}` : null;
    /* each allowance is taken before the order is placed, so orders sent at the same moment can't all pass the look while
       the first ones are still being written, and given back below when the order didn't go in. A coupon code also
       takes one try of the visitor's allowance for wrong codes at this store, the same one as the cart's coupon
       box (server/couponGuesses.ts, counted per store only): placing orders can't be used to go on guessing codes once he
       is blocked. */
    const nothing = () => {};
    const hasCoupon = typeof body.coupon === "string" && body.coupon.slice(0, 40).trim() !== "";
    const codeTry = hasCoupon ? await couponTry(req, shop) : nothing;
    /* blocked from trying codes at this store (others' wrong codes there on a shared network may have done it): only the code is refused, never
       the order, so the cart takes the code off and he places it without */
    if (!codeTry) return answer({ result: "coupon", why: "slow" }, 409);
    /* 1,000 orders an hour per store (owner decision, 4 Dec): far above a real store's busiest hour, still a ceiling for a flood */
    /* (a correction is no new order) */
    const backShop = before ? nothing : reserveTry(shopKey, STORE_ORDERS_HOUR, 60);
    /* the store's own allowance is used up by every customer together (PERF-008): "store-busy", not "slow-down", which the
       checkout says as "too many orders were sent from here". The merchant (bell) and Diwan (activity log) are told, once
       an hour, without the customer's answer waiting for it (server/storeBusy.ts) */
    if (!backShop) {
      codeTry(false);
      storeBusy(req, p.slug);
      return answer({ result: "store-busy" }, 429);
    }
    const backPhone = phoneKey ? reserveTry(phoneKey, 5, 60) : nothing;
    const backMail = backPhone && (mailKey ? reserveTry(mailKey, 5, 60) : nothing);
    if (!backPhone || !backMail) {
      codeTry(false);
      backShop();
      if (backPhone) backPhone();
      if (backMail) backMail();
      return slowDown();
    }
    let r: PlaceResult | null = null;
    try {
      r = await placeStoreOrder(p.slug, body, undefined, shop);
      if (r.status === 200) await nameFromOwnOrder(req, shop, r.body.order.number);
      return answer(r.body, r.status);
    } finally {
      if (r?.status !== 200) {
        backShop();
        backPhone();
        backMail();
      }
      /* only a wrong code counts (a code that works but needs a bigger basket, "min", is not a guess) */
      codeTry(r?.status === 409 && r.body.result === "coupon" && r.body.why === "unknown");
    }
  } catch (e) {
    console.error("[store order]", p.slug, e);
    return answer({ result: "error" }, 503);
  }
}
