/* The sales split (owner, 19 Dec 2026): gross − discounts = net; net + delivery = total charged; profit = net − cost of
   goods − Bastah's commission − free delivery paid. Money, so every figure is checked to the fils, by hand on the brief's
   own examples and over thousands of random orders against a count done here in whole fils. */
process.env.TZ = "America/New_York";

import { describe, expect, it, vi } from "vitest";
import type { OrderItem, Product } from "./records";
import { commissionIn, summaryFigures } from "./sectionNumbers";
import { divFils, fromFils, orderSplit, paymentsReport, salesFigures, salesSeries, toFils, type CountedOrder } from "./storeNumbers";
import { commissionOf } from "./commission";
import { jordanDayStart } from "./jordanTime";

/* the facts step 1 keeps (orderFacts.ts), read here from test fields: a line's `cost` at sale and an order's waived fee */
vi.mock("./orderFacts", async (importOriginal) => {
  const real = await importOriginal<typeof import("./orderFacts")>();
  return {
    ...real,
    lineCostAtSale: (l: { cost?: number }) => (typeof l.cost === "number" ? l.cost : null),
    deliveryWaived: (o: { waived?: { fee: number; exact: boolean } }) => o.waived ?? null,
  };
});

const H = 3_600_000;
const DEC1 = jordanDayStart(2026, 12, 1);
const span = { from: DEC1, to: jordanDayStart(2027, 1, 1) };
const line = (id: number, qty: number, price: number, cost?: number) => ({ id, name: `P${id}`, qty, price, ...(cost !== undefined ? { cost } : {}) }) as OrderItem;
const products: Product[] = [];
let n = 1;
type TestOrder = CountedOrder & { waived?: { fee: number; exact: boolean }; commissionBp?: number; store?: true };
/* a store order the server sent (`store`: Bastah counts commission on it) */
const order = (o: Partial<TestOrder>): TestOrder => ({ id: n++, customer: "A", phone: "", total: 0, status: "delivered", channel: 1, pay: "cash", created: DEC1 + 10 * H, ...(o.channel === 0 ? {} : { store: true }), ...o }) as TestOrder;

describe("the brief's example", () => {
  /* 55.000 of products, a 5.500 discount, 3.000 delivery */
  const o = order({ items: [line(1, 2, 20), line(2, 1, 15, 9)], discount: 5.5, delivery: 3, total: 52.5 });

  it("55.000 − 5.500 = 49.500; + 3.000 = 52.500", () => {
    expect(orderSplit(o)).toEqual({ gross: 55000, discounts: 5500, net: 49500, delivery: 3000, total: 52500, totalOnly: false, balanced: true });
    const f = salesFigures([o], products, span);
    expect([f.gross, f.discounts, f.net, f.delivery, f.charged, f.average]).toEqual([55, 5.5, 49.5, 3, 52.5, 49.5]);
  });

  it("the commission is on the net (49.500), never on the delivery: 2.5% = 1.238", () => {
    const c = commissionIn([{ ...o, commissionBp: 250 }], span, 250, "sold");
    expect(c.base).toBe(49.5);
    expect(c.fee).toBe(1.238);
  });

  it("profit = net − cost of goods − commission − free delivery paid, the customer's delivery passing through", () => {
    /* every line with a cost: 2 × 12 + 9 = 33 */
    const all = order({ items: [line(1, 2, 20, 12), line(2, 1, 15, 9)], discount: 5.5, delivery: 3, total: 52.5, commissionBp: 250 });
    const x = summaryFigures([all], products, span, 250);
    expect(x.figures.cogs).toBe(33);
    /* 49.500 − 33 − 1.238 */
    expect(x.profit).toBe(15.262);
    expect(x.costs).toBe(34.238);
  });
});

describe("orders added by hand with only a total", () => {
  it("the total is gross and net, no discount, no delivery; counted and kept out of the profit", () => {
    const o = order({ channel: 0, status: "processing", total: 42.75, items: [] });
    expect(orderSplit(o)).toMatchObject({ gross: 42750, discounts: 0, net: 42750, delivery: 0, total: 42750, totalOnly: true });
    const f = salesFigures([o], products, span);
    expect(f.totalOnly).toBe(1);
    expect(f.costUnknownSales).toBe(42.75);
    /* a hand order owes no commission */
    expect(commissionIn([o], span, 250, "sold").fee).toBe(0);
  });
});

