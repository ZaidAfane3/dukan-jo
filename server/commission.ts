import type { QueryResultRow } from "pg";
import { CLIQ_LEVEL, commissionOf, levelOf, orderCommission, OBJECTION_SHOWN_DAYS, type ObjectionBrief, type ObjectionDecision, type ObjectionResult, type WalletData, type WalletPay, type WalletRow } from "@/components/commission";
import { SETTING_DEFAULTS, type CommissionSettings } from "@/components/diwan/platformSettings";
import { storeToday } from "@/components/records";
import { cleanSetup } from "@/components/safeAccount";
import { orderPays, savedPays, type Payment } from "@/components/safeOrder";
import { roundFils } from "@/components/moneyText";
import { owesMoves, factsOf, storePayment, type HistoryRow, type StateMove } from "@/components/orderHistory";
import { collectInPeriod, orderAt, toFils, type CountedOrder } from "@/components/storeNumbers";
import { dayNumberOfKey, dayNumberStart } from "@/components/jordanTime";
import { paidFilsBetween, paymentEntries, type PaymentEdit, type PaymentRecord, type PaymentVersion, type StatementPayment } from "@/components/commissionStatement";
import { markedAt, type MarkBook } from "@/components/closedMonths";
import { bookOf } from "./closedMarks";
import { db } from "./db";
import { readSettings } from "./settings";
import { giveStoreNumber, storeNumberText } from "./storeNumber";

/* Bastah's commission and the Bastah Card, worked out from a store's own orders (the rules: components/commission.ts).

   What counts: the orders customers placed on the store (store_orders). An order the merchant added by hand lives only
   in his own saved data (store_data "seen-orders"), which his browser writes, so it is not counted here: not for his
   card and not for the commission. A card or CliQ order whose payment he has not marked received is a test order
   (components/storeNumbers.ts isTestOrder: nothing was charged) and counts for neither either.

   The commission of an order: its products after its discount (the delivery fee left out), times the rate the store had
   when the order was placed (store_orders.commission_bp; the store's rate now for an order placed before that was kept).
   It is owed once the order is delivered, and due `payHours` after the end of the store's return period for it.
   TODO(return period): Bastah keeps no return period per store yet (the return policy is free text), so the hours start
   at delivery for every order and the "in return period" state is never reached. When stores get a return period in
   days, start the hours at delivered + that period and show "return" until then.

   What was paid: the payments Diwan marked received toward the commission (payments.purpose 'commission'), of all time.
   They pay the oldest due commission first, so an order is "paid" once the payments reach it. */

export type Q = { query: (sql: string, params?: unknown[]) => Promise<{ rows: QueryResultRow[] }> };
const pool = async (q?: Q): Promise<Q> => q ?? ((await db()) as unknown as Q);
/* (the closed months' watermarks: components/closedMonths.ts markedAt, read by server/closedMarks.ts) */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** An order that counts: not a card or CliQ order nobody marked paid (a test order) */
export const COUNTED = `NOT (o.payment_method IN ('card', 'cliq') AND o.payment_status <> 'paid')`;
/** When an order was delivered, for its commission: the FIRST time it became delivered (first_delivered_at, never
    changed after: storeOrders deliveredSet). Its time to pay starts there; an order that stopped owing and began to owe
    again (moved back, then delivered again) gets a fresh time to pay from then, which its status history tells
    (owingFromOf, R24). Orders delivered before first_delivered_at was kept have their delivered_at; orders delivered before that was kept
    (2026-12-12) have neither: Bastah Ship's mark (ship_at) or the order's last change (updated_at) stands for it. */
export const deliveredAtOf = (t = "o.") => `COALESCE(${t}first_delivered_at, ${t}delivered_at, ${t}ship_at, ${t}updated_at)`;
export const DELIVERED_AT = deliveredAtOf();

/** What Bastah's answer to an objection makes an order's commission (`oo`: commission_objection_orders, `ob`: its
    commission_objections row): 0 when waived, the corrected amount when corrected, NULL while the objection is open or
    when the answer kept it (its commission is then worked out as usual). The one rule the Wallet's ledger (heldOf) and
    the merchant's order rows (server/storeOrders.ts merchantRow, which Reports sums) both read. */
export const ANSWERED_FEE = `CASE WHEN ob.status = 'open' THEN NULL WHEN oo.decision = 'waive' THEN 0 WHEN oo.decision = 'correct' THEN oo.corrected END`;

/** Before Diwan changes a commission rate, hours to pay or grace days (Bastah's default, or one store's own), every order
    still without its own (placed before orders kept theirs: store_orders.commission_bp / commission_hours /
    commission_grace_days NULL) is given the values it has now, so the change only ever reaches orders placed after it
    (owner, 14 Dec 2026: an order keeps the rate it was placed at; 19 Dec 2026: "if we change the commission today, last
    week's commission and data must never change"). `accountId`: one store's change; left out: the default's, for every
    store without its own value. Run inside the change's own transaction. */
export async function keepOrderTerms(c: Q, def: CommissionSettings, accountId?: string | number): Promise<void> {
  const own = (col: "rate_bp" | "pay_hours" | "grace_days") => `(SELECT s.${col} FROM shop_commission s WHERE s.account_id = o.account_id)`;
  await c.query(
    `UPDATE store_orders o SET commission_bp = COALESCE(o.commission_bp, ${own("rate_bp")}, $1),
                               commission_hours = COALESCE(o.commission_hours, ${own("pay_hours")}, $2),
                               commission_grace_days = COALESCE(o.commission_grace_days, ${own("grace_days")}, $3)
      WHERE (o.commission_bp IS NULL OR o.commission_hours IS NULL OR o.commission_grace_days IS NULL)${accountId === undefined ? "" : " AND o.account_id = $4"}`,
    accountId === undefined ? [def.rateBp, def.payHours, def.graceDays] : [def.rateBp, def.payHours, def.graceDays, accountId],
  );
}

