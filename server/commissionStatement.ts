import type { QueryResultRow } from "pg";
import type { CommissionSettings } from "@/components/diwan/platformSettings";
import type { ObjectionDecision, ObjectionReason } from "@/components/commission";
import { closeStatement, type CommissionStatement, type StatementOrder, type StatementPayment, type StatementState } from "@/components/commissionStatement";
import { roundFils } from "@/components/moneyText";
import { dayNumberOfKey, dayNumberStart, jordanDayKey } from "@/components/jordanTime";
import { fromFils, toFils } from "@/components/storeNumbers";
import { HELD_COLS, heldFrom, ledger, ordersOf, stateOf, storeCommission, type OrderRow, type Q } from "./commission";
import { db } from "./db";

/* The Bastah commission statement of a store (the Reports file «كشف عمولة بسطة», components/commissionStatement.ts), from
   the Wallet's own functions (server/commission.ts): its delivered orders (ordersOf), the objections on them (heldFrom),
   the ledger that works out each order's commission and spreads the confirmed payments over them, and each order's state
   (stateOf). Nothing is counted here that the Wallet does not count.

   Every figure is AS IT STOOD at a moment, never as it is today: the Wallet's ledger worked out with only what had
   happened by then (the orders delivered before it, the payments confirmed up to its day, the objections raised before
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
   same rows the ledger's `paid` adds up, each on the Jordan day it was recorded as paid (paid_on). */

/** One objection row: HELD_COLS and the objection's number, reason and corrected amount */
type ObjectionRow = QueryResultRow;

/** The statement of the Jordan days `from` to `to` (inclusive) from the store's rows, as they stood (see above). `now`:
    the time now (a period running to today ends now). */
export function statementAsOf(
  orders: readonly OrderRow[],
  s: CommissionSettings,
  payments: readonly StatementPayment[],
  objections: readonly ObjectionRow[],
  from: string,
  to: string,
  now: number,
): CommissionStatement {
  const start = dayNumberStart(dayNumberOfKey(from) ?? 0);
  const end = Math.max(start, Math.min(now, dayNumberStart((dayNumberOfKey(to) ?? 0) + 1)));
  /* the payments confirmed by a moment's day: before the period's first day, and up to its last one */
  const paidBy = (dayOk: (d: string) => boolean) => payments.reduce((f, p) => (dayOk(p.day) ? f + toFils(p.amount) : f), 0);
  /* (a period running to today: up to today) */
  const lastDay = end > start ? jordanDayKey(end - 1) : from;
  const upTo = lastDay < to ? lastDay : to;
  const paidBefore = paidBy((d) => d < from);
  const paidToEnd = paidBy((d) => d <= upTo);
  /* the ledger as it stood at a moment: the orders delivered before it, the payments by then, the objections then */
  const at = (t: number, paidFils: number) => ledger(orders.filter((o) => o.delivered !== null && o.delivered < t), s, fromFils(paidFils), t, heldFrom(objections, t));
  const opening = at(start, paidBefore);
  const closing = at(end, paidToEnd);

  const byId = new Map(orders.map((o) => [o.id, o]));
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
  const rows: StatementOrder[] = closing.owed.flatMap((x) => {
    const o = byId.get(x.id);
    if (!o || (o.delivered as number) < start) return [];
    const st = stateOf(o, x, s, end);
    const answered = x.decision === "waive" || x.decision === "correct";
    return {
      n: o.number,
      placed: o.placed,
      delivered: o.delivered as number,
      base: roundFils(o.subtotal - o.discount),
      bp: answered ? null : (o.bp ?? s.rateBp),
      fee: x.fee,
      dueAt: x.dueAt,
      state: st.state as StatementState,
      covered: x.covered,
      left: roundFils(x.fee - x.covered),
      objection: obOf.get(x.id) ?? null,
    } satisfies StatementOrder;
  });
  const shown = payments.filter((p) => p.day >= from && p.day <= upTo);
  return closeStatement({
    from,
    to,
    asOf: end,
    openingFils: toFils(opening.total) - paidBefore,
    closingFils: toFils(closing.total) - paidToEnd,
    orders: rows,
    payments: shown,
  });
}

/** The statement of a store for the Jordan days `from` to `to` (inclusive) */
export async function commissionStatementOf(accountId: string, from: string, to: string, q?: Q): Promise<CommissionStatement> {
  const c = q ?? ((await db()) as unknown as Q);
  const now = Date.now();
  const s = await storeCommission(accountId, c);
  const [orders, pays, objections] = await Promise.all([
    ordersOf(accountId, c),
    c.query(
      `SELECT paid_on::text AS day, amount, method, reference FROM payments
        WHERE account_id = $1 AND purpose = 'commission' ORDER BY paid_on, id`,
      [accountId],
    ),
    c.query(
      `SELECT ${HELD_COLS}, oo.objection_id, oo.reason, oo.corrected
         FROM commission_objection_orders oo JOIN commission_objections ob ON ob.id = oo.objection_id
        WHERE ob.account_id = $1`,
      [accountId],
    ),
  ]);
  const payments: StatementPayment[] = pays.rows.map((r) => ({
    day: String(r.day),
    amount: roundFils(Number(r.amount)),
    method: String(r.method) as StatementPayment["method"],
    reference: String(r.reference ?? ""),
  }));
  return statementAsOf(orders, s, payments, objections.rows, from, to, now);
}
