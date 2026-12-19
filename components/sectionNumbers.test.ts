import { describe, expect, it, vi } from "vitest";
import type { OrderItem, Product } from "./records";
import { changeTone } from "./reportBits";
import { channelOf, commissionIn, orderCommissionOf, sectionNumbers, summaryFigures, wayOf } from "./sectionNumbers";
import { previousSpan, rangeSpan, type CountedOrder } from "./storeNumbers";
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

const DAY = 86_400_000;
const HOUR = 3_600_000;
/* 1 December 2026, Jordan time (UTC+3), whatever the machine's time zone */
const start = jordanDayStart(2026, 12, 1);
const span = { from: start, to: start + 7 * DAY };
/* a line with the cost it was sold at */
const line = (id: number, name: string, qty: number, price: number, cost?: number) => ({ id, name, qty, price, ...(cost !== undefined ? { cost } : {}) }) as OrderItem;
/* a Jordan time: day of December 2026, hour, minute */
const jo = (d: number, h = 12, m = 0) => jordanDayStart(2026, 12, d) + h * HOUR + m * 60_000;

const product = (id: number, name: string, extra: Partial<Product> = {}): Product =>
  ({ id, name, price: 10, sale: null, cost: 4, categories: ["Perfumes"], category: "Perfumes", brand: "", description: "", quantity: 5, hidden: false, featured: false, shipping: true, lowAt: 2, restockMin: 0, restockPct: 100, created: 0, ...extra }) as Product;

let next = 1;
/* a channel-1 order here is a store order the server sent (`store`: Bastah counts commission on it) */
const order = (o: Partial<CountedOrder>): CountedOrder =>
  ({ id: next++, customer: "A", phone: "0790000001", total: 20, status: "delivered", channel: 0, created: start + DAY, ...(o.channel === 1 ? { store: true } : {}), ...o }) as CountedOrder;

describe("sectionNumbers (Report sections)", () => {
  const products = [product(1, "Rose", { brand: "Hamra", categories: ["Oils", "Perfumes"] }), product(2, "Oud")];

  it("counts sales by channel and source, and leaves test orders out", () => {
    const orders = [
      order({ channel: 1, total: 30, pay: "cash" }),
      order({ channel: 0, source: 0, total: 12 }),
      order({ channel: 0, total: 8 }),
      /* a card order on the store nobody marked paid: a test order, never counted */
      order({ channel: 1, pay: "card", total: 99 }),
    ];
    const x = sectionNumbers(orders, products, span);
    expect(x.salesByChannel.map((r) => [r.key, r.amount])).toEqual([["online", 30], ["source:0", 12], ["manual", 8]]);
    expect(x.ordersByChannel.reduce((n, r) => n + r.orders, 0)).toBe(3);
  });

  it("adds each product's value by its name today, its options, its first category and its brand", () => {
    const orders = [
      order({ items: [{ id: 1, name: "Old rose name", qty: 2, price: 10, size: "M", colour: { id: "r", ar: "أحمر", en: "Red", hex: "#f00" } }, { id: 2, name: "Oud", qty: 1, price: 5 }] }),
    ];
    const x = sectionNumbers(orders, products, span);
    expect(x.products).toEqual([{ key: "Rose", amount: 20, orders: 2 }, { key: "Oud", amount: 5, orders: 1 }]);
    expect(x.options).toHaveLength(1);
    expect(x.options[0]).toMatchObject({ name: "Rose", size: "M", colour: { en: "Red" }, amount: 20 });
    expect(x.categories.map((r) => [r.key, r.amount, r.orders])).toEqual([["Oils", 20, 1], ["Perfumes", 5, 1]]);
    expect(x.brands).toEqual([{ key: "Hamra", amount: 20, orders: 1 }]);
  });

  it("counts discounts by name, the days of the period, and the ways orders go", () => {
    const orders = [
      order({ discountNames: ["WELCOME10"], total: 18, created: start + 2 * DAY }),
      order({ coupon: { code: "OLD5", discount: 5 }, total: 15, created: start + 2 * DAY + 3_600_000 }),
      order({ status: "pending", channel: 1, pay: "cash", fulfil: "delivery", created: start + 3 * DAY }),
      order({ status: "processing", fulfil: "pickup" }),
      order({ status: "shipping", channel: 1, pay: "cash", shipBy: "dukkan" }),
    ];
    const x = sectionNumbers(orders, products, span);
    expect(x.promotions.map((r) => r.key).sort()).toEqual(["OLD5", "WELCOME10"]);
    expect(x.days).toHaveLength(7);
    expect(x.days[2]).toMatchObject({ orders: 2, sold: 2, sales: 33 });
    expect(x.ways).toEqual({ pickup: 1, dukkan: 1, own: 0, nothing: 0, none: 3 });
    /* the pending delivery order with no courier is the only open one without a way */
    expect(x.noCourier).toBe(1);
  });

  it("counts orders per customer without cancelled orders or orders with no contact", () => {
    const orders = [order({ phone: "0790000001" }), order({ phone: "+962 790000001" }), order({ phone: "0790000002" }), order({ phone: "", status: "delivered" }), order({ phone: "0790000003", status: "cancelled" })];
    const x = sectionNumbers(orders, products, span);
    expect(x.customers).toBe(2);
    expect(x.customerOrders).toBe(3);
  });
});

