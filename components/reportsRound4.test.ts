/* Review round 4 (20 Dec 2026): a closed period never changes, whatever is picked or saved later, and every label says
   what its figure covers. Orders go through the real pipeline: status history → factsOf → JSON → serverRows /
   withHandFacts, as GET /api/orders sends them.
   - R30: a hand order first saved within its month keeps its own created time (money and status alike); one saved
     after its month ended counts in the open month (closed months, 20 Dec 2026)
   - orderAt with facts behind what the order is now (a change not saved yet) never reaches a closed period
   - R34: the Activity card judges each day at its own end, whatever period the page shows
   - R35: the Inventory file of an ended period reads the stock at its end in every stock column
   - Order lines «Paid or not» by the same rule as Payments and the Wallet (collectInPeriod)
   - R37: "estimated" only when the estimate is inside the figure; the profit note; cost labels "(all orders)";
     snapshot columns say "at the end of the period" */
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => true, merchantCall: async () => null }));

import { factsOf, type HistoryRow, type RefundRow } from "./orderHistory";
import { cleanFacts } from "./orderFacts";
import { serverRows, withHandFacts } from "./useStoreOrders";
import { orderAt, ordersReport, paymentsReport, periodSpans, salesFigures, type CountedOrder, type Period } from "./storeNumbers";
import { summaryFigures } from "./sectionNumbers";
import { buildFile, columnsOf, type ReportOrder } from "./reportColumns";
import { activityData } from "./ReportsActivity";
import { profitNoteOf } from "./ReportSections";
import { reportsCopy } from "./reportsContent";
import { jordanDayNumber } from "./jordanTime";
import { cleanOrder, cleanProduct, type Product } from "./records";

const RATE = 500;
const t = (d: string, hm = "12:00") => new Date(`${d}T${hm}:00+03:00`).getTime();
const st = (from: string | null, to: string, at: number): HistoryRow => ({ field: "status", from, to, at });
const pay = (from: string, to: string, at: number): HistoryRow => ({ field: "payment", from, to, at });
const NOV: Period = { kind: "month", year: 2026, month: 11 };
const DEC: Period = { kind: "month", year: 2026, month: 12 };
const F = (n: number) => Math.round(n * 1000);
afterEach(() => vi.useRealTimers());
const at = (now: number) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
};
const sp = (p: Period, now: number) => periodSpans(p, now).span;
const input = (orders: ReportOrder[], now: number, extra = {}) => ({ lang: "en" as const, orders, products: [] as Product[], visits: null, carts: null, statement: null, rateBp: RATE, now: new Date(now), ...extra });

/* an order he added by hand (channel 0): its server facts (factsOf, JSON) through withHandFacts; no history: none yet */
function hand(row: Record<string, unknown>, history: HistoryRow[] | null): ReportOrder[] {
  const o = cleanOrder({ customer: "A", phone: "", channel: 0, ...row }) as CountedOrder;
  if (!history) return [o] as ReportOrder[];
  const f = cleanFacts(JSON.parse(JSON.stringify(factsOf({ status: o.status, channel: 0, pay: o.pay, payment: o.payment, created: o.created }, history, [], false))));
  return withHandFacts([o], new Map([[o.id, f!]])) as unknown as ReportOrder[];
}
function store(row: Record<string, unknown>, history: HistoryRow[], refunds: RefundRow[] = [], extra: Record<string, unknown> = {}): ReportOrder[] {
  const o = row as { status: string; pay: string; payment: string; created: number };
  const facts = { ...factsOf({ status: o.status as never, channel: 1, pay: o.pay as never, payment: o.payment as never, created: o.created }, history, refunds, true), ...extra };
  return serverRows(JSON.parse(JSON.stringify([{ serverId: String(row.id), customer: "C", phone: "0790000000", fulfil: "delivery", commissionBp: RATE, delivery: 0, ...row, facts }]))) as unknown as ReportOrder[];
}

