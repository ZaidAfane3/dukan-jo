import type { PoolClient, QueryResultRow } from "pg";
import { STATUS_KEYS, type StatusKey } from "@/components/ordersContent";
import { SHIP_LEVELS, type Bi, type ShipLevel } from "@/components/diwan/platformSettings";
import { checkCoupon, cleanCoupon, cleanInvoice, cleanProductWords, countCouponUse, taxNumber as cleanTaxNumber, mergeUsedOnline, orderMatches, parseList, productCategories, PRODUCT_MAX, storeToday, type Coupon, type CouponRefusal } from "@/components/records";
import { countDiscountUses, discountAllowed, discountTerms, freeDeliveryShown, LEGACY_FD_ID, legacyFreeDelivery, priceDiscounts, runningNextCoupon, type AppliedDiscount, type DiscountCustomer } from "@/components/discounts";
import { cleanLine, cutText, safeStoredImage, shownName, SLUG_RULE } from "@/components/safe";
import { storeClock } from "@/components/publicStore";
import { latin } from "@/components/digits";
import { cleanCategoryList } from "@/components/storefront/categories";
import { cleanSetup } from "@/components/safeAccount";
import { maskEmail } from "@/components/safeEmail";
import { roundFils } from "@/components/moneyText";
import {
  checkCheckout, checkoutShipMode, freeCovers, freeKeys, ownSpeeds, shipSpeeds, speedKey, type SpeedOffer, holdsStockAfter, isUnlimited, kindHasSizes, lineColour, productColours, tookColoursOf, type LineColour, LIMITED_STOCK_MAX, mergeSoldOnline, newSizeTwice, orderPays, productKind, storeDelivery, ORDER_LIMITS, priceCart, productId, productShips, productSizes, salePrice, sellableStock, stockNotBack, stockTaken, takeStock, toFils, money,
  type CheckoutField, type Payment, type PricedLine, type Sellable,
  inBin,
} from "@/components/safeOrder";
import { highestOrderNumber, lastOrderNumber, ORDER_NUMBER_KEY, ORDER_NUMBER_START } from "@/components/orderNumbers";
import { courierApproved } from "./courierProof";
import { blind, open, plainDeep, plainText, seal } from "./crypto";
import { db } from "./db";
import { emailNotice, emailStockNotices, notify } from "./notify";
import { orderNoticeSoon, orderReceivedSoon } from "./orderNotices";
import { invoiceEmailSoon } from "./invoiceEmails";
import { cartsRecovered } from "./storeCarts";
import { findNextCode, giveNextCode, nextCodeComes, nextCodeFor, nextCodesFollowOrder, usableNextCode, useNextCode, type NextCode } from "./nextOrderCodes";
import { noteShopperOrder, shopperReady } from "./shoppers";
import { readSetting, readSettings } from "./settings";
import { lineNames } from "@/components/productWords";
import { langIn, storeLangOf } from "./storeEnglish";
import { noteStockAlerts, stockCrossings, type StockAlert } from "./stockAlerts";
import { ARCHIVE_BATCH, ARCHIVE_HOURS, ARCHIVED_AT_ONCE, archivable, type ArchiveSetting } from "@/components/orderArchive";
import { INVOICE_KEY } from "@/components/ordersContent";
import { lineFacts, stockMoves, taxNumberAtSale, waivedFee, type LineFacts } from "@/components/reportFacts";
import { noteOrderChange, noteStatusMove, noteStockMoves, orderFactsFor, stockReasonFor, storeTax } from "./reportData";
import type { MarkBook } from "@/components/closedMonths";
import type { OrderFacts } from "@/components/orderFacts";
import { ordersPaused, planHas, planOf } from "./plans";
import { freeUsedNotice, noteFreeUsed, type FreeNotice } from "./freeStart";

/* Orders customers place on a store's public page (app/[slug], POST /api/public/store/<slug>/orders), kept in
   store_orders so they reach the merchant (GET /api/orders) wherever he signs in.

   Nothing the customer's browser sends is trusted: it only says which products, how many of each, the size, the
   customer's details, the way to pay and a coupon code. Every price, the stock, the coupon, the delivery fee and the
   total are worked out here from the shop's own saved data, with the same rules the merchant's preview runs
   (components/safeOrder.ts, components/records.ts). No payment is taken yet: every order is saved as a test order
   (payment_status 'test') and the checkout tells the customer nothing is charged.

   Stock: placing an order takes none (F05: anyone can place one, for free); the store only refuses an order larger than
   the stock there is. The stock is taken when the order is really on (safeOrder.ts holdsStockAfter): a cash order once
   the merchant confirms it, a card or CliQ order once its payment is confirmed (setStoreOrderStatus,
   confirmStoreOrderPayment). It is checked again then, under a lock per shop, so two orders can't both take the last
   piece: the second confirmation is refused. store_orders.stock_taken says whether an order took its stock (orders
   placed before this rule took it when they were placed: true). A coupon's use is still counted when the order is
   placed. Each product an order took from counts how many the store sold online (soldOnline) and each coupon its
   online uses (usedOnline). The
   merchant's browser keeps its own copy of the products and coupons and sends it back whole on every save
   (components/serverSync.ts); the counts in that copy say which orders it has seen, so a save from an older copy
   (another tab, a page left open) gets the orders it has not seen taken again (mergeOnlineSales below), and his save
   can't put back stock that was sold in the meantime.

   A checkout sends a key of its own (`attempt`) and keeps it until it is told the order is in: sent again (the answer
   was lost on the way), the order already saved for it is answered, and nothing is placed or taken twice. */

/* the per-shop lock shared by placing an order and the merchant's saves of his products and coupons (two int keys) */
export const shopLock = (q: { query: PoolClient["query"] }, accountId: string | number) =>
  q.query(`SELECT pg_advisory_xact_lock(71002, ($1::bigint % 2147483647)::int)`, [accountId]);

/* the keys whose saved copy an order changes */
export const ONLINE_KEYS = ["seen-products", "seen-coupons"] as const;
export type OnlineKey = (typeof ONLINE_KEYS)[number];

