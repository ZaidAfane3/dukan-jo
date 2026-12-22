import type { CardSettings } from "./diwan/platformSettings";

/* The Bastah Card and the Wallet's data: what the server (server/wallet.ts), the merchant's Wallet
   (components/Wallet.tsx) and Diwan share. Plain TypeScript, no browser or server APIs.

   Customers pay the merchant directly (cash on delivery, CliQ to his own account); Bastah never holds their money.

   The Bastah Card: a store's card rises with its delivered orders. Purple from the start (cash on delivery), Silver at
   `silver` (it opens CliQ for the store's customers), Gold at `gold` and Black at `black` (perks coming soon). Card
   (Visa/Mastercard) and Apple Pay are "coming soon" and are not tied to the cards. */

/** The card that opens CliQ (Silver) */
export const CLIQ_LEVEL = 1;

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
  /* when it was placed (ms) */
  at: number;
};

/** What the Wallet page shows (GET /api/wallet) */
export type WalletData = {
  /* the store's name on the card, and its store number (server/storeNumber.ts: its own random 5 digits, not its account
     id; "" when there is none, the tour): the digits on the card */
  store: { name: string; number: string };
  settings: CardSettings;
  /* the card: delivered orders (all time), the card held, whether CliQ is open to its customers and whether that is
     because the store had CliQ on before the cards (kept on) */
  level: { delivered: number; index: 0 | 1 | 2 | 3; cliqOpen: boolean; kept: boolean };
  /* the period asked for (Jordan days, inclusive) and its money: what customers paid (by way to pay too), and cash
     orders not delivered yet */
  period: { from: string; to: string; today: string; sales: number; byPay: Record<WalletPay, number>; cashToCollect: number };
  /* the ways to pay the store has on now (his choice of what Bastah has on, CliQ only once it is open) */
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
