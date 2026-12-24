/* The numbers a real merchant sees on the home page and in Reports, worked out from his own orders and products (the
   ones saved under "seen-orders" and "seen-products"). The platform tour keeps its made-up numbers and never comes here.

   No React and no browser APIs: plain functions over cleaned records, so the home page and Reports always agree, and a
   small script can check them (only plain modules are imported: no React, no browser).

   Money is in JOD, added up in whole fils (1 JOD = 1000 fils, toFils) and turned back into JOD once at the end, so no
   fraction of a fils is ever left over or lost. Every day and period is a Jordan day (jordanTime.ts), wherever the
   browser is. What an order kept from the moment it happened (the cost of a line at sale, a waived delivery fee, the
   day it became a sale) is read only through orderFacts.ts. */

import type { Order, Product } from "./records";
import type { StatusKey } from "./ordersContent";
import { roundFils } from "./moneyText";
import { dayNumberOfKey, dayNumberStart, jordanDayNumber, jordanDayStart, jordanDays, jordanParts } from "./jordanTime";
import { deliveryWaived, isHandOrder, lineCostAtSale, lineDiscount, lineVatBp, partsOf, refundsOf, saleDate, saleMovesOf, sentDate, stepsOf, type PartBack } from "./orderFacts";
import { atOnce, mapSteps, STEP_ROWS, type Steps } from "./steps";


/* A cancelled or refunded order was not bought: it is not a sale, a customer's purchase or a unit sold */
const NOT_SALES: readonly StatusKey[] = ["cancelled", "refunded"];
/** The order still stands (not cancelled or refunded). Customers, units sold and payment methods count these. */
export const isSale = (o: Pick<Order, "status">) => !NOT_SALES.includes(o.status);

/** An order as the merchant's pages count it: kept in his browser, or placed on his public store and kept on the server
    (`payment` "test": placed while payment is not open, so nothing was charged; "paid": a card or CliQ store order whose
    payment he marked received on the Orders page). */
export type CountedOrder = Order & { payment?: "test" | "unpaid" | "paid" };

/** What an order is worth to the sales numbers (the home page and Reports share this):
    - "none": cancelled or refunded; or placed on the store and paid by card or CliQ, which no payment takes yet (a test
      order: nothing was charged), so no money came in and none is coming, until he marks its payment received
    - "sale": a store order delivered (or picked up): the money is in; a card or CliQ store order he marked "Payment
      received" (whatever its status); an order he added himself as soon as the Orders page calls it "Paid" (any status
      after pending), so the two pages agree
    - "expected": a store order still on its way (pending, being prepared, out for delivery: cash on
      delivery), or an order he added himself that is still pending */
export type SaleState = "sale" | "expected" | "none";
/** Whether a store page order is paid: cash once it is delivered, card or CliQ once the merchant marked it received */
export const isPaid = (pay: unknown, status: unknown, payment: unknown): boolean => (pay === "cash" ? status === "delivered" : payment === "paid");

/** A test order: placed on the store (or its preview) and paid by card or CliQ, which no payment takes yet, so nothing
    was charged, and he has not marked its payment received. Never a sale, never "expected", never in a money total;
    counted apart only ("test orders not counted"). */
export const isTestOrder = (o: Pick<CountedOrder, "channel" | "pay" | "payment">) =>
  (o.channel === 1 || o.payment === "test") && (o.pay === "card" || o.pay === "cliq") && o.payment !== "paid";
export function saleState(o: Pick<CountedOrder, "status" | "channel" | "pay" | "payment">): SaleState {
  if (!isSale(o)) return "none";
  if (isTestOrder(o)) return "none";
  /* a card or CliQ order whose payment he marked received: the money is in */
  if (o.payment === "paid" && (o.pay === "card" || o.pay === "cliq")) return "sale";
  /* added by hand: the Orders page shows it "Paid" from the first status after pending (Orders.tsx payment line) */
  if (isHandOrder(o) && o.payment === undefined) return o.status === "pending" ? "expected" : "sale";
  return o.status === "delivered" ? "sale" : "expected";
}
const countsAsSale = (o: CountedOrder) => saleState(o) === "sale";
/** Money still to collect on an order: it is on its way (saleState "expected": pending, being prepared, out
    for delivery; one he added himself still pending), never a refunded or cancelled one. The one rule the Payments card
    and file («ما زال للتحصيل») and the Wallet («يُحصّل عند التسليم») share. */
export const stillToCollect = (o: Pick<CountedOrder, "status" | "channel" | "pay" | "payment">): boolean => saleState(o) === "expected";
/** The one rule for money "still to collect" in a period (owner, 20 Dec 2026, R17/R24), shared by Reports' Payments
    (paymentsReport) and the Wallet's «يُحصّل عند التسليم» (server/wallet.ts walletOf): the order was placed in the
    period, it was still to collect as it stood at the period's end (`atEnd`: orderAt(o, end)), and it did NOT become a
    sale in the period (a sale moved back is already in the period's sales; its move back is a refund on its day), so
    the same money is never counted both as received and as still to collect. */
export const collectInPeriod = (placedIn: boolean, soldInPeriod: boolean, atEnd: Pick<CountedOrder, "status" | "channel" | "pay" | "payment">): boolean =>
  placedIn && !soldInPeriod && stillToCollect(atEnd);

/* ============================== money in fils ============================== */

/** An amount of JOD in whole fils (1 JOD = 1000 fils), rounded by the one rule (moneyText.ts roundFils). Every report
    figure is added up in whole fils and turned back into JOD once, at the end, so no fraction of a fils is ever left. */
export const toFils = (jod: number): number => (Number.isFinite(jod) ? Math.round(roundFils(jod) * 1000) : 0);
/** Whole fils back to JOD (exact: a whole number of fils over 1000) */
export const fromFils = (fils: number): number => (fils === 0 ? 0 : fils / 1000);

/** a ÷ b in whole fils, half a fils going up (a negative result mirrors it), worked out on whole numbers */
export function divFils(a: number, b: number): number {
  if (!b) return 0;
  const neg = a < 0 !== b < 0;
  const x = BigInt(Math.abs(Math.round(a)));
  const y = BigInt(Math.abs(Math.round(b)));
  const q = Number((BigInt(2) * x + y) / (BigInt(2) * y));
  return neg ? -q : q;
}

/** `part` of `whole` in percent to one decimal (12.5), worked out on whole numbers so an exact half always goes away
    from 0 (201 of 400 is 50.3, never 50.2 from a binary fraction): the one rule for every rate the pages and files show
    (cancellation, conversion, shares). 0 when `whole` is 0. */
export const ratePercent = (part: number, whole: number): number => {
  const v = divFils(Math.round(part) * 1000, Math.round(whole));
  return v === 0 ? 0 : v / 10;
};
/** `part` of `whole` as a whole percent (5 of 11 is 45), rounded ONCE from the exact pair: never a ratePercent rounded
    again (45.5 would read 46). 0 when `whole` is 0. */
export const wholePercent = (part: number, whole: number): number => divFils(Math.round(part) * 100, Math.round(whole)) || 0;
/** How far `part` is on the way to `whole`, a whole percent from 0 to 100: 100 only once it is all there (995 of 1,000
    is 99, never a goal "100%" reached 5 JOD early) */
export const reachedPercent = (part: number, whole: number): number =>
  whole > 0 && part > 0 ? (part >= whole ? 100 : Math.min(99, wholePercent(part, whole))) : 0;
/** What a sale takes off a price, the badge's whole percent (40 to 17 is 57.5: 58), from whole fils. 100 only when it is
    free; 0 (no badge) with no sale, or when it takes off under half a percent. */
export const salePercent = (price: number | null, sale: number | null): number =>
  price === null || sale === null ? 0 : reachedPercent(toFils(price) - toFils(sale), toFils(price));
/** Each part's share of all of them in percent, for a list that is one whole (ways to pay, channels), to `decimals`
    decimals (none by default): the shares add up to exactly 100 (1 and 7 are 13 and 87, never 13 and 88), the left over
    given as splitFils does. `parts`: counts, or amounts in whole fils. All 0 when there is nothing. */
