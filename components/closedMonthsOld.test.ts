/* Closed months saved while Bastah still took a commission (dropped 22 Dec 2026: merchants pay a subscription). They
   must still open, without their commission figures, columns and statement, and their costs and profit must follow
   today's rule when they can be worked out from what was saved; when they can't, the month keeps the ones it closed
   with. The old shape is made here from a month closed today, with what an older closing wrote added back. */
import { describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => false, merchantCall: async () => null, signedInAs: () => null }));

import { cleanClosed, cleanMarks, monthPeriod, periodFigures, periodFile, type ClosedMonthData, type FilePart, type MonthInput } from "./closedMonths";
import { closeAll, F, order, srcOf, t, TEA } from "./closedMonthsFixtures";
import { formatFile, type ReportOrder } from "./reportColumns";
import type { Period } from "./storeNumbers";

const Q3: Period = { kind: "quarter", year: 2026, quarter: 3 };
const FEE = 0.75;
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const waived = (o: ReportOrder, fee: number): ReportOrder => ({ ...o, shipBy: "dukkan", facts: { ...((o as { facts?: object }).facts ?? {}), waived: { fee, exact: true } } }) as unknown as ReportOrder;

type File = FilePart["file"];
/* an older file: a column more in every row */
const withColumn = (f: File, id: string, cell: (row: File["cells"][number]) => string | number | null, total: string | number | null): File => ({
  ...f,
  ids: [...f.ids, id],
  head: [...f.head, "Bastah commission (JOD)"],
  cells: f.cells.map((r) => [...r, cell(r)]),
  total: f.total && [...f.total, total],
});

/* `d` as it was saved with a commission of FEE for each sale: a cost of the day, in the costs and out of the profit */
function old(d: ClosedMonthData): unknown {
  const x = json(d);
  const sold = x.figures.sum.figures.orders;
  const less = (v: unknown, n: number) => (F(Number(v)) + n) / 1000;
  const sum = { ...x.figures.sum, costs: less(x.figures.sum.costs, sold * 750), profit: less(x.figures.sum.profit, -sold * 750), commission: { fee: sold * FEE, base: sold * 30, orders: sold }, wallet: { fee: sold * FEE, base: sold * 30, orders: sold } };
  const files = Object.fromEntries(
    (["ar", "en"] as const).map((lang) => {
      const list = x.files[lang].map((f) => {
        if (f.section === 7) return withColumn(withColumn(f, "rate", () => 250, null), "commission", () => FEE, null);
        if (f.section !== 0) return f;
        const at = (id: string) => f.ids.indexOf(id);
        const row = (r: File["cells"][number]) => {
          const n = Number(r[at("sold")]) * 750;
          return r.map((c, i) => (i === at("costs") ? less(c, n) : i === at("profit") ? less(c, -n) : c));
        };
        const g = { ...f, cells: f.cells.map(row), total: f.total && row(f.total) };
        return withColumn(g, "commission", (r) => Number(r[at("sold")]) * FEE, sold * FEE);
      });
      const statement = { section: 8, lang, ids: ["number", "commission"], head: ["Order no.", "Commission (JOD)"], note: null, cells: [["#1", FEE]], total: null, top: [["Opening balance (JOD)", 0]], bottom: [["Closing balance (JOD)", FEE]], more: [] };
      return [lang, [...list, statement]];
    }),
  );
  return { ...x, figures: { ...x.figures, sum }, files, statement: { from: "", to: "", opening: 0, commission: sold * FEE, paid: 0, closing: sold * FEE, orders: [], payments: [] } };
}

/* July: a sale with 3.000 free delivery and one without; August: one sale; September: one sale, one refund of July's */
const orders = (T: number): ReportOrder[] =>
  [
    { at: t("2026-07-05"), o: () => waived(order(1, "cash", t("2026-07-05"), [{ at: t("2026-07-06"), to: "delivered" }]), 3) },
    { at: t("2026-07-10"), o: () => order(2, "cash", t("2026-07-10"), [{ at: t("2026-07-11"), to: "delivered" }, { at: t("2026-09-09"), to: "refunded" }].filter((m) => m.at < T)) },
    { at: t("2026-08-10"), o: () => order(3, "cash", t("2026-08-10"), [{ at: t("2026-08-11"), to: "delivered" }]) },
    { at: t("2026-09-10"), o: () => order(4, "cash", t("2026-09-10"), [{ at: t("2026-09-11"), to: "delivered" }]) },
  ]
    .filter((x) => x.at < T)
    .map((x) => x.o());