const parse = (v: string | undefined): unknown => {
  if (v == null) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

type Shop = { account_id: string; slug: string; status: string; paused: boolean; published: boolean };

/** The shop at this link name, or null */
export async function findShop(q: { query: PoolClient["query"] }, slug: unknown): Promise<Shop | null> {
  const name = String(slug ?? "").toLowerCase();
  if (!SLUG_RULE.test(name)) return null;
  const { rows } = await q.query(`SELECT account_id, slug, status, paused, published FROM shops WHERE lower(slug) = $1 LIMIT 1`, [name]);
  return (rows[0] as Shop | undefined) ?? null;
}

/* only an open store takes orders: not suspended by Bastah, published, not paused by the merchant */
export const isOpen = (s: Pick<Shop, "status" | "published" | "paused">) => s.status !== "suspended" && s.published && !s.paused;

/** The products customers can buy (not in the bin, not hidden), as the cart prices them. `noShip`: the ones that are not
    delivered to an address (safeOrder productShips: a digital product, a service, or "Needs shipping" off). Also prices
    the carts customers leave (server/storeCarts.ts). Each product's colours too (safeOrder productColours): one must be
    chosen. `colours`: Diwan's product_colours switch; off, every product sells as having no colours (its colours are not
    even read). `images` also has a colour's own first picture, under "<id>|<colour id>", for the order line of that colour. Each line also
    keeps the product's name in the other language (components/productWords.ts), whatever the store's languages: the order
    stays readable in the language it was bought in after the store changes them. */
export function catalogOf(products: unknown, o: { colours?: boolean } = {}): { catalog: Sellable[]; images: Map<number | string, string>; noShip: Set<number>; cats: Map<number, string[]> } {
  const list = Array.isArray(products) ? products.filter(isObj) : [];
  const catalog: Sellable[] = [];
  const images = new Map<number | string, string>();
  const noShip = new Set<number>();
  /* each product's categories (a discount on chosen categories, components/discounts.ts) */
  const cats = new Map<number, string[]>();
  const seen = new Set<number>();
  for (const p of list) {
    if (inBin(p) || p.hidden) continue;
    const id = productId(p.id);
    if (id === null || seen.has(id)) continue;
    seen.add(id);
    const price = money(p.price);
    const sizes = productSizes(p);
    const colours = o.colours !== false ? productColours(p) : [];
    catalog.push({ id, name: shownName(cleanLine(p.name, PRODUCT_MAX.name)), ...lineNames(cleanProductWords(p)), price, sale: salePrice(price, p.sale), quantity: sellableStock(p), ...(sizes.length ? { sizes } : {}), ...(colours.length ? { colours } : {}) });
    /* a colour's own first picture, for its order lines (only while the product has a picture for each colour) */
    if (colours.length && p.colourPics === true && Array.isArray(p.colours)) {
      for (const c of p.colours) {
        const cid = isObj(c) && typeof c.id === "string" ? c.id : "";
        const cimg = isObj(c) && Array.isArray(c.images) ? safeStoredImage(c.images[0]) : "";
        if (cid && cimg && !cimg.startsWith("data:") && cimg.length <= 300) images.set(`${id}|${cid}`, cimg);
      }
    }
    if (!productShips(p)) noShip.add(id);
    cats.set(id, productCategories(p));
    /* the picture the merchant sees on the order: a file's address only, never picture data kept inside the product */
    const img = Array.isArray(p.images) ? safeStoredImage(p.images[0]) : "";
    if (img && !img.startsWith("data:") && img.length <= 300) images.set(id, img);
  }
  return { catalog, images, noShip, cats };
}

/** The ways to pay the store checkout offers now (Diwan's platform settings), as the cart names them */
export function storePaysFrom(methods: Record<string, { on: boolean }>): Payment[] {
  return (["cliq", "cash", "card"] as const).filter((p) => methods[p === "cash" ? "cod" : p]?.on);
}

/** What Diwan has on now that decides whether a store can sell (safeOrder readyToSell): the ways to pay and the cities
    Bastah Ship serves. Read by the store save (app/api/store PUT, "not-ready") and Diwan's store page. */
export async function sellPlatform(): Promise<{ pays: Payment[]; shipCities: { en: string[]; ar: string[] } }> {
  const s = await readSettings(["payment_methods", "dukkan_ship"] as const);
  return {
    pays: storePaysFrom(s.payment_methods as unknown as Record<string, { on: boolean }>),
    shipCities: { en: s.dukkan_ship.cities.map((x) => x.en), ar: s.dukkan_ship.cities.map((x) => x.ar) },
  };
}

export type PlacedOrder = {
  number: number;
  items: PricedLine[];
  subtotal: number;
  discount: number;
  delivery: number;
  total: number;
  coupon: string | null;
  fulfil: "delivery" | "pickup";
  pay: Payment;
  /* delivered by his own courier with no fee set: none is in the total and the receipt says the store confirms it (never
     "Free"). Left out on an order sent again after its answer was lost (the cart then keeps what it showed). */
  feeOpen?: boolean;
  /* the Bastah Ship speed it is delivered at (only on an order Bastah Ship delivers), or the id of his own courier's
     option with its name (`speedName`; standard: left out) */
  speed?: string;
  speedName?: Bi;
  /* every discount it got with what each took off (the code and the automatic ones), so the thank-you names them all as
     the merchant's order panel and invoice do; left out when it got none */
  discounts?: AppliedDiscount[];
  /* a next-order coupon ran when it was placed: the customer gets his code for his next order once this order is
     delivered (server/nextOrderCodes.ts), which the thank-you page says; left out when none ran */
  nextLater?: boolean;
};

/** What the cart works the delivery and the discount out from, as the store has them now: sent back with a "changed"
    answer, so a customer whose page has older ones (a new delivery fee, offer or coupon) sees the right total */
/* `fee` null: his own courier and no fee was ever set: the checkout says the store confirms it, and the total has none */
/* `discounts`: the store's automatic discounts as they are now; `notFor`: the ones this customer can't have (new or
   returning customers only, once per customer), which the cart then leaves out (components/discounts.ts); `speed`: the
   speed `fee` is the price of (safeOrder speedKey; left out: standard) */
export type Terms = { fee: number | null; freeDelivery: { on: boolean; min: number }; coupon?: Coupon | null; discounts?: Coupon[]; notFor?: string[]; speed?: string };

/* a coupon's terms for the cart: what it takes off and from what, never its note or how often it was used (its dates
   only matter to the server, which checks them). A next-order code's days are counted by the cart too
   (records.ts nextOrderEnded: from its start date, or the day it was made): with its start date left out, `from` carries
   the day they are counted from, so the cart never calls it ended while the server still takes it. */
const couponTerms = (c: Coupon): Coupon => {
  const daysFrom = c.type === 3 ? c.start || c.from : undefined;
  return { ...discountTerms(c), id: c.id, name: c.method === "auto" ? c.name : "", start: "", end: "", active: true, ...(daysFrom ? { from: daysFrom } : {}) };
};

/** The automatic discounts a store's customers can be told about now (the store page and a "changed" answer): switched
    on, allowed by Bastah's switches, inside their dates or still to come, not used up; only what the cart needs. Never cut:
    an order is priced with the whole list, so a discount the cart never heard of would refuse it as "changed" for good */
export function publicDiscounts(list: Coupon[], features: Parameters<typeof discountAllowed>[1]): Coupon[] {
  const today = storeToday();
  return list
    .filter((c) => c.method === "auto" && c.active && discountAllowed(c, features) && !(c.limit > 0 && c.used >= c.limit) && !(c.end && c.end < today))
    .map((c) => ({ ...discountTerms(c), description: "" }));
}

/* a customer's fingerprint at one store (server/crypto.ts blind), kept with his orders */
const customerHash = (accountId: string, kind: "phone" | "email", v: string) => blind(`order-${kind}:${accountId}:${v.trim().toLowerCase()}`);

/** The customer's earlier orders at this store (not cancelled or refunded), found by his mobile or email: how many, and
    the discounts they used (ids; an order from before discounts were kept by id is matched by its coupon code). Orders
    placed before customers were fingerprinted are opened and compared one by one. */
async function customerHistory(c: PoolClient, accountId: string, phone: string, email: string, list: Coupon[]): Promise<DiscountCustomer> {
  const ph = phone ? customerHash(accountId, "phone", phone) : "";
  const em = email ? customerHash(accountId, "email", email) : "";
  const live = `status NOT IN ('cancelled', 'refunded')`;
  const known = await c.query(
    `SELECT discounts, coupon FROM store_orders WHERE account_id = $1 AND ${live} AND (customer_phone_hash = $2 OR customer_email_hash = $3)`,
    [accountId, ph || null, em || null],
  );
  const older = await c.query(
    `SELECT customer_phone, customer_email, discounts, coupon FROM store_orders WHERE account_id = $1 AND ${live} AND customer_phone_hash IS NULL AND customer_email_hash IS NULL`,
    [accountId],
  );
  /* (their mobile and email are sealed: opened here, on the server, only to compare) */
  const same = (a: unknown, b: string) => !!b && typeof a === "string" && (open(a) ?? "").trim().toLowerCase() === b.trim().toLowerCase();
  const rows = [...known.rows, ...older.rows.filter((r: Record<string, unknown>) => same(r.customer_phone, phone) || same(r.customer_email, email))] as { discounts: unknown; coupon: string | null }[];
  const used = new Set<string>();
  for (const r of rows) {
    if (Array.isArray(r.discounts)) for (const d of r.discounts) if (d && typeof d === "object" && typeof (d as { id?: unknown }).id === "string") used.add((d as { id: string }).id);
    if (r.coupon) for (const x of list) if (x.method !== "auto" && x.code === String(r.coupon).toUpperCase()) used.add(x.id);
  }
  return { orders: rows.length, used: [...used] };
}

/* a checkout's own key: letters, digits and dashes (a random UUID in the cart) */
const ATTEMPT = /^[A-Za-z0-9-]{16,64}$/;

/** The keys of the checkout's earlier sends that got no answer (`previous`: one key, or a list of up to 5): a page
    reloaded while its order was on its way, or a send that timed out and was then changed a little (a typo in the
    address) and sent again with a new key. Whichever of them got in is the answer, never a second order (testing C-1). */
export const previousAttempts = (v: unknown, attempt: unknown): string[] =>
  [...new Set((Array.isArray(v) ? v : [v]).filter((k): k is string => typeof k === "string" && ATTEMPT.test(k) && k !== attempt))].slice(-5);

/** The store's delivery cities (null: no home delivery), pickup and ways to pay now, sent with a refusal so the cart can offer them */
/* `speeds`: with Bastah Ship, the speeds the customer's city can have now (safeOrder shipSpeeds; with his own courier,
   his options: ownSpeeds), each priced: a refused
   speed (same day past its cut-off, a speed taken off) shows what is left */
export type StoreChoices = { cities: { en: readonly string[]; ar: readonly string[] } | null; pickup: boolean; pays: Payment[]; speeds?: SpeedOffer[] };

export type PlaceResult =
  | { status: 404; body: { result: "none" } }
  | { status: 409; body: { result: "closed" } }
  /* the store is open, but takes no new orders for now (server/freeStart.ts); the customer is never told why */
  | { status: 409; body: { result: "orders-paused" } }
  | { status: 400; body: { result: "invalid"; fields: (CheckoutField | "lines" | "speed")[]; choices?: StoreChoices } }
  | { status: 409; body: { result: "no-delivery"; pickup: boolean; choices: StoreChoices } }
  | { status: 409; body: { result: "changed"; items: PricedLine[]; total?: number; terms: Terms; clock: number } }
  | { status: 409; body: { result: "coupon"; why: CouponRefusal } }
  /* its products (or its total) come to more than one order can be (safeOrder ORDER_LIMITS.total) */
  | { status: 409; body: { result: "too-big" } }
  | { status: 200; body: { result: "ok"; order: PlacedOrder } };

/** The order a checkout's key placed at this store, as the checkout shows it, or null */
async function orderByAttempt(c: PoolClient, account: string, key: string): Promise<PlacedOrder | null> {
  const done = await c.query(
    `SELECT number, items, subtotal, discount, delivery_fee, total, coupon, discounts, fulfil, payment_method, status, ship_by, ship_level, ship_speed, next_coupon, fee_open FROM store_orders WHERE account_id = $1 AND attempt_key = $2`,
    [account, key],
  );
  const o = done.rows[0];
  if (!o) return null;
  const items = (Array.isArray(o.items) ? o.items : []).map((it: Record<string, unknown>) => ({ id: Number(it.id), name: String(it.name ?? ""), ...lineNames(it), qty: Number(it.qty), price: Number(it.price), ...(typeof it.size === "string" && it.size ? { size: it.size } : {}), ...(lineColour(it.colour) ? { colour: lineColour(it.colour) as LineColour } : {}) }));
  /* its code still comes on delivery: its next-order coupon is still on (server/nextOrderCodes.ts nextCodeComes) */
  const later = await nextCodeComes(c, account, typeof o.next_coupon === "string" ? o.next_coupon : null);
  return { number: Number(o.number), items, subtotal: Number(o.subtotal), discount: Number(o.discount), delivery: Number(o.delivery_fee), total: Number(o.total), coupon: o.coupon ?? null, ...(appliedOf(o.discounts).length ? { discounts: appliedOf(o.discounts) } : {}), fulfil: o.fulfil === "pickup" && o.ship_by !== "none" ? "pickup" : "delivery", pay: o.payment_method as Payment, feeOpen: o.fee_open === true, ...(o.ship_by === "dukkan" ? { speed: levelOf(o.ship_level) } : {}), ...ownOptionOf(o.ship_speed), ...(later ? { nextLater: true } : {}) };
}

/** His own courier's option kept on an order (ship_speed): its id and name, or nothing (standard, or not his courier) */
function ownOptionOf(v: unknown): { speed?: string; speedName?: Bi } {
  const o = isObj(v) ? v : null;
  const n = o && isObj(o.name) ? o.name : null;
  if (!o || typeof o.id !== "string" || !n || typeof n.en !== "string" || typeof n.ar !== "string") return {};
  return { speed: o.id, speedName: { en: n.en, ar: n.ar } };
}

/** The speed kept on an order: an order from before speeds (NULL) was standard */
export const levelOf = (v: unknown): ShipLevel => (SHIP_LEVELS.includes(v as ShipLevel) ? (v as ShipLevel) : "standard");

/** Whether the order a checkout's key was sent with got in (a page reloaded while it was on its way: Cart keptAttempt).
    Only reads: nothing is placed. */
export async function findStoreAttempt(slug: unknown, key: unknown): Promise<{ status: 200; body: { result: "ok"; order: PlacedOrder } | { result: "not-placed" } } | { status: 400 | 404; body: { result: "invalid" | "none" } }> {
  if (typeof key !== "string" || !ATTEMPT.test(key)) return { status: 400, body: { result: "invalid" } };
  const c = await (await db()).connect();
  try {
    const shop = await findShop(c, slug);
    if (!shop) return { status: 404, body: { result: "none" } };
    const o = await orderByAttempt(c, shop.account_id, key);
    return { status: 200, body: o ? { result: "ok", order: o } : { result: "not-placed" } };
  } finally {
    c.release();
  }
}

/** Runs fn in a transaction: on the client given (a caller's transaction, left open), else on a new one */
export async function inTransaction<T>(client: PoolClient | undefined, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  if (client) return fn(client);
  const c = await (await db()).connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Places a customer's order on the store at `slug`. `body`: { lines: [{ id, qty, size }], customer: { name, phone,
    email, contact, city, address, note, fulfil, pay }, coupon?, expect?, attempt?, cart?, lang? } where `expect` is the total the customer was shown:
    when the store's prices or terms changed since, nothing is placed and the cart is answered again; `attempt` is the
    checkout's own key (see above); `cart` is the key of the basket the cart keeps on the server (server/storeCarts.ts); `lang` the language the customer shops in ("ar" / "en", his order emails' language). `client`: run inside that open transaction (for tests); otherwise the order has its
    own. */