export const sharesOf = (parts: readonly number[], decimals: 0 | 1 = 0): number[] => {
  const scale = decimals === 1 ? 10 : 1;
  return parts.some((x) => Math.round(x) > 0) ? splitFils(100 * scale, parts).map((x) => x / scale) : parts.map(() => 0);
};

/* ============================== periods (Jordan time) ============================== */

/** A span of time in milliseconds: `from` is in it, `to` is not. */
export type Span = { from: number; to: number };

/* An order with no saved date (0) is in no span */
const inSpan = (o: Pick<Order, "created">, s: Span) => o.created > 0 && o.created >= s.from && o.created < s.to;

/** An order's moves in and out of a sale, oldest first (owner, 19 Dec 2026: "last week's data never changes"): the
    first `+1` is the day it became a sale, which it stays forever (its sales, costs and units count on that day,
    whatever happens to it later); each later `-1` is a refund, a cancel or a move back after it was sold, and each later
    `+1` a sale again (an undone refund), each on its own day (refundsIn). Read from its status history (orderFacts.ts
    soldAt, moves); an order whose history is not known goes by what it is now: a sale on the day it was placed, or
    nothing. So every period counts only what happened in it, a closed one never changes, and periods add up. */
export function saleEntries(o: Order): readonly SaleEntry[] {
  const known = ENTRIES.get(o);
  if (known) return known;
  const keep = (es: SaleEntry[]) => (ENTRIES.set(o, es), es);
  const moves = saleMovesOf(o);
  if (moves === null) {
    /* its later moves not known (no history, or facts with only the day it was sold): its kept refunds of a sale are
       its moves out (and an undone one back in), so it was a sale before the first; else a sale now, on that day */
    const back = refundsOf(o).filter((r) => r.sold && r.at > 0);
    if (back.length) {
      const first = saleDate(o) ?? o.created;
      const out: SaleEntry[] = [];
      for (const r of back) {
        out.push({ at: r.at, d: -1 });
        if (r.undoneAt !== null && r.undoneAt > 0) out.push({ at: r.undoneAt, d: 1 });
      }
      return keep(first > 0 ? [{ at: first, d: 1 }, ...out.sort((a, b) => a.at - b.at)] : []);
    }
    const at = countsAsSale(o as CountedOrder) ? (saleDate(o) ?? o.created) : 0;
    return keep(at > 0 ? [{ at, d: 1 }] : []);
  }
  const first = saleDate(o);
  const out: SaleEntry[] = first === null ? [] : [{ at: first, d: 1 }, ...moves.map((m) => ({ at: m.at, d: (m.on ? 1 : -1) as 1 | -1 }))];
  /* the facts behind what the order is now (an order he added himself is saved to the server a moment after he changes
     it, and its facts read again after that): what it is now counts at once, as a move on the moment it was seen, until
     the facts catch up (useStoreOrders reads them again after each confirmed save) */
  const factsSale = out.length > 0 && out[out.length - 1].d === 1;
  const nowSale = countsAsSale(o as CountedOrder);
  if (factsSale === nowSale) return keep(out);
  const last = Math.max(o.created, ...out.map((e) => e.at), ...(stepsOf(o) ?? []).map((x) => x.at));
  return [...out, { at: Math.max(last, Date.now()), d: nowSale ? 1 : -1 }];
}
export type SaleEntry = { at: number; d: 1 | -1 };
/* An order's entries and what came back of it (backEntries), kept as long as the order itself is in memory: every figure,
   file and day of a report asks for them again. An order is never changed in place (a change is a new one), and one whose
   facts are behind it is never kept: its last entry is "now". */
const ENTRIES = new WeakMap<Order, readonly SaleEntry[]>();
const BACK = new WeakMap<Order, readonly BackEntry[]>();

/** The day an order became a sale (its first, kept forever: saleEntries), or null when it never was one. Every sales
    figure, cost and unit of a period uses it, so they always add up. */
export const firstSale = (o: Order): number | null => {
  const moves = saleMovesOf(o);
  if (moves === null || saleDate(o) === null) return saleEntries(o)[0]?.at ?? null;
  return saleDate(o);
};

/** An order as it stood just before `t` (owner, 19 Dec 2026: a closed period counts its orders as they stood at its
    end, never as they are now): its status (and a store order's payment) replayed from its history (orderFacts.ts
    steps). Nothing known to have changed since `t` (or no history kept): the order as it is now. A moment before its
    first step (an order he added himself is first saved to the server a moment after he made it, so its history starts
    then): the order as it was first saved, never as it is today (owner, 20 Dec 2026, R21). Facts behind what the order
    is now (he changed it and the save, or the facts read after it, has not landed yet): what it is now starts at the
    moment it was seen, max(last step, now), the same moment saleEntries dates that change, so a closed period never
    reads a change made after it ended (R21, finding 4 of 20 Dec 2026). */
export function orderAt<T extends Order & { payment?: CountedOrder["payment"] }>(o: T, t: number): T {
  const steps = stepsOf(o);
  if (!steps || !steps.length) return o;
  const last = steps[steps.length - 1];
  if (t > last.at) {
    /* a cash order's payment is its status (storePayment); a card or CliQ one's is its own */
    const behind = last.status !== o.status || (last.payment !== undefined && (o.pay === "card" || o.pay === "cliq") && last.payment !== o.payment);
    if (!behind || t > Math.max(last.at, Date.now())) return o;
    return { ...o, status: last.status, ...(last.payment !== undefined ? { payment: last.payment } : {}) };
  }
  let cur: (typeof steps)[number] | null = null;
  for (const x of steps) {
    if (x.at < t) cur = x;
    else break;
  }
  cur ??= steps[0];
  return { ...o, status: cur.status, ...(cur.payment !== undefined ? { payment: cur.payment } : {}) };
}
/** The day an order's money counts on: the day it first became a sale; one that never was: the day it was placed */
export const salesDay = (o: Order): number => firstSale(o) ?? o.created;
/** The order became a sale in `s` */
export const soldIn = (o: Order, s: Span): boolean => {
  const t = firstSale(o);
  return t !== null && t > 0 && t >= s.from && t < s.to;
};

/** A report period, every day a Jordan calendar day (jordanTime.ts):
    - last7, last30, last365: the last 7, 30 or 365 days up to the end of today
    - thisMonth: from the 1st of this month to the end of today
    - month (1–12), quarter (1–4), year: that whole month, quarter or year, up to the end of today when it is the current one
    - custom: from one day to another, both included (YYYY-MM-DD) */
export type Period =
  | { kind: "last7" }
  | { kind: "last30" }
  | { kind: "thisMonth" }
  | { kind: "last365" }
  | { kind: "month"; year: number; month: number }
  | { kind: "quarter"; year: number; quarter: number }
  | { kind: "year"; year: number }
  | { kind: "custom"; from: string; to: string };

/** The fixed ranges kept by number (saved reports, the older section reports): last 7 days, last 30 days, this month,
    and the last 365 days (the Reports page's «السنة») */
export type RangeKind = 0 | 1 | 2 | 3;
export const RANGE_PERIODS: readonly Period[] = [{ kind: "last7" }, { kind: "last30" }, { kind: "thisMonth" }, { kind: "last365" }];

const YEAR_MIN = 2000;
const YEAR_MAX = 2200;
const wholeIn = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

/** A period as it may have been kept (a saved report): itself when it is a right one, else null */
export function cleanPeriod(x: unknown): Period | null {
  if (!x || typeof x !== "object") return null;
  const p = x as Record<string, unknown>;
  switch (p.kind) {
    case "last7":
    case "last30":
    case "thisMonth":
    case "last365":
      return { kind: p.kind };
    case "month":
      return wholeIn(p.year, YEAR_MIN, YEAR_MAX) && wholeIn(p.month, 1, 12) ? { kind: "month", year: p.year, month: p.month } : null;
    case "quarter":
      return wholeIn(p.year, YEAR_MIN, YEAR_MAX) && wholeIn(p.quarter, 1, 4) ? { kind: "quarter", year: p.year, quarter: p.quarter } : null;
    case "year":
      return wholeIn(p.year, YEAR_MIN, YEAR_MAX) ? { kind: "year", year: p.year } : null;
    case "custom": {
      const a = typeof p.from === "string" ? dayNumberOfKey(p.from) : null;
      const b = typeof p.to === "string" ? dayNumberOfKey(p.to) : null;
      return a !== null && b !== null && b >= a ? { kind: "custom", from: p.from as string, to: p.to as string } : null;
    }
    default:
      return null;
  }
}

