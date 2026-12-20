/* Closed months (owner, 20 Dec 2026): a month that has ended (in Jordan time) is worked out ONCE, saved, and never worked
   out again. Its Reports figures, its Bastah commission statement and every report file with EVERY column are kept as
   they were when it closed, so a month already sent to an accountant or paid on never moves, even if a calculation is
   later found wrong. Anything recorded afterwards (a refund, a cancel, a move back, Bastah's answer to an objection, a
   payment recorded late, a hand order saved late with an older time) counts in the month it was recorded in, the open
   one: every shared function already dates each entry by its own moment, and the closed month is never read again.

   This file is the ONE closing function (closeMonth) and the one way months are added up into a quarter or a year
   (mergeFigures, mergeFileParts, mergeStatements). The server closes a real store's months (server/closedMonths.ts,
   table closed_months); the platform tour closes its made-up store's months in the browser with the very same function
   (components/tourClosedMonths.ts). Every figure comes from the shared functions the pages use (storeNumbers.ts,
   sectionNumbers.ts, reportColumns.ts): one source of numbers.

   No React and no browser APIs: plain functions over plain data, the same on the server and in the browser. */

import type { CommissionStatement, StatementOrder } from "./commissionStatement";
import { closeStatement } from "./commissionStatement";
import { jordanDayKey, jordanDayStart, jordanParts } from "./jordanTime";
import type { Product } from "./records";
import {
  allPayRows,
  averageSoldOrder,
  buildRaw,
  customerRowsOf,
  endColumns,
  NOT_KEPT,
  NOT_KEPT_SOME,
  periodPeople,
  shownPayRows,
  sumCells,
  FILES,
  type FileInput,
  type FrozenFile,
  type Lang,
  type PayRow,
  type PersonRow,
  type Raw,
  type ReportCart,
  type ReportOrder,
  type StockRow,
} from "./reportColumns";
import { sectionNumbers, sortOptions, sortRows, summaryFigures, type Row, type SectionNumbers } from "./sectionNumbers";
import { divFils, fromFils, inventoryReport, ordersReport, paymentsReport, periodSpans, ratePercent, salesFigures, toFils, type CustomersReport, type OrdersReport, type PayKey, type Period, type SalesFigures, type Span } from "./storeNumbers";
import type { VisitStats } from "./visitStats";

/* ============================== months ============================== */

/** A Jordan calendar month, "YYYY-MM" */
export type MonthKey = string;
export const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** The Jordan month a moment is in */
export const monthOf = (t: number): MonthKey => jordanDayKey(t).slice(0, 7);
const parts = (m: MonthKey): [number, number] => {
  const [y, mo] = m.split("-").map(Number);
  return [y, mo];
};
/** The month's span: from 00:00 Jordan time on its 1st to 00:00 on the next month's 1st */
export function monthSpan(m: MonthKey): Span {
  const [y, mo] = parts(m);
  return { from: jordanDayStart(y, mo, 1), to: jordanDayStart(y, mo + 1, 1) };
}
/** The month `n` months after `m` (n may be below 0) */
export function addMonths(m: MonthKey, n: number): MonthKey {
  const [y, mo] = parts(m);
  const i = y * 12 + (mo - 1) + n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
}
/** The month as a report period */
export const monthPeriod = (m: MonthKey): Period => {
  const [year, month] = parts(m);
  return { kind: "month", year, month };
};
/** The Jordan days a commission statement covers (app/api/wallet/statement): `from` to `to` (yyyy-mm-dd, put in
    order), never past the store's today: a day still to come holds nothing, and a far end (9999-12-31) made the server
    work out each month up to it, live, one by one (r1 PR #47); and never before the store's first month (`first`, the
    month it was made in: server/closedMonths.ts storeFirstMonth): a month before it holds nothing, and a far start
    (0001-01-01) made the server go through some 24,000 empty months (r2 PR #47). Any length in between is kept as asked. */
export function statementSpan(from: string, to: string, today: string, first?: MonthKey | null): { from: string; to: string } {
  if (from > to) [from, to] = [to, from];
  if (to > today) to = today;
  if (first && from < `${first}-01`) from = `${first}-01`;
  if (from > to) from = to;
  return { from, to };
}

/** A month has ended in Jordan time by `now` */
export const monthEnded = (m: MonthKey, now: number): boolean => monthSpan(m).to <= now;

/** How long after a month ends it is first closed (Jordan time): a change written at 23:59:59 (stamped when its
    transaction began) may reach the database a moment after midnight, and the server's and the database's clocks may
    differ a little, so a month is closed only once this has passed; until then it is served live as its own month. Any
    change that still reaches it later is caught by its watermark (MonthMarks, markedAt) and counted in a later month. */
export const SETTLE_MS = 30 * 60_000;
/** A month has ended and settled by `now`: it can be closed */
export const closable = (m: MonthKey, now: number): boolean => monthSpan(m).to + SETTLE_MS <= now;

/* ============================== the watermark of a closed month ============================== */

/** What a closed month's closing read, as high-water marks (closed months, owner 20 Dec 2026, C2): the highest id it saw
    of the store's status changes (h: order_status_history, which also records the saves of his own orders: a hand
    order's first save is its "made" row), refunds (r: order_refunds), payments (p), payment corrections (e: payment_edits)
    and objections raised (o: commission_objections); and, for the changes made by updating a row (no new id), the rows it
    saw changed inside the month: refunds undone (u: order_refunds ids) and objections answered (a: commission_objections
    ids). Anything above a mark (or not in the list) was not seen when the month closed, so it belongs to a LATER month
    (markedAt), even when its own time is inside the closed one; anything at or below it is inside the closed month. */
export type MonthMarks = { h: number; r: number; p: number; e: number; o: number; u: number[]; a: number[] };
/** Every closed month of a store with its moment and marks, oldest first (server/closedMonths.ts markBook) */
export type MarkBook = readonly { month: MonthKey; closedAt: number; marks: MonthMarks }[];
export type MarkKind = "h" | "r" | "p" | "e" | "o" | "u" | "a";

/** The moment a recorded change counts at (the one watermark rule): its own time `at`, unless that falls in a closed month
    whose closing did not see it (its id above the month's mark, or not in its list): then the moment that month closed,
    and again for the next closed month it lands in, so it is counted once, in the first month that had not closed
    without it (the month it was recorded in, or a later one) and never in a closed month that left it out */
export function markedAt(book: MarkBook | null | undefined, kind: MarkKind, id: number, at: number): number {
  if (!book?.length || !Number.isFinite(at)) return at;
  let t = at;
  for (const b of book) {
    const span = monthSpan(b.month);
    if (t < span.from || t >= span.to) continue;
    const v = b.marks[kind];
    const seen = Array.isArray(v) ? v.includes(id) : id <= v;
    if (!seen) t = Math.max(t, b.closedAt, span.to);
  }
  return t;
}

/** Marks as kept (closed_months.marks): themselves when they look right */
export function cleanMarks(v: unknown): MonthMarks | null {
  if (!v || typeof v !== "object") return null;
  const m = v as Record<string, unknown>;
  const n = (k: string) => (typeof m[k] === "number" && Number.isFinite(m[k]) ? (m[k] as number) : null);
  const list = (k: string) => (Array.isArray(m[k]) && (m[k] as unknown[]).every((x) => typeof x === "number") ? (m[k] as number[]) : null);
  const h = n("h"), r = n("r"), p = n("p"), e = n("e"), o = n("o"), u = list("u"), a = list("a");
  return h === null || r === null || p === null || e === null || o === null || !u || !a ? null : { h, r, p, e, o, u, a };
}

/** The months a period is made of, oldest first, up to the month `now` is in (none in the future): a month, a quarter,
    a year, or this month */
