import {
  OBJECTION_REASONS, type ObjectionCase, type ObjectionData, type ObjectionDecision, type ObjectionLine, type ObjectionReason, type ObjectionResult, type TapeLine,
} from "@/components/commission";
import { latin } from "@/components/digits";
import { storeToday } from "@/components/records";
import { roundFils } from "@/components/moneyText";
import { heldOf, ledger, ordersOf, paidOf, storeCommission, type OrderRow, type Q } from "./commission";
import { db } from "./db";
import { readSettings } from "./settings";

/* A merchant's objection to Bastah's commission («اعترض على العمولة» on his Wallet; the spec: docs/commission-objection-spec.md).
   Before he objects, his Wallet prints everything the commission was counted from (the audit tape: each delivered order's
   math) and his numbers; then he flags the orders he disputes, with a reason each, and raises it. Diwan answers it per
   order: waive, correct the amount, or keep it. The ledger (server/commission.ts) sets the disputed orders aside while it
   is open and counts the answer after; the orders themselves are never changed. */

const WEEK = 7 * 86_400_000;
/** The most paid lines the tape prints: every order still owing is always printed, then the period's newest paid ones up
    to this many (the statement says how many more were left out) */
const TAPE_MAX = 200;
/** The weeks the "Your numbers" sparkline shows */
const WEEKS = 8;

/** What the objection page shows (GET /api/wallet/objection): the statement (every order still owing, and the period's
    paid ones), his numbers of all time and his latest case */
export async function objectionData(accountId: string, from: string, to: string): Promise<ObjectionData> {
  const c = (await db()) as unknown as Q;
  const now = Date.now();
  const s = await storeCommission(accountId, c);
  const [{ commission_objection: set }, orders, paid, held, latest] = await Promise.all([
    readSettings(["commission_objection"] as const),
    ordersOf(accountId, c),
    paidOf(accountId, c),
    heldOf(accountId, c),
    caseOf(accountId, c),
  ]);
  const l = ledger(orders, s, paid, now, held);
  const byId = new Map(orders.map((o) => [o.id, o] as const));
  const inPeriod = (t: number) => {
    const d = storeToday(new Date(t));
    return d >= from && d <= to;
  };
  /* each order is dated by when it began to owe (owingFromOf: a card or CliQ order marked paid after delivery, from then;
     one delivered again after a refund or a move back, from then: R24), the moment the Wallet's period commission and the
     statement count it at, so a period's tape lists exactly the orders they count in it (owner, 20 Dec 2026, R36) */
  const began = (o: OrderRow) => o.owingFrom ?? (o.delivered as number);
  const lines: TapeLine[] = [];
  for (const x of l.owed) {
    const o = byId.get(x.id);
    if (!o || o.delivered === null) continue;
    const owing = x.covered < x.fee;
    if (!owing && !inPeriod(began(o))) continue;
    lines.push({
      n: o.number,
      /* the day it was delivered, as the statement's row writes it (stintDeliveredAt: delivered again, that day) */
      at: o.stintDelivered ?? o.delivered,
      dueAt: x.dueAt,
      base: roundFils(o.subtotal - o.discount),
      bp: o.bp ?? s.rateBp,
      fee: x.fee,
      ...(x.was !== null ? { was: x.was } : {}),
      covered: x.covered,
      state: x.open ? "held" : x.decision === "waive" ? "waived" : !owing ? "paid" : x.dueAt <= now ? "late" : "due",
      ...(owing && !x.open && x.decision !== "waive" && x.dueAt + x.graceDays * 86_400_000 <= now ? { graceEnded: true as const } : {}),
      objected: held.has(x.id),
    });
  }
  /* every order still owing, and the newest paid ones when there are too many, printed oldest first, as a till roll */
  const done = (x: TapeLine) => x.state === "paid" || x.state === "waived";
  const settled = lines.filter(done).sort((a, b) => b.at - a.at);
  const tape = [...lines.filter((x) => !done(x)), ...settled.slice(0, TAPE_MAX)].sort((a, b) => a.at - b.at || a.n - b.n);
  const tapeCut = Math.max(0, settled.length - TAPE_MAX);

  /* his numbers, of all time: the delivered orders that carry commission, their products after discount, the commission
     on them, what he paid, what is due now, and the commission of each of the last 8 weeks (oldest first) */
  const weeks = Array.from({ length: WEEKS }, () => 0);
  let sales = 0;
  for (const x of l.owed) {
    const o = byId.get(x.id);
    if (!o) continue;
    sales += o.subtotal - o.discount;
    const ago = Math.floor((now - began(o)) / WEEK);
    if (ago >= 0 && ago < WEEKS) weeks[WEEKS - 1 - ago] = roundFils(weeks[WEEKS - 1 - ago] + x.fee);
  }
  return {
    tape,
    tapeCut,
    stats: { delivered: l.owed.length, sales: roundFils(sales), owed: l.total, paid, due: l.amount, weeks },
    latest,
    on: set.on,
    reviewDays: set.reviewDays,
    rateBp: s.rateBp,
    rateOwn: s.own.rateBp !== undefined,
  };
}

