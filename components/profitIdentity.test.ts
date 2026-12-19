/* The one profit identity (owner, 19 Dec 2026, R13/R14): profit = net sales after refunds − total costs, where total costs
   are exactly the cost rows shown (cost of goods less the goods coming back, Bastah's commission as the Commission row
   dates it, free delivery he paid for, the sales tax due), on every Summary, every Sales file row and its Total; and
   closed periods never change (R15). Orders go through the real pipeline: their status history → factsOf → JSON →
   serverRows, as GET /api/orders sends them. */
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => true, merchantCall: async () => null }));

import { factsOf, storePayment, type HistoryRow, type RefundRow } from "./orderHistory";
import { cleanFacts, type OrderFacts } from "./orderFacts";
import { serverRows } from "./useStoreOrders";
import {
  customersReport,
  orderAt,
  ordersReport,
  orderVat,
  paymentsReport,
  periodSpans,
  salesFigures,
  salesSeries,
  saleEntries,
  toFils,
  type CountedOrder,
  type Period,
  type Span,
} from "./storeNumbers";
import { commissionIn, profitIn, promotionName, promotionNames, summaryFigures, FREE_DELIVERY_WORDS, type OrderCommission } from "./sectionNumbers";
import { buildFile, FILES, type ReportOrder } from "./reportColumns";
import { activityData } from "./ReportsActivity";
import { jordanDayNumber, jordanDayStart } from "./jordanTime";
import { cleanOrder, FREE_DELIVERY_OFFER } from "./records";
import { discountWords } from "./discountsContent";
import * as storeNumbers from "./storeNumbers";

const RATE = 500;
const NOW = new Date("2027-01-20T12:00:00+03:00");
const t = (d: string, hm = "12:00") => new Date(`${d}T${hm}:00+03:00`).getTime();
const st = (from: string | null, to: string, at: number): HistoryRow => ({ field: "status", from, to, at });
const pay = (from: string, to: string, at: number): HistoryRow => ({ field: "payment", from, to, at });
const NOV: Period = { kind: "month", year: 2026, month: 11 };
const DEC: Period = { kind: "month", year: 2026, month: 12 };
const JAN: Period = { kind: "month", year: 2027, month: 1 };
const BOTH: Period = { kind: "custom", from: "2026-11-01", to: "2026-12-31" };
const sp = (p: Period) => periodSpans(p, NOW).span;
const F = (n: number) => Math.round(n * 1000);

afterEach(() => vi.useRealTimers());

/* a store order through the real pipeline: server facts from its history, JSON, serverRows */
function storeOrder(row: Record<string, unknown>, history: HistoryRow[], refunds: RefundRow[] = [], extraFacts: Partial<OrderFacts> = {}): ReportOrder[] {
  const o = row as { status: string; pay: string; payment: string; created: number };
  const facts = { ...factsOf({ status: o.status as never, channel: 1, pay: o.pay as never, payment: o.payment as never, created: o.created }, history, refunds, true), ...extraFacts };
  const wire = JSON.parse(JSON.stringify([{ serverId: String(row.id), customer: "C", phone: "0790000000", fulfil: "delivery", commissionBp: RATE, delivery: 0, ...row, facts }]));
  return serverRows(wire) as unknown as ReportOrder[];
}
const input = (orders: ReportOrder[], now = NOW) => ({ lang: "en" as const, orders, products: [], visits: null, carts: null, statement: null, rateBp: RATE, now });
const show = (s: ReturnType<typeof summaryFigures>) => ({
  net: F(s.figures.net),
  cogs: F(s.cogs),
  com: F(s.commission.fee),
  free: F(s.freeDelivery),
  vat: s.vat === null ? null : F(s.vat),
  costs: F(s.costs),
  profit: F(s.profit),
  refunds: F(s.refunds.net),
  after: F(s.afterRefunds),
  unknown: F(s.unknownCost),
});
/* the identity, to the fils (R13 + R23): net sales after refunds − sales with unknown cost − total costs = profit */
const adds = (s: ReturnType<typeof summaryFigures>) => expect(F(s.afterRefunds) - F(s.unknownCost) - F(s.costs)).toBe(F(s.profit));
const oud = [{ id: 1, name: "Oud", qty: 1, price: 100, cost: 60 }];
/* a day row's cells (in fils) under the columns named, in that order (a file writes its columns in its own order) */
const fileCells = (rows: string[][], day: string, names: string[]) => {
  const row = rows.find((r) => r[0].startsWith(day)) as string[];
  return names.map((n) => F(Number(row[rows[0].findIndex((h) => h.startsWith(n))])));
};