describe("a hand order first saved after its month ended counts in the open month (closed months, owner 20 Dec 2026; was R30)", () => {
  const row = { id: 2001, total: 40, status: "processing", pay: "cash", created: t("2026-11-30", "20:00"), items: [{ id: 1, name: "Oud", qty: 1, price: 40, cost: 25 }] };
  it("saved on 1 Dec: December gains it (money, status cells and Payments), November never does", () => {
    const n2 = t("2026-12-10");
    at(n2);
    /* the save lands 1 Dec 09:00: the only history row is null → processing then */
    const after = hand(row, [st(null, "processing", t("2026-12-01", "09:00"))]);
    const nov = summaryFigures(after, [], sp(NOV, n2), RATE);
    const dec = summaryFigures(after, [], sp(DEC, n2), RATE);
    expect([nov.figures.net, nov.figures.orders, nov.profit]).toEqual([0, 0, 0]);
    expect([dec.figures.net, dec.figures.orders, dec.profit]).toEqual([40, 1, 15]);
    expect(ordersReport(after, sp(NOV, n2)).all).toBe(0);
    expect(ordersReport(after, sp(DEC, n2)).all).toBe(1);
    expect(buildFile(7, ["number", "status", "paid"], DEC, input(after, n2)).rows[1]).toEqual(["#2001", "Preparing", "Paid"]);
    expect(buildFile(7, ["number"], NOV, input(after, n2)).rows[1][0]).toBe("No data in this period");
    expect(paymentsReport(after, sp(DEC, n2)).cash.received).toBe(40);
    expect(paymentsReport(after, sp(NOV, n2)).cash.received).toBe(0);
  });
  it("saved within its own month: it keeps its own created time (R30 still holds there)", () => {
    const f = factsOf({ status: "cancelled", channel: 0, pay: "cash", created: t("2026-11-28", "20:00") }, [st(null, "processing", t("2026-11-29", "09:00")), st("processing", "cancelled", t("2026-12-05"))], [], false);
    expect(f.soldAt).toBe(t("2026-11-28", "20:00"));
    expect(f.steps?.map((s) => s.at)).toEqual([t("2026-11-28", "20:00"), t("2026-12-05")]);
    expect(f.moves).toEqual([{ at: t("2026-12-05"), on: false }]);
  });
  it("saved after its month ended: its moves keep their server times, the first one included", () => {
    const f = factsOf({ status: "cancelled", channel: 0, pay: "cash", created: t("2026-11-30", "20:00") }, [st(null, "processing", t("2026-12-01", "09:00")), st("processing", "cancelled", t("2026-12-05"))], [], false);
    expect(f.soldAt).toBe(t("2026-12-01", "09:00"));
    expect(f.steps?.map((s) => s.at)).toEqual([t("2026-12-01", "09:00"), t("2026-12-05")]);
  });
});

describe("a change he made that is not saved yet never reaches a closed period (finding 4)", () => {
  it("November reads #61 as it stood, New and to collect, while its facts are behind", () => {
    const now = t("2026-12-19");
    at(now);
    const row = { id: 61, total: 25, pay: "cash", created: t("2026-11-20", "10:00") };
    const hist = [st(null, "pending", t("2026-11-20", "10:00") + 500)];
    const look = (o: ReportOrder[]) => ({
      by: ordersReport(o, sp(NOV, now)).byStatus,
      col: paymentsReport(o, sp(NOV, now)).cash.toCollect,
      sold: salesFigures(o, [], sp(NOV, now)).orders,
      line: buildFile(7, ["number", "status", "paid"], NOV, input(o, now)).rows[1],
    });
    const fresh = look(hand({ ...row, status: "pending" }, hist));
    const stale = look(hand({ ...row, status: "processing" }, hist));
    expect(stale).toEqual(fresh);
    expect(stale.col).toBe(25);
    expect(stale.line).toEqual(["#61", "New", "To collect"]);
    /* the period still open reads it as it is now */
    const o = hand({ ...row, status: "processing" }, hist)[0];
    expect(orderAt(o, now + 60_000).status).toBe("processing");
    expect(orderAt(o, sp(NOV, now).to).status).toBe("pending");
  });
});

describe("the Activity card judges each day at its own end, whatever period is picked (R34, finding 0)", () => {
  it("a card order placed (test) 10 Nov and paid 11 Nov: one calendar, with no period passed in", () => {
    const now = t("2026-12-19");
    at(now);
    const o = store({ id: 9, total: 30, status: "delivered", pay: "card", payment: "paid", created: t("2026-11-10", "10:00"), doneAt: t("2026-11-14"), items: [{ id: 1, name: "Oud", qty: 1, price: 30 }] }, [
      st(null, "pending", t("2026-11-10", "10:00")),
      pay("test", "paid", t("2026-11-11", "10:00")),
      st("pending", "delivered", t("2026-11-14")),
    ]);
    /* an extra argument (the old picked period's end) is ignored: the card no longer reads one */
    const run = (asOf?: number) => (activityData as unknown as (...a: unknown[]) => ReturnType<typeof activityData>)(o, null, null, new Date(now), asOf);
    for (const asOf of [undefined, sp({ kind: "month", year: 2026, month: 10 }, now).to, sp(NOV, now).to, sp(DEC, now).to]) {
      const a = run(asOf);
      /* at the end of 10 Nov it was still a test order (nothing charged); its sale is on 11 Nov */
      expect(a.days.orders.get(jordanDayNumber(t("2026-11-10"))) ?? 0).toBe(0);
      expect(a.days.sales.get(jordanDayNumber(t("2026-11-11")))).toBe(30);
    }
  });
  it("a cash order counts on the day it was placed, even if it was cancelled later", () => {
    const now = t("2026-12-19");
    at(now);
    const o = store({ id: 10, total: 30, status: "cancelled", pay: "cash", payment: "test", created: t("2026-11-10", "10:00"), items: [{ id: 1, name: "Oud", qty: 1, price: 30 }] }, [st(null, "pending", t("2026-11-10", "10:00")), st("pending", "cancelled", t("2026-11-12"))]);
    expect(activityData(o, null, null, new Date(now)).days.orders.get(jordanDayNumber(t("2026-11-10")))).toBe(1);
  });
});