/** The start of a range of the abandoned carts (0: the last 7 days, 1: the last 30 days, 2: this month), the same whole
    Jordan days as the server's (server/storeCarts.ts cartsSince) */
export const cartRangeStart = (range: number, now: number): number => periodSpans({ kind: range === 0 ? "last7" : range === 1 ? "last30" : "thisMonth" }, now).span.from;

/** A period's span, and the one just before it to compare with:
    - the last N days: the N days before them
    - a month, quarter or year: the one before it; while it is the current one (it ends today), only as many of its first
      days as have passed (1–19 December beside 1–19 November), never running into this one
    - a custom range: the same number of days just before it */
export function periodSpans(p: Period, now: Date | number): { span: Span; prev: Span } {
  const t = typeof now === "number" ? now : now.getTime();
  const today = jordanDayNumber(t);
  const endOfToday = dayNumberStart(today + 1);
  const lastDays = (n: number) => {
    const from = dayNumberStart(today - (n - 1));
    return { span: { from, to: endOfToday }, prev: { from: dayNumberStart(today - (2 * n - 1)), to: from } };
  };
  /* a calendar unit: its first day, the next unit's first day and the unit before's first day */
  const unit = (start: number, next: number, before: number) => {
    const to = Math.max(start, Math.min(next, endOfToday));
    const days = to > start ? jordanDayNumber(to - 1) - jordanDayNumber(start) + 1 : 0;
    /* a whole unit (past, or ending today) beside the whole one before it; one still running beside as many first days
       of the one before (never past its end: 31 March beside all of February) */
    const prevTo = to === next ? start : Math.min(dayNumberStart(jordanDayNumber(before) + days), start);
    return { span: { from: start, to }, prev: { from: before, to: Math.max(before, prevTo) } };
  };
  const now2 = jordanParts(t);
  switch (p.kind) {
    case "last7":
      return lastDays(7);
    case "last30":
      return lastDays(30);
    case "last365":
      return lastDays(365);
    case "thisMonth":
      return unit(jordanDayStart(now2.y, now2.m, 1), jordanDayStart(now2.y, now2.m + 1, 1), jordanDayStart(now2.y, now2.m - 1, 1));
    case "month":
      return unit(jordanDayStart(p.year, p.month, 1), jordanDayStart(p.year, p.month + 1, 1), jordanDayStart(p.year, p.month - 1, 1));
    case "quarter": {
      const m = (p.quarter - 1) * 3 + 1;
      return unit(jordanDayStart(p.year, m, 1), jordanDayStart(p.year, m + 3, 1), jordanDayStart(p.year, m - 3, 1));
    }
    case "year":
      return unit(jordanDayStart(p.year, 1, 1), jordanDayStart(p.year + 1, 1, 1), jordanDayStart(p.year - 1, 1, 1));
    case "custom": {
      let a = dayNumberOfKey(p.from) ?? today;
      let b = dayNumberOfKey(p.to) ?? today;
      if (b < a) [a, b] = [b, a];
      const span = { from: dayNumberStart(a), to: dayNumberStart(b + 1) };
      return { span, prev: { from: dayNumberStart(a - (b - a + 1)), to: span.from } };
    }
  }
}

/** The days a fixed range covers (whole Jordan days, up to the end of today) */
export const rangeSpan = (kind: RangeKind, now: Date | number): Span => periodSpans(RANGE_PERIODS[kind], now).span;
/** The period just before a fixed range, of the same number of days (for "this month": the same days of last month) */
export const previousSpan = (kind: RangeKind, now: Date | number): Span => periodSpans(RANGE_PERIODS[kind], now).prev;

/** Change from the previous period in percent, to `decimals` decimals (one by default). null when there is nothing to
    compare with: a rise from 0 has no percentage, and showing one would be made up. Both 0 is no change. Worked out on
    whole fils (counts are whole too), so no binary fraction tips a half: half goes away from 0, and a fall mirrors a
    rise (98.75 vs 100 is −1.3, as 101.25 is +1.3). */
export function percentChange(current: number, previous: number, decimals: 0 | 1 = 1): number | null {
  const a = toFils(current);
  const b = toFils(previous);
  if (b === 0) return a === 0 ? 0 : null;
  const scale = decimals === 1 ? 1000 : 100;
  const v = divFils((a - b) * scale, Math.abs(b));
  return v === 0 ? 0 : decimals === 1 ? v / 10 : v;
}

/** The change of a rate (`part` of `whole`) from the one before, a whole percent (or one decimal) rounded once from the
    four numbers: the shown rates are rounded already (1 of 700 then 2 of 700 is +100%, never 0.1 to 0.3 = +200%). An
    average is one too: its net sales and its orders, never the two averages cut to the fils. null: nothing before. */
export const rateChange = (part: number, whole: number, partBefore: number, wholeBefore: number, decimals: 0 | 1 = 0): number | null =>
  percentChange(part * (wholeBefore || 1), partBefore * (whole || 1), decimals);

/* ============================== one order's money ============================== */

/** One order's money, split the one way every screen and file shows it (owner, 19 Dec 2026), in whole fils:
      gross      its products before discounts (each line's price × quantity)
    − discounts  what its discounts took off the products (a free delivery is never in it: it saves the fee, not this)
    = net        its products after discounts
    + delivery   what the customer paid for delivery (0 when it was free)
    = total      what the customer was charged (the order's total)
    An order added by hand with only a total (no product lines): the total is its gross sales, with no discount and no
    delivery (`totalOnly`; such an order has no delivery fee saved: one that had would keep it apart). The total and the delivery fee are the saved ones, so the split always adds up to the total
    the customer was charged; `balanced` is false when the discount saved on the order is not the one the split comes to
    (an order whose saved figures don't agree with each other). */
export type OrderSplit = { gross: number; discounts: number; net: number; delivery: number; total: number; totalOnly: boolean; balanced: boolean };

export function orderSplit(o: Pick<Order, "total" | "items" | "delivery" | "discount" | "coupon">): OrderSplit {
  const total = toFils(o.total);
  const lines = o.items ?? [];
  const delivery = toFils(o.delivery ?? 0);
  /* no lines: the total, less a delivery fee only if one was saved (an order added by hand with only a total has none) */
  if (!lines.length) return { gross: total - delivery, discounts: 0, net: total - delivery, delivery, total, totalOnly: true, balanced: true };
  const gross = lines.reduce((n, l) => n + toFils(l.price) * l.qty, 0);
  const net = total - delivery;
  const discounts = gross - net;
  return { gross, discounts, net, delivery, total, totalOnly: false, balanced: discounts === toFils(o.discount ?? o.coupon?.discount ?? 0) };
}

/** One order's net sales in JOD (its products after discounts, without delivery) */
export const orderNet = (o: Pick<Order, "total" | "items" | "delivery" | "discount" | "coupon">): number => fromFils(orderSplit(o).net);

/** `amount` whole fils split over `weights` (whole, not below 0) so the parts add up to `amount` EXACTLY: each part its
    share rounded down, and the fils left over given one each to the largest remainders (the first line on a tie). All
    weights 0: equal weights. A negative amount mirrors it. On whole numbers (BigInt). */
