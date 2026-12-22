import { cleanLine, cleanLines, cutText } from "@/components/safe";
import { isKnownCity } from "@/components/safeOrder";
import { RATING_TEXT_MAX, RATINGS_SHOWN, type ShownRating } from "@/components/storefront/ratingRules";
import { plainText, seal } from "./crypto";
import { db } from "./db";

/* Customers' ratings of their delivered orders (owner, 17 Dec 2026; the table: store_ratings in server/schema.ts).

   A shopper rates an order of his from his account on the store («الطلبات», components/storefront/ShopperAccount.tsx,
   POST /api/shopper/rating), once it was delivered, and can change his rating later. He chooses whether it may be shown
   on the store's page; only then, and only while the order is delivered (one refunded or cancelled since is not), does
   the store's reviews block show it. Whatever the order's status now, he can always hide his rating or delete it (GET /api/public/store/<slug> carries the
   newest RATINGS_SHOWN of them, the designer's preview gets the same list from GET /api/store-ratings), with nothing
   about him but the first word of his order's name and his order's city when it is one of Jordan's cities. His mobile,
   full name, address and the order itself never leave the server. The name and the words are sealed. Deleting his
   shopper account deletes his ratings (server/shoppers.ts deleteShopper). */

/** The first word of a name, short: all of his name a rating ever shows */
const firstName = (name: string) => cutText(cleanLine(name, 80).trim().split(/\s+/)[0] ?? "", 20);

/** What rating an order answers: `result` "ok" (rated as sent, or deleted), "shown-only" (the order is no longer
    delivered: only `show` was saved, his stars and words stayed as they were), "not-delivered" (not delivered and never
    rated: nothing saved), or a refusal; with the order's `status` now and its `rating` as saved (null: none), so his
    account shows what really happened and never says "sent" for stars or words that were not saved. */
export type RateAnswer = { result: "ok" | "shown-only" | "not-delivered" | "invalid" | "none"; status?: string; rating?: { stars: number; text: string; show: boolean } | null };

/** Rates (or rates again) one of his delivered orders. `key`: the order's key on his orders page ("<slug>-<number>").
    `remove: true` deletes his rating of it instead, and an order no longer delivered (refunded, cancelled, moved back)
    only takes `show` for the rating he gave: whatever its status, he can always hide or delete it. */
export async function rateOrder(me: { hash: string }, body: Record<string, unknown>): Promise<RateAnswer> {
  const key = typeof body.key === "string" ? body.key : "";
  const m = /^([a-z0-9-]{1,60})-(\d{1,9})$/i.exec(key);
  const stars = Number(body.stars);
  const remove = body.remove === true;
  if (!m || (!remove && (!Number.isInteger(stars) || stars < 1 || stars > 5 || typeof body.show !== "boolean"))) return { result: "invalid" };
  if (body.text !== undefined && typeof body.text !== "string") return { result: "invalid" };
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
  if (!o) return { result: "none" };
  const status = o.status;
  if (remove) {
    await pool.query(`DELETE FROM store_ratings WHERE order_id = $1`, [o.id]);
    return { result: "ok", status, rating: null };
  }
  if (status !== "delivered") {
    /* only whether it shows: his stars and words stay as he gave them while the order was delivered */
    const { rows: kept } = await pool.query(`UPDATE store_ratings SET show_on_store = $2, updated_at = now() WHERE order_id = $1 RETURNING stars, text, show_on_store`, [o.id, body.show]);
    const r = kept[0] as { stars: number; text: string | null; show_on_store: boolean } | undefined;
    if (!r) return { result: "not-delivered", status, rating: null };
    return { result: "shown-only", status, rating: { stars: Number(r.stars), text: cleanLines(r.text ?? "", RATING_TEXT_MAX), show: r.show_on_store === true } };
  }
  const city = o.city && isKnownCity(o.city) ? o.city : "";
  await pool.query(
    `INSERT INTO store_ratings (order_id, account_id, stars, text, show_on_store, name, city)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (order_id) DO UPDATE SET stars = EXCLUDED.stars, text = EXCLUDED.text, show_on_store = EXCLUDED.show_on_store,
       name = EXCLUDED.name, city = EXCLUDED.city, updated_at = now()`,
    [o.id, o.account_id, stars, seal(text), body.show, seal(firstName(o.customer_name ?? "")) || null, plainText(city) || null],
  );
  return { result: "ok", status, rating: { stars, text, show: body.show === true } };
}

/** The ratings a store's page may show: the ones their customers allowed, with words, of orders delivered now, newest first */
export async function shownRatings(accountId: string | number): Promise<ShownRating[]> {
  const { rows } = await (await db()).query(
    `SELECT r.stars, r.text, r.name, r.city FROM store_ratings r
       JOIN store_orders o ON o.id = r.order_id AND o.account_id = r.account_id AND o.status = 'delivered'
      WHERE r.account_id = $1 AND r.show_on_store AND r.text <> ''
      ORDER BY r.updated_at DESC LIMIT ${RATINGS_SHOWN}`,
    [accountId],
  );
  return (rows as { stars: number; text: string | null; name: string | null; city: string | null }[]).flatMap((r) => {
    const text = cleanLines(r.text ?? "", RATING_TEXT_MAX).trim();
    const stars = Number(r.stars);
    if (!text || !(stars >= 1 && stars <= 5)) return [];
    return [{ stars: stars as ShownRating["stars"], text, name: firstName(r.name ?? ""), city: r.city && isKnownCity(r.city) ? r.city : "" }];
  });
}
