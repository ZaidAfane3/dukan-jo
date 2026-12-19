/* An order's dates, read from its status history (owner's report rebuild, 19 Dec 2026): when it became a sale, when its
   money came in, when it was cancelled or refunded, and which of its refunds gave money back. The server reads the rows
   (server/reportData.ts orderFactsFor: order_status_history, order_refunds) and sends what this works out with the orders
   (components/orderFacts.ts OrderFacts), so every page and file dates a sale the same way.

   "A sale" is the one rule the dashboard and Reports count (storeNumbers.ts saleState): the history is replayed change by
   change and the rule asked after each one, so the day an order became a sale can never disagree with whether it is one.
   - a store order: delivered (cash: its money comes with it), or a card / CliQ payment he marked received;
   - one he keeps himself (added by hand, or from his store preview): any status after "pending".

   Plain functions with no React, no browser and no database: the server and the tests share them. */

import { jordanDayKey } from "./jordanTime";
import type { OrderFacts, OrderStep, RefundFact, StateMove } from "./orderFacts";
export type { StateMove };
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

/** Whether a store order owes Bastah its commission in a state (the Wallet's rule, server/commission.ts ledger): delivered,
    and paid (cash: with the delivery; card or CliQ: once he marked the payment received). Never for an order he keeps
    himself. */
export const owesIn = (pay: CountedOrder["pay"], status: string | null, raw: string): boolean =>
  status === "delivered" && (pay === "cash" || raw === "paid");

/** The moves in and out of "owes commission" of a store order, replayed from its history (owesIn after each change; the
    first one "on" is when its commission began). Rows with no status before them (an order older than the history) start
    from the first row's `from`; an order that already owed then starts "on" at `created`. The one rule the merchant's
    pages (factsOf `owes`) and the commission statement (server/commissionStatement.ts) both read. */
export function owesMoves(o: Pick<CountedOrder, "pay" | "status" | "payment"> & { created?: number }, rows: readonly HistoryRow[]): StateMove[] {
  const firstStatus = rows.find((r) => r.field === "status");
  const firstPay = rows.find((r) => r.field === "payment");
  let status: string | null = firstStatus ? firstStatus.from : o.status;
  let raw = firstPay?.from ?? (o.payment === "paid" ? "paid" : o.payment === "unpaid" ? "unpaid" : "test");
  let was = owesIn(o.pay, status, raw);
  const out: StateMove[] = was ? [{ at: o.created ?? rows[0]?.at ?? 0, on: true }] : [];
  for (const r of rows) {
    if (r.field === "status") status = r.to;
    else raw = r.to;
    const now = owesIn(o.pay, status, raw);
    if (now !== was) out.push({ at: r.at, on: now });
    was = now;
  }
  return out;
}

/** An order's facts from its history and refunds. `o`: the order as it is now (its way to pay never changes; `created`:
    when it was placed, the day an order that was already a sale before its history began counts on); `store`: a store
    order (its payment moves are in the history), else one he keeps himself (its payment, if any, is as it is now).
    Rows with no status before them (an order older than the history) start from the first row's `from`.

    The report rules (owner, 19 Dec 2026: "last week's data never changes"): a sale stays a sale on the day it first
    became one, forever (`soldAt`, kept whatever it is now); every later change in or out of a sale is its own move on
    its own day (`moves`: a refund, a cancel or a move back after it was sold, and a sale again after one), so a period
    counts what happened in it and never changes after it ended. A store order's moves in and out of owing commission
    are kept the same way (`owes`). With no history rows nothing of this is known: the pages go by the order as it is. */
export function factsOf(o: Now & { created?: number }, rows: readonly HistoryRow[], refunds: readonly RefundRow[], store: boolean): OrderFacts {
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
  /* what it was after each change (a store order: its payment too), and the first time it went out */
  const steps: OrderStep[] = [];
  const step = (at: number) => {
    if (status === null) return;
    const s: OrderStep = { at, status: status as CountedOrder["status"], ...(store ? { payment: storePayment(o.pay, status, raw) } : {}) };
    const last = steps[steps.length - 1];
    if (last && last.status === s.status && last.payment === s.payment) return;
    if (last && last.at === at) steps[steps.length - 1] = s;
    else steps.push(s);
  };
  const out_ = (st: string | null) => st === "shipping" || st === "delivered";
  let sentAt: number | undefined;
  if (rows.length) {
    step(o.created ?? rows[0].at);
    if (out_(status)) sentAt = o.created ?? rows[0].at;
  }
  let paidAt: number | undefined;
  let cancelledAt: number | undefined;
  let refundedAt: number | undefined;
  const moves: StateMove[] = [];
  /* already a sale before its history began: a sale on the day it was placed */
  if (rows.length && was === "sale") {
    out.soldAt = o.created ?? rows[0].at;
    paidAt = out.soldAt;
  }
  /* each move to refunded: when, and whether the order was a sale just before it */
  const toRefunded: { at: number; sold: boolean }[] = [];
  /* the row that made the order (from null) dates its first state at the order's own created time when that is earlier
     (owner, 20 Dec 2026, R30): an order he added by hand is first saved to the server a moment (or, offline, a day) after
     he made it, and it was what it was from then, so a hand order made on 30 Nov stays November's, in money and in status
     alike. Its later moves keep their server times. Only within the month it was made (closed months, owner 20 Dec
     2026): one first saved after its month ended keeps the time it was saved, so it counts in the open month and a
     closed month never gains an order (storeOrderRows.ts withHandFacts dates it there too). */
  const made =
    rows[0]?.from === null && o.created !== undefined && o.created > 0 && o.created < rows[0].at && jordanDayKey(o.created).slice(0, 7) === jordanDayKey(rows[0].at).slice(0, 7) ? o.created : null;
  for (const [i, row] of rows.entries()) {
    const r = i === 0 && made !== null ? { ...row, at: made } : row;
    const before = was;
    if (r.field === "status") {
      status = r.to;
      if (r.to === "cancelled") cancelledAt = r.at;
      if (r.to === "refunded") {
        refundedAt = r.at;
        toRefunded.push({ at: r.at, sold: before === "sale" });
      }
    } else raw = r.to;
    step(r.at);
    if (sentAt === undefined && out_(status)) sentAt = r.at;
    was = state();
    if (was === "sale" && before !== "sale") {
      if (out.soldAt === undefined) out.soldAt = r.at;
      else moves.push({ at: r.at, on: true });
      paidAt = r.at;
    } else if (was !== "sale" && before === "sale") moves.push({ at: r.at, on: false });
  }
  /* the history is known: every later move in or out of a sale (none: it never changed after it was first sold) */
  if (rows.length) {
    out.moves = moves;
    out.steps = steps;
    if (sentAt !== undefined) out.sentAt = sentAt;
  }
  if (rows.length && store) out.owes = owesMoves({ ...o, created: o.created }, rows);
  /* the last dates only while the order is still so now */
  const now = saleState(o);
  if (now === "sale" && paidAt !== undefined) out.paidAt = paidAt;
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