describe("Bastah's commission in profit is the Commission row's own (findings 5, 10, 11, 15, 21, 30, 31, 38, 46)", () => {
  it("CliQ paid 28 Nov, delivered 3 Dec: November keeps the whole margin, December the commission; each month adds up", () => {
    const orders = storeOrder({ id: 1, total: 100, status: "delivered", items: oud, pay: "cliq", payment: "paid", created: t("2026-11-20"), doneAt: t("2026-12-03"), commissionAt: t("2026-12-03") }, [
      st(null, "pending", t("2026-11-20")),
      pay("test", "paid", t("2026-11-28")),
      st("pending", "delivered", t("2026-12-03")),
    ]);
    const n = summaryFigures(orders, [], sp(NOV), RATE);
    const d = summaryFigures(orders, [], sp(DEC), RATE);
    expect(show(n)).toMatchObject({ net: 100_000, cogs: 60_000, com: 0, costs: 60_000, profit: 40_000 });
    expect(show(d)).toMatchObject({ net: 0, com: 5_000, costs: 5_000, profit: -5_000 });
    adds(n);
    adds(d);
    /* the Sales file's day rows add up across too */
    const b = buildFile(0, ["day", "afterRefunds", "costs", "commission", "cogs", "profit"], { kind: "custom", from: "2026-11-27", to: "2026-12-04" }, input(orders));
    const cols = ["Net sales after refunds", "Total costs", "Bastah commission", "Cost of goods", "Profit"];
    expect(fileCells(b.rows, "28 November", cols)).toEqual([100_000, 60_000, 0, 60_000, 40_000]);
    expect(fileCells(b.rows, "3 December", cols)).toEqual([0, 5_000, 5_000, 0, -5_000]);
    expect(fileCells(b.rows, "Total", cols)).toEqual([100_000, 65_000, 5_000, 60_000, 35_000]);
  });

  it("card paid then cancelled before delivery: never owed, so no commission in profit, ever", () => {
    const orders = storeOrder({ id: 2, total: 100, status: "cancelled", items: oud, pay: "card", payment: "paid", created: t("2026-12-01") }, [
      st(null, "pending", t("2026-12-01")),
      pay("test", "paid", t("2026-12-10")),
      st("pending", "cancelled", t("2026-12-12")),
    ]);
    const all = { from: t("2025-01-01", "00:00"), to: t("2028-01-01", "00:00") };
    expect(commissionIn(orders, all, RATE, "sold").fee).toBe(0);
    const d = summaryFigures(orders, [], sp(DEC), RATE);
    /* sold on 10 Dec (100 − 60), cancelled on 12 Dec (the sale given back, the goods back): 0, no commission lost */
    expect(show(d)).toMatchObject({ net: 100_000, refunds: 100_000, after: 0, com: 0, cogs: 0, costs: 0, profit: 0 });
    adds(d);
    const b = buildFile(0, ["day", "net", "commission", "cogs", "profit"], DEC, input(orders));
    const cols = ["Net sales", "Bastah commission", "Cost of goods", "Profit"];
    expect(fileCells(b.rows, "10 December", cols)).toEqual([100_000, 0, 60_000, 40_000]);
    expect(fileCells(b.rows, "12 December", cols)).toEqual([0, 0, -60_000, -40_000]);
  });

  it("an objection answer and a refund are treated alike in profit and costs (finding 14)", () => {
    const refunded = storeOrder({ id: 3, total: 100, status: "refunded", items: oud, pay: "cash", payment: "test", created: t("2026-11-09") }, [
      st(null, "pending", t("2026-11-09")),
      st("pending", "delivered", t("2026-11-10")),
      st("delivered", "refunded", t("2026-12-05")),
    ], [{ amount: 100, at: t("2026-12-05"), undoneAt: null }]);
    const d = summaryFigures(refunded, [], sp(DEC), RATE);
    /* December: the refund takes the margin off (−100 + 60 goods back) and gives the commission back (+5) */
    expect(show(d)).toMatchObject({ net: 0, refunds: 100_000, after: -100_000, cogs: -60_000, com: -5_000, costs: -65_000, profit: -35_000 });
    adds(d);
    /* November and December together: a refunded sale makes nothing */
    const both = summaryFigures(refunded, [], sp(BOTH), RATE);
    expect(show(both)).toMatchObject({ after: 0, com: 0, cogs: 0, costs: 0, profit: 0 });
    adds(both);
  });
});

