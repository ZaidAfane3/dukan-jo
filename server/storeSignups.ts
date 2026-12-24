import { randomUUID } from "node:crypto";
import { storeHome } from "@/components/campaignRules";
import { lineName } from "@/components/productWords";
import { cleanProductWords, PRODUCT_MAX } from "@/components/records";
import { cleanLine } from "@/components/safe";
import { cleanSetup } from "@/components/safeAccount";
import { cleanVariant, colourIdOf, colourName, inBin, isUnlimited, productColours, productId, productSizes, sellableStock, sizeName, sizeOf, variantKey, variantOf, visitorEmail } from "@/components/safeOrder";
import { SITE_HOST } from "@/components/siteAddress";
import { reserveTry } from "./auth";
import { optedOut } from "./campaigns";
import { blind, emailKey, plainText, seal } from "./crypto";
import { db } from "./db";
import { emailOn, sendEmailBatch, type Email } from "./email";
import { resendTurn } from "./resendPace";
import { backInStockEmail, type EmailLang } from "./emailWords";
import { findShop, isOpen } from "./storeOrders";
import { ordersPaused, planHas, planOf, planRefusal } from "./plans";
import { langIn, mailLangOf, storeLangOf } from "./storeEnglish";
import type { StoreLanguage } from "@/components/storeEnglish";
import { savedValue } from "./store/values";
import { joinSaved } from "./store/read";
import { jordanStart } from "./jordanSql";
import { langOr } from "@/components/langs";

/* The emails visitors leave on a store (table store_signups, server/schema.ts), kept for the store's merchant only:
   - "newsletter": the store's newsletter block (POST /api/public/store/<link>/newsletter);
   - "back_in_stock": "Remind me when it's back" on a product, or a size of it, that is sold out
     (POST /api/public/store/<link>/back-in-stock).
   The store's own merchant sees numbers only (GET /api/store-signups), never an address (owner decisions 2026-11-24:
   the shoppers' privacy), nor the id of any one request:
   - the newsletter (newsletterStats): he reaches them with his campaigns (server/campaigns.ts), which open the
     addresses only to send;
   - back in stock (backInStockStats): how many wait per product and size, and how many were told so far. Once a product
     can be bought again he presses "Tell them it's back" (notifyBackInStock, POST /api/store-signups/back-in-stock):
     Bastah opens the addresses only then, emails each one once, and wipes the address (a press cut short by a restart
     is finished by sweepBackInStock, started in instrumentation.ts). He may also clear a product's
     waiting list (clearBackInStock, DELETE the same route) without seeing who was on it.

   The email is sealed like every private contact (server/crypto.ts). It is kept once per shop (once per product and
   size for back in stock) by a keyed fingerprint made for that shop only, so a copy of the database can't tell that the
   same person left an email in two stores. Back in stock: the same email again gets the same "ok". The newsletter
   (owner decision 2026-11-24): an address already on the list, or one that stopped or paused the store's campaigns, is
   told "already" and nothing changes; a sign-up never lifts an unsubscribe (only the unsubscribe page's "Undo"
   does). */

/** The most emails one store keeps in each list: a script can't fill the database through one store. A store at its
    ceiling keeps no more and still answers "ok". */
export const SIGNUPS_MAX = 50_000;

/* the email's fingerprint in this shop (visitorEmail already gives it trimmed and in small letters) */
const keyOf = (accountId: string, email: string) => blind(`signup:${accountId}:${email}`);