describe("channelOf / wayOf", () => {
  it("names the channel and the way", () => {
    expect(channelOf({ channel: 1 })).toBe("online");
    expect(channelOf({ channel: 0, source: 2 })).toBe("source:2");
    expect(channelOf({ channel: 0 })).toBe("manual");
    expect(wayOf({ fulfil: "pickup" })).toBe("pickup");
    expect(wayOf({ shipBy: "own" })).toBe("own");
    expect(wayOf({ ship: { state: "waiting" } })).toBe("dukkan");
    expect(wayOf({})).toBe("none");
    /* the server keeps 'none' for an order with nothing in it to deliver (codes, services): never "no courier" */
    expect(wayOf({ shipBy: "none" })).toBe("nothing");
    expect(wayOf({ shipBy: "none", fulfil: "pickup" })).toBe("nothing");
  });

  it("never counts an order with nothing to deliver as one with no courier (review 19 Dec 2026)", () => {
    const orders = [
      order({ status: "pending", channel: 1, pay: "cash", fulfil: "delivery", shipBy: "none" }),
      order({ status: "processing", channel: 1, pay: "cash", fulfil: "delivery", shipBy: "none" }),
      order({ status: "pending", channel: 1, pay: "cash", fulfil: "delivery" }),
    ];
    const x = sectionNumbers(orders, [], span);
    /* before: none 3, noCourier 3 */
    expect(x.ways).toMatchObject({ nothing: 2, none: 1 });
    expect(x.noCourier).toBe(1);
  });
});

