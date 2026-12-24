import { createHash, randomBytes } from "node:crypto";
import type { PoolClient, QueryResultRow } from "pg";
import { cleanPartLines, type PartBack } from "@/components/orderFacts";
import { lastOrderNumber } from "@/components/orderNumbers";
import { dataUrlBytes } from "@/components/mediaRules";
import { lineNames } from "@/components/productWords";
import { cleanOrder, type Order } from "@/components/records";
import {
  cleanReturnLines, cleanStoreReturns, isOpenReturn, lineReturnable, piecesLeft, returnAmount, returnHad, returnMost, returnNets, returnPart, returnPay, returnReason, returnUntil,
  RETURN_NOTE_MAX, RETURN_PHOTOS, type ReturnLine, type ReturnPay, type ReturnReason, type ReturnsSetting, type ReturnState, type StoreReturns, returnUsed,
} from "@/components/returnRules";
import { cleanLine, cleanLines, NO_NAME, safeStoredImage, visibleLength } from "@/components/safe";
import { lineColour, productId, soldKept, stockNotBack, takeStock, tookColoursOf, type LineColour } from "@/components/safeOrder";
import { saleState, type CountedOrder } from "@/components/storeNumbers";
import { stockMoves } from "@/components/reportFacts";
import { SITE_HOST } from "@/components/siteAddress";
import { storeHome } from "@/components/campaignRules";
import { reserveTry } from "./auth";
import { shopOf } from "./campaigns";
import { openBytes, plainDeep, plainText, seal, sealBytes } from "./crypto";
import { db } from "./db";
import { emailOn, sendEmail } from "./email";
import { returnEmail, type ReturnMail } from "./emailWords";
import { checkMedia, storageFull } from "./media";
import { kindOfMime, stripMetadata } from "./mediaBytes";
import { emailNotice, notify } from "./notify";
import { orderForEmail } from "./orderEmailData";
import { notePartRefund, noteStockMoves } from "./reportData";
import { readSetting } from "./settings";
import { SHOPPER_ORDERS_MAX } from "./shoppers";
import { syncShopLocked } from "./shops";
import { changeStatusIn, inTransaction, merchantRow, returnedOf, shopLock, type StatusWas, type StockLine } from "./storeOrders";
import { parsed } from "./rowValues";
import { refundOwnOrder } from "./store/ownOrders";
import { bumpRev, changeValue, savedValue, saveLock } from "./store/values";
import { roundFils } from "@/components/moneyText";
import { langOr } from "@/components/langs";
import { isObj } from "@/components/isObj";

/* Return requests («طلبات الإرجاع»; the rules both sides share: components/returnRules.ts; the tables: server/schema.ts
   order_returns, order_return_photos, order_return_links, store_returns).

   Who may ask for one of an order: the shopper signed in to the account it belongs to; whoever holds the private link of its
   "delivered" email; whoever types the code sent to the email SAVED on it (app/api/returns/code); or the merchant himself
   from the order's panel. Every one of them reaches one order only, and everything he sends is checked here again.

   The money and the stock, each once, under the shop's order lock (shopLock) with the request's own row locked, so a
   double press, two tabs or a status change at the same moment can never do either twice:
   - «وصلني المنتج» (receiveReturn) puts back the pieces he chose, exactly what the order took for them, and marks them on
     the order's line (\`returned\`, \`took\` less them), so a later cancel or refund gives back only the rest
     (storeOrders.ts moveOrderStock);
   - «أعدت المبلغ» (refundReturn) writes one refund row naming its lines (order_refunds.lines), which the home page, Reports,
     its files and the closed months count on its own day (components/storeNumbers.ts backEntries). With the order's last
     piece the order itself becomes refunded, in the same transaction, with nothing more taken off.
   An order he added himself never took any stock (it has none to give back): with its last piece it becomes refunded in his
   saved list, in the same transaction (store/ownOrders.ts refundOwnOrder).
   Bastah holds no money: he gives it back himself, by CliQ or in cash, and records it here.

   Diwan's switch (platform setting 'order_returns') off: every request is refused, nothing is deleted. */

const ms = (v: unknown): number | null => (v == null ? null : new Date(v as string).getTime());
type Q = { query: PoolClient["query"] };

/* ---------------- the store's choices ---------------- */

/** The store's return settings now: Diwan's switch (`on`), and the merchant's own choices or, while he made none, Diwan's
    starting ones (`chosen` false) */
export async function storeReturns(accountId: string | number, q?: Q): Promise<StoreReturns & { on: boolean; chosen: boolean }> {
  const c = q ?? ((await db()) as unknown as Q);
  const s = await readSetting("order_returns", c);
  const { rows } = await c.query(`SELECT enabled, days, except_ids, digital FROM store_returns WHERE account_id = $1`, [accountId]);
  return choicesOf(s, rows[0]);
}
const choicesOf = (s: ReturnsSetting, r: Record<string, unknown> | undefined): StoreReturns & { on: boolean; chosen: boolean } =>
  r
    ? { on: s.on, chosen: true, ask: r.enabled === true, days: Number(r.days), except: ((r.except_ids ?? []) as unknown[]).map(Number), digital: r.digital === true }
    : { on: s.on, chosen: false, ask: s.ask, days: s.days, except: [], digital: false };

export async function saveStoreReturns(accountId: string, body: unknown): Promise<"ok" | "invalid" | "off"> {
  const s = cleanStoreReturns(body);
  if (!s) return "invalid";
  const pool = await db();
  if (!(await readSetting("order_returns")).on) return "off";
  await pool.query(
    `INSERT INTO store_returns (account_id, enabled, days, except_ids, digital) VALUES ($1, $2, $3, $4::bigint[], $5)
     ON CONFLICT (account_id) DO UPDATE SET enabled = $2, days = $3, except_ids = $4::bigint[], digital = $5, updated_at = now()`,
    [accountId, s.ask, s.days, s.except, s.digital],
  );
  return "ok";
}