/** Whether a change of the commission values reaches the terms an order keeps (rate, hours to pay, grace days): the
    orders placed before it are given theirs first (keepOrderTerms) */
export const termsChanged = (a: Partial<CommissionSettings>, b: Partial<CommissionSettings>): boolean =>
  a.rateBp !== b.rateBp || a.payHours !== b.payHours || a.graceDays !== b.graceDays;

/** The commission values for one store: its own commission, hours to pay and grace days (set on its Diwan page) where
    it has them, Diwan's default for the rest. The Bastah Card thresholds are always Diwan's, the same for every store
    (owner, 14 Dec 2026: "no specific store will get its own specific number"). A store's own thresholds saved before
    that (shop_commission.level_*) stay in the table but are no longer read, so nothing anywhere can still use them. */
export async function storeCommission(accountId: string | number, q?: Q): Promise<CommissionSettings & { own: Partial<CommissionSettings> }> {
  const c = await pool(q);
  const [{ commission }, own] = await Promise.all([
    /* through the caller's connection: one held in a snapshot never waits for a second (r2 PR #47) */
    readSettings(["commission"] as const, c),
    c.query(`SELECT rate_bp, pay_hours, grace_days FROM shop_commission WHERE account_id = $1`, [accountId]),
  ]);
  const r = own.rows[0] ?? {};
  const mine: Partial<CommissionSettings> = {};
  if (r.rate_bp != null) mine.rateBp = Number(r.rate_bp);
  if (r.pay_hours != null) mine.payHours = Number(r.pay_hours);
  if (r.grace_days != null) mine.graceDays = Number(r.grace_days);
  return { ...(commission ?? SETTING_DEFAULTS.commission), ...mine, own: mine };
}

/** How many delivered orders a store has (its card's count) */
export async function deliveredCount(accountId: string | number, q?: Q): Promise<number> {
  const { rows } = await (await pool(q)).query(`SELECT count(*)::int AS n FROM store_orders o WHERE o.account_id = $1 AND o.status = 'delivered' AND ${COUNTED}`, [accountId]);
  return Number(rows[0]?.n ?? 0);
}

/** A store's card and whether CliQ is open to its customers: from the Silver card, or kept (cliq_kept): because the store
    had CliQ on before the cards came (written once by server/schema.ts), or because its card fell below Silver while
    CliQ was open and its only way to pay (keepCliqIfOnlyWay below) */
export async function cardOf(accountId: string | number, q?: Q, settings?: CommissionSettings) {
  const c = await pool(q);
  const [s, delivered, kept] = await Promise.all([
    settings ? Promise.resolve(settings) : storeCommission(accountId, c),
    deliveredCount(accountId, c),
    c.query(`SELECT 1 FROM cliq_kept WHERE account_id = $1`, [accountId]).then((r) => r.rows.length > 0),
  ]);
  const index = levelOf(delivered, s);
  return { delivered, index, kept, cliqOpen: index >= CLIQ_LEVEL || kept };
}

/** Whether a store's customers may pay by CliQ now (the checkout, the store's public page, the store save) */
export async function cliqOpenFor(accountId: string | number, q?: Q): Promise<boolean> {
  return (await cardOf(accountId, q)).cliqOpen;
}

/** The ways to pay with CliQ taken out when the store has not opened it yet */
export const gatePays = <P extends string>(pays: readonly P[], cliqOpen: boolean): P[] => (cliqOpen ? [...pays] : pays.filter((p) => p !== "cliq"));

/** Whether a store whose customers can pay `pays` now (what Bastah has on and it chose: safeOrder orderPays) has CliQ
    as its only way to pay: closing CliQ would leave its checkout refusing every order */
export const onlyCliq = (pays: readonly string[]): boolean => pays.includes("cliq") && pays.every((p) => p === "cliq");

/** Every published store with what decides its CliQ and its ways to pay: its chosen ways (shops.store_pays; undefined:
    never chose, every way Bastah has on), its delivered orders (its card's count) and whether CliQ is kept for it.
    Read by Diwan's settings save (the ways to pay and the card thresholds). */
export async function publishedPayState(q?: Q): Promise<{ id: string; chosen: Payment[] | undefined; delivered: number; kept: boolean }[]> {
  const { rows } = await (await pool(q)).query(
    `SELECT s.account_id, s.store_pays,
            EXISTS (SELECT 1 FROM cliq_kept k WHERE k.account_id = s.account_id) AS kept,
            (SELECT count(*)::int FROM store_orders o WHERE o.account_id = s.account_id AND o.status = 'delivered' AND ${COUNTED}) AS delivered
       FROM shops s WHERE s.published`,
  );
  return rows.map((r) => ({
    id: String(r.account_id),
    chosen: r.store_pays == null ? undefined : savedPays(String(r.store_pays).split(",")),
    delivered: Number(r.delivered ?? 0),
    kept: !!r.kept,
  }));
}

/** Keeps CliQ open for stores (cliq_kept) */
export async function keepCliq(c: Q, accountIds: readonly (string | number)[]): Promise<void> {
  if (!accountIds.length) return;
  await c.query(`INSERT INTO cliq_kept (account_id) SELECT unnest($1::bigint[]) ON CONFLICT DO NOTHING`, [accountIds.map(String)]);
}

/** CliQ closes for a store when its card falls below Silver (a delivered order refunded or moved back). A published store
    whose only way to pay is CliQ keeps it then (cliq_kept), so its customers can still order (owner, 15 Dec 2026: the
    safest for them). Only for a store CliQ was open to before the change: the caller checks that first (storeOrders
    keepCliqAfterUndelivered), so a store that never reached Silver can't open CliQ for good by moving an order back.
    `dukkanOn`: the ways to pay Bastah has on now (storeOrders storePaysFrom). Run after the change, inside its
    transaction. */