describe("free delivery", () => {
  it("is never a discount: the waived fee is a cost he paid, exact with Bastah Ship, estimated with his own courier", () => {
    const ship = order({ items: [line(1, 1, 30, 10)], delivery: 0, total: 30, waived: { fee: 3, exact: true } });
    const own = order({ items: [line(1, 1, 30, 10)], delivery: 0, total: 30, waived: { fee: 2.5, exact: false } });
    const f = salesFigures([ship, own], products, span);
    expect([f.gross, f.discounts, f.net, f.delivery, f.charged]).toEqual([60, 0, 60, 0, 60]);
    expect(f.freeDelivery).toBe(5.5);
    expect(f.freeDeliveryOrders).toBe(2);
    expect(f.freeDeliveryEstimated).toBe(true);
    const x = summaryFigures([ship, own], products, span, 0);
    /* 60 − 20 − 0 − 5.500 */
    expect(x.profit).toBe(34.5);
    expect(salesFigures([ship], products, span).freeDeliveryEstimated).toBe(false);
  });
});

describe("what is never a sale", () => {
  it("cancelled, refunded and test orders are left out of every figure", () => {
    const sale = order({ items: [line(1, 1, 10, 4)], total: 10 });
    const others = [
      order({ status: "cancelled", items: [line(1, 1, 99)], total: 99 }),
      order({ status: "refunded", items: [line(1, 1, 99)], total: 99 }),
      /* a card order on the store nobody marked paid */
      order({ pay: "card", items: [line(1, 1, 99)], total: 99 }),
      order({ pay: "cliq", payment: "test", items: [line(1, 1, 99)], total: 99 }),
    ];
    const f = salesFigures([sale, ...others], products, span);
    expect([f.orders, f.gross, f.net, f.charged]).toEqual([1, 10, 10, 10]);
    expect(f.notCharged).toBe(2);
    expect(commissionIn([sale, ...others], span, 250, "sold").orders).toBe(1);
    const pay = paymentsReport([sale, ...others], span);
    expect(pay.cash).toMatchObject({ count: 1, sum: 10, received: 10 });
    expect(pay.card.count + pay.cliq.count).toBe(0);
  });
});

describe("mixed commission rates", () => {
  it("each order keeps its own rate, worked to the fils on its own, then added in fils", () => {
    const a = order({ items: [line(1, 1, 33.333)], total: 33.333, commissionBp: 250 });
    const b = order({ items: [line(1, 1, 66.667)], total: 66.667, commissionBp: 300 });
    const c = commissionIn([a, b], span, 500, "sold");
    expect(c.rates).toEqual([250, 300]);
    /* 0.833325 → 0.833; 2.00001 → 2.000 */
    expect(c.fee).toBe(fromFils(toFils(commissionOf(33.333, 250)) + toFils(commissionOf(66.667, 300))));
    expect(c.fee).toBe(2.833);
    expect(c.base).toBe(100);
  });
});

describe("Jordan days", () => {
  it("an order at 23:59 in Amman is on its own day, one at 00:00 on the next, wherever the browser is", () => {
    const late = order({ items: [line(1, 1, 10)], total: 10, created: jordanDayStart(2026, 12, 31) + 24 * H - 60_000 });
    const early = order({ items: [line(1, 1, 7)], total: 7, created: jordanDayStart(2027, 1, 1) });
    expect(salesFigures([late, early], products, span).net).toBe(10);
    expect(salesFigures([late, early], products, { from: jordanDayStart(2027, 1, 1), to: jordanDayStart(2027, 2, 1) }).net).toBe(7);
    /* the chart's months: December has the 10, January the 7 */
    expect(salesSeries([late, early], jordanDayStart(2026, 12, 31) + 12 * H, "monthly").sales[11]).toBe(10);
    expect(salesSeries([late, early], jordanDayStart(2027, 1, 15), "monthly").sales[0]).toBe(7);
    const days = salesSeries([late, early], jordanDayStart(2026, 12, 31) + 12 * H, "daily").sales;
    expect([days.length, days[30]]).toEqual([31, 10]);
  });
});

/* ============================== thousands of random orders ============================== */

