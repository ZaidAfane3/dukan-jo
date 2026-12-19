/* One store, every screen and file (owner, 19 Dec 2026: "every number on every screen and file must come from ONE shared
   function per figure"). A fixture store whose orders move through their status history (placed in one month, sold in
   the next; a card order sold only when its payment is marked received; a refund; his own orders sold when they leave
   "pending"; one with only a total; one older than the history) goes the whole way the real pages take it: the server
   works out each order's facts from its history (components/orderHistory.ts factsOf, as server/reportData.ts
   orderFactsFor), the browser reads them (useStoreOrders.ts serverRows / withHandFacts), and then
     the dashboard's figure (Dashboard.tsx: salesFigures over "this month", its daily chart salesSeries)
   = the Reports page's figure (Reports.tsx / ReportSections.tsx: summaryFigures over the same month)
   = the Sales report file's Total line (reportFiles.ts reportTable → reportCsv)
   = the Summary's rows, to the fils. Then the same for random stores. */
import { describe, expect, it, vi } from "vitest";

vi.mock("./merchantApi", () => ({ onServer: () => true, merchantCall: async () => null }));

import { factsOf, type HistoryRow, type RefundRow } from "./orderHistory";
import { handFactsOf, serverRows, withHandFacts, type StoreOrderRow } from "./useStoreOrders";
import { periodSpans, rangeSpan, refundsIn, salesFigures, salesSeries, toFils, type CountedOrder } from "./storeNumbers";
import { summaryFigures } from "./sectionNumbers";
import { reportCsv, reportTable, type SavedReport } from "./reportFiles";
import type { OrderFacts } from "./orderFacts";
import type { Product } from "./records";

const RATE = 250;
/* 31 Dec 2026, noon in Amman (UTC+3) */
const NOW = new Date("2026-12-31T12:00:00+03:00");
const t = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();

const product = (id: number, name: string, price: number, cost: number | null): Product =>
  ({ id, name, price, sale: null, cost, categories: [], category: "", brand: "", description: "", quantity: 10, hidden: false, featured: false, shipping: true, lowAt: 2, restockMin: 0, restockPct: 0, created: 1 }) as unknown as Product;
const PRODUCTS = [product(1, "Oud", 40, 12), product(2, "Musk", 25, 10), product(3, "Candle", 10, null)];

/* the history rows a status change writes (server/reportData.ts noteStatusMove / noteOrderChange) */
const st = (from: string | null, to: string, at: number): HistoryRow => ({ field: "status", from, to, at });
const pay = (from: string, to: string, at: number): HistoryRow => ({ field: "payment", from, to, at });

type Fixture = { row: Record<string, unknown>; history: HistoryRow[]; refunds?: RefundRow[] };