export function splitFils(amount: number, weights: readonly number[]): number[] {
  const n = weights.length;
  if (!n) return [];
  const sign = amount < 0 ? -1 : 1;
  /* nothing to split, or one line: no sharing to do */
  if (Math.round(amount) === 0) return weights.map(() => 0);
  if (n === 1) return [Math.round(amount)];
  const ints = weights.map((x) => Math.max(0, Math.round(x)));
  const whole = Math.abs(Math.round(amount));
  const wsum = ints.reduce((a, x) => a + x, 0);
  /* the products fit in a double exactly: the same rule without BigInt (most orders; much faster) */
  if (wsum > 0 && whole * wsum <= Number.MAX_SAFE_INTEGER) {
    /* exact integer quotient and remainder (a rounded division corrected by one either way) */
    const parts: number[] = [];
    const rems: { i: number; r: number }[] = [];
    ints.forEach((x, i) => {
      const a = whole * x;
      let q = Math.floor(a / wsum);
      if (q * wsum > a) q -= 1;
      else if ((q + 1) * wsum <= a) q += 1;
      parts.push(q);
      rems.push({ i, r: a - q * wsum });
    });
    let left = whole - parts.reduce((a, x) => a + x, 0);
    rems.sort((p, q) => q.r - p.r || p.i - q.i);
    for (const { i } of rems) {
      if (left <= 0) break;
      parts[i] += 1;
      left -= 1;
    }
    return parts.map((x) => sign * x);
  }
  const total = BigInt(whole);
  const w = weights.map((x) => BigInt(Math.max(0, Math.round(x))));
  let sum = w.reduce((a, x) => a + x, BigInt(0));
  const ws = sum === BigInt(0) ? w.map(() => BigInt(1)) : w;
  if (sum === BigInt(0)) sum = BigInt(n);
  const parts = ws.map((x) => (total * x) / sum);
  const rems = ws.map((x, i) => ({ i, r: (total * x) % sum }));
  let left = Number(total - parts.reduce((a, x) => a + x, BigInt(0)));
  rems.sort((p, q) => (q.r > p.r ? 1 : q.r < p.r ? -1 : p.i - q.i));
  for (const { i } of rems) {
    if (left <= 0) break;
    parts[i] += BigInt(1);
    left -= 1;
  }
  return parts.map((x) => sign * Number(x));
}

/** One order's net sales split over its lines, in whole fils, adding up to the order's net EXACTLY (owner, 19 Dec 2026):
    each line's value (price × quantity) less what its own product discounts took off it (kept at checkout:
    orderFacts.ts lineDiscount; an older order has none), then the rest of the order's discount spread over the lines by
    what is left of them, with the largest-remainder rule (splitFils). null for an order with only a total. */
export function lineShares(o: Pick<Order, "total" | "items" | "delivery" | "discount" | "coupon">): number[] | null {
  const s = orderSplit(o);
  if (s.totalOnly) return null;
  const lines = o.items ?? [];
  const after = lines.map((l) => {
    const value = toFils(l.price) * l.qty;
    const off = lineDiscount(l);
    return value - Math.min(value, off === null ? 0 : toFils(off));
  });
  const rest = after.reduce((a, x) => a + x, 0) - s.net;
  const take = splitFils(rest, after);
  return after.map((x, i) => x - take[i]);
}

/** The sales tax (VAT) inside one order's net sales by rate, in whole fils, or null when none of its lines kept a rate
    (a store not registered for sales tax, or an older order). Prices include the tax (owner, 19 Dec 2026): the order's
    net is split over its lines exactly (lineShares: a product's own discount on its lines only, the order's discount by
    value), the shares are added up by rate, and the tax is taken ONCE per rate per order: share × rate ÷ (10000 + rate),
    half a fils away from 0, so no rounding happens on the way. `base`: the shares at that rate (tax included). The
    delivery fee has no sales tax (owner, 19 Dec 2026; the accountant may change this later, here and only here). The
    one function the reports, the files and the A4 invoice read. */
export function orderVatByRate(o: Pick<Order, "total" | "items" | "delivery" | "discount" | "coupon">, given?: readonly number[]): { bp: number; base: number; vat: number }[] | null {
  /* no line kept a rate: no tax to split for */
  if (!(o.items ?? []).some((line) => lineVatBp(line) !== null)) return null;
  /* `given`: the lines' net sales as they are after a return (backEntries), else as sold */
  const shares = given ?? lineShares(o);
  if (!shares) return null;
  const byRate = new Map<number, number>();
  (o.items ?? []).forEach((line, i) => {
    const bp = lineVatBp(line);
    if (bp !== null) byRate.set(bp, (byRate.get(bp) ?? 0) + shares[i]);
  });
  if (!byRate.size) return null;
  return Array.from(byRate.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([bp, base]) => ({ bp, base, vat: divFils(base * bp, 10_000 + bp) }));
}

/** The sales tax inside one order's net sales, in whole fils (orderVatByRate added up), or null when it has none */
export function orderVat(o: Pick<Order, "total" | "items" | "delivery" | "discount" | "coupon">): number | null {
  const r = orderVatByRate(o);
  return r === null ? null : r.reduce((n, x) => n + x.vat, 0);
}

/** One order's cost of goods from the cost each line kept at sale, in whole fils: `fils` the lines whose cost is known,
    `complete` every line's is (an order added by hand with only a total has none known). Today's cost is never used. */
export function orderCogs(o: Pick<Order, "total" | "items" | "delivery" | "discount" | "coupon">): { fils: number; complete: boolean; unknownUnits: number } {
  const lines = o.items ?? [];
  let fils = 0;
  let unknownUnits = 0;
  for (const line of lines) {
    const cost = lineCostAtSale(line);
    if (cost !== null && Number.isFinite(cost) && cost >= 0) fils += toFils(cost) * line.qty;
    else unknownUnits += line.qty;
  }
  return { fils, complete: lines.length > 0 && unknownUnits === 0, unknownUnits };
}

/** The free delivery he paid for on one order, as dated entries in whole fils (owner, 19 Dec 2026): the fee a free
    delivery discount waived (orderFacts.ts deliveryWaived), a cost on the day the order became a sale; it stays a cost
    if the order is later refunded or cancelled once it went out (the courier was paid), but a sale cancelled, refunded
    or moved back BEFORE it went out never cost it: taken back on that day (and put back if it becomes a sale again).
    So a closed period never changes. Never on an order that was never a sale. */
export function freeDeliveryEntries(o: Order): { at: number; fils: number; exact: boolean }[] {
  const w = deliveryWaived(o);
  if (!w) return [];
  const es = saleEntries(o);
  if (!es.length) return [];
  const fee = toFils(w.fee);
  const sent = sentDate(o);
  const out = [{ at: es[0].at, fils: fee, exact: w.exact }];
  let counted = true;
  for (const m of es.slice(1)) {
    /* its history not known: as if it went out (a refund of a sale) */
    const wentOut = sent === null || (sent !== "never" && sent <= m.at);
    if (m.d === -1 && counted && !wentOut) {
      out.push({ at: m.at, fils: -fee, exact: w.exact });
      counted = false;
    } else if (m.d === 1 && !counted) {
      out.push({ at: m.at, fils: fee, exact: w.exact });
      counted = true;
    }
  }
  return out;
}

/** What is left of an order as its returns come off it: the pieces still the customer's and the net sales of each line
    (whole fils), and what was charged less what was given back */
export type OrderLeft = { q: number[]; net: number[]; total: number };
export const orderLeft = (o: Pick<Order, "total" | "items" | "delivery" | "discount" | "coupon">): OrderLeft => ({ q: (o.items ?? []).map((l) => l.qty), net: lineShares(o) ?? [], total: orderSplit(o).total });
/** Takes one return off `left` and gives the net sales it took: what its pieces gave back, and whatever was given back
    above them and the delivery fee, off the lines that still have pieces (then any other), by what is left of each
    (splitFils): never below 0, and the net sales left are never more than the money left. */
export function takeReturn(left: OrderLeft, p: PartBack): number {
  const sum = () => left.net.reduce((a, b) => a + b, 0);
  const was = sum();
  for (const x of p.lines) {
    if (left.q[x.i] === undefined) continue;
    left.q[x.i] -= Math.min(x.q, left.q[x.i]);
    left.net[x.i] -= Math.min(x.n, left.net[x.i]);
  }
  left.total -= Math.min(toFils(p.amount), left.total);
  for (const some of [left.net.map((n, i) => (left.q[i] > 0 ? n : 0)), left.net]) {
    const off = Math.min(sum() - left.total, some.reduce((a, b) => a + b, 0));
    if (off > 0) splitFils(off, some).forEach((n, i) => (left.net[i] -= n));
  }
  return was - sum();
}