export async function placeStoreOrder(slug: unknown, body: Record<string, unknown>, client?: PoolClient): Promise<PlaceResult> {
  const lines = Array.isArray(body.lines) ? body.lines : null;
  if (!lines || lines.length === 0 || lines.length > ORDER_LIMITS.lines) return { status: 400, body: { result: "invalid", fields: ["lines"] } };
  const customer = isObj(body.customer) ? body.customer : {};
  const couponCode = typeof body.coupon === "string" ? body.coupon.slice(0, 40) : "";
  const attempt = typeof body.attempt === "string" && ATTEMPT.test(body.attempt) ? body.attempt : null;
  /* the key of an order that was on its way when the page was reloaded (Cart keptAttempt). The basket may have changed
     since (the stock it took makes the reloaded page cut it), so this send has a new key: if that earlier order got in,
     it is the answer, never a second order */
  const previous = previousAttempts(body.previous, attempt);
  const settings = await readSettings(["payment_methods", "dukkan_ship", "discount_features", "email_checkout", "product_colours", "sales_tax"] as const);
  /* the shoppers' accounts' tables (server/shoppers.ts), on a server that started before they existed; an order never
     waits on a failure there (its account is linked at the next start) */
  await shopperReady().catch(() => {});

  /* the owner's email about the order: sent once the order is committed (on a caller's client, the caller's COMMIT
     comes later, so no email from here) */
  const after: { notice?: () => void; received?: () => void; free?: () => void } = {};
  const placed = await inTransaction(client, async (c): Promise<PlaceResult> => {
    const found = await findShop(c, slug);
    if (!found) return { status: 404, body: { result: "none" } };
    /* one order at a time per shop: the stock read below is the stock this order takes from */
    await shopLock(c, found.account_id);
    /* read again under the lock: the merchant may have paused the store or Bastah suspended it a moment ago */
    const shop = await findShop(c, slug);
    if (!shop) return { status: 404, body: { result: "none" } };
    const id = shop.account_id;
    /* this checkout's order is already in (its answer was lost): the same order again, whatever changed since */
    for (const key of [attempt, ...previous]) {
      const o = key ? await orderByAttempt(c, id, key) : null;
      if (o) return { status: 200, body: { result: "ok", order: o } };
    }
    if (!isOpen(shop)) return { status: 409, body: { result: "closed" } };
    /* his free orders and his days to choose a plan are over, and he has none: read here, under the lock, so a plan staff
       just gave him counts at once and two orders at the limit see the same answer */
    const plan = await planOf(id, c);
    if (ordersPaused(plan)) return { status: 409, body: { result: "orders-paused" } };

    /* the discounts always: automatic ones apply with no code typed */
    /* (the invoice settings: whether the store is registered for sales tax, for its lines' VAT) */
    const keys = ["seen-setup", "seen-products", "seen-freedelivery", "seen-orders", ORDER_NUMBER_KEY, "seen-coupons", "seen-categories", INVOICE_KEY];
    const saved = await c.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[]) FOR UPDATE`, [id, keys]);
    const data = new Map<string, string>(saved.rows.map((r: { key: string; value: string }) => [r.key, r.value]));

    /* the customer's details, checked with the same rules as the cart: a Jordan mobile or an email (the mobile always for a
       delivered order, and for every order while Diwan has email-only checkout off: email_checkout), a city the store
       delivers to (storeDelivery), pickup only when the store offers it, and a way to pay that Bastah has on and he
       chose (orderPays) */
    const setup = cleanSetup(parse(data.get("seen-setup")));
    const languages = await storeLangOf(c, id);
    const orderLang = langIn(languages, body.lang);
    const ship = settings.dukkan_ship;
    /* no delivery choice saved: no home delivery at all (checkoutShipMode null, storeDelivery null), never Bastah Ship
       chosen for him (owner, 16 Dec 2026); pickup still works when he allows it */
    /* his own courier delivers only once Bastah's team approved its proof (server/courierProof.ts): until then no home
       delivery with it (pickup still works), as the public store offers */
    const ownBlocked = checkoutShipMode(setup) === "own" && !(await courierApproved(c, id, setup?.shipping?.phone));
    const offer = ownBlocked ? null : storeDelivery(checkoutShipMode(setup), { price: ship.price, cities: { en: ship.cities.map((x) => x.en), ar: ship.cities.map((x) => x.ar) } }, setup?.shipping ?? {});
    const pickup = setup?.pickup === true;
    const pays = orderPays(storePaysFrom(settings.payment_methods as unknown as Record<string, { on: boolean }>), setup?.pays);
    /* the store's choices as they are now, sent with a refusal: he may have changed his cities, delivery, pickup or ways
       to pay while the customer had the page open, so the cart offers these instead and the next try can go through
       (cities null: no home delivery) */
    const choices = { cities: offer ? offer.cities : null, pickup, pays };
    /* every price and the stock from the shop's saved products, never from the customer's browser */
    const products = parse(data.get("seen-products"));
    /* Diwan's product colours off: every product is sold as having no colours (a colour sent is ignored) */
    const { catalog, images, noShip, cats } = catalogOf(products, { colours: settings.product_colours.on });
    /* a cart of only products that are not delivered (codes, gift cards, services: safeOrder productShips) has no
       delivery: no fee, no city or address, and no delivery choice needed. One product that ships: as usual. */
    const ships = (lines as { id?: unknown }[]).some((l) => {
      const pid = productId(l?.id);
      return pid === null || !noShip.has(pid);
    });
    if (ships && !offer && !(pickup && customer.fulfil === "pickup")) return { status: 409, body: { result: "no-delivery", pickup, choices } };
    const checked = checkCheckout(customer, { pickup, delivery: !!offer, pays, cities: offer?.cities, ships, emailOnly: settings.email_checkout.on });
    if (!checked.ok) return { status: 400, body: { result: "invalid", fields: checked.errors, ...(checked.errors.some((f) => f === "city" || f === "pay" || f === "fulfil") ? { choices } : {}) } };

    /* Bastah Ship's speed: the one the customer picked (none sent, an older page: standard), only when it is one this city
       can have now: Diwan has it on (and the speed choice as a whole), the merchant offers it, it runs in the city and,
       for same day, it is before the cut-off, Jordan time (safeOrder shipSpeeds). Anything else is refused with the
       speeds there are, never quietly changed to another speed or price. Its price comes from Diwan's settings only. */
    const bastahDelivers = ships && checked.value.fulfil === "delivery" && checkoutShipMode(setup) === "seen";
    /* his own courier: standard (his fee) or one of his own options that is on, while Diwan has them on and within
       Diwan's cap (safeOrder ownSpeeds), priced from his saved setup only; anything else is refused the same way */
    const ownDelivers = ships && checked.value.fulfil === "delivery" && checkoutShipMode(setup) === "own" && !!offer;
    const speeds = bastahDelivers ? shipSpeeds(ship, checked.value.city) : ownDelivers ? ownSpeeds(setup?.shipping, offer?.fee ?? null, ship.rules) : [];
    const asked = customer.speed === undefined || customer.speed === null || customer.speed === "" ? "standard" : customer.speed;
    const speed = bastahDelivers || ownDelivers ? speeds.find((x) => speedKey(x) === asked) : undefined;
    if ((bastahDelivers || ownDelivers) && !speed) return { status: 400, body: { result: "invalid", fields: ["speed"], choices: { ...choices, speeds } } };

    /* delivery: free for pickup and with a free delivery discount (the Discounts page, or the old free delivery offer
       read as one: components/discounts.ts); otherwise the merchant's own fee (his own courier) or Bastah Ship's price
       from Diwan */
    const features = settings.discount_features;
    const legacyFd = legacyFreeDelivery(parse(data.get("seen-freedelivery")));
    const discountList = [...parseList(data.get("seen-coupons") ?? null, cleanCoupon), ...(legacyFd ? [legacyFd] : [])];
    const freeDelivery = freeDeliveryShown(discountList, features);
    /* his own courier with no fee ever set (setup leaves it out): no fee is charged and the checkout says the store
       confirms it, never "Free"; a fee he set (0 included) is charged as set */
    /* (sent as the store has it also with a cart that is not delivered: the cart charges it only when something ships) */
    /* a faster Bastah Ship speed is charged its own price (Diwan's levels), standard Bastah Ship's price; his own
       courier's option its own price, his standard his fee (none set: the store confirms it) */
    const fee = speed ? (speed.open ? null : speed.fee) : offer ? offer.fee : 0;
    const fast = !!speed && speedKey(speed) !== "standard";
    const terms: Terms = { fee, freeDelivery, discounts: publicDiscounts(discountList, features), ...(fast ? { speed: speedKey(speed) } : {}) };

    const priced = priceCart(lines as { id: unknown; qty: unknown; size?: unknown; colour?: unknown }[], catalog);
    if (priced.changed || priced.items.length === 0) return { status: 409, body: { result: "changed", items: priced.items, terms, clock: storeClock() } };
    /* products worth more than any amount a store keeps (a line may take a product's whole stock): too big to place */
    if (priced.subtotal > ORDER_LIMITS.total) return { status: 409, body: { result: "too-big" } };

    /* the discounts: the code typed and the automatic ones, checked against the shop's own list, this cart, the city,
       the delivery fee and the customer's earlier orders here (components/discounts.ts priceDiscounts) */
    const v = checked.value;
    /* his earlier orders are looked up only when a discount asks who he is */
    /* a code made for this customer with an earlier order (server/nextOrderCodes.ts) reads as an ordinary code with its
       next-order coupon's terms; only he can use it (his mobile or email), once */
    const phoneHash = v.phone ? customerHash(id, "phone", v.phone) : null;
    const emailHash = v.email ? customerHash(id, "email", v.email) : null;
    const typedCode = latin(couponCode).replace(/\s+/g, "").toUpperCase();
    let nextRow: NextCode | null = null;
    if (typedCode && !discountList.some((d) => d.method !== "auto" && d.type !== 3 && d.code === typedCode)) {
      nextRow = await findNextCode(c, id, typedCode, true);
      /* the one rule for whether it can be used now (server/nextOrderCodes.ts usableNextCode) */
      const use = nextRow ? usableNextCode(nextRow, discountList, features) : null;
      /* another customer's code (not used) is "not for you" whether it works now, its offer ended or it waits on its
         order: he is never told anything about an order that isn't his */
      if (use && !(!use.ok && use.why === "used") && nextRow && !nextCodeFor(nextRow, phoneHash, emailHash)) return { status: 409, body: { result: "coupon", why: "customer" } };
      /* his own code: its order not live (waiting for its payment, cancelled or refunded), or its offer ended (its days
         over, or the coupon deleted, switched off, used up or not allowed): said as it is, never as a wrong code */
      if (use && !use.ok && use.why !== "used") return { status: 409, body: { result: "coupon", why: use.why } };
      if (use?.ok) discountList.push(use.coupon);
      else nextRow = null;
    }
    const asks = discountList.some((d) => d.who || d.oneEach);
    const history = asks ? await customerHistory(c, id, v.phone, v.email, discountList) : null;
    const dz = priceDiscounts({
      list: discountList,
      code: couponCode.trim() || undefined,
      lines: priced.items.map((it) => ({ id: it.id, qty: it.qty, price: it.price, cats: cats.get(it.id) ?? [] })),
      /* his categories list: a discount on categories covers a product saved with either name of one (as the cart reads it) */
      catList: cleanCategoryList(parse(data.get("seen-categories"))),
      /* free delivery covers the standard speed, and those of his own courier's options he chose (safeOrder freeKeys);
         another speed is charged its price, so its free delivery discounts don't apply and count no use */
      delivery: ships && v.fulfil === "delivery" && freeCovers(freeKeys(checkoutShipMode(setup), setup?.shipping, ship.rules), speed),
      city: v.city,
      fee,
      customer: history ?? { orders: 0, used: [] },
      features,
      placing: true,
    });
    if (couponCode.trim() && dz.refusal) return { status: 409, body: { result: "coupon", why: publicRefusal(dz.refusal) } };
    const discount = dz.discount;
    const freeByCoupon = dz.freeDelivery;
    const couponUsed: string | null = dz.coupon ? dz.coupon.code : null;
    terms.coupon = dz.coupon ? couponTerms(dz.coupon) : null;
    if (dz.notFor.length) terms.notFor = dz.notFor;
    /* what each discount took off, kept with the order (the old free delivery offer has no row to count a use on) */
    const applied: AppliedDiscount[] = dz.applied;
    const delivery = !ships || v.fulfil === "pickup" || freeByCoupon ? 0 : fee ?? 0;
    /* the fee a free delivery discount waived (owner, 19 Dec 2026: the merchant pays the courier for it, his only own
       delivery cost): only for a delivered order with a fee to waive (none set by his own courier: unknown, not kept) */
    const waived = waivedFee({ ships, fulfil: v.fulfil, free: freeByCoupon, fee });
    const total = toFils(priced.subtotal - discount + delivery);
    if (total > ORDER_LIMITS.total) return { status: 409, body: { result: "too-big" } };
    /* the customer was shown another total (a price or the delivery changed since the page opened): he looks again */
    const expect = typeof body.expect === "number" && Number.isFinite(body.expect) ? body.expect : null;
    if (expect !== null && Math.abs(expect - total) > 0.0005) return { status: 409, body: { result: "changed", items: priced.items, total, terms, clock: storeClock() } };

    /* the order number goes on from the last number the shop ever gave (components/orderNumbers.ts: never lowered by a
       deletion), the shop's own orders (those he added by hand or from his preview) and its earlier store orders, so the
       merchant never sees two orders with one number, and the last number is raised with it */
    const own = parse(data.get("seen-orders"));
    const last = await c.query(`SELECT COALESCE(MAX(number), 0) AS n FROM store_orders WHERE account_id = $1`, [id]);
    const number = Math.max(ORDER_NUMBER_START, lastOrderNumber(parse(data.get(ORDER_NUMBER_KEY))), Array.isArray(own) ? highestOrderNumber(own) : 0, Number(last.rows[0].n)) + 1;

    /* no stock is taken yet: each line gets what it takes (`took`) when the order is confirmed (moveOrderStock) */
    /* a colour with its own picture shows it on the order; otherwise the product's first picture */
    /* each line keeps what its product cost him, its sales tax rate (a store registered for sales tax only) and its SKU
       as they are now (components/reportFacts.ts lineFacts): a later change of the product never changes this order.
       Never sent to the customer (the answer below gives priced.items). */
    const tax = storeTax(data.get(INVOICE_KEY), settings.sales_tax);
    const rawProducts = new Map<number, Record<string, unknown>>();
    if (Array.isArray(products)) for (const p of products) if (isObj(p) && productId(p.id) !== null && !rawProducts.has(productId(p.id) as number)) rawProducts.set(productId(p.id) as number, p);
    /* and what its product discounts took off it (dz.lineOff, by the same lines' order), so its tax is worked out on
       what it was sold for (storeNumbers.ts orderVat) */
    const items = priced.items.map((it, i) => {
      const image = (it.colour ? images.get(`${it.id}|${it.colour.id}`) : undefined) ?? images.get(it.id);
      const off = dz.lineOff[i] ?? 0;
      return { ...it, ...(image ? { image } : {}), ...lineFacts(rawProducts.get(it.id), it, tax), ...(off > 0 ? { off } : {}) };
    });
    /* who takes it to the customer, kept as it is now (the merchant may change his delivery later): the same rule as the
       fee above (checkoutShipMode), so an order charged Bastah Ship's price is one Bastah Ship delivers (Diwan > Bastah
       Ship > Orders) */
    /* who takes it to the customer; nothing to deliver (A2: only codes, services...): nobody, so it never reaches
       Bastah Ship's To deliver list */
    /* no fee in the total because his own courier has none set (not free by his offer or a coupon): the store confirms it */
    const feeOpen = ships && fee === null && delivery === 0 && v.fulfil === "delivery" && !freeByCoupon;
    const shipBy = !ships ? "none" : v.fulfil === "pickup" ? "pickup" : checkoutShipMode(setup) === "own" ? "own" : checkoutShipMode(setup) === "seen" ? "dukkan" : "none";
    /* nothing to deliver is never kept as a pickup, whatever he picked (or the cart kept) before: ship_by 'none' says it */
    const fulfil = ships ? v.fulfil : "delivery";
    const ownOption = shipBy === "own" && speed?.key && speed.name ? { id: speed.key, name: speed.name, time: speed.time } : null;
    /* the next-order coupon running as it is placed (owner, 17 Dec 2026: the code itself is made and sent on delivery) */
    /* only while his plan has next-order codes (server/plans.ts); a code already promised or given keeps working */
    const running = runningNextCoupon(discountList, features);
    const nextFrom = running && planHas(plan, "nextOrder") ? running : null;
    const inserted = await c.query(
      `INSERT INTO store_orders (account_id, number, items, subtotal, discount, delivery_fee, total, coupon, fulfil,
                                 customer_name, customer_phone, customer_email, city, address, notes, payment_method, payment_status, source, attempt_key, ship_by, status, stock_taken, fee_open,
                                 lang, discounts, customer_phone_hash, customer_email_hash, ship_level, ship_speed, delivery_note, next_coupon,
                                 delivery_waived, tax_number)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 'test', 'storefront', $17, $18, $19, false, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30)
       RETURNING id`,
      [
        /* the lines (product names, sizes) and the coupon code are the shop's own words, kept unsealed: made safe first */
        id, number, JSON.stringify(plainDeep(items)), priced.subtotal, discount, delivery, total, plainText(couponUsed), fulfil,
        /* the customer's details are private: sealed, and opened again only for the shop's own owner (GET /api/orders) */
        seal(v.customer), v.phone ? seal(v.phone) : null, v.email ? seal(v.email) : null,
        v.city ? seal(v.city) : null, v.address ? seal(v.address) : null, v.note ? seal(v.note) : null, v.pay, attempt, shipBy, "pending", feeOpen,
        /* the language the customer ordered in: his order emails come in it (server/orderNotices.ts); for a store in one
           language, always that language (server/storeEnglish.ts) */
        orderLang,
        /* the discounts it got (their codes and names are the shop's own words, made safe), and the customer's
           fingerprints for the next order's discounts */
        applied.length ? JSON.stringify(plainDeep(applied)) : null, phoneHash, emailHash,
        /* the speed it is delivered at, kept with the order (only Bastah Ship's orders have one) */
        shipBy === "dukkan" && speed ? speed.level : null,
        /* his own courier's option (not standard): its name and time as he wrote them then, kept with the order */
        ownOption ? JSON.stringify(plainDeep(ownOption)) : null,
        /* the customer's note for the courier (a delivered order only: checkCheckout), private like his other details */
        v.deliveryNote ? seal(v.deliveryNote) : null,
        /* the next-order coupon running now: its code for the customer is made from it once the order is delivered
           (server/nextOrderCodes.ts giveNextCode), counted from that day */
        nextFrom?.id ?? null,
        /* the delivery fee a free delivery discount waived (see above), NULL when none was */
        waived,
        /* the store's sales tax number as it is now ('' while it is not registered), kept for its invoice (R33) */
        taxNumberAtSale(cleanInvoice(parse(data.get(INVOICE_KEY)))),
      ],
    );
    /* the order is made: the first line of its status history (server/reportData.ts) */
    await noteOrderChange(c, { accountId: id, orderNo: number, storeOrderId: inserted.rows[0]?.id, from: null, to: "pending", actor: "customer" });

    /* each discount it got counts one more use, by its id, in this same transaction (an online use too, see above); the
       stock is taken only once the order is confirmed */
    const usedIds = applied.map((a) => a.id).filter((x) => x !== LEGACY_FD_ID);
    if (usedIds.length) {
      const list = parse(data.get("seen-coupons"));
      if (Array.isArray(list)) await writeKey(c, id, "seen-coupons", JSON.stringify(countDiscountUses(list, usedIds, { online: true })));
    }

    await c.query(
      `INSERT INTO store_data (account_id, key, value, plain_len) VALUES ($1, $2, $3, $4)
       ON CONFLICT (account_id, key) DO UPDATE SET value = EXCLUDED.value, plain_len = EXCLUDED.plain_len, updated_at = now()`,
      [id, ORDER_NUMBER_KEY, seal(String(number)), String(number).length],
    );

    /* next-order codes (server/nextOrderCodes.ts): the one this order used is spent (this order's own code is made once
       it is delivered, from nextFrom kept with it above) */
    if (nextRow && dz.coupon?.code === nextRow.code) await useNextCode(c, id, nextRow.code, number);

    /* the carts this customer left on the store are recovered by this order (server/storeCarts.ts): the checkout's own
       (`cart`, its basket's key), any other with his email or mobile, and the one a reminder's link brought back into this
       basket (`cartLink`), in this same transaction. A "Buy it now" order (`quick`) leaves the basket: it ends only a
       cart it holds all of */
    await cartsRecovered(c, id, { key: body.cart, link: body.cartLink, email: v.email, phone: v.phone, number, quick: body.quick, items: priced.items });

    /* the order is his account's, across every Bastah store, by his mobile (server/shoppers.ts): the account is made with
       his first order. Under a savepoint: it can never stop the order. */
    await noteShopperOrder(c, inserted.rows[0]?.id, v.phone, v.customer, v.email);

    /* the merchant's bell: kept only if the order is. `pay` and `fulfil` let the bell and the email say how it is paid (a
       cash order is a real order, cash on delivery or on pickup, or just cash with nothing to deliver, "none"; a card or CliQ one waits for its payment), never "test":
       payment_status 'test' above only means nothing was taken online (NOTIF-007) */
    const how = { pay: v.pay, fulfil: ships ? fulfil : "none" };
    await notify(id, "orderPlaced", { number, total: total.toFixed(3), name: v.customer, ...how }, c);
    /* the order that used the last of his free ones: its time is saved and he is told, only if the order is kept */
    const freeUsed = await noteFreeUsed(id, c);
    if (freeUsed.length) after.free = () => freeUsedNotice(freeUsed);
    after.notice = () => emailNotice(id, "orderPlaced", { number, total: total.toFixed(3), ...how });
    /* and the customer's «وصلنا طلبك» email, when he gave his email (server/orderNotices.ts: Diwan's and the merchant's
       switches for it, once per order) */
    const orderId = inserted.rows[0]?.id;
    if (v.email && orderId) after.received = () => orderReceivedSoon(id, orderId);

    return { status: 200, body: { result: "ok", order: { number, items: priced.items, subtotal: priced.subtotal, discount, delivery, total, coupon: couponUsed, ...(applied.length ? { discounts: applied } : {}), fulfil, pay: v.pay, feeOpen, ...(shipBy === "dukkan" && speed ? { speed: speed.level } : {}), ...(ownOption ? { speed: ownOption.id, speedName: ownOption.name } : {}), ...(nextFrom ? { nextLater: true } : {}) } } };
  });
  if (!client && placed.status === 200) {
    after.notice?.();
    after.received?.();
    after.free?.();
  }
  return placed;
}

/* saves one key of the shop's data the way PUT /api/store does: sealed, with its plain length for the size limit */
export async function writeKey(c: PoolClient, accountId: string, key: string, value: string) {
  await c.query(`UPDATE store_data SET value = $3, plain_len = $4, updated_at = now() WHERE account_id = $1 AND key = $2`, [accountId, key, seal(value), value.length]);
}

/** Why a code is refused, as a customer may be told: a code that does not exist, is paused, not started, ended or
    used up all answer "unknown", so trying codes can't find which ones are real. Only "min" stays apart: the cart
    needs it, and it comes only after a code that works. */
function publicRefusal(why: CouponRefusal): CouponRefusal {
  /* (a discount's products not in the cart, or this customer not one it is for: said only for a code that exists and
     runs, after it was typed with a cart or the customer's details, as "min" is) */
  return why === "min" || why === "items" || why === "customer" || why === "origin" || why === "offerEnded" ? why : "unknown";
}

/* (wrong coupon codes are limited per visitor at each store, with a store-wide ceiling that never refuses a right code:
   server/couponGuesses.ts) */

/** A coupon code a customer types on the store's page, checked against the shop's coupons (switched on, inside its
    dates, not used up). Its minimum order is not checked here: the cart checks it against the basket as it changes,
    and placing the order checks everything again. Answers what the cart needs to show the discount, or why not. */
export async function checkStoreCoupon(slug: unknown, code: unknown): Promise<{ status: 404 | 409 | 200; body: Record<string, unknown> }> {
  const pool = await db();
  const shop = await findShop(pool, slug);
  if (!shop) return { status: 404, body: { result: "none" } };
  if (!isOpen(shop)) return { status: 409, body: { result: "closed" } };
  const { rows } = await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-coupons'`, [shop.account_id]);
  const coupons = parseList((rows[0]?.value as string | undefined) ?? null, cleanCoupon);
  const { discount_features } = await readSettings(["discount_features"] as const);
  let cp = checkCoupon(code, coupons, Number.MAX_SAFE_INTEGER);
  /* not one of the store's own codes: a code made for a customer's next order (server/nextOrderCodes.ts usableNextCode,
     the one rule), with its coupon's terms (who may use it is checked when the order is placed: only the customer it was
     made for). Its order not live, or its offer ended, is said as it is ("origin", "offerEnded"): never a wrong code. */
  if (!cp.ok && cp.why === "unknown" && typeof code === "string") {
    const row = await findNextCode(pool, shop.account_id, latin(code));
    const use = row ? usableNextCode(row, coupons, discount_features) : null;
    if (use && !use.ok && use.why !== "used") return { status: 200, body: { result: "refused", why: use.why } };
    if (use?.ok) cp = checkCoupon(use.coupon.code, [use.coupon], Number.MAX_SAFE_INTEGER);
  }
  if (!cp.ok) return { status: 200, body: { result: "refused", why: publicRefusal(cp.why) } };
  /* a kind or option Bastah switched off (Diwan > Platform settings > Discounts): as if the code did not exist */
  if (!discountAllowed(cp.coupon, discount_features)) return { status: 200, body: { result: "refused", why: "unknown" } };
  /* only the terms the cart works the discount out from */
  return { status: 200, body: { result: "ok", coupon: couponTerms(cp.coupon) } };
}

