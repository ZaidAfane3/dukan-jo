import type { PoolClient, QueryResultRow } from "pg";
import { STATUS_KEYS } from "@/components/ordersContent";
import { cleanInvoice } from "@/components/records";
import { handOrderMoves, stockLeaves, stockMoves, taxRegistered, type StockMove } from "@/components/reportFacts";
import { cleanOrder, type Order } from "@/components/records";
import { sizeName } from "@/components/safeOrder";
import { isRemoved, rowsOf } from "@/components/store/kinds";
import { factsOf, type HistoryRow, type RefundRow } from "@/components/orderHistory";
import { cleanPartLines, type OrderFacts, type PartLine } from "@/components/orderFacts";
import type { CountedOrder } from "@/components/storeNumbers";
import type { StatusKey as StoreStatus } from "@/components/ordersContent";
import type { SalesTax } from "@/components/diwan/platformSettings";
import { plainText } from "./crypto";
import { markedAt, type MarkBook } from "@/components/closedMonths";
import { bookOf } from "./closedMarks";
import { savedValue, savedValues } from "./store/values";
import { roundFils } from "@/components/moneyText";

/* What the reports need, written when it happens (owner's report rebuild, step 1, 19 Dec 2026; the tables:
   server/schema.ts order_status_history, order_refunds, stock_history; the rules: components/reportFacts.ts). Each
   writer runs inside the transaction of the change it records, so the record is kept exactly when the change is.

   Every place that changes an order's status or payment writes here:
   - server/storeOrders.ts placeStoreOrder (the order made: by the customer), setStoreOrderStatus (the merchant's Orders
     page), confirmStoreOrderPayment (his "Payment received");
   - server/shipOrders.ts markShipOrder (Bastah Ship's courier marks, from Diwan);
   - app/api/store PUT (noteMerchantSave): his own orders (added by hand or from his store preview), whose status his
     browser changes and saves with his list.
   And every place that changes a counted stock: server/storeOrders.ts moveOrderStock (store orders taking or giving back
   their stock), the same save (his edits of his products, and what his own orders moved in his browser) and
   server/instagram.ts (products imported). */

type Q = Pick<PoolClient, "query">;

export type Actor = "merchant" | "system" | "courier" | "customer";
export type OrderRef = { accountId: string | number; orderNo: number; storeOrderId?: string | number | null };

/** One change of an order's status (`field` "status") or of a store order's payment ("payment"). `from` null: the order
    was made. Nothing is written when nothing changed. */
export async function noteOrderChange(c: Q, o: OrderRef & { field?: "status" | "payment"; from: string | null; to: string; actor: Actor }): Promise<void> {
  if (o.from === o.to) return;
  await c.query(
    `INSERT INTO order_status_history (account_id, order_no, store_order_id, source, field, from_value, to_value, actor) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [o.accountId, o.orderNo, o.storeOrderId ?? null, o.storeOrderId ? "store" : "hand", o.field ?? "status", o.from, o.to, o.actor],
  );
}

/** The money of an order's products that came back (server/returns.ts), in the transaction that gives it back: one refund
    row naming its lines. Gives the row's id. */
export async function notePartRefund(c: Q, o: OrderRef & { actor: Actor; amount: number; lines: PartLine[] }): Promise<string> {
  const { rows } = await c.query(
    `INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, lines, actor) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [o.accountId, o.orderNo, o.storeOrderId ?? null, o.storeOrderId ? "store" : "hand", roundFils(o.amount), JSON.stringify(o.lines), o.actor],
  );
  return String(rows[0].id);
}

/** An order's status change with its refund: becoming refunded writes one refund of what is left of its `total` after its
    returns (none when every piece came back through them); leaving refunded marks that refund undone, never a return's:
    those products really came back. Its open return request closes when it leaves delivered (one whose products already
    came back only when it is cancelled or refunded). Plus the status change itself. */
