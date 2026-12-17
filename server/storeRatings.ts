import { cleanLine, cleanLines } from "@/components/safe";
import { isKnownCity } from "@/components/safeOrder";
import { RATING_TEXT_MAX, RATINGS_SHOWN, type ShownRating } from "@/components/storefront/ratingRules";
import { plainText, seal } from "./crypto";
import { db } from "./db";

/* Customers' ratings of their delivered orders (owner, 17 Dec 2026; the table: store_ratings in server/schema.ts).

   A shopper rates an order of his from his account on the store («الطلبات», components/storefront/ShopperAccount.tsx,
   POST /api/shopper/rating), once it was delivered, and can change his rating later. He chooses whether it may be shown
   on the store's page; only then does the store's reviews block show it (GET /api/public/store/<slug> carries the
   newest RATINGS_SHOWN of them, the designer's preview gets the same list from GET /api/store-ratings), with nothing
   about him but the first word of his order's name and his order's city when it is one of Jordan's cities. His mobile,
   full name, address and the order itself never leave the server. The name and the words are sealed. Deleting his
   shopper account deletes his ratings (server/shoppers.ts deleteShopper). */

/** The first word of a name, short: all of his name a rating ever shows */
const firstName = (name: string) => cleanLine(name, 80).trim().split(/\s+/)[0]?.slice(0, 20) ?? "";

/** Rates (or rates again) one of his delivered orders. `key`: the order's key on his orders page ("<slug>-<number>"). */
export async function rateOrder(me: { hash: string }, body: Record<string, unknown>): Promise<"ok" | "invalid" | "none" | "not-delivered"> {
  const key = typeof body.key === "string" ? body.key : "";
  const m = /^([a-z0-9-]{1,60})-(\d{1,9})$/i.exec(key);
  const stars = Number(body.stars);
  if (!m || !Number.isInteger(stars) || stars < 1 || stars > 5 || typeof body.show !== "boolean") return "invalid";
  if (body.text !== undefined && typeof body.text !== "string") return "invalid";
  const text = cleanLines(body.text ?? "", RATING_TEXT_MAX).trim();
  const pool = await db();
  /* only an order of his own (found by his mobile's fingerprint, never by what the page sends) */
  const { rows } = await pool.query(
    `SELECT o.id, o.account_id, o.status, o.customer_name, o.city
       FROM store_orders o JOIN shops s ON s.account_id = o.account_id
      WHERE o.shopper_hash = $1 AND lower(s.slug) = lower($2) AND o.number = $3 LIMIT 1`,
    [me.hash, m[1], Number(m[2])],
  );
  const o = rows[0] as { id: string; account_id: string; status: string; customer_name: string | null; city: string | null } | undefined;
  if (!o) return "none";
  if (o.status !== "delivered") return "not-delivered";
  const city = o.city && isKnownCity(o.city) ? o.city : "";
  await pool.query(
    `INSERT INTO store_ratings (order_id, account_id, stars, text, show_on_store, name, city)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (order_id) DO UPDATE SET stars = EXCLUDED.stars, text = EXCLUDED.text, show_on_store = EXCLUDED.show_on_store,
       name = EXCLUDED.name, city = EXCLUDED.city, updated_at = now()`,
    [o.id, o.account_id, stars, seal(text), body.show, seal(firstName(o.customer_name ?? "")) || null, plainText(city) || null],
  );
  return "ok";
}

/** The ratings a store's page may show: the ones their customers allowed, with words, newest first */
export async function shownRatings(accountId: string | number): Promise<ShownRating[]> {
  const { rows } = await (await db()).query(
    `SELECT stars, text, name, city FROM store_ratings
      WHERE account_id = $1 AND show_on_store AND text <> ''
      ORDER BY updated_at DESC LIMIT ${RATINGS_SHOWN}`,
    [accountId],
  );
  return (rows as { stars: number; text: string | null; name: string | null; city: string | null }[]).flatMap((r) => {
    const text = cleanLines(r.text ?? "", RATING_TEXT_MAX).trim();
    const stars = Number(r.stars);
    if (!text || !(stars >= 1 && stars <= 5)) return [];
    return [{ stars: stars as ShownRating["stars"], text, name: firstName(r.name ?? ""), city: r.city && isKnownCity(r.city) ? r.city : "" }];
  });
}