/* ---------------- the merchant's side ---------------- */

export type MerchantStoreOrder = {
  serverId: string;
  id: number;
  /* the store confirms the delivery fee (none was in the total); left out on orders placed before it was kept */
  feeOpen?: boolean;
  customer: string;
  phone: string;
  /* masked ("sa***@gmail.com", components/safeEmail.ts): the merchant never gets a customer's full email (owner,
     18 Dec 2026); `emailKey` tells two customers with the same masked address apart (a part of the order's fingerprint
     of the full address, customer_email_hash) */
  email?: string;
  emailKey?: string;
  total: number;
  status: StatusKey;
  /* each line as kept: with its cost price, VAT rate and SKU from when it was sold (components/reportFacts.ts LineFacts:
     the merchant's own, never sent to a customer) */
  items: ({ id?: number; name: string; qty: number; price: number; size?: string; colour?: LineColour; image?: string } & LineFacts)[];
  fulfil: "delivery" | "pickup";
  city?: string;
  address?: string;
  note?: string;
  /* the customer's note for the courier («ملاحظات التوصيل»), a delivered order only; left out when none */
  deliveryNote?: string;
  pay: Payment;
  coupon?: { code: string; discount: number };
  /* what its discounts took off the products and the order (already in the total; free delivery is in `delivery`),
     whether a code was typed or not, and the discounts it got as kept with it (their codes and names: the order panel
     and the invoice name them); left out when nothing was taken off / on orders placed before discounts were kept */
  discount?: number;
  discounts?: AppliedDiscount[];
  delivery: number;
  created: number;
  /* "paid": a cash order marked delivered, or a card/CliQ order he marked "Payment received"; "test": nothing paid yet
     (cash still to come, or card/CliQ: nothing charged online and no payment marked received) */
  payment: "test" | "unpaid" | "paid";
  /* only on an order Bastah Ship delivers: where its delivery is (staff mark it in Diwan), why not delivered, and when,
     and the speed it is delivered at (an order from before speeds: standard) */
  ship?: { state: ShipState; note?: string; at?: number; level: ShipLevel };
  /* who takes it to the customer, as kept when it was placed (the order panel's «الطريقة»); left out on older orders */
  shipBy?: "dukkan" | "own" | "pickup" | "none";
  /* his own courier's option it goes with, its name as he wrote it (left out: standard, or not his courier) */
  speedName?: Bi;
  /* the archive (components/orderArchive.ts): when it went there (by hand, or by the store's time: worked out here with
     the store's setting), when he put it back on the board, and when it was delivered (only while it is delivered) */
  archived?: number;
  boardAt?: number;
  doneAt?: number;
  /* when it got the status it has now, from its status history (stageTimes; the Orders page's lists only); left out when
     its history has none */
  statusAt?: number;
  /* what its history says and the fee a free delivery waived (components/orderFacts.ts OrderFacts): the waived fee on
     every list; the dates and refunds only with ?all=1 (allStoreOrders), which the dashboard and Reports read */
  facts?: OrderFacts;
  /* the store's sales tax number as it was when the order was placed ("" not registered then; left out on older orders):
     its invoice prints this one (R33, components/sheetVat.ts invoiceTax) */
  taxNumber?: string;
};