export async function noteStatusMove(c: Q, o: OrderRef & { from: string | null; to: string; actor: Actor; total: number }): Promise<void> {
  if (o.from === o.to) return;
  await noteOrderChange(c, { ...o, field: "status" });
  const src = o.storeOrderId ? "store" : "hand";
  if (o.to !== "delivered") {
    await c.query(
      `UPDATE order_returns SET status = 'closed', updated_at = now() WHERE account_id = $1 AND order_no = $2 AND source = $3 AND status = ANY($4::text[])`,
      [o.accountId, o.orderNo, src, o.to === "cancelled" || o.to === "refunded" ? ["requested", "accepted", "received"] : ["requested", "accepted"]],
    );
  }
  if (o.to === "refunded") {
    const back = await c.query(
      `SELECT COALESCE((SELECT sum(amount) FROM order_refunds WHERE account_id = $1 AND order_no = $2 AND source = $3 AND lines IS NOT NULL AND undone_at IS NULL), 0) AS n,
              EXISTS (SELECT 1 FROM order_returns WHERE account_id = $1 AND order_no = $2 AND source = $3 AND status = 'refunded' AND full_return) AS all_back`,
      [o.accountId, o.orderNo, src],
    );
    if (back.rows[0]?.all_back === true) return;
    await c.query(
      `INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, actor) VALUES ($1, $2, $3, $4, $5, $6)`,
      [o.accountId, o.orderNo, o.storeOrderId ?? null, o.storeOrderId ? "store" : "hand", roundFils(Math.max(0, o.total - Number(back.rows[0]?.n ?? 0))), o.actor],
    );
  } else if (o.from === "refunded") {
    await c.query(
      `UPDATE order_refunds SET undone_at = now() WHERE account_id = $1 AND order_no = $2 AND source = $3 AND lines IS NULL AND undone_at IS NULL`,
      [o.accountId, o.orderNo, src],
    );
  }
}

export type StockReason = "sale" | "cancel" | "refund" | "back" | "edit" | "new" | "import";

/** The stock moves found between two copies of the products, kept with their reason (a move that added a product, size
    or colour is kept as "new" when the reason is "edit"), and the order that made them (none for his own saves) */
export async function noteStockMoves(c: Q, accountId: string | number, moves: StockMove[], reason: StockReason, order?: { orderNo: number; storeOrderId?: string | number | null }): Promise<void> {
  if (!moves.length) return;
  await c.query(
    `INSERT INTO stock_history (account_id, product_id, size, colour, change, stock_after, reason, order_no, store_order_id, from_unlimited)
     SELECT $1, t.p, t.s, t.c, t.d, t.a, t.r, $2, $3, t.u FROM unnest($4::bigint[], $5::text[], $6::text[], $7::int[], $8::int[], $9::text[], $10::boolean[]) AS t(p, s, c, d, a, r, u)`,
    [
      accountId,
      order?.orderNo ?? null,
      order?.storeOrderId ?? null,
      moves.map((m) => m.productId),
      /* size names are the merchant's words, kept unsealed like an order's lines */
      moves.map((m) => plainText(m.size)),
      moves.map((m) => m.colour),
      moves.map((m) => m.change),
      moves.map((m) => m.after),
      moves.map((m) => (reason === "edit" && m.added ? "new" : reason)),
      /* it was unlimited before this change (stockAt: its stock then was "No limit") */
      moves.map((m) => m.fromUnlimited === true),
    ],
  );
}

/** The reason a store order's stock moved, from the status it moved to: taken, or given back by a cancel, a refund or
    a move back to waiting */
export const stockReasonFor = (take: boolean, status: string): StockReason => (take ? "sale" : status === "refunded" ? "refund" : status === "cancelled" ? "cancel" : "back");

const parse = (v: unknown): unknown => {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
};