export function monthsOfPeriod(p: Period, now: number): MonthKey[] {
  const cur = monthOf(now);
  let first: MonthKey;
  let count: number;
  switch (p.kind) {
    case "month":
      first = `${p.year}-${String(p.month).padStart(2, "0")}`;
      count = 1;
      break;
    case "quarter":
      first = `${p.year}-${String((p.quarter - 1) * 3 + 1).padStart(2, "0")}`;
      count = 3;
      break;
    case "year":
      first = `${p.year}-01`;
      count = 12;
      break;
    default:
      return [cur];
  }
  const out: MonthKey[] = [];
  for (let i = 0; i < count; i++) {
    const m = addMonths(first, i);
    if (m > cur) break;
    out.push(m);
  }
  return out;
}

/** The period's span as the page shows it: whole months, the current one up to now (storeNumbers.ts periodSpans) */
export const monthsSpan = (months: readonly MonthKey[], now: number): Span =>
  months.length ? { from: monthSpan(months[0]).from, to: Math.min(monthSpan(months[months.length - 1]).to, now) } : { from: now, to: now };

/** The visits of the days of `span` (Jordan dates, as the server keeps them) */
export function visitsIn(history: readonly { day: string; visits: number }[], span: Span): number {
  let n = 0;
  for (const h of history) {
    const [y, m, d] = h.day.split("-").map(Number);
    const t = jordanDayStart(y, m, d);
    if (t >= span.from && t < span.to) n += h.visits;
  }
  return n;
}

/* ============================== the Reports page's figures ============================== */

/** Everything the Reports page shows of a period (its KPIs, the Payments and Best sellers cards, and the report sections:
    Summary, Sales, Orders), worked out by the page's own functions. A closed month keeps it; a quarter or a year adds
    its months up (mergeFigures). `people`: each customer of the period with a keyed fingerprint of who they are (never
    the phone or email: the server keys it with its secret, server/closedMonths.ts), so customers are told apart across
    months. */
export type PageFigures = {
  sum: ReturnType<typeof summaryFigures>;
  o: OrdersReport;
  c: CustomersReport;
  x: SectionNumbers;
  pay: ReturnType<typeof paymentsReport>;
  /** units sold, and by product name (every one; the page shows the first ones) */
  inv: { sold: number; byName: { name: string; qty: number }[] };
  /** the period's visits; null when they are not counted (not signed in) */
  visits: number | null;
  people: PersonRow[];
};

/** How many customers the "most orders" list and the best sellers keep */
const TOP = 10;

/** The customers figures of a period from its people (the same rules as storeNumbers.ts customersReport) */
function customersOf(people: readonly PersonRow[], unknown: number, span: Span): CustomersReport {
  const buyers = people.filter((p) => p.orders > 0);
  return {
    customers: buyers.length,
    repeat: buyers.filter((p) => p.orders > 1).length,
    newCustomers: buyers.filter((p) => (p.since ?? p.first) >= span.from).length,
    unknown,
    top: customerRowsOf(buyers)
      .slice(0, TOP)
      .map((p) => ({ name: p.name, orders: p.orders, spent: p.spent, net: p.net })),
  };
}

/** The best sellers by name: most units first, then by name */
const topSold = (byName: readonly { name: string; qty: number }[]) => [...byName].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name));

/** The Reports page's figures of `span`. `hashKey`: how a customer's key is kept (the server's keyed fingerprint; the
    tour, whose customers are made up, keeps it as it is). */
export function pageFigures(
  orders: ReportOrder[],
  products: Product[],
  span: Span,
  rateBp: number,
  history: readonly { day: string; visits: number }[] | null,
  hashKey: (k: string) => string = (k) => k,
): PageFigures {
  const inv = inventoryReport(products, orders, span);
  const byName = new Map<string, number>();
  for (const u of inv.units) byName.set(u.name, (byName.get(u.name) ?? 0) + u.qty);
  const { people, unknown } = periodPeople(orders, span);
  const kept = people.map((p) => ({ ...p, k: hashKey(p.k) }));
  return {
    sum: summaryFigures(orders, products, span, rateBp),
    o: ordersReport(orders, span),
    c: customersOf(kept, unknown, span),
    x: sectionNumbers(orders, products, span),
    pay: paymentsReport(orders, span),
    inv: { sold: inv.sold, byName: topSold(Array.from(byName, ([name, qty]) => ({ name, qty }))) },
    visits: history ? visitsIn(history, span) : null,
    people: kept,
  };
}

/** The best sellers the page shows */
export const bestSellers = (f: Pick<PageFigures, "inv">): { name: string; qty: number }[] => f.inv.byName.slice(0, TOP);

/* ---------- adding months up ---------- */

/* whole fils of JOD amounts, added up and turned back once */
const addJod = (vals: readonly number[]): number => fromFils(vals.reduce((n, v) => n + toFils(v), 0));
const addN = (vals: readonly number[]): number => vals.reduce((n, v) => n + v, 0);
const addNull = (vals: readonly (number | null)[]): number | null => (vals.every((v) => v === null) ? null : addJod(vals.map((v) => v ?? 0)));
const addPay = <K extends string>(list: readonly Record<K, number>[], keys: readonly K[]): Record<K, number> =>
  Object.fromEntries(keys.map((k) => [k, addJod(list.map((r) => r[k]))])) as Record<K, number>;
const PAYS = ["cash", "cliq", "card", "none"] as const;

function addSales(list: readonly SalesFigures[]): SalesFigures {
  const fils = (k: keyof SalesFigures["fils"]) => addN(list.map((f) => f.fils[k]));
  const net = fils("net");
  const orders = addN(list.map((f) => f.orders));
  return {
    orders,
    gross: addJod(list.map((f) => f.gross)),
    discounts: addJod(list.map((f) => f.discounts)),
    net: fromFils(net),
    delivery: addJod(list.map((f) => f.delivery)),
    charged: addJod(list.map((f) => f.charged)),
    average: orders ? fromFils(divFils(net, orders)) : 0,
    totalOnly: addN(list.map((f) => f.totalOnly)),
    unbalanced: addN(list.map((f) => f.unbalanced)),
    cogs: addJod(list.map((f) => f.cogs)),
    cogsUnknown: addN(list.map((f) => f.cogsUnknown)),
    costUnknownSales: addJod(list.map((f) => f.costUnknownSales)),
    costedOrders: addN(list.map((f) => f.costedOrders)),
    freeDelivery: addJod(list.map((f) => f.freeDelivery)),
    freeDeliveryOrders: addN(list.map((f) => f.freeDeliveryOrders)),
    freeDeliveryEstimated: list.some((f) => f.freeDeliveryEstimated),
    /* the different products of each month added up (no screen shows it) */
    products: { all: addN(list.map((f) => f.products.all)), withCost: addN(list.map((f) => f.products.withCost)) },
    expected: { orders: addN(list.map((f) => f.expected.orders)), sales: addJod(list.map((f) => f.expected.sales)) },
    notCharged: addN(list.map((f) => f.notCharged)),
    vat: addNull(list.map((f) => f.vat)),
    byPay: addPay(list.map((f) => f.byPay), PAYS),
    fils: { gross: fils("gross"), discounts: fils("discounts"), net, delivery: fils("delivery"), charged: fils("charged"), cogs: fils("cogs"), costUnknownSales: fils("costUnknownSales"), freeDelivery: fils("freeDelivery") },
  };
}

type Commission = PageFigures["sum"]["commission"];
const addCommission = (list: readonly Commission[]): Commission => ({
  fee: addJod(list.map((c) => c.fee)),
  rates: Array.from(new Set(list.flatMap((c) => c.rates))).sort((a, b) => a - b),
  answered: addN(list.map((c) => c.answered)),
  adjusted: addJod(list.map((c) => c.adjusted)),
  base: addJod(list.map((c) => c.base)),
  orders: addN(list.map((c) => c.orders)),
});