export type ShipState = "waiting" | "delivered" | "failed";
const SHIP_STATES: ShipState[] = ["waiting", "delivered", "failed"];

/* one store order as the merchant's Orders page reads it */
const ms = (v: unknown): number | undefined => (v ? new Date(v as string).getTime() : undefined);
/* the discounts an order got, as placeStoreOrder kept them (store_orders.discounts), each part checked */
function appliedOf(v: unknown): AppliedDiscount[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 20).flatMap((d): AppliedDiscount[] => {
    if (!d || typeof d !== "object" || typeof d.id !== "string") return [];
    const amount = Number(d.amount);
    return [{ id: d.id.slice(0, 60), code: typeof d.code === "string" ? cutText(d.code, 20) : "", name: typeof d.name === "string" ? cutText(d.name, 80) : "", dtype: d.dtype, amount: Number.isFinite(amount) && amount > 0 ? amount : 0 }];
  });
}
/** One store order as the merchant reads it (exported for its tests) */
export function merchantRow(r: QueryResultRow): MerchantStoreOrder {
  return {
    serverId: String(r.id),
    id: Number(r.number),
    customer: String(r.customer_name ?? ""),
    phone: String(r.customer_phone ?? ""),
    ...(r.customer_email ? { email: maskEmail(String(r.customer_email)) } : {}),
    ...(typeof r.customer_email_hash === "string" && /^[0-9a-f]{16,}$/.test(r.customer_email_hash) ? { emailKey: r.customer_email_hash.slice(0, 16) } : {}),
    total: Number(r.total),
    status: r.status as StatusKey,
    items: Array.isArray(r.items) ? r.items : [],
    /* (nothing to deliver: never a pickup, whatever an older order was kept as) */
    fulfil: r.fulfil === "pickup" && r.ship_by !== "none" ? "pickup" : "delivery",
    ...(r.city ? { city: String(r.city) } : {}),
    ...(r.address ? { address: String(r.address) } : {}),
    ...(r.notes ? { note: String(r.notes) } : {}),
    ...(r.delivery_note ? { deliveryNote: String(r.delivery_note) } : {}),
    pay: r.payment_method as Payment,
    ...(r.coupon ? { coupon: { code: String(r.coupon), discount: Number(r.discount) } } : {}),
    /* an automatic discount has no code: the amount and the discounts' names come whether a code was typed or not */
    ...(Number(r.discount) > 0 ? { discount: Number(r.discount) } : {}),
    ...(appliedOf(r.discounts).length ? { discounts: appliedOf(r.discounts) } : {}),
    delivery: Number(r.delivery_fee),
    ...(typeof r.fee_open === "boolean" ? { feeOpen: r.fee_open } : {}),
    created: new Date(r.created_at).getTime(),
    /* worked out from the status and the way to pay, so a cash order delivered before 'paid' was kept reads paid too */
    /* a card or CliQ order is paid once he marked its payment received (confirmStoreOrderPayment) */
    payment: (r.payment_method === "cash" ? r.status === "delivered" : r.payment_status === "paid") ? "paid" : r.payment_status === "unpaid" ? "unpaid" : "test",
    ...(r.ship_by === "dukkan"
      ? { ship: { state: (SHIP_STATES.includes(r.ship_state) ? r.ship_state : "waiting") as ShipState, ...(r.ship_state === "failed" && r.ship_note ? { note: String(r.ship_note) } : {}), ...(r.ship_at ? { at: new Date(r.ship_at).getTime() } : {}), level: levelOf(r.ship_level) } }
      : {}),
    ...(r.ship_by === "dukkan" || r.ship_by === "own" || r.ship_by === "pickup" || r.ship_by === "none" ? { shipBy: r.ship_by } : {}),
    /* his own courier's option it goes with (left out: standard, or not his courier) */
    ...(ownOptionOf(r.ship_speed).speedName ? { speedName: ownOptionOf(r.ship_speed).speedName } : {}),
    ...(r.archived_now ? { archived: ms(r.archived_now) } : {}),
    ...(r.board_at ? { boardAt: ms(r.board_at) } : {}),
    ...(r.status === "delivered" && r.done_at ? { doneAt: ms(r.done_at) } : {}),
    /* the fee a free delivery discount waived (he pays the courier for it): exact for Bastah Ship's price, his own
       courier's fee as he set it is an estimate */
    ...(Number(r.delivery_waived) > 0 ? { facts: { waived: { fee: roundFils(Number(r.delivery_waived)), exact: r.ship_by === "dukkan" } } } : {}),
    /* the tax number kept when it was placed (R33), for its invoice */
    ...(r.tax_number != null ? { taxNumber: cleanTaxNumber(String(r.tax_number)) } : {}),
  };
}

/* ---------------- the archive (components/orderArchive.ts) ---------------- */

/** The store's archive as it is now: Diwan's switch and default (platform setting 'order_archive') and the time the
    merchant chose himself (shops.archive_hours; NULL: Diwan's default). `chosen`: his own, or null. */
export async function storeArchive(accountId: string | number, q?: { query: PoolClient["query"] }): Promise<ArchiveSetting & { chosen: number | null; fallback: number }> {
  /* through the caller's connection: one held in a snapshot never waits for a second (r2 PR #47) */
  const c = q ?? (await db());
  const s = await readSetting("order_archive", c);
  const { rows } = await c.query(`SELECT archive_hours FROM shops WHERE account_id = $1`, [accountId]);
  const raw = rows[0]?.archive_hours;
  const chosen = typeof raw === "number" && (ARCHIVE_HOURS as readonly number[]).includes(raw) ? raw : null;
  return { on: s.on, hours: chosen ?? s.hours, chosen, fallback: s.hours };
}

/** When the order went to the archive, or NULL when it is on the board: the same rule as components/orderArchive.ts
    inArchive, in SQL (`a`: the store's setting; its values are checked numbers, written into the query as they are) */
export function archivedAtSql(a: ArchiveSetting, t = ""): string {
  const p = t ? `${t}.` : "";
  if (!a.on) return "NULL::timestamptz";
  const hours = Math.max(0, Math.floor(Number(a.hours) || 0));
  const auto = hours > 0 ? `WHEN COALESCE(${p}board_at, ${p}delivered_at, ${p}ship_at, ${p}updated_at) <= now() - interval '${hours} hours' THEN COALESCE(${p}board_at, ${p}delivered_at, ${p}ship_at, ${p}updated_at) + interval '${hours} hours'` : "";
  const atOnce = ARCHIVED_AT_ONCE.map((s) => `'${s}'`).join(", ");
  /* a cancelled or refunded order not put back since is archived from when it got that status (the status change sets
     updated_at; archiveSet clears board_at with it) */
  return `(CASE WHEN ${p}status NOT IN ('delivered', ${atOnce}) THEN NULL WHEN ${p}archived_at IS NOT NULL THEN ${p}archived_at WHEN ${p}status IN (${atOnce}) AND ${p}board_at IS NULL THEN ${p}updated_at ${auto} ELSE NULL END)`;
}

/** Which orders a list keeps: every one (the home page, Reports, the search), only those on the board, or only those in
    the archive */
export type OrderView = "all" | "board" | "archive";
const viewWhere = (view: OrderView, a: ArchiveSetting) => (view === "board" ? ` AND ${archivedAtSql(a)} IS NULL` : view === "archive" ? ` AND ${archivedAtSql(a)} IS NOT NULL` : "");

/** A page of store orders, each with when it got the status it has now: its last status change in order_status_history
    (left out for one older than the history). One read for the page, by the history's index on the order. */
async function stageTimes(q: { query: PoolClient["query"] }, orders: MerchantStoreOrder[]): Promise<MerchantStoreOrder[]> {
  if (!orders.length) return orders;
  const { rows } = await q.query(
    `SELECT DISTINCT ON (store_order_id) store_order_id, to_value, changed_at FROM order_status_history
      WHERE store_order_id = ANY($1::bigint[]) AND field = 'status' ORDER BY store_order_id, id DESC`,
    [orders.map((o) => o.serverId)],
  );
  const last = new Map(rows.map((r: QueryResultRow) => [String(r.store_order_id), r]));
  return orders.map((o) => {
    const h = last.get(o.serverId);
    const at = h && h.to_value === o.status ? ms(h.changed_at) : undefined;
    return at ? { ...o, statusAt: at } : o;
  });
}

/** The columns an order is read with, the archive time worked out with the store's setting */
const rowCols = (a: ArchiveSetting) => `${ROW}, ${archivedAtSql(a)} AS archived_now`;

/** Archiving changes nothing else (a status change clears it, below): the SET part that clears both marks when the
    status changes to `p` (the query's parameter holding it; in SET, status is still the one the order had). Diwan's
    Bastah Ship marks (server/shipOrders.ts) use it too. */
export const archiveSet = (p: string) =>
  `archived_at = CASE WHEN ${p}::text = status THEN archived_at ELSE NULL END, board_at = CASE WHEN ${p}::text = status THEN board_at ELSE NULL END`;

export type ArchiveResult = { result: "ok"; moved: number; stayed: MerchantStoreOrder[] } | { result: "off" | "invalid" };

/** Moves some of the shop's store orders to the archive (`archive` true) or back onto the board. Only delivered,
    cancelled or refunded orders move; one that is none of these any more (moved from another tab or device) stays, and
    comes back in `stayed` as it is now, so the page shows it; an id that is not his refuses them all ("invalid"); the
    archive switched off in Diwan refuses ("off"). Putting one back starts the store's time again from now (board_at), so it does
    not leave again at once. Nothing else in the order changes: it keeps its status everywhere. */