describe("the Inventory file of an ended period reads the stock at its end in every stock column (R35, finding 1)", () => {
  const mk = (q: number) => cleanProduct({ id: 7, name: "Oud", price: 40, cost: 25, quantity: q, lowAt: 3 }) as Product;
  const ids = ["product", "inStock", "status", "value", "stockAtEnd"];
  it("made on 31 Dec and again on 20 Jan: the same row, one stock figure", () => {
    const a = buildFile(6, ids, DEC, { ...input([], t("2026-12-31", "23:00")), products: [mk(12)], stockAtEnd: { 7: 12 } });
    const b = buildFile(6, ids, DEC, { ...input([], t("2027-01-20")), products: [mk(2)], stockAtEnd: { 7: 12 } });
    expect(b.rows).toEqual(a.rows);
    expect(b.rows[1]).toEqual(["Oud", "12", "In stock", "300.00", "12"]);
    expect(b.rows[0]).toEqual(["Product", "In stock at the end of the period", "Status at the end of the period", "Stock value at the end of the period (at today's cost) (JOD)", "Stock at period end"]);
  });
  it("its Arabic names say so too", () => {
    const h = buildFile(6, ids, DEC, { ...input([], t("2027-01-20"), { lang: "ar" }), products: [mk(2)], stockAtEnd: { 7: 1 } });
    expect(h.rows[0][3]).toContain("بتكلفة اليوم");
    expect(h.rows[0][1]).toContain("في نهاية الفترة");
    expect(h.rows[1][2]).toBe("قارب على النفاد");
  });
});

describe("Order lines «Paid or not» by the one rule Payments and the Wallet share (finding 5)", () => {
  it("a cash sale moved back in the same period is not 'to collect'", () => {
    const now = t("2027-01-05");
    at(now);
    const o = store({ id: 1046, total: 52.5, delivery: 2.5, status: "shipping", pay: "cash", payment: "unpaid", created: t("2026-12-03"), doneAt: t("2026-12-05"), items: [{ id: 1, name: "Oud", qty: 1, price: 50 }] }, [
      st(null, "pending", t("2026-12-03")),
      st("pending", "delivered", t("2026-12-05")),
      st("delivered", "shipping", t("2026-12-08")),
    ]);
    expect(paymentsReport(o, sp(DEC, now)).cash.toCollect).toBe(0);
    expect(buildFile(7, ["number", "paid"], DEC, input(o, now)).rows[1]).toEqual(["#1046", "Received, then moved back (counted as a refund)"]);
    expect(buildFile(7, ["number", "paid"], DEC, input(o, now, { lang: "ar" })).rows[1][1]).toBe("استُلم ثم أُعيد (محسوب مرتجعًا)");
  });
  it("one still on its way is to collect", () => {
    const now = t("2027-01-05");
    at(now);
    const o = store({ id: 1047, total: 50, status: "shipping", pay: "cash", payment: "unpaid", created: t("2026-12-03"), items: [{ id: 1, name: "Oud", qty: 1, price: 50 }] }, [st(null, "pending", t("2026-12-03")), st("pending", "shipping", t("2026-12-04"))]);
    expect(buildFile(7, ["number", "paid"], DEC, input(o, now)).rows[1]).toEqual(["#1047", "To collect"]);
  });
});