function addSummary(list: readonly PageFigures["sum"][]): PageFigures["sum"] {
  const r = list.map((s) => s.refunds);
  return {
    figures: addSales(list.map((s) => s.figures)),
    commission: addCommission(list.map((s) => s.commission)),
    wallet: addCommission(list.map((s) => s.wallet)),
    cogs: addJod(list.map((s) => s.cogs)),
    cogsBack: addJod(list.map((s) => s.cogsBack)),
    freeDelivery: addJod(list.map((s) => s.freeDelivery)),
    vat: addNull(list.map((s) => s.vat)),
    vatRefunds: addJod(list.map((s) => s.vatRefunds)),
    costs: addJod(list.map((s) => s.costs)),
    profit: addJod(list.map((s) => s.profit)),
    unknownCost: addJod(list.map((s) => s.unknownCost)),
    estimated: list.some((s) => s.estimated),
    costsEstimated: list.some((s) => s.costsEstimated),
    /* each month's orders with every cost known that had anything in it, added up (the page only asks whether it is 0) */
    costedEntries: addN(list.map((s) => s.costedEntries)),
    refunds: {
      count: addN(r.map((x) => x.count)),
      amount: addJod(r.map((x) => x.amount)),
      net: addJod(r.map((x) => x.net)),
      cogs: addJod(r.map((x) => x.cogs)),
      vat: addJod(r.map((x) => x.vat)),
      byPay: addPay(r.map((x) => x.byPay), PAYS),
    },
    afterRefunds: addJod(list.map((s) => s.afterRefunds)),
  };
}

function addOrders(list: readonly OrdersReport[]): OrdersReport {
  const statuses = Object.keys(list[0].byStatus) as (keyof OrdersReport["byStatus"])[];
  const byStatus = Object.fromEntries(statuses.map((k) => [k, addN(list.map((o) => o.byStatus[k]))])) as OrdersReport["byStatus"];
  const all = addN(list.map((o) => o.all));
  return {
    all,
    byStatus,
    byDay: list.flatMap((o) => o.byDay),
    delivery: addN(list.map((o) => o.delivery)),
    pickup: addN(list.map((o) => o.pickup)),
    online: addN(list.map((o) => o.online)),
    manual: addN(list.map((o) => o.manual)),
    cancelRate: ratePercent(byStatus.cancelled, all),
    test: addN(list.map((o) => o.test)),
  };
}

/** Customers of several months as one period's: by their key, their orders, spend and lost orders added up, their first
    and last purchase the earliest and latest, the name and city of their newest order */
export function addPeople(list: readonly (readonly PersonRow[])[]): PersonRow[] {
  const out = new Map<string, PersonRow>();
  for (const people of list)
    for (const p of people) {
      const q = out.get(p.k);
      if (!q) {
        out.set(p.k, { ...p });
        continue;
      }
      if (p.orders > 0 && (q.orders === 0 || p.at >= q.at)) {
        q.name = p.name;
        q.at = p.at;
        if (p.city) q.city = p.city;
      }
      if (!q.city && p.city) q.city = p.city;
      q.spent = addJod([q.spent, p.spent]);
      q.net = addJod([q.net, p.net]);
      q.lost += p.lost;
      if (p.orders > 0) {
        q.first = q.orders > 0 ? Math.min(q.first, p.first) : p.first;
        const since = q.orders > 0 ? Math.min(q.since ?? q.first, p.since ?? p.first) : (p.since ?? p.first);
        if (since !== q.first) q.since = since;
        else delete q.since;
        q.last = q.orders > 0 ? Math.max(q.last, p.last) : p.last;
      }
      q.orders += p.orders;
    }
  return Array.from(out.values());
}

/* rows by key added up (amounts in whole fils), in the sections' order */
function addRows<T extends Row>(lists: readonly (readonly T[])[], sort: (rows: T[]) => T[]): T[] {
  const out = new Map<string, T>();
  for (const list of lists)
    for (const r of list) {
      const q = out.get(r.key);
      if (!q) out.set(r.key, { ...r });
      else {
        q.amount = addJod([q.amount, r.amount]);
        q.orders += r.orders;
      }
    }
  return sort(Array.from(out.values()));
}

function addSections(list: readonly SectionNumbers[], people: readonly PersonRow[]): SectionNumbers {
  const ways = Object.keys(list[0].ways) as (keyof SectionNumbers["ways"])[];
  const buyers = people.filter((p) => p.orders > 0);
  return {
    days: list.flatMap((x) => x.days),
    salesByChannel: addRows(list.map((x) => x.salesByChannel), (r) => sortRows(r)),
    ordersByChannel: addRows(list.map((x) => x.ordersByChannel), (r) => sortRows(r, "orders")),
    products: addRows(list.map((x) => x.products), (r) => sortRows(r)),
    options: addRows(list.map((x) => x.options), sortOptions),
    categories: addRows(list.map((x) => x.categories), (r) => sortRows(r)),
    brands: addRows(list.map((x) => x.brands), (r) => sortRows(r)),
    promotions: addRows(list.map((x) => x.promotions), (r) => sortRows(r)),
    ways: Object.fromEntries(ways.map((k) => [k, addN(list.map((x) => x.ways[k]))])) as SectionNumbers["ways"],
    noCourier: addN(list.map((x) => x.noCourier)),
    customers: buyers.length,
    customerOrders: addN(buyers.map((p) => p.orders)),
  };
}

/** The figures of a period made of several months (oldest first; the open month's live figures among them when it is
    inside): every amount added up in whole fils, every rate worked out again from the added parts, customers told apart
    by their key. `span`: the whole period (who is a new customer). */
export function mergeFigures(list: readonly PageFigures[], span: Span): PageFigures {
  if (list.length === 1) return list[0];
  const people = addPeople(list.map((f) => f.people));
  const byName = new Map<string, number>();
  for (const f of list) for (const b of f.inv.byName) byName.set(b.name, (byName.get(b.name) ?? 0) + b.qty);
  const pay = Object.fromEntries(
    (["card", "cliq", "cash", "none"] as PayKey[]).map((k) => {
      const rows = list.map((f) => f.pay[k]);
      const received = addJod(rows.map((r) => r.received));
      const toCollect = addJod(rows.map((r) => r.toCollect));
      return [k, { count: addN(rows.map((r) => r.count)), collect: addN(rows.map((r) => r.collect)), sum: addJod([received, toCollect]), received, toCollect, test: addN(rows.map((r) => r.test)) }];
    }),
  ) as PageFigures["pay"];
  return {
    sum: addSummary(list.map((f) => f.sum)),
    o: addOrders(list.map((f) => f.o)),
    c: customersOf(people, addN(list.map((f) => f.c.unknown)), span),
    x: addSections(list.map((f) => f.x), people),
    pay,
    inv: { sold: addN(list.map((f) => f.inv.sold)), byName: topSold(Array.from(byName, ([name, qty]) => ({ name, qty }))) },
    /* not counted only when no month counts them (a month before the store was made counts 0: closeBefore) */
    visits: list.some((f) => f.visits === null) ? null : addN(list.map((f) => f.visits as number)),
    people,
  };
}

/* ============================== the commission statement ============================== */

/** A statement that opens on `openingFils` (the closing balance of the month before, when that one is closed: each month
    opens where the last ended), its own moves kept (commission, back, answers, payments), its closing worked out from
    them, to the fils */
export function chainStatement(s: CommissionStatement, openingFils: number): CommissionStatement {
  if (toFils(s.opening) === openingFils) return s;
  const closing = openingFils + toFils(s.commission) - toFils(s.back) + toFils(s.adjusted) - toFils(s.paid);
  return { ...s, opening: fromFils(openingFils), closing: fromFils(closing) };
}

