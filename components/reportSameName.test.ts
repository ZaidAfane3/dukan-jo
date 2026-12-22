/* A deleted product and a new one with its name are two products in every report (storeNumbers.ts productFinder), also in
   a quarter's Inventory file added up from its months; and a percentage is rounded once, from the exact counts. */
import { describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => false, merchantCall: async () => null }));

import { sharePct } from "./campaignFunnel";
import { CLOSED_CARTS_NOTE, closeMonth, monthSpan, pageFigures, periodFile, type ClosedMonthData, type MonthSource } from "./closedMonths";
import { cleanProduct, type Product } from "./records";
import type { ReportOrder } from "./reportColumns";
import { productFinder, rateChange, ratePercent, wholePercent, type Period } from "./storeNumbers";

const t = (d: string) => new Date(`${d}T12:00:00+03:00`).getTime();
const product = (id: number, category: string, brand: string, extra: Record<string, unknown> = {}) =>
  ({ ...cleanProduct({ id, name: "شال", price: 10, quantity: 7, cost: 4, categories: [category], brand }), ...extra }) as Product;
const OLD = product(5, "قديم", "OLD");
const NEW = product(60, "جديد", "NEW");
let no = 0;
const order = (pid: number | undefined, qty: number, created: number) =>
  ({ id: ++no, customer: "A", phone: "0790000001", total: 10 * qty, status: "delivered", channel: 0, pay: "cash", created, items: [{ ...(pid ? { id: pid } : {}), name: "شال", price: 10, qty, cost: 4 }] }) as unknown as ReportOrder;

describe("a new product with a deleted one's name", () => {
  const span = { from: t("2027-10-01"), to: t("2028-01-01") };

  it("does not take its sales in the categories and brands: 50 each, not 100", () => {
    const orders = [order(60, 5, t("2027-12-20")), order(5, 5, t("2027-10-05"))];
    /* gone for good, or still in the bin */
    for (const products of [[NEW], [{ ...OLD, deletedAt: 1 } as Product, NEW]]) {
      const { x } = pageFigures(orders, products, span, null);
      expect(x.categories.map((r) => [r.key, r.amount]).sort()).toEqual([["", 50], ["جديد", 50]]);
      expect(x.brands).toEqual([{ key: "NEW", amount: 50, orders: 1 }]);
    }
  });

  it("a line saved without an id still goes by its name", () => {
    expect(productFinder([NEW])({ name: "شال" })?.id).toBe(60);
    expect(productFinder([NEW])({ id: 5, name: "شال" })).toBeUndefined();
    expect(productFinder([NEW])({ id: 60, name: "Old name" })?.id).toBe(60);
  });

  it("the quarter's Inventory file keeps 4 and 2 on two rows, as December's does", async () => {
    const now = t("2028-01-02");
    /* newest first, as the server reads them */
    const orders = [order(60, 4, t("2027-12-20")), order(5, 2, t("2027-12-03"))];
    const closed = new Map<string, ClosedMonthData>();
    for (const m of ["2027-11", "2027-12"])
      closed.set(m, closeMonth(m, { orders: orders.filter((o) => o.created < monthSpan(m).to), products: [NEW], visits: null, carts: null, cartsNote: CLOSED_CARTS_NOTE, now: monthSpan(m).to + 3_600_000 }, { hashKey: (k) => k }));
    const src: MonthSource = {
      closed: async (ms) => new Map(ms.filter((m) => closed.has(m)).map((m) => [m, closed.get(m) as ClosedMonthData])),
      live: async () => ({ orders, products: [NEW], visits: null, carts: null, now }),
      hashKey: (k) => k,
    };
    const units = async (p: Period) => {
      const { file } = await periodFile(p, 6, "en", now, src);
      return file.cells.map((r) => r[file.ids.indexOf("units")]);
    };
    expect(await units({ kind: "month", year: 2027, month: 12 })).toEqual([4, 2]);
    expect(await units({ kind: "quarter", year: 2027, quarter: 4 })).toEqual([4, 2]);
  });
});

describe("a percentage is rounded once", () => {
  it("5 of 11 (45.45%) is 45, and with the other 6 adds up to 100", () => {
    expect(ratePercent(5, 11)).toBe(45.5);
    expect(wholePercent(5, 11)).toBe(45);
    expect(wholePercent(5, 11) + wholePercent(6, 11)).toBe(100);
    expect(wholePercent(10, 23)).toBe(43);
    expect(wholePercent(0, 0)).toBe(0);
    expect(wholePercent(0, 5)).toBe(0);
  });

  it("an exact half goes up, never down from a binary fraction (57 of 200 is 28.5)", () => {
    expect(wholePercent(57, 200)).toBe(29);
    expect(sharePct(57, 200)).toBe(29);
    expect(sharePct(51, 1240)).toBe(4.1);
    expect(sharePct(0, 0)).toBe(0);
  });

  it("a rate's change is worked out on its counts, not on the rounded rates", () => {
    /* 1 of 700 (shown 0.1) to 2 of 700 (shown 0.3) */
    expect(rateChange(2, 700, 1, 700)).toBe(100);
    expect(rateChange(1, 700, 2, 700)).toBe(-50);
    expect(rateChange(3, 10, 0, 10)).toBeNull();
    expect(rateChange(0, 10, 0, 0)).toBe(0);
    expect(rateChange(0, 0, 1, 4)).toBe(-100);
    expect(rateChange(1, 4, 1, 4)).toBe(0);
  });
});