/* ---------------- one order, as a return reads it ---------------- */

type Source = "store" | "hand";
type Found = {
  accountId: string;
  source: Source;
  orderNo: number;
  storeOrderId: string | null;
  order: Order & { payment?: CountedOrder["payment"] };
  /** the saved lines as they are (a store order): what each took from the stock */
  raw: unknown[];
  stockTaken: boolean;
  delivered: number | null;
  /** it has an email, so its customer is told of each step (returnMail) */
  mail: boolean;
  /** what already came back with its money */
  parts: PartBack[];
};

async function partsOfOrder(c: Q, accountId: string, source: Source, orderNo: number): Promise<PartBack[]> {
  const { rows } = await c.query(
    `SELECT amount, lines, refunded_at FROM order_refunds WHERE account_id = $1 AND source = $2 AND order_no = $3 AND lines IS NOT NULL AND undone_at IS NULL ORDER BY id`,
    [accountId, source, orderNo],
  );
  return rows.map(partOf);
}
const partOf = (r: Record<string, unknown>): PartBack => ({ at: ms(r.refunded_at) ?? 0, amount: Number(r.amount), lines: cleanPartLines(r.lines) ?? [] });

/* a customer's order from its row (null: it has no returns, or it isn't there) */
function storeOrderOf(accountId: string, r: QueryResultRow | undefined, parts: PartBack[]): Found | null {
  if (!r) return null;
  const m = merchantRow(r);
  const order = cleanOrder(JSON.parse(JSON.stringify(m)) as Record<string, unknown>);
  /* a line the pages could not read would shift the others' places: such an order has no returns */
  if (!order || (order.items ?? []).length !== m.items.length) return null;
  return {
    accountId,
    source: "store",
    orderNo: Number(r.number),
    storeOrderId: String(r.id),
    order: { ...order, channel: 1, payment: m.payment as CountedOrder["payment"] },
    raw: m.items as unknown[],
    stockTaken: r.stock_taken === true,
    delivered: r.status === "delivered" ? ms(r.delivered_at ?? r.first_delivered_at ?? r.updated_at) : null,
    mail: !!String(r.customer_email ?? "").trim(),
    parts,
  };
}

/** An order of the store, by its number: a customer's (store_orders), or one the merchant added himself. `lock`: its row is
    locked (the caller holds shopLock). */
async function findOrder(c: Q, accountId: string, source: Source, orderNo: number, lock = false): Promise<Found | null> {
  /* a number no order can have (past the column's range, below 1): none, never a database error */
  if (!lastOrderNumber(orderNo)) return null;
  if (source === "store") {
    const { rows } = await c.query(`SELECT * FROM store_orders WHERE account_id = $1 AND number = $2${lock ? " FOR UPDATE" : ""}`, [accountId, orderNo]);
    return storeOrderOf(accountId, rows[0], rows[0] ? await partsOfOrder(c, accountId, source, orderNo) : []);
  }
  const list = parsed(await savedValue(c, accountId, "seen-orders"));
  const x = (Array.isArray(list) ? list : []).find((o) => isObj(o) && Number(o.id) === orderNo && o.channel !== 1) as Record<string, unknown> | undefined;
  const order = x ? cleanOrder(x) : null;
  if (!order) return null;
  return { accountId, source, orderNo, storeOrderId: null, order, raw: [], stockTaken: false, delivered: order.status === "delivered" ? order.doneAt ?? order.created : null, mail: false, parts: await partsOfOrder(c, accountId, source, orderNo) };
}

/* what each product is now (its kind), for the ones that can't be returned */
async function kindsOf(c: Q, accountId: string): Promise<Map<number, unknown>> {
  const list = parsed(await savedValue(c, accountId, "seen-products"));
  return new Map((Array.isArray(list) ? list : []).flatMap((p) => (isObj(p) && productId(p.id) !== null ? [[productId(p.id) as number, p.kind] as const] : [])));
}

const leftOf = (o: Found) => piecesLeft(o.order.items ?? [], o.parts.map((p) => p.lines));

/* ---------------- the customer ---------------- */

export type CustomerLine = { i: number; name: string; nameAr?: string; nameEn?: string; image?: string; size?: string; colour?: { ar: string; en: string }; qty: number; left: number; price: number; ok: boolean };
export type CustomerReturn = { status: ReturnState; lines: { i: number; q: number }[]; reason: ReturnReason; created: number; refuse?: string; amount?: number; pay?: ReturnPay; refunded?: number };
/** `state`: "ok" he may ask now; "off" the store takes no requests; "not-delivered" yet; "refunded" or "cancelled" the
    order itself; "late" his days ended; "open" he has one being worked on; "none" nothing in it can be returned; "many" the
    order had its one return. `mail`: the order has an email, so its answer is emailed too */
export type CustomerOrder = { number: number; until: number | null; days: number; mail: boolean; state: "ok" | "off" | "not-delivered" | "refunded" | "cancelled" | "late" | "open" | "none" | "many"; lines: CustomerLine[]; returns: CustomerReturn[] };

async function customerOrder(c: Q, o: Found): Promise<CustomerOrder> {
  /* one after the other: `c` can be a transaction's own connection, which runs one query at a time */
  const s = await storeReturns(o.accountId, c);
  const kinds = await kindsOf(c, o.accountId);
  const got = await c.query(`SELECT ${RETURN_COLS} FROM order_returns WHERE account_id = $1 AND source = $2 AND order_no = $3 ORDER BY id DESC LIMIT 50`, [o.accountId, o.source, o.orderNo]);
  return customerView(o, s, kinds, got.rows);
}
const RETURN_COLS = "status, opened_by, lines, reason, refuse_reason, amount, pay, created_at, refunded_at";