/** The statement of several months (oldest first) as one period's: the first one's opening, the last one's closing and
    moment, the commission, back, answers and payments added up, the orders and payments one after the other */
export function mergeStatements(list: readonly CommissionStatement[]): CommissionStatement {
  if (list.length === 1) return list[0];
  const first = list[0];
  const last = list[list.length - 1];
  const fils = (k: "commission" | "back" | "adjusted" | "paid") => list.reduce((n, s) => n + toFils(s[k]), 0);
  const opening = toFils(first.opening);
  const s = closeStatement({ from: first.from, to: last.to, asOf: last.asOf, openingFils: opening, closingFils: toFils(last.closing), backFils: fils("back"), orders: list.flatMap((x) => x.orders), payments: list.flatMap((x) => x.payments) });
  return s;
}

/** A statement row's own key: its order and the moment this stint of owing was delivered (a row of the months added up
    and the same row of the whole period's own statement have the same key) */
export const statementRowKey = (o: Pick<StatementOrder, "n" | "delivered">): string => `${o.n}|${o.delivered}`;
/** What a quarter's or a year's statement reads at the period's end for each row (C3): its state, when it was due, what
    was paid on it and is left to pay, and Bastah's answer to an objection on it */
export type StatementEnd = Pick<StatementOrder, "state" | "dueAt" | "covered" | "left" | "objection">;
/** Each row's end values of a period's own statement, read at the period's end, by statementRowKey */
export function statementEnds(s: CommissionStatement): Record<string, StatementEnd> {
  const out: Record<string, StatementEnd> = {};
  for (const o of s.orders) out[statementRowKey(o)] = { state: o.state, dueAt: o.dueAt, covered: o.covered, left: o.left, objection: o.objection };
  return out;
}
/** The months' statement added up (mergeStatements) with each row's state, paid on it, left to pay and objection as they
    stood at the period's end (its end's: a row not in it, an order deleted since, keeps its own). Every balance line is
    the months' own (opening, commission, back, answers, payments, closing), so the rows' "left to pay" and the closing
    balance describe the same moment. */
export function withStatementEnd(s: CommissionStatement, end: Record<string, StatementEnd> | null | undefined): CommissionStatement {
  if (!end) return s;
  return { ...s, orders: s.orders.map((o) => (end[statementRowKey(o)] ? { ...o, ...end[statementRowKey(o)] } : o)) };
}

/** chainStatement for a store whose statement is worked out from its orders as they are now, with no dated moves (the
    platform tour, components/tourClosedMonths.ts): a closed month that changed since (an order refunded, cancelled or
    moved back after it closed) makes the live opening differ from the saved closing; the difference is this month's
    own line (commission back when it went down, an answer when it went up), so the open month opens where the last one
    closed and closes where the store's Wallet stands now */
export function chainBooked(s: CommissionStatement, openingFils: number): CommissionStatement {
  const diff = toFils(s.opening) - openingFils;
  if (!diff) return s;
  const back = toFils(s.back) + (diff < 0 ? -diff : 0);
  const adjusted = toFils(s.adjusted) + (diff > 0 ? diff : 0);
  return { ...s, opening: fromFils(openingFils), back: fromFils(back), adjusted: fromFils(adjusted) };
}

/* ============================== the report files ============================== */

/** What a month keeps beside its files so the months of a quarter or a year add up: the Orders file's net sales (whole
    fils) and sold orders (its average), the customers (by their key), every way to pay's row, and each Inventory row's
    product (p:<id> for one in his products; one no longer in them keeps its id too, marked gone: p:<id>!, so a product
    deleted during a quarter is one row; n:<name> only when its id is not known) */
export type FileAux = { orders: { net: number; sold: number }; people: PersonRow[]; pay: PayRow[]; stock: string[] };

/** One month's part of a file: the file with every column, what it keeps beside it, and its statement */
export type FilePart = { file: FrozenFile; aux: FileAux; statement: CommissionStatement | null };

/** What a month's files are made from */
export type MonthInput = {
  orders: ReportOrder[];
  products: Product[];
  visits: VisitStats | null;
  carts: ReportCart[] | null;
  /** instead of the carts, the line the file has (a closed month: the server keeps carts for 30 days only) */
  cartsNote?: Record<Lang, string>;
  stockAtEnd?: Record<number, number | null>;
  statement: CommissionStatement | null;
  rateBp: number;
  /** the moment the files are made (closing: the moment the month closed) */
  now: number;
  /** closing the last month of a quarter (and of a year): that period's own commission statement read at its end, whose
      rows' state, paid on it and left to pay the quarter's (year's) statement shows (C3) */
  endStatements?: { quarter?: CommissionStatement | null; year?: CommissionStatement | null };
  /** not every store order could be read: the orders placed before this moment are not in it (components/orderCut.ts).
      A month is never closed from such data: it is served live, with the note, until it can be read whole. */
  cutBefore?: number | null;
};

const fileInput = (lang: Lang, m: MonthInput): FileInput => ({
  lang,
  orders: m.orders,
  products: m.products,
  visits: m.visits,
  carts: m.carts,
  ...(m.cartsNote ? { cartsNote: m.cartsNote[lang] } : {}),
  ...(m.stockAtEnd ? { stockAtEnd: m.stockAtEnd } : {}),
  statement: m.statement,
  rateBp: m.rateBp,
  now: new Date(m.now),
});

/** What a period's files keep beside them (FileAux), from the same functions as the files */
export function fileAux(m: MonthInput, span: Span, hashKey: (k: string) => string): FileAux {
  const s = salesFigures(m.orders, m.products, span);
  const { people } = periodPeople(m.orders, span);
  const inv = inventoryReport(m.products, m.orders, span);
  const live = m.products.filter((p) => !p.deletedAt).map((p) => `p:${p.id}`);
  /* a product sold that he no longer has: its id from his deleted products, else from the sold lines (stockRows lists
     these rows in the same order, by name) */
  const goneId = new Map<string, number>();
  for (const p of m.products) if (p.deletedAt && !goneId.has(p.name)) goneId.set(p.name, p.id);
  for (const o of m.orders) for (const l of o.items ?? []) if (typeof l.id === "number" && !goneId.has(l.name)) goneId.set(l.name, l.id);
  const gone = inv.units.filter((u) => u.id === null).map((u) => (goneId.has(u.name) ? `p:${goneId.get(u.name)}!` : `n:${u.name}`));
  return { orders: { net: s.fils.net, sold: s.orders }, people: people.map((p) => ({ ...p, k: hashKey(p.k) })), pay: allPayRows(m.orders, span), stock: [...live, ...gone] };
}

/** One file of the month `period` covers, with every column (what a closed month keeps, or the open month's part of a
    quarter or a year) */
export const monthFile = (section: number, lang: Lang, period: Period, m: MonthInput): FrozenFile => buildRaw(section, period, fileInput(lang, m));

/* the Inventory file of several months: the last month's products (as they were when it closed) with each one's units
   of every month, and a row of its own for a product sold in an earlier month that was gone by the last */
