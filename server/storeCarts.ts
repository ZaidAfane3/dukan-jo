import { timingSafeEqual } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { jordanMobile } from "@/components/phone";
import { cartSteps, CART_AUTO_DEFAULT, checkCartAuto, cleanCartText, fitCartAuto, laterHours, type CartAuto, type CartAutoProblem } from "@/components/cartReminderRules";
import { discountAllowed } from "@/components/discounts";
import { cleanCoupon, couponDates, nextOrderEnded, parseList, type Coupon } from "@/components/records";
import { cleanText } from "@/components/safe";
import { cleanSetup } from "@/components/safeAccount";
import { maskEmail } from "@/components/safeEmail";
import { colourIdOf, ORDER_LIMITS, priceCart, sizeName, toFils, visitorEmail } from "@/components/safeOrder";
import { SITE_HOST } from "@/components/siteAddress";
import { ratePercent } from "@/components/storeNumbers";
import { blind, emailKey, plainDeep, seal } from "./crypto";
import { db } from "./db";
import { emailOn, sendEmail } from "./email";
import { htmlOf } from "./emailLayout";
import { reminderEmail } from "./emailWords";
import { resendTurn } from "./resendPace";
import { readSetting } from "./settings";
import { catalogOf, findShop, isOpen } from "./storeOrders";
import { langIn, storeLangOf } from "./storeEnglish";
import type { StoreLanguage } from "@/components/storeEnglish";
import { ordersPaused, planHas, planOf, planRefusal, planRemindersSql } from "./plans";
import { ordersPausedSql } from "./planRenewals";

/* Carts customers leave on a store (table store_carts, server/schema.ts), for Marketing > Abandoned carts.

   The public store keeps a visitor's basket in his browser (components/storefront/visitorBasket.ts). Once he has typed
   a valid email or Jordan mobile at checkout, the cart also sends the basket here (POST /api/public/store/<link>/cart,
   a few seconds after each change), under a random key his browser keeps for this store. Only what the merchant needs
   is kept: the lines, priced here from the store's own products (never the browser's prices), the contact (sealed), the
   name he typed (sealed), the city he picked (sealed: the merchant's cart card says where the cart is from, as the
   owner's mock-up of 8 Dec 2026 shows) and the language he shopped in. Nothing about his address or note.

   - A cart with no change for CART_IDLE_MINUTES counts as abandoned: the merchant sees it, and his automatic reminders
     may go to it. It
     still does when he comes back to it later (abandoned_at), so an order then counts as recovered.
   - Placing an order ends it (cartsRecovered, from server/storeOrders.ts in the order's own transaction): the cart of
     the checkout's key, and any open cart in this store with the same email or mobile, are marked recovered. A "Buy it
     now" order leaves the basket as it is, so it ends only the carts whose products are all in it.
   - Emptying the basket (or clearing both email and mobile) deletes the open cart.
   - Carts untouched for CART_KEEP_DAYS are deleted.

   Reminders are automatic only (owner, 16 Dec 2026: «تذكيرات تلقائية», no button that sends to all, so it limits spam):
   the merchant turns them on and picks when each goes and what is in it (components/cartReminderRules.ts, table
   store_cart_auto), and the sweep below sends each one when it is due. A reminder is an email only (WhatsApp is not
   built: a cart with only a mobile can't be reminded yet). Each email carries a link back to the store that fills the
   basket again (?cart=<id>-<signature>, cartFromLink): the signature is a keyed fingerprint of the cart, so a link can't
   be made up for another cart, and it holds as long as the cart is kept. Limits, all here on the server, their numbers
   from Diwan (platform setting cart_reminders: on, max, gapHours, storeDay, addressDay): at most `max` reminders a cart
   and never two closer than `gapHours`; only for a cart abandoned, not recovered, with an email, left after the
   merchant turned reminders on; and per store and per email address across Bastah in 24 hours, so no store can use
   reminders to flood a mailbox. Diwan's switch off: none goes. */

/** A cart with no change for this long counts as abandoned */
export const CART_IDLE_MINUTES = 60;
/** Carts untouched for this long are deleted */
export const CART_KEEP_DAYS = 30;
/* the most carts one store keeps: a script can't fill the database through one store (its open carts still update) */
const CARTS_MAX = 20_000;
/* one page of the merchant's list (the next ones come with "Show more") */
const LIST_PAGE = 100;
/* where a page ends: the last cart's change time as Postgres writes it (to the microsecond) and its id */
const CURSOR = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,6})?[+-]\d{2}(?::\d{2})?)\|(\d{1,18})$/;

/* a city's name as the checkout lists them (Cart.tsx keeps 60) */
const CITY_MAX = 60;