/* store orders as GET /api/orders sends them (server/storeOrders.ts merchantRow) */
const store = (serverId: string, n: number, o: Record<string, unknown>): Record<string, unknown> => ({ serverId, id: n, customer: `C${n}`, phone: "0790000000", fulfil: "delivery", commissionBp: RATE, ...o });
const STORE: Fixture[] = [
  /* placed 28 Nov, delivered (cash: paid with it) 2 Dec: a December sale */
  {
    row: store("11", 1001, { total: 75, status: "delivered", items: [{ id: 1, name: "Oud", qty: 2, price: 40, cost: 12 }], discount: 8, coupon: { code: "EID8", discount: 8 }, delivery: 3, pay: "cash", payment: "paid", created: t("2026-11-28", "10:00"), commissionAt: t("2026-12-02", "09:00"), doneAt: t("2026-12-02", "09:00") }),
    history: [st(null, "pending", t("2026-11-28", "10:00")), st("pending", "processing", t("2026-11-29")), st("processing", "delivered", t("2026-12-02", "09:00")), pay("test", "paid", t("2026-12-02", "09:00"))],
  },
  /* a card order delivered 4 Dec but its payment marked received only on 8 Dec: sold on 8 Dec; free delivery waived 3.000 */
  {
    row: store("12", 1002, { total: 25, status: "delivered", items: [{ id: 2, name: "Musk", qty: 1, price: 25, cost: 10 }], delivery: 0, pay: "card", payment: "paid", created: t("2026-12-03"), commissionAt: t("2026-12-04"), doneAt: t("2026-12-04"), facts: { waived: { fee: 3, exact: true } } }),
    history: [st(null, "pending", t("2026-12-03")), st("pending", "delivered", t("2026-12-04")), pay("test", "paid", t("2026-12-08"))],
  },
  /* delivered 6 Dec, refunded 10 Dec: not a sale; a refund of 28.000 on 10 Dec */
  {
    row: store("13", 1003, { total: 28, status: "refunded", items: [{ id: 2, name: "Musk", qty: 1, price: 25, cost: 10 }], delivery: 3, pay: "cash", payment: "test", created: t("2026-12-05") }),
    history: [st(null, "pending", t("2026-12-05")), st("pending", "delivered", t("2026-12-06")), pay("test", "paid", t("2026-12-06")), st("delivered", "refunded", t("2026-12-10")), pay("paid", "test", t("2026-12-10"))],
    refunds: [{ amount: 28, at: t("2026-12-10"), undoneAt: null }],
  },
  /* on its way since 30 Dec: expected, not a sale */
  {
    row: store("14", 1004, { total: 43, status: "shipping", items: [{ id: 1, name: "Oud", qty: 1, price: 40, cost: 12 }], delivery: 3, pay: "cash", payment: "test", created: t("2026-12-30") }),
    history: [st(null, "pending", t("2026-12-30")), st("pending", "shipping", t("2026-12-30", "15:00"))],
  },
  /* placed 30 Nov 23:30 Amman, delivered 1 Dec 01:00 Amman (still 30 Nov in UTC): a December sale in Jordan time */
  {
    row: store("15", 1005, { total: 28, status: "delivered", items: [{ id: 2, name: "Musk", qty: 1, price: 25, cost: 10 }], delivery: 3, pay: "cash", payment: "paid", created: t("2026-11-30", "23:30"), commissionAt: t("2026-12-01", "01:00"), doneAt: t("2026-12-01", "01:00") }),
    history: [st(null, "pending", t("2026-11-30", "23:30")), st("pending", "delivered", t("2026-12-01", "01:00")), pay("test", "paid", t("2026-12-01", "01:00"))],
  },
  /* cash, refunded before it was ever delivered: the refund gave nothing back */
  {
    row: store("16", 1006, { total: 13, status: "refunded", items: [{ id: 3, name: "Candle", qty: 1, price: 10 }], delivery: 3, pay: "cash", payment: "test", created: t("2026-12-12") }),
    history: [st(null, "pending", t("2026-12-12")), st("pending", "refunded", t("2026-12-13"))],
    refunds: [{ amount: 13, at: t("2026-12-13"), undoneAt: null }],
  },
];

/* his own orders (store_data "seen-orders", his browser's copy): the server's history of them goes by their number */
const HAND: (Fixture & { order: CountedOrder })[] = [
  /* only a total, kept pending on 30 Nov, sold when it left "pending" on 1 Dec */
  { order: { id: 1, customer: "H1", phone: "0791111111", total: 12.345, status: "processing", channel: 0, pay: "cash", created: t("2026-11-30", "09:00") } as CountedOrder, row: {}, history: [st(null, "pending", t("2026-11-30", "09:00")), st("pending", "processing", t("2026-12-01", "10:00"))] },
  /* added straight as "processing" on 15 Dec, delivered on 16 Dec: sold on 15 Dec */
  { order: { id: 2, customer: "H2", phone: "0792222222", total: 40, status: "delivered", channel: 0, pay: "cliq", items: [{ id: 1, name: "Oud", qty: 1, price: 40, cost: 12 }], created: t("2026-12-15", "08:00") } as CountedOrder, row: {}, history: [st(null, "processing", t("2026-12-15")), st("processing", "delivered", t("2026-12-16"))] },
  /* older than the history (no rows): dated on the day it was placed; its line kept no cost */
  { order: { id: 3, customer: "H3", phone: "0793333333", total: 10, status: "delivered", channel: 0, pay: "cash", items: [{ id: 3, name: "Candle", qty: 1, price: 10 }], created: t("2026-12-20") } as CountedOrder, row: {}, history: [] },
];

/* the server's side (orderFactsFor), then the wire (JSON), then the browser's side (useStoreOrders.ts) */
function throughThePages(storeF: Fixture[], handF: typeof HAND): StoreOrderRow[] {
  const sent = storeF.map((f) => {
    const o = f.row as unknown as CountedOrder & { serverId: string; facts?: OrderFacts };
    const facts = factsOf({ status: o.status, channel: 1, pay: o.pay, payment: o.payment }, f.history, f.refunds ?? [], true);
    return { ...f.row, facts: { ...facts, ...(o.facts ?? {}) } };
  });
  const hand: Record<number, OrderFacts> = {};
  for (const h of handF) {
    const f = factsOf(h.order, h.history, h.refunds ?? [], false);
    if (Object.keys(f).length) hand[h.order.id] = f;
  }
  const wire = JSON.parse(JSON.stringify({ orders: sent, handFacts: hand }));
  return [...withHandFacts(handF.map((h) => h.order), handFactsOf(wire.handFacts)), ...serverRows(wire.orders)];
}