export async function archiveStoreOrders(accountId: string, ids: unknown, archive: unknown): Promise<ArchiveResult> {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > ARCHIVE_BATCH || typeof archive !== "boolean") return { result: "invalid" };
  const list = [...new Set(ids.map((x) => String(x)))];
  if (!list.every((x) => /^\d{1,18}$/.test(x))) return { result: "invalid" };
  const a = await storeArchive(accountId);
  if (!a.on) return { result: "off" };
  const done = await inTransaction(undefined, async (c): Promise<{ moved: number; open: string[] } | null> => {
    const { rows } = await c.query(`SELECT id, status FROM store_orders WHERE account_id = $1 AND id = ANY($2::bigint[]) FOR UPDATE`, [accountId, list]);
    if (rows.length !== list.length) return null;
    const ids = (can: boolean) => rows.filter((r: { status: string }) => archivable(r.status) === can).map((r: { id: unknown }) => String(r.id));
    const going = ids(true);
    const up = archive
      ? await c.query(`UPDATE store_orders SET archived_at = now(), board_at = NULL WHERE account_id = $1 AND id = ANY($2::bigint[])`, [accountId, going])
      : await c.query(`UPDATE store_orders SET archived_at = NULL, board_at = now() WHERE account_id = $1 AND id = ANY($2::bigint[])`, [accountId, going]);
    return { moved: up.rowCount ?? 0, open: ids(false) };
  });
  if (!done) return { result: "invalid" };
  if (!done.open.length) return { result: "ok", moved: done.moved, stayed: [] };
  const pool = await db();
  const { rows } = await pool.query(`SELECT ${rowCols(a)} FROM store_orders WHERE account_id = $1 AND id = ANY($2::bigint[]) ORDER BY id DESC`, [accountId, done.open]);
  return { result: "ok", moved: done.moved, stayed: await stageTimes(pool, rows.map(merchantRow)) };
}

/** The merchant's own archive time (one of components/orderArchive.ts ARCHIVE_HOURS), or null to take Diwan's default */
export async function setStoreArchiveHours(accountId: string, hours: number | null): Promise<void> {
  await (await db()).query(`UPDATE shops SET archive_hours = $2 WHERE account_id = $1`, [accountId, hours]);
}

const ROW = `id, number, created_at, status, items, subtotal, discount, discounts, delivery_fee, total, coupon, fulfil, customer_name, customer_phone,
             customer_email, customer_email_hash, city, address, notes, delivery_note, payment_method, payment_status, ship_by, ship_state, ship_note, ship_at, fee_open, ship_level, ship_speed, delivery_waived, tax_number,
             board_at, CASE WHEN status = 'delivered' THEN COALESCE(delivered_at, ship_at, updated_at) END AS done_at`;

/** How many store orders the Orders page asks for at a time */
export const ORDERS_PAGE = 100;

/** The shop's store orders for its owner, newest first, a page at a time: the newest ORDERS_PAGE, or those older than
    the order `before` (its server id). `next`: what to ask for the page after, or null when there is none; `total`:
    how many store orders the shop has, so the page can say how many it has not loaded yet. The customer's details come
    opened (db() opens them). `q`: a client inside a transaction (tests), else the pool. */
/* `view`: every order (the default), or only the board's or the archive's (the Orders page and the Archive page) */
export async function listStoreOrders(accountId: string, before: string | null = null, q?: { query: PoolClient["query"] }, view: OrderView = "all"): Promise<{ orders: MerchantStoreOrder[]; next: string | null; total?: number }> {
  const pool = q ?? (await db());
  const a = await storeArchive(accountId, pool);
  const vw = viewWhere(view, a);
  const older = before && /^\d{1,18}$/.test(before) ? before : null;
  const { rows } = await pool.query(
    `SELECT ${rowCols(a)} FROM store_orders WHERE account_id = $1${vw}${older ? " AND id < $3" : ""} ORDER BY id DESC LIMIT $2`,
    older ? [accountId, ORDERS_PAGE + 1, older] : [accountId, ORDERS_PAGE + 1],
  );
  const more = rows.length > ORDERS_PAGE;
  const page = rows.slice(0, ORDERS_PAGE);
  /* the total only with the first page (later pages leave it out, and the page keeps the one it has) */
  const total = older ? undefined : Number((await pool.query(`SELECT count(*)::int AS n FROM store_orders WHERE account_id = $1${vw}`, [accountId])).rows[0].n);
  return { orders: await stageTimes(pool, page.map(merchantRow)), next: more ? String(page[page.length - 1].id) : null, total };
}

/** The shop's store orders for the home page and Reports, newest first, `max` at a time (the newest, or those older than
    the order `before`, its server id), each with what its status history says (server/reportData.ts orderFactsFor: when
    it became a sale, was paid, cancelled or refunded, its refunds), and the same for the orders he keeps himself
    (`hand`, by their number). `next`: the id to ask for the page after, or null when there is none, so the pages read
    every order and never cut one silently (owner, 20 Dec 2026, R26). */
export async function allStoreOrders(
  accountId: string,
  max = 10_000,
  q?: { query: PoolClient["query"] },
  before: string | null = null,
  book?: MarkBook | null,
): Promise<{ orders: MerchantStoreOrder[]; hand: Record<number, OrderFacts>; next: string | null }> {
  const pool = q ?? (await db());
  const a = await storeArchive(accountId, pool);
  const older = before && /^\d{1,18}$/.test(before) ? before : null;
  const { rows } = await pool.query(
    `SELECT ${rowCols(a)} FROM store_orders WHERE account_id = $1${older ? " AND id < $3" : ""} ORDER BY id DESC LIMIT $2`,
    older ? [accountId, max + 1, older] : [accountId, max + 1],
  );
  const more = rows.length > max;
  const page = rows.slice(0, max);
  const orders = page.map(merchantRow);
  /* this page's orders' history only; his own orders' facts only with the first page, the one that sends them (R32) */
  const facts = await orderFactsFor(pool, accountId, orders, older === null, book);
  return {
    orders: orders.map((o) => (facts.store.has(o.serverId) ? { ...o, facts: { ...facts.store.get(o.serverId), ...(o.facts ?? {}) } } : o)),
    hand: Object.fromEntries(facts.hand),
    next: more ? String(page[page.length - 1].id) : null,
  };
}

/** How many store orders the shop has in each status (the Orders page counts every order, not only the pages loaded).
    `view` "board": only the orders on the board (an archived one is not counted in its column) */
export async function storeOrderCounts(accountId: string, q?: { query: PoolClient["query"] }, view: OrderView = "all"): Promise<Record<string, number>> {
  const pool = q ?? (await db());
  const vw = view === "all" ? "" : viewWhere(view, await storeArchive(accountId, pool));
  const { rows } = await pool.query(`SELECT status, count(*)::int AS n FROM store_orders WHERE account_id = $1${vw} GROUP BY status`, [accountId]);
  return Object.fromEntries(rows.map((r: { status: string; n: number }) => [r.status, Number(r.n)]));
}

/** The shop's store orders that match a search (records.ts orderMatches: number, name, phone, email) and/or are in one
    status, newest first, a page (ORDERS_PAGE) at a time as listStoreOrders gives them: the Orders page asks for them
    when it has not loaded every order. `before`: the page older than that order (its server id, the `next` of the page
    before), so "Load more" under a status or a search goes on with the same orders, not with every order (testing
    PERF-013). `total`: how many match in all (with a search: among the shop's newest 5,000), so the page counts what it
    shows against them and not against every order; with the first page only (later pages leave it out, as in
    listStoreOrders). The customer's details are sealed, so a search matches them here after they are opened, over the
    shop's newest 5,000. */
export async function findStoreOrders(accountId: string, query: string, status: string | null, before: string | null = null, q?: { query: PoolClient["query"] }, view: OrderView = "all"): Promise<{ orders: MerchantStoreOrder[]; next: string | null; total?: number }> {
  const pool = q ?? (await db());
  const a = await storeArchive(accountId, pool);
  const st = status && STATUS_KEYS.includes(status as StatusKey) ? status : null;
  const text = query.trim().slice(0, 60);
  const older = before && /^\d{1,18}$/.test(before) ? BigInt(before) : null;
  const inStatus = (st ? " AND status = $2" : "") + viewWhere(view, a);
  const args = st ? [accountId, st] : [accountId];
  if (text) {
    /* the matches among the newest 5,000, opened; the page is cut from them */
    const { rows } = await pool.query(`SELECT ${rowCols(a)} FROM store_orders WHERE account_id = $1${inStatus} ORDER BY id DESC LIMIT 5000`, args);
    /* matched as the merchant sees the order (merchantRow: the email masked), never by the full address kept: a whole
       address typed would otherwise confirm a guess at a customer's hidden part (records.ts orderMatches) */
    const hits = rows
      .map((r: QueryResultRow) => ({ id: BigInt(r.id), row: merchantRow(r) }))
      .filter((x: { row: MerchantStoreOrder }) => orderMatches(x.row, text));
    const left = older === null ? hits : hits.filter((x: { id: bigint }) => x.id < older);
    const page = left.slice(0, ORDERS_PAGE);
    return { orders: await stageTimes(pool, page.map((x: { row: MerchantStoreOrder }) => x.row)), next: left.length > ORDERS_PAGE ? String(page[page.length - 1].id) : null, ...(older === null ? { total: hits.length } : {}) };
  }
  const { rows } = await pool.query(
    `SELECT ${rowCols(a)} FROM store_orders WHERE account_id = $1${inStatus}${older === null ? "" : ` AND id < $${args.length + 1}`} ORDER BY id DESC LIMIT ${ORDERS_PAGE + 1}`,
    older === null ? args : [...args, String(older)],
  );
  const more = rows.length > ORDERS_PAGE;
  const page = rows.slice(0, ORDERS_PAGE);
  const total = older === null ? Number((await pool.query(`SELECT count(*)::int AS n FROM store_orders WHERE account_id = $1${inStatus}`, args)).rows[0].n) : undefined;
  return { orders: await stageTimes(pool, page.map(merchantRow)), next: more ? String(page[page.length - 1].id) : null, total };
}

/** One of the shop's store orders by its number (a link to an order that is not on the first page), or null */
export async function storeOrderByNumber(accountId: string, number: string, q?: { query: PoolClient["query"] }): Promise<MerchantStoreOrder | null> {
  if (!/^\d{1,9}$/.test(number)) return null;
  const pool = q ?? (await db());
  const { rows } = await pool.query(`SELECT ${rowCols(await storeArchive(accountId, pool))} FROM store_orders WHERE account_id = $1 AND number = $2`, [accountId, number]);
  return rows[0] ? (await stageTimes(pool, [merchantRow(rows[0])]))[0] : null;
}

/* a cash order is paid once it is delivered (the courier took the cash, or the customer paid at pickup): marked 'paid'
   with the status, and back to 'test' when the status changes again (his undo included). A card or CliQ order is paid
   only once its payment is confirmed (confirmStoreOrderPayment), and stays paid whatever its status. */
/** The SET part that keeps payment_status with a new status `p` (the query's parameter holding it): a cash order that is
    delivered is paid; one that leaves delivered is not paid any more. Diwan's Bastah Ship marks (server/shipOrders.ts) use it too. */
export const paidSet = (p: string) => `payment_status = CASE WHEN payment_method = 'cash' AND ${p}::text = 'delivered' THEN 'paid'
                                        WHEN payment_method = 'cash' AND payment_status = 'paid' THEN 'test' ELSE payment_status END`;
const PAID_SET = paidSet("$3");
/** delivered_at and first_delivered_at, set in the same UPDATE as the status (`p`: the new status's parameter; in SET,
    status is still the one the order had). delivered_at: the moment it becomes delivered, kept while it stays delivered,
    cleared when it moves away (the order board's times). first_delivered_at: the first time it became delivered, never
    changed after, so moving an order out of Delivered and back (or undoing Bastah Ship's mark and marking it again) never
    changes the day it was first delivered. */
export const deliveredSet = (p: string) =>
  `delivered_at = CASE WHEN ${p}::text <> 'delivered' THEN NULL WHEN status = 'delivered' THEN delivered_at ELSE now() END,
   first_delivered_at = CASE WHEN ${p}::text = 'delivered' THEN COALESCE(first_delivered_at, delivered_at, now()) ELSE first_delivered_at END`;

