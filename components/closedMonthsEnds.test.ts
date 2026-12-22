/* Closed months, a quarter's or a year's END (C4; owner, 20 Dec 2026): what a quarter or a year reads at its end is its
   own end's, never a month's end added up or kept as it stood when that month closed: its delivery ways and orders with
   no courier, the Order lines "Free delivery paid for" cell, and one Inventory row for a product deleted inside it.
   Each case is compared with the same period worked out whole at its end. */
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => false, merchantCall: async () => null, signedInAs: () => null }));

import { pageFigures, periodFigures, periodFile, type MonthInput, type MonthKey } from "./closedMonths";
import { closeAll, col, hk, order, srcOf, t, TEA, type Mv } from "./closedMonthsFixtures";
import { buildFile, endColumns, formatFile, type ReportOrder } from "./reportColumns";
import { periodSpans, type Period } from "./storeNumbers";

afterEach(() => vi.useRealTimers());

const Q3: Period = { kind: "quarter", year: 2026, quarter: 3 };
const Q4: Period = { kind: "quarter", year: 2026, quarter: 4 };
const Y26: Period = { kind: "year", year: 2026 };
const JUL_SEP: MonthKey[] = ["2026-07", "2026-08", "2026-09"];
const YEAR: MonthKey[] = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);

/* a store order as it was known at T: placed by then, with its moves made by then */
const at =
  (id: number, pay: "cash" | "card", created: number, moves: Mv[], extra: Record<string, unknown> = {}, price = 30) =>
  (T: number): ReportOrder | null =>
    created < T ? order(id, pay, created, moves.filter((m) => m.at < T), extra, price) : null;
const known = (list: ((T: number) => ReportOrder | null)[]) => (T: number) => list.map((f) => f(T)).filter((o): o is ReportOrder => o !== null);
const sum = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);

/* the live input (the open month's) as the store stands at T */
const liveAt = (mk: (T: number) => ReportOrder[], T: number, products = TEA()) => (): MonthInput => ({ orders: mk(T), products, visits: null, carts: [], now: T });

/* ============================== C4: delivery ways and orders with no courier ============================== */

describe("C4: a quarter's or a year's delivery ways and orders with no courier are read at its own end", () => {
  /* ways and noCourier of the merged page equal those of the period worked out whole at its end, and the ways add up to
     the orders it counts (the base of the card's percentages) */
  async function check(p: Period, months: MonthKey[], mk: (T: number) => ReportOrder[], T: number) {
    const kept = closeAll(months, mk);
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const f = (await periodFigures(p, T, srcOf(kept, liveAt(mk, T)))).figures;
    const own = pageFigures(mk(T), TEA(), periodSpans(p, T).span, null, hk);
    expect({ ways: f.x.ways, noCourier: f.x.noCourier }).toEqual({ ways: own.x.ways, noCourier: own.x.noCourier });
    expect(sum(f.x.ways)).toBe(f.o.all);
    return f;
  }

  it("closed quarter: a cash order still open at July's end (delivered 4 Aug) and a card order still a test order then (paid 2 Aug)", async () => {
    const mk = known([
      at(401, "cash", t("2026-07-25"), [{ at: t("2026-08-04"), to: "delivered" }]),
      at(402, "card", t("2026-07-26"), [{ at: t("2026-08-02"), field: "payment", to: "paid" }, { at: t("2026-08-05"), to: "delivered" }]),
    ]);
    const f = await check(Q3, JUL_SEP, mk, t("2026-10-01", "02:00"));
    /* nothing is open at the quarter's end */
    expect(f.x.noCourier).toBe(0);
    expect(f.o.all).toBe(2);
  });

  it("closed quarter: a hand order with no way kept, open at July's end, and a Bastah Ship card order paid in August", async () => {
    const hand = (T: number): ReportOrder | null => {
      const o = at(1, "cash", t("2026-07-20"), [{ at: t("2026-08-05"), to: "delivered" }])(T);
      return o ? ({ ...o, channel: 0, payment: undefined, facts: undefined } as unknown as ReportOrder) : null;
    };
    const mk = known([hand, at(2, "card", t("2026-07-30"), [{ at: t("2026-08-02"), field: "payment", to: "paid" }, { at: t("2026-08-04"), to: "delivered" }], { shipBy: "dukkan" })]);
    await check(Q3, JUL_SEP, mk, t("2026-12-20"));
  });

  it("quarter still running: its end is now (Oct and Nov closed, December live)", async () => {
    const mk = known([
      at(411, "cash", t("2026-10-29"), [{ at: t("2026-11-03"), to: "delivered" }]),
      at(412, "card", t("2026-11-30"), [{ at: t("2026-12-02"), field: "payment", to: "paid" }]),
    ]);
    await check(Q4, ["2026-10", "2026-11"], mk, t("2026-12-20"));
  });

  it("closed year: a card order still a test order at June's end, paid and delivered in July", async () => {
    const mk = known([
      at(421, "card", t("2026-06-30"), [{ at: t("2026-07-02"), field: "payment", to: "paid" }, { at: t("2026-07-04"), to: "delivered" }]),
      at(422, "cash", t("2026-03-31"), [{ at: t("2026-04-02"), to: "delivered" }]),
    ]);
    await check(Y26, YEAR, mk, t("2027-01-15"));
  });
});

