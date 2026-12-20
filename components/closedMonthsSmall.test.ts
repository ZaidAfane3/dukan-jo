/* Closed months, the smaller rules (owner, 20 Dec 2026): C5 months before the store was made, C6 a hand order saved
   after its month ended, C7 a closed month's visitors, C8 a period that has not begun / a picked month past its end /
   the daily chart's dashed line / a store kept only in the browser, and the tour's status log (C2 for the tour). Each
   test was first a reproduction of a finding (r5) and asserts the correct figures. Orders go through the real pipeline
   (status history → factsOf → JSON → the facts the pages read). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => false, merchantCall: async () => null, signedInAs: () => null }));
/* GET /api/closed-months without a session or a database: the signed-in merchant is given, and nothing may be read */
vi.mock("@/server/tickets", () => ({ merchantRoute: (fn: (req: unknown, me: unknown, ctx: unknown) => unknown) => (req: unknown) => fn(req, { id: 7, email: "", name: "" }, { params: {} }) }));
vi.mock("@/server/db", () => {
  const q = async () => ({ rows: [] });
  return { db: async () => ({ query: q, connect: async () => ({ query: q, release: () => {} }) }) };
});

import { NextRequest } from "next/server";
import { factsOf, type HistoryRow } from "./orderHistory";
import { cleanFacts } from "./orderFacts";
import { cleanProduct, type Product } from "./records";
import { customersReport, type CountedOrder, type Period } from "./storeNumbers";
import { sectionNumbers } from "./sectionNumbers";
import { buildFile, columnsOf, formatFile, tourStatement, type ReportOrder } from "./reportColumns";
import * as CM from "./closedMonths";
import { CLOSED_CARTS_NOTE, closeMonth, monthOf, monthPeriod, monthSpan, monthsStatus, periodFigures, periodFile, type ClosedMonthData, type MonthInput, type MonthKey, type MonthSource } from "./closedMonths";
import { localRows, serverRows, withHandFacts } from "./storeOrderRows";
import { browserSource } from "./tourClosedMonths";
import { reportsCopy } from "./reportsContent";
import { SETTING_DEFAULTS } from "./diwan/platformSettings";
import type { VisitStats } from "./visitStats";
import { F, memoryStorage, PAY_HOURS, RATE, t, TEA } from "./closedMonthsFixtures";

/* what may not exist in older code is read off the module, so a test fails on its own (never the whole file) */
const cm = CM as unknown as Record<string, unknown>;
const closeBefore = (m: MonthKey) => (cm.closeBefore as (m: MonthKey) => ClosedMonthData)(m);
const closedVisits = (m: MonthKey, rows: { day: string; visitors: number; visits: number; views: number }[]) => (cm.closedVisits as (m: MonthKey, r: typeof rows) => VisitStats)(m, rows);

const mem = memoryStorage();
beforeEach(() => mem.clear());
afterEach(() => vi.useRealTimers());

const EN = reportsCopy.en;
const AR = reportsCopy.ar;
const day = (x: number) => new Date(x).toISOString().slice(0, 10);
const vc = { visitors: 0, visits: 0, views: 0 };
/* visit stats as the live input gives them: only the history (one row a day) is read for the figures */
const statsOf = (history: { day: string; visits: number }[]) => ({ lastHour: vc, today: vc, yesterday: vc, week: vc, days30: vc, month: vc, minutes: [], hours: [], days: [], sources: [], products: [], history }) as unknown as VisitStats;
/* a source as the server's: a month before the store's first is closeBefore (server/closedMonths.ts closedMonths) */
const serverLike = (first: MonthKey, kept: Map<MonthKey, ClosedMonthData>, live: (m: MonthKey) => MonthInput): MonthSource => ({
  closed: async (ms) => {
    const out = new Map<MonthKey, ClosedMonthData>();
    for (const m of ms) {
      const d = kept.get(m) ?? (m < first ? closeBefore(m) : undefined);
      if (d) out.set(m, d);
    }
    return out;
  },
  live: async (m) => live(m),
  hashKey: (k) => k,
});
const NOTE_UNTRACKED = "Not tracked yet for this store";
const hasUntracked = (top: unknown) => JSON.stringify(top ?? null).includes(NOTE_UNTRACKED);

/* ============================== C5: months before the store was made ============================== */

