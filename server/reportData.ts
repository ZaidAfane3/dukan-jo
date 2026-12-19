import type { PoolClient } from "pg";
import { STATUS_KEYS } from "@/components/ordersContent";
import { cleanInvoice } from "@/components/records";
import { handOrderMoves, stockMoves, taxRegistered, type StockMove } from "@/components/reportFacts";
import type { SalesTax } from "@/components/diwan/platformSettings";
import { plainText } from "./crypto";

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

/** An order's status change with its refund: becoming refunded writes one refund of its whole `total` (refunds are
    whole orders today); leaving refunded marks its refund that still stands undone. Plus the status change itself. */
export async function noteStatusMove(c: Q, o: OrderRef & { from: string | null; to: string; actor: Actor; total: number }): Promise<void> {
  if (o.from === o.to) return;
  await noteOrderChange(c, { ...o, field: "status" });
  if (o.to === "refunded") {
    await c.query(
      `INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, actor) VALUES ($1, $2, $3, $4, $5, $6)`,
      [o.accountId, o.orderNo, o.storeOrderId ?? null, o.storeOrderId ? "store" : "hand", Math.round(Math.max(0, o.total) * 1000) / 1000, o.actor],
    );
  } else if (o.from === "refunded") {
    await c.query(
      `UPDATE order_refunds SET undone_at = now() WHERE account_id = $1 AND order_no = $2 AND source = $3 AND undone_at IS NULL`,
      [o.accountId, o.orderNo, o.storeOrderId ? "store" : "hand"],
    );
  }
}

export type StockReason = "sale" | "cancel" | "refund" | "back" | "edit" | "new" | "import";

/** The stock moves found between two copies of the products, kept with their reason (a move that added a product, size
    or colour is kept as "new" when the reason is "edit"), and the order that made them (none for his own saves) */
export async function noteStockMoves(c: Q, accountId: string | number, moves: StockMove[], reason: StockReason, order?: { orderNo: number; storeOrderId?: string | number | null }): Promise<void> {
  if (!moves.length) return;
  await c.query(
    `INSERT INTO stock_history (account_id, product_id, size, colour, change, stock_after, reason, order_no, store_order_id)
     SELECT $1, t.p, t.s, t.c, t.d, t.a, t.r, $2, $3 FROM unnest($4::bigint[], $5::text[], $6::text[], $7::int[], $8::int[], $9::text[]) AS t(p, s, c, d, a, r)`,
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
  const { rows } = await c.query(`SELECT key, value FROM store_data WHERE account_id = $1 AND key = ANY($2::text[])`, [accountId, keys]);
  const stored = new Map<string, unknown>(rows.map((r: { key: string; value: string }) => [r.key, r.value]));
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
