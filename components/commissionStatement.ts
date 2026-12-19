/* The Bastah commission statement («كشف عمولة بسطة»): the report file that lists, for a period of Jordan days, each
   delivered store order's commission, with the balance owed to Bastah at the start of the period at the top, the
   payments to Bastah in the period as their own table, and the balance at the end at the bottom (owner, 19 Dec 2026).

   The numbers are the Wallet's own (server/commission.ts ledger: each delivered order's commission after Bastah's answer
   to any objection on it, and the confirmed payments spread over them): the server works them out
   (commissionStatementOf, GET /api/wallet/statement) and this file only adds them up for the period. The platform tour
   builds the same shape from its made-up orders (components/reportColumns.ts tourStatement).

   The balance (positive: owed to Bastah; negative: paid ahead, a credit):
     opening = commission of the orders delivered before the period − payments confirmed before it
     closing = opening + commission of the orders delivered in it − payments confirmed in it
   Every sum is in whole fils, so the four always close exactly.

   An order counts on the Jordan day it was first delivered (the Wallet's rule); a payment on the day Bastah recorded it
   as paid (payments.paid_on). No React, no browser or server APIs: the server, the files and the tests share it. */

import type { ObjectionDecision, ObjectionReason } from "./commission";
import { roundFils } from "./moneyText";
import { storeToday } from "./records";

/** Where one order's commission stands now (the Wallet's states for a delivered order) */
export type StatementState = "due" | "late" | "paid" | "held" | "waived";
export const STATEMENT_STATES: readonly StatementState[] = ["due", "late", "paid", "held", "waived"];

/** One delivered store order on the statement. base: its products after the discount, without the delivery fee; bp: the
    rate it was worked out at (null when Bastah's answer to an objection set the amount); fee: its commission now (after
    any answer); covered: what the confirmed payments (of all time) cover of it; left: fee − covered. */
export type StatementOrder = {
  n: number;
  placed: number;
  delivered: number;
  base: number;
  bp: number | null;
  fee: number;
  dueAt: number;
  state: StatementState;
  covered: number;
  left: number;
  objection: { n: number; reason: ObjectionReason; decision: ObjectionDecision | null; corrected: number | null } | null;
};

/** One payment to Bastah that Bastah's team confirmed received (payments, purpose 'commission'): its day (Jordan,
    yyyy-mm-dd), amount, way and the reference written with it */
export type StatementPayment = { day: string; amount: number; method: "bank" | "cliq" | "cash" | "card"; reference: string };
export const STATEMENT_METHODS: readonly StatementPayment["method"][] = ["bank", "cliq", "cash", "card"];

export type CommissionStatement = {
  from: string;
  to: string;
  /** owed at the start of `from` */
  opening: number;
  /** the commission of the orders delivered in the period */
  commission: number;
  /** the payments confirmed in the period */
  paid: number;
  /** owed at the end of `to`: opening + commission − paid */
  closing: number;
  /** the orders delivered in the period, oldest first */
  orders: StatementOrder[];
  /** the payments confirmed in the period, oldest first */
  payments: StatementPayment[];
};

/** An amount of JOD in whole fils */
export const toFils = (n: number): number => Math.round(roundFils(n) * 1000);
const fromFils = (f: number): number => (f === 0 ? 0 : f / 1000);

/** A time's Jordan day (yyyy-mm-dd) */
export const jordanDay = (t: number): string => storeToday(new Date(t));

/** The statement of the Jordan days `from` to `to` (inclusive), from every delivered order and every confirmed payment of
    all time (the opening balance needs the ones before the period) */
export function buildStatement(all: readonly StatementOrder[], payments: readonly StatementPayment[], from: string, to: string): CommissionStatement {
  let before = 0;
  let during = 0;
  const orders: StatementOrder[] = [];
  for (const o of all) {
    const d = jordanDay(o.delivered);
    if (d < from) before += toFils(o.fee);
    else if (d <= to) {
      during += toFils(o.fee);
      orders.push(o);
    }
  }
  let paidBefore = 0;
  let paidDuring = 0;
  const shown: StatementPayment[] = [];
  for (const p of payments) {
    if (p.day < from) paidBefore += toFils(p.amount);
    else if (p.day <= to) {
      paidDuring += toFils(p.amount);
      shown.push(p);
    }
  }
  const opening = before - paidBefore;
  return {
    from,
    to,
    opening: fromFils(opening),
    commission: fromFils(during),
    paid: fromFils(paidDuring),
    closing: fromFils(opening + during - paidDuring),
    orders: orders.sort((a, b) => a.delivered - b.delivered || a.n - b.n),
    payments: shown.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)),
  };
}

/* ---------- the server's answer, checked in the browser ---------- */

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const REASONS: readonly ObjectionReason[] = ["cancelled", "returned", "not_delivered", "wrong_amount", "other"];
const DECISIONS: readonly ObjectionDecision[] = ["waive", "correct", "keep"];

/** GET /api/wallet/statement's `statement`, each field checked; null when it is not one */
export function cleanStatement(v: unknown): CommissionStatement | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  const day = (x: unknown) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null);
  const from = day(s.from);
  const to = day(s.to);
  const money = [s.opening, s.commission, s.paid, s.closing].map(num);
  if (!from || !to || money.some((m) => m === null) || !Array.isArray(s.orders) || !Array.isArray(s.payments)) return null;
  const orders: StatementOrder[] = [];
  for (const x of s.orders as Record<string, unknown>[]) {
    if (!x || typeof x !== "object") return null;
    const n = num(x.n);
    const placed = num(x.placed);
    const delivered = num(x.delivered);
    const base = num(x.base);
    const fee = num(x.fee);
    const dueAt = num(x.dueAt);
    const covered = num(x.covered);
    const left = num(x.left);
    if (n === null || placed === null || delivered === null || base === null || fee === null || dueAt === null || covered === null || left === null) return null;
    if (!STATEMENT_STATES.includes(x.state as StatementState)) return null;
    const ob = x.objection && typeof x.objection === "object" ? (x.objection as Record<string, unknown>) : null;
    orders.push({
      n,
      placed,
      delivered,
      base,
      bp: num(x.bp),
      fee,
      dueAt,
      state: x.state as StatementState,
      covered,
      left,
      objection:
        ob && num(ob.n) !== null && REASONS.includes(ob.reason as ObjectionReason)
          ? {
              n: num(ob.n) as number,
              reason: ob.reason as ObjectionReason,
              decision: DECISIONS.includes(ob.decision as ObjectionDecision) ? (ob.decision as ObjectionDecision) : null,
              corrected: num(ob.corrected),
            }
          : null,
    });
  }
  const payments: StatementPayment[] = [];
  for (const x of s.payments as Record<string, unknown>[]) {
    const d = day(x?.day);
    const amount = num(x?.amount);
    if (!d || amount === null || !STATEMENT_METHODS.includes(x.method as StatementPayment["method"])) return null;
    payments.push({ day: d, amount, method: x.method as StatementPayment["method"], reference: typeof x.reference === "string" ? x.reference.slice(0, 120) : "" });
  }
  const [opening, commission, paid, closing] = money as number[];
  /* the four must close to the fils, or the answer is not used (a file is never made of numbers that don't add up) */
  if (toFils(opening) + toFils(commission) - toFils(paid) !== toFils(closing)) return null;
  if (orders.reduce((f, o) => f + toFils(o.fee), 0) !== toFils(commission)) return null;
  if (payments.reduce((f, p) => f + toFils(p.amount), 0) !== toFils(paid)) return null;
  return { from, to, opening, commission, paid, closing, orders, payments };
}