/* what a customer may do with an order, and its returns (`rows`: newest first): the one place that says it, for the return
   page, a new request, the "delivered" email and his orders page */
function customerView(o: Found, s: StoreReturns & { on: boolean }, kinds: ReadonlyMap<number, unknown>, rows: QueryResultRow[]): CustomerOrder {
  const left = leftOf(o);
  const lines = (o.order.items ?? []).map((l, i): CustomerLine => {
    const raw = isObj(o.raw[i]) ? (o.raw[i] as Record<string, unknown>) : {};
    const image = safeStoredImage(l.image);
    return {
      i,
      name: l.name,
      ...lineNames({ nameAr: cleanLine(raw.nameAr, 120), nameEn: cleanLine(raw.nameEn, 120) }),
      ...(image ? { image } : {}),
      ...(l.size ? { size: l.size } : {}),
      ...(l.colour ? { colour: { ar: l.colour.ar, en: l.colour.en } } : {}),
      qty: l.qty,
      left: left[i],
      price: l.price,
      ok: left[i] > 0 && lineReturnable(s, l, l.id === undefined ? undefined : kinds.get(l.id)),
    };
  });
  const until = o.delivered === null ? null : returnUntil(o.delivered, s.days);
  const is = o.order.status;
  const state: CustomerOrder["state"] = !s.on
    ? "off"
    : rows.some((r) => isOpenReturn(r.status as ReturnState))
      ? "open"
      : is === "refunded" || is === "cancelled"
        ? is
        : !s.ask
          ? "off"
          : o.delivered === null
            ? "not-delivered"
            : returnUsed(rows as { status: ReturnState }[], "customer")
              ? "many"
              : Date.now() >= (until as number)
                ? "late"
                : !lines.some((l) => l.ok)
                  ? "none"
                  : "ok";
  return {
    number: o.orderNo,
    until,
    days: s.days,
    mail: o.mail,
    state,
    lines,
    returns: !s.on
      ? []
      : rows.map((r) => ({
          status: r.status as ReturnState,
          lines: (cleanReturnLines(r.lines) ?? []).map(({ i, q }) => ({ i, q })),
          reason: returnReason(r.reason) ?? "other",
          created: ms(r.created_at) ?? 0,
          ...(r.status === "refused" && r.refuse_reason ? { refuse: String(r.refuse_reason) } : {}),
          ...(r.status === "refunded" ? { amount: Number(r.amount), refunded: ms(r.refunded_at) ?? 0, ...(returnPay(r.pay) ? { pay: returnPay(r.pay) as ReturnPay } : {}) } : {}),
        })),
  };
}

/** What his orders page says of an order's return: he can ask for one now, or the one it has and the money it gave back */
export type OrderReturn = "ask" | { status: ReturnState; amount?: number };

/** The return of each of a shopper's orders, by the order's key on his page (its store's link and its number:
    shoppers.ts ShopperOrder); one that has none and can't be asked for is left out */
export async function returnsOfShopper(hash: string): Promise<Map<string, OrderReturn>> {
  const out = new Map<string, OrderReturn>();
  const c = (await db()) as unknown as Q;
  const setting = await readSetting("order_returns", c);
  if (!hash || !setting.on) return out;
  /* (only a delivered order can be asked about, and any may have one) */
  const { rows } = await c.query(
    `SELECT o.*, s.slug AS store_slug FROM store_orders o JOIN shops s ON s.account_id = o.account_id AND s.status <> 'suspended'
      WHERE o.shopper_hash = $1 AND (o.status = 'delivered' OR EXISTS (SELECT 1 FROM order_returns r WHERE r.account_id = o.account_id AND r.source = 'store' AND r.order_no = o.number))
      ORDER BY o.created_at DESC LIMIT ${SHOPPER_ORDERS_MAX}`,
    [hash],
  );
  if (!rows.length) return out;
  const at = (r: QueryResultRow) => `${r.account_id}|${r.order_no}`;
  const group = (list: QueryResultRow[]) => {
    const m = new Map<string, QueryResultRow[]>();
    for (const r of list) m.set(at(r), [...(m.get(at(r)) ?? []), r]);
    return m;
  };
  const his = [rows.map((r) => r.account_id), rows.map((r) => r.number)];
  const mine = `source = 'store' AND (account_id, order_no) IN (SELECT * FROM unnest($1::bigint[], $2::int[]))`;
  const [parts, returns, chosen] = await Promise.all([
    c.query(`SELECT account_id, order_no, amount, lines, refunded_at FROM order_refunds WHERE ${mine} AND lines IS NOT NULL AND undone_at IS NULL ORDER BY id`, his),
    c.query(`SELECT account_id, order_no, ${RETURN_COLS} FROM order_returns WHERE ${mine} ORDER BY id DESC`, his),
    c.query(`SELECT account_id, enabled, days, except_ids, digital FROM store_returns WHERE account_id = ANY($1::bigint[])`, [his[0]]),
  ]);
  const [partsBy, returnsBy] = [group(parts.rows), group(returns.rows)];
  const kinds = new Map<string, Map<number, unknown>>();
  for (const r of rows) {
    const id = String(r.account_id);
    const k = `${id}|${r.number}`;
    const o = storeOrderOf(id, r, (partsBy.get(k) ?? []).map(partOf));
    if (!o) continue;
    const s = choicesOf(setting, chosen.rows.find((x) => String(x.account_id) === id));
    const view = (of: ReadonlyMap<number, unknown>) => customerView(o, s, of, returnsBy.get(k) ?? []);
    let v = view(new Map());
    /* (what each product is only ever takes a line out: a store's products are read once, and only when they decide) */
    if (v.state === "ok") {
      const what = kinds.get(id) ?? (await kindsOf(c, id));
      kinds.set(id, what);
      v = view(what);
    }
    const had = returnHad(v.returns);
    const key = `${r.store_slug}-${o.orderNo}`;
    if (had) out.set(key, { status: had.status, ...(had.amount === undefined ? {} : { amount: had.amount }) });
    else if (v.state === "ok") out.set(key, "ask");
  }
  return out;
}

