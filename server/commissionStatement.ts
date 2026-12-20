import type { QueryResultRow } from "pg";
import type { CommissionSettings } from "@/components/diwan/platformSettings";
import type { ObjectionDecision, ObjectionReason } from "@/components/commission";
import { closeStatement, paidFilsBetween, paymentAt, type CommissionStatement, type StatementOrder, type StatementPayment, type StatementState } from "@/components/commissionStatement";
import { roundFils } from "@/components/moneyText";
import { fromFils, toFils } from "@/components/storeNumbers";
import { dueAtOf, heldFrom, historyOrdersOf, ledger, objectionRowsOf, owesInPeriod, owesNow, owingFromOf, paymentEntriesOf, periodBounds, stateOf, stintDeliveredAt, storeCommission, type Held, type HistoryOrderRow, type OrderRow, type Q } from "./commission";
import { db } from "./db";
import type { MarkBook } from "@/components/closedMonths";
import { bookOf } from "./closedMarks";

/* The Bastah commission statement of a store (the Reports file «كشف عمولة بسطة», components/commissionStatement.ts), from
   the Wallet's own functions (server/commission.ts): its delivered orders (ordersOf), the objections on them (heldFrom),
   the ledger that works out each order's commission and spreads the confirmed payments over them, and each order's state
   (stateOf). Nothing is counted here that the Wallet does not count.

   Every figure is AS IT STOOD at a moment, never as it is today: the Wallet's ledger worked out with only what had
   happened by then (the orders owing before it, the payments recorded before it, the objections raised before
   it, open until Bastah answered, and the time it was then for due / late):
   - the opening balance: at the first moment of the period's first Jordan day;
   - each order's commission, state, "paid on it" and "left to pay", and the closing balance: at the end of the period's
     last day (or now, for a period that runs to today), so a payment or an answer to an objection made after the period
     never changes a statement of it, and the closing balance is what the Wallet showed owed (due + set aside − credit)
     at that moment;
   - an order under an objection still open then is "set aside", neither due nor late, exactly as the Wallet shows it.
   A balance is the commission of the orders delivered by then (each after any answer given by then) less the payments
   confirmed by then, so: opening + the period's commission + answers in the period to objections on earlier orders
   (`adjusted`) − the period's payments = closing, to the fils.

   The payments are the ones Bastah's team confirmed received toward the commission (payments, purpose 'commission'), the
   same rows the ledger's `paid` adds up, each on the moment Bastah RECORDED it (payments.created_at; owner, 19 Dec 2026,
   R15), never by an earlier "paid on" day written later (shown beside it as information); a correction of a payment is
   the old amount reversed and the new one entered on the moment of the correction (payment_edits), so a closed
   statement made again later gives the same numbers (server/commission.ts paymentEntriesOf).
   An order's time to pay counts from when it began to owe (owingFromOf: a card or CliQ order marked paid after delivery,
   from that moment; R16; one that began to owe again after a refund or a move back, from then: R24), as the Wallet
   counts it. */

/** One objection row: HELD_COLS and the objection's number, reason and corrected amount */
type ObjectionRow = QueryResultRow;

/** An order's state in and out of owing commission just before a moment (its moves before `t`) */
const owingAt = (o: Pick<HistoryOrderRow, "owes">, t: number): boolean => {
  let on = false;
  for (const m of o.owes) if (m.at < t) on = m.on;
  return on;
};

/** When an order's time to pay counted from, as it stood just before `t` (owingFromOf over its moves before then, so a
    later stint of owing never changes a closed statement); an order read without its status history keeps the one it
    was given (`owingFrom`) */
const owingFromAt = (o: HistoryOrderRow, t: number): number | null =>
  !o.history.length && o.owingFrom != null && o.owes.length <= 1 ? o.owingFrom : owingFromOf(o, o.owes, t);

/** The order as the Wallet's ledger reads it at a moment: owing (delivered and paid) or not, as it stood then */
const asAt = (o: HistoryOrderRow, t: number): OrderRow =>
  owingAt(o, t)
    ? { ...o, status: "delivered", payment: "paid", delivered: o.delivered ?? o.owes.find((m) => m.on)?.at ?? o.placed, owingFrom: owingFromAt(o, t) }
    : { ...o, status: "none", delivered: null };

/** The statement of the Jordan days `from` to `to` (inclusive) from the store's rows, as they stood (see above). `now`:
    the time now (a period running to today ends now). Each order owes commission while its status history says it
    was delivered and paid (HistoryOrderRow `owes`), never by what it is today: a refund, cancel or move back after the
    period is its own "commission back" line in the period it happened in, and a payment marked later counts from that
    day, so a statement made at any time gives the same numbers and the next opening is always this closing. */