export async function keepCliqIfOnlyWay(c: Q, accountId: string | number, bastahOn: readonly Payment[]): Promise<void> {
  if ((await cardOf(accountId, c)).cliqOpen) return;
  const { rows } = await c.query(`SELECT store_pays FROM shops WHERE account_id = $1 AND published`, [accountId]);
  if (!rows.length) return;
  const chosen = rows[0].store_pays == null ? undefined : savedPays(String(rows[0].store_pays).split(","));
  if (onlyCliq(orderPays(bastahOn, chosen))) await keepCliq(c, [accountId]);
}

export type OrderRow = {
  id: string;
  number: number;
  status: string;
  pay: WalletPay;
  payment: string;
  subtotal: number;
  discount: number;
  total: number;
  bp: number | null;
  hours: number | null;
  /* the grace days kept with the order (store_orders.commission_grace_days); null: placed before they were kept (the
     store's value now) */
  grace: number | null;
  placed: number;
  delivered: number | null;
  /* when it began to owe, for its time to pay (owingFromOf); left out: `delivered` */
  owingFrom?: number | null;
  /* when the stint of owing it is in now was delivered (stintDeliveredAt: its first delivery, or the day it was
     delivered again after a refund or a move back); left out: `delivered` */
  stintDelivered?: number | null;
};

/** When an order began to owe commission, the moment its time to pay counts from (owner, 19 Dec 2026, R16; 20 Dec 2026,
    R24), from its moves into owing before `asOf` (`owes`: delivered, and for card or CliQ its payment marked received;
    left out: all of them):
    - owing once: a cash order from its first delivery; a card or CliQ order from its move into owing, so one marked paid
      after delivery is never due (or late) from a day already past;
    - owing again after it stopped (a refund undone, moved back to Delivered): a fresh time to pay from the moment it
      began to owe again, at its own kept hours and grace, so it is never late at once (R24).
    The Wallet's ledger (ordersOf: as of now) and the commission statement (as of each moment it reads) both read this.
    null: never delivered. */
export function owingFromOf(o: Pick<OrderRow, "pay" | "delivered">, owes: readonly StateMove[], asOf = Infinity): number | null {
  const ons = owes.filter((m) => m.on && m.at < asOf);
  const first = ons[0]?.at ?? null;
  const delivered = o.delivered ?? first;
  if (delivered === null) return null;
  if (ons.length > 1) return Math.max(delivered, ons[ons.length - 1].at);
  return o.pay === "cash" || first === null ? delivered : Math.max(delivered, first);
}

/** The day the stint of owing that began at `at` was delivered (owner, 20 Dec 2026, R36), the date the commission
    statement's row and the objection page's tape write for it: the order's first delivery (`delivered`) for its first
    stint of owing; for a later one (a refund undone, moved back to Delivered: R24) its latest move to Delivered at or
    before `at`, so a later month's row never shows an earlier month's delivery. A card or CliQ order marked paid after
    delivery keeps its real delivery date. */
export function stintDeliveredAt(o: Pick<OrderRow, "delivered"> & { owes: readonly StateMove[]; history: readonly HistoryRow[] }, at: number): number {
  if (o.owes.filter((m) => m.on && m.at <= at).length <= 1) return o.delivered ?? at;
  let last: number | null = null;
  for (const r of o.history) if (r.field === "status" && r.to === "delivered" && r.at <= at) last = r.at;
  return last ?? o.delivered ?? at;
}

/** One delivered order's commission, when it is due, how much of it the confirmed payments cover, and its objection:
    `open` while disputed in an open one (set aside), `decision` once Bastah answered */
export type Owed = { id: string; fee: number; dueAt: number; graceDays: number; covered: number; open: boolean; decision: ObjectionDecision | null; was: number | null };

/** A delivered order the merchant objected to (server/objections.ts): open (set aside, with what the payments covered of it
    when he raised it), or answered (its decision, the commission counted for it now, and when the objection was raised
    and answered: its time to pay stood still meanwhile, so it comes back with the time it had left: pausedFor) */
export type Held = { open: boolean; covered: number; decision: ObjectionDecision | null; fee: number | null; raised: number; answeredAt: number | null };

/** How long an answered objection stood an order's time to pay still, counted only inside the stint of owing that time
    counts from (`owingFrom`: owingFromOf) (owner, 20 Dec 2026, R36): from when it was raised, or from the stint's start
    if that is later, to when Bastah answered. An objection raised and answered in an earlier stint (before a refund
    undone or a move back to Delivered) pauses nothing of a later one. 0 while open or with no objection. */
export const pausedFor = (h: Held | undefined, owingFrom: number): number =>
  h && !h.open && h.answeredAt !== null ? Math.max(0, h.answeredAt - Math.max(h.raised, owingFrom)) : 0;

/** When an order's commission is due: `hours` (its own kept hours to pay, else the store's) after it began to owe
    (`owingFrom`), plus the time an answered objection paused it in that stint (pausedFor). The one rule the Wallet's
    ledger and the commission statement's rows (server/commissionStatement.ts) read.
    TODO(return period): + the store's return period, once there is one (see the top of this file) */
export const dueAtOf = (o: Pick<OrderRow, "hours">, owingFrom: number, s: Pick<CommissionSettings, "payHours">, h?: Held): number =>
  owingFrom + (o.hours ?? s.payHours) * HOUR + pausedFor(h, owingFrom);

/** The commission a store owes, of all time: each delivered order's (oldest due first) and the confirmed payments
    spread over them. Disputed orders (`held`): while their objection is open, the payments keep covering what they
    covered when it was raised, and the rest of the payments go to the other orders first, so paying "due now" never
    pays a disputed order; their uncovered part is set aside (`held`), neither due nor late. Once answered, a waived
    order owes nothing (what was paid on it pays the next ones: a credit), a corrected one owes the corrected amount,
    and a kept one owes what it did, due as late as the objection was open. */
/** One order's commission as the ledger counts it: at its kept rate (else the store's now), or what Bastah's answer to
    an objection set (`h`, answered) */