/* the Sales file's Total line, read back from the CSV text: column name → fils */
async function salesFileTotal(orders: StoreOrderRow[], r: Pick<SavedReport, "range" | "period">): Promise<Record<string, number>> {
  const ids = ["day", "sold", "gross", "discounts", "net", "delivery", "charged", "cash", "cliq", "card", "payNone", "commission", "cogs", "freeDelivery", "profit", "refundsCount", "refundsAmount"];
  const table = await reportTable({ id: 1, name: "Sales", section: 0, format: 0, columns: ids, ...r }, { lang: "en", orders, products: PRODUCTS, visits: null, signedIn: false, rateBp: RATE, storeName: "Shop", now: NOW });
  expect(table).not.toBeNull();
  const csv = reportCsv(table as NonNullable<typeof table>).split("\r\n");
  const head = (table as NonNullable<typeof table>).rows[0];
  const last = csv[csv.length - 1].split(",");
  expect(last[0]).toBe("Total");
  /* every day's row adds up to the Total line */
  const days = (table as NonNullable<typeof table>).rows.slice(1, -1);
  for (let i = 1; i < head.length; i++) if (last[i] !== "") expect(days.reduce((n, row) => n + Math.round(Number(row[i]) * 1000), 0)).toBe(Math.round(Number(last[i]) * 1000));
  return Object.fromEntries(head.map((h, i) => [h, last[i] === "" ? NaN : Math.round(Number(last[i]) * 1000)]));
}

