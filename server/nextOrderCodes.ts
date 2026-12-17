import { randomInt } from "node:crypto";
import { discountAllowed } from "@/components/discounts";
import { cleanCoupon, couponDates, parseList, storeToday, type Coupon } from "@/components/records";
import type { DiscountFeatures } from "@/components/diwan/platformSettings";
import { readSettings } from "./settings";

/* Next-order coupons (owner, decision #37, 17 Dec 2026; made on delivery: owner, 17 Dec 2026 later). The merchant makes
   one on the Discounts page («كوبون الطلب القادم»): a code prefix, what it takes off, and its days. The prefix itself is
   never a code anyone can type (components/discounts.ts and records.ts checkCoupon skip it).

   An order placed on the store's page while one runs (switched on, inside its dates, not used up, allowed by Bastah:
   runningNextCoupon) keeps that coupon's id (store_orders.next_coupon); the thank-you page and the «وصلنا طلبك» email
   only say a code comes once the order is delivered. When the order becomes delivered (the merchant's Orders page:
   server/storeOrders.ts setStoreOrderStatus; Bastah Ship's mark: server/shipOrders.ts markShipOrder), giveNextCode makes
   its one unique code (PREFIX + 6 letters/digits), kept in store_next_codes for that customer only (his mobile or email
   at the store), working from the delivery day for the coupon's days. It is made once per order: delivered again after
   a move away gives the same code back, never a second one. The customer gets it in the "delivered" email
   (server/orderNotices.ts) and on the order in his account (server/shoppers.ts).

   A card or CliQ order gives its code only once its payment is confirmed too (money rule, as before delivery-made codes):
   marked delivered while still unpaid, it gets its code when the merchant confirms the payment (server/storeOrders.ts
   confirmStoreOrderPayment, which emails it: server/orderNotices.ts nextCodeSoon). Cash is paid at delivery.

   A code works only while the order it came with is live (liveOrderSql, read from the order each time the code is
   typed, and for the code shown in his account and in the "delivered" email): an order moved away from delivered
   (cancelled, refunded, or back to out for delivery) stops its unused code, and it works again if the order is delivered
   again. It works once; an order that used it and is then cancelled or
   refunded gives it back (nextCodesFollowOrder).

   A code typed at checkout that is not one of the store's own is looked up here (issuedCoupon): it reads as an ordinary
   code (type 0) with the next-order coupon's terms and id (so its uses count on that coupon and its limit applies), its
   dates being its own days. */