function addStock(parts: readonly FilePart[], period: Period, ctx: FileInput): FrozenFile {
  const last = parts[parts.length - 1].file;
  const u = last.ids.indexOf("units");
  const name = last.ids.indexOf("product");
  const units = new Map<string, { name: string; qty: number }>();
  /* a product by its id whether it was still in his products that month or gone ("p:9" and "p:9!" are one product) */
  const base = (k: string) => (k.endsWith("!") ? k.slice(0, -1) : k);
  const isLive = (k: string | undefined) => !!k && k.startsWith("p:") && !k.endsWith("!");
  for (const p of parts)
    p.file.cells.forEach((row, i) => {
      const key = p.aux.stock[i];
      if (!key) return;
      const q = units.get(base(key)) ?? { name: String(row[name] ?? ""), qty: 0 };
      q.qty += typeof row[u] === "number" ? (row[u] as number) : 0;
      units.set(base(key), q);
    });
  const lastKeys = new Set(parts[parts.length - 1].aux.stock.filter(isLive));
  const cells = last.cells
    .map((row, i) => ({ row, key: parts[parts.length - 1].aux.stock[i] }))
    .filter((r) => isLive(r.key))
    .map(({ row, key }) => row.map((v, j) => (j === u ? (units.get(key)?.qty ?? 0) : v)));
  const gone: StockRow[] = [];
  for (const [key, q] of units) if (!lastKeys.has(key)) gone.push({ p: null, name: q.name, units: q.qty });
  if (gone.length) cells.push(...buildRaw(6, period, ctx, { rows: gone }).cells);
  return { ...last, cells, total: totalOf(6, last.ids, cells) };
}

/* a file's Total line as the plain sums of its cells (a file whose rows were added up from months) */
function totalOf(section: number, ids: readonly string[], cells: readonly Raw[][]): Raw[] | null {
  const def = FILES[section];
  if (!def.totals || !cells.length) return null;
  return ids.map((id, i) => {
    const c = def.columns.find((x) => x.id === id);
    return c?.sum ? sumCells(c.kind, cells.map((r) => r[i])) : null;
  });
}

/** A file of a period made of several months (oldest first): each closed month's saved part and the open month's live
    one when it is inside. Day files and lists one after the other, their Total line added up from the months' Totals
    (an average or a rate worked out again from the added parts); customers, ways to pay and products added up by
    their key; the statement from the months' statements (mergeStatements). `ctx`: the language, rate and moment for
    rows written again. */
export function mergeFileParts(section: number, parts: readonly FilePart[], period: Period, ctx: FileInput, end?: EndFile | null): FrozenFile {
  if (parts.length === 1) return parts[0].file;
  const lang = ctx.lang;
  const t = (ar: string, en: string) => (lang === "ar" ? ar : en);
  if (section === 8) {
    const list = parts.map((p) => p.statement).filter((s): s is CommissionStatement => s !== null);
    /* each row's state, paid on it and left to pay as they stood at the period's end (C3) */
    return buildRaw(8, period, { ...ctx, statement: list.length ? withStatementEnd(mergeStatements(list), end?.statement) : null });
  }
  if (section === 2) {
    const people = addPeople(parts.map((p) => p.aux.people));
    /* lost orders are read at the period's end: its own end's, never the months' added up */
    if (end?.lost) for (const q of people) q.lost = end.lost[q.k] ?? 0;
    return buildRaw(2, period, ctx, { rows: customerRowsOf(people) });
  }
  if (section === 5) {
    const by = new Map<PayRow["key"], PayRow>();
    for (const p of parts)
      for (const r of p.aux.pay) {
        const q = by.get(r.key);
        by.set(
          r.key,
          q
            ? { key: r.key, orders: q.orders + r.orders, collect: q.collect + r.collect, received: addJod([q.received, r.received]), toCollect: addJod([q.toCollect, r.toCollect]), total: addJod([q.total, r.total]), test: q.test + r.test, refunded: addJod([q.refunded, r.refunded]) }
            : { ...r },
        );
      }
    /* what is still to collect (and its orders, and the test orders) is the period's end's; received and refunded the
       months' added up */
    if (end?.pay)
      for (const e of end.pay) {
        const r = by.get(e.key);
        if (!r) continue;
        by.set(e.key, { ...r, orders: r.orders - r.collect + e.collect, collect: e.collect, toCollect: e.toCollect, test: e.test, total: addJod([r.received, e.toCollect]) });
      }
    return buildRaw(5, period, ctx, { rows: shownPayRows(Array.from(by.values())) });
  }
  /* a part with one line instead of rows (a closed month's abandoned carts are not kept): the rows of the others, and
     the line above the table */
  const withRows = parts.filter((p) => p.file.note === null);
  const notes = Array.from(new Set(parts.filter((p) => p.file.note !== null).map((p) => p.file.note as string)));
  if (!withRows.length) return parts[parts.length - 1].file;
  if (section === 6) return addStock(withRows, period, ctx);
  const first = withRows[0].file;
  const ids = first.ids;
  const def = FILES[section];
  /* a column's name: the one with an estimate's words when any month has them */
  const head = ids.map((_, i) => withRows.map((p) => p.file.head[i] ?? "").reduce((a, b) => (b.length > a.length ? b : a), ""));
  const cells = withRows.flatMap((p) => p.file.cells);
  const totals = withRows.map((p) => p.file.total).filter((x): x is Raw[] => x !== null);
  let total: Raw[] | null = null;
  if (def.totals && totals.length) {
    const col = (id: string) => totals.map((tl) => tl[ids.indexOf(id)]);
    const notKept = t(NOT_KEPT[0], NOT_KEPT[1]);
    total = ids.map((id, i) => {
      const c = def.columns.find((x) => x.id === id);
      if (!c || !(c.sum || c.total || c.whole)) return null;
      /* «متوسط الطلب»: the months' net sales over their sold orders */
      if (section === 1 && c.whole) {
        const net = addN(withRows.map((p) => p.aux.orders.net));
        const sold = addN(withRows.map((p) => p.aux.orders.sold));
        return averageSoldOrder(fromFils(net), sold);
      }
      if (section === 3 && (id === "visitors" || id === "visits" || id === "views")) {
        const vals = col(id);
        if (vals.every((v) => typeof v === "number")) return addN(vals as number[]);
        return vals.every((v) => v === notKept) ? notKept : t(NOT_KEPT_SOME[0], NOT_KEPT_SOME[1]);
      }
      if (section === 3 && id === "conversion") {
        const visits = col("visits");
        if (visits.some((v) => typeof v !== "number")) return null;
        const v = addN(visits as number[]);
        return v ? ratePercent(addN(col("orders") as number[]), v) : null;
      }
      return sumCells(c.kind, totals.map((tl) => tl[i]));
    });
  }
  const top: [string, string][] = [];
  for (const p of withRows) for (const l of p.file.top) if (!top.some((x) => x[0] === l[0])) top.push(l);
  for (const n of notes) top.push([t("ملاحظة", "Note"), n]);
  const out = { ...first, head, cells, total, top, bottom: [], more: [] };
  return end?.rows ? withEnd(section, out, end) : out;
}

/* ============================== a period's end ============================== */

/** What a quarter's or a year's file reads at the period's end (Column.end), as it stood at the end of its last month:
    for the day files and the order lines, those columns of each row (by its day, or its order) and of the Total line;
    for Customers each one's lost orders (by their key); for Payments every way to pay's row */
export type EndFile = { ids: string[]; rows?: Record<string, Raw[]>; total?: Raw[] | null; lost?: Record<string, number>; pay?: PayRow[]; statement?: Record<string, StatementEnd> };

/** What the Reports page reads at a quarter's or a year's end: the orders placed in it as they stood then (the orders
    report, each day's orders, the orders by channel, the delivery ways and the open orders with no courier), what was
    still on its way, still to collect, not charged */
export type EndFigures = {
  o: OrdersReport;
  pay: PageFigures["pay"];
  expected: SalesFigures["expected"];
  notCharged: number;
  ordersByChannel: SectionNumbers["ordersByChannel"];
  /** each day's orders placed (sectionNumbers days), by the day's start */
  dayOrders: Record<string, number>;
  /** left out by an end saved before they were kept: the months' added up then */
  ways?: SectionNumbers["ways"];
  noCourier?: number;
};