describe("one store, every screen and file: the same figure to the fils", () => {
  const orders = throughThePages(STORE, HAND);

  it("dates each sale on the day it became one (history), in Jordan time", () => {
    const by = (n: number, ch: 0 | 1) => orders.find((o) => o.id === n && o.channel === ch);
    expect(by(1001, 1)?.facts?.soldAt).toBe(t("2026-12-02", "09:00"));
    /* the card order: when its payment was marked received, not when delivered */
    expect(by(1002, 1)?.facts?.soldAt).toBe(t("2026-12-08"));
    expect(by(1002, 1)?.facts?.waived).toEqual({ fee: 3, exact: true });
    expect(by(1003, 1)?.facts?.refundedAt).toBe(t("2026-12-10"));
    expect(by(1003, 1)?.facts?.refunds).toEqual([{ amount: 28, at: t("2026-12-10"), undoneAt: null, sold: true }]);
    expect(by(1006, 1)?.facts?.refunds?.[0].sold).toBe(false);
    expect(by(1, 0)?.facts?.soldAt).toBe(t("2026-12-01", "10:00"));
    /* the row that made it is later than he made it: its own created time (R30) */
    expect(by(2, 0)?.facts?.soldAt).toBe(t("2026-12-15", "08:00"));
    expect(by(3, 0)?.facts).toBeUndefined();
  });

  it("December: dashboard = Reports = Sales file Total = Summary", async () => {
    /* the dashboard: "this month" and its daily chart */
    const dash = salesFigures(orders, PRODUCTS, rangeSpan(2, NOW));
    const chart = salesSeries(orders, NOW, "daily").sales.reduce((n, v) => n + toFils(v), 0);
    /* the Reports page and its Summary: December picked as "any month" */
    const dec = periodSpans({ kind: "month", year: 2026, month: 12 }, NOW).span;
    const sum = summaryFigures(orders, PRODUCTS, dec, RATE);
    /* the Sales report file, both ways of asking for December */
    const fileThisMonth = await salesFileTotal(orders, { range: 2 });
    const fileDec = await salesFileTotal(orders, { range: 3, period: { kind: "month", year: 2026, month: 12 } });

    /* by hand: net 72 + 25 + 25 (1003: sold 6 Dec, a sale on that day for good; its refund on 10 Dec is its own line) +
       25 + 12.345 + 40 + 10 = 209.345; delivery 3 + 0 + 3 + 3; charged 218.345 */
    expect(dash.fils).toMatchObject({ gross: 217_345, discounts: 8_000, net: 209_345, delivery: 9_000, charged: 218_345, cogs: 66_000, costUnknownSales: 22_345, freeDelivery: 3_000 });
    expect(dash.orders).toBe(7);
    expect(chart).toBe(dash.fils.net);
    expect(sum.figures.fils).toEqual(dash.fils);
    /* commission (2.5% of 72, 25, 25: 1.800 + 0.625 + 0.625) when owed; 1003's 0.625 began on 6 Dec and came back on 10 Dec */
    expect(toFils(sum.commission.fee)).toBe(3_050);
    /* profit of the orders whose every cost is known (R13): 1001 72 − 24 − 1.800; 1002 25 − 10 − 0.625 − 3 free
       delivery; 1005 25 − 10 − 0.625; H2 40 − 12 = 46.200 + 11.375 + 14.375 + 28 = 99.950. 1003 was sold on 6 Dec (+25 −
       10 − 0.625) and refunded on 10 Dec (−25 + 10 goods back + 0.625 commission back): 0 over the month (H1 and H3 left
       out). The cost of goods follows the refund too: 66 − 10 = 56. */
    expect(toFils(sum.profit)).toBe(99_950);
    expect(toFils(sum.cogs)).toBe(56_000);
    /* the refund of 1003 on its own day, and net sales after it */
    expect(sum.refunds).toMatchObject({ count: 1, net: 25 });
    expect(toFils(sum.afterRefunds)).toBe(209_345 - 25_000);
    for (const f of [fileThisMonth, fileDec]) {
      expect(f["Sold orders"]).toBe(7000);
      expect(f["Gross sales (products) (JOD)"]).toBe(dash.fils.gross);
      expect(f["Product discounts (JOD)"]).toBe(dash.fils.discounts);
      expect(f["Net sales (products) (JOD)"]).toBe(dash.fils.net);
      expect(f["Delivery fees (JOD)"]).toBe(dash.fils.delivery);
      expect(f["Total charged to customers (JOD)"]).toBe(dash.fils.charged);
      expect(f["Cash (JOD)"] + f["CliQ (JOD)"] + f["Card (JOD)"] + f["Way to pay not recorded (JOD)"]).toBe(dash.fils.charged);
      expect(f["Bastah commission (all orders) (JOD)"]).toBe(toFils(sum.commission.fee));
      expect(f["Cost of goods (JOD)"]).toBe(toFils(sum.cogs));
      expect(f["Free delivery you paid for (all orders) (JOD)"]).toBe(dash.fils.freeDelivery);
      /* only the refund that gave money back */
      expect(f["Refunds (count)"]).toBe(1000);
      expect(f["Refunds (amount given back, delivery included) (JOD)"]).toBe(28_000);
      /* the Profit column always has a total, the sum of its days = the Summary's */
      expect(f["Profit (JOD)"]).toBe(99_950);
    }
  });

  it("November: what was placed then but sold in December is not in it", async () => {
    const nov = periodSpans({ kind: "month", year: 2026, month: 11 }, NOW).span;
    expect(salesFigures(orders, PRODUCTS, nov).orders).toBe(0);
    const f = await salesFileTotal(orders, { range: 3, period: { kind: "month", year: 2026, month: 11 } });
    expect(f["Net sales (products) (JOD)"]).toBe(0);
  });

  it("refunds by refund day; an undone refund is put back on the day it was undone, never by changing the period before", () => {
    const dec = periodSpans({ kind: "month", year: 2026, month: 12 }, NOW).span;
    const jan = { from: dec.to, to: t("2027-02-01", "00:00") };
    expect(refundsIn(orders, dec)).toMatchObject({ count: 1, amount: 28, net: 25 });
    /* undone (refunded -> delivered again) after the period: it stays in December, and January puts it back */
    const undone = (at: number) =>
      throughThePages([{ ...STORE[2], row: { ...STORE[2].row, status: "delivered", payment: "paid" }, history: [...STORE[2].history, st("refunded", "delivered", at), pay("test", "paid", at)], refunds: [{ amount: 28, at: t("2026-12-10"), undoneAt: at }] }], []);
    expect(refundsIn(undone(t("2027-01-02")), dec)).toMatchObject({ count: 1, amount: 28 });
    expect(refundsIn(undone(t("2027-01-02")), jan)).toMatchObject({ count: -1, amount: -28 });
    /* the two months as one period = the sum of the months */
    expect(refundsIn(undone(t("2027-01-02")), { from: dec.from, to: jan.to }).count).toBe(0);
    expect(refundsIn(undone(t("2026-12-11")), dec).count).toBe(0);
  });
});