const tokenHash = (t: string) => createHash("sha256").update(`order-return:${t}`).digest("hex");
export const RETURN_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** A private link's token for one order, good until `expires` (ms). Only its hash is kept. */
export async function newReturnToken(c: Q, accountId: string, storeOrderId: string, expires: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await c.query(`INSERT INTO order_return_links (token_hash, account_id, store_order_id, expires_at) VALUES ($1, $2, $3, $4)`, [tokenHash(token), accountId, storeOrderId, new Date(expires)]);
  if (Math.random() < 0.05) c.query(`DELETE FROM order_return_links WHERE expires_at < now() - interval '1 day'`).catch(() => {});
  return token;
}
/** The page of a private link (app/return): the token after the "#", so it never reaches a server's log or another site's
    Referer. It names no store, so it still works after the store changes its link; the page asks slugOfReturnToken. */
export const returnAddress = (token: string) => `https://${SITE_HOST}/return#r=${token}`;

export type OrderKey = { accountId: string; number: number; id: string };

/** The link name now of the store a private link is for, or null (no such link, or its store is suspended). A link past its
    days still names its store while it is kept: the return page there says it ended and offers a code. */
export async function slugOfReturnToken(token: unknown): Promise<string | null> {
  if (typeof token !== "string" || !RETURN_TOKEN.test(token)) return null;
  const { rows } = await (await db()).query(`SELECT s.slug FROM order_return_links l JOIN shops s ON s.account_id = l.account_id AND s.status <> 'suspended' WHERE l.token_hash = $1`, [tokenHash(token)]);
  return rows[0]?.slug ? String(rows[0].slug) : null;
}

/** The one order a private link opens, at this store only; null: a wrong or ended link, all the same */
export async function orderOfToken(slug: unknown, token: unknown): Promise<OrderKey | null> {
  if (typeof token !== "string" || !RETURN_TOKEN.test(token) || typeof slug !== "string") return null;
  const { rows } = await (await db()).query(
    `SELECT o.id, o.account_id, o.number FROM order_return_links l JOIN store_orders o ON o.id = l.store_order_id AND o.account_id = l.account_id
       JOIN shops s ON s.account_id = o.account_id AND lower(s.slug) = lower($2) AND s.status <> 'suspended'
      WHERE l.token_hash = $1 AND l.expires_at > now()`,
    [tokenHash(token), slug.slice(0, 80)],
  );
  return rows[0] ? { accountId: String(rows[0].account_id), number: Number(rows[0].number), id: String(rows[0].id) } : null;
}

/** An order of the shopper signed in (his mobile's fingerprint), at this store; null: not his, or none, all the same */
export async function orderOfShopper(hash: string, slug: unknown, number: unknown): Promise<OrderKey | null> {
  if (!hash) return null;
  const o = await orderAt(slug, number);
  if (!o) return null;
  const { rows } = await (await db()).query(`SELECT 1 FROM store_orders WHERE id = $1 AND shopper_hash = $2`, [o.id, hash]);
  return rows[0] ? o : null;
}

/** An order by its store's link and its number: for the code route only, which never says whether it found one */
export async function orderAt(slug: unknown, number: unknown): Promise<(OrderKey & { email: string; lang: "ar" | "en" | null }) | null> {
  const n = typeof number === "string" ? Number(number) : number;
  if (typeof slug !== "string" || typeof n !== "number" || !Number.isSafeInteger(n) || n < 1 || n > 1e9) return null;
  const { rows } = await (await db()).query(
    `SELECT o.id, o.account_id, o.number, o.customer_email, o.lang FROM shops s JOIN store_orders o ON o.account_id = s.account_id
      WHERE lower(s.slug) = lower($1) AND s.status <> 'suspended' AND o.number = $2`,
    [slug.slice(0, 80), n],
  );
  const r = rows[0];
  return r ? { accountId: String(r.account_id), number: Number(r.number), id: String(r.id), email: String(r.customer_email ?? "").trim(), lang: r.lang === "ar" || r.lang === "en" ? r.lang : null } : null;
}

export async function openForCustomer(k: OrderKey): Promise<CustomerOrder | null> {
  const c = (await db()) as unknown as Q;
  const o = await findOrder(c, k.accountId, "store", k.number);
  return o ? customerOrder(c, o) : null;
}

/** The link the "delivered" email carries: only while the store takes requests and something in the order can be returned */
export async function returnLinkFor(accountId: string, orderId: string, slug: string): Promise<{ url: string; days: number } | null> {
  const c = (await db()) as unknown as Q;
  const { rows } = await c.query(`SELECT number FROM store_orders WHERE id = $1 AND account_id = $2`, [orderId, accountId]);
  const o = rows[0] ? await findOrder(c, accountId, "store", Number(rows[0].number)) : null;
  if (!o || !slug) return null;
  const v = await customerOrder(c, o);
  if (v.state !== "ok" || v.until === null) return null;
  return { url: returnAddress(await newReturnToken(c, accountId, orderId, v.until)), days: v.days };
}

/* ---------------- a new request ---------------- */

/* one photo is at most this many bytes (the page shrinks them first, to a few hundred KB) */
export const RETURN_PHOTO_MAX = 2_500_000;
type Photo = { mime: string; bytes: Buffer };