/* a small seeded random, so a failure can be run again */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("property: the split always adds up, to the fils", () => {
  it("over 5000 random orders: gross − discounts = net, net + delivery = charged, profit = the costed orders' net − cogs − their commission (the Commission row's) − free delivery", () => {
    const r = rng(20261219);
    const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
    const STATUSES = ["delivered", "delivered", "delivered", "processing", "pending", "cancelled", "refunded"] as const;
    const orders: TestOrder[] = [];
    for (let i = 0; i < 5000; i++) {
      const hand = r() < 0.25;
      const totalOnly = hand && r() < 0.3;
      const lines: OrderItem[] = [];
      let gross = 0;
      if (!totalOnly)
        for (let k = int(1, 4); k > 0; k--) {
          const price = int(1, 250_000);
          const qty = int(1, 6);
          gross += price * qty;
          const withCost = r() < 0.8;
          lines.push(line(int(1, 40), qty, price / 1000, withCost ? int(0, price) / 1000 : undefined));
        }
      const discount = totalOnly ? 0 : int(0, gross);
      const delivery = totalOnly || r() < 0.3 ? 0 : int(0, 9000);
      const total = totalOnly ? int(1, 900_000) : gross - discount + delivery;
      const free = !totalOnly && delivery === 0 && r() < 0.3 ? { fee: int(1, 5000) / 1000, exact: r() < 0.5 } : undefined;
      orders.push(
        order({
          channel: hand ? 0 : 1,
          status: STATUSES[int(0, STATUSES.length - 1)],
          pay: (["cash", "cash", "card", "cliq"] as const)[int(0, 3)],
          ...(r() < 0.2 ? { payment: "paid" as const } : {}),
          items: lines,
          discount: discount / 1000,
          delivery: delivery / 1000,
          total: total / 1000,
          created: DEC1 + int(0, 30 * 24) * H + int(0, 3_599_999),
          commissionBp: [100, 250, 275, 300, 500][int(0, 4)],
          ...(free ? { waived: free } : {}),
        }),
      );
    }

    for (const s of [span, { from: DEC1, to: jordanDayStart(2026, 12, 8) }, { from: jordanDayStart(2026, 12, 15), to: jordanDayStart(2026, 12, 16) }]) {
      const x = summaryFigures(orders, products, s, 250);
      const f = x.figures.fils;
      /* the identities, in whole fils */
      expect(f.gross - f.discounts).toBe(f.net);
      expect(f.net + f.delivery).toBe(f.charged);
      /* R23: one identity, whatever costs are known */
      expect(toFils(x.afterRefunds) - toFils(x.unknownCost) - toFils(x.costs)).toBe(toFils(x.profit));
      /* the profit, counted below from the orders whose every line has a cost (R4) */
      /* every figure shown is a whole number of fils */
      for (const v of [x.figures.gross, x.figures.discounts, x.figures.net, x.figures.delivery, x.figures.charged, x.figures.average, x.costs, x.profit ?? 0, x.commission.fee])
        expect(Math.round(v * 1000) / 1000).toBe(v);

      /* the same figures counted here on their own, from the orders' saved fils */
      let gross = 0, net = 0, delivery = 0, charged = 0, cogs = 0, free = 0, fee = 0, base = 0, count = 0, profit = 0, unknown = 0;
      for (const o of orders) {
        const sold = o.status !== "cancelled" && o.status !== "refunded" &&
          !((o.channel === 1 || o.payment === "test") && (o.pay === "card" || o.pay === "cliq") && o.payment !== "paid") &&
          ((o.payment === "paid" && (o.pay === "card" || o.pay === "cliq")) || (o.channel === 0 && o.payment === undefined ? o.status !== "pending" : o.status === "delivered"));
        if (!sold || o.created < s.from || o.created >= s.to) continue;
        count += 1;
        const t = Math.round(o.total * 1000);
        const d = (o.items ?? []).length ? Math.round((o.delivery ?? 0) * 1000) : 0;
        const g = (o.items ?? []).length ? (o.items ?? []).reduce((a, l) => a + Math.round(l.price * 1000) * l.qty, 0) : t;
        gross += g;
        net += t - d;
        delivery += d;
        charged += t;
        for (const l of o.items ?? []) {
          const c = (l as { cost?: number }).cost;
          if (c !== undefined) cogs += Math.round(c * 1000) * l.qty;
        }
        if (o.waived) free += Math.round(o.waived.fee * 1000);
        const own = o.channel === 1 && o.status === "delivered" ? divFils((t - d) * (o.commissionBp ?? 250), 10_000) : 0;
        if (own) {
          /* percent of the net, half a fils up */
          fee += own;
          base += t - d;
        }
        const lines = o.items ?? [];
        if (!lines.length || lines.some((l) => (l as { cost?: number }).cost === undefined)) unknown += t - d;
        else {
          const c = lines.reduce((a, l) => a + Math.round(((l as { cost?: number }).cost as number) * 1000) * l.qty, 0);
          /* its commission is the Commission row's own (R13): a store order owes it once delivered (a card order paid
             but not delivered yet owes none, and loses none from its profit) */
          const of = own;
          profit += t - d - c - of - (o.waived ? Math.round(o.waived.fee * 1000) : 0);
        }
      }
      expect(x.figures.orders).toBe(count);
      expect(f.gross).toBe(gross);
      expect(f.net).toBe(net);
      expect(f.discounts).toBe(gross - net);
      expect(f.delivery).toBe(delivery);
      expect(f.charged).toBe(charged);
      expect(f.cogs).toBe(cogs);
      expect(f.freeDelivery).toBe(free);
      expect(toFils(x.commission.fee)).toBe(fee);
      expect(toFils(x.commission.base)).toBe(base);
      expect(toFils(x.profit)).toBe(profit);
      expect(f.costUnknownSales).toBe(unknown);
      expect(toFils(x.figures.average)).toBe(count ? divFils(net, count) : 0);
    }
  });
});