export type SignupResult =
  | { status: 200; body: { result: "ok" } }
  /* the newsletter: on the list already, or out of the store's campaigns by his own choice (nothing changed) */
  | { status: 200; body: { result: "already" } }
  | { status: 400; body: { result: "invalid" } }
  | { status: 404; body: { result: "none" } }
  /* the store is not open (suspended, not published, paused), as for an order */
  | { status: 409; body: { result: "closed" } }
  /* back in stock: the product (or that size) can be bought now */
  | { status: 409; body: { result: "in-stock" } }
  /* back in stock: the product, or that size or colour of it, is not in the store any more (his page is an older one) */
  | { status: 409; body: { result: "gone" } };

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const parseJson = (v: string | null | undefined): unknown => {
  try {
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};

/* the shop at this link name, open for visitors, or the refusal */
async function openShop(slug: unknown): Promise<{ id: string } | Extract<SignupResult, { status: 404 | 409 }>> {
  const shop = await findShop(await db(), slug);
  if (!shop) return { status: 404, body: { result: "none" } };
  if (!isOpen(shop)) return { status: 409, body: { result: "closed" } };
  return { id: shop.account_id };
}

/* the store's saved products (its own list, as the merchant saved it, with the stock online orders took) */
async function savedProducts(accountId: string): Promise<Record<string, unknown>[]> {
  const saved = await savedValue(await db(), accountId, "seen-products");
  try {
    const list: unknown = JSON.parse(saved ?? "[]");
    return Array.isArray(list) ? list.filter(isObj) : [];
  } catch {
    return [];
  }
}

/** A visitor's newsletter sign-up: { email, lang, page? (an info page's id), product? (true on a product's page) }.
    "already" (nothing changed) for an address on the list, or one that unsubscribed from or paused the store's
    campaigns. A store at its ceiling still answers "ok" and keeps nothing. */
export async function newsletterSignup(slug: unknown, body: Record<string, unknown>): Promise<SignupResult> {
  const email = visitorEmail(body.email);
  if (!email) return { status: 400, body: { result: "invalid" } };
  const pageId = typeof body.page === "number" && Number.isSafeInteger(body.page) && body.page > 0 ? body.page : null;
  const source = pageId !== null ? "page" : body.product === true ? "product" : "home";
  const shop = await openShop(slug);
  if (!("id" in shop)) return shop;
  /* he stopped or paused this store's emails: signing up doesn't bring them back (the unsubscribe page does) */
  if (await optedOut(shop.id, email)) return { status: 200, body: { result: "already" } };
  const pool = await db();
  const lang = (await mailLangOf(pool, shop.id, body.lang)) ?? "ar";
  const hash = keyOf(shop.id, email);
  const put = await pool.query(
    `INSERT INTO store_signups (account_id, kind, email, email_hash, lang, source, page_id)
       SELECT $1, 'newsletter', $2, $3, $4, $5, $6
        WHERE (SELECT count(*) FROM store_signups WHERE account_id = $1 AND kind = 'newsletter') < ${SIGNUPS_MAX}
     ON CONFLICT (account_id, email_hash) WHERE kind = 'newsletter' DO NOTHING`,
    [shop.id, seal(email), hash, lang, source, pageId],
  );
  if (put.rowCount) return { status: 200, body: { result: "ok" } };
  /* nothing kept: on the list already, or the store is at its ceiling (still "ok") */
  const had = await pool.query(`SELECT 1 FROM store_signups WHERE account_id = $1 AND kind = 'newsletter' AND email_hash = $2`, [shop.id, hash]);
  return had.rows.length ? { status: 200, body: { result: "already" } } : { status: 200, body: { result: "ok" } };
}

/** "Remind me when it's back": { email, lang, product (its id), size? }. Only for a product the store shows (not in
    the bin, not hidden) that is sold out: a product in sizes needs one of its sizes that is sold out, or no size when
    every size is. A product that can be bought answers "in-stock"; one the store no longer shows, or a size or colour it
    no longer has, answers "gone". */
export async function backInStockSignup(slug: unknown, body: Record<string, unknown>): Promise<SignupResult> {
  const email = visitorEmail(body.email);
  const id = productId(body.product);
  if (!email || id === null) return { status: 400, body: { result: "invalid" } };
  const asked = sizeName(body.size);
  /* a colour of a product in colours (its id): that colour (of that size) must be the one sold out */
  const colour = colourIdOf(body.colour);
  const shop = await openShop(slug);
  if (!("id" in shop)) return shop;
  const p = (await savedProducts(shop.id)).find((x) => !inBin(x) && !x.hidden && productId(x.id) === id);
  if (!p) return { status: 409, body: { result: "gone" } };
  const sizes = productSizes(p);
  /* the size under its name now (a page opened before he renamed it sends the old one) */
  const size = sizeOf(sizes, asked)?.name ?? asked;
  if (colour) {
    const c = productColours(p).find((x) => x.id === colour);
    if (!c || (size && !sizes.some((z) => z.name === size))) return { status: 409, body: { result: "gone" } };
    const left = c.sizes ? (size ? c.sizes[size] ?? 0 : c.quantity) : isUnlimited(p) ? 1 : c.quantity;
    if (left > 0) return { status: 409, body: { result: "in-stock" } };
  } else if (size) {
    const z = sizes.find((x) => x.name === size);
    if (!z) return { status: 409, body: { result: "gone" } };
    if (z.quantity > 0) return { status: 409, body: { result: "in-stock" } };
  } else if (sellableStock(p) > 0) return { status: 409, body: { result: "in-stock" } };
  /* the ceiling counts those still waiting (those told keep no address); someone told before who asks again for the
     same product and size waits again, on the same row */
  const pool = await db();
  const lang = (await mailLangOf(pool, shop.id, body.lang)) ?? "ar";
  await pool.query(
    `INSERT INTO store_signups (account_id, kind, email, email_hash, lang, source, product_id, size, product_name)
       SELECT $1, 'back_in_stock', $2, $3, $4, 'product', $5, $6, $7
        WHERE (SELECT count(*) FROM store_signups WHERE account_id = $1 AND kind = 'back_in_stock' AND notified_at IS NULL) < ${SIGNUPS_MAX}
     ON CONFLICT (account_id, email_hash, product_id, size) WHERE kind = 'back_in_stock'
       DO UPDATE SET email = EXCLUDED.email, lang = EXCLUDED.lang, notified_at = NULL, claim_key = NULL, claimed_at = NULL, key_at = NULL, created_at = now()
       WHERE store_signups.notified_at IS NOT NULL`,
    [shop.id, seal(email), keyOf(shop.id, email), lang, id, plainText(variantKey(size, colour)), plainText(cleanLine(p.name, PRODUCT_MAX.name) || null)],
  );
  return { status: 200, body: { result: "ok" } };
}

/** The newsletter's numbers, never its addresses: how many, how many joined this month (Jordan time) and in the last 7
    days, by the language they signed up in, and by where the block was (the home page, an info page, a product page) */
export type NewsletterStats = {
  total: number;
  thisMonth: number;
  lastWeek: number;
  byLang: { ar: number; en: number };
  bySource: { home: number; page: number; product: number };
};

export async function newsletterStats(accountId: string): Promise<NewsletterStats> {
  const { rows } = await (await db()).query(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE created_at >= ${jordanStart("month")})::int AS month,
            count(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS week,
            count(*) FILTER (WHERE lang = 'en')::int AS en,
            count(*) FILTER (WHERE source = 'page')::int AS page,
            count(*) FILTER (WHERE source = 'product')::int AS product
       FROM store_signups WHERE account_id = $1 AND kind = 'newsletter'`,
    [accountId],
  );
  const r = rows[0] ?? {};
  const n = (v: unknown) => Number(v) || 0;
  const total = n(r.total);
  return {
    total,
    thisMonth: n(r.month),
    lastWeek: n(r.week),
    byLang: { ar: total - n(r.en), en: n(r.en) },
    bySource: { home: total - n(r.page) - n(r.product), page: n(r.page), product: n(r.product) },
  };
}

/* ---------------- back in stock: numbers only, and the merchant's two actions ---------------- */

/** One product (and size) people are waiting for: how many are waiting, how many are in a batch being sent right now
    (`sending`: handed to the email service, its answer not settled yet, finished by the press or the sweep), how many
    were told it is back so far, and whether it can be bought now (`ready`: shown on the store and in stock, so "Tell them it's back" can go for those
    waiting). No address,
    no id of a request: the merchant never sees who they are. */
export type BackInStockGroup = {
  productId: number;
  /* its name now, or as it was when the first email was left if it is gone */
  product: string;
  /* the size asked for, as it was named then ("" for the whole product); with a colour "size#colour id" (variantKey),
     the key the merchant's actions send back */
  size: string;
  /* a colour asked for: its names and swatch now (the merchant's list shows it beside the size, sizeShown) */
  colour?: { ar: string; en: string; hex: string };
  sizeShown?: string;
  /* waiting for a press: not told and in no batch */
  waiting: number;
  sending: number;
  notified: number;
  /* the newest request still waiting, and the last time those waiting were told */
  lastAt: string | null;
  notifiedAt: string | null;
  /* in the bin or no longer on his list */
  gone: boolean;
  ready: boolean;
};
export type BackInStockStats = { waiting: number; sending: number; notified: number; products: number; groups: BackInStockGroup[] };

/* the most products (and sizes) listed: far above a real store's sold-out list */
const GROUPS_MAX = 500;

/* whether this saved product (and size) can be bought on the store now */
const readyNow = (p: Record<string, unknown> | undefined, key: string) => {
  if (!p || inBin(p) || p.hidden) return false;
  const { size, colour } = variantOf(p, key);
  if (colour) {
    const c = productColours(p).find((x) => x.id === colour);
    if (!c) return false;
    if (!c.sizes) return isUnlimited(p) || c.quantity > 0;
    const z = size ? sizeOf(productSizes(p), size) : undefined;
    return (size ? (z ? c.sizes[z.name] ?? 0 : 0) : c.quantity) > 0;
  }
  if (!size) return sellableStock(p) > 0;
  return (sizeOf(productSizes(p), size)?.quantity ?? 0) > 0;
};
/* the colour a request's key names, as the product has it now */
const colourOfKey = (p: Record<string, unknown> | undefined, key: string) => {
  const cid = p ? variantOf(p, key).colour : "";
  const c = p && cid ? productColours(p).find((x) => x.id === cid) : undefined;
  return c ? { ar: c.ar, en: c.en, hex: c.hex } : undefined;
};

/** The back-in-stock numbers of the merchant's own store: in total, and per product and size (most waiting first) */
export async function backInStockStats(accountId: string): Promise<BackInStockStats> {
  const pool = await db();
  const { rows } = await pool.query(
    `SELECT product_id, size,
            count(*) FILTER (WHERE notified_at IS NULL AND claim_key IS NULL)::int AS waiting,
            count(*) FILTER (WHERE notified_at IS NULL AND claim_key IS NOT NULL)::int AS sending,
            count(*) FILTER (WHERE notified_at IS NOT NULL)::int AS notified,
            max(created_at) FILTER (WHERE notified_at IS NULL) AS last_at,
            max(notified_at) AS notified_at,
            (array_agg(product_name ORDER BY id))[1] AS name
       FROM store_signups WHERE account_id = $1 AND kind = 'back_in_stock'
      GROUP BY product_id, size
      ORDER BY count(*) FILTER (WHERE notified_at IS NULL) DESC, max(id) DESC
      LIMIT ${GROUPS_MAX}`,
    [accountId],
  );
  const products = new Map<number, Record<string, unknown>>();
  for (const p of await savedProducts(accountId)) {
    const pid = productId(p.id);
    if (pid !== null && !products.has(pid)) products.set(pid, p);
  }
  const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
  const groups = rows.map((r): BackInStockGroup => {
    const pid = Number(r.product_id);
    const p = products.get(pid);
    const size = String(r.size ?? "");
    const waiting = Number(r.waiting) || 0;
    return {
      productId: pid,
      product: (p && !inBin(p) && cleanLine(p.name, PRODUCT_MAX.name)) || String(r.name ?? ""),
      size,
      ...(variantOf(p, size).colour ? { sizeShown: variantOf(p, size).size, ...(colourOfKey(p, size) ? { colour: colourOfKey(p, size) } : {}) } : {}),
      waiting,
      sending: Number(r.sending) || 0,
      notified: Number(r.notified) || 0,
      lastAt: iso(r.last_at),
      notifiedAt: iso(r.notified_at),
      gone: !p || inBin(p),
      ready: readyNow(p, size),
    };
  });
  const totals = await pool.query(
    `SELECT count(*) FILTER (WHERE notified_at IS NULL AND claim_key IS NULL)::int AS waiting,
            count(*) FILTER (WHERE notified_at IS NULL AND claim_key IS NOT NULL)::int AS sending,
            count(*) FILTER (WHERE notified_at IS NOT NULL)::int AS notified,
            count(DISTINCT product_id) FILTER (WHERE notified_at IS NULL)::int AS products
       FROM store_signups WHERE account_id = $1 AND kind = 'back_in_stock'`,
    [accountId],
  );
  const t = totals.rows[0] ?? {};
  return { waiting: Number(t.waiting) || 0, sending: Number(t.sending) || 0, notified: Number(t.notified) || 0, products: Number(t.products) || 0, groups };
}

/* the product and size a merchant's action names: { product (its id), size? ("" or missing: the whole product) } */
function groupOf(body: Record<string, unknown>): { id: number; size: string } | null {
  const id = productId(body.product);
  if (id === null) return null;
  if (body.size !== undefined && body.size !== null && typeof body.size !== "string") return null;
  return { id, size: cleanVariant(body.size) };
}

/** Clears the waiting list of one product (and size) of the merchant's own store: those still waiting are deleted
    (nobody is emailed). Those already told stay counted (their addresses are already gone), and so do those in a batch
    being sent right now (claim_key): it settles them. */
export async function clearBackInStock(accountId: string, body: Record<string, unknown>): Promise<{ status: 200; body: { result: "ok"; cleared: number } } | { status: 400; body: { result: "invalid" } }> {
  const g = groupOf(body);
  if (!g) return { status: 400, body: { result: "invalid" } };
  const { rowCount } = await (await db()).query(
    `DELETE FROM store_signups WHERE account_id = $1 AND kind = 'back_in_stock' AND product_id = $2 AND size = $3 AND notified_at IS NULL AND claim_key IS NULL`,
    [accountId, g.id, g.size],
  );
  return { status: 200, body: { result: "ok", cleared: rowCount ?? 0 } };
}

/* Limits of "Tell them it's back", all here on the server: one press emails at most NOTIFY_BATCH (one request to Resend;
   more waiting: he presses again); a store emails at most NOTIFY_SHOP_DAY a day; one address gets at most
   NOTIFY_ADDRESS_DAY of these a day from all stores together, so no store can use it to flood a mailbox (the ones over
   it stay waiting for another day). */
const NOTIFY_BATCH = 100;
const NOTIFY_SHOP_DAY = 1000;
const NOTIFY_ADDRESS_DAY = 5;

export type NotifyResult =
  | { status: 403; body: ReturnType<typeof planRefusal> }
  | { status: 200; body: { result: "ok"; sent: number; left: number; stub?: true } }
  /* the emails may have gone out (the email service gave no clear answer) and are finished by the sweep in a few
     minutes; or nobody waits for a press but some are in such a batch. Never sent again under another key. */
  | { status: 202; body: { result: "sending"; left: number; sent?: number } }
  | { status: 400; body: { result: "invalid" } }
  /* the product is gone, or nobody is waiting for it (any more) */
  | { status: 404; body: { result: "none" } }
  /* the store can't sell (suspended, not published, paused), or the product (that size) can't be bought now */
  | { status: 409; body: { result: "closed" | "sold-out" } }
  /* his plan paused new orders: nobody could buy it, so nobody is told and the waiting stay */
  | { status: 409; body: { result: "orders-paused" } }
  | { status: 429; body: { result: "slow-down" } }
  /* email is not set up on this server (production without RESEND_API_KEY / EMAIL_FROM), or Resend refused it */
  | { status: 503; body: { result: "no-sender" | "failed" } };

const isDev = () => process.env.NODE_ENV !== "production";

/* A press's batch handed to Resend whose outcome was never noted for this long (the server stopped, the answer never
   came, a step after it failed) belongs to a process that is gone: the sweep (sweepBackInStock) settles it. A press takes
   at most about a minute (two tries of 30 seconds). */
const STALE_MINUTES = 3;
/* Resend keeps a key 24 hours: a batch still not settled after this many hours is taken as told (its address wiped),
   never sent under its key again (Resend could have forgotten it and send twice) */
const KEY_HOURS = 23;
/* a refused batch is sent one by one, each on its turn of the shared clock: a press does so only this long, and the
   sweep finishes the rest (under STALE_MINUTES with the two tries before it) */
const EACH_MS = 8_000;
/* this many refused one by one and none taken: the fault may be in our own request, so it stops there */
const REFUSED_MAX = 5;

type Claimed = { id: string; email: string; lang: EmailLang };
type ShopRow = { slug: string; name: string; status: string; paused: boolean; published: boolean; setup: string | null };

/* the merchant's store (open or not) and his saved product, or why "Tell them it's back" can't go now */
async function sellable(accountId: string, product: number, size: string): Promise<{ s: ShopRow; p: Record<string, unknown>; languages: StoreLanguage } | "none" | "closed" | "sold-out"> {
  const shop = await (await db()).query(
    `SELECT s.slug, s.name, s.status, s.paused, s.published, d.value AS setup FROM shops s
       ${joinSaved("d", "s.account_id", "seen-setup")} WHERE s.account_id = $1`,
    [accountId],
  );
  const s = shop.rows[0] as ShopRow | undefined;
  if (!s) return "none";
  /* the button would open a store that can't sell */
  if (!isOpen(s)) return "closed";
  const p = (await savedProducts(accountId)).find((x) => !inBin(x) && productId(x.id) === product);
  if (!p) return "none";
  if (!readyNow(p, size)) return "sold-out";
  return { s, p, languages: await storeLangOf(await db(), accountId) };
}

/* the emails of one batch, always in the same order and the same words, so the batch sent again under its key (the
   sweep) is the very same request */
function emailsOf({ s, p, languages }: { s: ShopRow; p: Record<string, unknown>; languages: StoreLanguage }, product: number, size: string, rows: Claimed[]): Email[] {
  const store = cleanSetup(parseJson(s.setup))?.name || s.name || s.slug;
  /* its name in each customer's language, its main name where it has none */
  const words = { name: cleanLine(p.name, PRODUCT_MAX.name), ...cleanProductWords(p) };
  const url = `https://${SITE_HOST}/${s.slug}?p=${product}`;
  return [...rows]
    .sort((a, b) => Number(a.id) - Number(b.id))
    .map((x) => {
      /* the size and, for a colour, its name in the customer's language */
      const c = colourOfKey(p, size);
      /* the store's own language when it has one only now, whatever page he signed up on */
      const lang = langIn(languages, x.lang) ?? "ar";
      const w = backInStockEmail(lang, { store, product: lineName(words, lang), size: variantOf(p, size).size, colour: c ? colourName(c, lang) : "", url });
      return { to: x.email, lang, subject: w.subject, heading: w.heading, text: w.text, button: w.button, sender: store, contact: storeHome(s.slug), foot: { lang, text: w.foot } };
    });
}

/* a batch's key, and its length: one split from it is that key, "-" and its row's id */
const newKey = () => `back-in-stock:${randomUUID()}`;
const BASE_KEY = "back-in-stock:".length + 36;

/* the allowances (reserveTry) of each request in a batch, by its row: given back when nothing went out to it. On
   globalThis, as the sweep's own state: a press takes them and the sweep may settle them. In memory, like the counts. */
const al = globalThis as typeof globalThis & { bastahStockTries?: Map<string, () => void> };
const tries = (al.bastahStockTries ??= new Map());
const settled = (rows: { id: unknown }[], sent: boolean): number => {
  for (const { id } of rows) {
    if (!sent) tries.get(String(id))?.();
    tries.delete(String(id));
  }
  return rows.length;
};

/* What Resend's answers said of the addresses, in memory (a restart only forgets it, and the next press learns it again):
   - refused: the rows it refused. The next press tries them last, so they never stand in front of the good ones;
   - proven: the split batches it took an email of, so the request itself is right and a refusal is the address's fault. */
const an = globalThis as typeof globalThis & { bastahStockAnswers?: { refused: Set<string>; proven: Set<string> } };
const answers = (an.bastahStockAnswers ??= { refused: new Set(), proven: new Set() });
const baseOf = (key: string) => key.slice(0, BASE_KEY);
const prove = (key: string) => {
  if (answers.proven.size > 1_000) answers.proven.clear();
  answers.proven.add(baseOf(key));
};

/* Told: marked and the address wiped in ONE statement, only rows still in this batch (claim_key), so a restart can
   never leave a row told with its address kept. Gives how many. */
const markTold = async (accountId: string, key: string) =>
  settled(
    (
      await (await db()).query(
        `UPDATE store_signups SET notified_at = now(), email = '', claim_key = NULL, claimed_at = NULL, key_at = NULL
          WHERE account_id = $1 AND kind = 'back_in_stock' AND claim_key = $2 AND notified_at IS NULL RETURNING id`,
        [accountId, key],
      )
    ).rows,
    true,
  );
/* the addresses Resend refused, each under its own key. Closed (the row deleted, so it is not counted as told) only when
   it took another email of the same split batch; with no such proof they wait again: a mistake in our own request must
   never erase the people waiting. */
const settleRefused = async (accountId: string, keys: string[]): Promise<void> => {
  if (!keys.length) return;
  const mine = `account_id = $1 AND kind = 'back_in_stock' AND claim_key = ANY($2::text[]) AND notified_at IS NULL RETURNING id`;
  const bad = answers.proven.has(baseOf(keys[0]));
  const { rows } = await (await db()).query(bad ? `DELETE FROM store_signups WHERE ${mine}` : `UPDATE store_signups SET claim_key = NULL, claimed_at = NULL, key_at = NULL WHERE ${mine}`, [accountId, keys]);
  settled(rows, false);
  if (bad) for (const x of rows) answers.refused.delete(String(x.id));
};
/* the order a split batch is tried in: those refused before last, the others from both ends in turn, so a run of bad
   addresses at either end doesn't stop it before a good one */
const tryOrder = (rows: Claimed[]): Claimed[] => {
  const fresh = rows.filter((x) => !answers.refused.has(x.id)).sort((a, b) => Number(a.id) - Number(b.id));
  const turns = fresh.map((_, i) => (i % 2 ? fresh[fresh.length - 1 - (i >> 1)] : fresh[i >> 1]));
  return [...turns, ...rows.filter((x) => answers.refused.has(x.id))];
};
/* nothing of the batch went out (Resend said so clearly): its requests wait again, for another press. With it, those
   split from the same batch (sendEach) that were never tried (key_at empty): they would get the same answer now. */
const giveBack = async (accountId: string, key: string) =>
  settled(
    (
      await (await db()).query(
        `UPDATE store_signups SET claim_key = NULL, claimed_at = NULL, key_at = NULL
          WHERE account_id = $1 AND kind = 'back_in_stock' AND notified_at IS NULL
            AND (claim_key = $2 OR (key_at IS NULL AND left(claim_key, ${BASE_KEY}) = left($2, ${BASE_KEY}))) RETURNING id`,
        [accountId, key],
      )
    ).rows,
    false,
  );

/* an answer that doesn't say whether the emails went out: none came (a timeout, no connection, or the same key still
   being answered: Resend's 409 concurrent_idempotent_requests) or Resend's own trouble */
const unclear = (status: number) => status === 0 || status >= 500;

/* What an answer means for a batch (as for the campaigns, server/campaigns.ts verdictOf). `maybe`: a try under this key
   may have gone out before.
   - "told": Resend took it; or a 409 after a try that may have gone out: the key already carried a request with other
     words (the product renamed meanwhile), which Resend keeps as taken: sending it under another key would send twice;
   - "keep": it may have gone out and can't be settled now: it stays in its batch, sent again under the same key later;
   - "refused": Resend refused the request itself (an address it won't take, 400 / 422). That holds after a try that may
     have gone out too: under the same key it answers a request it took with its first answer, so it never took one;
   - "back": nothing went out: those requests wait again. Our own key refused (401 / 403) says nothing of the address,
     nor, as it comes before the batch's key is looked at, of an earlier try. */
function verdictOf(status: number, maybe: boolean): "told" | "keep" | "refused" | "back" {
  if (status >= 200 && status < 300) return "told";
  if (status === 409) return maybe ? "told" : "keep";
  if (status === 400 || status === 422) return "refused";
  return maybe ? "keep" : "back";
}

/** A refused batch (one address Resend won't take makes it refuse them all): each email on its own, so one bad address
    never costs the others. Each gets its own key, kept on its row BEFORE anything is sent, with key_at empty until its
    first try: after a restart the sweep sends each under that same key, and knows which were never tried. The refused
    stay claimed until the end, which says whether they are closed or wait again (settleRefused). `until`: none is
    started after it. Gives how many went out, whether some are left for the sweep, and the answer that sent the rest
    back to waiting (0: none did). */
async function sendEach(accountId: string, key: string, batch: Claimed[], emailOf: (x: Claimed) => Email, until = Infinity): Promise<{ sent: number; open: boolean; stop: number }> {
  const pool = await db();
  const rows = tryOrder(batch);
  const keys = rows.map((x) => `${key}-${x.id}`);
  await pool.query(
    `UPDATE store_signups s SET claim_key = t.k, claimed_at = now(), key_at = NULL FROM unnest($3::bigint[], $4::text[]) AS t (id, k)
      WHERE s.account_id = $1 AND s.claim_key = $2 AND s.id = t.id AND s.notified_at IS NULL`,
    [accountId, key, rows.map((x) => x.id), keys],
  );
  let sent = 0;
  const refused: string[] = [];
  let refusal = 0;
  const end = async (open: boolean, stop: number) => {
    await settleRefused(accountId, refused);
    return { sent, open, stop: stop || (sent ? 0 : refusal) };
  };
  for (let i = 0; i < rows.length; i++) {
    if (Date.now() >= until) return end(true, 0);
    await resendTurn();
    /* still its own and never tried (another process may have taken it meanwhile) */
    const own = await pool.query(
      `UPDATE store_signups SET claimed_at = now(), key_at = now() WHERE account_id = $1 AND claim_key = $2 AND notified_at IS NULL AND key_at IS NULL`,
      [accountId, keys[i]],
    );
    if (!own.rowCount) continue;
    const status = await sendEmailBatch([emailOf(rows[i])], keys[i]);
    const v = verdictOf(status, unclear(status));
    if (v === "told") {
      prove(key);
      sent += await markTold(accountId, keys[i]);
      continue;
    }
    if (v === "refused") {
      answers.refused.add(rows[i].id);
      refused.push(keys[i]);
      refusal = status;
      if (sent || refused.length < REFUSED_MAX) continue;
    }
    console.error("[back in stock] sending one by one, Resend answered", status);
    /* no clear answer: this one stays under its key, and it and the untried ones are the sweep's */
    if (v === "keep") return end(true, 0);
    await giveBack(accountId, keys[i]);
    return end(false, status);
  }
  return end(false, 0);
}

type Queries = { query: (sql: string, v: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };
/* how many are still waiting for a press (those given back included; those in a batch being sent are not) */
const waiting = async (q: Queries, accountId: string, g: { id: number; size: string }) =>
  Number((await q.query(`SELECT count(*)::int AS n FROM store_signups WHERE account_id = $1 AND kind = 'back_in_stock' AND product_id = $2 AND size = $3 AND notified_at IS NULL AND claim_key IS NULL`, [accountId, g.id, g.size])).rows[0]?.n ?? 0);
/** Whether more wait now than a press before left waiting: they came since, and it never told them */
export async function moreWaiting(accountId: string, body: Record<string, unknown>, left: number): Promise<boolean> {
  const g = groupOf(body);
  return !!g && (await waiting(await db(), accountId, g)) > left;
}

/** "Tell them it's back": emails those waiting for one product (and size) of the merchant's own store that it can be
    bought again, each in the language they asked in, with a button to its page, under the store's name. Only once it
    can really be bought (shown, in stock, the store open). Bastah opens the addresses only here, to send: the merchant
    never sees them. The waiting are claimed first, in one step (two presses at once can't both send to the same
    person), the oldest first, under a new key for Resend kept on their rows (claim_key; notified_at stays empty). Once
    Resend took them, each is marked told and its address wiped in one statement; when nothing went out they wait again.
    A batch refused for one bad address is sent one by one (sendEach).
    A batch whose outcome was never noted (a restart while sending, no answer) is settled by the sweep
    (sweepBackInStock): sent again under its same key, which Resend answers without sending twice. In development
    without email set up, nothing is sent and nothing is claimed (`stub`). */
export async function notifyBackInStock(accountId: string, body: Record<string, unknown>): Promise<NotifyResult> {
  const g = groupOf(body);
  if (!g) return { status: 400, body: { result: "invalid" } };
  /* only on a plan that has these emails (server/plans.ts). Shoppers can still ask, and the waiting are kept */
  const plan = await planOf(accountId);
  if (!planHas(plan, "backInStock")) return { status: 403, body: planRefusal(plan, "backInStock") };
  /* here and not in `sellable`: the sweep asks that one too, and a batch already handed over must still finish */
  if (ordersPaused(plan)) return { status: 409, body: { result: "orders-paused" } };
  if (!emailOn() && !isDev()) return { status: 503, body: { result: "no-sender" } };
  const ok = await sellable(accountId, g.id, g.size);
  if (ok === "none") return { status: 404, body: { result: "none" } };
  if (ok === "closed" || ok === "sold-out") return { status: 409, body: { result: ok } };
  const pool = await db();
  const left = (q: Queries = pool) => waiting(q, accountId, g);

  const key = newKey();
  /* the batch: each reader's allowances taken at once, before anything is waited for; the ones over a limit are not
     claimed (they stay waiting); one with no address that can be used is marked told (nothing to send). One transaction,
     so the rows claimed under the key are exactly the emails sent under it. */
  const backs = new Map<string, () => void>();
  const go: Claimed[] = [];
  let over = 0;
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const picked = await c.query(
      `SELECT id, email, lang FROM store_signups
        WHERE account_id = $1 AND kind = 'back_in_stock' AND product_id = $2 AND size = $3 AND notified_at IS NULL AND claim_key IS NULL
        ORDER BY id = ANY($4::bigint[]), id LIMIT ${NOTIFY_BATCH} FOR UPDATE SKIP LOCKED`,
      [accountId, g.id, g.size, [...answers.refused]],
    );
    const unusable: string[] = [];
    for (const r of picked.rows as { id: string; email: string; lang: string }[]) {
      const email = visitorEmail(r.email);
      if (!email) {
        unusable.push(String(r.id));
        continue;
      }
      const shopTry = reserveTry(`stock-mail-shop:${accountId}`, NOTIFY_SHOP_DAY, 24 * 60);
      const addressTry = shopTry ? reserveTry(`stock-mail:${emailKey(email)}`, NOTIFY_ADDRESS_DAY, 24 * 60) : null;
      if (!shopTry || !addressTry) {
        shopTry?.();
        over++;
        continue;
      }
      backs.set(String(r.id), () => (shopTry(), addressTry()));
      go.push({ id: String(r.id), email, lang: langOr(r.lang) });
    }
    if (!picked.rows.length) {
      await c.query("ROLLBACK");
      /* nobody waits for a press, but some are in a batch still being settled: they are being told, not gone (through
         this connection, out of its transaction now: never a second one while it is held, r3 PR #47) */
      const inBatch = await c.query(
        `SELECT 1 FROM store_signups WHERE account_id = $1 AND kind = 'back_in_stock' AND product_id = $2 AND size = $3 AND notified_at IS NULL AND claim_key IS NOT NULL LIMIT 1`,
        [accountId, g.id, g.size],
      );
      return inBatch.rows.length ? { status: 202, body: { result: "sending", left: 0 } } : { status: 404, body: { result: "none" } };
    }
    if (!emailOn() && go.length) {
      /* development without email: answered as it would be, nothing claimed nor sent */
      await c.query("ROLLBACK");
      for (const b of backs.values()) b();
      console.info(`[dev] back in stock: ${go.length} email(s) for product ${g.id} (email is off, nothing was sent)`);
      return { status: 200, body: { result: "ok", sent: 0, left: await left(c), stub: true } };
    }
    if (unusable.length) await c.query(`UPDATE store_signups SET notified_at = now(), email = '' WHERE account_id = $1 AND id = ANY($2::bigint[])`, [accountId, unusable]);
    if (go.length)
      await c.query(`UPDATE store_signups SET claim_key = $2, claimed_at = now(), key_at = now() WHERE account_id = $1 AND id = ANY($3::bigint[])`, [accountId, key, go.map((x) => x.id)]);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    for (const b of backs.values()) b();
    throw e;
  } finally {
    c.release();
  }
  if (!go.length) return over ? { status: 429, body: { result: "slow-down" } } : { status: 200, body: { result: "ok", sent: 0, left: await left() } };

  /* from here on the rows are in the batch: whatever happens (a throw, a restart), the sweep settles them, and their
     allowances with them */
  for (const [id, b] of backs) tries.set(id, b);
  try {
    const emails = emailsOf(ok, g.id, g.size, go);
    let status = await sendEmailBatch(emails, key);
    let maybe = unclear(status);
    /* no answer, or Resend's own trouble: once more under the same key (never sent twice) */
    if (unclear(status)) status = await sendEmailBatch(emails, key);
    maybe ||= unclear(status);
    const v = verdictOf(status, maybe);
    if (v === "told") {
      await markTold(accountId, key);
      return { status: 200, body: { result: "ok", sent: go.length, left: await left() } };
    }
    const stopped = (s: number): NotifyResult => (s === 429 ? { status: 429, body: { result: "slow-down" } } : { status: 503, body: { result: s === -1 ? "no-sender" : "failed" } });
    if (v === "refused") {
      console.error("[back in stock] a batch was refused:", status);
      /* alone: nothing says whether it is the address or our request, so it waits (and is tried last) */
      if (go.length === 1) {
        answers.refused.add(go[0].id);
        await giveBack(accountId, key);
        return stopped(status);
      }
      const r = await sendEach(accountId, key, go, (x) => emailsOf(ok, g.id, g.size, [x])[0], Date.now() + EACH_MS);
      if (r.open) {
        kickBackInStockLater();
        return { status: 202, body: { result: "sending", sent: r.sent, left: await left() } };
      }
      return r.stop && !r.sent ? stopped(r.stop) : { status: 200, body: { result: "ok", sent: r.sent, left: await left() } };
    }
    console.error("[back in stock] Resend answered", status, v === "keep" ? "(kept for the sweep)" : "");
    if (v === "back") {
      await giveBack(accountId, key);
      return stopped(status);
    }
    /* maybe sent: the sweep sends it again under the same key once it is stale; the merchant is told they are being
       sent (not that it failed: pressing again could not reach them, they are in this batch) */
    kickBackInStockLater();
    return { status: 202, body: { result: "sending", left: await left() } };
  } catch (e) {
    kickBackInStockLater();
    throw e;
  }
}

/* ---------------- the sweep: batches whose outcome was never noted ---------------- */

/* one sweep at a time per server process, kept across Next's reloads of this file in development */
const sw = globalThis as typeof globalThis & { dukkanBackInStock?: { running: boolean; timer: ReturnType<typeof setTimeout> | null } };
const sweep = (sw.dukkanBackInStock ??= { running: false, timer: null });

/** Settles the back-in-stock batches whose outcome was never noted (on the server's start, instrumentation.ts, and
    again every minute while some are left). Never waits. */
export function kickBackInStock(): void {
  if (sweep.running) return;
  sweep.running = true;
  void sweepBackInStock()
    .then((more) => {
      if (more) kickBackInStockLater(60_000);
    })
    .catch((e) => {
      console.error("[back in stock] sweep stopped, trying again in a minute:", (e as Error)?.message ?? e);
      kickBackInStockLater(60_000);
    })
    .finally(() => {
      sweep.running = false;
    });
}

function kickBackInStockLater(ms = (STALE_MINUTES * 60 + 15) * 1000): void {
  if (sweep.timer) return;
  sweep.timer = setTimeout(() => ((sweep.timer = null), kickBackInStock()), ms);
}

/** Each stale batch: taken again (so another process doesn't send it at the same time), sent again under its own key
    with the very same emails (Resend answers one it took without sending twice), then marked told and wiped; sent one by
    one when Resend refused it (sendEach; one email alone: settleRefused, at the end), and given back to waiting when nothing went out or
    the product can't be bought any more. Gives whether batches are still left to settle later. */
export async function sweepBackInStock(): Promise<boolean> {
  const pool = await db();
  /* past what Resend keeps: whether it went out is not known, and it is never sent again */
  const lost = await pool.query(
    `UPDATE store_signups SET notified_at = now(), email = '', claim_key = NULL, claimed_at = NULL, key_at = NULL
      WHERE kind = 'back_in_stock' AND claim_key IS NOT NULL AND notified_at IS NULL AND key_at < now() - make_interval(hours => ${KEY_HOURS}) RETURNING id`,
  );
  settled(lost.rows, true);
  if (lost.rowCount) console.error(`[back in stock] ${lost.rowCount} request(s) never settled within ${KEY_HOURS} hours: taken as told`);
  const stale = await pool.query(
    `SELECT DISTINCT account_id, claim_key, product_id, size, key_at IS NULL AS untried FROM store_signups
      WHERE kind = 'back_in_stock' AND claim_key IS NOT NULL AND notified_at IS NULL AND claimed_at < now() - make_interval(mins => ${STALE_MINUTES}) LIMIT 50`,
  );
  /* the refused of each split batch, settled once the others of it had their answer in this sweep */
  const held = new Map<string, { accountId: string; keys: string[] }>();
  for (const b of emailOn() ? stale.rows : []) {
    const accountId = String(b.account_id);
    const key = String(b.claim_key);
    const mine = await pool.query(
      `UPDATE store_signups SET claimed_at = now(), key_at = COALESCE(key_at, now()) WHERE account_id = $1 AND kind = 'back_in_stock' AND claim_key = $2 AND notified_at IS NULL
          AND claimed_at < now() - make_interval(mins => ${STALE_MINUTES}) RETURNING id, email, lang`,
      [accountId, key],
    );
    if (!mine.rows.length) continue;
    const ok = await sellable(accountId, Number(b.product_id), String(b.size ?? ""));
    if (typeof ok === "string") {
      /* the product can't be bought any more (or the store can't sell): they wait again for the next "Tell them" */
      await giveBack(accountId, key);
      continue;
    }
    const rows: Claimed[] = mine.rows.map((r) => ({ id: String(r.id), email: visitorEmail(r.email) ?? "", lang: langOr(r.lang) }));
    const emails = emailsOf(ok, Number(b.product_id), String(b.size ?? ""), rows);
    /* each on its turn of the clock every bulk sender shares (server/resendPace.ts) */
    await resendTurn();
    let status = await sendEmailBatch(emails, key);
    const maybe = b.untried !== true || unclear(status);
    if (unclear(status)) {
      await resendTurn();
      status = await sendEmailBatch(emails, key);
    }
    /* one split from a refused batch and never tried before (sendEach): only this try can have gone out */
    const v = verdictOf(status, maybe);
    if (v === "told") {
      /* (a 409 is taken as told, but proves nothing) */
      if (status < 300) prove(key);
      await markTold(accountId, key);
    } else if (v === "refused") {
      if (rows.length === 1) {
        answers.refused.add(rows[0].id);
        const h = held.get(baseOf(key)) ?? { accountId, keys: [] };
        h.keys.push(key);
        held.set(baseOf(key), h);
        /* as in sendEach: too many refused and none taken, the untried ones wait again too */
        if (h.keys.length >= REFUSED_MAX && !answers.proven.has(baseOf(key))) await giveBack(accountId, key);
      } else await sendEach(accountId, key, rows, (x) => emailsOf(ok, Number(b.product_id), String(b.size ?? ""), [x])[0]);
    } else if (v === "back") await giveBack(accountId, key);
    else console.error("[back in stock] a batch sent again got", status, "(kept for later)");
  }
  for (const h of held.values()) await settleRefused(h.accountId, h.keys);
  const leftOver = await pool.query(`SELECT 1 FROM store_signups WHERE kind = 'back_in_stock' AND claim_key IS NOT NULL AND notified_at IS NULL LIMIT 1`);
  return leftOver.rows.length > 0;
}