/** A merchant's save (app/api/store PUT), inside its transaction and before it is written: the status changes of his own
    orders and the stock changes of his products, found against what the server has now (read here, in the same
    transaction, under the shop's lock the save already holds). `set`: the keys and values the save keeps, as it will
    write them. */
export async function noteMerchantSave(c: Q, accountId: string | number, set: readonly (readonly [string, unknown])[]): Promise<void> {
  const orders = set.find(([k]) => k === "seen-orders");
  const products = set.find(([k]) => k === "seen-products");
  if (!orders && !products) return;
  const keys = [...(orders ? ["seen-orders"] : []), ...(products ? ["seen-products"] : [])];
  const stored = await savedValues(c, accountId, keys);
  if (orders) {
    for (const m of handOrderMoves(parse(stored.get("seen-orders")), parse(orders[1]), STATUS_KEYS)) {
      await noteStatusMove(c, { accountId, orderNo: m.orderNo, from: m.from, to: m.to, actor: "merchant", total: m.total });
    }
  }
  if (products) {
    /* a first save of his products (nothing kept yet) counts every product as new */
    await noteStockMoves(c, accountId, stockMoves(parse(stored.get("seen-products")) ?? [], parse(products[1]) ?? []), "edit");
  }
}

/** The store's sales tax rates for its order lines now: Diwan's rates when the store is registered for sales tax (its
    invoice settings, `invoice`: the saved INVOICE_KEY value), else null (it keeps no rate) */
export function storeTax(invoice: unknown, tax: SalesTax): SalesTax | null {
  return taxRegistered(cleanInvoice(typeof invoice === "string" ? parse(invoice) : invoice)) ? tax : null;
}

/* ---------------- reading it back ---------------- */

/** SQL: the return `r` (order_returns) brought back the last piece of an order he added himself, and he has not changed
    that order's status since. Such an order is refunded, but it lives in his browser's list, which learns it only from
    the refund's answer: one lost on the way is put right from this (components/handRefunds.ts). */
export const handAllBackSql = (r: string) =>
  `(${r}.source = 'hand' AND ${r}.status = 'refunded' AND ${r}.full_return AND NOT EXISTS (SELECT 1 FROM order_status_history h WHERE h.account_id = ${r}.account_id AND h.order_no = ${r}.order_no AND h.source = 'hand' AND h.field = 'status' AND h.changed_at > ${r}.refunded_at))`;

/* a row of order_status_history and one of order_refunds, as factsOf reads them. `at`: the moment each one counts at */
const historyRow = (r: QueryResultRow, at: number): HistoryRow => ({ field: r.field === "payment" ? "payment" : "status", from: r.from_value == null ? null : String(r.from_value), to: String(r.to_value), at });
const refundRow = (r: QueryResultRow, at: number, undoneAt: number | null): RefundRow => ({ amount: roundFils(Number(r.amount)), at, undoneAt, ...(r.lines ? { lines: cleanPartLines(r.lines) ?? [] } : {}) });
const timeOf = (v: unknown) => new Date(v as string).getTime();

/** The facts of one order he keeps himself, through a change's own connection (server/store/ownOrders.ts: was it ever a
    sale?). Its moments are the database's own, not moved by the closed months. */
export async function handOrderFacts(c: Q, accountId: string | number, o: Order): Promise<OrderFacts> {
  const mine = [accountId, o.id];
  const hist = await c.query(`SELECT field, from_value, to_value, changed_at FROM order_status_history WHERE account_id = $1 AND source = 'hand' AND order_no = $2 ORDER BY id`, mine);
  const refunds = await c.query(`SELECT amount, lines, refunded_at, undone_at FROM order_refunds WHERE account_id = $1 AND source = 'hand' AND order_no = $2 ORDER BY id`, mine);
  return factsOf(
    o as CountedOrder,
    hist.rows.map((r) => historyRow(r, timeOf(r.changed_at))),
    refunds.rows.map((r) => refundRow(r, timeOf(r.refunded_at), r.undone_at ? timeOf(r.undone_at) : null)),
    false,
  );
}

