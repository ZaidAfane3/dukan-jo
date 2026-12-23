import { randomInt } from "node:crypto";
import { nextCodeTerms, nextCouponOn } from "@/components/discounts";
import { cleanCoupon, parseList, storeToday, type Coupon } from "@/components/records";
import type { DiscountFeatures } from "@/components/diwan/platformSettings";
import { readSettings } from "./settings";

/* Next-order coupons (owner, decision #37, 17 Dec 2026; made on delivery: owner, 17 Dec 2026 later). The merchant makes
   one on the Discounts page («كوبون الطلب القادم»): a code prefix, what it takes off, and its days. The prefix itself is
   never a code anyone can type (components/discounts.ts and records.ts checkCoupon skip it).

   An order placed on the store's page while one runs (switched on, inside its dates, not used up, allowed by Bastah:
   components/discounts.ts runningNextCoupon) keeps that coupon's id (store_orders.next_coupon); the thank-you page and the «وصلنا طلبك» email
   only say a code comes once the order is delivered. When the order becomes delivered (the merchant's Orders page:
   server/storeOrders.ts setStoreOrderStatus; Bastah Ship's mark: server/shipOrders.ts markShipOrder), giveNextCode makes
   its one unique code (PREFIX + 6 letters/digits), kept in store_next_codes for that customer only (his mobile or email
   at the store), working at once and for the coupon's days, counted from the day its email goes (codeEnds). It is made once per order: delivered again after
   a move away gives the same code back, never a second one. It works at once; the customer sees it on the order in his
   account (server/shoppers.ts) and gets it in an email of its own within the hour (server/nextCodeEmails.ts; owner,
   17 Dec 2026), whether the store's "delivered" email is on or off.

   A card or CliQ order gives its code only once its payment is confirmed too (money rule, as before delivery-made codes):
   marked delivered while still unpaid, it gets its code when the merchant confirms the payment (server/storeOrders.ts
   confirmStoreOrderPayment; emailed within the hour like any other). Cash is paid at delivery.

   Whether a code can be used now has ONE answer, usableNextCode, asked everywhere a code is taken or shown: checkout
   (server/storeOrders.ts placeStoreOrder and the cart's coupon box, checkStoreCoupon), his account (server/shoppers.ts)
   and the email that gives it (nextCodeOfOrder, server/nextCodeEmails.ts). It can when it is not used, not past its
   last day, its coupon is still on (kept, switched on, allowed by Bastah: components/discounts.ts nextCouponOn) and not
   used up, and the order it came with is live (liveOrderSql, read from the order each time): an order moved away from
   delivered (cancelled, refunded, or back to out for delivery) stops its unused code, and it works again if the order is
   delivered again. It works once; an order that used it and is then cancelled or refunded gives it back
   (nextCodesFollowOrder). A code whose offer ended (its days, or the merchant's coupon) is refused as "offerEnded"
   (this offer has ended), never as an unknown code, so it never counts as a wrong guess.

   At checkout a code that works reads as an ordinary code (type 0) with the next-order coupon's terms and id (so its
   uses count on that coupon and its limit applies), its dates being its own days. */

