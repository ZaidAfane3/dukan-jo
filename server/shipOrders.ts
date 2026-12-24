import { STAFF_TEXT } from "@/components/limits";
import type { NextRequest } from "next/server";
import { cleanLine, visibleLength } from "@/components/safe";
import { seal } from "./crypto";
import { db } from "./db";
import { foldLike, foldSql } from "./foldSql";
import { latin } from "@/components/digits";
import { orderNoticeSoon } from "./orderNotices";
import { giveNextCode } from "./nextOrderCodes";
import { invoiceEmailSoon } from "./invoiceEmails";
import { emailNotice, emailStockNotices, notify } from "./notify";
import { audit, type Staff } from "./staff";
import { holdsStockAfter, lineColour, type LineColour } from "@/components/safeOrder";
import { archiveSet, deliveredSet, holdsStockNow, levelOf, moveOrderStock, paidSet, shopLock, type ShipState } from "./storeOrders";
import { noteOrderChange, noteStatusMove } from "./reportData";
import { SHIP_LEVELS, type ShipLevel } from "@/components/diwan/platformSettings";
import type { StockAlert } from "./stockAlerts";
import { bumpRev } from "./store/values";

/* Diwan > Bastah Ship > Orders: the store orders Bastah Ship takes to the customer (store_orders.ship_by = 'dukkan',
   set when the order is placed, server/storeOrders.ts). Unlike the rest of Diwan, these show the customer's name,
   phone and address and what was bought, because Bastah's couriers need them to pick the order up at the store and
   deliver it; only staff with "ship.orders" (owners) can open them. Staff mark each one delivered or not delivered
   (with the reason): the merchant sees it on his order and in his bell, and a delivered order is delivered on his
   Orders page too. Every mark is written to the activity log. */

export type ShipTab = "waiting" | "delivered" | "failed" | "cancelled" | "all";
const TABS: ShipTab[] = ["waiting", "delivered", "failed", "cancelled", "all"];
export const isShipTab = (v: unknown): v is ShipTab => typeof v === "string" && (TABS as string[]).includes(v);

/* an order the merchant cancelled or refunded is not taken to anyone */
const STOPPED = `o.status IN ('cancelled', 'refunded')`;
const TAB_SQL: Record<ShipTab, string> = {
  waiting: `o.ship_state = 'waiting' AND NOT ${STOPPED}`,
  delivered: `o.ship_state = 'delivered'`,
  failed: `o.ship_state = 'failed'`,
  cancelled: `o.ship_state = 'waiting' AND ${STOPPED}`,
  all: `TRUE`,
};

const PAGE = 50;

/* The speed filter (one speed, or every one) and the order the list comes in: newest first, or fastest first (same day,
   then express, then standard, each newest first) so the couriers see what must go out today on top. An order from
   before speeds (ship_level NULL) is standard. */
export type ShipSpeedFilter = ShipLevel | "all";
export const isSpeedFilter = (v: unknown): v is ShipSpeedFilter => v === "all" || SHIP_LEVELS.includes(v as ShipLevel);
const LEVEL_SQL = `COALESCE(o.ship_level, 'standard')`;
const RANK_SQL = `(CASE ${LEVEL_SQL} WHEN 'sameDay' THEN 0 WHEN 'express' THEN 1 ELSE 2 END)`;

export type ShipOrder = {
  id: string;
  number: number;
  createdAt: string;
  status: string;
  ship: { state: ShipState; note: string | null; at: string | null; by: string | null };
  /* courierNote: the merchant's standing note for the courier at pickup (Delivery options), "" when none */
  store: { id: string; name: string; slug: string | null; phone: string; pickupCity: string; pickupAddress: string; courierNote: string };
  /* note: the customer's note to the store; deliveryNote: his note for the courier, typed at checkout */
  customer: { name: string; phone: string | null; email: string | null; city: string | null; address: string | null; note: string | null; deliveryNote: string | null };
  items: { name: string; qty: number; size?: string; /* the colour chosen: its names */ colour?: { ar: string; en: string } }[];
  total: number;
  delivery: number;
  pay: "cliq" | "cash" | "card";
  payment: "test" | "unpaid" | "paid";
  /* the speed it is delivered at */
  level: ShipLevel;
};