export function feeOf(o: Pick<OrderRow, "subtotal" | "discount" | "bp">, s: Pick<CommissionSettings, "rateBp">, h?: Held): number {
  const answered = h && !h.open ? h : null;
  return orderCommission(o.subtotal - o.discount, o.bp ?? s.rateBp, answered ? answered.fee : null);
}

export function ledger(orders: OrderRow[], s: CommissionSettings, paid: number, now: number, held: Map<string, Held> = new Map()) {
  const owed: Owed[] = orders
    .filter((o) => o.status === "delivered" && o.delivered !== null && !(o.pay !== "cash" && o.payment !== "paid"))
    .map((o) => {
      const h = held.get(o.id);
      const base = commissionOf(o.subtotal - o.discount, o.bp ?? s.rateBp);
      const answered = h && !h.open ? h : null;
      const fee = feeOf(o, s, h);
      return {
        id: o.id,
        fee,
        /* from when it began to owe (owingFromOf: a card or CliQ order marked paid after delivery, from that moment),
           paused only by an answered objection inside that stint (dueAtOf, R36) */
        dueAt: dueAtOf(o, o.owingFrom ?? (o.delivered as number), s, h),
        /* its own grace days, kept when it was placed: a later change in Diwan never changes them */
        graceDays: o.grace ?? s.graceDays,
        covered: 0,
        open: !!h?.open,
        decision: answered ? answered.decision : null,
        was: fee !== base ? base : null,
      };
    })
    .sort((a, b) => a.dueAt - b.dueAt || Number(a.id) - Number(b.id));
  let left = roundFils(paid);
  /* first what the payments covered of each disputed order when its objection was raised (never more than was paid) */
  for (const x of owed)
    if (x.open) {
      x.covered = roundFils(Math.min(x.fee, held.get(x.id)?.covered ?? 0, left));
      left = roundFils(left - x.covered);
    }
  for (const x of owed) {
    if (x.open) continue;
    x.covered = roundFils(Math.min(x.fee, left));
    left = roundFils(left - x.covered);
  }
  const open = owed.filter((x) => !x.open && x.covered < x.fee);
  const amount = roundFils(open.reduce((n, x) => n + x.fee - x.covered, 0));
  const late = roundFils(open.filter((x) => x.dueAt <= now).reduce((n, x) => n + x.fee - x.covered, 0));
  const setAside = roundFils(owed.filter((x) => x.open).reduce((n, x) => n + x.fee - x.covered, 0));
  /* the late part whose grace period has ended too (its due time + its own grace days: stateOf's graceLeft 0) */
  const pastGrace = roundFils(open.filter((x) => x.dueAt + x.graceDays * DAY <= now).reduce((n, x) => n + x.fee - x.covered, 0));
  /* pay by: the first time something is due, or (when something is already late) the end of its grace period; nextPayBy:
     the first of those still ahead (the Wallet never shows a time already past as a deadline), null when none is */
  const times = open.map((x) => (x.dueAt <= now ? x.dueAt + x.graceDays * DAY : x.dueAt));
  const payBy = times.length ? Math.min(...times) : null;
  const ahead = times.filter((t) => t > now);
  const nextPayBy = ahead.length ? Math.min(...ahead) : null;
  const total = roundFils(owed.reduce((n, x) => n + x.fee, 0));
  return { owed, amount, late, pastGrace, payBy, nextPayBy, total, held: setAside };
}

export function stateOf(o: OrderRow, x: Owed | undefined, s: CommissionSettings, now: number): Pick<WalletRow, "state" | "hoursLeft" | "graceLeft" | "fee" | "left"> {
  if (o.status === "refunded") return { state: "back", fee: null };
  const fee = x ? x.fee : commissionOf(o.subtotal - o.discount, o.bp ?? s.rateBp);
  if (!x) return { state: "after", fee };
  if (x.open) return { state: "held", fee };
  if (x.decision === "waive") return { state: "waived", fee };
  if (x.covered >= x.fee) return { state: "paid", fee };
  /* partly paid: what is left of it, which is what "due now" counts for it */
  const left = x.covered > 0 ? { left: roundFils(x.fee - x.covered) } : {};
  if (now < x.dueAt) return { state: "due", fee, ...left, hoursLeft: Math.max(1, Math.ceil((x.dueAt - now) / HOUR)) };
  return { state: "late", fee, ...left, graceLeft: Math.max(0, Math.ceil((x.dueAt + x.graceDays * DAY - now) / DAY)) };
}

/** The columns heldFrom reads (commission_objection_orders oo JOIN commission_objections ob) */
export const HELD_COLS = `oo.order_id, oo.covered, oo.decision, ${ANSWERED_FEE} AS fee, ob.status, ob.created_at, ob.reviewed_at`;

/** The disputed orders, by order id (the ledger's `held`), from their objection rows (HELD_COLS), as they stood at the
    moment `asOf` (ms; left out: now): an objection raised at or after it is not there yet, and one answered at or after
    it is still open then. The one rule the Wallet (now) and the commission statement (at its period's end,
    server/commissionStatement.ts) both read. */
export function heldFrom(rows: readonly QueryResultRow[], asOf = Infinity): Map<string, Held> {
  const out = new Map<string, Held>();
  for (const r of rows) {
    const raised = r.created_at ? new Date(r.created_at).getTime() : 0;
    if (raised >= asOf) continue;
    const answeredAt = r.reviewed_at ? new Date(r.reviewed_at).getTime() : null;
    const open = r.status === "open" || (answeredAt !== null && answeredAt >= asOf);
    const decision = open ? null : ((r.decision ?? "keep") as ObjectionDecision);
    out.set(String(r.order_id), {
      open,
      covered: Number(r.covered) || 0,
      decision,
      fee: open || r.fee == null ? null : roundFils(Number(r.fee)),
      raised,
      answeredAt: open ? null : answeredAt,
    });
  }
  return out;
}

/** The store's objection rows (HELD_COLS, and each one's number, reason and corrected amount): what heldFrom reads, at
    any moment, for the Wallet and the commission statement */