/* the photos as kept: real pictures only, checked from their bytes as a product photo is, their hidden data (the place a
   phone writes in them) taken out; null: one of them is not a picture, or too big */
function photosOf(v: unknown): Photo[] | null {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > RETURN_PHOTOS) return null;
  const out: Photo[] = [];
  for (const x of v) {
    const data = typeof x === "string" ? dataUrlBytes(x) : null;
    if (!data || data.length > RETURN_PHOTO_MAX) return null;
    const kind = checkMedia(data, "product");
    const k = "mime" in kind ? kindOfMime(kind.mime) : null;
    const clean = k && stripMetadata(data, k);
    if (!clean) return null;
    const again = checkMedia(clean, "product");
    if (!("mime" in again)) return null;
    out.push({ mime: again.mime, bytes: Buffer.from(clean.buffer, clean.byteOffset, clean.byteLength) });
  }
  return out;
}

export type AskResult = { result: "ok"; id: string } | { result: "none" | "invalid" | "photos" | "full" | "off" | "not-delivered" | "late" | "open" | "many" | "not-returnable" };

/** Opens a request. By a customer: every rule of the store's settings; by the merchant (`by` "merchant"): his own store's
    choices don't hold him back, only what is still the customer's, and it is accepted at once. */
export async function askReturn(k: { accountId: string; source: Source; number: number }, body: Record<string, unknown>, by: "customer" | "merchant"): Promise<AskResult> {
  const lines = cleanReturnLines(body.lines);
  const reason = returnReason(body.reason);
  if (!lines || !reason) return { result: "invalid" };
  const note = cleanLines(body.note, RETURN_NOTE_MAX);
  const photos = by === "customer" ? photosOf(body.photos) : [];
  if (!photos) return { result: "photos" };
  const pool = await db();
  if (photos.length && (await storageFull(pool as never, photos.reduce((n, p) => n + p.bytes.length, 0)))) return { result: "full" };
  let told: Record<string, string | number> = {};
  const done = await inTransaction(undefined, k.accountId, async (c): Promise<AskResult> => {
    await shopLock(c, k.accountId);
    const o = await findOrder(c, k.accountId, k.source, k.number, true);
    if (!o) return { result: "none" };
    const v = await customerOrder(c, o);
    if (!(await storeReturns(k.accountId, c)).on) return { result: "off" };
    if (v.state === "open") return { result: "open" };
    if (o.delivered === null || v.state === "refunded" || v.state === "cancelled") return { result: "not-delivered" };
    if (returnUsed(v.returns, by)) return { result: "many" };
    if (by === "customer" && v.state !== "ok") return { result: v.state === "none" ? "not-returnable" : v.state };
    for (const l of lines) {
      const x = v.lines[l.i];
      if (!x || l.q > x.left || (by === "customer" && !x.ok)) return { result: "not-returnable" };
    }
    const { rows } = await c.query(
      `INSERT INTO order_returns (account_id, order_no, store_order_id, source, opened_by, status, lines, reason, note, answered_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, ${by === "merchant" ? "now()" : "NULL"}) ON CONFLICT DO NOTHING RETURNING id`,
      [k.accountId, o.orderNo, o.storeOrderId, o.source, by, by === "merchant" ? "accepted" : "requested", JSON.stringify(lines.map(({ i, q }) => ({ i, q }))), reason, note ? seal(note) : null],
    );
    if (!rows[0]) return { result: "open" };
    const id = String(rows[0].id);
    for (const p of photos) await c.query(`INSERT INTO order_return_photos (id, return_id, mime, data) VALUES ($1, $2, $3, $4)`, [randomBytes(18).toString("base64url"), id, p.mime, sealBytes(p.bytes)]);
    told = { number: o.orderNo, name: o.order.customer === NO_NAME ? "" : o.order.customer.split(/\s+/)[0], count: lines.reduce((n, l) => n + l.q, 0) };
    if (by === "customer") await notify(k.accountId, "returnRequested", told, c);
    return { result: "ok", id };
  });
  if (done.result === "ok") {
    if (by === "customer") emailNotice(k.accountId, "returnRequested", told);
    returnMailSoon(k.accountId, done.id, by === "customer" ? "requested" : "accepted");
  }
  return done;
}

/* ---------------- the merchant ---------------- */

export type MerchantReturnLine = { i: number; q: number; stock?: boolean; name: string; image?: string; size?: string; colour?: LineColour; qty: number; price: number; id?: number };
export type MerchantReturn = {
  id: string;
  number: number;
  source: Source;
  serverId?: string;
  customer: string;
  phone: string;
  city?: string;
  /** how the order was paid */
  paid?: "cliq" | "cash" | "card";
  by: "customer" | "merchant";
  status: ReturnState;
  lines: MerchantReturnLine[];
  reason: ReturnReason;
  note?: string;
  refuse?: string;
  photos: string[];
  /** what its products were sold for (offered as the amount), and the most the order can still give back */
  offer: number;
  most: number;
  amount?: number;
  pay?: ReturnPay;
  /** its products went (or go) back in a store order's stock; an order he added himself never took any */
  stock: boolean;
  /** the customer is emailed each step; false: the order has no email, so the merchant tells him himself */
  mail: boolean;
  /** a card or CliQ order whose payment he has not marked received: that comes first */
  unpaid?: boolean;
  created: number;
  answered?: number;
  received?: number;
  refunded?: number;
};

const COLS = `r.id, r.order_no, r.source, r.opened_by, r.status, r.lines, r.reason, r.note, r.refuse_reason, r.amount, r.pay, r.created_at, r.answered_at, r.received_at, r.refunded_at`;

