/* The Bastah commission statement («كشف عمولة بسطة»): the report file that lists, for a period of Jordan days, each
   delivered store order's commission, with the balance owed to Bastah at the start of the period at the top, the
   payments to Bastah in the period as their own table, and the balance at the end at the bottom (owner, 19 Dec 2026).

   The numbers are the Wallet's own (server/commission.ts ledger: each delivered order's commission after Bastah's answer
   to any objection on it, and the confirmed payments spread over them): the server works them out
   (commissionStatementOf, GET /api/wallet/statement) and this file only adds them up for the period. The platform tour
   builds the same shape from its made-up orders (components/reportColumns.ts tourStatement).

   Every figure is as it stood at a moment (server/commissionStatement.ts): the opening balance at the period's start, the
   rest at its end (`asOf`: the end of its last day, or now for a period running to today), never as it is today.
   The balance (positive: owed to Bastah; negative: paid ahead, a credit):
     opening  = commission of the orders delivered before the period − payments confirmed before it
     closing  = opening + commission of the orders that began to owe in it (delivered and paid) − commission back on
                the orders that stopped owing in it (refunded, cancelled or moved back: `back`) + answers in it to
                objections on earlier orders (`adjusted`: a waived or corrected commission, usually below 0) − payments
                confirmed in it
   Every sum is in whole fils, so they always close exactly.

   An order counts on the moment it began to owe (delivered, and a card or CliQ one marked paid); a payment on the moment
   Bastah recorded it (payments.created_at; the day the merchant says he paid, payments.paid_on, is shown beside it), and
   a correction of a payment on the moment it was corrected (paymentEntries). No React, no browser or server APIs: the
   server, the files and the tests share it. */

import type { ObjectionDecision, ObjectionReason } from "./commission";
import { dayNumberOfKey, dayNumberStart } from "./jordanTime";
import { storeToday } from "./records";
import { fromFils, toFils } from "./storeNumbers";

/** Where one order's commission stands now (the Wallet's states for a delivered order) */
/** "back": it began to owe in the period and stopped before its end (refunded, cancelled or moved back): its commission
    came back, on the "commission back" line */
export type StatementState = "due" | "late" | "paid" | "held" | "waived" | "back";
export const STATEMENT_STATES: readonly StatementState[] = ["due", "late", "paid", "held", "waived", "back"];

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

/** One entry of the payments to Bastah that Bastah's team confirmed received (payments, purpose 'commission'), counted
    on the moment Bastah RECORDED it (owner, 19 Dec 2026, R15: never by an earlier "paid on" day written later, so a
    closed statement never changes): `at` that moment (ms; left out: the start of `day`), `day` its Jordan day
    (yyyy-mm-dd), `paidOn` the day the merchant paid as Bastah wrote it (information only; left out: `day`), the amount,
    way and reference written with it. `entry`: "paid" a payment as recorded; a later correction of it is two entries on
    the day of the correction: "reversed" (the amount recorded before, below 0) and "corrected" (the amount now). */
export type StatementPayment = {
  day: string;
  at?: number;
  paidOn?: string;
  amount: number;
  method: "bank" | "cliq" | "cash" | "card";
  reference: string;
  entry?: PaymentEntryKind;
};
export const STATEMENT_METHODS: readonly StatementPayment["method"][] = ["bank", "cliq", "cash", "card"];
export type PaymentEntryKind = "paid" | "reversed" | "corrected";
export const PAYMENT_ENTRIES: readonly PaymentEntryKind[] = ["paid", "reversed", "corrected"];

/** A payment's values at one time: what the statement shows of it, and whether it paid Bastah's commission then */
export type PaymentVersion = { amount: number; method: StatementPayment["method"]; reference: string; paidOn: string; commission: boolean };
/** A payment as it is now (payments): its id and the moment Bastah recorded it (created_at) */
export type PaymentRecord = PaymentVersion & { id: string; recorded: number };
/** One correction of a payment (payment_edits, PATCH /api/diwan/payments/[id]): when, and its values before and after */
export type PaymentEdit = { payment: string; at: number; before: PaymentVersion; after: PaymentVersion };

/** The moment a payment entry counts from (a row with no time: the start of its Jordan day) */
export const paymentAt = (p: Pick<StatementPayment, "day" | "at">): number => p.at ?? dayNumberStart(dayNumberOfKey(p.day) ?? 0);

/** The commission payment entries of a store, replayed from its payments and their corrections (the one rule the
    statement and the Wallet's "Commission paid" read): each payment as first recorded (its values before its first
    correction), on the moment it was recorded, when it paid the commission then; each correction that changed what the
    statement shows (amount, way, reference, paid-on day, or whether it pays the commission): the old entry reversed
    and the new one entered, both on the moment of the correction. Over all time they add up to the payments as they are
    now. Oldest first. */
export function paymentEntries(records: readonly PaymentRecord[], edits: readonly PaymentEdit[]): StatementPayment[] {
  const out: StatementPayment[] = [];
  const by = new Map<string, PaymentEdit[]>();
  for (const e of [...edits].sort((a, b) => a.at - b.at)) by.set(e.payment, [...(by.get(e.payment) ?? []), e]);
  const entry = (v: PaymentVersion, at: number, kind: PaymentEntryKind, sign: 1 | -1): StatementPayment => ({
    day: jordanDay(at),
    at,
    paidOn: v.paidOn,
    amount: fromFils(sign * toFils(v.amount)),
    method: v.method,
    reference: v.reference,
    entry: kind,
  });
  const same = (a: PaymentVersion, b: PaymentVersion) =>
    a.commission === b.commission && toFils(a.amount) === toFils(b.amount) && a.method === b.method && a.reference === b.reference && a.paidOn === b.paidOn;
  for (const p of records) {
    const list = by.get(p.id) ?? [];
    const first = list[0]?.before ?? p;
    if (first.commission) out.push(entry(first, p.recorded, "paid", 1));
    for (const e of list) {
      if (same(e.before, e.after)) continue;
      if (e.before.commission) out.push(entry(e.before, e.at, "reversed", -1));
      if (e.after.commission) out.push(entry(e.after, e.at, "corrected", 1));
    }
  }
  return out.sort((a, b) => paymentAt(a) - paymentAt(b));
}