/* the browser's key for its basket: letters, digits and dashes (a random UUID), as a checkout's key */
const KEY = /^[A-Za-z0-9-]{16,64}$/;
const LINK = /^(\d{1,18})-([0-9a-f]{32})$/;

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const parse = (v: string | undefined): unknown => {
  if (v == null) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

/* fingerprints made for one shop only, so a copy of the database can't tell that the same person shopped in two stores */
const keyHash = (accountId: string, key: string) => blind(`cart:${accountId}:${key}`);
const emailHash = (accountId: string, email: string) => blind(`cart-email:${accountId}:${email}`);
const phoneHash = (accountId: string, phone: string) => blind(`cart-phone:${accountId}:${phone}`);
/* the signature of a cart's link (see above) */
const linkSig = (accountId: string, cartId: string) => blind(`cart-link:${accountId}:${cartId}`).slice(0, 32);

/** The address in a reminder that opens the store with this cart in the basket */
export const cartLink = (slug: string, accountId: string, cartId: string) => `https://${SITE_HOST}/${slug}?cart=${cartId}-${linkSig(accountId, cartId)}`;

/* the cart a reminder's link names (<id>-<signature>), when the signature is this store's own for that cart; else null */
function linkedCart(accountId: string, link: unknown): string | null {
  const m = typeof link === "string" ? LINK.exec(link) : null;
  if (!m) return null;
  const want = Buffer.from(linkSig(accountId, m[1]));
  const got = Buffer.from(m[2]);
  return want.length === got.length && timingSafeEqual(want, got) ? m[1] : null;
}

/* how many earlier keys a cart taken over remembers (moved_from: see takeOverReminded) */
const MOVED_KEEP = 5;
/* a key a cart was taken over from: its saves follow that cart (and end with it) while the key has no cart of its own */
const MOVED_FROM = `moved_from @> ARRAY[$2]::text[]`;

/* old carts go now and then, on a save (as sessions and codes, server/auth.ts) */
function purgeSometimes(q: { query: PoolClient["query"] }) {
  if (Math.random() < 0.02) q.query(`DELETE FROM store_carts WHERE updated_at < now() - make_interval(days => $1)`, [CART_KEEP_DAYS]).catch(() => {});
}

export type CartSaveResult =
  | { status: 200; body: { result: "ok" } }
  | { status: 400; body: { result: "invalid" } }
  | { status: 404; body: { result: "none" } }
  /* ended: this key's cart was already ended by an order (maybe placed on another device, from a reminder's link):
     nothing was kept, and the browser starts a new key for this basket. bought: the basket sent is the one the order
     ended (not sent again until it changes) */
  | { status: 409; body: { result: "closed" } | { result: "ended"; bought: boolean } };

/* the same products, sizes and quantities (names, prices and pictures may have changed since). Compared with the basket
   as priced now and as sent: the order just placed may have taken the stock that cut a quantity */
function sameLines(stored: unknown, items: { id?: unknown; qty?: unknown; size?: unknown; colour?: unknown }[]): boolean {
  const fp = (list: { id?: unknown; qty?: unknown; size?: unknown; colour?: unknown }[]) =>
    JSON.stringify(list.map((it) => [Number(it.id), Number(it.qty), sizeName(it.size), colourIdOf(it.colour)]).sort());
  return Array.isArray(stored) && stored.length > 0 && fp(stored.filter(isObj)) === fp(items);
}

/** Whether everything in a kept cart is in an order: each product, size and colour, at least as many */
export function cartInOrder(stored: unknown, order: { id?: unknown; qty?: unknown; size?: unknown; colour?: unknown }[]): boolean {
  if (!Array.isArray(stored) || !stored.length || !stored.every(isObj)) return false;
  const of = (it: { id?: unknown; size?: unknown; colour?: unknown }) => JSON.stringify([Number(it.id), sizeName(it.size), colourIdOf(it.colour)]);
  const left = new Map<string, number>();
  for (const it of order) left.set(of(it), (left.get(of(it)) ?? 0) + Number(it.qty));
  return stored.every((it) => {
    const n = (left.get(of(it)) ?? 0) - Number(it.qty);
    left.set(of(it), n);
    return n >= 0;
  });
}

/** A visitor's basket, from the public store: { key, lines: [{ id, qty, size? }], email?, phone?, name?, lang }. Kept
    when it has something the store sells and a valid email or mobile; an empty basket, or one with neither, deletes
    the open cart of that key. email or phone left out (or null): the cart keeps the one it has (he is still typing
    it); sent empty or invalid: it is cleared. A cart already ended by an order is never changed again: "ended", and the
    browser starts a new key. */
/** `newCart`: taken before a cart is added for a new key (the route's cap per connection and store, so one visitor
    can't fill a store's reminder day with made-up addresses); it gives a function that gives the try back when nothing
    was added, or null when the cap is used up (the basket is then simply not kept: the shopper sees nothing) */
export async function saveStoreCart(
  slug: unknown,
  body: Record<string, unknown>,
  opts: { newCart?: () => (() => void) | null } = {},
): Promise<CartSaveResult> {
  const key = typeof body.key === "string" && KEY.test(body.key) ? body.key : null;
  const lines = Array.isArray(body.lines) ? body.lines : null;
  if (!key || !lines || lines.length > ORDER_LIMITS.lines) return { status: 400, body: { result: "invalid" } };
  /* what the save says of each contact: kept as it is (left out), or set to this ("" clears it) */
  const keepEmail = body.email === undefined || body.email === null;
  const keepPhone = body.phone === undefined || body.phone === null;
  const email = keepEmail ? "" : visitorEmail(body.email);
  const mobile = keepPhone ? "" : jordanMobile(typeof body.phone === "string" ? body.phone.trim() : "");
  const phone = mobile ? `+962${mobile}` : "";
  const name = cleanText(body.name, ORDER_LIMITS.name).replace(/\s+/g, " ").trim();
  /* left out (an older page): the cart keeps the city it has */
  const keepCity = body.city === undefined || body.city === null;
  const city = keepCity ? "" : cleanText(body.city, CITY_MAX).replace(/\s+/g, " ").trim();

  const pool = await db();
  const shop = await findShop(pool, slug);
  if (!shop) return { status: 404, body: { result: "none" } };
  if (!isOpen(shop)) return { status: 409, body: { result: "closed" } };
  const id = shop.account_id;
  /* the language he shops in (his reminder's), the store's own for a store in one language (server/storeEnglish.ts) */
  const languages = await storeLangOf(pool, id);
  const lang = langIn(languages, body.lang) ?? "ar";
  const kh = keyHash(id, key);
  purgeSometimes(pool);
  const drop = async () => {
    const own = await pool.query(`DELETE FROM store_carts WHERE account_id = $1 AND key_hash = $2 AND recovered_at IS NULL`, [id, kh]);
    /* no cart of its own: the cart another device took over from this key (its saves go there, below) ends too, so
       emptying the basket here stops its reminders as the email says */
    if (!own.rowCount)
      await pool.query(
        `DELETE FROM store_carts WHERE id = (SELECT id FROM store_carts WHERE account_id = $1 AND recovered_at IS NULL AND ${MOVED_FROM} ORDER BY updated_at DESC, id DESC LIMIT 1)
           AND account_id = $1 AND recovered_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM store_carts o WHERE o.account_id = $1 AND o.key_hash = $2)`,
        [id, kh],
      );
    /* the basket a reminder's link filled was emptied (on another device, say, under a key with no cart of its own):
       the cart that link names ends too, so its reminders stop as the email says. Its signature is the proof */
    const linked = lines?.length === 0 ? linkedCart(id, body.link) : null;
    if (linked) await pool.query(`DELETE FROM store_carts WHERE id = $1 AND account_id = $2 AND recovered_at IS NULL`, [linked, id]);
    return { status: 200 as const, body: { result: "ok" as const } };
  };
  /* both contacts cleared (one still being typed keeps what the cart has: checked after the save below) */
  if (!lines.length || (!email && !phone && !keepEmail && !keepPhone)) return drop();

  /* priced from the store's saved products, as an order is (server/storeOrders.ts): what it sells now, at its prices */
  const saved = await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [id]);
  /* (with Diwan's product colours off, every product as having none, as the order is priced) */
  const { catalog, images } = catalogOf(parse(saved.rows[0]?.value as string | undefined), { colours: (await readSetting("product_colours")).on });
  const priced = priceCart(lines as { id: unknown; qty: unknown; size?: unknown; colour?: unknown }[], catalog);
  if (!priced.items.length) return drop();
  /* worth more than one order can be: it can't be ordered as it is (the checkout says so), so no reminder of it either */
  if (priced.subtotal > ORDER_LIMITS.total) return drop();
  /* a colour with its own picture shows it */
  const items = priced.items.map((it) => {
    const image = (it.colour ? images.get(`${it.id}|${it.colour.id}`) : undefined) ?? images.get(it.id);
    return { ...it, ...(image ? { image } : {}) };
  });

  const values = [
    id, kh, email ? seal(email) : null, email ? emailHash(id, email) : null, phone ? seal(phone) : null, phone ? phoneHash(id, phone) : null,
    name ? seal(name) : null, lang, JSON.stringify(plainDeep(items)), priced.subtotal, city ? seal(city) : null,
  ];
  /* a reminded cart of this address is taken over only with its own reminder's link (the browser keeps the one it was
     opened with and sends it with its saves) */
  if (email) await takeOverReminded(pool, id, kh, emailHash(id, email), body.link);
  /* its own open cart first (always, even at the store's ceiling); a new one only under the ceiling. A contact left
     out keeps the cart's own. Saved again after an hour with no change (he came back to it): it was abandoned, and
     abandoned_at keeps that, so it stays in the merchant's list (and counts as recovered if he orders now) although
     its last change is new. */
  const update = (target: string, keepE: boolean, keepP: boolean) =>
    pool.query(
      `UPDATE store_carts SET email = CASE WHEN $12::boolean THEN email ELSE $3 END, email_hash = CASE WHEN $12::boolean THEN email_hash ELSE $4 END,
              phone = CASE WHEN $13::boolean THEN phone ELSE $5 END, phone_hash = CASE WHEN $13::boolean THEN phone_hash ELSE $6 END,
              name = $7, lang = $8, items = $9::jsonb, subtotal = $10, city = CASE WHEN $14::boolean THEN city ELSE $11 END,
              abandoned_at = COALESCE(abandoned_at, CASE WHEN updated_at < now() - make_interval(mins => ${CART_IDLE_MINUTES}) THEN now() END),
              updated_at = now()
        WHERE account_id = $1 AND recovered_at IS NULL AND ${target}
        RETURNING email IS NULL AND phone IS NULL AS bare`,
      [...values, keepE, keepP, keepCity],
    );
  let changed = await update(`key_hash = $2`, keepEmail, keepPhone);
  /* no cart of its own: a key whose cart another device took over (its reminder's link, below) saves into that cart, so
     the address keeps one cart and one run of reminders. A contact it clears there is kept (the other device has it). */
  if (!changed.rowCount)
    changed = await update(
      `id = (SELECT id FROM store_carts WHERE account_id = $1 AND recovered_at IS NULL AND ${MOVED_FROM} ORDER BY updated_at DESC, id DESC LIMIT 1)
       AND NOT EXISTS (SELECT 1 FROM store_carts o WHERE o.account_id = $1 AND o.key_hash = $2)`,
      keepEmail || !email,
      keepPhone || !phone,
    );
  /* the one contact it had was cleared while the other is still being typed: nothing left to reach him by */
  if (changed.rows[0]?.bare) return drop();
  if (!changed.rowCount) {
    /* a new cart needs a contact given now, and the key no cart was taken over from (that one's order ended it) */
    const giveBack = email || phone ? (opts.newCart ? opts.newCart() : () => {}) : null;
    if (email || phone ? !giveBack : false) return { status: 200, body: { result: "ok" } };
    const added = giveBack
      ? await pool.query(
          `INSERT INTO store_carts (account_id, key_hash, email, email_hash, phone, phone_hash, name, lang, items, subtotal, city)
             SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11
              WHERE (SELECT count(*) FROM store_carts WHERE account_id = $1) < ${CARTS_MAX}
                AND NOT EXISTS (SELECT 1 FROM store_carts WHERE account_id = $1 AND ${MOVED_FROM})
           ON CONFLICT (account_id, key_hash) DO NOTHING`,
          values,
        )
      : null;
    if (!added?.rowCount) giveBack?.();
    /* not kept because this key's cart was ended by an order (from another device, say; or the cart taken over from
       this key was): the browser starts a new key, else every later basket of this browser would be lost for as long
       as that cart is kept */
    if (!added?.rowCount) {
      const ended = await pool.query(`SELECT items FROM store_carts WHERE account_id = $1 AND recovered_at IS NOT NULL AND (key_hash = $2 OR ${MOVED_FROM})`, [id, kh]);
      /* bought: the basket sent is the one that cart held when the order ended it (an order on another device with the
         same email or mobile ends this one too). The browser then keeps it as sent under its new key, and sends again
         only once the basket or contact changes, so the products bought don't come back as an abandoned cart */
      const sent = lines.filter(isObj);
      if (ended.rowCount) return { status: 409, body: { result: "ended", bought: ended.rows.some((r: { items: unknown }) => sameLines(r.items, items) || sameLines(r.items, sent)) } };
    }
  }
  return { status: 200, body: { result: "ok" } };
}