/** Bastah Ship's state, set in the same UPDATE as a status the merchant changed (`p`: the new status's parameter; in SET,
    status is still the one the order had), only on orders it delivers. Delivered: nothing is left to deliver (Bastah's own
    mark stays when it had one). Moved back from delivered, cancelled or refunded to an open status: it waits for a courier
    again, with no old mark or reason, and is new in Diwan's red number (server/badges.ts). A cancel or a refund, and a move
    between open statuses, change nothing: an order marked not delivered stays so until it is delivered or staff put it
    back. Diwan's own marks (server/shipOrders.ts) set it themselves. */
const shipFollows = (p: string) => {
  const done = `ship_by = 'dukkan' AND ship_state <> 'delivered' AND ${p}::text = 'delivered'`;
  const again = `ship_by = 'dukkan' AND status IN ('delivered', 'cancelled', 'refunded') AND ${p}::text NOT IN ('delivered', 'cancelled', 'refunded')`;
  return `ship_state = CASE WHEN ${done} THEN 'delivered' WHEN ${again} THEN 'waiting' ELSE ship_state END,
   ship_note = CASE WHEN (${done}) OR (${again}) THEN NULL ELSE ship_note END,
   ship_staff = CASE WHEN (${done}) OR (${again}) THEN NULL ELSE ship_staff END,
   ship_at = CASE WHEN ${done} THEN now() WHEN ${again} THEN NULL ELSE ship_at END,
   ship_ready_at = CASE WHEN ${again} THEN now() ELSE ship_ready_at END`;
};

/* the products an order's lines name (its stock history is read for those only) */
const idsOf = (lines: { id: unknown }[]) => new Set(lines.map((l) => productId(l.id)).filter((x): x is number => x !== null));

/* an order is on (not cancelled or refunded): its coupon's use counts */
const holdsStock = (status: string) => status !== "cancelled" && status !== "refunded";

/** A line of an order, as the merchant is told about it (a product short of stock, or pieces that could not go back) */
export type StockLine = { name: string; qty: number; size?: string; /* the colour's name (Arabic / English) */ colour?: { ar: string; en: string }; /* the product no longer has its size or colour (stockTaken) */ gone?: true };

export type StatusResult =
  /* `moved`: the order took its stock or gave it back (the merchant's page fetches the products again) */
  | { result: "ok"; notBack: StockLine[]; moved: boolean }
  /* "returned": every piece came back through return requests, so it stays refunded; "return-open": products of it came
     back and their money is still to be given back (server/returns.ts), so that is finished first */
  | { result: "none" | "invalid" | "changed" | "returned" | "return-open" }
  | { result: "no-stock"; short: StockLine[] };

/** Whether a store order holds its stock now: it took it (stock_taken; orders placed before the rule at the top of this
    file took it when they were placed) and is not cancelled or refunded (that gave it back) */
export const holdsStockNow = (o: { status: string; stock_taken?: unknown }) => o.stock_taken === true && holdsStock(o.status);

/** How many pieces of a saved line came back through return requests */
export const returnedOf = (it: Record<string, unknown>): number => (typeof it.returned === "number" && Number.isSafeInteger(it.returned) && it.returned > 0 ? it.returned : 0);

/** Takes an order's stock (`take` true) or gives it back, in the caller's transaction under shopLock. Taking: each line
    takes what it asks for; `strict` refuses ("short", nothing changes) when a product still in the shop does not have
    enough (per size), otherwise each line takes what there is (never below 0) and keeps that. Giving back: exactly what
    each line took (a renamed size still finds it, safeOrder sizeOf); a size removed since can't take it back, so nothing is added anywhere and those lines are
    named (`notBack`) for the merchant to put right by hand. `items`: the order's lines to keep after a take (each with
    what it took), already made safe for the column, or null when they stay as they are. `alerts`: the products a take
    brought down to their low-stock number or to none (server/stockAlerts.ts), already in the merchant's bell in this
    transaction; the caller emails them after its COMMIT (notify.ts emailStockNotices). */
/* `history`: the order and the status it moves to, so each stock change is kept in the stock history with its reason
   (server/reportData.ts) */
export async function moveOrderStock(c: PoolClient, accountId: string, rawItems: unknown, take: boolean, strict = true, history?: { orderNo: number; storeOrderId: string; status: string }): Promise<{ ok: true; items: string | null; notBack: StockLine[]; alerts: StockAlert[] } | { ok: false; short: StockLine[] }> {
  const items: unknown[] = Array.isArray(rawItems) ? rawItems : [];
  const lines = items.flatMap((it: unknown, at: number) => {
    if (!isObj(it)) return [];
    /* the pieces that came back through a return (server/returns.ts, `returned`) are not the order's any more: they were
       put back (or not) then, so they are never given back or taken again */
    const qty = Math.max(0, (typeof it.qty === "number" && Number.isSafeInteger(it.qty) && it.qty > 0 ? it.qty : 0) - returnedOf(it));
    /* an order placed before lines kept what they took: what it asked for (the stock it took then) */
    const took = typeof it.took === "number" && Number.isSafeInteger(it.took) && it.took >= 0 ? Math.min(it.took, qty) : qty;
    const colour = lineColour(it.colour);
    /* a line with no colour: what each colour of its product gave (stockTaken), given back to each on a cancel */
    const from = colour ? null : tookColoursOf(it.tookColours);
    return qty > 0 ? [{ at, id: it.id, name: String(it.name ?? ""), qty, took, ...(typeof it.size === "string" && it.size ? { size: it.size } : {}), ...(colour ? { colour } : {}), ...(from ? { tookColours: from } : {}) }] : [];
  });
  const told = (it: { name: string; qty: number; size?: string; colour?: LineColour; gone?: true }): StockLine => ({ name: it.name, qty: it.qty, ...(it.gone ? { gone: true } : {}), ...(it.size ? { size: it.size } : {}), ...(it.colour ? { colour: { ar: it.colour.ar, en: it.colour.en } } : {}) });
  const saved = await c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products' FOR UPDATE`, [accountId]);
  const products = parse(saved.rows[0]?.value as string | undefined);
  if (!Array.isArray(products) || !lines.length) return { ok: true, items: null, notBack: [], alerts: [] };
  if (take) {
    /* a new take records anew what each colour gives (none kept from an earlier take) */
    const taken = stockTaken(products, lines.map(({ tookColours: _was, ...it }) => it));
    if (strict && taken.short.length) return { ok: false, short: taken.short.map(told) };
    const after = takeStock(products, taken.lines.map((it) => ({ ...it, qty: it.took })), { online: true });
    await writeKey(c, accountId, "seen-products", JSON.stringify(after));
    if (history) await noteStockMoves(c, accountId, stockMoves(products, after, idsOf(lines)), stockReasonFor(true, history.status), history);
    /* a product this order took down to its low-stock number or to none: the merchant's bell, kept only with the order */
    const alerts = stockCrossings(products, after, lines.map((it) => it.id));
    await noteStockAlerts(c, accountId, alerts);
    /* each line keeps what it took this time, for the next cancel */
    const next = items.map((it: unknown, at: number) => {
      const t = taken.lines.find((x) => x.at === at);
      if (!t || !isObj(it)) return it;
      const { tookColours: _was, ...line } = it;
      return { ...line, took: t.took, ...(t.tookColours ? { tookColours: t.tookColours } : {}) };
    });
    /* the lines came back opened (db.ts), so they are made safe again before they are kept, as when the order was placed:
       a name typed as "e1:..." is sealed, and reads back exactly as typed (F06) */
    return { ok: true, items: JSON.stringify(plainDeep(next)), notBack: [], alerts };
  }
  /* given back with a quantity below zero (safeOrder takeStock): exactly what each line took */
  const notBack = stockNotBack(products, lines).map((it) => told({ ...it, qty: it.took }));
  const back = takeStock(products, lines.map((it) => ({ ...it, qty: -it.took })), { online: true });
  await writeKey(c, accountId, "seen-products", JSON.stringify(back));
  if (history) await noteStockMoves(c, accountId, stockMoves(products, back, idsOf(lines)), stockReasonFor(false, history.status), history);
  return { ok: true, items: null, notBack, alerts: [] };
}

/** Changes the status of one of the shop's store orders. "none" when the shop has no such order.
    `from` (optional): the status the order must still have, or nothing changes ("changed"). The Orders page sends it
    with every change, so a change (or an undo) never overwrites one made since (another tab, another device).
    Stock (the top of this file, safeOrder holdsStockAfter): confirming a cash order (New to
    Processing, Out for delivery or Delivered) takes its stock, and is refused ("no-stock", nothing changes) when a
    product still in the shop no longer has enough (per size) for it; the same when an order brought back out of
    cancelled or refunded takes its stock again. Cancelling or refunding an order that took its stock gives back exactly
    what each line took (moveOrderStock), once; one that took none gives nothing back. The coupon it used gives its use
    back when it is cancelled or refunded and counts it again when it is brought back (records.ts countCouponUse). Done
    in one transaction with the status, under the shop's order lock, so an order confirmed at the same moment sees the
    stock either before or after it, never half. */
export async function setStoreOrderStatus(accountId: string, serverId: string, status: unknown, from?: unknown): Promise<StatusResult> {
  if (!/^\d{1,18}$/.test(serverId)) return { result: "none" };
  if (typeof status !== "string" || !STATUS_KEYS.includes(status as StatusKey)) return { result: "invalid" };
  if (from !== undefined && (typeof from !== "string" || !STATUS_KEYS.includes(from as StatusKey))) return { result: "invalid" };
  /* the products this confirmation took down to their low-stock number or to none: emailed once it is committed */
  const alerts: StockAlert[] = [];
  /* the status the order had: a step's email goes to the customer only when the status really changed */
  const was = { status: "" };
  const done = await inTransaction(undefined, async (c): Promise<StatusResult> => {
    await shopLock(c, accountId);
    return changeStatusIn(c, accountId, serverId, status as StatusKey, { from, alerts, was });
  });
  if (done.result === "ok") {
    emailStockNotices(accountId, alerts);
    /* the customer's email for the step this status starts (server/orderNotices.ts), once it is committed (a next-order
       code made now goes in an email of its own: server/nextCodeEmails.ts) */
    if (was.status !== status) orderNoticeSoon(accountId, serverId, status as string);
    /* and his invoice, once the order reaches (or passes) the stage the store sends it at, once per order (server/invoiceEmails.ts) */
    if (was.status !== status) invoiceEmailSoon(accountId, serverId, status as string);
  }
  return done;
}

/** The change itself, in the caller's transaction, under shopLock (setStoreOrderStatus; server/returns.ts when the last
    piece of an order came back, `byReturn`). The caller sends the emails after its COMMIT. */