export async function objectionRowsOf(accountId: string | number, q?: Q, book?: MarkBook | null): Promise<QueryResultRow[]> {
  const c = await pool(q);
  const [{ rows }, marks] = await Promise.all([
    c.query(
      `SELECT ${HELD_COLS}, oo.objection_id, oo.reason, oo.corrected
         FROM commission_objection_orders oo JOIN commission_objections ob ON ob.id = oo.objection_id
        WHERE ob.account_id = $1`,
      [accountId],
    ),
    bookOf(accountId, c, book),
  ]);
  /* raised and answered at the moment the closed months' marks count them (components/closedMonths.ts markedAt) */
  if (!marks.length) return rows;
  const moved = (kind: "o" | "a", v: unknown, id: number) => (v ? new Date(markedAt(marks, kind, id, new Date(v as string).getTime())) : v);
  return rows.map((r) => ({ ...r, created_at: moved("o", r.created_at, Number(r.objection_id)), reviewed_at: moved("a", r.reviewed_at, Number(r.objection_id)) }));
}

/** The store's disputed orders now, by order id (the ledger's `held`) */
export async function heldOf(accountId: string | number, q?: Q): Promise<Map<string, Held>> {
  return heldFrom(await objectionRowsOf(accountId, q));
}

/** The moments a period of Jordan days `from` to `to` (inclusive) runs between: the first moment of `from`, and the end
    of `to` (or `now`, for a period running to today). The Wallet's period figures and the statement share them. */
export function periodBounds(from: string, to: string, now: number): { start: number; end: number } {
  const start = dayNumberStart(dayNumberOfKey(from) ?? 0);
  return { start, end: Math.max(start, Math.min(now, dayNumberStart((dayNumberOfKey(to) ?? 0) + 1))) };
}

/** One time an order began to owe in a period (a row of the statement) and the commission it is counted at: as it stood
    when that stint of owing ended in the period (`ended`: refunded, cancelled or moved back then), or at the period's
    end (`held`: the objection on it as it stood then) */
export type PeriodOwes = { o: HistoryOrderRow; m: StateMove; fee: number; held: Held | undefined; ended: number | null };

/** The commission moves of a period from `start` to `end` (owner, 19 Dec 2026: R1, R18), the one rule the statement's
    rows and "commission back" and the Wallet's "commission in the period" read: each move into owing in it is a row,
    and each move out of owing in it gives back the commission AS IT STOOD AT THAT MOVE (Bastah's answer to an objection
    counts only from when it was given, as components/commission.ts commissionMoves), so a refund before an answer is
    commission back, and the answer only changes what is left. A row whose stint ended in the period is counted at the
    same commission it gave back, so the two cancel. */
export function owesInPeriod(
  orders: readonly HistoryOrderRow[],
  s: Pick<CommissionSettings, "rateBp">,
  objections: readonly QueryResultRow[],
  start: number,
  end: number,
): { rows: PeriodOwes[]; backFils: number } {
  const byOrder = new Map<string, QueryResultRow[]>();
  for (const r of objections) byOrder.set(String(r.order_id), [...(byOrder.get(String(r.order_id)) ?? []), r]);
  const heldAt = (o: HistoryOrderRow, t: number) => (byOrder.has(o.id) ? heldFrom(byOrder.get(o.id) as QueryResultRow[], t).get(o.id) : undefined);
  const rows: PeriodOwes[] = [];
  let backFils = 0;
  for (const o of orders) {
    o.owes.forEach((m, i) => {
      if (m.at < start || m.at >= end) return;
      if (!m.on) {
        backFils += toFils(feeOf(o, s, heldAt(o, m.at)));
        return;
      }
      const next = o.owes.slice(i + 1).find((x) => !x.on);
      const ended = next && next.at < end ? next.at : null;
      const held = heldAt(o, ended ?? end);
      rows.push({ o, m, fee: feeOf(o, s, held), held, ended });
    });
  }
  return { rows, backFils };
}

const dayOfTime = (t: number) => storeToday(new Date(t));

/** What the commission a store owes stands at now (Diwan's store page): owed in all, confirmed paid, due now and late */
export async function commissionSummary(accountId: string | number, q?: Q) {
  const c = await pool(q);
  const s = await storeCommission(accountId, c);
  const [orders, paid, card, held] = await Promise.all([ordersOf(accountId, c), paidOf(accountId, c), cardOf(accountId, c, s), heldOf(accountId, c)]);
  const l = ledger(orders, s, paid, Date.now(), held);
  return { settings: s, card, owed: l.total, paid, due: l.amount, late: l.late, payBy: l.payBy, held: l.held };
}

export async function ordersOf(accountId: string | number, c: Q): Promise<OrderRow[]> {
  const { rows } = await c.query(
    `SELECT o.id, o.number, o.status, o.payment_method, o.payment_status, o.subtotal, o.discount, o.total, o.commission_bp, o.commission_hours, o.commission_grace_days,
            o.created_at, CASE WHEN o.status = 'delivered' THEN ${DELIVERED_AT} END AS delivered
       FROM store_orders o
      WHERE o.account_id = $1 AND o.status <> 'cancelled' AND ${COUNTED}`,
    [accountId],
  );
  const list: OrderRow[] = rows.map((r) => ({
    id: String(r.id),
    number: Number(r.number),
    status: String(r.status),
    pay: r.payment_method as WalletPay,
    payment: String(r.payment_status),
    subtotal: Number(r.subtotal),
    discount: Number(r.discount),
    total: Number(r.total),
    bp: r.commission_bp == null ? null : Number(r.commission_bp),
    hours: r.commission_hours == null ? null : Number(r.commission_hours),
    grace: r.commission_grace_days == null ? null : Number(r.commission_grace_days),
    placed: new Date(r.created_at).getTime(),
    delivered: r.delivered ? new Date(r.delivered).getTime() : null,
  }));
  /* an order's time to pay counts from when it began to owe (owingFromOf): a card or CliQ order's payment may have been
     marked received after delivery, and any order may have begun to owe again after a refund or a move back (a fresh
     time to pay from then, R24), which only its status history tells */
  const late = list.filter((o) => o.delivered !== null);
  if (late.length) {
    const hist = await c.query(
      `SELECT store_order_id, field, from_value, to_value, changed_at FROM order_status_history
        WHERE account_id = $1 AND source = 'store' AND store_order_id = ANY($2::bigint[]) ORDER BY id`,
      [accountId, late.map((o) => o.id)],
    );
    const by = historyRowsBy(hist.rows);
    for (const o of late) {
      const history = by.get(o.id) ?? [];
      const owes = owesOf(o, history);
      o.owingFrom = owingFromOf(o, owes);
      if (o.owingFrom !== null) o.stintDelivered = stintDeliveredAt({ delivered: o.delivered, owes, history }, o.owingFrom);
    }
  }
  return list;
}