function rowOf(r: Record<string, unknown>, o: Found, photos: string[]): MerchantReturn {
  const lines = cleanReturnLines(r.lines) ?? [];
  const status = r.status as ReturnState;
  const items = o.order.items ?? [];
  const at = (k: string, v: unknown) => (v ? { [k]: ms(v) as number } : {});
  return {
    id: String(r.id),
    number: o.orderNo,
    source: o.source,
    ...(o.storeOrderId ? { serverId: o.storeOrderId } : {}),
    customer: o.order.customer,
    phone: o.order.phone,
    ...(o.order.city ? { city: o.order.city } : {}),
    ...(o.order.pay ? { paid: o.order.pay } : {}),
    by: r.opened_by === "merchant" ? "merchant" : "customer",
    status,
    lines: lines.flatMap((l) => {
      const x = items[l.i];
      return x ? [{ ...l, name: x.name, qty: x.qty, price: x.price, ...(x.id !== undefined ? { id: x.id } : {}), ...(x.image ? { image: x.image } : {}), ...(x.size ? { size: x.size } : {}), ...(x.colour ? { colour: x.colour } : {}) }] : [];
    }),
    reason: returnReason(r.reason) ?? "other",
    ...(r.note ? { note: String(r.note) } : {}),
    ...(r.refuse_reason ? { refuse: String(r.refuse_reason) } : {}),
    photos,
    offer: returnAmount(o.order, o.parts, lines),
    most: returnMost(o.order, o.parts),
    ...(r.amount != null ? { amount: Number(r.amount) } : {}),
    ...(returnPay(r.pay) ? { pay: returnPay(r.pay) as ReturnPay } : {}),
    stock: o.source === "store",
    mail: o.mail,
    ...(isOpenReturn(status) && saleState(o.order as CountedOrder) !== "sale" ? { unpaid: true } : {}),
    created: ms(r.created_at) ?? 0,
    ...at("answered", r.answered_at),
    ...at("received", r.received_at),
    ...at("refunded", r.refunded_at),
  };
}

/** The most requests the page lists at a time */
export const RETURNS_LISTED = 300;

/* a request still being worked on comes before every finished one, however old it is */
const OPEN_FIRST = `(r.status IN ('requested', 'accepted', 'received'))::int`;

/** The store's requests, the open ones first and then the newest, each with its order's products, customer and photos
    (Diwan reads them too). `status`: only the ones at it; `before`: the ones after the last of a page (its `next`, null
    when there are no more). `total`: how many there are in all (at `status`, when given). */
export async function returnsOf(accountId: string, limit = RETURNS_LISTED, only?: string, status?: ReturnState, before?: string): Promise<{ list: MerchantReturn[]; total: number; next: string | null }> {
  const c = (await db()) as unknown as Q;
  const args: unknown[] = [accountId];
  const one = only ? ` AND r.id = $${args.push(only)}` : status ? ` AND r.status = $${args.push(status)}` : "";
  const counted = args.length;
  const cut = /^([01])-(\d{1,18})$/.exec(before ?? "");
  const after = cut ? ` AND (${OPEN_FIRST}, r.id) < ($${args.push(Number(cut[1]))}::int, $${args.push(cut[2])}::bigint)` : "";
  const [got, all] = await Promise.all([
    c.query(`SELECT ${COLS}, ARRAY(SELECT p.id FROM order_return_photos p WHERE p.return_id = r.id ORDER BY p.created_at, p.id) AS photos FROM order_returns r WHERE r.account_id = $1${one}${after} ORDER BY ${OPEN_FIRST} DESC, r.id DESC LIMIT $${args.length + 1}`, [...args, limit + 1]),
    c.query(`SELECT count(*)::int AS n FROM order_returns r WHERE r.account_id = $1${one}`, args.slice(0, counted)),
  ]);
  const orders = new Map<string, Promise<Found | null>>();
  const list: MerchantReturn[] = [];
  const page = got.rows.slice(0, limit);
  for (const r of page) {
    const k = `${r.source}:${r.order_no}`;
    if (!orders.has(k)) orders.set(k, findOrder(c, accountId, r.source as Source, Number(r.order_no)));
    const o = await orders.get(k);
    /* an order he took out of his list since: nothing left to show of it */
    if (o) list.push(rowOf(r, o, (r.photos as string[]) ?? []));
  }
  const last = got.rows.length > limit ? page[page.length - 1] : null;
  return { list, total: Number(all.rows[0].n), next: last ? `${isOpenReturn(last.status as ReturnState) ? 1 : 0}-${last.id}` : null };
}

/** One order's lines for the merchant opening a return himself: what is still the customer's of each */
export async function orderToReturn(accountId: string, source: Source, number: number): Promise<(CustomerOrder & { nets: number[] }) | null> {
  const c = (await db()) as unknown as Q;
  const o = await findOrder(c, accountId, source, number);
  if (!o) return null;
  const v = await customerOrder(c, o);
  return { ...v, nets: returnNets(o.order, o.parts, v.lines.map((l) => ({ i: l.i, q: l.left }))) };
}

export async function returnPhoto(accountId: string, id: string): Promise<{ mime: string; bytes: Buffer } | null> {
  if (!/^[A-Za-z0-9_-]{24}$/.test(id)) return null;
  const { rows } = await (await db()).query(`SELECT p.mime, p.data FROM order_return_photos p JOIN order_returns r ON r.id = p.return_id WHERE p.id = $1 AND r.account_id = $2`, [id, accountId]);
  const bytes = rows[0] ? openBytes(rows[0].data) : null;
  return bytes ? { mime: String(rows[0].mime), bytes } : null;
}