export function statementAsOf(
  given: readonly (OrderRow & Partial<Pick<HistoryOrderRow, "owes" | "history">>)[],
  s: CommissionSettings,
  payments: readonly StatementPayment[],
  objections: readonly ObjectionRow[],
  from: string,
  to: string,
  now: number,
): CommissionStatement {
  /* rows read without their history (owes) owe as they are now, from the day delivered */
  const orders: HistoryOrderRow[] = given.map((o) => (Array.isArray(o.owes) ? (o as HistoryOrderRow) : { ...o, owes: owesNow(o), history: [] }));
  const { start, end } = periodBounds(from, to, now);
  /* the payment entries recorded by a moment (each on the moment Bastah recorded it, never by its paid-on day: R15) */
  const paidBefore = paidFilsBetween(payments, -Infinity, start);
  const paidToEnd = paidFilsBetween(payments, -Infinity, end);
  /* the ledger as it stood at a moment: the orders owing then, the payments by then, the objections then */
  const heldEnd = heldFrom(objections, end);
  /* (only the orders owing then: the rest add nothing to the ledger) */
  const at = (t: number, paidFils: number, held: Map<string, Held>) =>
    ledger(orders.filter((o) => owingAt(o, t)).map((o) => asAt(o, t)), s, fromFils(paidFils), t, held);
  const opening = at(start, paidBefore, heldFrom(objections, start));
  const closing = at(end, paidToEnd, heldEnd);

  const obOf = new Map<string, StatementOrder["objection"]>();
  for (const r of objections) {
    const raised = r.created_at ? new Date(r.created_at).getTime() : 0;
    if (raised >= end) continue;
    const answeredAt = r.reviewed_at ? new Date(r.reviewed_at).getTime() : null;
    const open = r.status === "open" || (answeredAt !== null && answeredAt >= end);
    obOf.set(String(r.order_id), {
      n: Number(r.objection_id),
      reason: String(r.reason) as ObjectionReason,
      /* an open objection has no answer yet; an answered one without a decision kept the commission */
      decision: open ? null : ((r.decision ?? "keep") as ObjectionDecision),
      corrected: !open && r.decision === "correct" && r.corrected != null ? roundFils(Number(r.corrected)) : null,
    });
  }
  const owedEnd = new Map(closing.owed.map((x) => [x.id, x]));
  /* each time an order began to owe in the period (one row), and each time one stopped (its commission back), each move
     at the commission as it stood at its own moment (owesInPeriod, the Wallet's rule too) */
  const moves = owesInPeriod(orders, s, objections, start, end);
  const rows: StatementOrder[] = moves.rows.map(({ o, m, fee, held, ended }) => {
    /* still owing at the period's end: its state then; stopped in it (refunded, cancelled or moved back): came back */
    const x = ended === null ? owedEnd.get(o.id) : undefined;
    const answered = !!held && !held.open && (held.decision === "waive" || held.decision === "correct");
    const st = x ? stateOf(asAt(o, end), x, s, end) : null;
    /* this stint's own start (its move in and the ones before it: R24, a fresh time to pay when it owes again) */
    const owingFrom = owingFromAt(o, m.at + 1) ?? m.at;
    return {
      n: o.number,
      placed: o.placed,
      /* the day this stint was delivered: its first delivery, or the day it was delivered again (R36); rows sort by it */
      delivered: stintDeliveredAt(o, m.at),
      base: roundFils(o.subtotal - o.discount),
      bp: answered ? null : (o.bp ?? s.rateBp),
      fee,
      /* an ended stint: the Wallet's own rule (dueAtOf), paused only by an objection answered inside this stint (R36) */
      dueAt: x?.dueAt ?? dueAtOf(o, owingFrom, s, held),
      state: st ? (st.state as StatementState) : "back",
      covered: x ? x.covered : 0,
      left: x ? roundFils(x.fee - x.covered) : 0,
      objection: obOf.get(o.id) ?? null,
    };
  });
  const backFils = moves.backFils;
  const shown = payments.filter((p) => paymentAt(p) >= start && paymentAt(p) < end);
  return closeStatement({
    from,
    to,
    asOf: end,
    openingFils: toFils(opening.total) - paidBefore,
    closingFils: toFils(closing.total) - paidToEnd,
    backFils,
    orders: rows,
    payments: shown,
  });
}

/** The statement of a store for the Jordan days `from` to `to` (inclusive). Each change is read at the moment the closed
    months' watermarks count it (`book`: the store's, server/closedMarks.ts; read here when not given), so a change a
    closed month did not see is in the month after it, never in none. */
export async function commissionStatementOf(accountId: string, from: string, to: string, q?: Q, book?: MarkBook | null): Promise<CommissionStatement> {
  const c = q ?? ((await db()) as unknown as Q);
  const now = Date.now();
  const marks = await bookOf(accountId, c, book);
  const s = await storeCommission(accountId, c);
  const [orders, payments, objections] = await Promise.all([historyOrdersOf(accountId, c, marks), paymentEntriesOf(accountId, c, marks), objectionRowsOf(accountId, c, marks)]);
  return statementAsOf(orders, s, payments, objections, from, to, now);
}