/** What came back of an order after it was sold, each on its own day, in whole fils (refundsIn, sectionNumbers.ts
    profitIn): `k` 1 taken off, -1 put back (an undone refund); `count` how many refunds it is (0 or 1); `total` what was
    given back to the customer, `net` its part of the net sales, `cogs` the cost of the goods back in the stock (lines whose cost
    is known), `vat` the sales tax inside it.
    - A return (orderFacts.ts partsOf: some of its products came back and their money was given back) takes off only
      those products: their net sales given back, the tax inside them, and the cost of the pieces that went back to the
      stock (a piece he did not put back stays a cost). Money given back above them and the delivery fee comes off the
      net sales of the lines left (takeReturn), with its tax; no other piece or cost comes back.
    - A move of the whole order out of a sale (a refund, a cancel, a move back) takes off what is left of it after its
      returns, never the same piece twice; back into a sale puts the same back. An order whose every piece came back
      through returns has nothing left: its own move to refunded takes off nothing more, so what he kept (the delivery
      fee) stays as it was.
    The tax is worked out on what is left after each return, so the parts always add up to the whole order's, exactly. */
export type BackEntry = { at: number; k: 1 | -1; count: number; total: number; net: number; cogs: number; vat: number };
export function backEntries(o: Order): readonly BackEntry[] {
  let out = BACK.get(o);
  if (!out) {
    out = backOf(o);
    if (ENTRIES.has(o)) BACK.set(o, out);
  }
  return out;
}
function backOf(o: Order): BackEntry[] {
  const es = saleEntries(o);
  const moves = es.slice(1);
  const parts = partsOf(o);
  if (!moves.length && !parts.length) return [];
  const split = orderSplit(o);
  const shares = parts.length ? lineShares(o) : null;
  if (!es.length || !shares) {
    if (!moves.length) return [];
    const cogs = orderCogs(o).fils;
    const vat = orderVat(o) ?? 0;
    return moves.map((m) => ({ at: m.at, k: m.d === -1 ? 1 : -1, count: 1, total: split.total, net: split.net, cogs, vat }));
  }
  const lines = o.items ?? [];
  const rest = orderLeft(o);
  const taxOf = () => (orderVatByRate(o, rest.net) ?? []).reduce((n, x) => n + x.vat, 0);
  let vat = taxOf();
  let sold = true;
  const out: BackEntry[] = [];
  /* oldest first; a return before the order's own move of the same moment (the last return makes it refunded) */
  const all = [...parts.map((p) => ({ at: Math.max(p.at, es[0].at), p, m: null })), ...moves.map((m) => ({ at: m.at, p: null, m }))].sort((a, b) => a.at - b.at || (a.p ? 0 : 1) - (b.p ? 0 : 1));
  for (const { at, p, m } of all) {
    if (p) {
      const cogs = p.lines.reduce((n, x) => n + (lines[x.i] ? toFils(lineCostAtSale(lines[x.i]) ?? 0) * Math.min(x.b, rest.q[x.i]) : 0), 0);
      const had = rest.total;
      const taken = takeReturn(rest, p);
      const after = taxOf();
      if (sold) out.push({ at, k: 1, count: 1, total: had - rest.total, net: taken, cogs, vat: vat - after });
      vat = after;
    } else if (m) {
      sold = m.d === 1;
      if (!rest.q.some((q) => q > 0)) continue;
      const cogs = lines.reduce((n, l, i) => n + toFils(lineCostAtSale(l) ?? 0) * rest.q[i], 0);
      out.push({ at, k: m.d === -1 ? 1 : -1, count: 1, total: rest.total, net: rest.net.reduce((a, b) => a + b, 0), cogs, vat });
    }
  }
  return out;
}

/** The refunds of a period, in whole fils (owner, 19 Dec 2026): a sale stays a sale on the day it became one, and each
    later move out of it (a refund, or a cancel or move back after it was sold) is its own entry on its own day, taken
    off; a move back into a sale (an undone refund) is put back on its day (saleEntries). A return of some of an order's
    products takes off only those (backEntries). `count` is the moves out less
    the moves back in; `net` their net sales (what «صافي المبيعات بعد المرتجعات» takes off net sales); `amount` and
    `byPay` what customers were charged on them (delivery included), by the way they paid. Any period is the sum of its
    days, and a closed one never changes. `cogs`: the cost of goods (kept at sale, the lines whose cost is known) of the
    orders coming back, and `vat` the sales tax given back with them, each on the same day. */
export function* refundsInSteps(orders: CountedOrder[], span: Span): Steps<{ count: number; amount: number; net: number; cogs: number; vat: number; byPay: Record<"cash" | "cliq" | "card" | "none", number> }> {
  let count = 0;
  let amount = 0;
  let net = 0;
  let cogs = 0;
  let vat = 0;
  const byPay = { cash: 0, cliq: 0, card: 0, none: 0 };
  let n = 0;
  for (const o of orders) {
    if (++n % STEP_ROWS === 0) yield;
    for (const m of backEntries(o)) {
      if (m.at < span.from || m.at >= span.to) continue;
      /* out of a sale: taken off (+1 refund); back into one: put back */
      count += m.k * m.count;
      amount += m.k * m.total;
      net += m.k * m.net;
      /* the goods coming back, and the sales tax given back with the money (an undone refund: put back) */
      cogs += m.k * m.cogs;
      vat += m.k * m.vat;
      byPay[o.pay ?? "none"] += m.k * m.total;
    }
  }
  return { count, amount: fromFils(amount), net: fromFils(net), cogs: fromFils(cogs), vat: fromFils(vat), byPay: { cash: fromFils(byPay.cash), cliq: fromFils(byPay.cliq), card: fromFils(byPay.card), none: fromFils(byPay.none) } };
}
/** The same, all at once */
export const refundsIn = (orders: CountedOrder[], span: Span): { count: number; amount: number; net: number; cogs: number; vat: number; byPay: Record<"cash" | "cliq" | "card" | "none", number> } => atOnce(refundsInSteps(orders, span));

/* ============================== sales ============================== */

export type SalesFigures = {
  /** Orders that count as sales (saleState "sale") */
  orders: number;
  /** Gross sales «إجمالي المبيعات»: the products sold, before discounts (lines' price × quantity; an order added by hand
      with only a total: that total) */
  gross: number;
  /** Discounts «الخصومات»: what discounts took off the products (never a free delivery) */
  discounts: number;
  /** Net sales «صافي المبيعات» = gross − discounts: the products after discounts, without delivery */
  net: number;
  /** Delivery fees «رسوم التوصيل»: what customers paid for delivery (passed on to the courier: never a cost or income) */
  delivery: number;
  /** Total charged to customers «إجمالي ما دفعه العملاء» = net + delivery: the sold orders' totals */
  charged: number;
  /** Average sold order «متوسط الطلب» = net ÷ orders */
  average: number;
  /** Orders added by hand with only a total, counted as gross sales with no discount or delivery */
  totalOnly: number;
  /** Orders whose saved discount is not the one their lines, delivery and total come to (see orderSplit) */
  unbalanced: number;
  /** Cost of goods sold: each line's cost saved at sale (orderFacts.ts lineCostAtSale) × quantity, for the lines that
      have one; today's product cost is never used */
  cogs: number;
  /** Units sold with no cost saved («cost unknown») */
  cogsUnknown: number;
  /** «مبيعات تكلفتها غير معروفة»: the net sales of the sold orders with any line whose cost is not known (and orders
      with only a total), left out of the profit entirely (owner, 19 Dec 2026), so they never show as 100% profit */
  costUnknownSales: number;
  /** The sold orders whose every line has a known cost (the ones the profit is worked out from) */
  costedOrders: number;
  /** Free delivery he paid for «توصيل مجاني تحمّلته»: the delivery fees free delivery discounts waived on sold orders,
      which he still pays the courier (orderFacts.ts deliveryWaived), on the day of the sale, less those of sales that
      were cancelled before they went out, on that day (freeDeliveryEntries) */
  freeDelivery: number;
  /** How many sold orders that is on, and whether any of it is an estimate (his own courier) */
  freeDeliveryOrders: number;
  freeDeliveryEstimated: boolean;
  /** The different products sold in the period, and how many of them have a saved cost on a line (the profit's "N of M") */
  products: { all: number; withCost: number };
  /** Orders placed in the period still on their way at its end (saleState "expected", orderAt) and their net sales */
  expected: { orders: number; sales: number };
  /** Store orders paid by card or CliQ while payment is not open: nothing was charged, so they are not sales */
  notCharged: number;
  /** The sales tax inside the net sales (orderVat), null when no sold line kept a rate */
  vat: number | null;
  /** What customers were charged, by way to pay (cash, CliQ, card, none recorded): adds up to `charged` */
  byPay: Record<"cash" | "cliq" | "card" | "none", number>;
  /** The same sums in whole fils, for the profit and the tests (every figure above is one of them ÷ 1000) */
  fils: { gross: number; discounts: number; net: number; delivery: number; charged: number; cogs: number; costUnknownSales: number; freeDelivery: number };
};