export type StepResult =
  | { result: "ok"; ret: MerchantReturn; notBack?: StockLine[]; /* every piece of the order came back: it is refunded */ full?: boolean; /* his stock changed */ moved?: boolean }
  | { result: "none" | "invalid" | "changed" | "off" | "unpaid" | "amount" | "not-delivered" };

type Row = { id: string; order_no: number; source: Source; status: ReturnState; lines: unknown };

/* one step of a request: the shop's order lock, then the request's row; "changed" when it is no longer at a status the step
   starts from (another tab did it, or it closed) */
async function step(accountId: string, id: string, from: ReturnState[], run: (c: PoolClient, r: Row, o: Found) => Promise<Exclude<StepResult, { result: "ok" }> | { result: "ok"; notBack?: StockLine[]; full?: boolean; moved?: boolean }>): Promise<StepResult> {
  if (!/^\d{1,18}$/.test(id)) return { result: "none" };
  /* switched off: nothing moves, but a return whose products are already back can still be finished (its order waits for it) */
  if (!from.includes("received") && !(await readSetting("order_returns")).on) return { result: "off" };
  const done = await inTransaction(undefined, accountId, async (c) => {
    await shopLock(c, accountId);
    /* (an order he added himself is in his saved list: this lock too, before any row) */
    await saveLock(c, accountId);
    const { rows } = await c.query(`SELECT id, order_no, source, status, lines FROM order_returns WHERE id = $1 AND account_id = $2 FOR UPDATE`, [id, accountId]);
    const r = rows[0] as Row | undefined;
    if (!r) return { result: "none" as const };
    if (!from.includes(r.status)) return { result: "changed" as const };
    const o = await findOrder(c, accountId, r.source, Number(r.order_no), true);
    return o ? run(c, r, o) : { result: "none" as const };
  });
  if (done.result !== "ok") return done;
  const ret = (await returnsOf(accountId, 1, id)).list[0];
  return ret ? { ...done, ret } : { result: "none" };
}

/** Accepts a request, or refuses it with a reason the customer is told (one he accepted too, while nothing came back) */
export async function answerReturn(accountId: string, id: string, accept: boolean, why?: unknown): Promise<StepResult> {
  const reason = accept ? "" : cleanLines(why, RETURN_NOTE_MAX);
  if (!accept && visibleLength(reason) < 2) return { result: "invalid" };
  const done = await step(accountId, id, accept ? ["requested"] : ["requested", "accepted"], async (c) => {
    await c.query(`UPDATE order_returns SET status = $2, refuse_reason = $3, answered_at = now(), updated_at = now() WHERE id = $1`, [id, accept ? "accepted" : "refused", reason ? seal(reason) : null]);
    return { result: "ok" };
  });
  if (done.result === "ok") returnMailSoon(accountId, id, accept ? "accepted" : "refused");
  return done;
}

/** «وصلني المنتج»: `stock` says, line by line, whether its pieces go back to the stock */
export async function receiveReturn(accountId: string, id: string, stock: unknown): Promise<StepResult> {
  return step(accountId, id, ["accepted"], async (c, r, o) => {
    const lines = cleanReturnLines(r.lines) ?? [];
    if (!Array.isArray(stock) || stock.length !== lines.length || stock.some((x) => typeof x !== "boolean")) return { result: "invalid" };
    if (o.delivered === null) return { result: "not-delivered" };
    if (saleState(o.order as CountedOrder) !== "sale") return { result: "unpaid" };
    const next: ReturnLine[] = lines.map(({ i, q }, k) => ({ i, q, stock: stock[k] as boolean }));
    let notBack: StockLine[] = [];
    let moved = false;
    if (o.source === "store") {
      const items = o.raw.map((x) => (isObj(x) ? { ...x } : x));
      const back: { id: unknown; name: string; qty: number; took: number; sold: number; size?: string; colour?: LineColour; tookColours?: Record<string, number> }[] = [];
      for (const l of next) {
        const it = items[l.i];
        if (!isObj(it)) return { result: "invalid" };
        const was = returnedOf(it);
        const had = Math.max(0, Number(it.qty) - was);
        if (l.q > had) return { result: "changed" };
        /* what the order took for these pieces, never more (safeOrder stockTaken) */
        const took = !o.stockTaken ? 0 : typeof it.took === "number" ? Math.min(it.took, had) : had;
        const give = Math.min(l.q, took);
        const colour = lineColour(it.colour);
        const from = colour ? null : tookColoursOf(it.tookColours);
        /* and what they counted as sold online (safeOrder soldOf: a product with no limit counts, with nothing taken) */
        const sold = !o.stockTaken ? 0 : soldKept(it, had, took);
        const unsold = Math.min(l.q, sold);
        if (l.stock && (give > 0 || unsold > 0))
          back.push({ id: it.id, name: String(it.name ?? ""), qty: -give, took: give, sold: -unsold, ...(typeof it.size === "string" && it.size ? { size: it.size } : {}), ...(colour ? { colour } : {}), ...(from ? { tookColours: from } : {}) });
        it.returned = was + l.q;
        it.took = took - give;
        if (typeof it.sold === "number") it.sold = sold - unsold;
        /* a line with no colour: what each colour still holds of it, in the order takeStock gives them back */
        if (from) {
          let rest = give;
          const kept: Record<string, number> = {};
          for (const [cid, n] of Object.entries(from)) {
            const g = Math.min(n, rest);
            rest -= g;
            if (n - g > 0) kept[cid] = n - g;
          }
          it.tookColours = kept;
        }
      }
      if (back.length) {
        const products = parsed(await savedValue(c, accountId, "seen-products", "hold"));
        if (Array.isArray(products)) {
          notBack = stockNotBack(products, back).map((x) => ({ name: x.name, qty: x.took, ...(x.size ? { size: x.size } : {}), ...(x.colour ? { colour: { ar: x.colour.ar, en: x.colour.en } } : {}) }));
          const after = takeStock(products, back, { online: true });
          const ids = new Set(back.map((x) => productId(x.id)).filter((n): n is number => n !== null));
          await changeValue(c, accountId, "seen-products", JSON.stringify(after));
          await noteStockMoves(c, accountId, stockMoves(products, after, ids), "refund", { orderNo: o.orderNo, storeOrderId: o.storeOrderId });
          moved = true;
        }
      }
      await c.query(`UPDATE store_orders SET items = $3, updated_at = now() WHERE id = $1 AND account_id = $2`, [o.storeOrderId, accountId, JSON.stringify(plainDeep(items))]);
    }
    await c.query(`UPDATE order_returns SET status = 'received', lines = $2, received_at = now(), updated_at = now() WHERE id = $1`, [id, JSON.stringify(next)]);
    /* his products changed (store/values.ts bumpRev) */
    if (moved) await bumpRev(c, accountId);
    return { result: "ok", moved, ...(notBack.length ? { notBack } : {}) };
  });
}

