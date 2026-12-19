import type { ObjectionDecision, ObjectionReason } from "@/components/commission";
import { buildStatement, type CommissionStatement, type StatementOrder, type StatementPayment, type StatementState } from "@/components/commissionStatement";
import { roundFils } from "@/components/moneyText";
import { heldOf, ledger, ordersOf, stateOf, storeCommission, type Q } from "./commission";
import { db } from "./db";

/* The Bastah commission statement of a store (the Reports file «كشف عمولة بسطة», components/commissionStatement.ts), from
   the Wallet's own functions (server/commission.ts): its delivered orders (ordersOf), the objections on them (heldOf), the
   ledger that works out each order's commission and spreads the confirmed payments over them, and each order's state
   (stateOf). Nothing is counted here that the Wallet does not count. The payments are the ones Bastah's team confirmed
   received toward the commission (payments, purpose 'commission'), the same rows the ledger's `paid` adds up. */

export async function commissionStatementOf(accountId: string, from: string, to: string, q?: Q): Promise<CommissionStatement> {
  const c = q ?? ((await db()) as unknown as Q);
  const now = Date.now();
  const s = await storeCommission(accountId, c);
  const [orders, held, pays, objections] = await Promise.all([
    ordersOf(accountId, c),
    heldOf(accountId, c),
    c.query(
      `SELECT paid_on::text AS day, amount, method, reference FROM payments
        WHERE account_id = $1 AND purpose = 'commission' ORDER BY paid_on, id`,
      [accountId],
    ),
    c.query(
      `SELECT oo.order_id, oo.objection_id, oo.reason, oo.decision, oo.corrected, ob.status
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
  /* the ledger's `paid` is these very rows added up (in fils, so it is exactly their sum) */
  const paid = payments.reduce((f, p) => f + Math.round(p.amount * 1000), 0) / 1000;
  const l = ledger(orders, s, paid, now, held);
  const byId = new Map(orders.map((o) => [o.id, o]));
  const obOf = new Map(
    objections.rows.map((r) => [
      String(r.order_id),
      {
        n: Number(r.objection_id),
        reason: String(r.reason) as ObjectionReason,
        /* an open objection has no answer yet; an answered one without a decision kept the commission */
        decision: r.status === "open" ? null : ((r.decision ?? "keep") as ObjectionDecision),
        corrected: r.status !== "open" && r.decision === "correct" && r.corrected != null ? roundFils(Number(r.corrected)) : null,
      },
    ]),
  );
  const all: StatementOrder[] = l.owed.flatMap((x) => {
    const o = byId.get(x.id);
    if (!o) return [];
    const st = stateOf(o, x, s, now);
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
  return buildStatement(all, payments, from, to);
}
