import type { CommissionPayee, CommissionSettings } from "./diwan/platformSettings";
import { percentOf, roundFils } from "./moneyText";

/* Bastah's commission and the Bastah Card: the rules the server (server/commission.ts), the merchant's Wallet
   (components/Wallet.tsx) and Diwan share. Plain TypeScript, no browser or server APIs.

   The money flow (owner, 12 Dec 2026): customers pay the merchant directly (cash on delivery, CliQ to his own account);
   Bastah never holds their money. The merchant owes Bastah a commission on each delivered order, and pays it within
   payHours, counted from the end of the store's return period for that order, or from delivery when the store has none.
   A returned (refunded) order owes nothing. After payHours the commission is late with no further notice, then the grace
   period runs (graceDays). Pausing a store or going to court is only in the terms: nothing here does either.

   The Bastah Card: a store's card rises with its delivered orders. Purple from the start (cash on delivery), Silver at
   `silver` (it opens CliQ for the store's customers), Gold at `gold` and Black at `black` (perks coming soon). Card
   (Visa/Mastercard) and Apple Pay are "coming soon" and are not tied to the cards. */

export const LEVELS = ["orange", "silver", "gold", "black"] as const;
/** The card that opens CliQ (Silver) */
export const CLIQ_LEVEL = 1;

/** The delivered orders each card needs, Purple first (0) */
export const thresholdsOf = (s: Pick<CommissionSettings, "silver" | "gold" | "black">): [number, number, number, number] => [0, s.silver, s.gold, s.black];

/** The card a store with `delivered` orders holds (0 Purple … 3 Royal) */
export function levelOf(delivered: number, s: Pick<CommissionSettings, "silver" | "gold" | "black">): 0 | 1 | 2 | 3 {
  const t = thresholdsOf(s);
  return delivered >= t[3] ? 3 : delivered >= t[2] ? 2 : delivered >= t[1] ? 1 : 0;
}

/** Bastah's commission on one order: `rateBp` hundredths of a percent of `base` (the order's products after its
    discount, without the delivery fee), to the fils (moneyText percentOf's rounding) */
export const commissionOf = (base: number, rateBp: number): number => percentOf(Math.max(0, base), rateBp / 100);

/** One delivered order's commission as everything counts it (the Wallet's ledger, server/commission.ts; the merchant's
    order rows that Reports sums, server/storeOrders.ts merchantRow): Bastah's answer to an objection on it when that
    answer changed it (`answered`: 0 waived, or the corrected amount), else its products after the discount at its rate */
export const orderCommission = (base: number, rateBp: number, answered: number | null = null): number => answered ?? commissionOf(base, rateBp);

/** One dated change of an order's commission (whole fils, signed): `d` +1 it began to owe (delivered and paid), −1 it
    stopped (refunded, cancelled or moved back), 0 Bastah's answer to an objection on it (the difference it made).
    `answered`: the amount is the one Bastah's answer set. */
export type CommissionMove = { at: number; d: 1 | -1 | 0; fils: number; answered: boolean };

/** An order's commission, each change on its own day (owner, 19 Dec 2026: "last week's data never changes"; the one rule
    Reports' commission, its Summary, profit and files read): the commission `was` (at its kept rate) each time it began
    or stopped owing (`owes`: its moves, oldest first), and Bastah's answer to an objection on it (`answer`: the fee it
    set, 0 when waived, and when it was given) as its own entry ON THE ANSWER DAY: the answer's fee − `was`, when the
    order owed then; moves after the answer go at the answer's fee. So an answer never changes the period the order was
    delivered in, and over all time the entries add up to what the Wallet's ledger counts for it now. The commission
    statement's `adjusted` line (server/commissionStatement.ts) is the same difference, seen from its balances. An answer
    with no time known (none here: commission_objections.reviewed_at is set with every answer) counts from the start. */
export function commissionMoves(owes: readonly { at: number; on: boolean }[], was: number, answer: { fee: number; at: number | null } | null): CommissionMove[] {
  const fils = (v: number) => Math.round(roundFils(v) * 1000);
  const before = fils(was);
  if (!answer || answer.at === null) {
    const f = answer ? fils(answer.fee) : before;
    return owes.map((m) => ({ at: m.at, d: m.on ? 1 : -1, fils: (m.on ? 1 : -1) * f, answered: !!answer }));
  }
  const t = answer.at;
  const after = fils(answer.fee);
  let owing = false;
  const out: CommissionMove[] = owes.map((m) => {
    const late = m.at > t;
    if (!late) owing = m.on;
    const f = late ? after : before;
    return { at: m.at, d: m.on ? 1 : -1, fils: (m.on ? 1 : -1) * f, answered: late };
  });
  if (owing && after !== before) out.push({ at: t, d: 0, fils: after - before, answered: true });
  return out.sort((a, b) => a.at - b.at);
}

