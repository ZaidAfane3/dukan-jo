import type { CardSettings } from "./diwan/platformSettings";
import type { StatusKey } from "./ordersContent";

/* The Bastah Card and the Wallet's data: what the server (server/wallet.ts), the merchant's Wallet
   (components/Wallet.tsx) and Diwan share. Plain TypeScript, no browser or server APIs.

   Customers pay the merchant directly (cash on delivery, CliQ to his own account); Bastah never holds their money.

   The Bastah Card: a store's card rises with its delivered orders: Purple from the start, Silver at `silver`, Gold at
   `gold` and Black (Royal) at `black`, whose perks are coming soon. Cash on delivery and CliQ are open to every store
   from its first day (owner, 22 Dec 2026). Card (Visa/Mastercard) and Apple Pay are "coming soon". */


/** The delivered orders each card needs, Purple first (0) */
export const thresholdsOf = (s: CardSettings): [number, number, number, number] => [0, s.silver, s.gold, s.black];

/** The card a store with `delivered` orders holds (0 Purple … 3 Royal) */
export function levelOf(delivered: number, s: CardSettings): 0 | 1 | 2 | 3 {
  const t = thresholdsOf(s);
  return delivered >= t[3] ? 3 : delivered >= t[2] ? 2 : delivered >= t[1] ? 1 : 0;
}

export type WalletPay = "cash" | "cliq" | "card";

/** One order on the Wallet's payments table */
export type WalletRow = {
  /* the order's number, as on the Orders page */
  n: number;
  customer: string;
  pay: WalletPay;
  amount: number;
  /* returned (refunded) */
  back?: true;
  /* some of it returned, or a refund lower than the order: what was really given back (JOD) */
  part?: number;
  /* cash still to collect at the period's end: not in "Your sales" but in "Collected on delivery" */
  due?: true;
  /* a sale of the period that is one no more without a refund (cancelled, or moved back): its status now */
  off?: StatusKey;
  /* the day it is listed on (ms): the day it was sold, or placed when it is still to collect */
  at: number;
};

/** What the Wallet page shows (GET /api/wallet) */
export type WalletData = {
  /* the store's name on the card, and its store number (server/storeNumber.ts: its own random 5 digits, not its account
     id; "" when there is none, the tour): the digits on the card */
  store: { name: string; number: string };
  settings: CardSettings;
  /* the card: delivered orders (all time) and the card held */
  level: { delivered: number; index: 0 | 1 | 2 | 3 };
  /* the period asked for (Jordan days, inclusive) and its money: what customers paid (by way to pay too), and cash
     orders not delivered yet */
  period: { from: string; to: string; today: string; sales: number; byPay: Record<WalletPay, number>; cashToCollect: number };
  /* the ways to pay the store has on now (his choice of what Bastah has on) */
  pays: WalletPay[];
  /* the table's orders: the period's newest; rowsCut: how many of its older ones were left out (the table says so) */
  rows: WalletRow[];
  rowsCut: number;
  now: number;
};

/** The words for a count of orders, with Arabic's counting forms */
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
