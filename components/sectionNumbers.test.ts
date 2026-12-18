import { describe, expect, it } from "vitest";
import type { Product } from "./records";
import { channelOf, commissionIn, sectionNumbers, wayOf } from "./sectionNumbers";
import type { CountedOrder } from "./storeNumbers";

const DAY = 86_400_000;
const start = new Date(2026, 11, 1).getTime();
const span = { from: start, to: start + 7 * DAY };

const product = (id: number, name: string, extra: Partial<Product> = {}): Product =>
  ({ id, name, price: 10, sale: null, cost: 4, categories: ["Perfumes"], category: "Perfumes", brand: "", description: "", quantity: 5, hidden: false, featured: false, shipping: true, lowAt: 2, restockMin: 0, restockPct: 100, created: 0, ...extra }) as Product;

let next = 1;
const order = (o: Partial<CountedOrder>): CountedOrder =>
  ({ id: next++, customer: "A", phone: "0790000001", total: 20, status: "delivered", channel: 0, created: start + DAY, ...o }) as CountedOrder;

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
    expect(x.ways).toEqual({ pickup: 1, dukkan: 1, own: 0, none: 3 });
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
    expect(commissionIn(orders, span, 250)).toBe(2.5);
  });
  it("keeps each order's own rate, so a new store rate never changes older orders", () => {
    const orders = [{ ...order({ channel: 1, pay: "cash", total: 100, delivery: 0 }), commissionBp: 250 }, order({ channel: 1, pay: "cash", total: 100, delivery: 0 })];
    /* the kept 2.5% on the first, the store's 5% now only on the one without a kept rate */
    expect(commissionIn(orders, span, 500)).toBe(7.5);
  });
});