describe("Sales tax (R14, findings 17, 26)", () => {
  const taxed = (status: string, history: HistoryRow[], refunds: RefundRow[] = []) =>
    storeOrder({ id: 4, total: 116, status, items: [{ id: 1, name: "Oud", qty: 1, price: 116, cost: 60, vatBp: 1600 }], pay: "cash", payment: "test", created: t("2026-11-19") }, history, refunds);
  it("profit is net of the tax inside the prices; the tax is a cost row", () => {
    const o = taxed("delivered", [st(null, "pending", t("2026-11-19")), st("pending", "delivered", t("2026-11-20"))]);
    expect(orderVat(o[0])).toBe(16_000);
    const n = summaryFigures(o, [], sp(NOV), RATE);
    /* 116 − 60 cost − 5.000 commission (5% of 100? no: of the net 116 = 5.800) − 16 tax */
    expect(show(n)).toMatchObject({ net: 116_000, vat: 16_000, com: 5_800, costs: 81_800, profit: 34_200 });
    adds(n);
  });
  it("a refund in a later month gives the tax back there; November stays", () => {
    const o = taxed("refunded", [st(null, "pending", t("2026-11-19")), st("pending", "delivered", t("2026-11-20")), st("delivered", "refunded", t("2026-12-05"))], [
      { amount: 116, at: t("2026-12-05"), undoneAt: null },
    ]);
    expect(show(summaryFigures(o, [], sp(NOV), RATE))).toMatchObject({ vat: 16_000 });
    const d = summaryFigures(o, [], sp(DEC), RATE);
    expect(show(d)).toMatchObject({ vat: -16_000, refunds: 116_000 });
    expect(F(d.vatRefunds)).toBe(16_000);
    adds(d);
    const b = buildFile(0, ["day", "vat", "vatRefunds", "vatDue"], BOTH, input(o));
    const cols = ["VAT (", "VAT on refunds", "Sales tax due"];
    expect(fileCells(b.rows, "20 November", cols)).toEqual([16_000, 0, 16_000]);
    expect(fileCells(b.rows, "5 December", cols)).toEqual([0, 16_000, -16_000]);
    expect(fileCells(b.rows, "Total", cols)).toEqual([16_000, 16_000, 0]);
    expect(b.rows[0]).toContain("Sales tax due (all orders) (JOD)");
    expect(buildFile(0, ["day", "vatDue"], BOTH, { ...input(o), lang: "ar" }).rows[0][1]).toContain("ضريبة المبيعات المستحقة");
  });
  it("the one switch is gone: delivery has no tax, in one function", () => {
    expect("DELIVERY_HAS_VAT" in storeNumbers).toBe(false);
    expect(orderVat({ total: 13, delivery: 3, items: [{ name: "A", qty: 1, price: 10, vatBp: 1600 }] })).toBe(1_379);
  });
});

describe("Free delivery he paid for (findings 4, 18, 19)", () => {
  const free = { waived: { fee: 3, exact: true } };
  const base = { items: [{ id: 1, name: "Oud", qty: 2, price: 10, cost: 5 }], total: 20, shipBy: "dukkan" };
  it("a sale cancelled before it went out costs no free delivery; one refunded after it went out keeps it", () => {
    const cancelledEarly = storeOrder({ id: 4101, ...base, status: "cancelled", pay: "cliq", payment: "paid", created: t("2026-12-01") }, [
      st(null, "pending", t("2026-12-01")),
      pay("test", "paid", t("2026-12-01", "13:00")),
      st("pending", "cancelled", t("2026-12-02")),
    ], [], free);
    const refundedLate = storeOrder({ id: 4102, ...base, status: "refunded", pay: "cash", payment: "test", created: t("2026-12-01") }, [
      st(null, "pending", t("2026-12-01")),
      st("pending", "shipping", t("2026-12-02")),
      st("shipping", "delivered", t("2026-12-03")),
      st("delivered", "refunded", t("2026-12-05")),
    ], [{ amount: 20, at: t("2026-12-05"), undoneAt: null }], free);
    const neverSold = storeOrder({ id: 4103, ...base, status: "refunded", pay: "cash", payment: "test", created: t("2026-12-01") }, [
      st(null, "pending", t("2026-12-01")),
      st("pending", "refunded", t("2026-12-07")),
    ], [], free);
    const pending = storeOrder({ id: 4104, ...base, status: "pending", pay: "cash", payment: "test", created: t("2026-12-01") }, [st(null, "pending", t("2026-12-01"))], [], free);
    const orders = [...cancelledEarly, ...refundedLate, ...neverSold, ...pending];
    const d = summaryFigures(orders, [], sp(DEC), RATE);
    expect(F(d.freeDelivery)).toBe(3_000);
    adds(d);
    /* November-style split: the cancelled sale's fee is on the sale day and given back on the cancel day */
    const b = buildFile(0, ["day", "freeDelivery"], DEC, input(orders));
    const cols = ["Free delivery"];
    expect(fileCells(b.rows, "1 December", cols)).toEqual([3_000]);
    expect(fileCells(b.rows, "2 December", cols)).toEqual([-3_000]);
    expect(fileCells(b.rows, "3 December", cols)).toEqual([3_000]);
    /* the Order lines file shows the same orders as the Summary counts */
    const l = buildFile(7, ["number", "freeDelivery"], DEC, input(orders));
    expect(l.rows.slice(1).map((r) => [r[0], r[1]])).toEqual([
      ["#4101", ""],
      ["#4102", "3.00"],
      ["#4103", ""],
      ["#4104", ""],
    ]);
  });
  it("a Profit with an estimated free delivery says so, without the Free delivery column", () => {
    const own = storeOrder({ id: 9, ...base, shipBy: "own", status: "delivered", pay: "cash", payment: "test", created: t("2026-12-08") }, [
      st(null, "pending", t("2026-12-08")),
      st("pending", "delivered", t("2026-12-08", "15:00")),
    ], [], { waived: { fee: 2.75, exact: false } });
    const b = buildFile(0, ["day", "net", "profit"], DEC, input(own));
    expect(b.rows[0][2]).toBe("Profit (estimated for your own courier) (JOD)");
    expect(buildFile(0, ["day", "profit"], DEC, { ...input(own), lang: "ar" }).rows[0][1]).toContain("تقديري");
    expect(summaryFigures(own, [], sp(DEC), RATE).estimated).toBe(true);
  });
});