type Q = { query: (sql: string, values: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

/* `live`: the order it came with is live now (liveOrderSql) */
export type NextCode = { code: string; couponId: string; orderNumber: number; phoneHash: string | null; emailHash: string | null; starts: string; ends: string; usedOrder: number | null; live: boolean };

/** Whether the order a code came with (`o`, a store_orders row in the query) is live: delivered, and paid when it is paid
    by card or CliQ (cash is paid at delivery). The one rule for making a code (giveNextCode), taking one at checkout
    (findNextCode), the "delivered" email (nextCodeOfOrder) and his account (server/shoppers.ts): an unpaid order never
    hands out a working discount. The code stops while the order is anything else. */
export const liveOrderSql = (o: string) => `(${o}.status = 'delivered' AND (${o}.payment_method = 'cash' OR ${o}.payment_status = 'paid'))`;

/* letters and digits that can't be mistaken for each other (no 0/O, 1/I) */
const CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const SUFFIX = 6;

const rowOf = (r: Record<string, unknown>): NextCode => ({
  code: String(r.code),
  couponId: String(r.coupon_id),
  orderNumber: Number(r.order_number),
  phoneHash: typeof r.phone_hash === "string" ? r.phone_hash : null,
  emailHash: typeof r.email_hash === "string" ? r.email_hash : null,
  starts: String(r.starts),
  ends: String(r.ends),
  usedOrder: r.used_order == null ? null : Number(r.used_order),
  live: r.live === true,
});
/* (`t`: the table's name in the query, so a join can't make a column ambiguous) */
const cols = (t = "store_next_codes") =>
  `${t}.code, ${t}.coupon_id, ${t}.order_number, ${t}.phone_hash, ${t}.email_hash, to_char(${t}.starts, 'YYYY-MM-DD') AS starts, to_char(${t}.ends, 'YYYY-MM-DD') AS ends, ${t}.used_order`;

/** The next-order code typed (any case, spaces left out) at this store, or null. `lock`: inside the order's transaction,
    so two orders can't both use it. */
export async function findNextCode(q: Q, accountId: string, typed: string, lock = false): Promise<NextCode | null> {
  const code = typed.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{7,20}$/.test(code)) return null;
  const { rows } = await q.query(
    `SELECT ${cols("n")}, COALESCE(${liveOrderSql("o")}, false) AS live
       FROM store_next_codes n LEFT JOIN store_orders o ON o.account_id = n.account_id AND o.number = n.order_number
      WHERE n.account_id = $1 AND n.code = $2${lock ? " FOR UPDATE OF n" : ""}`,
    [accountId, code],
  );
  return rows[0] ? rowOf(rows[0]) : null;
}

/** The code as the checkout takes it: an ordinary code with its next-order coupon's terms, working on its own days. null
    when it can't be used at all (used, or its coupon deleted), which reads as a code that doesn't exist; "origin" while
    the order it came with is not live (no longer delivered, or its card/CliQ payment not confirmed): the cart says so
    (CouponRefusal "origin"). Its coupon switched off, used up or not allowed by Bastah is refused by the checkout's own
    rules. Who the coupon is for (new or returning customers) is left out: the code is made for one customer with an order
    he already received, so "new customers only" could never let him use it (the Discounts page doesn't ask it). */
export function issuedCoupon(row: NextCode, list: Coupon[]): Coupon | "origin" | null {
  if (row.usedOrder !== null) return null;
  const parent = list.find((c) => c.id === row.couponId && c.type === 3 && c.method !== "auto");
  if (!parent) return null;
  if (!row.live) return "origin";
  const { startT: _s, endT: _e, from: _f, who: _w, ...terms } = parent;
  return { ...terms, type: 0, code: row.code, start: row.starts, end: row.ends, validDays: 0 };
}

/** Whether the customer placing the order is the one the code was made for (his mobile or email at the store) */
export const nextCodeFor = (row: NextCode, phoneHash: string | null, emailHash: string | null) =>
  (!!row.phoneHash && row.phoneHash === phoneHash) || (!!row.emailHash && row.emailHash === emailHash);

/** The next-order coupon an order placed now will get a code from once it is delivered: the first one running, or none */
export function runningNextCoupon(list: Coupon[], features: DiscountFeatures): Coupon | null {
  return list.find((c) => c.type === 3 && c.method !== "auto" && c.active && !!c.code && couponDates(c) === "now" && !(c.limit > 0 && c.used >= c.limit) && discountAllowed(c, features)) ?? null;
}

/* Makes a unique code (inside the delivery's transaction): the coupon's prefix and 6 random letters/digits, never one of
   the store's own codes or another code made before, working from today (the delivery day) for the coupon's days */
async function makeNextCode(q: Q, accountId: string, coupon: Coupon, o: { number: number; phoneHash: string | null; emailHash: string | null }, taken: string[]): Promise<boolean> {
  const starts = storeToday();
  const last = new Date(`${starts}T00:00:00Z`);
  last.setUTCDate(last.getUTCDate() + Math.max(1, coupon.validDays) - 1);
  const ends = last.toISOString().slice(0, 10);
  const prefix = coupon.code.toUpperCase().slice(0, 20 - SUFFIX);
  const own = new Set(taken.map((x) => x.toUpperCase()));
  for (let i = 0; i < 6; i++) {
    const code = prefix + Array.from({ length: SUFFIX }, () => CHARS[randomInt(CHARS.length)]).join("");
    if (own.has(code)) continue;
    const { rows } = await q.query(
      `INSERT INTO store_next_codes (account_id, code, coupon_id, order_number, phone_hash, email_hash, starts, ends)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING RETURNING code`,
      [accountId, code, coupon.id, o.number, o.phoneHash, o.emailHash, starts, ends],
    );
    if (rows.length) return true;
  }
  return false;
}

/** An order just became live (`orderId`, inside the transaction that marked it delivered or its payment confirmed, with
    its row locked): it gets its next-order code, once, and true when it was made now. Nothing when it is not live
    (liveOrderSql: a card or CliQ order delivered before its payment is confirmed waits for that), was placed while no
    next-order coupon ran, already has its code (delivered before: the same code works again), or its coupon was
    deleted, switched off or not allowed by Bastah since (the merchant stopped it: no new codes). The coupon's own dates
    and limit are not asked again: the customer was told at his order that a code comes on delivery, and a used-up
    coupon's code is refused when it is typed, as before. */
export async function giveNextCode(q: Q, accountId: string, orderId: string): Promise<boolean> {
  const { rows } = await q.query(
    `SELECT o.number, o.next_coupon, o.customer_phone_hash, o.customer_email_hash FROM store_orders o
      WHERE o.id = $1 AND o.account_id = $2 AND ${liveOrderSql("o")} AND o.next_coupon IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM store_next_codes n WHERE n.account_id = o.account_id AND n.order_number = o.number)`,
    [orderId, accountId],
  );
  const o = rows[0];
  if (!o) return false;
  const saved = await q.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-coupons'`, [accountId]);
  const list = parseList((saved.rows[0]?.value as string | undefined) ?? null, cleanCoupon);
  const coupon = list.find((c) => c.id === o.next_coupon && c.type === 3 && c.method !== "auto" && !!c.code);
  if (!coupon || !coupon.active) return false;
  const { discount_features } = await readSettings(["discount_features"] as const);
  if (!discountAllowed(coupon, discount_features)) return false;
  const hash = (v: unknown) => (typeof v === "string" && v ? v : null);
  return makeNextCode(q, accountId, coupon, { number: Number(o.number), phoneHash: hash(o.customer_phone_hash), emailHash: hash(o.customer_email_hash) }, list.map((d) => d.code));
}

/** The code an order came with while it can be used (the order live, the code not used): its "delivered" email, or
    null */
export async function nextCodeOfOrder(q: Q, accountId: string, number: number): Promise<{ code: string; ends: string } | null> {
  const { rows } = await q.query(
    `SELECT ${cols("n")} FROM store_next_codes n JOIN store_orders o ON o.account_id = n.account_id AND o.number = n.order_number
      WHERE n.account_id = $1 AND n.order_number = $2 AND n.used_order IS NULL AND ${liveOrderSql("o")} LIMIT 1`,
    [accountId, number],
  );
  return rows[0] ? { code: String(rows[0].code), ends: rowOf(rows[0]).ends } : null;
}

/** The code was used by an order (`by` its number) */
export async function useNextCode(q: Q, accountId: string, code: string, by: number): Promise<void> {
  await q.query(`UPDATE store_next_codes SET used_order = $3 WHERE account_id = $1 AND code = $2 AND used_order IS NULL`, [accountId, code, by]);
}

/** An order cancelled or refunded (`live` false) or brought back (`live` true): the code it used is given back or taken
    again. (The code it came with needs nothing here: it works only while that order is live, liveOrderSql.) */
export async function nextCodesFollowOrder(q: Q, accountId: string, number: number, usedCode: string | null, live: boolean): Promise<void> {
  if (!usedCode) return;
  if (live) await q.query(`UPDATE store_next_codes SET used_order = $3 WHERE account_id = $1 AND code = $2 AND used_order IS NULL`, [accountId, usedCode.toUpperCase(), number]);
  else await q.query(`UPDATE store_next_codes SET used_order = NULL WHERE account_id = $1 AND used_order = $2`, [accountId, number]);
}
