import { lineColour, type LineColour } from "@/components/safeOrder";
import { lineName } from "@/components/productWords";
import type { ReceiptOrder } from "./emailWords";
import { mailLangOf } from "./storeEnglish";

/* One store order as its emails show it (server/emailWords.ts orderReceipt): the order's own saved lines, amounts, way
   to pay and city, read from store_orders when the email goes, so the email says exactly what the order holds. Used by
   the store's order emails to its customer (server/orderNotices.ts) and Bastah's "new order" email to the merchant
   (server/notify.ts). The customer's phone number and street address are not read: neither email shows them. Private
   fields (the name, the email, the city) are sealed in the table and come back opened (server/db.ts). */

type Q = { query: (sql: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

export type OrderForEmail = ReceiptOrder & { email: string; lang: "ar" | "en" | null };

const text = (v: unknown) => (v == null ? "" : String(v));

/* the saved lines as the order keeps them ({ name, qty, price, size?, image? }; image: the product's first picture when
   the order was placed, server/storeOrders.ts catalogOf): anything else in them is left out */
/* `lang`: the language of the customer the email goes to (each name as it was in it when he bought it:
   components/productWords.ts); null for the merchant's own email, which says the main names */
function linesOf(v: unknown, lang: "ar" | "en" | null): ReceiptOrder["items"] {
  const list = Array.isArray(v) ? v : [];
  return list
    .filter((it): it is Record<string, unknown> => !!it && typeof it === "object")
    .map((it) => ({
      name: lang ? lineName(it, lang) : text(it.name),
      qty: Number(it.qty) || 0,
      price: Number(it.price) || 0,
      ...(typeof it.size === "string" && it.size.trim() ? { size: it.size } : {}),
      ...(lineColour(it.colour) ? { colour: lineColour(it.colour) as LineColour } : {}),
      ...(typeof it.image === "string" && it.image ? { image: it.image } : {}),
    }))
    .filter((it) => it.name && it.qty > 0);
}

/* the discounts the order got, as kept with it (store_orders.discounts), for the receipt's rows: the ones that took
   something off the products or the order, and the free delivery ones apart. undefined: an older order without them */
function discountsOf(v: unknown): ReceiptOrder["discounts"] {
  if (!Array.isArray(v) || !v.length) return undefined;
  return v.flatMap((d) => {
    if (!d || typeof d !== "object") return [];
    const ship = d.dtype === "ship";
    return ship || Number(d.amount) > 0 ? [{ code: text(d.code).trim(), name: text(d.name).trim(), ship }] : [];
  });
}

/** The order `by` (its id, or its number in the store) of `accountId`, ready for an email (`store`: the store's name as
    its pages show it; `reader`: who the email goes to), or null when there is none */
export async function orderForEmail(q: Q, accountId: string, by: { id: string } | { number: number }, store: string, reader: "customer" | "merchant" = "merchant"): Promise<OrderForEmail | null> {
  const where = "id" in by ? "id = $1" : "number = $1";
  const { rows } = await q.query(
    `SELECT number, created_at, items, subtotal, discount, delivery_fee, total, coupon, discounts, fulfil, ship_by, fee_open, city,
            payment_method, customer_name, customer_email, lang
       FROM store_orders WHERE ${where} AND account_id = $2`,
    ["id" in by ? by.id : by.number, accountId],
  );
  const r = rows[0];
  if (!r) return null;
  /* a customer's email goes in the store's own language when it has one only (server/storeEnglish.ts) */
  const lang = reader === "customer" ? await mailLangOf(q, accountId, r.lang) : r.lang === "en" || r.lang === "ar" ? r.lang : null;
  return {
    number: Number(r.number),
    store,
    name: text(r.customer_name).trim(),
    at: r.created_at instanceof Date ? r.created_at : text(r.created_at),
    items: linesOf(r.items, reader === "customer" ? (lang ?? "ar") : null),
    subtotal: text(r.subtotal) || "0",
    discount: text(r.discount) || "0",
    delivery: text(r.delivery_fee) || "0",
    total: text(r.total) || "0",
    coupon: text(r.coupon) || null,
    discounts: discountsOf(r.discounts),
    pay: text(r.payment_method),
    fulfil: text(r.fulfil),
    shipBy: r.ship_by == null ? null : text(r.ship_by),
    feeOpen: r.fee_open === true,
    city: text(r.city) || null,
    email: text(r.customer_email).trim(),
    lang,
  };
}