/** The store's latest objection as his case page shows it (any age), or null */
export async function caseOf(accountId: string | number, c?: Q): Promise<ObjectionCase | null> {
  const q = c ?? ((await db()) as unknown as Q);
  const { rows } = await q.query(
    `SELECT id, status, result, amount, note, file_name, answer, created_at, reviewed_at FROM commission_objections WHERE account_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`,
    [accountId],
  );
  const r = rows[0];
  if (!r) return null;
  const lines = await linesOf(q, r.id);
  return {
    n: Number(r.id),
    status: r.status === "open" ? "open" : "answered",
    result: (r.result ?? null) as ObjectionResult | null,
    at: new Date(r.created_at).getTime(),
    answeredAt: r.reviewed_at ? new Date(r.reviewed_at).getTime() : null,
    amount: roundFils(Number(r.amount)),
    count: lines.length,
    answer: r.status === "open" ? "" : String(r.answer ?? ""),
    note: String(r.note ?? ""),
    /* the proof's name only (the file itself is for Bastah's team) */
    file: String(r.file_name ?? ""),
    lines,
  };
}

/** One case's disputed orders, by order number */
export async function linesOf(q: Q, objectionId: string | number): Promise<ObjectionLine[]> {
  const { rows } = await q.query(
    `SELECT number, fee, reason, claimed, decision, corrected FROM commission_objection_orders WHERE objection_id = $1 ORDER BY number`,
    [objectionId],
  );
  return rows.map((r) => ({
    n: Number(r.number),
    fee: roundFils(Number(r.fee)),
    reason: r.reason as ObjectionReason,
    claimed: r.claimed == null ? null : roundFils(Number(r.claimed)),
    decision: (r.decision ?? null) as ObjectionDecision | null,
    corrected: r.corrected == null ? null : roundFils(Number(r.corrected)),
  }));
}

/** An amount of money typed or sent ("4", "4.5", "4.250", Arabic digits too) as a number to the fils, or null */
export function filsOf(v: unknown, max = 1_000_000): number | null {
  const t = typeof v === "number" ? String(v) : typeof v === "string" ? latin(v).replace(/[٫,]/g, ".").trim() : "";
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= max ? roundFils(n) : null;
}

export const isReason = (v: unknown): v is ObjectionReason => typeof v === "string" && (OBJECTION_REASONS as readonly string[]).includes(v);

/** The answer's overall result from its decisions: accepted when no order is kept, rejected when every order is */
export function resultOf(decisions: ObjectionDecision[]): ObjectionResult {
  const kept = decisions.filter((d) => d === "keep").length;
  return kept === 0 ? "accepted" : kept === decisions.length ? "rejected" : "partly";
}