describe("commissionIn", () => {
  it("takes the rate of delivered store orders' products, without delivery, and nothing on orders added by hand", () => {
    const orders = [
      order({ channel: 1, pay: "cash", total: 105, delivery: 5 }),
      order({ channel: 1, pay: "cash", total: 50, status: "shipping" }),
      order({ channel: 1, pay: "cash", total: 50, status: "refunded" }),
      order({ channel: 0, total: 200 }),
    ];
    /* 2.5% of 100 */
    expect(commissionIn(orders, span, 250)).toEqual({ fee: 2.5, rates: [250], answered: 0, adjusted: 0, base: 100, orders: 1 });
  });
  it("keeps each order's own rate, so a new store rate never changes older orders, and says when the rates differ", () => {
    const orders = [{ ...order({ channel: 1, pay: "cash", total: 100, delivery: 0 }), commissionBp: 250 }, order({ channel: 1, pay: "cash", total: 100, delivery: 0 })];
    /* the kept 2.5% on the first, the store's 5% now only on the one without a kept rate */
    expect(commissionIn(orders, span, 500)).toEqual({ fee: 7.5, rates: [250, 500], answered: 0, adjusted: 0, base: 200, orders: 2 });
  });
  it("counts what the Wallet counts: Bastah's answer to an objection, on the day the order was delivered (review 19 Dec 2026)", () => {
    const placed = start - 3 * DAY;
    const orders = [
      /* placed before the period, delivered in it: the Wallet counts it in this period */
      { ...order({ channel: 1, pay: "cash", total: 100, delivery: 0, created: placed }), commissionBp: 250, commission: 2.5, commissionAt: start + DAY },
      /* placed in the period, delivered after it: not in it */
      { ...order({ channel: 1, pay: "cash", total: 100, delivery: 0 }), commissionBp: 250, commission: 2.5, commissionAt: span.to + DAY },
      /* waived after his objection */
      { ...order({ channel: 1, pay: "cash", total: 400, delivery: 0 }), commissionBp: 250, commission: 0, commissionAnswered: true as const, commissionAt: start + DAY },
      /* corrected to 1.250 */
      { ...order({ channel: 1, pay: "cash", total: 200, delivery: 0 }), commissionBp: 250, commission: 1.25, commissionAnswered: true as const, commissionAt: start + 2 * DAY },
    ];
    /* before: 2.5 + 10 + 5 = 17.5 on the three placed in the period; the Wallet: 2.5 + 0 + 1.25 */
    expect(commissionIn(orders, span, 250)).toMatchObject({ fee: 3.75, rates: [250], answered: 2, orders: 3 });
    expect(orderCommissionOf(orders[2], 250)).toMatchObject({ fee: 0, bp: null });
  });
});

describe("net profit: the orders whose every cost is known (owner, 19 Dec 2026, R4)", () => {
  it("an order with any line of unknown cost is left out whole, with its commission: its net sales said apart", () => {
    const products = [product(1, "A", { price: 10, cost: 6 }), product(2, "B", { price: 990, cost: null })];
    const o = { ...order({ channel: 1, pay: "cash", total: 1000, delivery: 0, items: [line(1, "A", 1, 10, 6), line(2, "B", 1, 990)] }), commissionBp: 250 };
    const x = summaryFigures([o], products, span, 250);
    expect(x.figures.costUnknownSales).toBe(1000);
    expect(x.figures.costedOrders).toBe(0);
    /* the commission row keeps the whole commission; the profit has nothing costed: 0 */
    expect(x.commission.fee).toBe(25);
    expect(x.profit).toBe(0);
    /* R23: total costs cover only the costed orders (none here); the order's net sales after refunds are said apart,
       so net sales after refunds − sales with unknown cost − total costs = profit, exactly */
    expect(x.costs).toBe(0);
    expect(x.unknownCost).toBe(1000);
    expect(x.afterRefunds - x.unknownCost - x.costs).toBe(x.profit);
  });
  it("the finding's case: Oud 2 × 10 (cost 9.5) beside a costless Candle 1000 with 3.000 free delivery at 5%: the Oud order breaks even", () => {
    const products = [product(1, "Oud", { price: 10, cost: 9.5 }), product(2, "Candle", { price: 1000, cost: null })];
    const oud = { ...order({ channel: 1, pay: "cash", total: 20, delivery: 0, items: [line(1, "Oud", 2, 10, 9.5)] }), commissionBp: 500 };
    const candle = { ...order({ channel: 1, pay: "cash", total: 1000, delivery: 0, items: [line(2, "Candle", 1, 1000)] }), facts: { waived: { fee: 3, exact: true } }, commissionBp: 500 } as CountedOrder;
    const x = summaryFigures([oud, candle], products, span, 500);
    /* 20 − 19 − 1 = 0, never −53 */
    expect(x.profit).toBe(0);
    expect(x.figures.costUnknownSales).toBe(1000);
    /* one order mixing a costed and a costless line is left out whole (never 5.000 from a part of it) */
    const mixed = { ...order({ channel: 1, pay: "cash", total: 100, delivery: 0, items: [line(1, "Oud", 1, 30, 20), line(2, "Candle", 1, 70)] }), commissionBp: 500 };
    expect(summaryFigures([mixed], products, span, 500).profit).toBe(0);
    expect(summaryFigures([oud, mixed], products, span, 500).profit).toBe(0);
  });
  it("a costed order: net − cost of goods − its commission − its free delivery, after the discount", () => {
    const products = [product(1, "A", { price: 50, cost: 20 }), product(2, "B", { price: 50, cost: 10 })];
    /* 100 of products − 20 discount + 5 delivery: 80 net; 80 − 30 − 2 (2.5% of 80) */
    const o = order({ channel: 1, pay: "cash", total: 85, delivery: 5, discount: 20, items: [line(1, "A", 1, 50, 20), line(2, "B", 1, 50, 10)] });
    const x = summaryFigures([o], products, span, 250);
    expect(x.figures.costUnknownSales).toBe(0);
    expect(x.profit).toBe(48);
  });
  it("never uses today's product cost for a line: no cost saved, the cost is not known (profit 0, its sales apart)", () => {
    const products = [product(1, "A", { price: 50, cost: 20 })];
    const o = order({ total: 50, items: [line(1, "A", 1, 50)] });
    const x = summaryFigures([o], products, span, 250);
    expect(x.figures.cogs).toBe(0);
    expect(x.figures.cogsUnknown).toBe(1);
    expect(x.profit).toBe(0);
    expect(x.figures.costUnknownSales).toBe(50);
  });
});