describe("Closed periods counted as they stood at their end (R15: findings 24, 25, 39, 42, 45)", () => {
  /* placed 30 Nov, out for delivery that day, delivered 2 Dec */
  const history = [st(null, "pending", t("2026-11-30", "09:00")), st("pending", "shipping", t("2026-11-30", "15:00")), st("shipping", "delivered", t("2026-12-02"))];
  const row = { id: 7, total: 23, delivery: 3, items: [{ id: 1, name: "A", qty: 1, price: 20, cost: 5 }], pay: "cash", payment: "test", created: t("2026-11-30", "09:00") };
  const then = storeOrder({ ...row, status: "shipping" }, history.slice(0, 2));
  const now = storeOrder({ ...row, status: "delivered" }, history);
  it("November's Still to collect, Still on the way and the Orders counts are the same made on 30 Nov or later", () => {
    const nov = sp(NOV);
    expect(paymentsReport(now, nov).cash).toEqual(paymentsReport(then, nov).cash);
    expect(paymentsReport(now, nov).cash).toMatchObject({ count: 1, toCollect: 23 });
    expect(ordersReport(now, nov).byStatus).toEqual(ordersReport(then, nov).byStatus);
    expect(ordersReport(now, nov).byStatus.shipping).toBe(1);
    expect(salesFigures(now, [], nov).expected).toEqual({ orders: 1, sales: 20 });
    const ids = ["day", "onWayCount", "onWayAmount"];
    expect(buildFile(0, ids, NOV, input(now)).rows).toEqual(buildFile(0, ids, NOV, input(then, new Date(t("2026-11-30", "20:00")))).rows);
  });
  it("orderAt replays the status and payment; with nothing after the moment, the order as it is", () => {
    expect(orderAt(now[0], t("2026-12-01")).status).toBe("shipping");
    expect(orderAt(now[0], t("2026-11-30", "10:00")).status).toBe("pending");
    expect(orderAt(now[0], t("2026-12-05"))).toBe(now[0]);
  });
  it("a refund after the period never moves an order from Delivered to Refunded in it", () => {
    const h = [st(null, "pending", t("2026-11-20")), st("pending", "delivered", t("2026-11-22")), st("delivered", "refunded", t("2027-01-05"))];
    const o = storeOrder({ ...row, created: t("2026-11-20"), status: "refunded" }, h, [{ amount: 23, at: t("2027-01-05"), undoneAt: null }]);
    expect(ordersReport(o, sp(NOV)).byStatus).toMatchObject({ delivered: 1, refunded: 0 });
    const c = buildFile(2, ["customer", "lost"], NOV, input(o));
    expect(c.rows[1][1]).toBe("0");
  });
  it("a customer's last order date in a closed month is never after it", () => {
    const lina = (id: number, day: string, status = "delivered") =>
      storeOrder({ id, total: 10, items: [{ id: 1, name: "A", qty: 1, price: 10 }], pay: "cash", payment: "test", status, created: t(day), customer: "Lina", phone: "0791111111" }, [
        st(null, "pending", t(day)),
        st("pending", "delivered", t(day, "15:00")),
      ]);
    const orders = [...lina(1, "2026-11-10"), ...lina(2, "2026-12-05")];
    const b = buildFile(2, ["customer", "orders", "last"], NOV, input(orders));
    expect(b.rows[1]).toEqual(["Lina", "1", "10 Nov 2026"]);
  });
  it("an order sold then moved back to open is counted once in Payments (finding 45)", () => {
    const h = [st(null, "pending", t("2026-12-04")), st("pending", "delivered", t("2026-12-05")), st("delivered", "pending", t("2026-12-07"))];
    const o = storeOrder({ ...row, created: t("2026-12-04"), status: "pending" }, h);
    const p = paymentsReport(o, sp(DEC)).cash;
    expect(p).toMatchObject({ count: 1, received: 23, toCollect: 0, sum: 23 });
  });
});