/* ============================== C4: Order lines "Free delivery paid for" ============================== */

describe("C4: the Order lines 'Free delivery paid for' cell of a quarter is read at its end", () => {
  const waived = (fee: number) => (o: ReportOrder | null): ReportOrder | null => (o ? ({ ...o, shipBy: "dukkan", facts: { ...((o as { facts?: object }).facts ?? {}), waived: { fee, exact: true } } } as unknown as ReportOrder) : null);
  const ids = ["number", "status", "freeDelivery"];

  it("the column is one of the end columns", () => {
    expect(endColumns(7)).toContain("freeDelivery");
  });

  async function q3Lines(mk: (T: number) => ReportOrder[]) {
    const T = t("2026-10-01", "02:00");
    const kept = closeAll(JUL_SEP, mk);
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const src = srcOf(kept, liveAt(mk, T));
    const merged = formatFile((await periodFile(Q3, 7, "en", T, src)).file, ids).rows;
    const own = buildFile(7, ids, Q3, { lang: "en", orders: mk(T), products: TEA(), visits: null, carts: [], now: new Date(T) }).rows;
    const sales = (await periodFile(Q3, 0, "en", T, src)).file;
    const sumFree = (await periodFigures(Q3, T, src)).figures.sum.freeDelivery;
    return { merged, own, salesFree: sales.total?.[sales.ids.indexOf("freeDelivery")], sumFree, lines: (await periodFile(Q3, 7, "en", T, src)).file };
  }

  it("placed 29 Jul with 1.750 free delivery, delivered 3 Aug: the quarter's cell is 1.750, as its Sales file", async () => {
    const mk = (T: number) => [waived(1.75)(at(501, "cash", t("2026-07-29"), [{ at: t("2026-08-03"), to: "delivered" }])(T))].filter((o): o is ReportOrder => o !== null);
    const r = await q3Lines(mk);
    expect(r.merged).toEqual(r.own);
    expect(col(r.lines, "freeDelivery")).toEqual([1.75]);
    expect(r.salesFree).toBe(1.75);
  });

  it("a card sale on 29 Jul with 3.000 free delivery, cancelled 2 Aug: no cell, as the quarter's own file and its Summary (0)", async () => {
    const mk = (T: number) => [waived(3)(at(7, "card", t("2026-07-28"), [{ at: t("2026-07-29"), field: "payment", to: "paid" }, { at: t("2026-08-02"), to: "cancelled" }], {}, 20)(T))].filter((o): o is ReportOrder => o !== null);
    const r = await q3Lines(mk);
    expect(r.sumFree).toBe(0);
    expect(r.merged).toEqual(r.own);
    expect(col(r.lines, "freeDelivery")).toEqual([null]);
  });
});

/* ============================== C4: Inventory, a product deleted inside the period ============================== */

describe("C4: Inventory keys a product by its id through deletion: one row", () => {
  const sold = known([at(601, "cash", t("2026-07-10"), [{ at: t("2026-07-11"), to: "delivered" }]), at(602, "cash", t("2026-08-10"), [{ at: t("2026-08-11"), to: "delivered" }])]);
  const tea = (T: number) => TEA(40, T > t("2026-08-20") ? t("2026-08-20") : undefined);
  const rows = (f: { ids: string[]; cells: (string | number | null)[][] }) => f.cells.map((r) => [r[f.ids.indexOf("product")], r[f.ids.indexOf("units")]]);

  it("Tea sold 1 in July and 1 in August, deleted 20 Aug: the quarter has one Tea row of 2", async () => {
    const T = t("2026-10-01", "02:00");
    const kept = closeAll(JUL_SEP, sold, tea);
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const f = (await periodFile(Q3, 6, "en", T, srcOf(kept, liveAt(sold, T, tea(T))))).file;
    expect(rows(f)).toEqual([["Tea", 2]]);
  });

  it("the same in the year (deleted Tea, months closed before and after the deletion)", async () => {
    const T = t("2027-01-15");
    const kept = closeAll(YEAR, sold, tea);
    vi.useFakeTimers();
    vi.setSystemTime(T);
    const f = (await periodFile(Y26, 6, "en", T, srcOf(kept, liveAt(sold, T, tea(T))))).file;
    expect(rows(f)).toEqual([["Tea", 2]]);
  });
});