/** What the entries add up to from `from` (included) to `to` (left out), in whole fils */
export const paidFilsBetween = (entries: readonly StatementPayment[], from: number, to: number): number =>
  entries.reduce((f, p) => {
    const at = paymentAt(p);
    return at >= from && at < to ? f + toFils(p.amount) : f;
  }, 0);

export type CommissionStatement = {
  from: string;
  to: string;
  /** the moment the figures stood at (ms): the end of `to`, or when the statement was made for a period running to today */
  asOf: number;
  /** owed at the start of `from` */
  opening: number;
  /** the commission of the orders delivered in the period */
  commission: number;
  /** what Bastah's answers in the period to objections changed of the commission of orders delivered before it */
  adjusted: number;
  /** the commission given back in the period: orders that stopped owing in it (refunded, cancelled or moved back after
      they were delivered), each on the day it happened, never by changing an earlier statement (owner, 19 Dec 2026) */
  back: number;
  /** the payments Bastah recorded in the period (and corrections made in it: the old amount back, the new one in) */
  paid: number;
  /** owed at `asOf`: opening + commission − back + adjusted − paid */
  closing: number;
  /** the orders delivered in the period, oldest first */
  orders: StatementOrder[];
  /** the payment entries recorded in the period, oldest first */
  payments: StatementPayment[];
};

/* JOD and whole fils: the one rule every report figure uses (storeNumbers.ts) */
export { toFils };

/** A time's Jordan day (yyyy-mm-dd) */
export const jordanDay = (t: number): string => storeToday(new Date(t));

/** A statement from its two balances (in whole fils), its orders and its payments: the period's commission and payments
    added up, and what is left between the balances is `adjusted` (answers to objections on earlier orders) */
export function closeStatement(v: { from: string; to: string; asOf: number; openingFils: number; closingFils: number; backFils?: number; orders: readonly StatementOrder[]; payments: readonly StatementPayment[] }): CommissionStatement {
  const during = v.orders.reduce((f, o) => f + toFils(o.fee), 0);
  const paid = v.payments.reduce((f, p) => f + toFils(p.amount), 0);
  const back = v.backFils ?? 0;
  return {
    from: v.from,
    to: v.to,
    asOf: v.asOf,
    opening: fromFils(v.openingFils),
    commission: fromFils(during),
    adjusted: fromFils(v.closingFils - v.openingFils - during + back + paid),
    back: fromFils(back),
    paid: fromFils(paid),
    closing: fromFils(v.closingFils),
    orders: [...v.orders].sort((a, b) => a.delivered - b.delivered || a.n - b.n),
    payments: [...v.payments].sort((a, b) => paymentAt(a) - paymentAt(b)),
  };
}

/** The statement of the Jordan days `from` to `to` (inclusive) from every delivered order and every confirmed payment of
    all time, each as it is at `asOf` (the platform tour's, whose made-up orders are never objected to: nothing changes
    after the fact, so nothing is adjusted) */
export function buildStatement(all: readonly StatementOrder[], payments: readonly StatementPayment[], from: string, to: string, asOf = Date.now()): CommissionStatement {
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
  for (const p of payments) {
    if (p.day < from) paidBefore += toFils(p.amount);
    else if (p.day <= to) paidDuring += toFils(p.amount);
  }
  const opening = before - paidBefore;
  return closeStatement({ from, to, asOf, openingFils: opening, closingFils: opening + during - paidDuring, orders, payments: payments.filter((p) => p.day >= from && p.day <= to) });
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
  const money = [s.opening, s.commission, s.adjusted ?? 0, s.paid, s.closing, s.back ?? 0].map(num);
  const asOf = num(s.asOf);
  if (!from || !to || asOf === null || money.some((m) => m === null) || !Array.isArray(s.orders) || !Array.isArray(s.payments)) return null;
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
    const at = num(x.at);
    const paidOn = day(x.paidOn);
    const entry = PAYMENT_ENTRIES.includes(x.entry as PaymentEntryKind) ? (x.entry as PaymentEntryKind) : null;
    payments.push({
      day: d,
      ...(at !== null ? { at } : {}),
      ...(paidOn ? { paidOn } : {}),
      amount,
      method: x.method as StatementPayment["method"],
      reference: typeof x.reference === "string" ? x.reference.slice(0, 120) : "",
      ...(entry ? { entry } : {}),
    });
  }
  const [opening, commission, adjusted, paid, closing, back] = money as number[];
  /* they must close to the fils, or the answer is not used (a file is never made of numbers that don't add up) */
  if (toFils(opening) + toFils(commission) - toFils(back) + toFils(adjusted) - toFils(paid) !== toFils(closing)) return null;
  if (orders.reduce((f, o) => f + toFils(o.fee), 0) !== toFils(commission)) return null;
  if (payments.reduce((f, p) => f + toFils(p.amount), 0) !== toFils(paid)) return null;
  return { from, to, asOf, opening, commission, adjusted, back, paid, closing, orders, payments };
}