describe("The activity card keeps a sale on its own day (findings 0, 32)", () => {
  it("refunded later: the card's day = the chart's = salesFigures over that day", () => {
    const o = storeOrder({ id: 1046, total: 52.5, delivery: 3, items: [{ id: 1, name: "A", qty: 1, price: 49.5 }], pay: "cash", payment: "test", status: "refunded", created: t("2026-12-09") }, [
      st(null, "pending", t("2026-12-09")),
      st("pending", "delivered", t("2026-12-10", "11:00")),
      st("delivered", "refunded", t("2026-12-15")),
    ], [{ amount: 52.5, at: t("2026-12-15"), undoneAt: null }]);
    const now = new Date(t("2026-12-19"));
    const a = activityData(o, null, null, now);
    const day = jordanDayNumber(t("2026-12-10"));
    const daySpan: Span = { from: jordanDayStart(2026, 12, 10), to: jordanDayStart(2026, 12, 11) };
    expect(a.days.sales.get(day)).toBe(49.5);
    expect(salesFigures(o, [], daySpan).net).toBe(49.5);
    expect(salesSeries(o, now, "daily").sales[9]).toBe(49.5);
  });
});

describe("A hand order moved past New while its facts are behind (finding 2)", () => {
  it("counts as a sale at once (a provisional move on the moment seen), until the facts catch up", () => {
    vi.useFakeTimers();
    vi.setSystemTime(t("2026-12-10", "10:00") + 5_000);
    const placed = t("2026-12-10", "10:00");
    const facts = cleanFacts(JSON.parse(JSON.stringify(factsOf({ status: "pending", channel: 0, pay: "cliq", created: placed }, [st(null, "pending", placed)], [], false)))) as OrderFacts;
    const o = { id: 1050, customer: "A", phone: "", total: 40, status: "processing", channel: 0, pay: "cliq", items: [{ name: "A", qty: 1, price: 40 }], created: placed, facts } as CountedOrder;
    const day: Span = { from: jordanDayStart(2026, 12, 10), to: jordanDayStart(2026, 12, 11) };
    expect(salesFigures([o], [], day)).toMatchObject({ net: 40, orders: 1 });
    expect(saleEntries(o)).toEqual([{ at: t("2026-12-10", "10:00") + 5_000, d: 1 }]);
    /* the facts caught up: the move from the history */
    const fresh = factsOf({ status: "processing", channel: 0, pay: "cliq", created: placed }, [st(null, "pending", placed), st("pending", "processing", t("2026-12-10", "10:00") + 2_000)], [], false);
    expect(saleEntries({ ...o, facts: fresh } as CountedOrder)).toEqual([{ at: t("2026-12-10", "10:00") + 2_000, d: 1 }]);
  });
});

describe("The older automatic free delivery offer has a name (finding 6)", () => {
  it("is «توصيل مجاني» / 'Free delivery' on the discount card and in the files, as the Discounts page names it", () => {
    const o = cleanOrder({ id: 4201, customer: "A", phone: "", total: 25, status: "delivered", channel: 1, created: t("2026-12-03"), discounts: [{ id: "free-delivery", code: "", name: "", dtype: "ship", amount: 3 }] });
    expect(o?.shipNames).toEqual([FREE_DELIVERY_OFFER]);
    expect(promotionNames(o as CountedOrder).map((n) => promotionName(n, "en"))).toEqual(["Free delivery"]);
    expect(promotionName(FREE_DELIVERY_OFFER, "ar")).toBe("توصيل مجاني");
    expect(FREE_DELIVERY_WORDS.en).toBe(discountWords.en.types.ship.t);
    expect(FREE_DELIVERY_WORDS.ar).toBe(discountWords.ar.types.ship.t);
  });
});

/* ============================== the property: random stores with history ============================== */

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
  items: { id: number; name: string; qty: number; price: number; cost?: number; vatBp?: number }[];
  total: number;
  delivery: number;
  waived?: { fee: number; exact: boolean };
  /* every change, in time order */
  events: { at: number; field: "status" | "payment"; to: string }[];
  answer?: { fee: number; at: number };
};