/** The product an order line was: by its id (it survives a rename, and is never given to another product, see
    productIds.ts), else by its exact name for lines saved without one. Products in the bin no longer exist for this. */
function productOf(line: { id?: number; name: string }, byId: Map<number, Product>, byName: Map<string, Product>) {
  /* a line with an id is that product's only (one in the bin: none, never a new product that took its name) */
  return line.id !== undefined ? byId.get(line.id) : byName.get(line.name);
}

/** The one rule for which product a line was (productOf), for every report made from a product list */
export function productFinder(products: Product[]): (line: { id?: number; name: string }) => Product | undefined {
  const { byId, byName } = productView(products);
  return (line) => productOf(line, byId, byName);
}

/* What a product list gives every report, worked out once per list (R12 + finding 19 of 20 Dec 2026: a file asks for it
   on every day row, so a year file with many products would build it hundreds of times): its live products by id and
   by name, and the stock figures of the Inventory report. A list is never changed in place (React state, the files'
   input), so the same array always gives the same answer. */
const PRODUCT_VIEWS = new WeakMap<Product[], ReturnType<typeof productViewOf>>();
function productViewOf(products: Product[]) {
  const live = products.filter((p) => !p.deletedAt);
  const counted = live.filter((p) => !p.unlimited);
  const low = counted.filter((p) => p.quantity > 0 && p.quantity <= p.lowAt);
  const out = counted.filter((p) => p.quantity <= 0);
  return {
    byId: new Map(live.map((p) => [p.id, p])),
    byName: new Map(live.map((p) => [p.name, p])),
    live,
    counted,
    low,
    out,
    lowList: [...out, ...low].map((p) => ({ name: p.name, quantity: Math.max(0, p.quantity), lowAt: p.lowAt })).sort((a, b) => a.quantity - b.quantity).slice(0, 10),
    stock: counted.reduce((n, p) => n + Math.max(0, p.quantity), 0),
  };
}
function productView(products: Product[]) {
  let v = PRODUCT_VIEWS.get(products);
  if (!v) {
    v = productViewOf(products);
    PRODUCT_VIEWS.set(products, v);
  }
  return v;
}

/** The sales split, cost of goods and free delivery of the sales in `span` (the orders that became sales in it: soldIn,
    whatever they are now), the one function the home page, Reports, its sections and the report files all read.
    `asOf`: the moment the orders placed in `span` are read at for what is still on its way and the test orders (R22:
    a file's day row reads its orders as they stood at the end of the file's whole period, so the rows add up to the
    Total); the end of `span` when left out. */
export function* salesFiguresSteps(orders: CountedOrder[], products: Product[], span: Span, asOf: number = span.to): Steps<SalesFigures> {
  const find = productFinder(products);
  const list = yield* mapSteps(orders, (o) => (soldIn(o, span) ? o : undefined));
  let gross = 0;
  let discounts = 0;
  let net = 0;
  let delivery = 0;
  let charged = 0;
  let cogs = 0;
  let cogsUnknown = 0;
  let costUnknown = 0;
  let costedOrders = 0;
  let totalOnly = 0;
  let unbalanced = 0;
  let free = 0;
  let freeOrders = 0;
  let freeEstimated = false;
  const pay = { cash: 0, cliq: 0, card: 0, none: 0 };
  let vat: number | null = null;
  /* the products sold, and those of them with a saved cost: by the product's id, else the line's name */
  const sold = new Set<string>();
  const costed = new Set<string>();
  let n = 0;
  for (const o of list) {
    if (++n % STEP_ROWS === 0) yield;
    const s = orderSplit(o);
    gross += s.gross;
    discounts += s.discounts;
    net += s.net;
    delivery += s.delivery;
    charged += s.total;
    pay[o.pay ?? "none"] += s.total;
    const tax = orderVat(o);
    if (tax !== null) vat = (vat ?? 0) + tax;
    if (!s.balanced) unbalanced += 1;
    if (s.totalOnly) {
      /* an order added by hand with only a total: what it cost is not known */
      totalOnly += 1;
      costUnknown += s.net;
      continue;
    }
    /* an order with any line whose cost is not known is left out of the profit whole (its net sales said apart) */
    let unknown = false;
    for (const line of o.items ?? []) {
      const p = find(line);
      const key = p ? `p:${p.id}` : `n:${line.name}`;
      sold.add(key);
      const cost = lineCostAtSale(line);
      if (cost !== null && Number.isFinite(cost) && cost >= 0) {
        costed.add(key);
        cogs += toFils(cost) * line.qty;
      } else {
        cogsUnknown += line.qty;
        unknown = true;
      }
    }
    if (unknown) costUnknown += s.net;
    else costedOrders += 1;
  }
  /* what is still on its way, and the store's card and CliQ test orders that are never sales: the orders placed in
     the period as they stood at its end (orderAt), so a closed period never changes */
  let expectedOrders = 0;
  let expectedSales = 0;
  let notCharged = 0;
  for (const o of orders) {
    if (++n % STEP_ROWS === 0) yield;
    /* the free delivery he paid for: its entries in the period (a sale's day; taken back on the day a sale that never
       went out was cancelled or refunded: freeDeliveryEntries) */
    for (const e of freeDeliveryEntries(o)) {
      if (e.at < span.from || e.at >= span.to) continue;
      free += e.fils;
      freeOrders += Math.sign(e.fils);
      if (!e.exact) freeEstimated = true;
    }
    if (!inSpan(o, span)) continue;
    const a = orderAt(o, asOf);
    const st = saleState(a);
    /* still on its way by the one rule the Payments file and the Wallet use (collectInPeriod): a sale in the period
       later moved back is already in its sales (and its refunds), not money still coming. "In the period" runs to
       `asOf`, the whole file's end, so a day row and the Total judge an order alike (an order is never a sale before
       it is placed, so from `span.from` is the same as from its own day) */
    if (collectInPeriod(true, soldIn(o, { from: span.from, to: asOf }), a)) {
      expectedOrders += 1;
      expectedSales += orderSplit(o).net;
    } else if (st === "none" && isSale(a)) notCharged += 1;
  }
  return {
    orders: list.length,
    gross: fromFils(gross),
    discounts: fromFils(discounts),
    net: fromFils(net),
    delivery: fromFils(delivery),
    charged: fromFils(charged),
    average: list.length ? fromFils(divFils(net, list.length)) : 0,
    totalOnly,
    unbalanced,
    cogs: fromFils(cogs),
    cogsUnknown,
    costUnknownSales: fromFils(costUnknown),
    costedOrders,
    freeDelivery: fromFils(free),
    freeDeliveryOrders: freeOrders,
    freeDeliveryEstimated: freeEstimated,
    products: { all: sold.size, withCost: costed.size },
    expected: { orders: expectedOrders, sales: fromFils(expectedSales) },
    notCharged,
    vat: vat === null ? null : fromFils(vat),
    byPay: { cash: fromFils(pay.cash), cliq: fromFils(pay.cliq), card: fromFils(pay.card), none: fromFils(pay.none) },
    fils: { gross, discounts, net, delivery, charged, cogs, costUnknownSales: costUnknown, freeDelivery: free },
  };
}
/** The same, all at once */
export const salesFigures = (orders: CountedOrder[], products: Product[], span: Span, asOf: number = span.to): SalesFigures => atOnce(salesFiguresSteps(orders, products, span, asOf));

/* ============================== home page ============================== */

/** sales: the net sales of each day (or month) (saleState "sale", by salesDay); orders: every order placed in it,
    whatever its status, like the Orders report counts them, so a new order shows at once even before it is delivered.
    Card or CliQ test orders (isTestOrder) are not counted, each judged as it stood at the end of its period (R21: the
    month for the daily chart, each month for the monthly one), as ordersReport does, so a closed month never changes */