/** Each order's facts from its status history and refunds (components/orderHistory.ts factsOf), for the merchant's
    pages (GET /api/orders?all=1): his store orders by their server id, and the orders he keeps himself (store_data
    "seen-orders", read here as his last save has them) by their number. An order taken out of his list (deleted) is not
    read: its rows stay in the history but belong to no order any page shows.
    Each ?all=1 page reads only the history and refunds of its own store orders (`store`), and those of the orders he
    keeps himself (with the seen-orders list) only when `hand` is true (the first page, the only one that sends them), so
    a store read in many pages reads each row once, never the whole account's history once per page (R32). */
export async function orderFactsFor(c: Q, accountId: string | number, store: readonly { serverId: string; status: StoreStatus; pay?: CountedOrder["pay"]; payment?: CountedOrder["payment"]; created?: number }[], hand = true, book?: MarkBook | null): Promise<{ store: Map<string, OrderFacts>; hand: Map<number, OrderFacts> }> {
  const out = { store: new Map<string, OrderFacts>(), hand: new Map<number, OrderFacts>() };
  if (!hand && !store.length) return out;
  const ids = store.map((o) => o.serverId);
  /* this page's store orders, and with the first page his own orders too (server/schema.ts: by store_order_id, indexed) */
  const which = `account_id = $1 AND (${hand ? "source = 'hand' OR " : ""}(source = 'store' AND store_order_id = ANY($2::bigint[])))`;
  const [hist, refunds, saved, marks, back] = await Promise.all([
    c.query(`SELECT id, order_no, store_order_id, source, field, from_value, to_value, changed_at FROM order_status_history WHERE ${which} ORDER BY id`, [accountId, ids]),
    c.query(`SELECT id, order_no, store_order_id, source, amount, lines, refunded_at, undone_at FROM order_refunds WHERE ${which} ORDER BY id`, [accountId, ids]),
    hand ? savedValue(c, accountId, "seen-orders") : Promise.resolve(null),
    bookOf(accountId, c as never, book),
    hand ? c.query(`SELECT r.order_no FROM order_returns r WHERE r.account_id = $1 AND ${handAllBackSql("r")}`, [accountId]) : Promise.resolve({ rows: [] as { order_no: number }[] }),
  ]);
  const allBack = new Set(back.rows.map((r) => Number(r.order_no)));
  /* each change at the moment the closed months' watermarks count it (components/closedMonths.ts markedAt): one a
     closed month did not see (written just before its end, committed after it closed) counts in a later month */
  const at = (kind: "h" | "r" | "u", id: unknown, v: unknown) => markedAt(marks, kind, Number(id), timeOf(v));
  const keyOf = (r: { source: string; store_order_id: unknown; order_no: unknown }) => (r.source === "store" ? `s:${String(r.store_order_id)}` : `h:${Number(r.order_no)}`);
  const rowsBy = new Map<string, HistoryRow[]>();
  for (const r of hist.rows) {
    const k = keyOf(r);
    const list = rowsBy.get(k) ?? [];
    list.push(historyRow(r, at("h", r.id, r.changed_at)));
    rowsBy.set(k, list);
  }
  const refundsBy = new Map<string, RefundRow[]>();
  for (const r of refunds.rows) {
    const k = keyOf(r);
    const list = refundsBy.get(k) ?? [];
    list.push(refundRow(r, at("r", r.id, r.refunded_at), r.undone_at ? at("u", r.id, r.undone_at) : null));
    refundsBy.set(k, list);
  }
  for (const o of store) {
    const k = `s:${o.serverId}`;
    if (!rowsBy.has(k) && !refundsBy.has(k)) continue;
    const f = factsOf({ status: o.status, channel: 1, pay: o.pay, payment: o.payment, created: o.created }, rowsBy.get(k) ?? [], refundsBy.get(k) ?? [], true);
    if (Object.keys(f).length) out.store.set(o.serverId, f);
  }
  if (!hand) return out;
  const list = parse(saved);
  for (const x of Array.isArray(list) ? list : []) {
    const o = x && typeof x === "object" ? cleanOrder(x as Record<string, unknown>) : null;
    if (!o || out.hand.has(o.id)) continue;
    const k = `h:${o.id}`;
    if (!rowsBy.has(k) && !refundsBy.has(k)) continue;
    const f = factsOf(o as CountedOrder, rowsBy.get(k) ?? [], refundsBy.get(k) ?? [], false);
    if (allBack.has(o.id)) f.allBack = true;
    if (Object.keys(f).length) out.hand.set(o.id, f);
  }
  return out;
}