describe("costs and profit say 'estimated' only when the estimate is inside them, and the profit note is right (R37, findings 6-8)", () => {
  const NOW = t("2027-01-20");
  const delivered = (placed: string, done: string) => [st(null, "pending", t(placed)), st("pending", "delivered", t(done))];
  const A = () => store({ id: 1, total: 100, status: "delivered", pay: "cash", payment: "paid", created: t("2026-12-02"), shipBy: "dukkan", items: [{ name: "Oud", qty: 1, price: 100, cost: 60 }] }, delivered("2026-12-02", "2026-12-03"), [], { waived: { fee: 3, exact: true } })[0];
  const B = (exact: boolean) => store({ id: 2, total: 40, status: "delivered", pay: "cash", payment: "paid", created: t("2026-12-03"), shipBy: exact ? "dukkan" : "own", items: [{ name: "Candle", qty: 1, price: 40 }] }, delivered("2026-12-03", "2026-12-04"), [], { waived: { fee: 2.5, exact } })[0];
  const file = (orders: ReportOrder[]) => buildFile(0, ["day", "commission", "cogs", "freeDelivery", "vatDue", "costs", "profit"], DEC, input(orders, NOW));
  const money = (v: number) => v.toFixed(3);

  it("the only estimate is an unknown-cost order's: costs and profit are exact and not marked; the free delivery row is", () => {
    const s = summaryFigures([A(), B(false)], [], sp(DEC, NOW), RATE);
    expect([F(s.costs), F(s.profit)]).toEqual([68_000, 32_000]);
    expect(s.estimated).toBe(true);
    expect(s.costsEstimated).toBe(false);
    const h = file([A(), B(false)]).rows[0];
    expect(h.find((x) => x.startsWith("Total costs"))).not.toContain("estimated");
    expect(h.find((x) => x.startsWith("Profit"))).not.toContain("estimated");
    expect(h.find((x) => x.startsWith("Free delivery"))).toContain("estimated");
    expect(profitNoteOf(s, reportsCopy.en.sec, money)).not.toContain(reportsCopy.en.sec.withEstimate);
  });
  it("an estimate on a costed order still marks them", () => {
    const own = store({ id: 3, total: 100, status: "delivered", pay: "cash", payment: "paid", created: t("2026-12-02"), shipBy: "own", items: [{ name: "Oud", qty: 1, price: 100, cost: 60 }] }, delivered("2026-12-02", "2026-12-03"), [], { waived: { fee: 3, exact: false } });
    const s = summaryFigures(own, [], sp(DEC, NOW), RATE);
    expect(s.costsEstimated).toBe(true);
    expect(file(own).rows[0].find((x) => x.startsWith("Profit"))).toContain("estimated");
    expect(profitNoteOf(s, reportsCopy.en.sec, money)).toContain(reportsCopy.en.sec.withEstimate);
  });
  it("every cost column covering all orders says so, in the file and the Summary, Arabic and English (finding 7)", () => {
    const h = file([A(), B(true)]).rows[0];
    for (const name of ["Bastah commission", "Free delivery you paid for", "Sales tax due"]) expect(h.find((x) => x.startsWith(name))).toContain("(all orders)");
    expect(h.find((x) => x.startsWith("Total costs"))).toContain("(orders with every cost known)");
    for (const k of ["commission", "freeDelivery", "vat"] as const) {
      expect(reportsCopy.en.sec[k].title).toContain("(all orders)");
      expect(reportsCopy.ar.sec[k].title).toContain("(كل الطلبات)");
    }
    for (const k of ["cogs", "costs"] as const) {
      expect(reportsCopy.en.sec[k].title).toContain("(orders with every cost known)");
      expect(reportsCopy.ar.sec[k].title).toContain("(طلبات معروفة التكلفة)");
    }
  });
  it("a month whose only costed entry is an earlier sale's refund shows its profit note, not 'add cost prices' (finding 8)", () => {
    const oud = store({ id: 9, total: 100, status: "refunded", pay: "cash", payment: "paid", created: t("2026-11-09"), items: [{ name: "Oud", qty: 1, price: 100, cost: 60 }] }, [...delivered("2026-11-09", "2026-11-10"), st("delivered", "refunded", t("2026-12-05"))], [{ amount: 100, at: t("2026-12-05"), undoneAt: null }])[0];
    const s = summaryFigures([oud, B(true)], [], sp(DEC, NOW), RATE);
    expect([F(s.profit), F(s.unknownCost)]).toEqual([-35_000, 40_000]);
    expect(profitNoteOf(s, reportsCopy.en.sec, money)).toBe(reportsCopy.en.sec.costless("40.000"));
    /* nothing costed at all: how to see a profit */
    const only = summaryFigures([B(true)], [], sp(DEC, NOW), RATE);
    expect(profitNoteOf(only, reportsCopy.en.sec, money)).toBe(reportsCopy.en.sec.addCosts);
  });
});

describe("snapshot columns say they are read at the end of the period, in every file (R37, finding 18)", () => {
  it("Payments, Customers, Order lines and Inventory", () => {
    const want: [number, string][] = [
      [5, "toCollect"],
      [5, "test"],
      [2, "lost"],
      [7, "status"],
      [7, "paid"],
      [6, "inStock"],
      [6, "status"],
    ];
    for (const [section, id] of want) {
      const c = columnsOf(section).find((x) => x.id === id)!;
      expect(c.en).toContain("at the end of the period");
      expect(c.ar).toContain("في نهاية الفترة");
    }
  });
});
