/* The money rules settled on 19 Dec 2026 (refunds on their own day, every money figure by the day of the sale, profit of
   the orders whose every cost is known, VAT once per rate per order, no silent cut of long periods, free delivery with
   his own courier marked as an estimate, preview orders with no commission), each with the case that showed it wrong.
   Every case failed before its fix. */
import { describe, expect, it, vi } from "vitest";

vi.mock("./merchantApi", () => ({ onServer: () => true, merchantCall: async () => null }));

import type { OrderItem } from "./records";
import type { OrderFacts } from "./orderFacts";
import { buildFile, type FileInput, type ReportOrder } from "./reportColumns";
import { reportCsv } from "./reportFiles";
import { cleanPeriod, orderVat, paymentsReport, percentChange, periodSpans, refundsIn, salesFigures, splitFils, type CountedOrder, type Period } from "./storeNumbers";
import { commissionIn, orderCommissionOf, promotionNames, summaryFigures } from "./sectionNumbers";
import { localRows } from "./useStoreOrders";
import { closeStatement } from "./commissionStatement";

const J = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
const NOW = new Date(J("2026-12-19", "15:00"));
const DEC: Period = { kind: "month", year: 2026, month: 12 };
const NOV: Period = { kind: "month", year: 2026, month: 11 };
const span = (p: Period) => periodSpans(p, NOW).span;
let id = 1;
const line = (price: number, qty = 1, extra: Partial<OrderItem> = {}): OrderItem => ({ id: 1, name: "P", qty, price, ...extra }) as OrderItem;
const order = (o: Partial<ReportOrder> & { facts?: OrderFacts }): ReportOrder =>
  ({ id: id++, customer: "A", phone: "0790000001", total: 10, status: "delivered", channel: 0, pay: "cash", created: J("2026-12-10"), items: [line(10)], delivery: 0, ...o }) as ReportOrder;
const input = (orders: ReportOrder[], extra: Partial<FileInput> = {}): FileInput =>
  ({ lang: "en", orders, products: [], visits: null, carts: null, statement: null, rateBp: 250, now: NOW, ...extra }) as FileInput;
const fils = (s: string) => Math.round(Number(s) * 1000);
const total = (rows: string[][]) => rows[rows.length - 1];
const at = (rows: string[][], name: string) => rows[0].findIndex((h) => h.startsWith(name));