type Q = { query: (sql: string, values: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

/* `live`: the order it came with is live now (liveOrderSql) */
export type NextCode = { code: string; couponId: string; orderNumber: number; phoneHash: string | null; emailHash: string | null; starts: string; ends: string; usedOrder: number | null; live: boolean };

/** Whether the order a code came with (`o`, a store_orders row in the query) is live: delivered, and paid when it is paid
    by card or CliQ (cash is paid at delivery). The one rule for making a code (giveNextCode), taking one at checkout
    (findNextCode), the email giving it (nextCodeOfOrder) and his account (server/shoppers.ts), all through usableNextCode: an unpaid order never
    hands out a working discount. The code stops while the order is anything else. */
export const liveOrderSql = (o: string) => `(${o}.status = 'delivered' AND (${o}.payment_method = 'cash' OR ${o}.payment_status = 'paid'))`;

/* letters and digits that can't be mistaken for each other (no 0/O, 1/I) */
const CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const SUFFIX = 6;

/** A store_next_codes row as read with nextCodeCols (and `live`) */
export const nextCodeRow = (r: Record<string, unknown>): NextCode => ({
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
export const nextCodeCols = (t = "store_next_codes") =>
  `${t}.code, ${t}.coupon_id, ${t}.order_number, ${t}.phone_hash, ${t}.email_hash, to_char(${t}.starts, 'YYYY-MM-DD') AS starts, to_char(${t}.ends, 'YYYY-MM-DD') AS ends, ${t}.used_order`;

/** The next-order code typed (any case, spaces left out) at this store, or null. `lock`: inside the order's transaction,
    so two orders can't both use it. */
export async function findNextCode(q: Q, accountId: string, typed: string, lock = false): Promise<NextCode | null> {
  const code = typed.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{7,20}$/.test(code)) return null;
  const { rows } = await q.query(
    `SELECT ${nextCodeCols("n")}, COALESCE(${liveOrderSql("o")}, false) AS live
       FROM store_next_codes n LEFT JOIN store_orders o ON o.account_id = n.account_id AND o.number = n.order_number
      WHERE n.account_id = $1 AND n.code = $2${lock ? " FOR UPDATE OF n" : ""}`,
    [accountId, code],
  );
  return rows[0] ? nextCodeRow(rows[0]) : null;
}

/** Whether a next-order code can be used now: THE one rule (see the top of this file), from its row, the store's coupons
    as saved and Bastah's discount switches. ok: the code as the checkout takes it, an ordinary code with its coupon's
    terms working on its own days. Else why not: "used" (by an order: said like a code that doesn't exist, as before),
    "offerEnded" (past its last day, or its coupon deleted, switched off, used up or not allowed by Bastah), "origin" (the
    order it came with is not live: no longer delivered, or its card/CliQ payment not confirmed). Who the coupon is for
    (new or returning customers) and once per customer are left out (components/discounts.ts nextCodeTerms): the code is
    made for one customer with an order he already received and works once, so neither could do anything but refuse a
    code he was promised (the Discounts page doesn't ask them). What is kept works the same for everyone it is shown to:
    its minimum (amount or pieces, which his cart can meet), its total limit (used up: "offerEnded" here, so his account
    and its email stop showing it too) and what it combines with. */
export type NextCodeUse = { ok: true; coupon: Coupon } | { ok: false; why: "used" | "offerEnded" | "origin" };
export function usableNextCode(row: NextCode, list: Coupon[], features: DiscountFeatures, today = storeToday()): NextCodeUse {
  if (row.usedOrder !== null) return { ok: false, why: "used" };
  const parent = list.find((c) => c.id === row.couponId);
  if (!nextCouponOn(parent, features) || usedUp(parent) || row.ends < today) return { ok: false, why: "offerEnded" };
  if (!row.live) return { ok: false, why: "origin" };
  const { startT: _s, endT: _e, from: _f, ...terms } = nextCodeTerms(parent);
  return { ok: true, coupon: { ...terms, type: 0, code: row.code, start: row.starts, end: row.ends, validDays: 0 } };
}

/** What usableNextCode needs besides the code: each store's coupons as saved (`accountIds`: the stores asked about) and
    Bastah's discount switches */
export async function nextCodeRules(q: Q, accountIds: string[]): Promise<{ lists: Map<string, Coupon[]>; features: DiscountFeatures }> {
  const ids = [...new Set(accountIds)];
  const lists = new Map<string, Coupon[]>(ids.map((id) => [id, []]));
  if (ids.length) {
    const { rows } = await q.query(`SELECT account_id, value FROM store_data WHERE account_id = ANY($1::bigint[]) AND key = 'seen-coupons'`, [ids]);
    for (const r of rows) lists.set(String(r.account_id), parseList((r.value as string | undefined) ?? null, cleanCoupon));
  }
  /* through the caller's connection (r3 PR #47: a read through the pool while it holds one, server/settings.ts Reader) */
  const { discount_features } = await readSettings(["discount_features"] as const, q);
  return { lists, features: discount_features };
}

/* a coupon whose limit (its codes' uses, all customers together) is reached: its codes are refused until he raises it */
const usedUp = (c: Coupon) => c.limit > 0 && c.used >= c.limit;

/** Whether an order placed while a next-order coupon ran (its `couponId`, store_orders.next_coupon) still gets a code it
    can use once delivered: that coupon still on (components/discounts.ts nextCouponOn, the rule giveNextCode makes codes
    by) and not used up (the rule usableNextCode takes and shows codes by), so a code is never promised that his account,
    its email and checkout would all refuse. The thank-you shown again and the «وصلنا طلبك» email say a code comes only
    while this is true. */
export async function nextCodeComes(q: Q, accountId: string, couponId: string | null): Promise<boolean> {
  if (!couponId) return false;
  const { lists, features } = await nextCodeRules(q, [accountId]);
  const coupon = lists.get(accountId)?.find((c) => c.id === couponId);
  return nextCouponOn(coupon, features) && !usedUp(coupon);
}

/** Whether the customer placing the order is the one the code was made for (his mobile or email at the store) */
export const nextCodeFor = (row: NextCode, phoneHash: string | null, emailHash: string | null) =>
  (!!row.phoneHash && row.phoneHash === phoneHash) || (!!row.emailHash && row.emailHash === emailHash);

/* SAMPLE (owner, 17 Dec 2026: "within an hour"): how long after the delivered mark the code's email goes
   (server/nextCodeEmails.ts). It leaves a moment to undo a delivered mark made by mistake (an order moved away from
   delivered is no longer live, and its code is not sent), and with the sweep every minute keeps the email well inside
   the hour. */
export const CODE_EMAIL_AFTER_MINUTES = 30;
/* room for the sweep's minute and the emails ahead of it, so one due just before midnight counts from the next day */
const EMAIL_ROOM_MINUTES = 5;

/** The last day of a code made at `made`: its coupon's days, the day its email goes counted as the first (Jordan's
    dates). That day is today, except for a code made shortly before midnight: a 1-day code made at 23:45 works through
    the next day, instead of ending before its email went. */
export function codeEnds(validDays: number, made = Date.now()): string {
  const last = new Date(`${storeToday(new Date(made + (CODE_EMAIL_AFTER_MINUTES + EMAIL_ROOM_MINUTES) * 60_000))}T00:00:00Z`);
  last.setUTCDate(last.getUTCDate() + Math.max(1, validDays) - 1);
  return last.toISOString().slice(0, 10);
}

/* Makes a unique code (inside the delivery's transaction): the coupon's prefix and 6 random letters/digits, never one of
   the store's own codes or another code made before, working from today (the delivery day) to codeEnds */
async function makeNextCode(q: Q, accountId: string, coupon: Coupon, o: { number: number; phoneHash: string | null; emailHash: string | null }, taken: string[]): Promise<boolean> {
  const starts = storeToday();
  const ends = codeEnds(coupon.validDays);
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
    next-order coupon ran, already has its code (delivered before: the same code works again), or its coupon is no
    longer on (components/discounts.ts nextCouponOn: deleted, switched off or not allowed by Bastah since). The coupon's own dates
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
  const { lists, features } = await nextCodeRules(q, [accountId]);
  const list = lists.get(accountId) ?? [];
  const coupon = list.find((c) => c.id === o.next_coupon);
  if (!nextCouponOn(coupon, features)) return false;
  const hash = (v: unknown) => (typeof v === "string" && v ? v : null);
  return makeNextCode(q, accountId, coupon, { number: Number(o.number), phoneHash: hash(o.customer_phone_hash), emailHash: hash(o.customer_email_hash) }, list.map((d) => d.code));
}

/** The code an order came with while it can be used (usableNextCode): what its email gives (server/nextCodeEmails.ts), or null */
export async function nextCodeOfOrder(q: Q, accountId: string, number: number): Promise<{ code: string; ends: string } | null> {
  const { rows } = await q.query(
    `SELECT ${nextCodeCols("n")}, COALESCE(${liveOrderSql("o")}, false) AS live
       FROM store_next_codes n LEFT JOIN store_orders o ON o.account_id = n.account_id AND o.number = n.order_number
      WHERE n.account_id = $1 AND n.order_number = $2 LIMIT 1`,
    [accountId, number],
  );
  if (!rows[0]) return null;
  const row = nextCodeRow(rows[0]);
  const { lists, features } = await nextCodeRules(q, [accountId]);
  return usableNextCode(row, lists.get(accountId) ?? [], features).ok ? { code: row.code, ends: row.ends } : null;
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