/* One address, one run of reminders per store. A reminder's link fills the basket under the browser's own key, so on
   another device (or after the browser lost its key) the same customer typing the same email would start a new cart,
   reminders 0, and a second run: up to twice the most a cart gets, though each email says no more than that come about
   his cart. So a key saved with the link of an open, reminded cart of another key in this store (the browser keeps the
   link it was opened with, components/storefront/visitorCart.ts), and that cart's own email, takes that cart over: its
   key moves to this one, keeping its reminders, its last reminder's time, its id (the links already sent still open it)
   and its place in the merchant's list, and the save below then puts this basket in it. The link is the proof: an email
   alone takes nothing over, so someone typing a customer's email at checkout can't change or empty her cart. This key's
   own open cart, if it has fewer reminders, is deleted (one cart for that address, as the merchant sees it). Nothing
   changes when this key's cart was ended by an order, or already has as many reminders.
   The key it moved from is kept with it (moved_from, the last MOVED_KEEP): that browser's saves go on into this cart
   while it has no cart of its own, and once an order ends it, they are answered "ended" (with bought) as its own would
   be, so the products just bought on the other device never come back there as a new abandoned cart. */
async function takeOverReminded(pool: Pool, accountId: string, kh: string, eh: string, link: unknown): Promise<void> {
  const cartId = linkedCart(accountId, link);
  if (!cartId) return;
  const other = await pool.query(
    `SELECT id, reminders FROM store_carts
      WHERE id = $1 AND account_id = $2 AND email_hash = $3 AND key_hash <> $4 AND recovered_at IS NULL AND reminders > 0 AND jsonb_array_length(items) > 0`,
    [cartId, accountId, eh, kh],
  );
  const o = other.rows[0] as { id: string; reminders: number } | undefined;
  if (!o) return;
  const own = await pool.query(`SELECT id, reminders, recovered_at IS NOT NULL AS ended FROM store_carts WHERE account_id = $1 AND key_hash = $2`, [accountId, kh]);
  const mine = own.rows[0] as { id: string; reminders: number; ended: boolean } | undefined;
  if (mine && (mine.ended || Number(mine.reminders) >= Number(o.reminders))) return;
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    if (mine) await c.query(`DELETE FROM store_carts WHERE id = $1 AND account_id = $2 AND key_hash = $3 AND recovered_at IS NULL AND reminders < $4`, [mine.id, accountId, kh, o.reminders]);
    /* only while it is still that open cart with those reminders (a sweep or an order meanwhile leaves it as it is);
       the key it leaves joins moved_from (this key, if it was there, leaves it) */
    const moved = await c.query(
      `UPDATE store_carts SET key_hash = $3,
              moved_from = (SELECT array_agg(h ORDER BY n) FROM (
                             SELECT h, n FROM unnest(array_remove(COALESCE(moved_from, '{}'::text[]), $3) || key_hash) WITH ORDINALITY AS u (h, n)
                              ORDER BY n DESC LIMIT ${MOVED_KEEP}) kept)
        WHERE id = $1 AND account_id = $2 AND recovered_at IS NULL AND reminders = $4
          AND NOT EXISTS (SELECT 1 FROM store_carts WHERE account_id = $2 AND key_hash = $3)`,
      [o.id, accountId, kh, o.reminders],
    );
    /* not taken over: this key's own cart stays as it was */
    await c.query(moved.rowCount ? "COMMIT" : "ROLLBACK");
  } catch (e) {
    /* another save of this key took it at the same moment (its key is unique): the save below goes on as usual */
    await c.query("ROLLBACK").catch(() => {});
    console.error("[carts] taking over a reminded cart", (e as Error)?.message ?? e);
  } finally {
    c.release();
  }
}

/** The lines of the cart a reminder's link points to (?cart=<id>-<signature>), for the store at `slug` only: what the
    basket is filled with. Nothing about who left it. */
export async function cartFromLink(slug: unknown, link: unknown): Promise<{ status: 200; body: { result: "ok"; lines: { id: number; qty: number; size?: string; colour?: string }[] } } | { status: 404; body: { result: "none" } } | { status: 409; body: { result: "closed" } }> {
  if (typeof link !== "string" || !LINK.test(link)) return { status: 404, body: { result: "none" } };
  const pool = await db();
  const shop = await findShop(pool, slug);
  if (!shop) return { status: 404, body: { result: "none" } };
  const cartId = linkedCart(shop.account_id, link);
  if (!cartId) return { status: 404, body: { result: "none" } };
  if (!isOpen(shop)) return { status: 409, body: { result: "closed" } };
  /* a cart already ended by an order is not filled again: an old reminder opened after he bought it would put the
     same products back in his basket (and start a new cart of things he has) */
  const { rows } = await pool.query(`SELECT items FROM store_carts WHERE id = $1 AND account_id = $2 AND recovered_at IS NULL`, [cartId, shop.account_id]);
  if (!rows[0]) return { status: 404, body: { result: "none" } };
  const lines = (Array.isArray(rows[0].items) ? rows[0].items : []).filter(isObj).map((it: Record<string, unknown>) => ({
    id: Number(it.id),
    qty: Number(it.qty),
    ...(typeof it.size === "string" && it.size ? { size: it.size } : {}),
    /* the colour's id: the basket takes it again (priceCart) */
    ...(colourIdOf(it.colour) ? { colour: colourIdOf(it.colour) } : {}),
  }));
  return { status: 200, body: { result: "ok", lines } };
}

/** An order was placed (inside its transaction, server/storeOrders.ts): the checkout's own cart (its key, if sent) and
    every open cart in this store with the same email or mobile are recovered by it, and so is an open cart another
    device took over from that key (moved_from: it holds this browser's basket). A key with no cart yet gets one
    already ended, so a save of that basket still on its way can't open it again afterwards. `link`: the reminder's link
    this basket was brought back with (visitorCart.ts), if any: the open cart it names ends too once its signature is
    this store's own (an order on another device, with only a mobile, still ends the cart that was reminded).
    `quick`: a "Buy it now" order, which takes nothing out of his basket: an open cart with his email or mobile ends only
    when all of it is in the order (`items`). The browser says so, and a wrong word only leaves or ends that customer's own
    cart; a page from before it says nothing, and every such cart ends as for any order. */
export async function cartsRecovered(c: { query: PoolClient["query"] }, accountId: string, o: { key: unknown; link?: unknown; email: string; phone: string; number: number; quick?: unknown; items?: { id: unknown; qty: unknown; size?: unknown; colour?: unknown }[] }): Promise<void> {
  if (typeof o.key === "string" && KEY.test(o.key)) {
    const kh = keyHash(accountId, o.key);
    await c.query(
      `INSERT INTO store_carts (account_id, key_hash, recovered_at, order_number) VALUES ($1, $2, now(), $3)
       ON CONFLICT (account_id, key_hash) DO UPDATE SET recovered_at = now(), order_number = $3 WHERE store_carts.recovered_at IS NULL`,
      [accountId, kh, o.number],
    );
    await c.query(`UPDATE store_carts SET recovered_at = now(), order_number = $3 WHERE account_id = $1 AND recovered_at IS NULL AND ${MOVED_FROM}`, [accountId, kh, o.number]);
  }
  if (o.email || o.phone) {
    const his = [accountId, o.email ? emailHash(accountId, o.email) : null, o.phone ? phoneHash(accountId, o.phone) : null];
    if (o.quick === true) {
      const { rows } = await c.query(
        `SELECT id, items FROM store_carts WHERE account_id = $1 AND recovered_at IS NULL AND (email_hash = $2 OR phone_hash = $3) ORDER BY id FOR UPDATE`,
        his,
      );
      const bought = rows.filter((r) => cartInOrder(r.items, o.items ?? [])).map((r) => r.id);
      if (bought.length) await c.query(`UPDATE store_carts SET recovered_at = now(), order_number = $3 WHERE account_id = $1 AND id = ANY($2)`, [accountId, bought, o.number]);
    } else
      await c.query(
        `UPDATE store_carts SET recovered_at = now(), order_number = $4
          WHERE account_id = $1 AND recovered_at IS NULL AND (email_hash = $2 OR phone_hash = $3)`,
        [...his, o.number],
      );
  }
  const linked = linkedCart(accountId, o.link);
  if (linked) await c.query(`UPDATE store_carts SET recovered_at = now(), order_number = $3 WHERE id = $1 AND account_id = $2 AND recovered_at IS NULL`, [linked, accountId, o.number]);
}

