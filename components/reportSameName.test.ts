/* A deleted product and a new one with its name are two products in every report (storeNumbers.ts productFinder), also in
   a quarter's Inventory file added up from its months; a renamed one is one product; and a percentage is rounded once, from the exact counts. */
import { describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => false, merchantCall: async () => null }));

import { sharePct } from "./campaignFunnel";
import { bestSellers, CLOSED_CARTS_NOTE, closeMonth, monthSpan, pageFigures, periodFigures, periodFile, type ClosedMonthData, type MonthSource } from "./closedMonths";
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

describe("a product renamed between two months of a quarter is one product", () => {
  const Q3: Period = { kind: "quarter", year: 2027, quarter: 3 };
  const now = t("2027-10-05");
  const named = (id: number, name: string) => ({ ...product(id, "c", ""), name }) as Product;
  const line = (id: number | undefined, name: string, qty: number, created: number) =>
    ({ id: ++no, customer: "A", phone: "0790000001", total: 10 * qty, status: "delivered", channel: 0, pay: "cash", created, items: [{ ...(id ? { id } : {}), name, price: 10, qty, cost: 4, size: "M" }] }) as unknown as ReportOrder;
  /* 'Cup' is 'Coffee cup' from 5 August; 'Trial' never sold and is gone from 10 August */
  const orders = [line(1, "Cup", 6, t("2027-07-10")), line(1, "Coffee cup", 7, t("2027-08-20")), line(2, "Plate", 9, t("2027-08-21"))];
  const LISTS: Record<string, Product[]> = {
    "2027-07": [named(1, "Cup"), named(2, "Plate"), named(3, "Trial")],
    "2027-08": [named(1, "Coffee cup"), named(2, "Plate")],
    "2027-09": [named(1, "Coffee cup"), named(2, "Plate")],
  };
  const source = (lists = LISTS, change = (d: ClosedMonthData) => d): MonthSource => {
    const closed = new Map(Object.entries(lists).map(([m, products]) => {
      const d = closeMonth(m, { orders: orders.filter((o) => o.created < monthSpan(m).to), products, visits: null, carts: null, cartsNote: CLOSED_CARTS_NOTE, now: monthSpan(m).to + 3_600_000 }, { hashKey: (k) => k });
      return [m, change(JSON.parse(JSON.stringify(d)))] as const;
    }));
    return { closed: async (ms) => new Map(ms.flatMap((m) => (closed.has(m) ? [[m, closed.get(m) as ClosedMonthData] as const] : []))), live: async () => ({ orders, products: lists["2027-09"], visits: null, carts: null, now }), hashKey: (k) => k };
  };
  const shown = async (src: MonthSource) => {
    const f = (await periodFigures(Q3, now, src)).figures;
    return { best: bestSellers(f), top: f.x.products.map((r) => [r.key, r.amount, r.orders]), options: f.x.options.map((r) => [r.name, r.size, r.amount, r.orders]) };
  };
  const file = async (src: MonthSource) => {
    const { file: f } = await periodFile(Q3, 6, "en", now, src);
    return f.cells.map((r) => [r[f.ids.indexOf("product")], r[f.ids.indexOf("units")]]);
  };
  const RIGHT = {
    best: [{ name: "Coffee cup", qty: 13 }, { name: "Plate", qty: 9 }],
    top: [["Coffee cup", 130, 13], ["Plate", 90, 9]],
    options: [["Coffee cup", "M", 130, 13], ["Plate", "M", 90, 9]],
  };

  it("best sellers, top products and options have it once, under its newest name, as the Inventory file does", async () => {
    expect(await shown(source())).toEqual(RIGHT);
    expect(await file(source())).toEqual([["Coffee cup", 13], ["Plate", 9]]);
  });

  it("deleted before the quarter ended, it is still one, and its row in the file has its newest name", async () => {
    const gone = source({ ...LISTS, "2027-09": [named(2, "Plate")] });
    expect(await shown(gone)).toEqual(RIGHT);
    expect(await file(gone)).toEqual([["Plate", 9], ["Coffee cup", 13]]);
  });

  it("the file has no row for a product that was deleted without ever selling", async () => {
    expect((await file(source())).map((r) => r[0])).not.toContain("Trial");
  });

  it("months closed before the ids were kept go by name: with each other, and with a later month's product of that name", async () => {
    const old = (d: ClosedMonthData) => {
      for (const list of [d.figures.x.products, d.figures.x.options]) for (const r of list) delete r.id;
      return d;
    };
    expect((await shown(source(LISTS, old))).best).toEqual([{ name: "Plate", qty: 9 }, { name: "Coffee cup", qty: 7 }, { name: "Cup", qty: 6 }]);
    /* only July is old, and August still says 'Cup' */
    const later = { ...LISTS, "2027-08": LISTS["2027-07"] };
    expect((await shown(source(later, (d) => (d.month === "2027-07" ? old(d) : d)))).best[0]).toEqual({ name: "Cup", qty: 13 });
  });

  it("two products of one name are one row on the page, and each keeps its own sales once renamed", async () => {
    const lists = { "2027-07": [named(1, "Cup"), named(2, "Cup")], "2027-08": [named(1, "Coffee cup"), named(2, "Plate")], "2027-09": [named(1, "Coffee cup"), named(2, "Plate")] };
    const f = pageFigures([...orders, line(2, "Cup", 1, t("2027-07-11"))], lists["2027-07"], monthSpan("2027-07"), null);
    expect(bestSellers(f)).toEqual([{ name: "Cup", qty: 7 }]);
    orders.push(line(2, "Cup", 1, t("2027-07-11")));
    expect((await shown(source(lists))).best).toEqual([{ name: "Coffee cup", qty: 13 }, { name: "Plate", qty: 10 }]);
    orders.pop();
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
