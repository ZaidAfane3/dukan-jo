/* A plan without «التكاليف والربح» / "Costs and profit" (components/plans.ts reportProfit): no file, picker, count or
   answer has a cost, unknown-cost or profit column (reportColumns.ts PROFIT_COLUMNS), and his saved choice stays. */
import { describe, expect, it, vi } from "vitest";

let answer: unknown = null;
vi.mock("./merchantApi", () => ({ onServer: () => true, merchantCall: async () => ({ status: 200, data: answer }) }));

import { pageFigures, withoutProfit } from "./closedMonths";
import { order, t } from "./closedMonthsFixtures";
import { cleanProduct, type Product } from "./records";
import { buildRaw, columnsOf, FILES, isProfitColumn, pickedColumns, PROFIT_COLUMNS, REPORT_TYPES, withoutProfitColumns, type ReportOrder } from "./reportColumns";
import { columnHelp } from "./reportColumnsContent";
import { reportCsv, reportTable, type ReportInputs, type SavedReport } from "./reportFiles";
import { groupOn, groupsOf, hiddenColumns, quickColumns, shownColumns, withGroup } from "./reportPicker";

const NOW = new Date("2026-12-19T12:00:00+03:00");
/* the cost, 12.347, and what comes of it (profit 17.653) are in no other figure */
const items = [{ id: 9, name: "Tea", qty: 1, price: 30, cost: 12.347 }];
const orders = [
  order(1, "cash", t("2026-12-02"), [{ at: t("2026-12-03"), to: "delivered" }], { items }),
  order(2, "cash", t("2026-12-04"), [{ at: t("2026-12-05"), to: "delivered" }, { at: t("2026-12-06"), to: "refunded" }], { items }),
  order(3, "cash", t("2026-12-07"), [{ at: t("2026-12-08"), to: "delivered" }], { items: [{ id: 9, name: "Tea", qty: 1, price: 30 }] }),
] as ReportOrder[];
const products = [cleanProduct({ id: 9, name: "Tea", price: 30, quantity: 7, cost: 12.347 })] as Product[];
const SECRET = /12\.347|17\.653|86\.429|Cost of goods|Cost unknown|Profit|Cost price|today's cost|every cost|unknown cost|التكلفة|تكلفة|الربح/;
const input = (lang: "ar" | "en", more: Partial<ReportInputs> = {}): ReportInputs => ({ lang, orders, products, visits: null, signedIn: false, storeName: "S", now: NOW, ...more });
const all = (s: number) => columnsOf(s).map((c) => c.id);
const report = (section: number, columns: string[] | undefined, period = false): SavedReport => ({ id: NOW.getTime(), name: "R", section, format: 0, range: period ? 3 : 2, ...(period ? { period: { kind: "month", year: 2026, month: 12 } as const } : {}), ...(columns ? { columns } : {}) });