export type Series = { sales: number[]; orders: number[] };

/** The home page's chart and the Reports page's daily sales: each Jordan day of the month `now` is in ("daily"), or
    each month of its year ("monthly"). */
export function salesSeries(orders: CountedOrder[], now: Date | number, mode: "daily" | "monthly"): Series {
  const { y, m } = jordanParts(typeof now === "number" ? now : now.getTime());
  const length = mode === "daily" ? new Date(Date.UTC(y, m, 0)).getUTCDate() : 12;
  const sales = Array<number>(length).fill(0);
  const count = Array<number>(length).fill(0);
  const slot = (t: number) => {
    if (!(t > 0)) return -1;
    const p = jordanParts(t);
    if (p.y !== y || (mode === "daily" && p.m !== m)) return -1;
    return mode === "daily" ? p.d - 1 : p.m - 1;
  };
  /* the end of each slot's period: the month of the daily chart, or each month of the year */
  const endOf = (i: number) => (mode === "daily" ? jordanDayStart(y, m + 1, 1) : jordanDayStart(y, i + 2, 1));
  for (const o of orders) {
    const i = slot(o.created);
    if (i >= 0 && !isTestOrder(orderAt(o, endOf(i)))) count[i] += 1;
    const sold = firstSale(o);
    if (sold === null) continue;
    const j = slot(sold);
    if (j >= 0) sales[j] += orderSplit(o).net;
  }
  return { sales: sales.map(fromFils), orders: count };
}

/** The newest orders first, whatever their status (a cancelled one is still news to him). */
export function latestOrders(orders: Order[], n = 3): Order[] {
  return [...orders].sort((a, b) => b.created - a.created || b.id - a.id).slice(0, n);
}

/* ============================== orders ============================== */

/** How an order reaches the customer: picked up, Bastah Ship, his own courier, nothing to deliver, or no courier chosen
    yet (the order panel's «الطريقة», OrderBoard.tsx: a store order Bastah Ship has taken carries `ship`). "nothing": a
    store order with nothing in it to deliver (only codes, services...), which the server keeps as ship_by 'none'
    (server/storeOrders.ts placeStoreOrder): no courier is ever needed, so it is never "none" (no courier chosen yet) */
export type Way = "pickup" | "dukkan" | "own" | "nothing" | "none";
export function wayOf(o: Pick<CountedOrder, "fulfil" | "shipBy"> & { ship?: unknown }): Way {
  if (o.shipBy === "none") return "nothing";
  if (o.fulfil === "pickup" || o.shipBy === "pickup") return "pickup";
  if (o.shipBy === "dukkan" || o.shipBy === "own") return o.shipBy;
  return o.ship ? "dukkan" : "none";
}

export type OrdersReport = {
  /** Every order placed in the period, whatever its status, except card or CliQ test orders (counted apart in `test`).
      Every count below leaves them out too. Each order as it stood at the period's end (orderAt). */
  all: number;
  byStatus: Record<StatusKey, number>;
  /** One entry per Jordan day of the period, oldest first: its start, the orders placed on it, and its net sales */
  byDay: { day: number; orders: number; sales: number }[];
  /** By how it reaches its customer (wayOf), each order in one of the three: `nothing` has nothing to deliver (a month
      closed before it was counted apart has none) */
  delivery: number;
  pickup: number;
  nothing: number;
  /** channel 1 is the online store, 0 an order he added by hand */
  online: number;
  manual: number;
  /** cancelled ÷ all, in percent (one decimal) */
  cancelRate: number;
  /** The period's card or CliQ test orders (isTestOrder: nothing was charged), whatever their status: not in `all` */
  test: number;
};

/** The orders placed in `span` that count (not a test order), each as it stood at `asOf` (orderAt; the end of `span`
    when left out): the one list every count of placed orders reads (ordersReport, the Orders file's ways of delivery,
    the Visitors file's orders, the Reports KPI), so a closed period never changes (R21) */
export function* placedOrders<T extends CountedOrder>(orders: T[], span: Span, asOf: number = span.to): Steps<T[]> {
  return yield* mapSteps(orders, (o) => {
    const a = inSpan(o, span) ? orderAt(o, asOf) : null;
    return a && !isTestOrder(a) ? a : undefined;
  });
}

/** The orders placed in `span` and their counts, each as it stood at `asOf` (orderAt; the end of `span` when left out),
    so a closed period never changes. A file's day row passes the end of the file's whole period (R22), so its rows add
    up to its Total. */
export function* ordersReportSteps(orders: CountedOrder[], span: Span, asOf: number = span.to): Steps<OrdersReport> {
  /* the orders placed in the period, as they stood at its end (orderAt): a closed period never changes */
  const placed = yield* mapSteps(orders, (o) => (inSpan(o, span) ? orderAt(o, asOf) : undefined));
  const list = placed.filter((o) => !isTestOrder(o));
  const byStatus = { pending: 0, processing: 0, shipping: 0, delivered: 0, cancelled: 0, refunded: 0 } as Record<StatusKey, number>;
  for (const o of list) byStatus[o.status] += 1;
  /* the Jordan days of the period: each day's orders by the day placed, its net sales by salesDay */
  const days = jordanDays(span, Infinity);
  const at = new Map(days.map((d, i) => [d.day, i]));
  const byDay: OrdersReport["byDay"] = days.map((d) => ({ day: d.from, orders: 0, sales: 0 }));
  let n = 0;
  for (const o of list) {
    if (++n % STEP_ROWS === 0) yield;
    const i = at.get(jordanDayNumber(o.created));
    if (i !== undefined) byDay[i].orders += 1;
  }
  for (const o of orders) {
    if (++n % STEP_ROWS === 0) yield;
    if (!soldIn(o, span)) continue;
    const i = at.get(jordanDayNumber(salesDay(o)));
    if (i !== undefined) byDay[i].sales += orderSplit(o).net;
  }
  for (const d of byDay) d.sales = fromFils(d.sales);
  const pickup = list.filter((o) => wayOf(o) === "pickup").length;
  const nothing = list.filter((o) => wayOf(o) === "nothing").length;
  return {
    all: list.length,
    byStatus,
    byDay,
    pickup,
    nothing,
    /* an order with no way saved was delivered: pickup is always saved */
    delivery: list.length - pickup - nothing,
    online: list.filter((o) => o.channel === 1).length,
    manual: list.filter((o) => o.channel !== 1).length,
    cancelRate: ratePercent(byStatus.cancelled, list.length),
    test: placed.length - list.length,
  };
}
/** The same, all at once */
export const ordersReport = (orders: CountedOrder[], span: Span, asOf: number = span.to): OrdersReport => atOnce(ordersReportSteps(orders, span, asOf));

/* ============================== customers ============================== */

/** Who placed an order: the phone's last 9 digits (so 07…, +962 7… and 9627… are the same person), else the email. "" when
    the order has neither. A store order's email comes masked (components/safeEmail.ts), so it is told apart by its
    `emailKey` (the server's fingerprint of the full address), never by the masked text two customers may share. */
export function customerKey(o: Pick<Order, "phone" | "email" | "emailKey">): string {
  const digits = (o.phone ?? "").replace(/\D/g, "");
  if (digits.length >= 7) return `p:${digits.slice(-9)}`;
  if (o.emailKey) return `k:${o.emailKey}`;
  const email = (o.email ?? "").trim().toLowerCase();
  return email ? `e:${email}` : "";
}

export type CustomersReport = {
  /** Different customers who bought in the period (an order that became a sale in it: soldIn) */
  customers: number;
  /** Of them, the ones who bought more than once in the period */
  repeat: number;
  /** Of them, the ones whose first purchase ever is in the period */
  newCustomers: number;
  /** Sales in the period with no phone or email, so they belong to no one */
  unknown: number;
  /** Most orders first (then most spent): `spent` is what they were charged (delivery included), `net` their net sales */
  top: { name: string; orders: number; spent: number; net: number }[];
};

/** Each customer's purchases in `span`: the orders that became sales in it (soldIn, the day every sales figure uses, so
    a customer's spend is on the same day as the sale), by customerKey; with what they were charged and their net
    sales, in whole fils, the name and city on their newest order, and their first purchase ever and last one up to the
    period's end (`since`: the first purchase as the periods count it, which makes a new customer; `first` and `last` as
    the files show them: an order counted from a later save shows its own time, storeOrderRows.ts savedLate, C6) */
