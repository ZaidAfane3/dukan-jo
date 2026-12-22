/* Percentages and shares, each rounded once from the exact amounts (23 Dec 2026): the inputs that showed a wrong figure */
import { describe, expect, it } from "vitest";
import { closeMonth, mergeFileParts, periodFile, savedPart, type ClosedMonthData, type MonthInput, type MonthKey } from "./closedMonths";
import { hk, order, srcOf, t, TEA } from "./closedMonthsFixtures";
import { amountText } from "./productFields";
import { buildFile, columnsOf, pickedColumns, type FileInput, type ReportOrder } from "./reportColumns";
import { sectionNumbers } from "./sectionNumbers";
import { ordersReport, rateChange, ratePercent, reachedPercent, salePercent, sharesOf, toFils, type Period } from "./storeNumbers";

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

describe("the sale badge", () => {
  it.each([[40, 17, 58], [40, 27, 33], [40, 37, 8], [10, 4.25, 58], [100, 0.4, 99], [40, 0, 100], [100, 99.9, 0], [40, null, 0], [null, 5, 0], [0, 0, 0], [10, 12, 0]])("%s to %s is %s%", (price, sale, off) => {
    expect(salePercent(price, sale)).toBe(off);
  });
});

describe("shares of one whole add up to 100", () => {
  it("halves and thirds", () => {
    expect(sharesOf([1, 7])).toEqual([13, 87]);
    expect(sharesOf([1, 1, 1])).toEqual([34, 33, 33]);
    expect(sharesOf([toFils(12.5), toFils(87.5), 0])).toEqual([13, 87, 0]);
    expect(sharesOf([1, 1, 1], 1)).toEqual([33.4, 33.3, 33.3]);
    expect(sharesOf([0, 0])).toEqual([0, 0]);
    expect(sharesOf([])).toEqual([]);
  });
  it("every split of up to 40 orders in three", () => {
    for (let a = 0; a <= 40; a++) for (let b = 0; a + b <= 40; b++) if (a + b < 40) expect(sum(sharesOf([a, b, 40 - a - b]))).toBe(100);
  });
  it("the reports' channels and delivery ways are every order", () => {
    const orders = [1, 2, 3, 4].map((id) => order(id, "cash", t(`2026-12-0${id}`), id === 4 ? [{ at: t("2026-12-05"), to: "cancelled" }] : [], id % 2 ? { channel: 0 } : {}));
    const span = { from: t("2026-12-01", "00:00"), to: t("2027-01-01", "00:00") };
    const x = sectionNumbers(orders, TEA(), span);
    const all = ordersReport(orders, span).all;
    expect(all).toBe(4);
    expect(sum(x.ordersByChannel.map((r) => r.orders))).toBe(all);
    expect(sum(Object.values(x.ways))).toBe(all);
  });
});

describe("rates and changes", () => {
  it.each([[38.75, 3, 20.75, 2, 24], [80, 7, 20.5, 2, 11], [65.75, 6, 22.25, 2, -1], [92.25, 8, 20.5, 2, 13]])("the average order's change: %s over %s from %s over %s is %s%", (a, n, b, m, want) => {
    expect(rateChange(a, n, b, m)).toBe(want);
  });
  it("to one decimal, and nothing before", () => {
    expect(rateChange(38.75, 3, 20.75, 2, 1)).toBe(24.5);
    expect(rateChange(10, 1, 0, 0)).toBeNull();
    expect(rateChange(0, 0, 10, 1)).toBe(-100);
  });
  it("carts brought back: 201 and 203 of 400", () => {
    expect([ratePercent(201, 400), ratePercent(203, 400), ratePercent(0, 0)]).toEqual([50.3, 50.8, 0]);
  });
  it("a goal is 100% only once reached", () => {
    const at = (net: number, goal: number) => reachedPercent(toFils(net), toFils(goal));
    expect([at(995, 1000), at(999.999, 1000), at(1000, 1000), at(1500, 1000), at(57, 200), at(14.5, 100), at(0, 100), at(5, 0)]).toEqual([99, 99, 100, 100, 29, 15, 0, 0]);
  });
});

it("a saved amount in its box has two decimals, three with fils", () => {
  expect([1.1, 4.6, 38, 12.345, 1250.5, 0, null].map(amountText)).toEqual(["1.10", "4.60", "38.00", "12.345", "1250.50", "0.00", ""]);
});

/* ---------- the Visitors file's conversion counts the store's own orders only ---------- */

const Z = { visitors: 0, visits: 0, views: 0 };
const visitsOf = (history: { day: string; visits: number }[]) => ({ lastHour: Z, today: Z, yesterday: Z, week: Z, days30: Z, month: Z, minutes: [], hours: [], days: [], sources: [], products: [], history }) as unknown as FileInput["visits"];
const hand = { channel: 0 };
const ids = columnsOf(3).map((c) => c.id);