describe("changeTone (the change badges)", () => {
  it("a rise is good news, except where lower is better", () => {
    expect(changeTone(12)).toBe("good");
    expect(changeTone(-12)).toBe("bad");
    expect(changeTone(0)).toBe("flat");
    expect(changeTone(12, true)).toBe("bad");
    expect(changeTone(-12, true)).toBe("good");
    expect(changeTone(0, true)).toBe("flat");
  });
});

describe("summaryFigures: the Summary's rows add up, all by the day placed (review round 2, 19 Dec 2026)", () => {
  /* placed 12 Dec 23:30 Jordan time (50 of a product costing 30, + 2 delivery, at 2.5%), delivered 14 Dec; seen on 19 Dec,
     "last 7 days" is 13–19 Dec and the period before 6–12 Dec */
  const now = jo(19, 12);
  const cur = rangeSpan(0, now);
  const before = previousSpan(0, now);
  const products = [product(1, "Musk", { price: 50, cost: 30 })];
  const o = {
    ...order({ channel: 1, pay: "cash", total: 52, delivery: 2, created: jo(12, 23, 30), items: [line(1, "Musk", 1, 50, 30)] }),
    commissionBp: 250,
    commission: 1.25,
    commissionAt: jo(14, 10),
  };
  const rows = (x: ReturnType<typeof summaryFigures>) => ({ net: x.figures.net, commission: x.commission.fee, costs: x.costs, profit: x.profit });

  it("counts the commission with its order's other figures, in the period it was placed", () => {
    expect(rows(summaryFigures([o], products, cur, 250))).toEqual({ net: 0, commission: 0, costs: 0, profit: 0 });
    /* net 50 (the 2 of delivery pass through), costs 30 + 1.250, profit 18.750 */
    expect(rows(summaryFigures([o], products, before, 250))).toEqual({ net: 50, commission: 1.25, costs: 31.25, profit: 18.75 });
  });
  it("keeps the Wallet's figure (by the day delivered) apart", () => {
    expect(summaryFigures([o], products, cur, 250).wallet.fee).toBe(1.25);
    expect(summaryFigures([o], products, before, 250).wallet.fee).toBe(0);
  });
  it("net sales − total costs = net profit when every line has a cost, over mixed orders", () => {
    const orders = [
      o,
      { ...order({ channel: 1, pay: "cash", total: 107.5, delivery: 3, discount: 12.5, created: jo(15, 9), items: [line(1, "Musk", 2, 50, 30), line(1, "Musk", 1, 17, 30)] }), commissionBp: 500 },
      order({ channel: 0, total: 40, delivery: 0, created: jo(16, 9), items: [line(1, "Musk", 1, 40, 30)] }),
    ];
    for (const span of [cur, before]) {
      const x = summaryFigures(orders, products, span, 250);
      expect(Math.round((x.figures.net - x.costs) * 1000) / 1000).toBe(x.profit);
    }
  });
});