/** «أعدت المبلغ»: he gave `amount` (JOD) back by `pay` himself */
export async function refundReturn(accountId: string, id: string, body: Record<string, unknown>): Promise<StepResult> {
  const pay = returnPay(body.pay);
  const amount = typeof body.amount === "number" && Number.isFinite(body.amount) && body.amount >= 0 ? roundFils(body.amount) : null;
  if (!pay || amount === null) return { result: "invalid" };
  const done = await step(accountId, id, ["received"], async (c, r, o) => {
    if (o.delivered === null) return { result: "not-delivered" };
    if (saleState(o.order as CountedOrder) !== "sale") return { result: "unpaid" };
    if (amount > returnMost(o.order, o.parts)) return { result: "amount" };
    const lines = cleanReturnLines(r.lines) ?? [];
    const parts = returnPart(o.order, o.parts, lines, amount);
    const left = piecesLeft(o.order.items ?? [], [...o.parts.map((p) => p.lines), lines]);
    const full = !left.some((n) => n > 0);
    const refund = await notePartRefund(c, { accountId, orderNo: o.orderNo, storeOrderId: o.storeOrderId, actor: "merchant", amount, lines: parts });
    await c.query(`UPDATE order_returns SET status = 'refunded', amount = $2, pay = $3, full_return = $4, refund_id = $5, refunded_at = now(), updated_at = now() WHERE id = $1`, [id, amount, pay, full, refund]);
    /* the order's last piece: it is refunded now, its coupon's use and next-order code going with it as with any refund */
    if (full && o.storeOrderId) {
      const was: StatusWas = { status: "" };
      const s = await changeStatusIn(c, accountId, o.storeOrderId, "refunded", { alerts: [], was, byReturn: true });
      if (s.result !== "ok") throw new Error(`the returned order could not become refunded (${s.result})`);
      if (was.uses || s.moved) await bumpRev(c, accountId);
    } else if (full) await refundOwnOrder(c, accountId, o.orderNo);
    return { result: "ok", full };
  });
  if (done.result === "ok") {
    returnMailSoon(accountId, id, "refunded");
    /* an order he added himself is counted in the shop's row (server/shops.ts): less what he gave back now */
    if (done.ret.source === "hand") await syncShopLocked(accountId).catch((e) => console.error("[shops] sync", accountId, e));
  }
  return done;
}

/* ---------------- the customer's emails ---------------- */

const RETURN_MAILS_A_DAY = 200;

/** Tells the customer of a request's step, in the language of his order, from the store. Never waits and never throws: call it
    once the step is committed. Nothing goes for an order with no email (or one the merchant added himself). */
function returnMailSoon(accountId: string, id: string, kind: ReturnMail["kind"]): void {
  void returnMail(accountId, id, kind).catch((e) => console.error(`[returns] the "${kind}" email could not be sent:`, (e as Error)?.message ?? e));
}
async function returnMail(accountId: string, id: string, kind: ReturnMail["kind"]): Promise<void> {
  if (!emailOn()) return;
  const pool = await db();
  const { rows } = await pool.query(`SELECT store_order_id, lines, refuse_reason, amount, pay FROM order_returns WHERE id = $1 AND account_id = $2`, [id, accountId]);
  const r = rows[0];
  const shop = r?.store_order_id ? await shopOf(pool, accountId) : null;
  if (!r || !shop || shop.status === "suspended") return;
  const o = await orderForEmail(pool, accountId, { id: String(r.store_order_id) }, shop.store, "customer");
  if (!o?.email) return;
  const back = reserveTry(`return-mail:${accountId}`, RETURN_MAILS_A_DAY, 24 * 60);
  if (!back) return void console.warn(`[returns] store ${accountId} reached its ${RETURN_MAILS_A_DAY} return emails for the day`);
  const lang = langOr(o.lang);
  const lines = cleanReturnLines(r.lines) ?? [];
  const w = returnEmail(lang, { kind, order: o, lines, reason: r.refuse_reason ? plainText(String(r.refuse_reason)) : "", amount: r.amount == null ? null : Number(r.amount), pay: returnPay(r.pay) });
  try {
    await sendEmail({ to: o.email, lang, subject: w.subject, heading: w.heading, text: w.text, receipt: w.receipt, sender: shop.store, contact: storeHome(shop.slug), button: { label: w.button, url: storeHome(shop.slug) }, foot: { lang, text: w.foot } });
  } catch (e) {
    back();
    throw e;
  }
}

/** How long the link given after the emailed code works: enough to send a request */
export const CODE_LINK_MS = 2 * 60 * 60_000;
/** What a return page's emailed codes are for (server/emailVerify.ts) */
export const returnRef = (orderId: string) => `rt:${orderId}`;