/** The rate as people read it: "2.5", "3", "2.75" (a percent, Latin digits) */
export const rateText = (rateBp: number): string => String(Math.round(rateBp) / 100);

/* Where one order's commission stands:
   return  still inside the store's return period (the hours to pay have not started)
   after   not delivered yet: nothing is owed until it is
   due     owed, inside the hours to pay (hoursLeft)
   paid    covered by the commission payments Bastah confirmed
   late    the hours to pay passed: late, inside the grace period (graceLeft days) or past it (graceLeft 0)
   back    returned (refunded): no commission
   held    disputed in his open objection: set aside, not due and never late until Bastah answers
   waived  Bastah waived it when it answered his objection */
export type CommissionState = "return" | "after" | "due" | "paid" | "late" | "back" | "held" | "waived";

export type WalletPay = "cash" | "cliq" | "card";

/** One order on the Wallet's payments table */
export type WalletRow = {
  /* the order's number, as on the Orders page */
  n: number;
  customer: string;
  pay: WalletPay;
  amount: number;
  /* Bastah's commission on it; null for a returned order */
  fee: number | null;
  /* due or late and partly paid already: what is left of it to pay (fee less what the confirmed payments cover) */
  left?: number;
  state: CommissionState;
  hoursLeft?: number;
  graceLeft?: number;
  /* when it was placed (ms) */
  at: number;
};

/** What the Wallet page shows (GET /api/wallet) */
export type WalletData = {
  /* the store's name on the card, and its store number (server/storeNumber.ts: its own random 5 digits, not its account
     id; "" when there is none, the tour): the digits on the card and what goes in the transfer note */
  store: { name: string; number: string };
  settings: CommissionSettings;
  payee: CommissionPayee;
  /* the card: delivered orders (all time), the card held, whether CliQ is open to its customers and whether that is
     because the store had CliQ on before the cards (kept on) */
  level: { delivered: number; index: 0 | 1 | 2 | 3; cliqOpen: boolean; kept: boolean };
  /* the period asked for (Jordan days, inclusive) and its money: what customers paid (by way to pay too), the commission
     Bastah confirmed received in it, and cash orders not delivered yet */
  period: {
    from: string; to: string; today: string; sales: number; byPay: Record<WalletPay, number>; commissionPaid: number; cashToCollect: number; commission: number;
    /* the rates (hundredths of a percent) the period's commission was charged at: each order keeps the rate it was placed
       at, so they may differ from today's (settings.rateBp); left out: not known (the tour, a guest) */
    rates?: number[];
  };
  /* what is owed now, of all time (never follows the period): the amount, the late part of it and the part of that whose
     grace period has ended too (pastGrace), the next time to pay by still ahead (null: none; never a time already past),
     and the commission set aside while his objection is open (not in the amount) */
  due: { amount: number; late: number; pastGrace: number; payBy: number | null; held: number };
  /* objecting to the commission: whether he may raise a new one (Diwan's switch), the working days an answer usually
     takes, and his latest objection while it is open or for a while after it was answered (OBJECTION_SHOWN_DAYS) */
  objection: { on: boolean; reviewDays: number; latest: ObjectionBrief | null };
  /* the newest payment notice the merchant sent: waiting for Bastah, or rejected with the reason staff gave (until a new one) */
  notice: { status: "waiting" | "rejected"; at: number; reason?: string } | null;
  /* the ways to pay the store has on now (his choice of what Bastah has on, CliQ only once it is open) */
  pays: WalletPay[];
  /* the table's orders: every one with commission still open, and the period's newest settled ones; rowsCut: how many
     of the period's older settled ones were left out (the table says so) */
  rows: WalletRow[];
  rowsCut: number;
  now: number;
};

/* ---------- objecting to the commission («اعترض على العمولة»: components/WalletObjection.tsx, server/objections.ts) ---------- */