describe("C5 a month before the store opened", () => {
  it("says «قبل افتتاح متجرك» / 'Before your store opened', counts 0 visits and never a closing day (r5 #6, #26)", async () => {
    const NOW = t("2026-08-05");
    const kept = new Map<MonthKey, ClosedMonthData>();
    const src = serverLike("2026-05", kept, () => ({ orders: [], products: TEA(), visits: statsOf([]), carts: [], statement: null, rateBp: RATE, now: NOW }));
    const april = await periodFigures({ kind: "month", year: 2026, month: 4 }, NOW, src);
    expect(april.months).toEqual([{ month: "2026-04", closedAt: null, before: true }]);
    expect(april.figures.visits).toBe(0);
    expect(monthsStatus(april.months, NOW, EN, day)).toBe("Before your store opened");
    expect(monthsStatus(april.months, NOW, AR, day)).toBe("قبل افتتاح متجرك");
    /* the same on another day: nothing about it moves with the day it is looked at */
    const later = await periodFigures({ kind: "month", year: 2026, month: 4 }, t("2026-12-20"), src);
    expect(later.months).toEqual(april.months);
    /* the file says the same */
    const file = await periodFile({ kind: "month", year: 2026, month: 4 }, 3, "en", NOW, src);
    expect(file.months[0].before).toBe(true);
    expect(hasUntracked(file.file.top)).toBe(false);
  });

  it("a quarter with such a month keeps its visits and its Visitors file (r5 #3: store made in May, Q2 = 7 + 5)", async () => {
    const NOW = t("2026-08-05");
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const stats = statsOf([{ day: "2026-05-03", visits: 7 }, { day: "2026-06-04", visits: 5 }]);
    const real = (m: MonthKey) => closeMonth(m, { orders: [], products: TEA(), visits: stats, carts: null, cartsNote: CLOSED_CARTS_NOTE, statement: tourStatement([], RATE, PAY_HOURS, `${m}-01`, day(monthSpan(m).to - 1 + 3 * 3_600_000), NOW), rateBp: RATE, now: NOW }, { hashKey: (k) => k });
    const kept = new Map<MonthKey, ClosedMonthData>([["2026-05", real("2026-05")], ["2026-06", real("2026-06")]]);
    const src = serverLike("2026-05", kept, () => ({ orders: [], products: TEA(), visits: stats, carts: [], statement: null, rateBp: RATE, now: NOW }));
    const q2: Period = { kind: "quarter", year: 2026, quarter: 2 };
    const { figures, months } = await periodFigures(q2, NOW, src);
    expect(figures.visits).toBe(12);
    const vf = (await periodFile(q2, 3, "en", NOW, src)).file;
    expect(hasUntracked(vf.top)).toBe(false);
    /* a quarter whose months are all closed or before the store: closed */
    expect(monthsStatus(months, NOW, EN, day)).toBe(EN.closedMonths);
  });

  it("a quarter starting before the store keeps every day in its Visitors file (r5 #18: store made 10 Aug, Q3 = 5,200)", async () => {
    const T = t("2026-12-20");
    const history: { day: string; visits: number }[] = [];
    for (let d = t("2026-08-10"); d < t("2026-10-01"); d += 86_400_000) history.push({ day: day(d + 3 * 3_600_000), visits: 100 });
    const visits = statsOf(history);
    const kept = new Map<MonthKey, ClosedMonthData>();
    for (const m of ["2026-08", "2026-09"]) kept.set(m, closeMonth(m, { orders: [], products: [], visits, carts: null, cartsNote: CLOSED_CARTS_NOTE, statement: null, rateBp: 250, now: monthSpan(m).to + 3_600_000 }, { hashKey: (k) => k }));
    const src = serverLike("2026-08", kept, () => {
      throw new Error("no live month in Q3");
    });
    const q3: Period = { kind: "quarter", year: 2026, quarter: 3 };
    expect((await periodFigures(q3, T, src)).figures.visits).toBe(5200);
    const got = await periodFile(q3, 3, "en", T, src);
    const file = formatFile(got.file, ["day", "visits"]);
    expect(hasUntracked(got.file.top)).toBe(false);
    /* 92 days (July's at 0) and the Total line */
    expect(file.rows.length - 1).toBe(93);
    expect(file.rows[1][1]).toBe("0");
    expect(file.rows[file.rows.length - 1]).toEqual(["Total", "5200"]);
  });

  it("the year of a store made in March: its visits, and the Visitors file a year read whole has (r5 #26)", async () => {
    const NOW = t("2026-12-20");
    const visits = statsOf([{ day: "2026-03-10", visits: 40 }, { day: "2026-06-02", visits: 60 }]);
    const full = (m: MonthKey) => closeMonth(m, { orders: [], products: [], visits, carts: null, cartsNote: CLOSED_CARTS_NOTE, statement: null, rateBp: 250, now: t("2026-12-01") }, { hashKey: (k) => k });
    const kept = new Map<MonthKey, ClosedMonthData>();
    for (let m: MonthKey = "2026-03"; m < "2026-12"; m = CM.addMonths(m, 1)) kept.set(m, full(m));
    const src = serverLike("2026-03", kept, () => ({ orders: [], products: [], visits, carts: [], statement: null, rateBp: 250, now: NOW }));
    const year: Period = { kind: "year", year: 2026 };
    const y = await periodFigures(year, NOW, src);
    expect(y.figures.visits).toBe(100);
    expect(y.months[0]).toEqual({ month: "2026-01", closedAt: null, before: true });
    expect(y.months[1]).toEqual({ month: "2026-02", closedAt: null, before: true });
    /* months before the store are neither "not closed" nor closed on the day looked at: closed months and this one */
    expect(monthsStatus(y.months, NOW, EN, day)).toBe(EN.someOpen);
    const vf = (await periodFile(year, 3, "en", NOW, src)).file;
    const direct = buildFile(3, columnsOf(3).map((c) => c.id), year, { lang: "en", orders: [], products: [], visits, carts: null, statement: null, rateBp: 250, now: new Date(NOW) });
    expect(vf.top).toEqual(direct.top);
  });

  it("monthsStatus: months before the store are never 'not closed', and alone they say so", () => {
    const NOW = t("2026-12-20");
    const before = (month: MonthKey) => ({ month, closedAt: null, before: true as const });
    expect(monthsStatus([before("2026-01"), before("2026-02"), before("2026-03")], NOW, EN, day)).toBe("Before your store opened");
    expect(monthsStatus([before("2026-01"), before("2026-02"), before("2026-03")], NOW, AR, day)).toBe("قبل افتتاح متجرك");
    expect(monthsStatus([before("2026-07"), { month: "2026-08", closedAt: t("2026-09-01") }, { month: "2026-09", closedAt: t("2026-10-01") }], NOW, EN, day)).toBe(EN.closedMonths);
  });

  it("monthsStatus: a store made this month never hears 'closed months saved' (r1 PR #47)", () => {
    const NOW = t("2026-12-20");
    const before = (month: MonthKey) => ({ month, closedAt: null, before: true as const });
    const open = { month: "2026-12", closedAt: null };
    /* made on 3 Dec, Q4 2026: October and November before it, December open, nothing closed */
    expect(monthsStatus([before("2026-10"), before("2026-11"), open], NOW, EN, day)).toBe("Before your store opened; this month not closed yet");
    expect(monthsStatus([before("2026-10"), before("2026-11"), open], NOW, AR, day)).toBe("قبل افتتاح متجرك، والشهر الحالي لم يُقفل بعد");
    expect(monthsStatus([before("2026-10"), before("2026-11"), open], NOW, EN, day)).not.toBe(EN.someOpen);
    /* Q4 seen on 5 Oct: October open, November and December still to come, none closed */
    const OCT = t("2026-10-05");
    expect(monthsStatus([{ month: "2026-10", closedAt: null }, { month: "2026-11", closedAt: null }, open], OCT, EN, day)).toBe(EN.openMonth);
    /* one month really closed: closed months saved */
    expect(monthsStatus([before("2026-10"), { month: "2026-11", closedAt: t("2026-12-01") }, open], NOW, EN, day)).toBe(EN.someOpen);
  });

  it("the tour (and a store kept only in this browser): a month before its first order is 'before your store opened', never closed today", async () => {
    const NOW = t("2026-12-20");
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const o = { id: 1, customer: "K1", phone: "0791111111", total: 30, delivery: 0, items: [{ id: 9, name: "Tea", qty: 1, price: 30, cost: 12 }], created: t("2026-10-05"), status: "delivered", channel: 1, pay: "cash", doneAt: t("2026-10-06") } as unknown as CountedOrder;
    for (const tour of [true, false]) {
      mem.clear();
      const orders = localRows([o], new Map(), tour) as ReportOrder[];
      const src = browserSource({ orders, products: TEA(), visits: null, now: NOW, tour });
      const jan = await periodFigures(monthPeriod("2024-01"), NOW, src);
      expect(jan.months).toEqual([{ month: "2024-01", closedAt: null, before: true }]);
      expect(monthsStatus(jan.months, NOW, EN, day)).toBe("Before your store opened");
      expect(jan.figures.visits).toBe(0);
      /* never kept: the store's months are kept from its first order's month on */
      expect(mem.get("seen-closed-months") ?? "").not.toContain("2024-01");
      /* Q3 (July–September, all before it): before; Q4 counts the order once */
      const q3 = await periodFigures({ kind: "quarter", year: 2026, quarter: 3 }, NOW, src);
      expect(q3.months.every((m) => m.before)).toBe(true);
      const q4 = await periodFigures({ kind: "quarter", year: 2026, quarter: 4 }, NOW, src);
      expect(F(q4.figures.sum.figures.net)).toBe(30000);
      expect(q4.months.map((m) => !!m.before)).toEqual([false, false, false]);
    }
  });
});