export async function changeStatusIn(c: PoolClient, accountId: string, serverId: string, status: StatusKey, x: { from?: unknown; alerts: StockAlert[]; was: { status: string }; byReturn?: boolean }): Promise<StatusResult> {
    const { from, alerts } = x;
    const cur = await c.query(`SELECT number, status, items, coupon, discounts, total, payment_method, payment_status, stock_taken FROM store_orders WHERE id = $1 AND account_id = $2 FOR UPDATE`, [serverId, accountId]);
    const o = cur.rows[0] as { number: number; status: string; items: unknown; coupon: string | null; discounts: unknown; total: string; payment_method: string; payment_status: string; stock_taken: boolean } | undefined;
    if (!o) return { result: "none" };
    if (from !== undefined && o.status !== from) return { result: "changed" };
    x.was.status = o.status;
    if (!x.byReturn && o.status !== status) {
      const back = await c.query(`SELECT bool_or(status = 'received') AS open, bool_or(status = 'refunded' AND full_return) AS whole FROM order_returns WHERE store_order_id = $1`, [serverId]);
      /* its products are back and the money is not: it waits, but an order that is somehow no longer delivered may always
         go back to delivered, the one place that return can be finished from */
      if (back.rows[0]?.open === true && status !== "delivered") return { result: "return-open" };
      if (back.rows[0]?.whole === true && o.status === "refunded") return { result: "returned" };
    }
    const held = holdsStockNow(o);
    const holds = holdsStockAfter({ pay: o.payment_method, paid: o.payment_method !== "cash" && o.payment_status === "paid" }, held, o.status, status);
    let notBack: StockLine[] = [];
    let items: string | null = null;
    if (held !== holds) {
      const m = await moveOrderStock(c, accountId, o.items, holds, true, { orderNo: Number(o.number), storeOrderId: serverId, status });
      if (!m.ok) return { result: "no-stock", short: m.short };
      notBack = m.notBack;
      items = m.items;
      alerts.push(...m.alerts);
    }
    /* the coupon's use goes with the order being on or off (it was counted when the order was placed): each discount
       the order kept (by its id), or the coupon code of an order from before discounts were kept */
    const ids = Array.isArray(o.discounts) ? o.discounts.flatMap((d) => (d && typeof d === "object" && typeof (d as { id?: unknown }).id === "string" && (d as { id: string }).id !== LEGACY_FD_ID ? [(d as { id: string }).id] : [])) : null;
    if ((ids ? ids.length > 0 : !!o.coupon) && holdsStock(o.status) !== holdsStock(status)) {
      const kept = await c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-coupons' FOR UPDATE`, [accountId]);
      const list = parse(kept.rows[0]?.value as string | undefined);
      const by = holdsStock(status) ? 1 : -1;
      if (Array.isArray(list)) await writeKey(c, accountId, "seen-coupons", JSON.stringify(ids ? countDiscountUses(list, ids, { online: true, by }) : countCouponUse(list, o.coupon ?? "", { online: true, by })));
    }
    /* the next-order code it used goes with it too (server/nextOrderCodes.ts): given back or spent again (the code it came
       with works only while it is delivered, read from the order itself) */
    if (holdsStock(o.status) !== holdsStock(status)) await nextCodesFollowOrder(c, accountId, Number(o.number), o.coupon, holdsStock(status));
    const up = await c.query(
      `UPDATE store_orders SET status = $3, ${PAID_SET}, ${deliveredSet("$3")}, ${archiveSet("$3")}, ${shipFollows("$3")}, stock_taken = $4${items !== null ? ", items = $5" : ""}, updated_at = now()
        WHERE id = $1 AND account_id = $2 RETURNING payment_status`,
      items !== null ? [serverId, accountId, status, holds, items] : [serverId, accountId, status, holds],
    );
    /* its status history and refund, and a cash order's payment that came or went with delivered (server/reportData.ts) */
    const ref = { accountId, orderNo: Number(o.number), storeOrderId: serverId, actor: "merchant" as const };
    await noteStatusMove(c, { ...ref, from: o.status, to: status, total: Number(o.total) });
    await noteOrderChange(c, { ...ref, field: "payment", from: o.payment_status, to: String(up.rows[0]?.payment_status ?? o.payment_status) });
    /* delivered: the customer's code for his next order is made now, once (server/nextOrderCodes.ts); it works at once,
       and its own email goes within the hour (server/nextCodeEmails.ts) */
    if (status === "delivered") await giveNextCode(c, accountId, serverId);
    return { result: "ok", notBack, moved: held !== holds };
}

/** Confirms that a card or CliQ store order was paid: its stock is taken then (the top of this file), and the
    confirmation is refused ("no-stock", nothing changes) when a product still in the shop no longer has enough for it.
    "invalid" for a cash order (it is paid on delivery) or one cancelled or refunded; "ok" again for one already paid.
    No payment is taken online yet, so the merchant's "Payment received" on the Orders page calls it
    (POST /api/orders/<id>/paid) once the customer paid him; a payment provider's confirmation would call it too. Until
    then a card or CliQ order takes no stock, whatever status he moves it to. */
export async function confirmStoreOrderPayment(accountId: string, serverId: string): Promise<StatusResult> {
  if (!/^\d{1,18}$/.test(serverId)) return { result: "none" };
  const alerts: StockAlert[] = [];
  let freeUsed: FreeNotice[] = [];
  const done = await inTransaction(undefined, async (c): Promise<StatusResult> => {
    await shopLock(c, accountId);
    const cur = await c.query(`SELECT number, status, items, payment_method, payment_status, stock_taken FROM store_orders WHERE id = $1 AND account_id = $2 FOR UPDATE`, [serverId, accountId]);
    const o = cur.rows[0] as { number: number; status: string; items: unknown; payment_method: string; payment_status: string; stock_taken: boolean } | undefined;
    if (!o) return { result: "none" };
    if (o.payment_method === "cash" || !holdsStock(o.status)) return { result: "invalid" };
    if (o.payment_status === "paid") return { result: "ok", notBack: [], moved: false };
    const held = holdsStockNow(o);
    let items: string | null = null;
    if (!held) {
      const m = await moveOrderStock(c, accountId, o.items, true, true, { orderNo: Number(o.number), storeOrderId: serverId, status: o.status });
      if (!m.ok) return { result: "no-stock", short: m.short };
      items = m.items;
      alerts.push(...m.alerts);
    }
    await c.query(
      `UPDATE store_orders SET payment_status = 'paid', stock_taken = true${items !== null ? ", items = $3" : ""}, updated_at = now() WHERE id = $1 AND account_id = $2`,
      items !== null ? [serverId, accountId, items] : [serverId, accountId],
    );
    /* the day it was paid (server/reportData.ts) */
    await noteOrderChange(c, { accountId, orderNo: Number(o.number), storeOrderId: serverId, field: "payment", from: o.payment_status, to: "paid", actor: "merchant" });
    /* paid after it was marked delivered: the customer's next-order code is made only now (server/nextOrderCodes.ts
       liveOrderSql), and emailed within the hour like any other (server/nextCodeEmails.ts) */
    await giveNextCode(c, accountId, serverId);
    /* a card or CliQ order counts from its payment, so it can be the one that used the last free order */
    freeUsed = await noteFreeUsed(accountId, c);
    return { result: "ok", notBack: [], moved: !held };
  });
  if (done.result === "ok") {
    emailStockNotices(accountId, alerts);
    freeUsedNotice(freeUsed);
  }
  return done;
}

/** The newest store order of the shop (0 for none): the merchant's browser keeps the number its copy of the products
    and coupons already includes (see mergeOnlineSales) */
export async function onlineRev(q: { query: PoolClient["query"] }, accountId: string): Promise<number> {
  const { rows } = await q.query(`SELECT COALESCE(MAX(id), 0) AS rev FROM store_orders WHERE account_id = $1`, [accountId]);
  return Number(rows[0].rev);
}

/** A save of the products that names a size twice in a product (safeOrder.ts newSizeTwice): refused, since one of the
    two sizes would lose its stock. A product already saved that way and left as it is does not stop the save. Run inside
    the save's transaction, before mergeOnlineSales. */
export async function sizesNamedTwice(c: { query: PoolClient["query"] }, accountId: string, value: string): Promise<boolean> {
  const incoming = parse(value);
  if (!Array.isArray(incoming)) return false;
  const { rows } = await c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [accountId]);
  const stored = parse(rows[0]?.value as string | undefined);
  return newSizeTwice(incoming, Array.isArray(stored) ? stored : []);
}

/** A product with a set number of pieces above LIMITED_STOCK_MAX (999): it counts as unlimited (owner, 14 Dec 2026).
    The product form already turns it as he types; this keeps the rule for any save that still sends one (an old tab,
    a hand-made request). A product the server already keeps as a set number above 999 (saved before the rule) is left
    as it is, so no existing product changes by itself; one that is new, was 999 or less, or was unlimited becomes
    unlimited. Clothing and shoes count their sizes and are never unlimited, so they are not touched. A product in colours
    is not touched either: its quantity is all its colours together (Black 600 + White 500 = 1100), and unlimited would
    let a colour with none left still sell. Run inside the save's transaction, after keepProductColours (its colours as
    kept). Gives the value to keep (the same text when nothing changed). */
export async function bigStockUnlimited(c: { query: PoolClient["query"] }, accountId: string, value: string): Promise<string> {
  const incoming = parse(value);
  if (!Array.isArray(incoming)) return value;
  const big = (p: Record<string, unknown>) => !kindHasSizes(productKind(p.kind)) && !productColours(p).length && !isUnlimited(p) && Number(p.quantity) > LIMITED_STOCK_MAX;
  if (!incoming.some((p) => isObj(p) && big(p))) return value;
  const { rows } = await c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [accountId]);
  const stored = parse(rows[0]?.value as string | undefined);
  const bigBefore = new Set((Array.isArray(stored) ? stored : []).filter((p): p is Record<string, unknown> => isObj(p) && big(p)).map((p) => p.id));
  let turned = false;
  const out = incoming.map((p) => {
    if (!isObj(p) || !big(p) || bigBefore.has(p.id)) return p;
    turned = true;
    return { ...p, unlimited: true, quantity: 0 };
  });
  return turned ? JSON.stringify(out) : value;
}

/** A merchant's save of his own orders ("seen-orders"): an order he added (by hand, or from his store preview) takes its
    number in his browser, from the last number it knew (components/orderNumbers.ts). A customer's order placed on the
    public store since then may already have that number, and the merchant would see two orders with one number. So an
    order that is new in this save (the server's copy has no order with its number) and whose number a store order has
    already taken gets the next free number here, after every number given (the last number, his orders and the store's
    orders). Run under shopLock, inside the save's transaction, so a store order can't take the same number meanwhile.
    Orders saved before are never renumbered. null: nothing to change; else the value to keep and the last number now
    given (to raise ORDER_NUMBER_KEY with). */
export async function renumberHandOrders(c: { query: PoolClient["query"] }, accountId: string, value: string): Promise<{ value: string; last: number } | null> {
  const incoming = parse(value);
  if (!Array.isArray(incoming)) return null;
  const numberOf = (x: unknown): number | null => {
    const id = isObj(x) ? x.id : undefined;
    return typeof id === "number" && Number.isSafeInteger(id) && id > 0 && id < 1e9 ? id : null;
  };
  const { rows } = await c.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [accountId, ["seen-orders", ORDER_NUMBER_KEY]]);
  const saved = new Map<string, string>(rows.map((r) => [r.key as string, r.value as string]));
  const stored = parse(saved.get("seen-orders"));
  const known = new Set((Array.isArray(stored) ? stored : []).map(numberOf).filter((n): n is number => n !== null));
  const fresh = Array.from(new Set(incoming.map(numberOf).filter((n): n is number => n !== null && !known.has(n))));
  if (!fresh.length) return null;
  const taken = await c.query(`SELECT number FROM store_orders WHERE account_id = $1 AND number = ANY($2::int[])`, [accountId, fresh]);
  const clash = new Set(taken.rows.map((r) => Number(r.number)));
  if (!clash.size) return null;
  const top = await c.query(`SELECT COALESCE(MAX(number), 0) AS n FROM store_orders WHERE account_id = $1`, [accountId]);
  let last = Math.max(ORDER_NUMBER_START, lastOrderNumber(saved.get(ORDER_NUMBER_KEY)), highestOrderNumber(incoming), Array.isArray(stored) ? highestOrderNumber(stored) : 0, Number(top.rows[0].n));
  const out = incoming.map((x) => {
    const n = numberOf(x);
    if (n === null || !clash.has(n)) return x;
    last += 1;
    return { ...(x as Record<string, unknown>), id: last };
  });
  return { value: JSON.stringify(out), last };
}

/** A merchant's save of his products or coupons: the online sales (or coupon uses) his copy has not seen yet are taken
    again from it, from the counts the copy carries and those of the copy the server has (safeOrder.ts mergeSoldOnline,
    records.ts mergeUsedOnline). Run under shopLock, inside the save's transaction. Gives the value to keep. A value that
    is not a list, or a key the server has no list for, is kept as it is. */
export async function mergeOnlineSales(c: { query: PoolClient["query"] }, accountId: string, key: OnlineKey, value: string): Promise<string> {
  const incoming = parse(value);
  if (!Array.isArray(incoming)) return value;
  const { rows } = await c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = $2 FOR UPDATE`, [accountId, key]);
  const stored = parse(rows[0]?.value as string | undefined);
  if (!Array.isArray(stored)) return value;
  const merged = key === "seen-products" ? mergeSoldOnline(incoming, stored) : mergeUsedOnline(incoming, stored);
  const out = JSON.stringify(merged);
  /* nothing to take again: the value exactly as he sent it */
  return out === JSON.stringify(incoming) ? value : out;
}