/** Status history rows (order_status_history) by store order id, oldest first */
function historyRowsBy(rows: readonly QueryResultRow[], book?: MarkBook | null): Map<string, HistoryRow[]> {
  const by = new Map<string, HistoryRow[]>();
  for (const r of rows) {
    const k = String(r.store_order_id);
    const list = by.get(k) ?? [];
    /* at the moment the closed months' marks count it (markedAt) */
    list.push({ field: r.field === "payment" ? "payment" : "status", from: r.from_value == null ? null : String(r.from_value), to: String(r.to_value), at: markedAt(book, "h", Number(r.id), new Date(r.changed_at).getTime()) });
    by.set(k, list);
  }
  return by;
}

/** A store order's moves in and out of owing: from its status history, or (older than it) as it is now */
const owesOf = (o: OrderRow, history: readonly HistoryRow[]): StateMove[] =>
  history.length
    ? owesMoves({ pay: o.pay, status: o.status as CountedOrder["status"], payment: (o.payment === "paid" ? "paid" : o.payment === "unpaid" ? "unpaid" : "test") as CountedOrder["payment"], created: o.placed }, history)
    : owesNow(o);

/** A store order with its moves in and out of owing commission (components/orderHistory.ts owesMoves), whatever its
    status is now, for figures AS THEY STOOD at a moment (the commission statement) and the day each became a sale (the
    Wallet's sales): `delivered` is the first time it was delivered, kept whatever happened after; `history` its status
    rows (empty: older than the history, read as it is now). */
export type HistoryOrderRow = OrderRow & { owes: StateMove[]; history: HistoryRow[] };

/** Every store order of a store with its status history (order_status_history, source 'store'), for the statement and
    the Wallet's sales: an order cancelled, refunded or moved back now is still read, since it may have owed commission
    or been a sale before */
/** An order with no status history (older than it): as it is now, owing from the day it was delivered */
export const owesNow = (o: OrderRow): StateMove[] =>
  o.status === "delivered" && o.delivered !== null && !(o.pay !== "cash" && o.payment !== "paid") ? [{ at: o.delivered, on: true }] : [];

export async function historyOrdersOf(accountId: string | number, c: Q, book?: MarkBook | null): Promise<HistoryOrderRow[]> {
  const [orders, hist, marks] = await Promise.all([
    c.query(
      `SELECT o.id, o.number, o.status, o.payment_method, o.payment_status, o.subtotal, o.discount, o.total, o.commission_bp, o.commission_hours, o.commission_grace_days,
              o.created_at, COALESCE(o.first_delivered_at, o.delivered_at, CASE WHEN o.status = 'delivered' THEN COALESCE(o.ship_at, o.updated_at) END) AS delivered
         FROM store_orders o
        WHERE o.account_id = $1`,
      [accountId],
    ),
    c.query(`SELECT id, store_order_id, field, from_value, to_value, changed_at FROM order_status_history WHERE account_id = $1 AND source = 'store' ORDER BY id`, [accountId]),
    bookOf(accountId, c, book),
  ]);
  const rowsBy = historyRowsBy(hist.rows, marks);
  return orders.rows.map((r) => {
    const o: OrderRow = {
      id: String(r.id),
      number: Number(r.number),
      status: String(r.status),
      pay: r.payment_method as WalletPay,
      payment: String(r.payment_status),
      subtotal: Number(r.subtotal),
      discount: Number(r.discount),
      total: Number(r.total),
      bp: r.commission_bp == null ? null : Number(r.commission_bp),
      hours: r.commission_hours == null ? null : Number(r.commission_hours),
      grace: r.commission_grace_days == null ? null : Number(r.commission_grace_days),
      placed: new Date(r.created_at).getTime(),
      delivered: r.delivered ? new Date(r.delivered).getTime() : null,
    };
    const history = rowsBy.get(o.id) ?? [];
    const owes = owesOf(o, history);
    return { ...o, owingFrom: owingFromOf(o, owes), owes, history };
  });
}

/** What the store paid toward the commission, of all time: the payments as they are now (the commission payment entries
    of all time add up to it: paymentEntriesOf) */
export async function paidOf(accountId: string | number, c: Q): Promise<number> {
  const { rows } = await c.query(`SELECT COALESCE(sum(amount), 0) AS paid FROM payments WHERE account_id = $1 AND purpose = 'commission'`, [accountId]);
  return roundFils(Number(rows[0]?.paid ?? 0));
}

const versionOf = (amount: unknown, method: unknown, reference: unknown, paidOn: unknown, purpose: unknown): PaymentVersion => ({
  amount: roundFils(Number(amount)),
  method: String(method) as StatementPayment["method"],
  reference: String(reference ?? ""),
  paidOn: String(paidOn),
  commission: purpose === "commission",
});

/** The store's commission payment entries (components/commissionStatement.ts paymentEntries), each on the moment Bastah
    recorded it (payments.created_at) and each correction on its own moment (payment_edits): the one source the
    statement and the Wallet's "Commission paid" read. A payment corrected before payment_edits was kept counts as it is
    now, from when it was recorded. */