describe("a plan without costs and profit", () => {
  it("the list has every column with a cost or a profit in it", () => {
    for (let s = 0; s < REPORT_TYPES; s++)
      for (const c of FILES[s].columns) if (/cost|profit|margin|cogs/i.test(`${c.id} ${c.en}`)) expect([s, c.id, isProfitColumn(s, c.id)]).toEqual([s, c.id, true]);
    for (const [s, ids] of Object.entries(PROFIT_COLUMNS)) for (const id of ids) expect(all(Number(s))).toContain(id);
  });

  it("no file of any type, language or period has them, even with every column asked for", async () => {
    for (const lang of ["ar", "en"] as const)
      for (let s = 0; s < REPORT_TYPES; s++)
        for (const period of [false, true]) {
          const csv = reportCsv((await reportTable(report(s, all(s), period), input(lang, { noProfit: true })))!);
          expect([lang, s, period, SECRET.exec(csv)?.[0]]).toEqual([lang, s, period, undefined]);
        }
    /* the same files on a plan that has them */
    expect(reportCsv((await reportTable(report(0, all(0)), input("en")))!)).toMatch(/17\.653/);
    expect(reportCsv((await reportTable(report(7, all(7)), input("en")))!)).toMatch(/12\.347/);
    expect(reportCsv((await reportTable(report(6, all(6)), input("en")))!)).toMatch(/86\.429/);
  });

  it("the server's file: cells and totals leave with their column, the others stay in place", () => {
    for (let s = 0; s < REPORT_TYPES; s++) {
      const f = buildRaw(s, { kind: "month", year: 2026, month: 12 }, { lang: "en", orders, products, visits: null, carts: null, now: NOW });
      const g = withoutProfitColumns(f);
      expect(g.ids).toEqual(f.ids.filter((id) => !isProfitColumn(s, id)));
      expect(g.head).toHaveLength(g.ids.length);
      const pick = (r: readonly unknown[]) => g.ids.map((id) => r[f.ids.indexOf(id)]);
      expect(g.cells).toEqual(f.cells.map(pick));
      expect(g.total).toEqual(f.total && pick(f.total));
      expect(JSON.stringify(g)).not.toMatch(SECRET);
    }
  });

  it("a stripped server file has no empty Profit column, also while the page doesn't know his plan", async () => {
    const raw = buildRaw(0, { kind: "month", year: 2026, month: 12 }, { lang: "en", orders, products, visits: null, carts: null, now: NOW });
    answer = { result: "ok", file: withoutProfitColumns(raw), months: [{ month: "2026-12", closedAt: null }], cutBefore: null };
    const got = await reportTable(report(0, ["day", "net", "profit"], true), input("en", { signedIn: true }));
    expect(got?.rows[0]).toEqual(["Day", "Net sales (products) (JOD)"]);
    answer = { result: "ok", file: raw, months: [{ month: "2026-12", closedAt: null }], cutBefore: null };
    expect((await reportTable(report(0, ["day", "profit"], true), input("en", { signedIn: true })))?.rows[0]).toHaveLength(2);
  });

  it("a report of hidden columns only gets the Quick look file; what he saved is untouched", async () => {
    for (const [s, ids] of [[0, ["day", "profit"]], [0, ["costs"]], [6, ["cost", "value"]], [7, ["cogs"]]] as const) {
      const saved = report(s, [...ids]);
      const got = await reportTable(saved, input("en", { noProfit: true }));
      expect(got?.rows[0]).toHaveLength(quickColumns(s, true).length);
      expect(got!.rows.length).toBeGreaterThan(1);
      expect(saved.columns).toEqual(ids);
    }
    const mine = pickedColumns(0, ["day", "net", "profit"]);
    expect(shownColumns(0, mine, true)).toEqual(["day", "net"]);
    expect(hiddenColumns(0, mine, true)).toEqual(["profit"]);
    expect(shownColumns(0, mine)).toEqual(mine);
    expect(hiddenColumns(0, mine)).toEqual([]);
  });

  it("the picker offers none, and its costs section still switches on and off", () => {
    for (let s = 0; s < REPORT_TYPES; s++) for (const g of groupsOf(s, true)) for (const id of g.ids) expect([id, isProfitColumn(s, id)]).toEqual([id, false]);
    expect(groupsOf(0, true).find((g) => g.key === "costs")?.ids).toEqual(["freeDelivery"]);
    expect(groupsOf(6, true).some((g) => g.key === "costs")).toBe(false);
    const on = withGroup(0, ["day", "net"], "costs", true, true)!;
    expect(on).toEqual(["day", "net", "freeDelivery"]);
    expect(groupOn(0, on, "costs", true)).toBe(true);
    expect(groupOn(0, on, "costs")).toBe(false);
    expect(quickColumns(0, true)).toEqual(["day", "sold", "net", "charged"]);
    expect(columnHelp(0, "freeDelivery", "en")).toBeTruthy();
  });

  it("the page's figures from the server carry no cost, unknown-cost or profit number anywhere", () => {
    const f = pageFigures(orders, products, { from: t("2026-12-01", "00:00"), to: t("2027-01-01", "00:00") }, null);
    expect(f.sum.profit).not.toBe(0);
    const found: string[] = [];
    const walk = (v: unknown, path: string) => {
      if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
      else if (/cogs|cost|profit/i.test(path) && v !== 0 && v !== false) found.push(path);
    };
    walk(withoutProfit(f), "f");
    expect(found).toEqual([]);
    expect(withoutProfit(f).sum.afterRefunds).toBe(f.sum.afterRefunds);
  });
});