/* the period before (not closed here) is worked out from the same orders */
const live = (): MonthInput => ({ orders: orders(t("2026-12-20")), products: TEA(), visits: null, carts: [], now: t("2026-12-20") });

describe("a month closed while Bastah took a commission", () => {
  const kept = closeAll(["2026-07", "2026-08", "2026-09"], orders);
  const july = kept.get("2026-07") as ClosedMonthData;

  it("the old shape really differs: its profit had the commission in it", () => {
    const o = old(july) as { figures: { sum: { profit: number } } };
    /* 60 − 24 − 3 = 33; before: 1.500 of commission less */
    expect(july.figures.sum.profit).toBe(33);
    expect(o.figures.sum.profit).toBe(31.5);
  });

  it("opens exactly as the same month closed today: no commission, no statement, costs and profit by today's rule", () => {
    expect(json(cleanClosed(json(old(july))))).toEqual(json(july));
  });

  it("adds up with months closed today, in the figures and in every file of the quarter", async () => {
    const mixed = new Map(kept);
    mixed.set("2026-07", cleanClosed(json(old(july))) as ClosedMonthData);
    const NOW = t("2026-12-20");
    const a = await periodFigures(Q3, NOW, srcOf(mixed, live));
    const b = await periodFigures(Q3, NOW, srcOf(kept, live));
    expect(json(a.figures)).toEqual(json(b.figures));
    /* 4 sales of 30 − 12, one refunded, 3.000 free delivery */
    expect(a.figures.sum.profit).toBe(51);
    for (const lang of ["ar", "en"] as const)
      for (let s = 0; s < 8; s++) {
        const x = (await periodFile(Q3, s, lang, NOW, srcOf(mixed, live))).file;
        expect(x).toEqual((await periodFile(Q3, s, lang, NOW, srcOf(kept, live))).file);
        expect(formatFile(x, x.ids).rows.length).toBeGreaterThan(1);
      }
  });

  it("a day with an unknown cost and a free delivery can't be worked out again: the month keeps the costs and profit it closed with", async () => {
    /* one order with no cost kept, one with 3.000 free delivery, both sold on 6 July */
    const mk = (T: number) => (T < t("2026-07-05") ? [] : [waived(order(1, "cash", t("2026-07-05"), [{ at: t("2026-07-06"), to: "delivered" }]), 3), order(2, "cash", t("2026-07-05"), [{ at: t("2026-07-06"), to: "delivered" }], { items: [{ id: 77, name: "Candle", qty: 1, price: 30 }] })]);
    const d = closeAll(["2026-07"], mk).get("2026-07") as ClosedMonthData;
    const o = old(d) as { figures: { sum: { costs: number; profit: number } } };
    const got = cleanClosed(json(o)) as ClosedMonthData;
    expect(got).not.toBeNull();
    expect([got.figures.sum.costs, got.figures.sum.profit]).toEqual([o.figures.sum.costs, o.figures.sum.profit]);
    /* the file agrees with the page; still nothing of the commission left */
    const f = got.files.en[0];
    expect([f.total?.[f.ids.indexOf("costs")], f.total?.[f.ids.indexOf("profit")]]).toEqual([o.figures.sum.costs, o.figures.sum.profit]);
    expect(f.ids).not.toContain("commission");
    expect(got.files.en).toHaveLength(8);
    expect(JSON.stringify(got)).not.toMatch(/commission|statement/i);
    const m = await periodFigures(monthPeriod("2026-07"), t("2026-12-20"), srcOf(new Map([["2026-07", got]]), live));
    expect(m.figures.sum.profit).toBe(o.figures.sum.profit);
  });

  it("its marks open too: the payment and objection marks it was saved with are ignored", () => {
    expect(cleanMarks({ h: 9, r: 4, p: 3, e: 2, o: 1, u: [4], a: [1] })).toEqual({ h: 9, r: 4, u: [4] });
    expect(cleanMarks({ h: 1 })).toBeNull();
  });
});