/** The stock of each of his products as it was at a moment (`at`, ms), from the stock history: each counted stock (a
    product, or each of its sizes / colours) is the last count kept before then; one whose first change came after it
    was what that change started from (0 for one added then, null for one that was unlimited before it: the row's
    from_unlimited mark; an older row without the mark counts that as 0); one never changed is as it is now. A product is the sum of
    its counts; null: unlimited ("No limit"). Only the products he has now (the Inventory file lists those). */
export async function stockAt(c: Q, accountId: string | number, at: number): Promise<Record<number, number | null>> {
  const when = new Date(at);
  const [before, after, saved] = await Promise.all([
    c.query(
      `SELECT DISTINCT ON (product_id, size, colour) id, product_id, size, colour, stock_after FROM stock_history
        WHERE account_id = $1 AND changed_at < $2 ORDER BY product_id, size, colour, id DESC`,
      [accountId, when],
    ),
    c.query(
      `SELECT DISTINCT ON (product_id, size, colour) id, product_id, size, colour, stock_after, change, reason, from_unlimited FROM stock_history
        WHERE account_id = $1 AND changed_at >= $2 ORDER BY product_id, size, colour, id ASC`,
      [accountId, when],
    ),
    savedValue(c, accountId, "seen-products"),
  ]);
  /* a size by its name as it is kept now (safeOrder sizeName): a row from before names were cleaned is the same size */
  const key = (p: unknown, s: unknown, col: unknown) => `${Number(p)}|${sizeName(s)}|${String(col ?? "")}`;
  /* one row a size, the one read last holding: the earliest change after the moment, the latest before it */
  after.rows.sort((a, b) => Number(b.id) - Number(a.id));
  before.rows.sort((a, b) => Number(a.id) - Number(b.id));
  const leaves = new Map<string, { productId: number; stock: number | null }>();
  /* now: every counted stock of his products */
  const products = rowsOf(saved).filter((p) => !isRemoved(p));
  const live = new Set<number>();
  for (const l of stockLeaves(products).values()) {
    leaves.set(key(l.productId, l.size, l.colour), { productId: l.productId, stock: l.stock });
    live.add(l.productId);
  }
  /* changed after the moment: what its first change started from */
  for (const r of after.rows) {
    const after0 = r.stock_after == null ? null : Number(r.stock_after);
    const start = r.reason === "new" ? 0 : (after0 ?? 0) - Number(r.change);
    leaves.set(key(r.product_id, r.size, r.colour), { productId: Number(r.product_id), stock: r.reason !== "new" && r.from_unlimited === true ? null : Math.max(0, start) });
  }
  /* changed before it: its last count then */
  for (const r of before.rows) leaves.set(key(r.product_id, r.size, r.colour), { productId: Number(r.product_id), stock: r.stock_after == null ? null : Number(r.stock_after) });
  const out: Record<number, number | null> = {};
  for (const l of leaves.values()) {
    if (!live.has(l.productId)) continue;
    const was = out[l.productId];
    out[l.productId] = was === null || l.stock === null ? null : (was ?? 0) + l.stock;
  }
  return out;
}