/* ---------------- the merchant's list ---------------- */

export type CartRow = {
  id: string;
  /* the name he typed, or "" */
  name: string;
  /* his email masked ("sa***@gmail.com", components/safeEmail.ts: the merchant never gets a customer's full email, owner
     18 Dec 2026; the reminders go from here to the address kept), else his mobile (+9627XXXXXXXX) */
  contact: string;
  channel: "email" | "phone";
  /* pieces in the cart, its products' names and the first one's picture (a file's address, or "") */
  items: number;
  products: string[];
  image: string;
  /* each product with its quantity, picture ("" when it has none) and size (clothing and shoes), for the card's stacked
     pictures and the export */
  lines: { name: string; qty: number; image: string; size?: string }[];
  /* the city he picked at checkout, or "" (none picked yet, or a cart kept before cities were) */
  city: string;
  total: number;
  createdAt: string;
  updatedAt: string;
  reminders: number;
  remindedAt: string | null;
  /* its automatic reminders (autoOf): what comes next, and when (`at`, for "next") */
  auto: { state: AutoState; at: string | null };
  recovered: boolean;
  /* when it became an order (the report files' "Order it became"), null while it has not */
  recoveredAt: string | null;
  order: number | null;
};

/* a cart's automatic reminders, as its card says: the next one at `at` ("next"), due now and going out with the next
   sweep ("soon"), due but the store sent its most for these 24 hours ("full"), waiting because the store is closed
   ("closed": paused, not opened yet or suspended, which the sweep skips), all of the store's steps sent ("done"), none
   because it has only a mobile ("phone"), because reminders are off (the store's or Diwan's switch, "off"), because
   it was left before the store turned them on ("before"), or because its next one's time passed more than LATE_HOURS
   ago while reminders were held ("missed": the sweep never sends one that late; a change he makes starts it again);
   ended by an order ("recovered") */
export type AutoState = "next" | "soon" | "full" | "closed" | "done" | "phone" | "off" | "before" | "missed" | "recovered";

/* a cart was abandoned: reminded, left an hour with no change and then saved again (abandoned_at: he came back to
   it), or left an hour with no change (still open, or ordered only after that hour) */
const ABANDONED = `(reminders > 0 OR abandoned_at IS NOT NULL OR (recovered_at IS NULL AND updated_at < now() - make_interval(mins => ${CART_IDLE_MINUTES}))
                   OR recovered_at >= updated_at + make_interval(mins => ${CART_IDLE_MINUTES}))`;
/** The start of a range of the page (reports.ranges), in whole Jordan days like every other report period
    (components/storeNumbers.ts periodSpans): the last 7 days and the last 30 days start at 00:00 Jordan time 6 / 29
    days before today, this month at 00:00 on its 1st. `range`: the SQL of the range's number; `now`: the SQL of now
    (a test gives a fixed moment). */
export const cartsSince = (range: string, now = "now()") => {
  const today = `date_trunc('day', ${now} AT TIME ZONE 'Asia/Amman')`;
  return `CASE ${range} WHEN 0 THEN (${today} - interval '6 days') AT TIME ZONE 'Asia/Amman'
               WHEN 1 THEN (${today} - interval '29 days') AT TIME ZONE 'Asia/Amman'
               ELSE date_trunc('month', ${now} AT TIME ZONE 'Asia/Amman') AT TIME ZONE 'Asia/Amman' END`;
};
const SINCE = cartsSince("$2::int");

/** The store's abandoned carts with their last change in the range (0, 1 or 2, as above), newest first, a page of
    LIST_PAGE at a time (`before`: where the page before ended, the `next` it gave; null for the first page), and for
    all of them in the range: how many, the share recovered by an order and their average value. The home page and
    Reports read the rest of the sums: the carts still open (no order yet) and what is in them, how many were
    recovered, and the reminders sent. */
export async function listStoreCarts(
  accountId: string,
  range: number,
  before: string | null = null,
): Promise<{ carts: CartRow[]; next: string | null; count: number; recovered: number; average: number; open: number; openValue: number; recoveredCarts: number; remindersSent: number; reminded: number; notReminded: number; auto: { on: boolean; closed: boolean; paused: boolean; full: boolean; plan: boolean } }> {
  const pool = await db();
  kickCartReminders();
  const [limits, mine, shop, today] = await Promise.all([
    readSetting("cart_reminders"),
    autoRow(pool, accountId),
    storeOf(pool, accountId),
    pool.query(`SELECT count(*)::int AS n FROM store_cart_reminder_sends WHERE account_id = $1 AND sent_at > now() - interval '24 hours'`, [accountId]),
  ]);
  /* his plan's reminders a cart (server/plans.ts): 0, and they wait like switched off (the page says his plan is why) */
  const plan = await planOf(accountId);
  const most = Math.min(limits.max, plan.limits.cartReminders);
  const steps = mine ? cartSteps(mine, { ...limits, max: most }) : [];
  const autoOn = limits.on && most > 0 && !!mine?.on;
  /* what holds them back while they are on, as the sweep does: the store closed (paused, not opened yet, suspended), or
     it sent its most for these 24 hours (Diwan's storeDay) */
  /* (or its new orders are paused: a reminder would bring the customer to a cart he can't order) */
  const closed = autoOn && (!shop?.open || ordersPaused(plan));
  const full = autoOn && !closed && (Number(today.rows[0]?.n) || 0) >= limits.storeDay;
  const r = range === 1 || range === 2 ? range : 0;
  const where = `account_id = $1 AND updated_at >= ${SINCE} AND jsonb_array_length(items) > 0 AND ${ABANDONED}`;
  const sums = await pool.query(
    `SELECT count(*)::int AS n, count(recovered_at)::int AS back, COALESCE(avg(subtotal), 0) AS avg,
            count(*) FILTER (WHERE recovered_at IS NULL)::int AS open, COALESCE(sum(subtotal) FILTER (WHERE recovered_at IS NULL), 0) AS open_value,
            COALESCE(sum(reminders), 0)::int AS sent, count(*) FILTER (WHERE reminders > 0)::int AS reminded,
            count(*) FILTER (WHERE recovered_at IS NULL AND reminders = 0)::int AS not_yet
       FROM store_carts WHERE ${where}`,
    [accountId, r],
  );
  /* a cursor (time and id) rather than an offset, so a cart that changed meanwhile never shows twice or pushes one out */
  const cut = before ? CURSOR.exec(before) : null;
  const { rows } = await pool.query(
    `SELECT id, name, email, phone, city, items, subtotal, created_at, updated_at, updated_at::text AS at_text, recovered_at, order_number, reminders, reminded_at, promised, now() AS at
       FROM store_carts WHERE ${where} ${cut ? "AND (updated_at, id) < ($3::timestamptz, $4::bigint)" : ""}
      ORDER BY updated_at DESC, id DESC LIMIT ${LIST_PAGE + 1}`,
    cut ? [accountId, r, cut[1], cut[2]] : [accountId, r],
  );
  const more = rows.length > LIST_PAGE;
  const page = more ? rows.slice(0, LIST_PAGE) : rows;
  const last = page[page.length - 1] as Record<string, unknown> | undefined;
  const next = more && last ? `${String(last.at_text)}|${String(last.id)}` : null;
  const carts = page.map((x: Record<string, unknown>): CartRow => {
    const items = (Array.isArray(x.items) ? x.items : []).filter(isObj);
    const now = new Date(x.at as string).getTime();
    const reminders = Number(x.reminders) || 0;
    const remindedAt = x.reminded_at ? new Date(x.reminded_at as string) : null;
    const updated = new Date(x.updated_at as string);
    const recovered = !!x.recovered_at;
    const email = String(x.email ?? "");
    return {
      id: String(x.id),
      name: String(x.name ?? ""),
      contact: email ? maskEmail(email) : String(x.phone ?? ""),
      channel: email ? "email" : "phone",
      items: items.reduce((n, it) => n + (Number(it.qty) || 0), 0),
      products: items.map((it) => String(it.name ?? "")).filter(Boolean),
      image: typeof items[0]?.image === "string" ? (items[0].image as string) : "",
      lines: items
        .map((it) => ({ name: String(it.name ?? ""), qty: Number(it.qty) || 0, image: typeof it.image === "string" ? it.image : "", ...(typeof it.size === "string" && it.size ? { size: sizeName(it.size) } : {}) }))
        .filter((l) => l.name && l.qty > 0),
      city: String(x.city ?? ""),
      total: Number(x.subtotal) || 0,
      createdAt: new Date(x.created_at as string).toISOString(),
      updatedAt: updated.toISOString(),
      reminders,
      remindedAt: remindedAt ? remindedAt.toISOString() : null,
      auto: autoOf({ recovered, email: !!email, on: autoOn, closed, full, since: mine?.onSince ?? null, updated, remindedAt, reminders, promised: x.promised == null ? null : Number(x.promised), steps, now }),
      recovered,
      recoveredAt: x.recovered_at ? new Date(x.recovered_at as string).toISOString() : null,
      order: x.order_number == null ? null : Number(x.order_number),
    };
  });
  const s = sums.rows[0] ?? {};
  const count = Number(s.n) || 0;
  return {
    carts,
    next,
    count,
    recovered: ratePercent(Number(s.back) || 0, count),
    average: toFils(Number(s.avg)),
    open: Number(s.open) || 0,
    openValue: toFils(Number(s.open_value)),
    recoveredCarts: Number(s.back) || 0,
    remindersSent: Number(s.sent) || 0,
    /* the carts reminded at least once, and the open ones never reminded */
    reminded: Number(s.reminded) || 0,
    notReminded: Number(s.not_yet) || 0,
    /* whether the store's automatic reminders are on (its switch and Diwan's), and while on, whether they wait because
       the store is closed, or sent its most for today */
    /* paused: the store is open and only its new orders are paused, by his plan */
    auto: { on: autoOn, closed, paused: closed && !!shop?.open, full, plan: limits.on && !!mine?.on && most === 0 },
  };
}