/** A quarter's or a year's end: worked out ONCE, when its last month closes (closeMonth), from the same data; the open
    period's now. `statement`: each statement row's end values (statementEnds of the period's own statement) */
export type PeriodEnd = { figures: EndFigures; files: Record<Lang, (EndFile | null)[]>; statement?: Record<string, StatementEnd> };

/* the files whose end columns are found again by their rows: the day files (by the day) and the order lines (by the
   order: its number and the moment it was placed) */
const ROW_END = new Set([0, 1, 3, 7]);
function rowKey(section: number, ids: readonly string[], row: readonly Raw[]): string {
  if (section === 7) return `${row[ids.indexOf("number")]}|${row[ids.indexOf("placedAt")]}`;
  return String(row[ids.indexOf("day")]);
}

/** One file's end: the period's own file, read at its end, kept for its end columns only */
export function endFile(section: number, lang: Lang, p: Period, m: MonthInput, hashKey: (k: string) => string): EndFile | null {
  const span = periodSpans(p, m.now).span;
  if (section === 2) {
    const lost: Record<string, number> = {};
    for (const q of periodPeople(m.orders, span).people) if (q.lost) lost[hashKey(q.k)] = q.lost;
    return { ids: [], lost };
  }
  if (section === 5) return { ids: [], pay: allPayRows(m.orders, span) };
  if (!ROW_END.has(section)) return null;
  const f = buildRaw(section, p, fileInput(lang, m));
  if (f.note !== null) return null;
  const want = endColumns(section).filter((id) => f.ids.includes(id));
  const at = want.map((id) => f.ids.indexOf(id));
  const rows: Record<string, Raw[]> = {};
  for (const r of f.cells) rows[rowKey(section, f.ids, r)] = at.map((i) => r[i]);
  return { ids: want, rows, total: f.total ? at.map((i) => (f.total as Raw[])[i]) : null };
}

/** The page's end figures of a period */
export function endFigures(p: Period, m: MonthInput): EndFigures {
  const span = periodSpans(p, m.now).span;
  const s = salesFigures(m.orders, m.products, span);
  const x = sectionNumbers(m.orders, m.products, span);
  return {
    o: ordersReport(m.orders, span),
    pay: paymentsReport(m.orders, span),
    expected: s.expected,
    notCharged: s.notCharged,
    ordersByChannel: x.ordersByChannel,
    dayOrders: Object.fromEntries(x.days.map((d) => [String(d.day), d.orders])),
    ways: x.ways,
    noCourier: x.noCourier,
  };
}

/** A quarter's or a year's end, from the data of the moment it is worked out (`sections`: the files wanted; all).
    `statement`: the period's own commission statement read at its end (its rows' end values are kept) */
export function periodEnd(p: Period, m: MonthInput, hashKey: (k: string) => string, sections?: readonly number[], statement?: CommissionStatement | null): PeriodEnd {
  const files = { ar: [] as (EndFile | null)[], en: [] as (EndFile | null)[] };
  for (const lang of ["ar", "en"] as const) for (let s = 0; s < SECTIONS; s++) files[lang].push(!sections || sections.includes(s) ? endFile(s, lang, p, m, hashKey) : null);
  return { figures: endFigures(p, m), files, ...(statement ? { statement: statementEnds(statement) } : {}) };
}

/* a file made of months with its end columns read at the period's end (the merged rows' own value when the end has no
   such row: an order deleted since) */
function withEnd(section: number, f: FrozenFile, end: EndFile): FrozenFile {
  const rows = end.rows as Record<string, Raw[]>;
  const at = end.ids.map((id) => f.ids.indexOf(id));
  const cells = f.cells.map((r) => {
    const e = rows[rowKey(section, f.ids, r)];
    if (!e) return r;
    const out = [...r];
    at.forEach((i, j) => {
      if (i >= 0) out[i] = e[j];
    });
    return out;
  });
  let total = f.total;
  if (total && end.total) {
    total = [...total];
    at.forEach((i, j) => {
      if (i >= 0) (total as Raw[])[i] = (end.total as Raw[])[j];
    });
  }
  /* the Visitors file's conversion: its orders read at the end over the months' visits */
  if (section === 3) {
    const o = f.ids.indexOf("orders");
    const v = f.ids.indexOf("visits");
    const c = f.ids.indexOf("conversion");
    const conv = (r: Raw[]) => (typeof r[v] === "number" && typeof r[o] === "number" && r[v] ? ratePercent(r[o] as number, r[v] as number) : r[c]);
    if (o >= 0 && v >= 0 && c >= 0) {
      for (const r of cells) r[c] = conv(r);
      if (total) total[c] = typeof total[v] === "number" ? conv(total) : null;
    }
  }
  return { ...f, cells, total };
}

/** A quarter's or a year's page figures made of months, with what is read at the end taken from its end */
export function withEndFigures(f: PageFigures, e: EndFigures): PageFigures {
  const pay = Object.fromEntries(
    (["card", "cliq", "cash", "none"] as PayKey[]).map((k) => {
      const r = f.pay[k];
      const q = e.pay[k];
      return [k, { count: r.count - r.collect + q.collect, collect: q.collect, received: r.received, toCollect: q.toCollect, test: q.test, sum: addJod([r.received, q.toCollect]) }];
    }),
  ) as PageFigures["pay"];
  return {
    ...f,
    o: { ...e.o, byDay: f.o.byDay.map((d) => ({ ...d, orders: e.o.byDay.find((x) => x.day === d.day)?.orders ?? d.orders })) },
    pay,
    sum: { ...f.sum, figures: { ...f.sum.figures, expected: e.expected, notCharged: e.notCharged } },
    x: {
      ...f.x,
      ordersByChannel: e.ordersByChannel,
      days: f.x.days.map((d) => ({ ...d, orders: e.dayOrders[String(d.day)] ?? d.orders })),
      /* the orders placed in the period as they stood at its end, like the orders report they add up to */
      ...(e.ways ? { ways: e.ways } : {}),
      ...(e.noCourier !== undefined ? { noCourier: e.noCourier } : {}),
    },
  };
}

/** The quarter (and, for December, the year) a month ends: their end is worked out when it closes */
export function periodsEndingIn(month: MonthKey): { quarter: Period | null; year: Period | null } {
  const { year, month: m } = monthParts(month);
  return { quarter: m % 3 === 0 ? { kind: "quarter", year, quarter: m / 3 } : null, year: m === 12 ? { kind: "year", year } : null };
}

/* ============================== closing a month ============================== */

/** What a closed month keeps (closed_months.data), as it was when it closed */
export type ClosedMonthData = {
  v: 1;
  month: MonthKey;
  /** the moment it closed (ms) */
  closedAt: number;
  figures: PageFigures;
  statement: CommissionStatement | null;
  /** every report file (by its section, 0-8) with every column, in each language */
  files: Record<Lang, FrozenFile[]>;
  aux: FileAux;
  /** the end of the quarter (and of the year) this month ends, worked out when it closed */
  ends?: { quarter?: PeriodEnd; year?: PeriodEnd };
  /** a month before the store was made (closeBefore): nothing happened in it, never closed nor kept */
  before?: true;
};

/** The visits of a month's days as a closed month keeps them (C7): every day of the month, its visitors, visits and page
    views from what the server keeps of it for good (store_visit_days and the days not rolled up yet); a day with no row
    had none. Only `days` and `history` are read by the files and the figures; the rest is 0. */