/* ============================== C6: a hand order saved after its month ended ============================== */

describe("C6 a hand order saved after its month ended", () => {
  /* #3 made 28 Nov 18:30 (11.000 + 1.000 delivery), first saved 2 Dec 09:00: it counts in December, shows 28 Nov */
  const created = t("2026-11-28", "18:30");
  const saved = t("2026-12-02", "09:00");
  const T = t("2026-12-24");
  const PRODUCTS: Product[] = [cleanProduct({ id: 1, name: "P", price: 10, quantity: 999, cost: 4 }) as Product];
  const hand = { id: 3, customer: "C3", phone: "0790000003", city: "Amman", total: 12, delivery: 1, items: [{ id: 1, name: "P", qty: 1, price: 11, cost: 4 }], created, status: "processing", channel: 0, pay: "cash" } as CountedOrder;
  const rows: HistoryRow[] = [{ field: "status", from: null, to: "pending", at: saved }, { field: "status", from: "pending", to: "processing", at: saved + 300_000 }];
  const facts = cleanFacts(JSON.parse(JSON.stringify(factsOf({ status: "processing", channel: 0, pay: "cash", created }, rows, [], false))))!;
  const ctx = (lang: "ar" | "en", orders: ReportOrder[]) => ({ lang, orders, products: PRODUCTS, visits: null, carts: [], statement: null, rateBp: RATE, now: new Date(T) });

  it("files show its own time as 'Date and time placed' with a 'saved late on' mark, and count it in December (r5 #12)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const orders = withHandFacts([hand], new Map([[3, facts]])) as ReportOrder[];
    /* counted where it was saved */
    const placedIn = (m: MonthKey) => sectionNumbers(orders, PRODUCTS, monthSpan(m)).ordersByChannel.reduce((n, r) => n + r.orders, 0);
    expect(placedIn("2026-12")).toBe(1);
    expect(placedIn("2026-11")).toBe(0);
    const en = buildFile(7, ["number", "placedAt", "total"], monthPeriod("2026-12"), ctx("en", orders));
    expect(en.rows.slice(1).map((r) => r[0])).toEqual(["#3"]);
    expect(en.rows[1][1]).toMatch(/^28 Nov 2026, 18:30 · saved late on 2 Dec 2026$/);
    const ar = buildFile(7, ["number", "placedAt"], monthPeriod("2026-12"), ctx("ar", orders));
    expect(ar.rows[1][1]).toContain("حُفظ متأخرًا في");
    expect(ar.rows[1][1]).toContain("28");
    /* a order saved in its own month has no mark */
    const onTime = withHandFacts([{ ...hand, id: 4, created: t("2026-12-01", "18:30") }], new Map([[4, facts]])) as ReportOrder[];
    expect(buildFile(7, ["number", "placedAt"], monthPeriod("2026-12"), ctx("en", onTime)).rows[1][1]).not.toContain("saved late");
  });

  it("the customer's first and last order dates are its own time; they are new in December, where it counts (r5 #12)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const orders = withHandFacts([hand], new Map([[3, facts]])) as ReportOrder[];
    const cust = buildFile(2, ["customer", "first", "last"], monthPeriod("2026-12"), ctx("en", orders));
    expect(cust.rows.slice(1)).toEqual([["C3", "28 Nov 2026", "28 Nov 2026"]]);
    expect(customersReport(orders, monthSpan("2026-12")).newCustomers).toBe(1);
    expect(customersReport(orders, monthSpan("2026-11")).customers).toBe(0);
  });

  it("a store order whose 'made' step a closed month did not see is counted from that step, shown at its own time", () => {
    const made = t("2026-11-30", "23:59");
    const seen = t("2026-12-01", "00:00") + 2_000;
    const hist: HistoryRow[] = [{ field: "status", from: null, to: "pending", at: seen }];
    const f = JSON.parse(JSON.stringify(factsOf({ status: "pending", channel: 1, pay: "cash", payment: "unpaid", created: made }, hist, [], true)));
    const [o] = serverRows([{ id: 11, serverId: "11", customer: "S", phone: "0790000011", city: "Amman", total: 20, delivery: 0, items: [{ id: 1, name: "P", qty: 2, price: 10 }], created: made, status: "pending", pay: "cash", payment: "unpaid", facts: f }]);
    expect(o.created).toBe(seen);
    expect(o.placed).toBe(made);
  });
});