describe("long periods: never cut (R6)", () => {
  const orders = [
    order({ items: [line(11.111)], total: 11.111, created: J("2025-01-10") }),
    order({ items: [line(22.222)], total: 22.222, created: J("2026-06-01") }),
    order({ items: [line(33.333)], total: 33.333, created: J("2026-12-10") }),
  ];
  const long = cleanPeriod({ kind: "custom", from: "2025-01-01", to: "2026-12-18" }) as Period;

  it("past 400 days: one row per month, said above the table; the Total is the whole period, as on the Reports page", () => {
    const b = buildFile(0, ["day", "sold", "net"], long, input(orders));
    expect(b.top[0]).toEqual(["Rows", "One row per month: the period is longer than 400 days"]);
    /* January 2025 to December 2026 */
    expect(b.rows.length - 2).toBe(24);
    expect(b.rows[1][0]).toBe("January 2025");
    expect(fils(total(b.rows)[2])).toBe(salesFigures(orders, [], span(long)).fils.net);
    expect(fils(total(b.rows)[2])).toBe(66_666);
    const o = buildFile(1, ["day", "placed", "sold"], long, input(orders));
    expect(total(o.rows)).toEqual(["Total", "3", "3"]);
  });

  it("a year keeps its day rows", () => {
    const y: Period = { kind: "custom", from: "2025-12-18", to: "2026-12-18" };
    const b = buildFile(0, ["day", "net"], y, input(orders));
    expect(b.rows.length - 2).toBe(366);
    expect(b.top).toEqual([]);
  });

  it("a year of 10,000 orders makes its Sales file in under a second (R12)", () => {
    const many: ReportOrder[] = [];
    for (let i = 0; i < 10_000; i++)
      many.push(order({ channel: (i % 2) as 0 | 1, items: [line(5 + (i % 17), 1 + (i % 3), { cost: 2, vatBp: 1600 })], total: (1 + (i % 3)) * (5 + (i % 17)), created: NOW.getTime() - (i % 360) * 86_400_000 - 3_600_000 }));
    /* warm up once, as the page does when it opens */
    buildFile(0, ["day", "net"], { kind: "last7" }, input(many.slice(0, 100)));
    const t0 = performance.now();
    buildFile(0, ["day", "sold", "gross", "net", "charged", "commission", "profit", "vat", "refundsCount"], { kind: "last365" }, input(many));
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

describe("every money figure by the day of the sale (R3)", () => {
  /* cash store order, products 40 + delivery 2.500, placed 30 Nov 20:00, delivered (a sale) 2 Dec */
  const o = order({ channel: 1, items: [line(40)], total: 42.5, delivery: 2.5, created: J("2026-11-30", "20:00"), facts: { soldAt: J("2026-12-02", "10:00") } });

  it("Payments 'Received' = the Sales file's Cash, in the month it became a sale", () => {
    for (const [p, want] of [[DEC, 42_500], [NOV, 0]] as const) {
      const s = buildFile(0, ["day", "charged", "cash"], p, input([o]));
      expect(fils(total(s.rows)[2])).toBe(want);
      expect(Math.round(paymentsReport([o], span(p)).cash.received * 1000)).toBe(want);
      const pf = buildFile(5, ["method", "received"], p, input([o]));
      const cash = pf.rows.find((r) => r[0] === "Cash on delivery");
      expect(cash ? fils(cash[1]) : 0).toBe(want);
    }
  });

  it("units sold and a customer's spend on the day of the sale, not the day placed", () => {
    const d = buildFile(1, ["day", "units"], DEC, input([o]));
    expect(total(d.rows)[1]).toBe("1");
    expect(total(buildFile(1, ["day", "units"], NOV, input([o])).rows)[1]).toBe("0");
    const c = buildFile(2, ["customer", "orders", "spent"], DEC, input([o]));
    expect(c.rows[1].slice(1)).toEqual(["1", "42.50"]);
    expect(buildFile(2, ["customer", "orders", "spent"], NOV, input([o])).rows.length).toBe(2);
  });

  it("the Customers file's average is net sales ÷ sold orders (R8): never the total with delivery, never a pending order", () => {
    const sold = order({ phone: "0791111111", items: [line(20)], total: 23, delivery: 3 });
    const pending = order({ phone: "0791111111", status: "pending", items: [line(20)], total: 23, delivery: 3 });
    const c = buildFile(2, ["customer", "orders", "spent", "average"], DEC, input([sold, pending]));
    expect(c.rows[1].slice(1)).toEqual(["1", "23.00", "20.00"]);
    expect(c.rows[0][3]).toBe("Average sold order (JOD)");
  });

  it("the Inventory file counts a product's deleted units on a row of its own", () => {
    const gone = order({ items: [line(5, 2, { id: 77, name: "Old candle" } as Partial<OrderItem>)], total: 10 });
    const b = buildFile(6, ["product", "units", "status"], DEC, input([gone]));
    const row = b.rows.find((r) => r[0] === "Old candle") as string[];
    expect(row[at(b.rows, "Units sold")]).toBe("2");
    expect(row[at(b.rows, "Status")]).toBe("No longer in your products");
  });
});

describe("refunds on their own day (R1)", () => {
  /* sold 25 Nov, refunded 5 Dec: November keeps its sale; December shows the refund */
  const refunded = order({ status: "refunded", items: [line(30)], total: 30, created: J("2026-11-25"), facts: { soldAt: J("2026-11-25"), moves: [{ at: J("2026-12-05"), on: false }] } });

  it("a refund in a later month never changes the month of the sale, and both months add up to the two", () => {
    expect(salesFigures([refunded], [], span(NOV)).fils.net).toBe(30_000);
    expect(salesFigures([refunded], [], span(DEC)).fils.net).toBe(0);
    expect(refundsIn([refunded], span(NOV)).count).toBe(0);
    expect(refundsIn([refunded], span(DEC))).toMatchObject({ count: 1, amount: 30, net: 30 });
    const sum = summaryFigures([refunded], [], span(DEC), 250);
    expect(sum.afterRefunds).toBe(-30);
  });

  it("an undone refund is put back on the day it was undone", () => {
    const undone = { ...refunded, status: "delivered" as const, facts: { soldAt: J("2026-11-25"), moves: [{ at: J("2026-12-05"), on: false }, { at: J("2027-01-03"), on: true }] } };
    const JAN = { from: span(DEC).to, to: J("2027-02-01", "00:00") };
    expect(refundsIn([undone], span(DEC)).count).toBe(1);
    expect(refundsIn([undone], JAN)).toMatchObject({ count: -1, amount: -30 });
    /* never sold twice: the sale stays on 25 Nov */
    expect(salesFigures([undone], [], JAN).orders).toBe(0);
  });

  it("the Payments file keeps the refund of an order with no way to pay recorded", () => {
    const none = order({ pay: undefined, status: "refunded", total: 10, created: J("2026-11-10"), facts: { refunds: [{ amount: 10, at: J("2026-12-05"), undoneAt: null, sold: true }], refundedAt: J("2026-12-05") } });
    const s = buildFile(0, ["day", "refundsAmount"], DEC, input([none]));
    const p = buildFile(5, ["method", "refunded"], DEC, input([none]));
    expect(total(s.rows)[1]).toBe("10.00");
    expect(p.rows.find((r) => r[0] === "Not recorded")?.[1]).toBe("10.00");
    expect(total(p.rows)[1]).toBe("10.00");
  });
});

describe("VAT: prices include it, once per rate per order (R5)", () => {
  const vatOf = (lines: OrderItem[], discount = 0) => {
    const gross = lines.reduce((n, l) => n + Math.round(l.price * 1000) * l.qty, 0);
    return orderVat({ items: lines, total: (gross - Math.round(discount * 1000)) / 1000, delivery: 0, discount } as CountedOrder);
  };
  it("three lines of 1.003 at 16% = one line of 3 × 1.003 = 0.415", () => {
    expect(vatOf([line(1.003, 1, { vatBp: 1600 }), line(1.003, 1, { vatBp: 1600 }), line(1.003, 1, { vatBp: 1600 })])).toBe(415);
    expect(vatOf([line(1.003, 3, { vatBp: 1600 })])).toBe(415);
  });
  it("3 × 1.000 less 0.010 off the order: 2.990 × 16/116 = 0.412", () => {
    expect(vatOf([line(1, 3, { vatBp: 1600 })], 0.01)).toBe(412);
  });
  it("a product's own discount on its lines only: 50% off A (11.600 at 16%), B 10.000 at 0%: VAT 0.800", () => {
    expect(vatOf([line(11.6, 1, { vatBp: 1600, off: 5.8 }), line(10, 1, { id: 2, vatBp: 0 })], 5.8)).toBe(800);
    /* the same discount on B: A keeps its whole 11.600, VAT 1.600 */
    expect(vatOf([line(11.6, 1, { vatBp: 1600 }), line(10, 1, { id: 2, vatBp: 0, off: 5.8 })], 5.8)).toBe(1600);
  });
  it("5 × 2.250 at 16% = 1.552, and mixed lines: 4 × 30.241 + 2 × 35.393 + 4 × 9.729 = 31.816", () => {
    expect(vatOf([line(2.25, 5, { vatBp: 1600 })])).toBe(1552);
    expect(vatOf([line(30.241, 4, { vatBp: 1600 }), line(35.393, 2, { vatBp: 1600 }), line(9.729, 4, { vatBp: 1600 })])).toBe(31_816);
  });
  it("the shares always add up to the net exactly (largest remainder)", () => {
    expect(splitFils(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(splitFils(-10, [1, 1, 1])).toEqual([-4, -3, -3]);
    expect(splitFils(5, [0, 0])).toEqual([3, 2]);
  });
  it("the Sales file's VAT and Profit totals are the sum of their days, = the Summary, with 0 on a quiet day", () => {
    const orders = [
      order({ items: [line(11.6, 1, { vatBp: 1600, cost: 5 })], total: 11.6, created: J("2026-12-03") }),
      order({ items: [line(23.2, 1, { vatBp: 1600 })], total: 23.2, created: J("2026-12-07") }),
    ];
    const p: Period = { kind: "custom", from: "2026-12-01", to: "2026-12-18" };
    const b = buildFile(0, ["day", "net", "vat", "profit", "unknownCost"], p, input(orders));
    const quiet = b.rows.find((r) => r[0] === "4 December 2026") as string[];
    const cell = (r: string[], name: string) => r[at(b.rows, name)];
    expect([cell(quiet, "VAT"), cell(quiet, "Profit"), cell(quiet, "Sales with unknown cost")]).toEqual(["0.00", "0.00", "0.00"]);
    /* the profit of the costed order: 11.600 − 5.000 cost − 1.600 sales tax due (R14: not his money) = 5.000 */
    expect([cell(total(b.rows), "VAT"), cell(total(b.rows), "Profit"), cell(total(b.rows), "Sales with unknown cost")]).toEqual(["4.80", "5.00", "23.20"]);
    const sum = summaryFigures(orders, [], span(p as Period), 250);
    expect(sum.profit).toBe(5);
    expect(sum.figures.vat).toBe(4.8);
  });
});

describe("free delivery he pays for (R7)", () => {
  it("with his own courier it is an estimate in the files, in its column's name and its cell, in Arabic too", () => {
    const own = order({ channel: 1, shipBy: "own", facts: { waived: { fee: 2, exact: false } } });
    const s = buildFile(0, ["day", "freeDelivery"], DEC, input([own]));
    expect(s.rows[0][1]).toBe("Free delivery you paid for (all orders) (estimated for your own courier) (JOD)");
    expect(buildFile(0, ["day", "freeDelivery"], DEC, input([own], { lang: "ar" })).rows[0][1]).toContain("تقديري");
    const l = buildFile(7, ["number", "freeDelivery"], DEC, input([own]));
    expect(l.rows[0][1]).toContain("estimated");
    expect(l.rows[1][1]).toContain("(estimated)");
  });
  it("Bastah Ship's exact fee is not marked", () => {
    const ship = order({ channel: 1, shipBy: "dukkan", facts: { waived: { fee: 2, exact: true } } });
    expect(buildFile(0, ["day", "freeDelivery"], DEC, input([ship])).rows[0][1]).toBe("Free delivery you paid for (all orders) (JOD)");
  });
  it("only on orders that count: never on a cancelled or test order", () => {
    const cancelled = order({ channel: 1, status: "cancelled", facts: { waived: { fee: 2, exact: true } } });
    const test = order({ channel: 1, pay: "cliq", payment: "test", status: "pending", facts: { waived: { fee: 2, exact: true } } });
    const l = buildFile(7, ["number", "freeDelivery"], DEC, input([cancelled, test]));
    expect(l.rows.slice(1).map((r) => r[1])).toEqual(["", ""]);
  });
  it("free delivery offers are discounts on the discount card and in the files", () => {
    expect(promotionNames({ discountNames: ["SAVE4"], shipNames: ["FREESHIP"] })).toEqual(["SAVE4", "FREESHIP"]);
    expect(promotionNames({ shipNames: ["Free over 50"] })).toEqual(["Free over 50"]);
  });
});

describe("orders from his own store preview: no Bastah commission (R2)", () => {
  const facts = new Map<number, OrderFacts>([[501, { soldAt: J("2026-12-02") }]]);
  const preview = { id: 501, customer: "Me", phone: "", total: 50, status: "delivered", channel: 1, pay: "cash", items: [line(50)], created: J("2026-11-30") } as CountedOrder;

  it("its facts are kept, so it is dated by its sale day", () => {
    const [row] = localRows([preview], facts, false);
    expect(row.facts?.soldAt).toBe(J("2026-12-02"));
    expect(salesFigures([row], [], span(DEC)).orders).toBe(1);
  });
  it("it owes no commission, as in the Wallet; the tour's made-up store orders still do", () => {
    const [row] = localRows([preview], facts, false);
    expect(orderCommissionOf(row, 250)).toBeNull();
    expect(commissionIn([row], span(DEC), 250, "sold").fee).toBe(0);
    const [tour] = localRows([preview], facts, true);
    expect(commissionIn([tour], span(DEC), 250, "sold").fee).toBe(1.25);
  });
});

describe("small rules", () => {
  it("percentChange works on whole fils and rounds a fall like a rise; whole percents round once", () => {
    expect(percentChange(98.75, 100)).toBe(-1.3);
    expect(percentChange(101.25, 100)).toBe(1.3);
    expect(percentChange(100.35, 100)).toBe(0.4);
    /* 2.45% is 2% (never 2.5 then 3) */
    expect(percentChange(102.45, 100, 0)).toBe(2);
    expect(percentChange(97.55, 100, 0)).toBe(-2);
    expect(percentChange(5, 0)).toBeNull();
  });
  it("the statement's CSV writes a negative balance as a number, its currency in the label (R10)", async () => {
    const st = closeStatement({ from: "2026-12-01", to: "2026-12-18", asOf: J("2026-12-18"), openingFils: 0, closingFils: -5000, orders: [], payments: [{ day: "2026-12-05", amount: 5, method: "cliq", reference: "" }] });
    const b = buildFile(8, ["number", "fee"], { kind: "custom", from: "2026-12-01", to: "2026-12-18" }, input([], { statement: st }));
    const csv = reportCsv({ meta: [], rows: b.rows, top: b.top, bottom: b.bottom, more: b.more } as never);
    expect(csv).toContain("Closing balance (JOD),-5.00");
    expect(csv).not.toContain("'-");
  });
});