export async function paymentEntriesOf(accountId: string | number, c: Q, book?: MarkBook | null): Promise<StatementPayment[]> {
  const [pays, edits, marks] = await Promise.all([
    c.query(
      `SELECT p.id, p.paid_on::text AS paid_on, p.amount, p.method, p.reference, p.purpose, p.created_at FROM payments p
        WHERE p.account_id = $1
          AND (p.purpose = 'commission' OR EXISTS (SELECT 1 FROM payment_edits e WHERE e.payment_id = p.id AND (e.old_purpose = 'commission' OR e.new_purpose = 'commission')))
        ORDER BY p.created_at, p.id`,
      [accountId],
    ),
    c.query(
      `SELECT id, payment_id, at, old_amount, old_method, old_reference, old_paid_on::text AS old_paid_on, old_purpose,
              new_amount, new_method, new_reference, new_paid_on::text AS new_paid_on, new_purpose
         FROM payment_edits WHERE account_id = $1 ORDER BY at, id`,
      [accountId],
    ),
    bookOf(accountId, c, book),
  ]);
  /* each on the moment the closed months' marks count it (markedAt): one recorded after a month closed with a time
     inside it counts in a later month */
  const records: PaymentRecord[] = pays.rows.map((r) => ({ id: String(r.id), recorded: markedAt(marks, "p", Number(r.id), new Date(r.created_at).getTime()), ...versionOf(r.amount, r.method, r.reference, r.paid_on, r.purpose) }));
  const changes: PaymentEdit[] = edits.rows.map((r) => ({
    payment: String(r.payment_id),
    at: markedAt(marks, "e", Number(r.id), new Date(r.at).getTime()),
    before: versionOf(r.old_amount, r.old_method, r.old_reference, r.old_paid_on, r.old_purpose),
    after: versionOf(r.new_amount, r.new_method, r.new_reference, r.new_paid_on, r.new_purpose),
  }));
  return paymentEntries(records, changes);
}

/** The most settled rows (nothing left to pay) the Wallet's table gets; every order with commission still open is
    always listed on top of them, so "See the orders" always adds up to "Bastah commission due" */
const ROWS_MAX = 300;

/** Everything the merchant's Wallet shows (GET /api/wallet), for the Jordan days from `from` to `to` (inclusive) */
export async function walletOf(accountId: string, from: string, to: string): Promise<WalletData> {
  const c = await pool();
  const now = Date.now();
  const s = await storeCommission(accountId, c);
  const [{ commission_payee: payee, payment_methods, commission_objection: objectionSet }, shop, setupRow, orders, paid, entries, card, notice, objections, latest, every] = await Promise.all([
    readSettings(["commission_payee", "payment_methods", "commission_objection"] as const),
    c.query(`SELECT COALESCE(NULLIF(name, ''), slug, '') AS name, store_number FROM shops WHERE account_id = $1`, [accountId]),
    c.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-setup'`, [accountId]),
    ordersOf(accountId, c),
    paidOf(accountId, c),
    paymentEntriesOf(accountId, c),
    cardOf(accountId, c, s),
    c.query(`SELECT status, reason, created_at FROM commission_notices WHERE account_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`, [accountId]),
    objectionRowsOf(accountId, c),
    latestObjection(accountId, c),
    historyOrdersOf(accountId, c),
  ]);
  const held = heldFrom(objections);
  const l = ledger(orders, s, paid, now, held);
  /* the period's moments (its end: the end of `to`, or now), the commission statement's own (periodBounds) */
  const { start, end } = periodBounds(from, to, now);
  const byId = new Map(l.owed.map((x) => [x.id, x]));
  const inPeriod = (t: number) => {
    const d = dayOfTime(t);
    return d >= from && d <= to;
  };

  /* what customers paid in the period: each order on the day it first became a sale (walletSaleAt: the day Reports and
     its files count it on), which it stays even if refunded later (owner, 19 Dec 2026: last week's data never changes) */
  const byPay: Record<WalletPay, number> = { cash: 0, cliq: 0, card: 0 };
  let cashToCollect = 0;
  for (const o of every) {
    const saleAt = walletSaleAt(o);
    const sold = saleAt !== null && inPeriod(saleAt);
    if (sold) byPay[o.pay] = roundFils(byPay[o.pay] + o.total);
    /* cash orders placed in the period still on their way at its end and not already a sale in it (owner, 19-20 Dec
       2026, R17/R24: Reports' Payments "Still to collect", the one rule storeNumbers collectInPeriod; a sale moved back
       is in the period's sales, never counted again here) */
    if (o.pay === "cash" && collectInPeriod(inPeriod(o.placed), sold, walletOrderAt(o, end))) cashToCollect = roundFils(cashToCollect + o.total);
  }
  const sales = roundFils(byPay.cash + byPay.cliq + byPay.card);
  /* the commission in the period, dated by the orders' moves in and out of owing (the statement's rule, owesInPeriod:
     a move in adds its commission, a move out takes it off), so a closed month never changes later. The objection button
     shows when there is some, or something is due. */
  const moves = owesInPeriod(every, s, objections, start, end);
  const commission = fromFilsWallet(moves.rows.reduce((f, r) => f + toFils(r.fee), 0) - moves.backFils);
  /* the rates the period's commission was charged at (each order keeps the rate it was placed at; an answer to an
     objection sets an amount, not a rate): the Wallet names them when they differ from today's (R24) */
  const rates = [...new Set(moves.rows.filter((r) => !(r.held && !r.held.open && (r.held.decision === "waive" || r.held.decision === "correct"))).map((r) => r.o.bp ?? s.rateBp))].sort((a, b) => a - b);
  /* the commission payments in the period: each on the moment Bastah recorded it (the statement's rule, R15) */
  const paidInPeriod = fromFilsWallet(paidFilsBetween(entries, start, end));

  /* the table: every order whose commission is still open whenever it was placed (the "due" view; never cut), and the
     orders placed in the period, newest first; past ROWS_MAX the period's oldest settled ones are left out and the
     table says how many (rowsCut) */
  const owing = (o: OrderRow) => byId.has(o.id) && (byId.get(o.id) as Owed).covered < (byId.get(o.id) as Owed).fee;
  const newest = (a: OrderRow, b: OrderRow) => b.placed - a.placed || b.number - a.number;
  const settled = orders.filter((o) => !owing(o) && inPeriod(o.placed)).sort(newest);
  const shown = [...orders.filter(owing), ...settled.slice(0, ROWS_MAX)].sort(newest);
  const rowsCut = Math.max(0, settled.length - ROWS_MAX);
  const names = shown.length
    ? new Map(
        (await c.query(`SELECT id, customer_name FROM store_orders WHERE account_id = $1 AND id = ANY($2::bigint[])`, [accountId, shown.map((o) => o.id)])).rows.map(
          (r) => [String(r.id), String(r.customer_name ?? "")] as const,
        ),
      )
    : new Map<string, string>();
  const rows: WalletRow[] = shown.map((o) => ({
    n: o.number,
    customer: names.get(o.id) ?? "",
    pay: o.pay,
    amount: o.total,
    at: o.placed,
    ...stateOf(o, byId.get(o.id), s, now),
  }));

  /* his ways to pay now: what Bastah has on and he chose, CliQ only once it is open to him */
  const setup = cleanSetup(parseJson(setupRow.rows[0]?.value));
  const bastahOn = (["cliq", "cash", "card"] as const).filter((p) => (payment_methods as unknown as Record<string, { on: boolean }>)[p === "cash" ? "cod" : p]?.on);
  const pays = gatePays(orderPays(bastahOn as Payment[], setup?.pays), card.cliqOpen) as WalletPay[];

  /* his store number (server/storeNumber.ts), on his Bastah Card and in his transfer note; never his account id. A shop
     row without one yet (made a moment ago) gets it now. */
  const storeNumber = shop.rows[0] ? (shop.rows[0].store_number ?? (await giveStoreNumber(c, accountId))) : null;
  const n = notice.rows[0];
  return {
    store: { name: String(shop.rows[0]?.name ?? ""), number: storeNumberText(storeNumber) },
    settings: { rateBp: s.rateBp, payHours: s.payHours, graceDays: s.graceDays, silver: s.silver, gold: s.gold, black: s.black },
    payee,
    level: { delivered: card.delivered, index: card.index, cliqOpen: card.cliqOpen, kept: card.kept },
    period: { from, to, today: storeToday(), sales, byPay, commissionPaid: paidInPeriod, cashToCollect, commission, rates },
    /* pay by: only a time still ahead (a deadline already past is never shown as one); pastGrace: the late part whose
       grace period has ended (R24) */
    due: { amount: l.amount, late: l.late, pastGrace: l.pastGrace, payBy: l.nextPayBy, held: l.held },
    objection: { on: objectionSet.on, reviewDays: objectionSet.reviewDays, latest },
    notice:
      n && (n.status === "waiting" || n.status === "rejected")
        ? { status: n.status, at: new Date(n.created_at).getTime(), ...(n.status === "rejected" && n.reason ? { reason: String(n.reason) } : {}) }
        : null,
    pays,
    rows,
    rowsCut,
    now,
  };
}