/* ============================== C7: a closed month's visitors ============================== */

describe("C7 a closed month keeps every day's visitors", () => {
  it("November closed at 00:01 on 1 Dec keeps 1 Nov, never 'Not kept' (r5 #7)", () => {
    const T = t("2026-12-01", "00:01");
    vi.useFakeTimers();
    vi.setSystemTime(T);
    /* what server/storeVisits.ts monthVisitDays reads for November: every day it keeps (5 Nov had no visitor: no row) */
    const rows: { day: string; visitors: number; visits: number; views: number }[] = [];
    for (let d = 1; d <= 30; d++) if (d !== 5) rows.push({ day: `2026-11-${String(d).padStart(2, "0")}`, visitors: 8, visits: 9, views: 20 });
    const visits = closedVisits("2026-11", rows);
    expect(visits.days.length).toBe(30);
    const d = closeMonth("2026-11", { orders: [], products: TEA(), visits, carts: null, cartsNote: CLOSED_CARTS_NOTE, statement: null, rateBp: RATE, now: T }, { hashKey: (k) => k });
    const f = d.files.en[3];
    const v = f.ids.indexOf("visitors");
    const views = f.ids.indexOf("views");
    expect(f.cells[0][f.ids.indexOf("day")]).toBe("2026-11-01");
    expect(f.cells[0][v]).toBe(8);
    expect(f.cells[4][v]).toBe(0);
    expect(f.cells.every((r) => typeof r[v] === "number" && typeof r[views] === "number")).toBe(true);
    expect(f.total?.[v]).toBe(29 * 8);
    expect(f.total?.[views]).toBe(29 * 20);
    expect(d.figures.visits).toBe(29 * 9);
  });

  it("the tour's saved visits are the same whichever page closed the month first (r5 #8)", async () => {
    const NOW = t("2026-12-20");
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const nov = monthPeriod("2026-11");
    /* the older Reports view (its file panels) closed November first, with no visits of its own */
    await periodFile(nov, 0, "en", NOW, browserSource({ orders: [], products: [], visits: null, now: NOW, tour: true }));
    const a = await periodFigures(nov, NOW, browserSource({ orders: [], products: [], visits: statsOf([{ day: "2026-11-05", visits: 14 }]), now: NOW, tour: true }));
    mem.clear();
    /* the new Reports page closing first */
    const b = await periodFigures(nov, NOW, browserSource({ orders: [], products: [], visits: statsOf([{ day: "2026-11-05", visits: 14 }]), now: NOW, tour: true }));
    expect(typeof a.figures.visits).toBe("number");
    expect(a.figures.visits).toBe(b.figures.visits);
  });
});

