import type { CommissionPayee, CommissionSettings } from "./diwan/platformSettings";
import { percentOf } from "./moneyText";

/* Dukkan's commission and the Dukkan Card: the rules the server (server/commission.ts), the merchant's Wallet
   (components/Wallet.tsx) and Diwan share. Plain TypeScript, no browser or server APIs.

   The money flow (owner, 12 Dec 2026): customers pay the merchant directly (cash on delivery, CliQ to his own account);
   Dukkan never holds their money. The merchant owes Dukkan a commission on each delivered order, and pays it within
   payHours, counted from the end of the store's return period for that order, or from delivery when the store has none.
   A returned (refunded) order owes nothing. After payHours the commission is late with no further notice, then the grace
   period runs (graceDays). Pausing a store or going to court is only in the terms: nothing here does either.

   The Dukkan Card: a store's card rises with its delivered orders. Orange from the start (cash on delivery), Silver at
   `silver` (it opens CliQ for the store's customers), Gold at `gold` and Black at `black` (perks coming soon). Card
   (Visa/Mastercard) and Apple Pay are "coming soon" and are not tied to the cards. */

export const LEVELS = ["orange", "silver", "gold", "black"] as const;
export type LevelKey = (typeof LEVELS)[number];
/** The card that opens CliQ (Silver) */
export const CLIQ_LEVEL = 1;

/** The delivered orders each card needs, Orange first (0) */
export const thresholdsOf = (s: Pick<CommissionSettings, "silver" | "gold" | "black">): [number, number, number, number] => [0, s.silver, s.gold, s.black];

/** The card a store with `delivered` orders holds (0 Orange … 3 Black) */
export function levelOf(delivered: number, s: Pick<CommissionSettings, "silver" | "gold" | "black">): 0 | 1 | 2 | 3 {
  const t = thresholdsOf(s);
  return delivered >= t[3] ? 3 : delivered >= t[2] ? 2 : delivered >= t[1] ? 1 : 0;
}

/** Dukkan's commission on one order: `rateBp` hundredths of a percent of `base` (the order's products after its
    discount, without the delivery fee), to the fils (moneyText percentOf's rounding) */
export const commissionOf = (base: number, rateBp: number): number => percentOf(Math.max(0, base), rateBp / 100);

/** The rate as people read it: "2.5", "3", "2.75" (a percent, Latin digits) */
export const rateText = (rateBp: number): string => String(Math.round(rateBp) / 100);

/* Where one order's commission stands:
   return  still inside the store's return period (the hours to pay have not started)
   after   not delivered yet: nothing is owed until it is
   due     owed, inside the hours to pay (hoursLeft)
   paid    covered by the commission payments Dukkan confirmed
   late    the hours to pay passed: late, inside the grace period (graceLeft days) or past it (graceLeft 0)
   back    returned (refunded): no commission */
export type CommissionState = "return" | "after" | "due" | "paid" | "late" | "back";

export type WalletPay = "cash" | "cliq" | "card";

/** One order on the Wallet's payments table */
export type WalletRow = {
  /* the order's number, as on the Orders page */
  n: number;
  customer: string;
  pay: WalletPay;
  amount: number;
  /* Dukkan's commission on it; null for a returned order */
  fee: number | null;
  state: CommissionState;
  hoursLeft?: number;
  graceLeft?: number;
  /* when it was placed (ms) */
  at: number;
};

/** What the Wallet page shows (GET /api/wallet) */
export type WalletData = {
  /* the store's name on the card, and its number: the last digits on the card and what goes in the transfer note */
  store: { name: string; number: string };
  settings: CommissionSettings;
  payee: CommissionPayee;
  /* the card: delivered orders (all time), the card held, whether CliQ is open to its customers and whether that is
     because the store had CliQ on before the cards (kept on) */
  level: { delivered: number; index: 0 | 1 | 2 | 3; cliqOpen: boolean; kept: boolean };
  /* the period asked for (Jordan days, inclusive) and its money: what customers paid (by way to pay too), the commission
     Dukkan confirmed received in it, and cash orders not delivered yet */
  period: { from: string; to: string; today: string; sales: number; byPay: Record<WalletPay, number>; commissionPaid: number; cashToCollect: number };
  /* what is owed now, of all time (never follows the period): the amount, the late part of it, and the time to pay by */
  due: { amount: number; late: number; payBy: number | null };
  /* the newest payment notice the merchant sent: waiting for Dukkan, or rejected with the reason staff gave (until a new one) */
  notice: { status: "waiting" | "rejected"; at: number; reason?: string } | null;
  /* the ways to pay the store has on now (his choice of what Dukkan has on, CliQ only once it is open) */
  pays: WalletPay[];
  rows: WalletRow[];
  now: number;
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