/** The order as it was known at `T`: its history, refunds and answer up to then (null: not placed yet) */
function knownAt(p: Plan, T: number): (CountedOrder & OrderCommission) | null {
  if (p.created >= T) return null;
  let status = "pending";
  let raw = "test";
  const rows: HistoryRow[] = [{ field: "status", from: null, to: "pending", at: p.created }];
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
  const facts = { ...factsOf({ ...now, created: p.created }, rows, refunds, p.store), ...(p.waived ? { waived: p.waived } : {}) };
  const clean = cleanFacts(JSON.parse(JSON.stringify(facts)));
  const answered = p.answer && p.answer.at < T ? p.answer : null;
  return {
    id: p.id,
    customer: `C${p.id % 37}`,
    phone: `07900${String(p.id % 37).padStart(5, "0")}`,
    total: p.total,
    delivery: p.delivery,
    items: p.items,
    created: p.created,
    ...now,
    ...(p.store ? { store: true as const, commissionBp: [100, 250, 500][p.id % 3], ...(answered ? { commission: answered.fee, commissionAnswered: true as const, commissionAnsweredAt: answered.at } : {}) } : {}),
    ...(clean ? { facts: clean } : {}),
  } as CountedOrder & OrderCommission;
}

function randomStore(seed: number, costed: number): Plan[] {
  const r = rng(seed);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const start = t("2026-09-01", "00:00");
  const end = t("2027-01-15", "00:00");
  const taxed = r() < 0.5;
  const plans: Plan[] = [];
  for (let i = 1; i <= 400; i++) {
    const store = r() < 0.75;
    const pay = (["cash", "cash", "cliq", "card"] as const)[int(0, 3)];
    const created = start + Math.floor(r() * (end - start - 20 * 86_400_000));
    const items = Array.from({ length: int(1, 3) }, (_, k) => {
      const price = int(500, 90_000) / 1000;
      return { id: k + 1, name: `P${k}`, qty: int(1, 4), price, ...(r() < costed ? { cost: int(0, price * 1000) / 1000 } : {}), ...(taxed ? { vatBp: [0, 400, 1600][int(0, 2)] } : {}) };
    });
    const gross = items.reduce((n, l) => n + Math.round(l.price * 1000) * l.qty, 0);
    const discount = r() < 0.3 ? int(0, Math.floor(gross / 3)) : 0;
    const delivery = r() < 0.4 ? 0 : int(1000, 5000);
    const waived = store && delivery === 0 && r() < 0.6 ? { fee: int(1500, 4000) / 1000, exact: r() < 0.6 } : undefined;
    /* a random walk through the statuses, each change some hours to days after the one before */
    const events: Plan["events"] = [];
    let at = created;
    let status = "pending";
    for (let k = int(0, 6); k > 0; k--) {
      at += int(1, 120) * 3_600_000;
      if (store && pay !== "cash" && r() < 0.25) {
        events.push({ at, field: "payment", to: r() < 0.8 ? "paid" : "unpaid" });
        continue;
      }
      const choices = (["processing", "shipping", "delivered", "delivered", "cancelled", "refunded", "pending"] as const).filter((s) => s !== status);
      const next = choices[int(0, choices.length - 1)];
      events.push({ at, field: "status", to: next });
      status = next;
    }
    const answer = store && r() < 0.1 ? { fee: r() < 0.5 ? 0 : int(0, 3000) / 1000, at: created + int(1, 60) * 86_400_000 } : undefined;
    plans.push({ id: i, store, pay, created, items, total: (gross - discount + delivery) / 1000, delivery: delivery / 1000, ...(waived ? { waived } : {}), events, ...(answer ? { answer } : {}) });
  }
  return plans;
}

const months: { y: number; m: number }[] = [
  { y: 2026, m: 9 },
  { y: 2026, m: 10 },
  { y: 2026, m: 11 },
  { y: 2026, m: 12 },
];
const monthSpan = ({ y, m }: { y: number; m: number }): Span => ({ from: jordanDayStart(y, m, 1), to: jordanDayStart(y, m + 1, 1) });
const ADDITIVE = ["net", "cogs", "com", "free", "costs", "profit", "refunds", "after", "unknown"] as const;