/** The day a store order first became a sale, as Reports dates it (components/orderHistory.ts factsOf soldAt, from its
    status history; whatever it is now); an order older than the history as it is now: delivered on its delivery day,
    a card or CliQ order marked paid on the day it was placed; null: never a sale */
export function walletSaleAt(o: HistoryOrderRow): number | null {
  if (o.history.length) {
    const now = { status: o.status as CountedOrder["status"], channel: 1 as const, pay: o.pay, payment: storePayment(o.pay, o.status, o.payment), created: o.placed };
    return factsOf(now, o.history, [], true).soldAt ?? null;
  }
  if (o.status === "refunded" || o.status === "cancelled") return null;
  if (o.pay !== "cash" && o.payment !== "paid") return null;
  if (o.status === "delivered") return o.delivered;
  return o.pay !== "cash" ? o.placed : null;
}

/** A store order as it stood just before `t` (storeNumbers orderAt, from its status history), as the pages' rules read
    it (a store order, channel 1) */
export function walletOrderAt(o: HistoryOrderRow, t: number): CountedOrder {
  const now = { status: o.status as CountedOrder["status"], channel: 1 as const, pay: o.pay, payment: storePayment(o.pay, o.status, o.payment), created: o.placed };
  const facts = o.history.length ? factsOf(now, o.history, [], true) : undefined;
  return orderAt({ ...now, ...(facts ? { facts } : {}) } as unknown as CountedOrder, t);
}

const fromFilsWallet = (f: number): number => (f === 0 ? 0 : f / 1000);

/** The store's latest objection, for the Wallet's strip: while it is open, and for OBJECTION_SHOWN_DAYS after Bastah
    answered it */
export async function latestObjection(accountId: string | number, q?: Q): Promise<ObjectionBrief | null> {
  const { rows } = await (await pool(q)).query(
    `SELECT ob.id, ob.status, ob.result, ob.amount, ob.created_at, ob.reviewed_at,
            (SELECT count(*)::int FROM commission_objection_orders oo WHERE oo.objection_id = ob.id) AS count
       FROM commission_objections ob
      WHERE ob.account_id = $1 AND (ob.status = 'open' OR ob.reviewed_at > now() - make_interval(days => $2))
      ORDER BY ob.created_at DESC, ob.id DESC LIMIT 1`,
    [accountId, OBJECTION_SHOWN_DAYS],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    n: Number(r.id),
    status: r.status === "open" ? "open" : "answered",
    result: (r.result ?? null) as ObjectionResult | null,
    at: new Date(r.created_at).getTime(),
    amount: roundFils(Number(r.amount)),
    count: Number(r.count),
  };
}

function parseJson(v: unknown): unknown {
  if (typeof v !== "string") return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}