/* the search: a store's name or link, or an order number */
function searchSql(q: string, params: unknown[]): string {
  const text = q.trim().slice(0, 80);
  if (!text) return "";
  params.push(foldLike(text));
  const like = `$${params.length}`;
  const parts = [`${foldSql("s.name")} LIKE ${like}`, `s.slug LIKE ${like}`];
  const no = latin(text);
  if (/^#?\d{1,9}$/.test(no)) {
    params.push(Number(no.replace("#", "")));
    parts.push(`o.number = $${params.length}`);
  }
  return ` AND (${parts.join(" OR ")})`;
}

/** One batch of the orders in a tab, newest first (or fastest first: `fastest`); `before`: the `next` of the batch
    before. `speed`: only orders at that speed. With every tab's count (for the same search and speed). The private
    details come opened (db() opens them). */
export async function listShipOrders(tab: ShipTab, q: string, before: string | null, speed: ShipSpeedFilter = "all", fastest = false) {
  const pool = await db();
  const params: unknown[] = [];
  const search = searchSql(q, params);
  if (speed !== "all") params.push(speed);
  const from = `FROM store_orders o JOIN shops s ON s.account_id = o.account_id`;
  const where = `WHERE o.ship_by = 'dukkan'${search}${speed !== "all" ? ` AND ${LEVEL_SQL} = $${params.length}` : ""}`;
  /* the batch after: older than the last order (newest first), or, fastest first, after its speed and order ("rank.id") */
  const cursor = before && (fastest ? /^[0-2]\.\d{1,18}$/ : /^\d{1,18}$/).test(before) ? before : null;
  /* the id part stays a string: a bigint id past 2^53 would lose digits as a JS number */
  const listParams = [...params, ...(cursor ? (fastest ? cursor.split(".").map((v, i) => (i ? v : Number(v))) : [cursor]) : [])];
  const after = !cursor ? "" : fastest ? ` AND (${RANK_SQL} > $${listParams.length - 1} OR (${RANK_SQL} = $${listParams.length - 1} AND o.id < $${listParams.length}))` : ` AND o.id < $${listParams.length}`;
  const [rows, counts] = await Promise.all([
    pool.query(
      `SELECT o.id, o.number, o.created_at, o.status, o.items, o.delivery_fee, o.total, o.payment_method, o.payment_status,
              o.customer_name, o.customer_phone, o.customer_email, o.city, o.address, o.notes, o.delivery_note,
              o.ship_state, o.ship_note, o.ship_at, o.ship_level, ${RANK_SQL} AS rank, st.name AS ship_by_name,
              s.account_id AS shop_id, s.name AS shop_name, s.slug, s.phone AS shop_phone, s.pickup_city, s.pickup_address, s.courier_note
         ${from} LEFT JOIN staff st ON st.id = o.ship_staff ${where} AND ${TAB_SQL[tab]}${after}
        ORDER BY ${fastest ? `${RANK_SQL}, ` : ""}o.id DESC LIMIT ${PAGE + 1}`,
      listParams,
    ),
    pool.query(
      `SELECT ${TABS.map((t) => `count(*) FILTER (WHERE ${TAB_SQL[t]})::int AS ${t}`).join(", ")} ${from} ${where}`,
      params,
    ),
  ]);
  const more = rows.rows.length > PAGE;
  const page = rows.rows.slice(0, PAGE);
  const c = counts.rows[0] as Record<ShipTab, number>;
  return {
    rows: page.map(shipRow),
    next: more ? (fastest ? `${page[page.length - 1].rank}.${page[page.length - 1].id}` : String(page[page.length - 1].id)) : null,
    total: c[tab],
    counts: c,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function shipRow(r: Record<string, any>): ShipOrder {
  const text = (v: unknown) => (v == null || v === "" ? null : String(v));
  const items = (Array.isArray(r.items) ? r.items : []).map((it: Record<string, unknown>) => ({
    name: String(it.name ?? ""),
    qty: Number(it.qty) || 0,
    ...(typeof it.size === "string" && it.size ? { size: it.size } : {}),
    ...(lineColour(it.colour) ? { colour: { ar: (lineColour(it.colour) as LineColour).ar, en: (lineColour(it.colour) as LineColour).en } } : {}),
  }));
  return {
    id: String(r.id),
    number: Number(r.number),
    createdAt: new Date(r.created_at).toISOString(),
    status: String(r.status),
    ship: {
      state: (["waiting", "delivered", "failed"].includes(r.ship_state) ? r.ship_state : "waiting") as ShipState,
      note: r.ship_state === "failed" ? text(r.ship_note) : null,
      at: r.ship_at ? new Date(r.ship_at).toISOString() : null,
      by: text(r.ship_by_name),
    },
    store: {
      id: String(r.shop_id),
      name: String(r.shop_name ?? ""),
      slug: text(r.slug),
      phone: String(r.shop_phone ?? ""),
      pickupCity: String(r.pickup_city ?? ""),
      pickupAddress: String(r.pickup_address ?? ""),
      courierNote: String(r.courier_note ?? ""),
    },
    customer: { name: String(r.customer_name ?? ""), phone: text(r.customer_phone), email: text(r.customer_email), city: text(r.city), address: text(r.address), note: text(r.notes), deliveryNote: text(r.delivery_note) },
    items,
    total: Number(r.total),
    delivery: Number(r.delivery_fee),
    pay: r.payment_method,
    payment: r.payment_status === "paid" ? "paid" : r.payment_status === "unpaid" ? "unpaid" : "test",
    level: levelOf(r.ship_level),
  };
}


/** Marks one Bastah Ship order: "delivered" (the merchant's order becomes delivered too), "failed" (not delivered:
    `note` says why, 1 to 300 letters) or "waiting" (undoes a mark: a delivered order goes back to shipping). An order
    the merchant cancelled or refunded is not marked. The
    merchant's bell hears of a delivered or failed one, once. `was`: the mark the page showed; "changed" when another staff
    member marked it since (the same mark sent again is ok). */
export async function markShipOrder(req: NextRequest, me: Staff, id: string, body: Record<string, unknown>): Promise<"ok" | "none" | "invalid" | "cancelled" | "return-open" | "changed"> {
  if (!/^\d{1,18}$/.test(id)) return "none";
  const state = body.state;
  if (state !== "delivered" && state !== "failed" && state !== "waiting") return "invalid";
  const note = state === "failed" ? cleanLine(typeof body.note === "string" ? body.note : "", STAFF_TEXT.shipNote) : "";
  if (state === "failed" && visibleLength(note) < 1) return "invalid";

  const c = await (await db()).connect();
  let done: { account: string; number: number; from: string } | null = null;
  let alerts: StockAlert[] = [];
  try {
    await c.query("BEGIN");
    /* the shop's order lock first, as the merchant's status changes take it (a delivery may take the order's stock) */
    const shop = await c.query(`SELECT account_id FROM store_orders WHERE id = $1 AND ship_by = 'dukkan'`, [id]);
    if (shop.rows[0]) await shopLock(c, String(shop.rows[0].account_id));
    const { rows } = await c.query(`SELECT account_id, number, status, ship_state, ship_note, items, total, payment_method, payment_status, stock_taken FROM store_orders WHERE id = $1 AND ship_by = 'dukkan' FOR UPDATE`, [id]);
    const o = rows[0] as { account_id: string; number: number; status: string; ship_state: string; ship_note: string | null; items: unknown; total: string; payment_method: string; payment_status: string; stock_taken: boolean } | undefined;
    if (!o) {
      await c.query("ROLLBACK");
      return "none";
    }
    if (o.status === "cancelled" || o.status === "refunded") {
      await c.query("ROLLBACK");
      return "cancelled";
    }
    if (body.was !== undefined && body.was !== o.ship_state && o.ship_state !== state) {
      await c.query("ROLLBACK");
      return "changed";
    }
    /* the same reason sent again (its first answer was lost) tells him nothing new */
    const failedNow = state === "failed" && !(o.ship_state === "failed" && o.ship_note === note);
    /* the merchant's own status follows: delivered when Bastah delivered it; back to shipping when a delivery Bastah had
       marked is undone or changed to "not delivered" (so a cash order no longer reads as paid either: paidSet) */
    const status = state === "delivered" ? "delivered" : o.ship_state === "delivered" && o.status === "delivered" ? "shipping" : o.status;
    /* its products came back through a return and the money is not given back yet (server/returns.ts): the delivery can't be
       undone now, or that return could never be finished */
    if (o.status === "delivered" && status !== "delivered") {
      const back = await c.query(`SELECT 1 FROM order_returns WHERE store_order_id = $1 AND status = 'received' LIMIT 1`, [id]);
      if (back.rows.length) {
        await c.query("ROLLBACK");
        return "return-open";
      }
    }
    /* a cash order the merchant never confirmed takes its stock once Bastah delivered it (safeOrder holdsStockAfter; a
       mark never gives stock back). A card or CliQ order whose payment he has not marked received yet takes it too: the
       pieces left with the courier (nothing is marked paid: "Payment received" on his Orders page then takes nothing
       again). It was delivered, so this is never refused: each line takes what there is, never below 0, and a cancel
       gives back exactly that. */
    const held = holdsStockNow(o);
    const holds = holdsStockAfter({ pay: o.payment_method, paid: o.payment_method !== "cash" && o.payment_status === "paid" }, held, o.status, status) || held || status === "delivered";
    let items: string | null = null;
    if (holds && !held) {
      const m = await moveOrderStock(c, String(o.account_id), o.items, true, false, { orderNo: Number(o.number), storeOrderId: id, status });
      if (m.ok) {
        items = m.items;
        /* a product it took down to its low-stock number or to none: emailed to the merchant after the COMMIT */
        alerts = m.alerts;
      }
    }
    const up = await c.query(
      `UPDATE store_orders SET ship_state = $2, ship_note = $3, ship_at = $4, ship_staff = $5, status = $6, ${paidSet("$6")}, ${deliveredSet("$6")}, ${archiveSet("$6")}, stock_taken = $7${items !== null ? ", items = $8" : ""}, updated_at = now() WHERE id = $1 RETURNING payment_status`,
      [id, state, state === "failed" ? seal(note) : null, state === "waiting" ? null : new Date(), state === "waiting" ? null : me.id, status, holds, ...(items !== null ? [items] : [])],
    );
    /* the order's status history, and a cash order's payment that came or went with delivered (server/reportData.ts) */
    const ref = { accountId: o.account_id, orderNo: Number(o.number), storeOrderId: id, actor: "courier" as const };
    await noteStatusMove(c, { ...ref, from: o.status, to: status, total: Number(o.total) });
    await noteOrderChange(c, { ...ref, field: "payment", from: o.payment_status, to: String(up.rows[0]?.payment_status ?? o.payment_status) });
    /* delivered: the customer's code for his next order is made now, once (server/nextOrderCodes.ts); it works at once,
       and its own email goes within the hour (server/nextCodeEmails.ts) */
    if (status === "delivered") await giveNextCode(c, String(o.account_id), id);
    if (state === "delivered" && o.ship_state !== "delivered") await notify(o.account_id, "shipDelivered", { number: o.number }, c);
    if (failedNow) await notify(o.account_id, "shipFailed", { number: o.number, note }, c);
    /* his products changed: the number of it last (store/values.ts bumpRev) */
    if (items !== null) await bumpRev(c, String(o.account_id));
    await c.query("COMMIT");
    if (failedNow) emailNotice(o.account_id, "shipFailed", { number: o.number, note });
    emailStockNotices(o.account_id, alerts);
    /* Bastah delivered it: the customer's "delivered" email (server/orderNotices.ts), as when the merchant marks it */
    if (status === "delivered" && o.status !== "delivered") orderNoticeSoon(o.account_id, id, status);
    /* and his invoice, when the store sends it at delivery or an earlier stage this jump passed (server/invoiceEmails.ts) */
    if (status === "delivered" && o.status !== "delivered") invoiceEmailSoon(o.account_id, id, status);
    done = { account: o.account_id, number: Number(o.number), from: o.ship_state };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  await audit(req, me.id, "ship.order.mark", { type: "store_order", id }, state === "failed" ? note : null, { shop: done.account, number: done.number, from: done.from, to: state });
  return "ok";
}