export function closedVisits(month: MonthKey, rows: readonly { day: string; visitors: number; visits: number; views: number }[]): VisitStats {
  const by = new Map(rows.map((r) => [r.day, r]));
  const span = monthSpan(month);
  const days: VisitStats["days"] = [];
  for (let t = span.from; t < span.to; ) {
    const day = jordanDayKey(t);
    const r = by.get(day);
    days.push({ day, visitors: r?.visitors ?? 0, visits: r?.visits ?? 0, views: r?.views ?? 0 });
    const [y, mo, d] = day.split("-").map(Number);
    t = jordanDayStart(y, mo, d + 1);
  }
  const zero = { visitors: 0, visits: 0, views: 0 };
  return { lastHour: zero, today: zero, yesterday: zero, week: zero, days30: zero, month: zero, minutes: [], hours: [], days, sources: [], products: [], history: days.map((d) => ({ day: d.day, visits: d.visits })) };
}

/** A month before the store was made: nothing happened in it (visits counted, and 0), never closed nor kept, said so on
    the page (monthsStatus) instead of a closing day (C5) */
export function closeBefore(month: MonthKey): ClosedMonthData {
  const end = monthSpan(month).to;
  const d = closeMonth(month, { orders: [], products: [], visits: closedVisits(month, []), carts: null, cartsNote: CLOSED_CARTS_NOTE, statement: null, rateBp: 0, now: end }, { hashKey: (k) => k });
  return { ...d, before: true };
}

/** A closed month's abandoned carts file: the server keeps carts for 30 days only (server/storeCarts.ts CART_KEEP_DAYS),
    so a month is not kept with its carts */
export const CLOSED_CARTS_NOTE: Record<Lang, string> = {
  ar: "تُحفظ السلات المتروكة 30 يومًا فقط، فلا تُحفظ مع الشهر المُقفل. سلات هذا الشهر في ملف «هذا الشهر».",
  en: "Abandoned carts are kept for 30 days only, so a closed month keeps none. This month's carts are in a This month file.",
};

/** The number of report file types (reportColumns.ts REPORT_TYPES) */
const SECTIONS = 9;

/** Closes a month: works out, ONCE, everything the Reports page, the files and the statement show of it, from the store's
    orders, products, visits and statement as they are when it closes. `openingFils`: the closing balance of the month
    before when that one is closed (the statement opens there). `hashKey`: how a customer's key is kept. The server
    (server/closedMonths.ts) and the tour (components/tourClosedMonths.ts) both close with this. */
export function closeMonth(month: MonthKey, m: MonthInput, opts: { hashKey: (k: string) => string; openingFils?: number | null }): ClosedMonthData {
  const span = monthSpan(month);
  const period = monthPeriod(month);
  const statement = m.statement && opts.openingFils !== undefined && opts.openingFils !== null ? chainStatement(m.statement, opts.openingFils) : m.statement;
  const input: MonthInput = { ...m, statement };
  const files = { ar: [] as FrozenFile[], en: [] as FrozenFile[] };
  for (const lang of ["ar", "en"] as const) for (let s = 0; s < SECTIONS; s++) files[lang].push(monthFile(s, lang, period, input));
  const ending = periodsEndingIn(month);
  const ends: NonNullable<ClosedMonthData["ends"]> = {};
  if (ending.quarter) ends.quarter = periodEnd(ending.quarter, input, opts.hashKey, undefined, m.endStatements?.quarter);
  if (ending.year) ends.year = periodEnd(ending.year, input, opts.hashKey, undefined, m.endStatements?.year);
  return {
    v: 1,
    month,
    closedAt: m.now,
    figures: pageFigures(m.orders, m.products, span, m.rateBp, m.visits?.history ?? null, opts.hashKey),
    statement,
    files,
    aux: fileAux(input, span, opts.hashKey),
    ...(ending.quarter || ending.year ? { ends } : {}),
  };
}

/** A saved month's part of one file */
export const savedPart = (d: ClosedMonthData, section: number, lang: Lang): FilePart => ({ file: d.files[lang][section], aux: d.aux, statement: d.statement });

/** A month's part of one file worked out now (live): the open month, or one that ended but is not closed, each from its
    own input (MonthSource.live) */
export function livePart(month: MonthKey, section: number, lang: Lang, m: MonthInput, hashKey: (k: string) => string = (k) => k): FilePart {
  const span = periodSpans(monthPeriod(month), m.now).span;
  return { file: monthFile(section, lang, monthPeriod(month), m), aux: fileAux(m, span, hashKey), statement: m.statement };
}

/** A month's year and month for its name */
export const monthParts = (m: MonthKey): { year: number; month: number } => {
  const [year, month] = parts(m);
  return { year, month };
};

/** The month a moment is in, as numbers (for the period picker) */
export const monthNow = (now: number): { year: number; month: number } => {
  const p = jordanParts(now);
  return { year: p.y, month: p.m };
};

/** A closed month's data as it may have been kept (the server's answer, the tour's copy): itself when it looks right */
export function cleanClosed(v: unknown): ClosedMonthData | null {
  if (!v || typeof v !== "object") return null;
  const d = v as Partial<ClosedMonthData>;
  if (d.v !== 1 || typeof d.month !== "string" || !MONTH_RE.test(d.month) || typeof d.closedAt !== "number") return null;
  if (!d.figures || !d.files || !Array.isArray(d.files.ar) || !Array.isArray(d.files.en) || !d.aux) return null;
  return d as ClosedMonthData;
}

/* ============================== a period: its closed months and the open one ============================== */

/** Where a period's months come from: the closed ones as saved (closing them first when they are not yet), and the input
    of a month worked out now: the open month's, or that of a month that ended but is not closed (its data could not be
    read whole, or it has not settled yet): its OWN statement (chained on the last closing), its stock at its end and,
    instead of carts, the closed-carts line (C1), never the open month's. `endStatement`: a period's own commission
    statement over its days, read at its end (or now while it runs), for the rows of a quarter's or a year's statement (C3); left
    out: none. The server (app/api/closed-months) and the tour (tourClosedMonths.ts) give one. */
export type MonthSource = {
  closed: (months: readonly MonthKey[]) => Promise<Map<MonthKey, ClosedMonthData>>;
  live: (month: MonthKey) => Promise<MonthInput>;
  endStatement?: (p: Period) => Promise<CommissionStatement | null>;
  hashKey: (k: string) => string;
};

/** Each month of a period and when it closed (null: not closed: the open month, or one served live); `before`: a month
    before the store was made */
export type MonthState = { month: MonthKey; closedAt: number | null; before?: true };
const stateOf = (month: MonthKey, d: ClosedMonthData | undefined): MonthState => (d?.before ? { month, closedAt: null, before: true } : { month, closedAt: d?.closedAt ?? null });

/** The line that says whether a period's months are closed: one month closed (with the day it closed: `day`), still
    open, ended but not closed yet (its data could not be read whole), or before the store was made; a quarter or a
    year, all of them closed (a month before the store counts as closed), or the open month among them, or some not
    closed yet; with no month really closed it never says closed months were saved: the open month (with months still to
    come), or months before the store and the open month (a store made this month: `beforeOpen`) */
export function monthsStatus(
  months: readonly MonthState[],
  now: number,
  w: { closedMonth: (date: string) => string; openMonth: string; closedMonths: string; someOpen: string; notClosed: string; someNotClosed: string; beforeStore: string; beforeOpen: string },
  day: (t: number) => string,
): string | null {
  if (!months.length) return null;
  const stuck = months.some((m) => m.closedAt === null && !m.before && closable(m.month, now));
  if (months.length === 1) return months[0].before ? w.beforeStore : months[0].closedAt !== null ? w.closedMonth(day(months[0].closedAt)) : stuck ? w.notClosed : w.openMonth;
  if (stuck) return w.someNotClosed;
  if (months.every((m) => m.before)) return w.beforeStore;
  if (!months.some((m) => m.closedAt !== null)) return months.some((m) => m.before) ? w.beforeOpen : w.openMonth;
  return months.every((m) => m.closedAt !== null || m.before) ? w.closedMonths : w.someOpen;
}