/* ============================== C8: the small ones ============================== */

describe("C8 a period that has not begun", () => {
  it("periodFigures and periodFile refuse it with a clear error, not a crash (r5 #27)", async () => {
    const NOW = t("2026-12-20");
    const src: MonthSource = { closed: async () => new Map(), live: async () => ({ orders: [], products: [], visits: null, carts: [], statement: null, rateBp: 250, now: NOW }), hashKey: (k) => k };
    await expect(periodFigures({ kind: "year", year: 2027 }, NOW, src)).rejects.toThrow("no month of this period has begun");
    await expect(periodFile({ kind: "year", year: 2027 }, 0, "en", NOW, src)).rejects.toThrow("no month of this period has begun");
    await expect(periodFile({ kind: "month", year: 2027, month: 2 }, 8, "en", NOW, src)).rejects.toThrow("no month of this period has begun");
    await expect(periodFigures({ kind: "quarter", year: 2027, quarter: 1 }, NOW, src)).rejects.toThrow("no month of this period has begun");
  });

  it("GET /api/closed-months answers 400 for a future year, quarter or month (r5 #27)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(t("2026-12-20"));
    const { GET } = (await import("@/app/api/closed-months/route")) as unknown as { GET: (r: NextRequest) => Promise<Response> };
    const ask = (period: unknown, rest: string) => GET(new NextRequest(`https://example.test/api/closed-months?period=${encodeURIComponent(JSON.stringify(period))}&${rest}`));
    for (const [period, rest] of [
      [{ kind: "year", year: 2027 }, "part=figures"],
      [{ kind: "quarter", year: 2027, quarter: 1 }, "part=file&section=0&lang=en"],
      [{ kind: "month", year: 2027, month: 2 }, "part=file&section=8&lang=en"],
    ] as const) {
      const r = await ask(period, rest).catch((e: unknown) => ({ status: `threw ${String(e)}` }));
      expect(r.status).toBe(400);
    }
  });
});