/** What a cart's card says of its automatic reminders (AutoState) */
function autoOf(c: { recovered: boolean; email: boolean; on: boolean; closed: boolean; full: boolean; since: Date | null; updated: Date; remindedAt: Date | null; reminders: number; promised: number | null; steps: number[]; now: number }): CartRow["auto"] {
  const none = (state: AutoState) => ({ state, at: null });
  if (c.recovered) return none("recovered");
  if (!c.email) return none("phone");
  if (!c.on) return none("off");
  /* all of the store's steps sent, or all its first reminder promised (the sweep sends no more) */
  if (c.reminders >= c.steps.length || (c.promised != null && c.reminders >= c.promised)) return none("done");
  if (!c.since || c.updated < c.since) return none("before");
  const at = dueAt(c.updated, c.remindedAt, c.reminders, c.steps);
  /* held back past LATE_HOURS (Diwan's switch, the store closed or at its daily most): the sweep skips it until he changes the cart */
  if (at + LATE_HOURS * 3_600_000 < c.now) return none("missed");
  /* the sweep sends nothing for a closed store: its next reminder waits for it to open */
  if (c.closed) return none("closed");
  return at > c.now ? { state: "next", at: new Date(at).toISOString() } : none(c.full ? "full" : "soon");
}

/* when a cart's next step is due: the first `steps[0]` hours after his last change, each next one `steps[k]` hours after
   the reminder before it; never while he is still shopping (an hour after his last change) */
const dueAt = (updated: Date, remindedAt: Date | null, reminders: number, steps: number[]) =>
  Math.max(updated.getTime() + CART_IDLE_MINUTES * 60_000, reminders === 0 || !remindedAt ? updated.getTime() + steps[0] * 3_600_000 : remindedAt.getTime() + steps[reminders] * 3_600_000);

/* ---------------- automatic reminders: the store's choice ---------------- */

const isDev = () => process.env.NODE_ENV !== "production";
/* what the development console shows of the address: enough to tell tries apart */
const masked = (to: string) => `${to.split("@")[0]?.slice(0, 1) ?? ""}…@${to.split("@")[1] ?? ""}`;
type Q = { query: PoolClient["query"] };

/* the store's saved choice (none: never saved, so off), and when it was last turned on */
type AutoRow = CartAuto & { onSince: Date | null };
async function autoRow(q: Q, accountId: string): Promise<AutoRow | null> {
  const { rows } = await q.query(
    `SELECT enabled, first_hours, second_hours, third_hours, show_items, show_message, message_ar, message_en, coupon_id, on_since FROM store_cart_auto WHERE account_id = $1`,
    [accountId],
  );
  const r = rows[0] as Record<string, unknown> | undefined;
  if (!r) return null;
  return {
    on: r.enabled === true,
    first: Number(r.first_hours) || CART_AUTO_DEFAULT.first,
    second: Number(r.second_hours) || 0,
    third: Number(r.third_hours) || 0,
    items: r.show_items !== false,
    message: r.show_message === true,
    /* cleaned again on the way out, as everything shown or sent is */
    text: cleanCartText({ ar: r.message_ar ?? "", en: r.message_en ?? "" }),
    coupon: typeof r.coupon_id === "string" ? r.coupon_id : "",
    onSince: r.on_since ? new Date(r.on_since as string) : null,
  };
}

/** A discount code the merchant can put in a reminder */
export type ReminderCoupon = { id: string; code: string; name: string };
/* a code anyone can type now: on, typed (not automatic), inside its dates, not used up, not a next-order coupon (those
   are given to one customer after his order), and allowed by Diwan's discount switches */
