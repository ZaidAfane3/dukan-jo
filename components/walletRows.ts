import { ordersText, type WalletPay, type WalletRow } from "./bastahCard";
import { roundFils } from "./moneyText";
import { collectInPeriod, fromFils, saleState, toFils, type CountedOrder } from "./storeNumbers";

/* The Wallet's money and its payments table for a period, one rule for a real store (server/wallet.ts walletOf) and the
   tour (Wallet.tsx tourWallet). Plain TypeScript: no React, no browser, no database. */

/** The most rows the table gets; the table says how many older ones were left out */
export const ROWS_MAX = 300;

export type WalletEntry = {
  n: number;
  pay: WalletPay;
  total: number;
  placed: number;
  /* the day it first became a sale (null: never) */
  saleAt: number | null;
  /* the order now, and as it stood at the period's end */
  now: Pick<CountedOrder, "status" | "channel" | "pay" | "payment">;
  atEnd: () => Pick<CountedOrder, "status" | "channel" | "pay" | "payment">;
};
export type WalletPick<T> = { o: T; at: number; due: boolean };

/** - "Your sales": each order on the day it first became a sale (the day Reports counts it on), which it stays even if
      refunded later (owner, 19 Dec 2026: last week's data never changes).
    - "Collected on delivery": cash orders placed in the period still on their way at its end and not already a sale in it
      (owner, 19-20 Dec 2026, R17/R24: Reports' Payments "Still to collect", collectInPeriod).
    - the table: exactly those orders, so its sold rows add up to the first and its `due` rows to the second; newest
      first, past ROWS_MAX the oldest left out and counted, all together (`rowsCut`) and of each way to pay (`rowsCutBy`). */
export function walletPeriod<T extends WalletEntry>(orders: readonly T[], inPeriod: (t: number) => boolean) {
  const by: Record<WalletPay, number> = { cash: 0, cliq: 0, card: 0 };
  let due = 0;
  const all: WalletPick<T>[] = [];
  for (const o of orders) {
    const sold = o.saleAt !== null && inPeriod(o.saleAt);
    if (sold) {
      by[o.pay] += toFils(o.total);
      all.push({ o, at: o.saleAt as number, due: false });
    } else if (o.pay === "cash" && inPeriod(o.placed) && collectInPeriod(true, false, o.atEnd())) {
      due += toFils(o.total);
      all.push({ o, at: o.placed, due: true });
    }
  }
  all.sort((a, b) => b.at - a.at || b.o.n - a.o.n);
  const picks = all.slice(0, ROWS_MAX);
  const rowsCutBy: Record<WalletPay, number> = { cash: 0, cliq: 0, card: 0 };
  for (const x of all.slice(ROWS_MAX)) rowsCutBy[x.o.pay] += 1;
  return {
    sales: fromFils(by.cash + by.cliq + by.card),
    byPay: { cash: fromFils(by.cash), cliq: fromFils(by.cliq), card: fromFils(by.card) },
    cashToCollect: fromFils(due),
    picks,
    rowsCut: all.length - picks.length,
    rowsCutBy,
  };
}

type Lang = "en" | "ar";
/** The table's tab: every payment, or one way to pay */
export type WalletTab = "all" | WalletPay;
const WAY: Record<WalletPay, Record<Lang, string>> = {
  cash: { ar: "نقدًا عند الاستلام", en: "cash on delivery" },
  cliq: { ar: "عبر كليك", en: "CliQ" },
  card: { ar: "بالبطاقة", en: "card" },
};

/** The note under a tab's rows: how many of its older orders are not in the table; null: none, or (a way's tab) the
    server that answered didn't count them by way */
export function rowsCutText(d: { rowsCut: number; rowsCutBy?: Record<WalletPay, number> }, tab: WalletTab, lang: Lang): string | null {
  const n = tab === "all" ? d.rowsCut : (d.rowsCutBy?.[tab] ?? 0);
  if (!(n > 0)) return null;
  if (lang === "ar") return `لا يظهر هنا ${ordersText(n, "ar")}${tab === "all" ? "" : ` ${WAY[tab].ar}`} من أوائل هذه الفترة.`;
  const orders = tab === "all" ? ordersText(n, "en") : ordersText(n, "en").replace(" ", ` ${WAY[tab].en} `);
  return `${orders} from earlier in this period ${n === 1 ? "isn't" : "aren't"} shown here.`;
}

/** A tab with no payments: which way, and in which period (Wallet.tsx periodOf: today, this month, a picked day, picked days) */
export function noPaymentsText(tab: WalletTab, kind: "day" | "month" | "date" | "range", lang: Lang): string {
  const when = {
    day: { ar: "اليوم بعد", en: "today yet" },
    month: { ar: "هذا الشهر بعد", en: "this month yet" },
    date: { ar: "في هذا اليوم", en: "on this day" },
    range: { ar: "في هذه الفترة", en: "in this period" },
  }[kind][lang];
  if (lang === "ar") return `لا دفعات${tab === "all" ? "" : ` ${WAY[tab].ar}`} ${when}.`;
  return `No ${tab === "all" ? "" : `${WAY[tab].en} `}payments ${when}.`;
}

/** One row of the table. `given`: what was given back of the order (undefined: no refund kept). An order still to
    collect at the period's end says only that: what happened to it later is a later period's. */
export function walletRow({ o, at, due }: WalletPick<WalletEntry>, customer: string, given: number | undefined): WalletRow {
  const row = { n: o.n, customer, pay: o.pay, amount: o.total, at };
  if (due) return { ...row, due: true };
  const off = o.now.status !== "refunded" && saleState(o.now) !== "sale";
  return { ...row, ...backOf(o.now.status, o.total, given), ...(off ? { off: o.now.status } : {}) };
}

/** What the table says was given back of an order: all of it (`back`), or only `part` of it; a refunded one given back less
    than it cost says both. `given`: its refunds together (none kept: a refund from before they were, the whole order). */
export function backOf(status: string, total: number, given: number | undefined): Pick<WalletRow, "back" | "part"> {
  if (status === "refunded") return { back: true, ...(given !== undefined && given < total ? { part: roundFils(given) } : {}) };
  return given ? { part: roundFils(given) } : {};
}