describe("C8 a picked month left open past its end", () => {
  it("is read again once it has settled, and never says 'not all data could be read' meanwhile (r5 #28)", () => {
    const settle = cm.SETTLE_MS as number;
    expect(settle).toBe(30 * 60_000);
    /* the parts of useClosedFigures's key that move (Reports.tsx): this month, and the month settled by now */
    const keyAt = (x: number) => `${monthOf(x)}|${monthOf(x - settle)}`;
    const k1 = keyAt(t("2026-12-31", "23:50"));
    const k2 = keyAt(t("2027-01-01", "00:01"));
    const k3 = keyAt(t("2027-01-01", "00:31"));
    expect(k1).toBe("2026-12|2026-12");
    expect(k2).toBe("2027-01|2026-12");
    expect(k3).toBe("2027-01|2027-01");
    /* the answer read at 23:50 (December open), shown at 00:01: not "not all data could be read" */
    const dec = [{ month: "2026-12", closedAt: null }];
    expect(monthsStatus(dec, t("2027-01-01", "00:01"), EN, day)).not.toBe(EN.notClosed);
    /* after it settled the period is read again; still not closed then is the real "could not be read" */
    expect(monthsStatus(dec, t("2027-01-01", "00:31"), EN, day)).toBe(EN.notClosed);
  });
});

describe("C8 the daily chart's dashed line of a period still running", () => {
  it("holds the same first days of the period before, and is named so in Arabic and English (r5 #19)", async () => {
    const T = t("2026-12-20");
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const src: MonthSource = { closed: async () => new Map(), live: async () => ({ orders: [], products: [], visits: null, carts: [], statement: null, rateBp: RATE, now: T }), hashKey: (k) => k };
    /* what the line holds: 81 of Q3's 92 days, 20 of November's 30 */
    expect((await periodFigures({ kind: "quarter", year: 2026, quarter: 4 }, T, src)).prev.x.days.length).toBe(81);
    expect((await periodFigures({ kind: "month", year: 2026, month: 12 }, T, src)).prev.x.days.length).toBe(20);
    const words = (w: typeof EN) => (w as unknown as { sameDaysOf: (n: string) => string }).sameDaysOf;
    expect(words(EN)(EN.periodName({ kind: "quarter", year: 2026, quarter: 3 }))).toBe("Same days of Q3 2026");
    expect(words(AR)(AR.periodName({ kind: "quarter", year: 2026, quarter: 3 }))).toBe(`الأيام نفسها من ${AR.periodName({ kind: "quarter", year: 2026, quarter: 3 })}`);
  });
});

describe("C8 a store kept only in this browser (not signed in, not the tour)", () => {
  it("gets no invented commission statement or payments: the file says it is not tracked (r5 #23)", async () => {
    const NOW = t("2026-12-20");
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const o = { id: 5, customer: "A", phone: "0790000001", city: "X", total: 100, delivery: 0, items: [{ id: 1, name: "P", qty: 1, price: 100 }], created: t("2026-11-09"), channel: 1, store: true, pay: "cash", status: "delivered", payment: "paid", doneAt: t("2026-11-10") } as unknown as ReportOrder;
    const src = browserSource({ orders: [o], products: [], visits: null, now: NOW });
    const nov = await periodFile({ kind: "month", year: 2026, month: 11 }, 8, "en", NOW, src);
    expect(nov.file.note).not.toBeNull();
    expect(nov.file.cells).toEqual([]);
    expect(JSON.stringify(nov.file)).not.toContain("CliQ");
    expect((await src.live("2026-12")).statement).toBeNull();
    expect((await src.live("2026-12")).carts).toBeNull();
    /* the tour's made-up store has its statement (the tour has its own storage: demoSandbox.ts) */
    mem.clear();
    const tour = await periodFile({ kind: "month", year: 2026, month: 11 }, 8, "en", NOW, browserSource({ orders: [o], products: [], visits: null, now: NOW, tour: true }));
    expect(tour.file.cells.length).toBe(1);
  });
});