describe("the Visitors file's conversion", () => {
  it("2 visits and 3 orders added by hand is 0%, on the day and the Total; one store order is 50%", () => {
    const now = new Date(t("2026-12-19"));
    const p: Period = { kind: "custom", from: "2026-12-18", to: "2026-12-18" };
    const rate = (orders: ReportOrder[]) => buildFile(3, ["day", "orders", "conversion"], p, { lang: "en", orders, products: [], visits: visitsOf([{ day: "2026-12-18", visits: 2 }]), carts: null, now }).rows.slice(1).map((r) => r.slice(1));
    const three = [1, 2, 3].map((id) => order(id, "cash", t("2026-12-18"), [], hand));
    expect(rate(three)).toEqual([["3", "0%"], ["3", "0%"]]);
    expect(rate([...three, order(4, "cash", t("2026-12-18"), [])])).toEqual([["4", "50%"], ["4", "50%"]]);
  });

  it("the kept count is offered nowhere", () => {
    expect(ids).not.toContain("online");
    expect(pickedColumns(3, ["day", "online"])).toEqual(["day"]);
  });

  const NOW = t("2026-10-05");
  const Q3: Period = { kind: "quarter", year: 2026, quarter: 3 };
  const orders = [order(1, "cash", t("2026-07-10"), []), order(2, "cash", t("2026-07-10"), [], hand), order(3, "cash", t("2026-08-10"), [], hand), order(4, "cash", t("2026-09-10"), [])];
  const input: MonthInput = { orders, products: TEA(), visits: visitsOf(["2026-07-10", "2026-08-10", "2026-09-10"].map((day) => ({ day, visits: 10 }))), carts: null, now: NOW };
  const months: MonthKey[] = ["2026-07", "2026-08", "2026-09"];
  const closed = (m: MonthKey): ClosedMonthData => JSON.parse(JSON.stringify(closeMonth(m, input, { hashKey: hk })));
  /* a month as it was saved before the store orders were kept: the rate counted every order */
  const older = (d: ClosedMonthData): ClosedMonthData => {
    const o: ClosedMonthData = JSON.parse(JSON.stringify(d));
    for (const lang of ["ar", "en"] as const) {
      const f = o.files[lang][3];
      const i = f.ids.indexOf("online");
      const c = f.ids.indexOf("conversion");
      for (const r of [f.ids, f.head, ...f.cells, ...(f.total ? [f.total] : [])]) r.splice(i, 1);
      for (const r of [...f.cells, ...(f.total ? [f.total] : [])]) if (r[c] !== null) r[c] = 999;
    }
    return o;
  };
  const file = async (kept: Map<MonthKey, ClosedMonthData>, p: Period) => (await periodFile(p, 3, "en", NOW, srcOf(kept, () => input))).file;
  const cell = (f: Awaited<ReturnType<typeof file>>, day: string, id: string) => f.cells.find((r) => r[f.ids.indexOf("day")] === day)?.[f.ids.indexOf(id)];
  const total = (f: Awaited<ReturnType<typeof file>>, id: string) => f.total?.[f.ids.indexOf(id)];

  it("closed months and their quarter: 2 store orders of 30 visits is 6.7%", async () => {
    const kept = new Map(months.map((m) => [m, closed(m)]));
    const f = await file(kept, Q3);
    expect([cell(f, "2026-07-10", "conversion"), cell(f, "2026-08-10", "conversion"), total(f, "orders"), total(f, "conversion")]).toEqual([10, 0, 4, 6.7]);
  });

  it("a month closed before the count was kept: an empty rate, its other cells as saved", async () => {
    const f = await file(new Map([["2026-07" as MonthKey, older(closed("2026-07"))]]), { kind: "month", year: 2026, month: 7 });
    expect([cell(f, "2026-07-10", "orders"), cell(f, "2026-07-10", "conversion"), total(f, "visits"), total(f, "conversion")]).toEqual([2, null, 10, null]);
  });

  it("such a month beside newer ones: only its days and the Total are empty; the quarter's own end fills them", async () => {
    const parts = [savedPart(older(closed("2026-07")), 3, "en"), savedPart(closed("2026-08"), 3, "en"), savedPart(closed("2026-09"), 3, "en")];
    const f = mergeFileParts(3, parts, Q3, { lang: "en", orders: [], products: [], visits: null, carts: null, now: new Date(NOW) });
    expect([cell(f, "2026-07-10", "conversion"), cell(f, "2026-09-10", "conversion"), total(f, "orders"), total(f, "conversion")]).toEqual([null, 10, 4, null]);
    const whole = await file(new Map([["2026-07" as MonthKey, older(closed("2026-07"))], ["2026-08" as MonthKey, closed("2026-08")], ["2026-09" as MonthKey, closed("2026-09")]]), Q3);
    expect([cell(whole, "2026-07-10", "conversion"), total(whole, "conversion")]).toEqual([10, 6.7]);
  });
});