/** The period kinds made of whole months: a month, a quarter, a year (this month is the open month alone) */
export const wholeMonths = (p: Period): boolean => p.kind === "month" || p.kind === "quarter" || p.kind === "year";

/* a quarter's or a year's end: its last month's, saved when it closed; the open period's (or one whose last month
   could not be closed) worked out now from the live data */
function endOf(p: Period, months: readonly MonthKey[], closed: ReadonlyMap<MonthKey, ClosedMonthData>): PeriodEnd | null {
  if (p.kind !== "quarter" && p.kind !== "year") return null;
  const last = closed.get(months[months.length - 1]);
  return (p.kind === "quarter" ? last?.ends?.quarter : last?.ends?.year) ?? null;
}

/* the live data as it stood at the period's end (a period that has ended but whose end was not saved): the span read
   up to its end */
const atEnd = (p: Period, i: MonthInput): MonthInput => {
  const to = periodSpans(p, i.now).span.to;
  return to < i.now ? { ...i, now: to } : i;
};

/* each month's live input, asked once per month (the open month's, or an ended one served live: its own) */
function liveInputs(src: MonthSource) {
  const got = new Map<MonthKey, Promise<MonthInput>>();
  const list: Promise<MonthInput>[] = [];
  return {
    of: (m: MonthKey): Promise<MonthInput> => {
      let p = got.get(m);
      if (!p) {
        p = src.live(m);
        got.set(m, p);
        list.push(p);
      }
      return p;
    },
    /* not every store order could be read for a month worked out now */
    cutBefore: async (): Promise<number | null> => {
      let cut: number | null = null;
      for (const i of await Promise.all(list)) if (i.cutBefore != null) cut = cut === null ? i.cutBefore : Math.max(cut, i.cutBefore);
      return cut;
    },
  };
}

/** The Reports page's figures of a period (a month, quarter or year: its closed months as saved, each other month live
    from its own input, added up; what is read at the end of the period, its end's) and of the period before it to
    compare with: the whole one before when this one has ended (saved months too), else the same first days of the one
    before, worked out from the orders (a closed month keeps whole-month figures, not each day's: storeNumbers.ts
    periodSpans). `cutBefore`: not every store order could be read for the live part (components/orderCut.ts). */
export async function periodFigures(p: Period, now: number, src: MonthSource): Promise<{ figures: PageFigures; prev: PageFigures; months: MonthState[]; cutBefore: number | null }> {
  const months = monthsOfPeriod(p, now);
  if (!months.length) throw new Error("no month of this period has begun");
  const { span, prev } = periodSpans(p, now);
  const open = months.some((m) => !monthEnded(m, now));
  const before = previousPeriod(p);
  const prevMonths = open ? [] : monthsOfPeriod(before, now);
  const closed = await src.closed([...prevMonths, ...months]);
  const live = liveInputs(src);
  const liveFigures = async (list: readonly MonthKey[], whole: Span): Promise<PageFigures[]> => {
    const out: PageFigures[] = [];
    for (const m of list) {
      const d = closed.get(m);
      if (d) out.push(d.figures);
      else {
        const i = await live.of(m);
        out.push(pageFigures(i.orders, i.products, { from: monthSpan(m).from, to: Math.min(monthSpan(m).to, whole.to) }, i.rateBp, i.visits?.history ?? null, src.hashKey));
      }
    }
    return out;
  };
  const merged = async (q: Period, list: readonly MonthKey[], whole: Span): Promise<PageFigures> => {
    const f = mergeFigures(await liveFigures(list, whole), whole);
    if (list.length < 2) return f;
    const saved = endOf(q, list, closed);
    return withEndFigures(f, saved ? saved.figures : endFigures(q, atEnd(q, await live.of(list[list.length - 1]))));
  };
  const figures = await merged(p, months, span);
  let prevFigures: PageFigures;
  if (open) {
    const i = await live.of(monthOf(now));
    prevFigures = pageFigures(i.orders, i.products, prev, i.rateBp, i.visits?.history ?? null, src.hashKey);
  } else prevFigures = await merged(before, prevMonths, periodSpans(before, now).span);
  return { figures, prev: prevFigures, months: months.map((m) => stateOf(m, closed.get(m))), cutBefore: await live.cutBefore() };
}

/** The period just before a month, quarter or year */
export function previousPeriod(p: Period): Period {
  if (p.kind === "month") return p.month === 1 ? { kind: "month", year: p.year - 1, month: 12 } : { kind: "month", year: p.year, month: p.month - 1 };
  if (p.kind === "quarter") return p.quarter === 1 ? { kind: "quarter", year: p.year - 1, quarter: 4 } : { kind: "quarter", year: p.year, quarter: p.quarter - 1 };
  if (p.kind === "year") return { kind: "year", year: p.year - 1 };
  return p;
}

/** One report file of a period with every column (formatFile writes the ones he ticked): its closed months as saved,
    each other month live from its own input, added up (mergeFileParts), what is read at the period's end its end's */
export async function periodFile(p: Period, section: number, lang: Lang, now: number, src: MonthSource): Promise<{ file: FrozenFile; months: MonthState[]; cutBefore: number | null }> {
  const months = monthsOfPeriod(p, now);
  if (!months.length) throw new Error("no month of this period has begun");
  const closed = await src.closed(months);
  const live = liveInputs(src);
  const parts: FilePart[] = [];
  let rateBp: number | null = null;
  for (const m of months) {
    const d = closed.get(m);
    if (d) parts.push(savedPart(d, section, lang));
    else {
      const input = await live.of(m);
      rateBp = input.rateBp;
      parts.push(livePart(m, section, lang, input, src.hashKey));
    }
  }
  let end: EndFile | null = null;
  if (months.length > 1) {
    const saved = endOf(p, months, closed);
    if (saved) end = section === 8 ? (saved.statement ? { ids: [], statement: saved.statement } : null) : (saved.files[lang][section] ?? null);
    if (section === 8 && !end?.statement && src.endStatement) {
      /* the period's own statement read at its end (or now, while it runs): its rows' end values */
      const s = await src.endStatement(p);
      end = s ? { ids: [], statement: statementEnds(s) } : null;
    } else if (section !== 8 && !saved) {
      const input = await live.of(months[months.length - 1]);
      rateBp ??= input.rateBp;
      end = endFile(section, lang, p, atEnd(p, input), src.hashKey);
    }
  }
  const ctx: FileInput = { lang, orders: [], products: [], visits: null, carts: null, statement: null, rateBp: rateBp ?? 0, now: new Date(now) };
  return { file: mergeFileParts(section, parts, p, ctx, end), months: months.map((m) => stateOf(m, closed.get(m))), cutBefore: await live.cutBefore() };
}

/** A file with every column as the server sent it (app/api/closed-months): itself when it looks right */
export function cleanFrozen(v: unknown): FrozenFile | null {
  if (!v || typeof v !== "object") return null;
  const f = v as Partial<FrozenFile>;
  const lines = (x: unknown) => Array.isArray(x) && x.every((l) => Array.isArray(l) && l.length === 2 && l.every((c) => typeof c === "string"));
  if (typeof f.section !== "number" || !FILES[f.section] || (f.lang !== "ar" && f.lang !== "en")) return null;
  if (!Array.isArray(f.ids) || !Array.isArray(f.head) || f.ids.length !== f.head.length || !Array.isArray(f.cells)) return null;
  if (!f.cells.every((r) => Array.isArray(r) && r.every((c) => c === null || typeof c === "string" || typeof c === "number"))) return null;
  if (f.total !== null && !Array.isArray(f.total)) return null;
  if (f.note !== null && typeof f.note !== "string") return null;
  if (!lines(f.top) || !lines(f.bottom) || !Array.isArray(f.more)) return null;
  return f as FrozenFile;
}