/* ============================== the tour's status log (C2 for the tour) ============================== */

describe("the tour's status log: a change made after a month closed in the browser", () => {
  const C = SETTING_DEFAULTS.commission;
  const base = { customer: "S", phone: "0790000001", city: "Amman", items: [{ id: 9, name: "Tea", qty: 1, price: 30, cost: 12 }], total: 30, delivery: 0, pay: "cash" as const };
  type Moves = typeof import("./tourMoves");
  const moves = async (): Promise<Moves> => import("./tourMoves");
  /* the Orders page's status change in the tour (Orders.tsx setOrderStatus): the move noted, the order changed */
  const setStatus = async (o: CountedOrder, to: CountedOrder["status"], at: number): Promise<CountedOrder> => {
    vi.setSystemTime(at);
    (await moves()).noteTourMove({ id: o.id, from: o.status, to, at, ...(o.doneAt ? { doneAt: o.doneAt } : {}) });
    const { doneAt: _d, ...rest } = o;
    return { ...rest, status: to, ...(to === "delivered" ? { doneAt: at } : {}) } as CountedOrder;
  };
  /* the tour's Reports at `now`: its orders dated by the log (useStoreOrders), its months closed in the browser */
  const reports = async (orders: CountedOrder[], now: number) => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const rows = localRows(orders, new Map(), true, (await moves()).readTourMoves()) as ReportOrder[];
    const src = browserSource({ orders: rows, products: TEA(), visits: null, now, tour: true });
    const nov = await periodFigures(monthPeriod("2026-11"), now, src);
    const dec = await periodFigures(monthPeriod("2026-12"), now, src);
    return { nov: nov.figures, dec: dec.figures, src, rows };
  };
  const kept = () => JSON.parse(mem.get("seen-closed-months") ?? "{}")["2026-11"];

  it("a refund on 5 Dec of a sale delivered 10 Nov counts in December once; November never changes (r5 #13)", async () => {
    const o = { id: 8, ...base, status: "delivered", channel: 1, created: t("2026-11-09"), doneAt: t("2026-11-10") } as CountedOrder;
    const first = await reports([o], t("2026-12-02"));
    expect(F(first.nov.sum.figures.net)).toBe(30000);
    expect(F(first.nov.sum.commission.fee)).toBe(750);
    const novSaved = JSON.stringify(kept());
    const after = await reports([await setStatus(o, "refunded", t("2026-12-05"))], t("2026-12-06"));
    expect(JSON.stringify(after.nov)).toBe(JSON.stringify(first.nov));
    expect(JSON.stringify(kept())).toBe(novSaved);
    expect(F(after.dec.sum.refunds.net)).toBe(30000);
    expect(F(after.nov.sum.figures.net) - F(after.dec.sum.refunds.net)).toBe(0);
  });

  it("moved back on 4 Dec and delivered again on 5 Dec: one sale, in November (r5 #13)", async () => {
    const o = { id: 9, ...base, status: "delivered", channel: 1, created: t("2026-11-09"), doneAt: t("2026-11-10") } as CountedOrder;
    const first = await reports([o], t("2026-12-02"));
    const back = await setStatus(o, "processing", t("2026-12-04"));
    const again = await setStatus(back, "delivered", t("2026-12-05"));
    const after = await reports([again], t("2026-12-06"));
    expect(JSON.stringify(after.nov)).toBe(JSON.stringify(first.nov));
    expect(F(after.nov.sum.figures.net) + F(after.dec.sum.figures.net)).toBe(30000);
  });

  it("a hand order placed 20 Nov, still New when November closed, delivered 5 Dec: a December sale (r5 #13)", async () => {
    const o = { id: 7, ...base, status: "pending", channel: 0, created: t("2026-11-20") } as CountedOrder;
    const first = await reports([o], t("2026-12-01", "10:00"));
    expect(F(first.nov.sum.figures.net)).toBe(0);
    const after = await reports([await setStatus(o, "delivered", t("2026-12-05"))], t("2026-12-05", "10:00"));
    expect(JSON.stringify(after.nov)).toBe(JSON.stringify(first.nov));
    expect(F(after.dec.sum.figures.net)).toBe(30000);
  });

  it("Undo takes the change back out of the log", async () => {
    const o = { id: 12, ...base, status: "delivered", channel: 1, created: t("2026-11-09"), doneAt: t("2026-11-10") } as CountedOrder;
    vi.useFakeTimers();
    const m = await moves();
    vi.setSystemTime(t("2026-12-05"));
    const noted = m.noteTourMove({ id: o.id, from: "delivered", to: "refunded", at: t("2026-12-05"), doneAt: o.doneAt });
    expect(m.readTourMoves()).toHaveLength(1);
    m.dropTourMove(noted);
    expect(m.readTourMoves()).toEqual([]);
  });

  it("a refund in December of an order delivered 30 Nov: December's statement closes where the tour Wallet stands (r5 #22)", async () => {
    const o = { id: 1, customer: "A", phone: "0790000001", city: "X", total: 100, delivery: 0, items: [{ id: 1, name: "P", qty: 1, price: 100 }], created: t("2026-11-29"), channel: 1, pay: "cash", status: "delivered", doneAt: t("2026-11-30", "20:00") } as CountedOrder;
    /* November closed on 1 Dec 09:00: the order's 2.500 not due yet (72 hours) */
    const first = await reports([o], t("2026-12-01", "09:00"));
    const nov = (await first.src.closed(["2026-11"])).get("2026-11")!;
    expect(F(nov.statement!.closing)).toBe(2500);
    const refunded = await setStatus(o, "refunded", t("2026-12-02"));
    const NOW = t("2026-12-20");
    const after = await reports([refunded], NOW);
    const dec = (await after.src.live("2026-12")).statement!;
    expect(F(dec.opening)).toBe(2500);
    /* the tour Wallet (and the tour's statement over all its days, read now) owes nothing for a refunded order */
    const owedNow = tourStatement(after.rows, C.rateBp, C.payHours, "2026-11-01", "2026-12-20", NOW);
    expect(F(owedNow.closing)).toBe(0);
    expect(F(dec.closing)).toBe(F(owedNow.closing));
    expect(F(dec.back)).toBe(2500);
  });
});