describe("property: random stores with history", () => {
  for (const seed of [11, 23, 47]) {
    it(`seed ${seed}: every month and range adds up (after refunds − unknown cost − total costs = profit), ranges are the sum of their months, a closed month never changes`, () => {
      /* some lines with no cost kept (R23): the identity holds with them too */
      const plans = randomStore(seed, seed === 11 ? 1 : 0.8);
      const END = t("2027-03-01", "00:00");
      vi.useFakeTimers();
      vi.setSystemTime(END);
      const all = plans.map((p) => knownAt(p, END)).filter((o): o is CountedOrder & OrderCommission => o !== null);
      const sums = Object.fromEntries(ADDITIVE.map((k) => [k, 0])) as Record<(typeof ADDITIVE)[number], number>;
      let vatSum = 0;
      for (const m of months) {
        const s = summaryFigures(all, [], monthSpan(m), RATE);
        adds(s);
        const v = show(s);
        for (const k of ADDITIVE) sums[k] += v[k];
        vatSum += v.vat ?? 0;
        /* the month made again from what was known at its end, and a little after: the same in every figure */
        const at = monthSpan(m).to;
        for (const T of [at, at + 9 * 86_400_000]) {
          vi.setSystemTime(T);
          const then = plans.map((p) => knownAt(p, T)).filter((o): o is CountedOrder & OrderCommission => o !== null);
          const s2 = summaryFigures(then, [], monthSpan(m), RATE);
          expect(show(s2)).toEqual(v);
          expect(F(s2.wallet.fee)).toBe(F(s.wallet.fee));
          expect(ordersReport(then, monthSpan(m))).toEqual(ordersReport(all, monthSpan(m)));
          expect(paymentsReport(then, monthSpan(m))).toEqual(paymentsReport(all, monthSpan(m)));
          expect(customersReport(then, monthSpan(m))).toEqual(customersReport(all, monthSpan(m)));
          expect(salesFigures(then, [], monthSpan(m))).toEqual(salesFigures(all, [], monthSpan(m)));
          vi.setSystemTime(END);
        }
      }
      /* the four months as one range = the sum of the months */
      const range = summaryFigures(all, [], { from: monthSpan(months[0]).from, to: monthSpan(months[3]).to }, RATE);
      adds(range);
      const rv = show(range);
      for (const k of ADDITIVE) expect(rv[k]).toBe(sums[k]);
      expect(rv.vat ?? 0).toBe(vatSum);
      /* the Sales file's rows and its Total add up the same way, and its Total = the Summary */
      const b = buildFile(0, ["day", "afterRefunds", "unknownCost", "costs", "profit"], { kind: "month", year: 2026, month: 11 }, input(all as ReportOrder[], new Date(END)));
      const cols = ["Net sales after refunds", "Sales with unknown cost", "Total costs", "Profit"];
      for (const row of b.rows.slice(1)) {
        const [after, unknown, costs, profit] = fileCells(b.rows, row[0], cols);
        expect(after - unknown - costs).toBe(profit);
      }
      const nov = show(summaryFigures(all, [], monthSpan({ y: 2026, m: 11 }), RATE));
      expect(fileCells(b.rows, "Total", cols)).toEqual([nov.after, nov.unknown, nov.costs, nov.profit]);
    });
  }

  it("orders with a cost not known are left out of the profit entirely, with all their later entries", () => {
    const plans = randomStore(99, 0.7);
    vi.useFakeTimers();
    vi.setSystemTime(t("2027-03-01", "00:00"));
    const all = plans.map((p) => knownAt(p, t("2027-03-01", "00:00"))).filter((o): o is CountedOrder & OrderCommission => o !== null);
    const costedOnly = all.filter((o) => (o.items ?? []).every((l) => l.cost !== undefined));
    expect(costedOnly.length).toBeLessThan(all.length);
    for (const m of months) {
      expect(profitIn(all, monthSpan(m), RATE).profit).toBe(profitIn(costedOnly, monthSpan(m), RATE).profit);
      /* and with every cost known the identity holds exactly */
      adds(summaryFigures(costedOnly, [], monthSpan(m), RATE));
    }
  });
});


/* ============================== R21 / R22: every file as it stood, rows adding up to the Total ============================== */