/* ---------- random stores ---------- */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("random stores: every screen and file agree to the fils", () => {
  it("for 25 random stores, each month and the year", async () => {
    for (let seed = 1; seed <= 25; seed++) {
      const r = rng(seed);
      const storeF: Fixture[] = [];
      const handF: typeof HAND = [];
      for (let i = 0; i < 30; i++) {
        const placed = t("2026-01-01") + Math.floor(r() * 360) * 86_400_000 + Math.floor(r() * 86_400_000);
        const lines = Array.from({ length: 1 + Math.floor(r() * 3) }, () => {
          const p = PRODUCTS[Math.floor(r() * PRODUCTS.length)];
          return { id: p.id, name: p.name, qty: 1 + Math.floor(r() * 3), price: p.price as number, ...(r() < 0.7 ? { cost: Math.round(r() * 20_000) / 1000 } : {}) };
        });
        const gross = lines.reduce((n, l) => n + Math.round(l.price * 1000) * l.qty, 0);
        const discount = r() < 0.3 ? Math.floor(r() * gross * 0.2) : 0;
        const delivery = r() < 0.5 ? 3000 : 0;
        const later = placed + Math.floor(r() * 20) * 86_400_000 + 3_600_000;
        const status = (["delivered", "delivered", "shipping", "cancelled", "refunded"] as const)[Math.floor(r() * 5)];
        const payWay = (["cash", "cliq", "card"] as const)[Math.floor(r() * 3)];
        if (r() < 0.7) {
          const paid = payWay === "cash" ? status === "delivered" : r() < 0.7 && status !== "cancelled";
          const history: HistoryRow[] = [st(null, "pending", placed)];
          if (status !== "shipping") history.push(st("pending", status === "refunded" ? "delivered" : status, later));
          if (status === "refunded") history.push(st("delivered", "refunded", later + 86_400_000));
          if (paid && payWay !== "cash") history.push(pay("test", "paid", later + Math.floor(r() * 5) * 86_400_000));
          storeF.push({
            row: store(String(100 + i), 2000 + i, { total: (gross - discount + delivery) / 1000, status, items: lines, discount: discount / 1000, delivery: delivery / 1000, pay: payWay, payment: paid ? "paid" : "test", created: placed, ...(status === "delivered" ? { commissionAt: later, doneAt: later } : {}) }),
            history,
            ...(status === "refunded" ? { refunds: [{ amount: (gross - discount + delivery) / 1000, at: later + 86_400_000, undoneAt: null }] } : {}),
          });
        } else {
          const totalOnly = r() < 0.3;
          const hs = (["pending", "processing", "delivered", "cancelled"] as const)[Math.floor(r() * 4)];
          handF.push({
            order: { id: i + 1, customer: `H${i}`, phone: "0790000000", total: totalOnly ? Math.round(r() * 50_000) / 1000 : (gross - discount) / 1000, status: hs, channel: 0, pay: "cash", ...(totalOnly ? {} : { items: lines, discount: discount / 1000 }), created: placed } as CountedOrder,
            row: {},
            history: r() < 0.8 ? [st(null, "pending", placed), ...(hs !== "pending" ? [st("pending", hs, later)] : [])] : [],
          });
        }
      }
      const orders = throughThePages(storeF, handF);
      const year = salesFigures(orders, PRODUCTS, periodSpans({ kind: "year", year: 2026 }, NOW).span);
      let months = 0;
      for (let m = 1; m <= 12; m++) {
        const span = periodSpans({ kind: "month", year: 2026, month: m }, NOW).span;
        const f = salesFigures(orders, PRODUCTS, span);
        const sum = summaryFigures(orders, PRODUCTS, span, RATE);
        expect(sum.figures.fils).toEqual(f.fils);
        expect(f.fils.gross - f.fils.discounts).toBe(f.fils.net);
        expect(f.fils.net + f.fils.delivery).toBe(f.fils.charged);
        /* the profit never counts the sales with an unknown cost */
        expect(f.fils.costUnknownSales).toBeLessThanOrEqual(f.fils.net);
        months += f.fils.net;
        if (m % 4 === 0) {
          const file = await salesFileTotal(orders, { range: 3, period: { kind: "month", year: 2026, month: m } });
          expect(file["Net sales (products) (JOD)"]).toBe(f.fils.net);
          expect(file["Total charged to customers (JOD)"]).toBe(f.fils.charged);
          expect(file["Bastah commission (all orders) (JOD)"]).toBe(toFils(sum.commission.fee));
          expect(file["Profit (JOD)"]).toBe(toFils(sum.profit));
        }
      }
      /* every sale counted in exactly one month */
      expect(months).toBe(year.fils.net);
    }
  }, 60_000);
});
