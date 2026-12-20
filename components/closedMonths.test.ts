/* Closed months (owner, 20 Dec 2026): a month that has ended is worked out ONCE (components/closedMonths.ts closeMonth),
   saved, and read as saved forever; a quarter or a year is its saved months added up, with the open month live. Orders
   go through the real pipeline (status history → factsOf → JSON → the facts the pages read). */
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => false, merchantCall: async () => null }));

import { factsOf, storePayment, type HistoryRow, type RefundRow } from "./orderHistory";
import { cleanFacts } from "./orderFacts";
import { cleanProduct, type Product } from "./records";
import type { OrderCommission } from "./sectionNumbers";
import { customersReport, periodSpans, toFils, type CountedOrder, type Period } from "./storeNumbers";
import { sectionNumbers, summaryFigures } from "./sectionNumbers";
import { buildFile, columnsOf, endColumns, formatFile, tourStatement, type ReportOrder } from "./reportColumns";
import {
  addMonths,
  chainBooked,
  chainStatement,
  cleanClosed,
  CLOSED_CARTS_NOTE,
  closeMonth,
  mergeFigures,
  mergeStatements,
  monthPeriod,
  monthSpan,
  monthsOfPeriod,
  monthsStatus,
  pageFigures,
  periodFigures,
  periodFile,
  type ClosedMonthData,
  type MonthInput,
  type MonthKey,
  type MonthSource,
} from "./closedMonths";
import { withHandFacts } from "./storeOrderRows";

const RATE = 250;
const PAY_HOURS = 72;
const t = (d: string, hm = "12:00") => new Date(`${d}T${hm}:00+03:00`).getTime();
const F = (n: number) => Math.round(n * 1000);
const PRODUCTS: Product[] = [0, 1, 2].map((i) => cleanProduct({ id: i + 1, name: `P${i}`, price: 10 + i, quantity: 50, cost: i === 2 ? null : 4 }) as Product);

afterEach(() => vi.useRealTimers());

/* ---------- a random store whose orders move through their history (as profitIdentity.test.ts) ---------- */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

type Plan = {
  id: number;
  store: boolean;
  pay: "cash" | "cliq" | "card";
  created: number;
  /* a hand order first saved to the server at this moment (later than created) */
  savedAt?: number;
  items: { id: number; name: string; qty: number; price: number; cost?: number }[];
  total: number;
  delivery: number;
  events: { at: number; field: "status" | "payment"; to: string }[];
  answer?: { fee: number; at: number };
};

function knownAt(p: Plan, T: number): ReportOrder | null {
  const first = p.savedAt ?? p.created;
  if (first >= T) return null;
  let status = "pending";
  let raw = "test";
  const rows: HistoryRow[] = [{ field: "status", from: null, to: "pending", at: first }];
  const refunds: RefundRow[] = [];
  for (const e of p.events) {
    if (e.at >= T) break;
    if (e.field === "status") {
      if (status === "refunded" && refunds.length) refunds[refunds.length - 1].undoneAt = e.at;
      if (e.to === "refunded") refunds.push({ amount: p.total, at: e.at, undoneAt: null });
      rows.push({ field: "status", from: status, to: e.to, at: e.at });
      status = e.to;
    } else {
      rows.push({ field: "payment", from: raw, to: e.to, at: e.at });
      raw = e.to;
    }
  }
  const payment = p.store ? storePayment(p.pay, status, raw) : undefined;
  const now = { status: status as CountedOrder["status"], channel: (p.store ? 1 : 0) as 0 | 1, pay: p.pay, payment };
  const facts = cleanFacts(JSON.parse(JSON.stringify(factsOf({ ...now, created: p.created }, rows, refunds, p.store))));
  const answered = p.answer && p.answer.at < T ? p.answer : null;
  const o = {
    id: p.id,
    customer: `C${p.id % 23}`,
    phone: `07900${String(p.id % 23).padStart(5, "0")}`,
    city: `City${p.id % 3}`,
    total: p.total,
    delivery: p.delivery,
    items: p.items,
    created: p.created,
    ...now,
    ...(p.store ? { store: true as const, commissionBp: RATE, ...(answered ? { commission: answered.fee, commissionAnswered: true as const, commissionAnsweredAt: answered.at } : {}) } : {}),
  } as CountedOrder & OrderCommission;
  /* his own orders go through the same step as the pages (storeOrderRows.ts withHandFacts) */
  if (!p.store) return (facts ? withHandFacts([o], new Map([[p.id, facts]]))[0] : o) as ReportOrder;
  return { ...o, ...(facts ? { facts } : {}) } as ReportOrder;
}