describe("as it stood at the period's end, in every file (R21, R22)", () => {
  /* the files with day rows or a Total, and Order lines and Customers (lists) */
  const TYPES = [0, 1, 7, 2, 5] as const;
  const every = (section: number) => FILES[section].columns.map((c: { id: string }) => c.id);
  const cellFils = (v: string) => Math.round(Number(v) * 1000);

  for (const seed of [5, 61]) {
    it(`seed ${seed}: every sum column's day cells add up to its Total, in every file and month`, () => {
      const plans = randomStore(seed, 0.8);
      const END = t("2027-03-01", "00:00");
      vi.useFakeTimers();
      vi.setSystemTime(END);
      const all = plans.map((p) => knownAt(p, END)).filter((o): o is CountedOrder & OrderCommission => o !== null) as ReportOrder[];
      for (const m of months)
        for (const section of [0, 1] as const) {
          const b = buildFile(section, every(section), { kind: "month", year: m.y, month: m.m }, input(all, new Date(END)));
          const head = b.rows[0];
          const total = b.rows[b.rows.length - 1];
          expect(total[0]).toBe("Total");
          FILES[section].columns.forEach((c: { sum?: boolean; kind: string }, i: number) => {
            if (!c.sum) return;
            const days = b.rows.slice(1, -1).reduce((n, r) => n + (c.kind === "money" ? cellFils(r[i]) : Number(r[i])), 0);
            expect([head[i], days]).toEqual([head[i], c.kind === "money" ? cellFils(total[i]) : Number(total[i])]);
          });
        }
    });

    it(`seed ${seed}: a closed month's files made again later are the same, cell for cell`, () => {
      const plans = randomStore(seed, 0.8);
      const END = t("2027-03-01", "00:00");
      vi.useFakeTimers();
      for (const m of months) {
        const at = monthSpan(m).to;
        const made = (T: number) => {
          vi.setSystemTime(T);
          const then = plans.map((p) => knownAt(p, T)).filter((o): o is CountedOrder & OrderCommission => o !== null) as ReportOrder[];
          return TYPES.map((s) => buildFile(s, every(s), { kind: "month", year: m.y, month: m.m }, input(then, new Date(T))).rows);
        };
        const first = made(at);
        expect(made(at + 20 * 86_400_000)).toEqual(first);
        expect(made(END)).toEqual(first);
      }
    });
  }

  it("a card order paid after its month ends leaves that month's order count unchanged on every screen and file (finding 0)", () => {
    const o = storeOrder({ id: 70, total: 30, status: "pending", pay: "card", payment: "paid", shipBy: "dukkan", created: t("2026-11-20") }, [st(null, "pending", t("2026-11-20")), pay("test", "paid", t("2026-12-10"))]);
    const nov = sp(NOV);
    expect(ordersReport(o, nov)).toMatchObject({ all: 0, test: 1 });
    expect(salesSeries(o, NOW, "monthly").orders[10]).toBe(0);
    expect(salesSeries(o, NOW, "monthly").orders[11]).toBe(0);
    expect(activityData(o, null, null, NOW, nov.to).days.orders.get(jordanDayNumber(t("2026-11-20"))) ?? 0).toBe(0);
    const b = buildFile(1, ["day", "placed", "store", "dukkan"], NOV, input(o));
    expect(b.rows[b.rows.length - 1]).toEqual(["Total", "0", "0", "0"]);
    /* December, the month it was paid in, is where it counts as a sale; the Orders count of December has no order placed */
    expect(ordersReport(o, sp(DEC)).all).toBe(0);
  });

  it("an order he added by hand, first saved a moment after its period ended, is counted as first saved, never as it is today (finding 20)", () => {
    /* created 30 Nov 23:59:59, its history (from the server's save) starts 1 Dec 00:00:01 */
    const created = t("2026-11-30", "23:59") + 59_000;
    const saved = t("2026-12-01", "00:00") + 1_000;
    const now = { status: "refunded" as const, channel: 0 as const, pay: "cash" as const };
    const facts = factsOf({ ...now, created }, [st(null, "pending", saved), st("pending", "processing", t("2026-12-03")), st("processing", "refunded", t("2026-12-20"))], [], false);
    const o = { id: 61, customer: "A", phone: "", total: 25, items: [], created, ...now, facts: cleanFacts(JSON.parse(JSON.stringify(facts))) } as unknown as CountedOrder;
    expect(orderAt(o, sp(NOV).to).status).toBe("pending");
    expect(ordersReport([o], sp(NOV)).byStatus).toMatchObject({ pending: 1, refunded: 0 });
    expect(paymentsReport([o], sp(NOV)).cash.toCollect).toBe(25);
  });

  it("Order lines of a closed month: status, paid, commission and dates as they stood at its end (findings 18, 28, 33)", () => {
    const o = storeOrder({ id: 80, total: 100, status: "refunded", items: oud, pay: "cash", payment: "paid", created: t("2026-11-10"), doneAt: t("2026-11-12"), commissionAt: t("2026-11-12") }, [
      st(null, "pending", t("2026-11-10")),
      st("pending", "delivered", t("2026-11-12")),
      st("delivered", "refunded", t("2026-12-05")),
    ], [{ amount: 100, at: t("2026-12-05"), undoneAt: null }]);
    const ids = ["number", "deliveredAt", "status", "paid", "commission", "paidAt", "refundedAt"];
    const later = buildFile(7, ids, NOV, input(o)).rows[1];
    expect(later).toEqual(["#80", "12 Nov 2026", "Delivered", "Paid", "5.00", "12 Nov 2026", ""]);
    /* December: refunded then, its commission given back (0 left) */
    expect(buildFile(7, ids, { kind: "custom", from: "2026-11-01", to: "2026-12-31" }, input(o)).rows[1]).toEqual(["#80", "12 Nov 2026", "Refunded", "", "0.00", "", "5 Dec 2026"]);
  });
});

describe("rates from whole numbers (finding 44)", () => {
  it("an exact half goes away from 0", () => {
    expect(storeNumbers.ratePercent(201, 400)).toBe(50.3);
    expect(storeNumbers.ratePercent(1, 8)).toBe(12.5);
    expect(storeNumbers.ratePercent(0, 0)).toBe(0);
    const orders = Array.from({ length: 400 }, (_, i) => cleanOrder({ id: i + 1, customer: "A", phone: "", total: 1, status: i < 201 ? "cancelled" : "pending", channel: 0, created: t("2026-11-05") }) as CountedOrder);
    expect(ordersReport(orders, sp(NOV)).cancelRate).toBe(50.3);
  });
});