describe("the commission statement's days stop at today (r1 PR #47)", () => {
  it("a far end is cut to today, a reversed span is put in order, a span up to today is kept whole", () => {
    const today = "2026-12-20";
    /* 9999-12-31 had the server work out about 95,000 months live, one by one */
    expect(CM.statementSpan("2026-12-01", "9999-12-31", today)).toEqual({ from: "2026-12-01", to: today });
    expect(CM.statementSpan("9999-12-31", "2025-01-01", today)).toEqual({ from: "2025-01-01", to: today });
    expect(CM.statementSpan("2020-01-01", "2026-11-30", today)).toEqual({ from: "2020-01-01", to: "2026-11-30" });
    /* both days to come: today alone */
    expect(CM.statementSpan("2027-01-01", "2027-03-31", today)).toEqual({ from: today, to: today });
    /* the year 2026 asked to its last day: still whole months, the open one up to today (periodStatement) */
    expect(CM.statementSpan("2026-01-01", "2026-12-31", today)).toEqual({ from: "2026-01-01", to: today });
  });

  /* r2 PR #47: 0001-01-01 had the server go through some 24,000 empty months before the store was made */
  it("a far start begins at the store's first month; a span after it is kept as asked", () => {
    const today = "2026-12-20";
    expect(CM.statementSpan("0001-01-01", today, today, "2026-06")).toEqual({ from: "2026-06-01", to: today });
    expect(CM.statementSpan(today, "0001-01-01", today, "2026-06")).toEqual({ from: "2026-06-01", to: today });
    expect(CM.statementSpan("2026-06-15", "2026-07-10", today, "2026-06")).toEqual({ from: "2026-06-15", to: "2026-07-10" });
    /* all of it before the store: one day, nothing in it */
    expect(CM.statementSpan("2020-01-01", "2020-03-31", today, "2026-06")).toEqual({ from: "2020-03-31", to: "2020-03-31" });
    /* the store not known: as before */
    expect(CM.statementSpan("2020-01-01", "2026-11-30", today, null)).toEqual({ from: "2020-01-01", to: "2026-11-30" });
  });
});
