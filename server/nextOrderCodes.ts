import { randomInt } from "node:crypto";
import { discountAllowed } from "@/components/discounts";
import { couponDates, storeToday, type Coupon } from "@/components/records";
import type { DiscountFeatures } from "@/components/diwan/platformSettings";

/* Next-order coupons (owner, decision #37, 17 Dec 2026). The merchant makes one on the Discounts page («كوبون الطلب
   القادم»): a code prefix, what it takes off, and its days. The prefix itself is never a code anyone can type
   (components/discounts.ts and records.ts checkCoupon skip it). Instead, each order placed on the store's page while
   it runs (switched on, inside its dates, not used up, allowed by Bastah) gets one unique code made from that prefix
   (PREFIX + 6 letters/digits), kept in store_next_codes for that customer only (his mobile or email at the store), for
   his next order, working from that order's day for the coupon's days. The thank-you page and the «وصلنا طلبك» email
   tell him the code. It works once; an order cancelled or refunded gives it back, and the code an order came with works
   only while that order is live (liveOrderSql: not cancelled or refunded, and paid when it is paid by card or CliQ), read
   from the order itself each time the code is typed, so an unpaid order can't hand out a discount.

   A code typed at checkout that is not one of the store's own is looked up here (issuedCoupon): it reads as an ordinary
   code (type 0) with the next-order coupon's terms and id (so its uses count on that coupon and its limit applies), its
   dates being its own days. */

type Q = { query: (sql: string, values: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

/* `live`: the order it came with is live now (liveOrderSql) */
export type NextCode = { code: string; couponId: string; orderNumber: number; phoneHash: string | null; emailHash: string | null; starts: string; ends: string; usedOrder: number | null; off: boolean; live: boolean };

/** Whether the order a code came with (`o`, a store_orders row) is live: not cancelled or refunded, and a card or CliQ
    order only once its payment is confirmed (a cash order is a real order from the start: it is paid on delivery) */
const liveOrderSql = (o: string) => `(${o}.status NOT IN ('cancelled', 'refunded') AND (${o}.payment_method = 'cash' OR ${o}.payment_status = 'paid'))`;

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
  off: r.off === true,
  live: r.live === true,
});
/* (`t`: the table's name in the query, so a join can't make a column ambiguous) */
const cols = (t = "store_next_codes") =>
  `${t}.code, ${t}.coupon_id, ${t}.order_number, ${t}.phone_hash, ${t}.email_hash, to_char(${t}.starts, 'YYYY-MM-DD') AS starts, to_char(${t}.ends, 'YYYY-MM-DD') AS ends, ${t}.used_order, ${t}.off`;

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
    the order it came with is not live (waiting for its card or CliQ payment, cancelled or refunded): the cart says so
    (CouponRefusal "origin"). Its coupon switched off, used up or not allowed by Bastah is refused by the checkout's own
    rules. Who the coupon is for (new or returning customers) is left out: the code is made for one customer with an order
    he already placed, so "new customers only" could never let him use it (the Discounts page doesn't ask it). */
export function issuedCoupon(row: NextCode, list: Coupon[]): Coupon | "origin" | null {
  if (row.usedOrder !== null) return null;
  const parent = list.find((c) => c.id === row.couponId && c.type === 3 && c.method !== "auto");
  if (!parent) return null;
  if (!row.live || row.off) return "origin";
  const { startT: _s, endT: _e, from: _f, who: _w, ...terms } = parent;
  return { ...terms, type: 0, code: row.code, start: row.starts, end: row.ends, validDays: 0 };
}

/** Whether the customer placing the order is the one the code was made for (his mobile or email at the store) */
export const nextCodeFor = (row: NextCode, phoneHash: string | null, emailHash: string | null) =>
  (!!row.phoneHash && row.phoneHash === phoneHash) || (!!row.emailHash && row.emailHash === emailHash);

/** The next-order coupon an order placed now gets a code from: the first one running, or none */
export function runningNextCoupon(list: Coupon[], features: DiscountFeatures): Coupon | null {
  return list.find((c) => c.type === 3 && c.method !== "auto" && c.active && !!c.code && couponDates(c) === "now" && !(c.limit > 0 && c.used >= c.limit) && discountAllowed(c, features)) ?? null;
}

/** Makes the unique code of an order (inside its transaction): the coupon's prefix and 6 random letters/digits, never
    one of the store's own codes or another code made before. Answers the code and its last day. */
export async function makeNextCode(q: Q, accountId: string, coupon: Coupon, o: { number: number; phoneHash: string | null; emailHash: string | null }, taken: string[]): Promise<{ code: string; ends: string } | null> {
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
    if (rows.length) return { code, ends };
  }
  return null;
}

/** The code an order came with (for its thank-you again, and its «وصلنا طلبك» email), or null */
export async function nextCodeOfOrder(q: Q, accountId: string, number: number): Promise<{ code: string; ends: string } | null> {
  const { rows } = await q.query(`SELECT ${cols()} FROM store_next_codes WHERE account_id = $1 AND order_number = $2 AND NOT off LIMIT 1`, [accountId, number]);
  return rows[0] ? { code: String(rows[0].code), ends: rowOf(rows[0]).ends } : null;
}

/** The code was used by an order (`by` its number) */
export async function useNextCode(q: Q, accountId: string, code: string, by: number): Promise<void> {
  await q.query(`UPDATE store_next_codes SET used_order = $3 WHERE account_id = $1 AND code = $2 AND used_order IS NULL`, [accountId, code, by]);
}

/** An order cancelled or refunded (`live` false) or brought back (`live` true): the code it used is given back or taken
    again, and the code it came with stops or works again */
export async function nextCodesFollowOrder(q: Q, accountId: string, number: number, usedCode: string | null, live: boolean): Promise<void> {
  if (usedCode) {
    if (live) await q.query(`UPDATE store_next_codes SET used_order = $3 WHERE account_id = $1 AND code = $2 AND used_order IS NULL`, [accountId, usedCode.toUpperCase(), number]);
    else await q.query(`UPDATE store_next_codes SET used_order = NULL WHERE account_id = $1 AND used_order = $2`, [accountId, number]);
  }
  await q.query(`UPDATE store_next_codes SET off = $3 WHERE account_id = $1 AND order_number = $2`, [accountId, number, !live]);
}