function randomStore(seed: number): Plan[] {
  const r = rng(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const start = t("2026-07-01", "00:00");
  const end = t("2026-12-25", "00:00");
  const plans: Plan[] = [];
  for (let i = 1; i <= 250; i++) {
    const store = r() < 0.7;
    const pay = (["cash", "cash", "cliq", "card"] as const)[int(0, 3)];
    const created = start + Math.floor(r() * (end - start - 5 * 86_400_000));
    const items = Array.from({ length: int(1, 2) }, () => {
      const k = int(0, 2);
      const price = 10 + k;
      return { id: k + 1, name: `P${k}`, qty: int(1, 3), price, ...(k !== 2 ? { cost: 4 } : {}) };
    });
    const gross = items.reduce((n, l) => n + l.price * 1000 * l.qty, 0);
    const delivery = r() < 0.4 ? 0 : int(1000, 4000);
    /* some of his own orders first saved days later (offline), some of them after their month ended */
    const savedAt = !store && r() < 0.2 ? created + int(1, 6) * 86_400_000 : undefined;
    const events: Plan["events"] = [];
    let at = savedAt ?? created;
    let status = "pending";
    for (let k = int(0, 5); k > 0; k--) {
      at += int(1, 200) * 3_600_000;
      if (store && pay !== "cash" && r() < 0.25) {
        events.push({ at, field: "payment", to: "paid" });
        continue;
      }
      const choices = (["processing", "shipping", "delivered", "delivered", "cancelled", "refunded"] as const).filter((s) => s !== status);
      const next = choices[int(0, choices.length - 1)];
      events.push({ at, field: "status", to: next });
      status = next;
    }
    const answer = store && r() < 0.1 ? { fee: 0, at: created + int(5, 40) * 86_400_000 } : undefined;
    plans.push({ id: i, store, pay, created, ...(savedAt ? { savedAt } : {}), items, total: (gross + delivery) / 1000, delivery: delivery / 1000, events, ...(answer ? { answer } : {}) });
  }
  return plans;
}

const ordersAt = (plans: Plan[], T: number) => plans.map((p) => knownAt(p, T)).filter((o): o is ReportOrder => o !== null);

/* a month's input as the store stood at `T` */
function inputAt(plans: Plan[], m: MonthKey, T: number): MonthInput {
  const orders = ordersAt(plans, T);
  const span = monthSpan(m);
  const to = new Date(Math.min(span.to, T) - 1);
  const day = (x: Date) => new Date(x.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
  return { orders, products: PRODUCTS, visits: null, carts: [], statement: tourStatement(orders, RATE, PAY_HOURS, `${m}-01`, day(to), T), rateBp: RATE, now: T };
}

/* the months of a store closed as they ended: each one on the first moment after it ended (chained statements) */
function closeAll(plans: Plan[], months: MonthKey[], delay = 3_600_000): Map<MonthKey, ClosedMonthData> {
  const out = new Map<MonthKey, ClosedMonthData>();
  let prev: ClosedMonthData | null = null;
  for (const m of months) {
    const T = monthSpan(m).to + delay;
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const d = closeMonth(m, inputAt(plans, m, T), { hashKey: (k) => `#${k}`, openingFils: prev?.statement ? toFils(prev.statement.closing) : null });
    out.set(m, JSON.parse(JSON.stringify(d)));
    prev = d;
  }
  vi.useRealTimers();
  return out;
}

const MONTHS = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

describe("closing a month", () => {
  it("closing twice gives the same saved data, and it reads back from JSON unchanged", () => {
    const plans = randomStore(5);
    const T = monthSpan("2026-11").to + 3_600_000;
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const a = closeMonth("2026-11", inputAt(plans, "2026-11", T), { hashKey: (k) => k });
    const b = closeMonth("2026-11", inputAt(plans, "2026-11", T), { hashKey: (k) => k });
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(cleanClosed(JSON.parse(JSON.stringify(a)))).toEqual(JSON.parse(JSON.stringify(a)));
  });

  it("a saved month's file, any columns ticked, is exactly the file of that month made when it closed", () => {
    const plans = randomStore(9);
    const T = monthSpan("2026-10").to + 3_600_000;
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const input = inputAt(plans, "2026-10", T);
    const d = JSON.parse(JSON.stringify(closeMonth("2026-10", input, { hashKey: (k) => k }))) as ClosedMonthData;
    const r = rng(3);
    for (const lang of ["ar", "en"] as const)
      for (let s = 0; s < 9; s++) {
        const all = columnsOf(s).map((c) => c.id);
        for (let k = 0; k < 4; k++) {
          const ids = k === 0 ? all : all.filter(() => r() < 0.5);
          const want = buildFile(s, ids, monthPeriod("2026-10"), { lang, orders: input.orders, products: input.products, visits: null, carts: [], statement: d.statement, rateBp: RATE, now: new Date(T) });
          expect(formatFile(d.files[lang][s], ids)).toEqual(want);
        }
      }
  });
});

describe("after a month closed, later events land in the open month and the closed one never moves", () => {
  for (const seed of [21, 34, 55]) {
    it(`seed ${seed}: refunds, cancels, moves back, answers and hand orders saved late after November closed`, async () => {
      const plans = randomStore(seed);
      const closed = closeAll(plans, MONTHS);
      const saved = JSON.stringify(Object.fromEntries(closed));
      const T1 = t("2026-12-24");
      vi.useFakeTimers();
      vi.setSystemTime(T1);
      const live = inputAt(plans, "2026-12", T1);
      const src: MonthSource = { closed: async (ms) => new Map(ms.filter((m) => closed.has(m)).map((m) => [m, closed.get(m) as ClosedMonthData])), live: async () => live, hashKey: (k) => `#${k}` };
      for (const lang of ["ar", "en"] as const)
        for (let s = 0; s < 9; s++) {
          /* November's file read now is the one saved when it closed, cell for cell */
          const nov = await periodFile(monthPeriod("2026-11"), s, lang, T1, src);
          expect(JSON.stringify(nov.file)).toBe(JSON.stringify((closed.get("2026-11") as ClosedMonthData).files[lang][s]));
          expect(nov.months).toEqual([{ month: "2026-11", closedAt: monthSpan("2026-11").to + 3_600_000 }]);
        }
      /* nothing written to the saved months */
      expect(JSON.stringify(Object.fromEntries(closed))).toBe(saved);
      /* the quarter: October and November as saved, December live; every money figure = the months' own added up, and
         every entry is in exactly one month: the open month has everything recorded after November closed */
      const q = await periodFigures({ kind: "quarter", year: 2026, quarter: 4 }, T1, src);
      expect(q.months.map((m) => m.closedAt !== null)).toEqual([true, true, false]);
      const orders = live.orders;
      const dec = summaryFigures(orders, PRODUCTS, periodSpans(monthPeriod("2026-12"), T1).span, RATE);
      const months = [closed.get("2026-10")?.figures.sum, closed.get("2026-11")?.figures.sum, dec];
      for (const k of ["profit", "costs", "afterRefunds", "unknownCost", "cogs", "freeDelivery"] as const) expect(F(q.figures.sum[k])).toBe(months.reduce((n, s) => n + F(s?.[k] ?? 0), 0));
      expect(F(q.figures.sum.figures.net)).toBe(months.reduce((n, s) => n + F(s?.figures.net ?? 0), 0));
      expect(F(q.figures.sum.commission.fee)).toBe(months.reduce((n, s) => n + F(s?.commission.fee ?? 0), 0));
      /* a hand order saved after its month ended counts in December, never in the closed month */
      for (const p of plans.filter((x) => x.savedAt && x.savedAt < T1 && x.savedAt >= monthSpan("2026-11").to && x.created < monthSpan("2026-11").to)) {
        const o = orders.find((x) => x.id === p.id) as ReportOrder;
        expect(o.created).toBe(p.savedAt);
      }
    });
  }
});

describe("a quarter or a year is its months added up", () => {
  for (const seed of [8, 13]) {
    it(`seed ${seed}: money, customers, sections and files of Q3 2026 = its three saved months`, async () => {
      const plans = randomStore(seed);
      const closed = closeAll(plans, MONTHS);
      const T = t("2026-12-24");
      vi.useFakeTimers();
      vi.setSystemTime(T);
      const orders = ordersAt(plans, T);
      const Q3: Period = { kind: "quarter", year: 2026, quarter: 3 };
      const span = periodSpans(Q3, T).span;
      const parts = monthsOfPeriod(Q3, T).map((m) => (closed.get(m) as ClosedMonthData).figures);
      const q = mergeFigures(parts, span);
      /* the money of the whole quarter worked out at once from the orders gives the same (every entry on its own day) */
      const whole = pageFigures(orders, PRODUCTS, span, RATE, null, (k) => `#${k}`);
      for (const k of ["profit", "costs", "afterRefunds", "unknownCost", "cogs", "cogsBack", "freeDelivery", "vatRefunds"] as const) expect(F(q.sum[k])).toBe(F(whole.sum[k]));
      expect(q.sum.figures.fils).toEqual(whole.sum.figures.fils);
      expect(q.sum.figures.average).toBe(whole.sum.figures.average);
      expect(q.sum.figures.byPay).toEqual(whole.sum.figures.byPay);
      expect(q.sum.refunds).toEqual(whole.sum.refunds);
      expect(F(q.sum.commission.fee)).toBe(F(whole.sum.commission.fee));
      expect(F(q.sum.commission.base)).toBe(F(whole.sum.commission.base));
      /* customers told apart across months by their key: the same as the quarter's own count */
      const c = customersReport(orders, span);
      expect({ ...q.c, top: q.c.top.map((x) => x.orders) }).toEqual({ ...c, top: c.top.map((x) => x.orders) });
      const x = sectionNumbers(orders, PRODUCTS, span);
      for (const k of ["salesByChannel", "products", "options", "categories", "brands", "promotions"] as const) expect(q.x[k]).toEqual(x[k]);
      expect([q.x.customers, q.x.customerOrders]).toEqual([x.customers, x.customerOrders]);
      /* each day's sales (its placed orders are read at each month's end, as the month was saved) */
      expect(q.x.days.map((d) => [d.day, d.sales, d.sold])).toEqual(x.days.map((d) => [d.day, d.sales, d.sold]));
      expect(q.inv.sold).toBe(whole.inv.sold);
      for (const k of ["card", "cliq", "cash", "none"] as const) expect(q.pay[k].received).toBe(whole.pay[k].received);
      /* files: the Sales file of the quarter = its months' rows one after the other, its Total the sum of theirs */
      const src: MonthSource = { closed: async (ms) => new Map(ms.map((m) => [m, closed.get(m) as ClosedMonthData])), live: async () => inputAt(plans, "2026-12", T), hashKey: (k) => `#${k}` };
      const money = ["day", "gross", "discounts", "net", "delivery", "charged", "commission", "cogs", "profit", "unknownCost", "afterRefunds", "refundsNet", "costs"];
      const file = formatFile((await periodFile(Q3, 0, "en", T, src)).file, money);
      const direct = buildFile(0, money, Q3, { lang: "en", orders, products: PRODUCTS, visits: null, carts: [], statement: null, rateBp: RATE, now: new Date(T) });
      expect(file.rows).toEqual(direct.rows);
      /* the Customers file: the quarter's customers (their lost orders are each month's, read at its own end) */
      const cust = ["customer", "city", "orders", "spent", "average", "first", "last"];
      expect(formatFile((await periodFile(Q3, 2, "en", T, src)).file, cust).rows).toEqual(buildFile(2, cust, Q3, { lang: "en", orders, products: PRODUCTS, visits: null, carts: [], statement: null, rateBp: RATE, now: new Date(T) }).rows);
      /* Payments: what came in and what went back, by way to pay */
      const pay = ["method", "received", "refunded"];
      const pq = formatFile((await periodFile(Q3, 5, "en", T, src)).file, pay).rows;
      const pd = buildFile(5, pay, Q3, { lang: "en", orders, products: PRODUCTS, visits: null, carts: [], statement: null, rateBp: RATE, now: new Date(T) }).rows;
      expect(new Set(pq.map((r) => r.join("|")))).toEqual(new Set(pd.map((r) => r.join("|"))));
      /* Inventory: units sold of every product, the quarter's */
      const inv = formatFile((await periodFile(Q3, 6, "en", T, src)).file, ["product", "units"]).rows;
      const invd = buildFile(6, ["product", "units"], Q3, { lang: "en", orders, products: PRODUCTS, visits: null, carts: [], statement: null, rateBp: RATE, now: new Date(T) }).rows;
      expect(inv).toEqual(invd);
      /* Order lines: the months' orders one after the other */
      const lines = ["number", "placedAt", "total"];
      expect(formatFile((await periodFile(Q3, 7, "en", T, src)).file, lines).rows).toEqual(buildFile(7, lines, Q3, { lang: "en", orders, products: PRODUCTS, visits: null, carts: [], statement: null, rateBp: RATE, now: new Date(T) }).rows);
    });
  }

  it("the statement: each month opens on the one before's closing; a quarter opens on its first and closes on its last", () => {
    const plans = randomStore(77);
    const closed = closeAll(plans, MONTHS);
    let prev: number | null = null;
    for (const m of MONTHS) {
      const s = (closed.get(m) as ClosedMonthData).statement;
      if (!s) throw new Error("no statement");
      if (prev !== null) expect(toFils(s.opening)).toBe(prev);
      expect(toFils(s.opening) + toFils(s.commission) - toFils(s.back) + toFils(s.adjusted) - toFils(s.paid)).toBe(toFils(s.closing));
      prev = toFils(s.closing);
    }
    const q = mergeStatements(["2026-07", "2026-08", "2026-09"].map((m) => (closed.get(m) as ClosedMonthData).statement as NonNullable<ClosedMonthData["statement"]>));
    expect(q.opening).toBe(closed.get("2026-07")?.statement?.opening);
    expect(q.closing).toBe(closed.get("2026-09")?.statement?.closing);
    expect(toFils(q.opening) + toFils(q.commission) - toFils(q.back) + toFils(q.adjusted) - toFils(q.paid)).toBe(toFils(q.closing));
    /* a live statement whose own opening drifted opens on the last closing, its moves kept */
    const s = (closed.get("2026-11") as ClosedMonthData).statement as NonNullable<ClosedMonthData["statement"]>;
    const moved = chainStatement({ ...s, opening: s.opening + 1, closing: s.closing + 1 }, toFils(s.opening));
    expect(moved.closing).toBe(s.closing);
  });

  it("a year: the saved months and the open one, each once", async () => {
    const plans = randomStore(4);
    const closed = closeAll(plans, MONTHS);
    const T = t("2026-12-24");
    const src: MonthSource = { closed: async (ms) => new Map(ms.filter((m) => closed.has(m)).map((m) => [m, closed.get(m) as ClosedMonthData])), live: async () => inputAt(plans, "2026-12", T), hashKey: (k) => `#${k}` };
    expect(monthsOfPeriod({ kind: "year", year: 2026 }, T)).toEqual(["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    const y = await periodFigures({ kind: "year", year: 2026 }, T, src);
    const sum = MONTHS.reduce((n, m) => n + F((closed.get(m) as ClosedMonthData).figures.sum.figures.net), 0);
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const dec = summaryFigures(ordersAt(plans, T), PRODUCTS, periodSpans(monthPeriod("2026-12"), T).span, RATE);
    /* January–June: no saved month (before the store's first order) is worked out live from the orders, which have none */
    expect(F(y.figures.sum.figures.net)).toBe(sum + F(dec.figures.net));
  });
});

describe("the browser closes a month exactly as the server does", () => {
  it("the tour's closed months = the shared closing function chained month by month, kept once", async () => {
    const { browserSource } = await import("./tourClosedMonths");
    const plans = randomStore(61);
    const T = t("2026-12-03");
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const orders = ordersAt(plans, T);
    const src = browserSource({ orders, products: PRODUCTS, visits: null, now: T, tour: true });
    const got = await src.closed(["2026-11", "2026-12"]);
    /* the open month is never closed */
    expect([...got.keys()]).toEqual(["2026-11"]);
    /* by hand: every month from the first order's, each opening on the one before's closing (as server/closedMonths.ts;
       the tour's statement, read from its orders as they are now, books any difference: chainBooked), with the tour's
       own visits whoever asks (C7) and, closing September, the quarter's own statement at its end (C3) */
    const { tourVisitStats } = await import("./demoData");
    let prev: ClosedMonthData | null = null;
    for (const m of ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]) {
      const own = inputAt(plans, m, T);
      const input: MonthInput = {
        ...own,
        statement: own.statement && prev?.statement ? chainBooked(own.statement, toFils(prev.statement.closing)) : own.statement,
        visits: tourVisitStats(T),
        orders,
        carts: null,
        cartsNote: CLOSED_CARTS_NOTE,
        ...(m === "2026-09" ? { endStatements: { quarter: tourStatement(orders, RATE, PAY_HOURS, "2026-07-01", "2026-09-30", T), year: null } } : {}),
      };
      const want = closeMonth(m, input, { hashKey: (k) => k });
      prev = want;
    }
    expect(JSON.stringify(got.get("2026-11"))).toBe(JSON.stringify(prev));
    /* asked again (a second look at the page): the same object, not worked out again */
    expect((await src.closed(["2026-11"])).get("2026-11")).toBe(got.get("2026-11"));
  });
});

describe("what is read at the end of the period: a quarter's or a year's own end, never the months added up", () => {
  for (const seed of [8, 29, 47]) {
    it(`seed ${seed}: Q3 and the year's files, every column, = the period's own file read at its end; the page's orders and payments too`, async () => {
      const plans = randomStore(seed);
      const closed = closeAll(plans, MONTHS);
      const T = t("2026-12-24");
      vi.useFakeTimers();
      vi.setSystemTime(T);
      const orders = ordersAt(plans, T);
      const src: MonthSource = { closed: async (ms) => new Map(ms.filter((m) => closed.has(m)).map((m) => [m, closed.get(m) as ClosedMonthData])), live: async () => inputAt(plans, "2026-12", T), hashKey: (k) => `#${k}` };
      for (const p of [{ kind: "quarter", year: 2026, quarter: 3 }, { kind: "year", year: 2026 }, { kind: "quarter", year: 2026, quarter: 4 }] as Period[]) {
        const direct = (s: number, lang: "ar" | "en") => buildFile(s, columnsOf(s).map((c) => c.id), p, { lang, orders, products: PRODUCTS, visits: null, carts: [], statement: null, rateBp: RATE, now: new Date(T) });
        for (const lang of ["ar", "en"] as const)
          for (const s of [0, 1, 2, 3, 5, 6, 7]) {
            const got = formatFile((await periodFile(p, s, lang, T, src)).file, columnsOf(s).map((c) => c.id));
            expect({ s, lang, rows: got.rows }).toEqual({ s, lang, rows: direct(s, lang).rows });
          }
        /* the page: the orders placed in it as they stood at its end, what was still to collect and on its way */
        const f = (await periodFigures(p, T, src)).figures;
        const span = periodSpans(p, T).span;
        const whole = pageFigures(orders, PRODUCTS, span, RATE, null, (k) => `#${k}`);
        expect(f.o).toEqual(whole.o);
        expect(f.pay).toEqual(whole.pay);
        expect(f.sum.figures.expected).toEqual(whole.sum.figures.expected);
        expect(f.x.ordersByChannel).toEqual(whole.x.ordersByChannel);
        expect(f.x.days).toEqual(whole.x.days);
      }
    });
  }

  it("the stock of a quarter is its last month's end (never the months' stock added up)", async () => {
    const plans = randomStore(3);
    const T = t("2026-12-24");
    const closed = new Map<MonthKey, ClosedMonthData>();
    let prev: ClosedMonthData | null = null;
    /* each month's stock at its own end: 10, 20, 30 of every product */
    MONTHS.forEach((m, i) => {
      const at = monthSpan(m).to + 3_600_000;
      const d = closeMonth(m, { ...inputAt(plans, m, at), stockAtEnd: { 1: 10 * (i + 1), 2: 10 * (i + 1), 3: null } }, { hashKey: (k) => k, openingFils: prev?.statement ? toFils(prev.statement.closing) : null });
      closed.set(m, JSON.parse(JSON.stringify(d)));
      prev = d;
    });
    const src: MonthSource = { closed: async (ms) => new Map(ms.filter((m) => closed.has(m)).map((m) => [m, closed.get(m) as ClosedMonthData])), live: async () => inputAt(plans, "2026-12", T), hashKey: (k) => k };
    const ids = ["product", "inStock", "status", "value", "units", "stockAtEnd"];
    const q = formatFile((await periodFile({ kind: "quarter", year: 2026, quarter: 3 }, 6, "en", T, src)).file, ids);
    const sep = formatFile((closed.get("2026-09") as ClosedMonthData).files.en[6], ids);
    const col = (rows: string[][], id: string) => rows.slice(1).map((r) => r[ids.indexOf(id)]);
    for (const id of ["inStock", "status", "value", "stockAtEnd"]) expect(col(q.rows, id)).toEqual(col(sep.rows, id));
    const by = (rows: string[][], id: string) => new Map(rows.slice(1).filter((r) => r[0] !== "Total").map((r) => [r[0], r[ids.indexOf(id)]]));
    expect([by(q.rows, "inStock").get("P0"), by(q.rows, "inStock").get("P1")]).toEqual(["30", "30"]);
    /* units sold: the three months' added up */
    const units = ["2026-07", "2026-08", "2026-09"].map((m) => by(formatFile((closed.get(m) as ClosedMonthData).files.en[6], ids).rows, "units"));
    for (const name of ["P0", "P1", "P2"]) expect(Number(by(q.rows, "units").get(name))).toBe(units.reduce((n, u) => n + Number(u.get(name) ?? 0), 0));
  });

  it("the registry marks the end columns, and a single month is its own end", () => {
    expect(endColumns(0)).toEqual(["onWayCount", "onWayAmount"]);
    expect(endColumns(5)).toEqual(["orders", "toCollect", "total", "test"]);
    expect(endColumns(6)).toEqual(["inStock", "status", "value", "stockAtEnd"]);
    expect(endColumns(2)).toEqual(["lost"]);
    expect(endColumns(8)).toEqual([]);
  });
});

describe("a month is never closed from data that is not whole", () => {
  it("served live with the note when not every order could be read", async () => {
    const plans = randomStore(12);
    const T = t("2026-12-24");
    vi.useFakeTimers();
    vi.setSystemTime(T);
    /* the source could not close anything (the server's data was cut): November is worked out now, with the note */
    const src: MonthSource = { closed: async () => new Map(), live: async () => ({ ...inputAt(plans, "2026-12", T), cutBefore: t("2026-08-01") }), hashKey: (k) => k };
    const got = await periodFile(monthPeriod("2026-11"), 0, "en", T, src);
    expect(got.months).toEqual([{ month: "2026-11", closedAt: null }]);
    expect(got.cutBefore).toBe(t("2026-08-01"));
    const fig = await periodFigures(monthPeriod("2026-11"), T, src);
    expect(fig.cutBefore).toBe(t("2026-08-01"));
    const words = { closedMonth: (d: string) => `closed ${d}`, openMonth: "open", closedMonths: "all closed", someOpen: "some open", notClosed: "not closed", someNotClosed: "some not closed", beforeStore: "before", beforeOpen: "before, open" };
    expect(monthsStatus(got.months, T, words, String)).toBe("not closed");
    expect(monthsStatus([{ month: "2026-12", closedAt: null }], T, words, String)).toBe("open");
    expect(monthsStatus([{ month: "2026-11", closedAt: 5 }], T, words, String)).toBe("closed 5");
    expect(monthsStatus([{ month: "2026-10", closedAt: 5 }, { month: "2026-11", closedAt: null }, { month: "2026-12", closedAt: null }], T, words, String)).toBe("some not closed");
    expect(monthsStatus([{ month: "2026-10", closedAt: 5 }, { month: "2026-11", closedAt: 6 }, { month: "2026-12", closedAt: null }], T, words, String)).toBe("some open");
  });
});