async function usableCoupons(q: Q, accountId: string): Promise<Coupon[]> {
  const [saved, features] = await Promise.all([q.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-coupons'`, [accountId]), readSetting("discount_features")]);
  const list = parseList((saved.rows[0]?.value as string | undefined) ?? null, cleanCoupon);
  return list.filter((c) => c.active && c.method !== "auto" && !!c.code && c.type !== 3 && couponDates(c) === "now" && !nextOrderEnded(c) && !(c.limit > 0 && c.used >= c.limit) && discountAllowed(c, features));
}

/** The merchant's page: his choice (a new store: CART_AUTO_DEFAULT, off), Diwan's switch and limits (the steps he can
    pick), the codes he can put in, and the languages his store is in (the message boxes he is asked: server/storeEnglish.ts) */
export async function cartAutoOf(accountId: string): Promise<{ settings: CartAuto; limits: { on: boolean; max: number; gapHours: number }; locked: boolean; coupons: ReminderCoupon[]; languages: StoreLanguage }> {
  const pool = await db();
  kickCartReminders();
  const [limits, mine, coupons, languages, plan] = await Promise.all([readSetting("cart_reminders"), autoRow(pool, accountId), usableCoupons(pool, accountId), storeLangOf(pool, accountId), planOf(accountId)]);
  /* the most a cart: Diwan's, or his plan's when that is less (one, while his plan has none: the page is locked then) */
  const fit = { ...limits, max: Math.min(limits.max, Math.max(1, plan.limits.cartReminders)) };
  const { onSince: _since, ...settings } = mine ?? { ...CART_AUTO_DEFAULT, onSince: null };
  return {
    /* his steps as Diwan allows them now (fitCartAuto): a step past Diwan's most has no picker, and a save keeps these */
    settings: fitCartAuto(settings, fit),
    limits: { on: limits.on, max: fit.max, gapHours: limits.gapHours },
    /* the plan that has them, when his has none (then nothing goes out: he can change them or switch them off, not on) */
    locked: plan.limits.cartReminders === 0,
    coupons: coupons.map((c) => ({ id: c.id, code: c.code, name: c.name })),
    languages,
  };
}

export type CartAutoSave =
  | { status: 200; body: { result: "ok"; settings: CartAuto } }
  | { status: 400; body: { result: "invalid"; problem: CartAutoProblem; long?: ("ar" | "en")[] } }
  /* turning them on while his plan has none */
  | { status: 403; body: ReturnType<typeof planRefusal> };

/** Saves the merchant's choice (checked again here, refused when anything is off: components/cartReminderRules.ts
    checkCartAuto; his steps fitted to Diwan's limits now, so a step past Diwan's most never stops a save). A code must be one he can use now, unless it is the one already saved (it may have ended since: it
    is then just left out of the emails). Turning them on starts the clock: only carts left from now get reminders. A plan without them
    refuses turning them on (403 "plan"), not changing ones that are on already. */
export async function saveCartAuto(accountId: string, body: unknown): Promise<CartAutoSave> {
  const limits = await readSetting("cart_reminders");
  const c = checkCartAuto(body, limits);
  if (!c.ok) return { status: 400, body: { result: "invalid", problem: c.problem, ...(c.long ? { long: c.long } : {}) } };
  const pool = await db();
  const plan = await planOf(accountId);
  const before = await autoRow(pool, accountId);
  /* on already (he had a bigger plan): still his to change, and none goes out until his plan has them (the sweep) */
  if (c.value.on && !before?.on && !planHas(plan, "cartReminders")) return { status: 403, body: planRefusal(plan, "cartReminders") };
  /* the steps his plan doesn't have now stay as he saved them before: they wait for a bigger plan, never erased */
  const most = plan.limits.cartReminders;
  const v = { ...c.value, ...(most < 2 ? { second: before?.second ?? 0 } : {}), ...(most < 3 ? { third: before?.third ?? 0 } : {}) };
  if (v.coupon) {
    if (before?.coupon !== v.coupon && !(await usableCoupons(pool, accountId)).some((x) => x.id === v.coupon)) return { status: 400, body: { result: "invalid", problem: "coupon" } };
  }
  await pool.query(
    `INSERT INTO store_cart_auto (account_id, enabled, first_hours, second_hours, third_hours, show_items, show_message, message_ar, message_en, coupon_id, on_since)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $2 THEN now() END)
     ON CONFLICT (account_id) DO UPDATE SET enabled = $2, first_hours = $3, second_hours = $4, third_hours = $5, show_items = $6, show_message = $7,
            message_ar = $8, message_en = $9, coupon_id = $10, updated_at = now(),
            on_since = CASE WHEN $2 AND NOT store_cart_auto.enabled THEN now() ELSE store_cart_auto.on_since END`,
    [accountId, v.on, v.first, v.second, v.third, v.items, v.message, v.text.ar ? seal(v.text.ar) : null, v.text.en ? seal(v.text.en) : null, v.coupon || null],
  );
  if (v.on) kickCartReminders();
  return { status: 200, body: { result: "ok", settings: fitCartAuto(v, { ...limits, max: Math.min(limits.max, Math.max(1, most)) }) } };
}

/* the store's name as its emails say it, and its link name */
async function storeOf(q: Q, accountId: string): Promise<{ slug: string; store: string; open: boolean } | null> {
  const shop = await q.query(`SELECT slug, name, status, paused, published FROM shops WHERE account_id = $1`, [accountId]);
  const s = shop.rows[0] as { slug: string; name: string; status: string; paused: boolean; published: boolean } | undefined;
  if (!s) return null;
  const setupRow = await q.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-setup'`, [accountId]);
  const store = cleanSetup(parse(setupRow.rows[0]?.value as string | undefined))?.name || s.name || s.slug;
  return { slug: s.slug, store, open: isOpen(s) };
}

/** The merchant's preview (Marketing > Automatic reminders): the email his customer gets with the choices on his page
    now (saved or not), drawn by the very code that sends it (reminderEmail, server/emailLayout.ts htmlOf), with a
    sample cart of his own first products (or two sample ones), in the language asked. Bastah's address in it is made
    relative, so the pictures load from this same server (the preview runs on a copy that has them). */
export async function previewCartAuto(accountId: string, body: unknown): Promise<{ status: 200; body: { result: "ok"; subject: string; from: string; html: string } } | { status: 400; body: { result: "invalid"; problem: CartAutoProblem } } | { status: 404; body: { result: "none" } }> {
  const o = isObj(body) ? body : {};
  const lang = o.lang === "en" ? "en" : "ar";
  const limits = await readSetting("cart_reminders");
  const c = checkCartAuto(o.settings, limits);
  if (!c.ok) return { status: 400, body: { result: "invalid", problem: c.problem } };
  const pool = await db();
  const shop = await storeOf(pool, accountId);
  if (!shop) return { status: 404, body: { result: "none" } };
  /* a sample cart: his first two products he sells now, at their prices, with their pictures */
  const saved = await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [accountId]);
  const { catalog, images } = catalogOf(parse(saved.rows[0]?.value as string | undefined), { colours: false });
  const picked = catalog.slice(0, 2);
  const priced = priceCart(picked.map((p, i) => ({ id: p.id, qty: i + 1, ...(p.sizes?.length ? { size: p.sizes[0].name } : {}) })), catalog);
  const items: Record<string, unknown>[] = priced.items.length
    ? priced.items.map((it) => ({ ...it, ...(images.get(it.id) ? { image: images.get(it.id) } : {}) }))
    : [
        { name: lang === "ar" ? "منتج تجريبي" : "Sample product", qty: 1, price: 12.5 },
        { name: lang === "ar" ? "منتج تجريبي آخر" : "Another sample product", qty: 2, price: 8 },
      ];
  const total = priced.items.length ? priced.subtotal : 28.5;
  const code = c.value.coupon ? ((await usableCoupons(pool, accountId)).find((x) => x.id === c.value.coupon)?.code ?? "") : "";
  const email = reminderEmail(lang, { store: shop.store, slug: shop.slug, url: `https://${SITE_HOST}/${shop.slug}`, items, total, auto: c.value, code, max: cartSteps(c.value, limits).length });
  const html = htmlOf(email).split(`https://${SITE_HOST}/`).join("/");
  return { status: 200, body: { result: "ok", subject: email.subject, from: shop.store, html } };
}

/* ---------------- automatic reminders: the sweep that sends them ----------------

   Every SWEEP_MS each server process looks for reminders that are due (started by instrumentation.ts, and by the
   merchant's carts and reminders pages, so a server that missed its start still sends). Only one process sweeps at a
   time (a Postgres advisory lock held for the sweep, LOCK), and each step of each cart is taken in the database before
   its email goes (the cart's reminders count moves from step-1 to step, and store_cart_reminder_sends gets the cart's
   step, unique), so no step is ever sent twice, even with two servers. Each email is sent with Resend's Idempotency-Key
   cart-reminder:<cart>:<step>. When it may have gone out (no answer: a timeout, no connection; or Resend's 5xx) the
   step stays counted, so it never goes twice even after Resend forgets the key (24 hours), and it is sent again with the
   same key on later sweeps while Resend keeps it (retryUnsure). Only a reminder clearly not sent (Resend refused it, or
   said too many for now) is given back and tried on a later sweep. The counts of the last 24 hours (per store, per address) are read from
   store_cart_reminder_sends, so they hold across servers and restarts. Each email waits for its turn on the clock all
   of Bastah's bulk email shares (server/resendPace.ts), and a "too many" from Resend ends the sweep until the next one.
   In development without email set up, the email is written to the server's console instead, and counted as sent, so
   the timing and the limits can be watched there.

   No cart that can't go now holds the others back (the sweep reads the oldest due carts first, SWEEP_BATCH at a time):
   the query leaves out carts of stores that are closed, paused or suspended, and of stores that sent their most for
   24 hours, and takes from each store no more carts than it may still send today; a cart whose address had its most
   for 24 hours, or whose email failed, rests a while (REST_*) in this process before it is tried again. */

const SWEEP_MS = 60_000;
/* the most due reminders one sweep reads (the rest wait for the next sweep) */
const SWEEP_BATCH = 200;
/* how long the sends are kept (more than the 24 hours counted) */
const SENDS_KEEP_HOURS = 48;
/* the advisory lock's number (server/db.ts holds 71001 for the schema) */
const LOCK = 71_020;
/* how long a cart rests before it is tried again: its address had its most for 24 hours; its email failed */
const REST_ADDRESS_MS = 60 * 60_000;
const REST_FAILED_MS = 15 * 60_000;
/* the most carts resting at once (the oldest rest ends first past it) */
const REST_MAX = 10_000;
/* a step this long past its time is missed, not sent (see the due query) */
const LATE_HOURS = 24;

/* one loop per server process, kept across Next's reloads of this file in development; `tick` is always this file's
   newest sweep, so a reload never leaves the old code running. `rest`: carts resting (their id → when they may be
   tried again) */
const ga = globalThis as typeof globalThis & {
  dukkanCartAuto?: { timer: ReturnType<typeof setTimeout> | null; running: boolean; tick: () => void; rest?: Map<string, number>; unsure?: Map<string, { step: number; since: number }> };
};
const loop = (ga.dukkanCartAuto ??= { timer: null, running: false, tick: () => {} });
loop.tick = () => void runSweep();
const rest = (loop.rest ??= new Map<string, number>());
const restCart = (cartId: string, ms: number) => {
  rest.delete(cartId);
  rest.set(cartId, Date.now() + ms);
  if (rest.size > REST_MAX) rest.delete(rest.keys().next().value as string);
};
/* the carts still resting (the ones whose rest is over are forgotten) */
const resting = (): string[] => {
  const now = Date.now();
  for (const [id, until] of rest) if (until <= now) rest.delete(id);
  return [...rest.keys()];
};

const later = (ms: number) => {
  if (loop.timer) return;
  loop.timer = setTimeout(() => {
    loop.timer = null;
    loop.tick();
  }, ms);
};

/** Makes sure this process sweeps for due reminders (now, then every SWEEP_MS). Never waits. */
export function kickCartReminders(): void {
  if (loop.timer || loop.running) return;
  later(1_000);
}

async function runSweep(): Promise<void> {
  if (loop.running) return;
  loop.running = true;
  try {
    await sweepCartReminders();
  } catch (e) {
    console.error("[carts] reminders sweep stopped, trying again in a minute:", (e as Error)?.message ?? e);
  } finally {
    loop.running = false;
    later(SWEEP_MS);
  }
}

/* what one store's reminders need during a sweep */
type ShopCtx = { accountId: string; slug: string; store: string; languages: StoreLanguage; auto: AutoRow; code: string; steps: number[] };

/** One sweep: every due step of every store with reminders on, oldest carts first. Gives how many went out. */
export async function sweepCartReminders(): Promise<number> {
  if (!emailOn() && !isDev()) return 0;
  const limits = await readSetting("cart_reminders");
  if (!limits.on) return 0;
  const pool = await db();
  const lock = await pool.connect();
  let sent = 0;
  try {
    const got = await lock.query(`SELECT pg_try_advisory_lock($1) AS ok`, [LOCK]);
    /* another process is sweeping now */
    if (got.rows[0]?.ok !== true) return 0;
    try {
      await pool.query(`DELETE FROM store_cart_reminder_sends WHERE sent_at < now() - make_interval(hours => ${SENDS_KEEP_HOURS})`);
      const shops = new Map<string, ShopCtx | null>();
      const plans = await readSetting("plans");
      /* first the steps that may have gone out on an earlier try (unsure), under their same key */
      const again = await retryUnsure(pool, shops, limits);
      sent += again.sent;
      if (again.busy) return sent;
      /* a step is due: the first `first_hours` after his last change, each later one its hours after the one before,
         fitted to Diwan's gap as cartSteps does (the shortest later choice, laterHours, that is at least the saved
         hours); at most Diwan's most; only carts left after the store turned reminders on. Only open stores, each with
         no more carts than it may still send in these 24 hours (Diwan's storeDay less what it sent), and no cart that
         is resting; and at most as many a cart as the store's plan has (none: the store is left out, so its carts never
         fill the batch; they go on once its plan has them again). */
      const laterList = laterHours(limits.gapHours);
      const fit = (col: string) => `COALESCE((SELECT min(h) FROM unnest($2::int[]) h WHERE h >= ${col}), (SELECT max(h) FROM unnest($2::int[]) h))`;
      /* a step whose time (as dueAt says it: never within an hour of his last change) passed more than LATE_HOURS ago is
         missed, never sent late: after Diwan's switch was off, the store was closed or at its daily most for days, "you
         left this a few hours ago" doesn't go out days later. Nothing is written: the cart just gets no more reminders
         (its card says so, autoOf "missed"), unless he changes it again (a new first step from that change). */
      const inTime = (due: string) => `GREATEST(${due}, c.updated_at + make_interval(mins => ${CART_IDLE_MINUTES})) >= now() - make_interval(hours => ${LATE_HOURS})`;
      const due = await pool.query(
        `WITH due AS (
           SELECT c.id, c.account_id, c.reminders, c.updated_at,
                  row_number() OVER (PARTITION BY c.account_id ORDER BY c.updated_at, c.id) AS nth
             FROM store_carts c JOIN store_cart_auto a ON a.account_id = c.account_id JOIN shops s ON s.account_id = c.account_id
            WHERE a.enabled AND a.on_since IS NOT NULL AND c.updated_at >= a.on_since
              AND s.status <> 'suspended' AND s.published AND NOT s.paused AND NOT ${ordersPausedSql(plans, "s")}
              AND c.recovered_at IS NULL AND c.email IS NOT NULL AND jsonb_array_length(c.items) > 0
              AND c.updated_at < now() - make_interval(mins => ${CART_IDLE_MINUTES}) AND c.reminders < LEAST($1, ${planRemindersSql(plans, "s")})
              AND (c.promised IS NULL OR c.reminders < c.promised)
              AND NOT (c.id = ANY($4::bigint[]))
              AND ((c.reminders = 0 AND c.updated_at < now() - make_interval(hours => a.first_hours)
                    AND ${inTime("c.updated_at + make_interval(hours => a.first_hours)")})
                OR (c.reminders = 1 AND a.second_hours > 0 AND c.reminded_at < now() - make_interval(hours => ${fit("a.second_hours")})
                    AND ${inTime(`c.reminded_at + make_interval(hours => ${fit("a.second_hours")})`)})
                OR (c.reminders = 2 AND a.second_hours > 0 AND a.third_hours > 0 AND c.reminded_at < now() - make_interval(hours => ${fit("a.third_hours")})
                    AND ${inTime(`c.reminded_at + make_interval(hours => ${fit("a.third_hours")})`)})))
         SELECT d.id, d.account_id, d.reminders FROM due d
           LEFT JOIN (SELECT account_id, count(*)::int AS n FROM store_cart_reminder_sends WHERE sent_at > now() - interval '24 hours' GROUP BY account_id) t
             ON t.account_id = d.account_id
          WHERE d.nth <= $3 - COALESCE(t.n, 0)
          ORDER BY d.updated_at, d.id LIMIT ${SWEEP_BATCH}`,
        [limits.max, laterList, limits.storeDay, resting()],
      );
      for (const r of due.rows as { id: string; account_id: string; reminders: number }[]) {
        const accountId = String(r.account_id);
        if (!shops.has(accountId)) shops.set(accountId, await shopCtx(pool, accountId, limits));
        const ctx = shops.get(accountId);
        if (!ctx) continue;
        const out = await sendAutoReminder(pool, ctx, String(r.id), Number(r.reminders) + 1, limits);
        if (out === "sent") sent++;
        /* Resend said too many for now: the rest wait for the next sweep */
        if (out === "busy") break;
        /* the store sent its most for 24 hours: its other carts wait */
        if (out === "store-full") shops.set(accountId, null);
      }
    } finally {
      await lock.query(`SELECT pg_advisory_unlock($1)`, [LOCK]).catch(() => {});
    }
  } finally {
    lock.release();
  }
  return sent;
}

/* a store's reminders for this sweep; null when it can't send now (closed or suspended: the link would open a store
   that can't sell; reminders turned off meanwhile) */
async function shopCtx(q: Q, accountId: string, limits: { max: number; gapHours: number }): Promise<ShopCtx | null> {
  const [shop, auto] = await Promise.all([storeOf(q, accountId), autoRow(q, accountId)]);
  if (!shop?.open || !auto?.on) return null;
  const most = Math.min(limits.max, (await planOf(accountId)).limits.cartReminders);
  if (most < 1) return null;
  /* a code that ended (or was deleted) since he picked it is left out */
  const code = auto.coupon ? ((await usableCoupons(q, accountId)).find((x) => x.id === auto.coupon)?.code ?? "") : "";
  return { accountId, slug: shop.slug, store: shop.store, languages: await storeLangOf(q, accountId), auto, code, steps: cartSteps(auto, { ...limits, max: most }) };
}

/* one step of one cart: "sent" (or written to the console in development), "skip" (taken meanwhile, the address had its
   most for 24 hours, or the email failed: the cart rests, then is tried again), "store-full", or "busy" (Resend's "too
   many") */
async function sendAutoReminder(pool: Q, ctx: ShopCtx, cartId: string, step: number, limits: { storeDay: number; addressDay: number }): Promise<"sent" | "skip" | "store-full" | "busy"> {
  const day = await pool.query(`SELECT count(*)::int AS n FROM store_cart_reminder_sends WHERE account_id = $1 AND sent_at > now() - interval '24 hours'`, [ctx.accountId]);
  if (Number(day.rows[0]?.n) >= limits.storeDay) return "store-full";
  /* taken: the count moves from the step before to this one, in one step with every check. The first one keeps how many
     it promises (promised: the store's steps now); a cart never gets more than that, though fewer steps later still
     stop it sooner */
  const claimed = await pool.query(
    `WITH old AS (
       SELECT id, reminded_at FROM store_carts
        WHERE id = $1 AND account_id = $2 AND reminders = $3 AND recovered_at IS NULL AND email IS NOT NULL AND jsonb_array_length(items) > 0
          AND updated_at < now() - make_interval(mins => ${CART_IDLE_MINUTES})
          AND (promised IS NULL OR reminders < promised)
        FOR UPDATE SKIP LOCKED)
     UPDATE store_carts c SET reminders = c.reminders + 1, reminded_at = now(), promised = CASE WHEN c.reminders = 0 THEN $4 ELSE c.promised END
       FROM old WHERE c.id = old.id
     RETURNING c.email, c.lang, c.items, c.subtotal, c.promised, old.reminded_at AS before`,
    [cartId, ctx.accountId, step - 1, ctx.steps.length],
  );
  const row = claimed.rows[0] as { email: string; lang: string; items: unknown; subtotal: string; promised: number | null; before: string | null } | undefined;
  if (!row) return "skip";
  let sendId: string | null = null;
  const giveBack = async () => {
    await pool.query(`UPDATE store_carts SET reminders = GREATEST(reminders - 1, 0), reminded_at = $3 WHERE id = $1 AND account_id = $2 AND reminders = $4`, [cartId, ctx.accountId, row.before, step]).catch((e) => console.error("[carts] giving a reminder back", e));
    if (sendId) await pool.query(`DELETE FROM store_cart_reminder_sends WHERE id = $1`, [sendId]).catch(() => {});
  };
  const address = emailKey(row.email);
  const most = await pool.query(`SELECT count(*)::int AS n FROM store_cart_reminder_sends WHERE address_key = $1 AND sent_at > now() - interval '24 hours'`, [address]);
  if (Number(most.rows[0]?.n) >= limits.addressDay) {
    await giveBack();
    restCart(cartId, REST_ADDRESS_MS);
    return "skip";
  }
  const kept = await pool.query(
    `INSERT INTO store_cart_reminder_sends (account_id, cart_id, step, address_key) VALUES ($1, $2, $3, $4) ON CONFLICT (cart_id, step) DO NOTHING RETURNING id`,
    [ctx.accountId, cartId, step, address],
  );
  /* this step went out before (its count was given back by hand, say): it is never sent twice */
  if (!kept.rows[0]) return "skip";
  sendId = String(kept.rows[0].id);
  const out = await deliver(ctx, cartId, step, row);
  if (out === "sent") return "sent";
  /* it may have gone out (no answer, or Resend's own trouble): the step stays counted, so it can never go twice, even
     after Resend forgets the key; it is sent again under the same key on later sweeps while Resend keeps it (unsure) */
  if (out === "unsure") {
    unsureCart(cartId, step);
    restCart(cartId, REST_FAILED_MS);
    return "skip";
  }
  /* clearly not sent (refused, or "too many for now"): given back, and tried again later */
  await giveBack();
  if (out === "busy") return "busy";
  restCart(cartId, REST_FAILED_MS);
  return "skip";
}

/* One try at one step's email (the step already taken and counted): "sent" (or written to the console in development);
   "busy": Resend's "too many for now" (429), nothing went; "refused": a clear refusal (another 4xx, or nothing reached
   Resend), nothing went; "unsure": it may have gone (timed out, no connection, Resend's 5xx) */
async function deliver(ctx: ShopCtx, cartId: string, step: number, row: { email: string; lang: string; items: unknown; subtotal: string; promised?: number | null }): Promise<"sent" | "busy" | "refused" | "unsure"> {
  /* the store's own language when it has one only now, whatever the basket was kept in */
  const lang = langIn(ctx.languages, row.lang) ?? "ar";
  const items = (Array.isArray(row.items) ? row.items : []).filter(isObj);
  /* the most it can still get: what its first reminder promised, or fewer if the store has fewer steps now */
  const max = row.promised ? Math.min(Number(row.promised), ctx.steps.length) : ctx.steps.length;
  const email = reminderEmail(lang, { store: ctx.store, slug: ctx.slug, url: cartLink(ctx.slug, ctx.accountId, cartId), items, total: Number(row.subtotal) || 0, auto: ctx.auto, code: ctx.code, max });
  /* whether the request left for Resend (before that, nothing can have gone) */
  let asked = false;
  try {
    if (emailOn()) {
      await resendTurn();
      asked = true;
      /* the same key for every try of this step: a try whose answer was lost (a timeout) and is sent again is never
         delivered twice (Resend keeps the key for 24 hours) */
      await sendEmail({ ...email, to: row.email }, { key: `cart-reminder:${cartId}:${step}` });
    } else {
      /* development without email: what would have gone, so the timing and the content can be checked (never the address) */
      console.info(
        [
          `[dev] automatic cart reminder ${step}/${max} for cart ${cartId} of «${ctx.store}» to ${masked(row.email)} (${lang}; email is off, nothing was sent, counted as sent)`,
          `  subject: ${email.subject}`,
          ...email.text.split("\n").map((x) => `  text: ${x}`),
          ...(email.receipt ? email.receipt.items.map((it) => `  product: ${it.name} ×${it.qty} ${it.price ?? ""}${it.image ? " (picture)" : ""}`).concat(`  ${email.receipt.total.label}: ${email.receipt.total.value}`) : ["  products: not shown"]),
          `  code: ${ctx.code || "none"}`,
          `  button: ${email.button?.label ?? ""} → ${email.button?.url ?? ""}`,
        ].join("\n"),
      );
    }
    return "sent";
  } catch (e) {
    const why = String((e as Error)?.message ?? e);
    /* server/email.ts sendEmail names Resend's status in its error ("(429)"); none: no answer came (timed out, no
       connection). 409: this step's key was used by an earlier try that Resend took (its answer was lost; or it is still
       being answered): that email went, so the step stays counted */
    const status = Number(/\((\d{3})\)/.exec(why)?.[1] ?? 0);
    if (status === 409) return "sent";
    if (status === 429) {
      console.error("[carts] reminder not sent: Resend says too many for now");
      return "busy";
    }
    if (!asked || (status >= 400 && status < 500)) {
      console.error("[carts] reminder could not be sent:", why);
      return "refused";
    }
    console.error(`[carts] reminder for cart ${cartId} step ${step} may have gone out (${why}): kept as sent, tried again with the same key`);
    return "unsure";
  }
}

/* Steps whose email may have gone out (deliver "unsure"): cart id → its step and when it was first tried. Each sweep
   sends them again under the same Idempotency-Key, so Resend delivers it once at most, for as long as Resend keeps the
   key (KEY_HOURS, a little under its 24 hours); then it is taken as sent. In this process only: after a restart the step
   simply stays counted (never sent twice; at worst that one reminder is lost). */
const KEY_HOURS = 23;
const unsure = (loop.unsure ??= new Map<string, { step: number; since: number }>());
const unsureCart = (cartId: string, step: number) => {
  if (unsure.get(cartId)?.step === step) return;
  unsure.delete(cartId);
  unsure.set(cartId, { step, since: Date.now() });
  if (unsure.size > REST_MAX) unsure.delete(unsure.keys().next().value as string);
};

/* the unsure steps tried again (see above), before the due ones; "busy" when Resend says too many for now */
async function retryUnsure(pool: Q, shops: Map<string, ShopCtx | null>, limits: { max: number; gapHours: number }): Promise<{ sent: number; busy: boolean }> {
  let sent = 0;
  const waiting = new Set(resting());
  for (const [cartId, u] of [...unsure]) {
    if (Date.now() - u.since > KEY_HOURS * 3_600_000) {
      unsure.delete(cartId);
      continue;
    }
    if (waiting.has(cartId)) continue;
    /* still this step, still open and with an email: else there is nothing to settle (it stays counted) */
    const { rows } = await pool.query(
      `SELECT account_id, email, lang, items, subtotal, promised FROM store_carts
        WHERE id = $1 AND reminders = $2 AND recovered_at IS NULL AND email IS NOT NULL AND jsonb_array_length(items) > 0`,
      [cartId, u.step],
    );
    const row = rows[0] as { account_id: string; email: string; lang: string; items: unknown; subtotal: string; promised: number | null } | undefined;
    if (!row) {
      unsure.delete(cartId);
      continue;
    }
    const accountId = String(row.account_id);
    if (!shops.has(accountId)) shops.set(accountId, await shopCtx(pool, accountId, limits));
    const ctx = shops.get(accountId);
    /* the store closed or turned reminders off meanwhile: it waits (until KEY_HOURS) */
    if (!ctx) continue;
    const out = await deliver(ctx, cartId, u.step, row);
    if (out === "busy") return { sent, busy: true };
    if (out === "unsure") {
      restCart(cartId, REST_FAILED_MS);
      continue;
    }
    /* went out, or refused now: settled either way (a refusal here can't tell whether the first try went, so the step
       stays counted) */
    unsure.delete(cartId);
    if (out === "sent") sent++;
  }
  return { sent, busy: false };
}