export function* customerTotalsSteps(orders: CountedOrder[], span: Span): Steps<{ people: Map<string, { name: string; city: string; orders: number; spent: number; net: number; at: number; first: number; last: number; since: number }>; unknown: number }> {
  const ever = new Map<string, { first: number; last: number; since: number }>();
  let n = 0;
  for (const o of orders) {
    if (++n % STEP_ROWS === 0) yield;
    const t = firstSale(o);
    const k = t === null ? "" : customerKey(o);
    /* their purchases up to the period's end only: a closed period never shows a later one */
    if (!k || t === null || t >= span.to) continue;
    const placed = (o as { placed?: number }).placed;
    /* an order counted from a later save (savedLate) that was entered as a sale (it became one the day it was saved:
       its save, or a status set a moment after it) is shown at its own time (C6: the customer's order dates); one sold
       on a later day is shown then, as every other order is shown when it became a sale */
    const shown = placed !== undefined && jordanDayNumber(t) === jordanDayNumber(o.created) ? placed : t;
    const e = ever.get(k) ?? { first: shown, last: shown, since: t };
    e.first = Math.min(e.first, shown);
    e.last = Math.max(e.last, shown);
    e.since = Math.min(e.since, t);
    ever.set(k, e);
  }
  const people = new Map<string, { name: string; city: string; orders: number; spent: number; net: number; at: number; first: number; last: number; since: number }>();
  let unknown = 0;
  for (const o of orders) {
    if (++n % STEP_ROWS === 0) yield;
    if (!soldIn(o, span)) continue;
    const k = customerKey(o);
    if (!k) {
      unknown += 1;
      continue;
    }
    const e = ever.get(k) as { first: number; last: number; since: number };
    const p = people.get(k) ?? { name: o.customer, city: "", orders: 0, spent: 0, net: 0, at: 0, first: e.first, last: e.last, since: e.since };
    /* the name (and city) on his newest order is the one shown */
    if (o.created >= p.at) {
      p.name = o.customer;
      p.at = o.created;
      if (o.city) p.city = o.city;
    }
    if (!p.city && o.city) p.city = o.city;
    const split = orderSplit(o);
    p.orders += 1;
    p.spent += split.total;
    p.net += split.net;
    people.set(k, p);
  }
  return { people, unknown };
}
/** The same, all at once */
export const customerTotals = (orders: CountedOrder[], span: Span): { people: Map<string, { name: string; city: string; orders: number; spent: number; net: number; at: number; first: number; last: number; since: number }>; unknown: number } => atOnce(customerTotalsSteps(orders, span));

export function customersReport(orders: CountedOrder[], span: Span): CustomersReport {
  const { people, unknown } = customerTotals(orders, span);
  const list = Array.from(people.values());
  return {
    customers: list.length,
    repeat: list.filter((p) => p.orders > 1).length,
    newCustomers: list.filter((p) => p.since >= span.from).length,
    unknown,
    top: list
      .map((p) => ({ name: p.name, orders: p.orders, spent: fromFils(p.spent), net: fromFils(p.net) }))
      .sort((a, b) => b.orders - a.orders || b.spent - a.spent)
      .slice(0, 10),
  };
}

/* ============================== payments ============================== */

/** "none": an order added by hand, where no way of paying was saved */
export type PayKey = "card" | "cliq" | "cash" | "none";
export const PAY_KEYS: readonly PayKey[] = ["card", "cliq", "cash", "none"];

/** Each way to pay in `span` (the Reports page's Payments card and the Payments file, one function): `received` what
    customers were charged on the orders that became sales in it (by the day of the sale, as every sales figure: it adds
    up to salesFigures' total charged), `toCollect` the orders placed in it still on their way (by the day placed),
    `count` both kinds of orders (`collect` of them the ones still to collect), `sum` both amounts, and `test` its card or
    CliQ test orders placed in it (nothing charged: never counted). In JOD, added up in whole fils. */
export function* paymentsReportSteps(orders: CountedOrder[], span: Span): Steps<Record<PayKey, { count: number; collect: number; sum: number; received: number; toCollect: number; test: number }>> {
  const zero = () => ({ count: 0, collect: 0, sum: 0, received: 0, toCollect: 0, test: 0 });
  const out = { card: zero(), cliq: zero(), cash: zero(), none: zero() };
  let n = 0;
  for (const o of orders) {
    if (++n % STEP_ROWS === 0) yield;
    const row = out[o.pay ?? "none"];
    const sold = soldIn(o, span);
    if (sold) {
      row.count += 1;
      row.received += orderSplit(o).total;
    }
    if (!inSpan(o, span)) continue;
    /* as it stood at the period's end (orderAt), so a closed period never changes; an order counted as received in it
       (a sale, later moved back) is never counted again as still to collect (its move back is a refund on its day) */
    const a = orderAt(o, span.to);
    if (isTestOrder(a)) row.test += 1;
    else if (collectInPeriod(true, sold, a)) {
      row.count += 1;
      row.collect += 1;
      row.toCollect += orderSplit(o).total;
    }
  }
  for (const k of PAY_KEYS) {
    const r = out[k];
    r.sum = fromFils(r.received + r.toCollect);
    r.received = fromFils(r.received);
    r.toCollect = fromFils(r.toCollect);
  }
  return out;
}
/** The same, all at once */
export const paymentsReport = (orders: CountedOrder[], span: Span): Record<PayKey, { count: number; collect: number; sum: number; received: number; toCollect: number; test: number }> => atOnce(paymentsReportSteps(orders, span));

/* ============================== inventory ============================== */

export type InventoryReport = {
  /** Products not in the bin (hidden ones too: they are still his stock) */
  products: number;
  /** Units in stock, over the products with a counted stock */
  stock: number;
  /** Products whose stock has no limit (never low, never out) */
  unlimited: number;
  /** At or under the product's own "low stock" amount, but not 0 */
  low: number;
  out: number;
  inStock: number;
  /** Units sold in the period (on the orders that became sales in it: soldIn, the day every sales figure uses) */
  sold: number;
  /** Best sellers in the period, by units */
  topSold: { name: string; qty: number }[];
  /** Every product sold in the period and its units: a product he has now by its id, any other (deleted, or a line
      matching none) by the line's name, `id` null */
  units: { id: number | null; name: string; qty: number }[];
  /** Products running low or out, fewest first, to restock */
  lowList: { name: string; quantity: number; lowAt: number }[];
};

export function* inventoryReportSteps(products: Product[], orders: CountedOrder[], span: Span): Steps<InventoryReport> {
  const { live, counted, low, out, lowList, stock } = productView(products);
  const find = productFinder(products);
  const sold = new Map<string, { id: number | null; name: string; qty: number }>();
  let units = 0;
  let n = 0;
  for (const o of orders) {
    if (++n % STEP_ROWS === 0) yield;
    if (!soldIn(o, span)) continue;
    for (const line of o.items ?? []) {
      /* a product still in the list goes by its name today (it may have been renamed since) */
      const p = find(line);
      const key = p ? `p:${p.id}` : `n:${line.name}`;
      const r = sold.get(key) ?? { id: p ? p.id : null, name: p?.name ?? line.name, qty: 0 };
      r.qty += line.qty;
      sold.set(key, r);
      units += line.qty;
    }
  }
  /* the best sellers by name (two lines of one name are one best seller) */
  const byNameSold = new Map<string, number>();
  for (const r of sold.values()) byNameSold.set(r.name, (byNameSold.get(r.name) ?? 0) + r.qty);
  return {
    products: live.length,
    stock,
    unlimited: live.length - counted.length,
    low: low.length,
    out: out.length,
    inStock: live.length - low.length - out.length,
    sold: units,
    topSold: Array.from(byNameSold.entries()).map(([name, qty]) => ({ name, qty })).sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name)).slice(0, 10),
    units: Array.from(sold.values()),
    lowList: lowList.map((x) => ({ ...x })),
  };
}
/** The same, all at once */
export const inventoryReport = (products: Product[], orders: CountedOrder[], span: Span): InventoryReport => atOnce(inventoryReportSteps(products, orders, span));
