/* An order's dates, read from its status history (owner's report rebuild, 19 Dec 2026): when it became a sale, when its
   money came in, when it was cancelled or refunded, and which of its refunds gave money back. The server reads the rows
   (server/reportData.ts orderFactsFor: order_status_history, order_refunds) and sends what this works out with the orders
   (components/orderFacts.ts OrderFacts), so every page and file dates a sale the same way.

   "A sale" is the one rule the dashboard and Reports count (storeNumbers.ts saleState): the history is replayed change by
   change and the rule asked after each one, so the day an order became a sale can never disagree with whether it is one.
   - a store order: delivered (cash: its money comes with it), or a card / CliQ payment he marked received;
   - one he keeps himself (added by hand, or from his store preview): any status after "pending".

   Plain functions with no React, no browser and no database: the server and the tests share them. */

import type { OrderFacts, RefundFact } from "./orderFacts";
import { saleState, type CountedOrder } from "./storeNumbers";

/** One change of an order (order_status_history): its status, or a store order's payment_status ('test' / 'unpaid' /
    'paid'); `from` null: the order was made. `at`: the server's time (ms). In the order they happened. */
export type HistoryRow = { field: "status" | "payment"; from: string | null; to: string; at: number };
/** One refund row (order_refunds) */
export type RefundRow = { amount: number; at: number; undoneAt: number | null };

type Now = Pick<CountedOrder, "status" | "channel" | "pay" | "payment">;

/** A store order's payment as the pages read it, from what the server keeps (server/storeOrders.ts merchantRow): a cash
    order is paid once delivered; a card or CliQ one once he marked it received */
export function storePayment(pay: CountedOrder["pay"], status: string, raw: string): "test" | "unpaid" | "paid" {
  return (pay === "cash" ? status === "delivered" : raw === "paid") ? "paid" : raw === "unpaid" ? "unpaid" : "test";
}

/** An order's facts from its history and refunds. `o`: the order as it is now (its way to pay never changes); `store`: a
    store order (its payment moves are in the history), else one he keeps himself (its payment, if any, is as it is now).
    Rows with no status before them (an order older than the history) start from the first row's `from`. */
export function factsOf(o: Now, rows: readonly HistoryRow[], refunds: readonly RefundRow[], store: boolean): OrderFacts {
  const out: OrderFacts = {};
  const firstStatus = rows.find((r) => r.field === "status");
  const firstPay = rows.find((r) => r.field === "payment");
  let status: string | null = firstStatus ? firstStatus.from : o.status;
  let raw = firstPay?.from ?? (store ? (o.payment === "paid" ? "paid" : o.payment === "unpaid" ? "unpaid" : "test") : "");
  const state = () => {
    if (status === null) return "none" as const;
    const payment = store ? storePayment(o.pay, status, raw) : o.payment;
    return saleState({ status: status as CountedOrder["status"], channel: o.channel, pay: o.pay, payment });
  };
  let was = state();
  let paidAt: number | undefined;
  let cancelledAt: number | undefined;
  let refundedAt: number | undefined;
  /* each move to refunded: when, and whether the order was a sale just before it */
  const toRefunded: { at: number; sold: boolean }[] = [];
  for (const r of rows) {
    const before = was;
    if (r.field === "status") {
      status = r.to;
      if (r.to === "cancelled") cancelledAt = r.at;
      if (r.to === "refunded") {
        refundedAt = r.at;
        toRefunded.push({ at: r.at, sold: before === "sale" });
      }
    } else raw = r.to;
    was = state();
    if (was === "sale" && before !== "sale") {
      if (out.soldAt === undefined) out.soldAt = r.at;
      paidAt = r.at;
    }
  }
  /* the last dates only while the order is still so now */
  const now = saleState(o);
  if (now === "sale" && paidAt !== undefined) out.paidAt = paidAt;
  if (now !== "sale") delete out.soldAt;
  if (o.status === "cancelled" && cancelledAt !== undefined) out.cancelledAt = cancelledAt;
  if (o.status === "refunded" && refundedAt !== undefined) out.refundedAt = refundedAt;
  if (refunds.length) {
    out.refunds = refunds.map((f): RefundFact => {
      /* the move to refunded it came with: the same transaction (the same time), else the last one before it */
      const move = [...toRefunded].reverse().find((m) => m.at <= f.at + 1000);
      return { amount: f.amount, at: f.at, undoneAt: f.undoneAt, sold: !!move?.sold };
    });
  }
  return out;
}