/** Why the merchant disputes one order's commission */
export const OBJECTION_REASONS = ["cancelled", "returned", "not_delivered", "wrong_amount", "other"] as const;
export type ObjectionReason = (typeof OBJECTION_REASONS)[number];
/** What Bastah decided for one disputed order */
export type ObjectionDecision = "waive" | "correct" | "keep";
export type ObjectionResult = "accepted" | "partly" | "rejected";
/** The most a merchant writes in his objection's note */
export const OBJECTION_NOTE_MAX = 500;
/** How long after Bastah answered the Wallet still shows the answered objection beside the commission (a display choice,
    not a money rule) */
export const OBJECTION_SHOWN_DAYS = 30;

/** The Wallet strip's view of his latest objection: its case number, where it stands, when, how many orders and how much */
export type ObjectionBrief = { n: number; status: "open" | "answered"; result: ObjectionResult | null; at: number; amount: number; count: number };

/** One line of the objection page's statement: a delivered order behind the commission and its math (base × rate = fee) */
export type TapeLine = {
  /* the order's number, when it was delivered (ms), when its commission is due (ms: delivered + return period + pay time) */
  n: number;
  at: number;
  dueAt: number;
  /* its products after the discount, without delivery; its own saved rate (hundredths of a percent) */
  base: number;
  bp: number;
  /* the commission counted for it now (after an answered objection), and Bastah's count before that if it changed */
  fee: number;
  was?: number;
  /* how much of it the confirmed payments cover */
  covered: number;
  state: "paid" | "due" | "late" | "held" | "waived";
  /* a late one whose grace period has ended (its own kept grace days: owner, 20 Dec 2026, R24) */
  graceEnded?: true;
  /* already in an objection (an order is objected to once) */
  objected: boolean;
};
/** "Your numbers" above the statement: all time */
export type ObjectionStats = { delivered: number; sales: number; owed: number; paid: number; due: number; weeks: number[] };
/** One disputed order of a case, with Bastah's answer once there is one */
export type ObjectionLine = { n: number; fee: number; reason: ObjectionReason; claimed: number | null; decision: ObjectionDecision | null; corrected: number | null };
/** A case as the merchant sees it on his stub */
export type ObjectionCase = ObjectionBrief & { answeredAt: number | null; answer: string; note: string; file: string; lines: ObjectionLine[] };
/** GET /api/wallet/objection */
export type ObjectionData = {
  /* every order still owing, and the period's paid ones; tapeCut: how many of the oldest paid ones were left out (the
     statement says so) */
  tape: TapeLine[];
  tapeCut: number;
  stats: ObjectionStats;
  latest: ObjectionCase | null;
  on: boolean;
  reviewDays: number;
  /* the store's rate now, and where it comes from: its own (set by Bastah's team on its Diwan page) or Bastah's rate */
  rateBp: number;
  rateOwn: boolean;
};

/** The words for hours, days and orders, with Arabic's counting forms */
export function hoursText(n: number, lang: "en" | "ar"): string {
  if (lang !== "ar") return `${n} ${n === 1 ? "hour" : "hours"}`;
  const r = n % 100;
  return n === 1 ? "ساعة" : n === 2 ? "ساعتان" : r >= 3 && r <= 10 ? `${n} ساعات` : `${n} ساعة`;
}
export function daysText(n: number, lang: "en" | "ar"): string {
  if (lang !== "ar") return `${n} ${n === 1 ? "day" : "days"}`;
  const r = n % 100;
  return n === 1 ? "يوم واحد" : n === 2 ? "يومان" : r >= 3 && r <= 10 ? `${n} أيام` : `${n} يومًا`;
}
export function ordersText(n: number, lang: "en" | "ar"): string {
  if (lang !== "ar") return `${n} ${n === 1 ? "order" : "orders"}`;
  const r = n % 100;
  if (n === 1) return "طلب واحد";
  if (n === 2) return "طلبان";
  if (r >= 3 && r <= 10) return `${n} طلبات`;
  if (r >= 11) return `${n} طلبًا`;
  return `${n} طلب`;
}
export function deliveredText(n: number, lang: "en" | "ar"): string {
  if (lang !== "ar") return `${ordersText(n, lang)} delivered`;
  const r = n % 100;
  return `${ordersText(n, lang)} ${n === 1 ? "مُسلَّم" : n === 2 ? "مُسلَّمان" : r >= 3 && r <= 10 ? "مُسلَّمة" : r >= 11 ? "مُسلَّمًا" : "مُسلَّم"}`;
}
