/* The numbers of «أقسام التقارير» / "Report sections" (components/ReportSections.tsx) that the shared report maths
   (storeNumbers.ts: salesFigures, ordersReport, customersReport) does not already give: sales and orders by channel, by
   product, option, category and brand, by discount, by delivery way, each day's average order, orders per customer, the
   delivery orders with no courier yet, and Bastah's commission. The same rules as storeNumbers.ts: a sale is saleState
   "sale", a card or CliQ test order (nothing charged) is never counted, an order with no saved date is in no period.

   No React and no browser APIs, so it can be tested on its own. Money is rounded to fils at the end, never on the way. */

import { orderCommission } from "./commission";
import { roundFils } from "./moneyText";
import type { Product } from "./records";
import { customerKey, isTestOrder, salesFigures, saleState, type CountedOrder, type SalesFigures, type Span } from "./storeNumbers";

const inSpan = (o: Pick<CountedOrder, "created">, s: Span) => o.created > 0 && o.created >= s.from && o.created < s.to;
const isSold = (o: CountedOrder) => saleState(o) === "sale";

/** One row of a list: what it is, its amount or count, and how many orders it came from */
export type Row = { key: string; amount: number; orders: number };

/* adds to a row by its key, keeping the order rows were first met in (sorted at the end) */
function tally(map: Map<string, Row>, key: string, amount: number, orders = 1) {
  const r = map.get(key) ?? { key, amount: 0, orders: 0 };
  r.amount += amount;
  r.orders += orders;
  map.set(key, r);
}
const sorted = (map: Map<string, Row>, by: "amount" | "orders" = "amount") =>
  Array.from(map.values())
    .map((r) => ({ ...r, amount: roundFils(r.amount) }))
    .sort((a, b) => b[by] - a[by] || b.orders - a.orders || a.key.localeCompare(b.key));

/** Where an order came from: "online" (the store's own page), or an order he added himself by where the customer asked
    for it ("source:N", ordersContent sources) or with no source saved ("manual") */
export const channelOf = (o: Pick<CountedOrder, "channel" | "source">) => (o.channel === 1 ? "online" : typeof o.source === "number" ? `source:${o.source}` : "manual");

/** How an order reaches the customer: picked up, Bastah Ship, his own courier, nothing to deliver, or no courier chosen
    yet (the order panel's «الطريقة», OrderBoard.tsx: a store order Bastah Ship has taken carries `ship`). "nothing": a
    store order with nothing in it to deliver (only codes, services...), which the server keeps as ship_by 'none'
    (server/storeOrders.ts placeStoreOrder): no courier is ever needed, so it is never "none" (no courier chosen yet) */
export type Way = "pickup" | "dukkan" | "own" | "nothing" | "none";
export function wayOf(o: Pick<CountedOrder, "fulfil" | "shipBy"> & { ship?: unknown }): Way {
  if (o.shipBy === "none") return "nothing";
  if (o.fulfil === "pickup" || o.shipBy === "pickup") return "pickup";
  if (o.shipBy === "dukkan" || o.shipBy === "own") return o.shipBy;
  return o.ship ? "dukkan" : "none";
}

/** The product a line was, by its id, else by its exact name (storeNumbers.ts productOf); products in the bin are gone */
function productFinder(products: Product[]) {
  const live = products.filter((p) => !p.deletedAt);
  const byId = new Map(live.map((p) => [p.id, p]));
  const byName = new Map(live.map((p) => [p.name, p]));
  return (line: { id?: number; name: string }) => (line.id !== undefined ? byId.get(line.id) : undefined) ?? byName.get(line.name);
}

export type SectionNumbers = {
  /** each day of the period, oldest first: its start, what its sold orders brought in and how many they were */
  days: { day: number; sales: number; sold: number; orders: number }[];
  /** what the sold orders brought in, and their count, by channel (channelOf) */
  salesByChannel: Row[];
  /** every order placed (not test orders), by channel: `orders` is the count */
  ordersByChannel: Row[];
  /** what each product sold for (price × quantity, before discounts), by its name today; `orders` here is units */
  products: Row[];
  /** the same by option: key is `name\u0000colour id\u0000size`, with the colour's names apart */
  options: (Row & { name: string; colour?: { ar: string; en: string }; size?: string })[];
  /** by the product's first category ("" when it has none, or the product is gone) */
  categories: Row[];
  /** by the brand he wrote on the product (products with no brand are left out) */
  brands: Row[];
  /** the sold orders that had a discount, by its name (a code, or the name customers saw): their totals and count */
  promotions: Row[];
  /** every order placed (not test orders), by delivery way ("nothing": nothing in it to deliver) */
  ways: Record<Way, number>;
  /** delivery orders still open (not delivered, cancelled or refunded) with no courier chosen */
  noCourier: number;
  /** customers who bought (by phone or email), and the orders they placed (cancelled and refunded ones left out) */
  customers: number;
  customerOrders: number;
};

export function sectionNumbers(orders: CountedOrder[], products: Product[], span: Span): SectionNumbers {
  const find = productFinder(products);
  const placed = orders.filter((o) => inSpan(o, span) && !isTestOrder(o));
  const sold = placed.filter(isSold);

  /* the days of the period, built from the calendar (storeNumbers.ts ordersReport) */
  const days: SectionNumbers["days"] = [];
  const start = new Date(span.from);
  const index = new Map<number, number>();
  for (let i = 0; i <= 366; i++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i).getTime();
    if (day >= span.to) break;
    index.set(day, days.length);
    days.push({ day, sales: 0, sold: 0, orders: 0 });
  }
  const dayOf = (t: number) => {
    const d = new Date(t);
    return index.get(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime());
  };
  for (const o of placed) {
    const i = dayOf(o.created);
    if (i === undefined) continue;
    days[i].orders += 1;
    if (isSold(o)) {
      days[i].sales += o.total;
      days[i].sold += 1;
    }
  }

  const salesByChannel = new Map<string, Row>();
  const ordersByChannel = new Map<string, Row>();
  const byProduct = new Map<string, Row>();
  const byOption = new Map<string, Row & { name: string; colour?: { ar: string; en: string }; size?: string }>();
  const byCategory = new Map<string, Row>();
  const byBrand = new Map<string, Row>();
  const promotions = new Map<string, Row>();
  const ways: Record<Way, number> = { pickup: 0, dukkan: 0, own: 0, nothing: 0, none: 0 };
  let noCourier = 0;

  for (const o of placed) {
    tally(ordersByChannel, channelOf(o), 0);
    const way = wayOf(o);
    ways[way] += 1;
    if (way === "none" && (o.status === "pending" || o.status === "review" || o.status === "processing" || o.status === "shipping")) noCourier += 1;
  }

  for (const o of sold) {
    tally(salesByChannel, channelOf(o), o.total);
    /* each discount the order had (an older order: its coupon's code) brought this order in */
    const names = o.discountNames?.length ? o.discountNames : o.coupon?.code ? [o.coupon.code] : [];
    for (const n of new Set(names)) tally(promotions, n, o.total);
    /* the products, options, categories and brands it sold (a category or brand counts the order once) */
    const seen = { category: new Set<string>(), brand: new Set<string>() };
    for (const line of o.items ?? []) {
      const p = find(line);
      const name = p?.name ?? line.name;
      const value = line.price * line.qty;
      tally(byProduct, name, value, line.qty);
      if (line.colour || line.size) {
        const key = `${name}\u0000${line.colour?.id ?? ""}\u0000${line.size ?? ""}`;
        const r = byOption.get(key) ?? { key, amount: 0, orders: 0, name, ...(line.colour ? { colour: { ar: line.colour.ar, en: line.colour.en } } : {}), ...(line.size ? { size: line.size } : {}) };
        r.amount += value;
        r.orders += line.qty;
        byOption.set(key, r);
      }
      const cat = p?.categories?.[0] ?? p?.category ?? "";
      tally(byCategory, cat, value, seen.category.has(cat) ? 0 : 1);
      seen.category.add(cat);
      const brand = (p?.brand ?? "").trim();
      if (brand) {
        tally(byBrand, brand, value, seen.brand.has(brand) ? 0 : 1);
        seen.brand.add(brand);
      }
    }
  }

  /* the customers who bought: as customersReport counts them (phone, else email; orders with neither belong to no one) */
  const people = new Set<string>();
  let customerOrders = 0;
  for (const o of placed) {
    if (o.status === "cancelled" || o.status === "refunded") continue;
    const k = customerKey(o);
    if (!k) continue;
    people.add(k);
    customerOrders += 1;
  }

  return {
    days: days.map((d) => ({ ...d, sales: roundFils(d.sales) })),
    salesByChannel: sorted(salesByChannel),
    ordersByChannel: sorted(ordersByChannel, "orders"),
    /* products by what they brought in; `orders` holds their units */
    products: sorted(byProduct).slice(0, 10),
    options: Array.from(byOption.values())
      .map((r) => ({ ...r, amount: roundFils(r.amount) }))
      .sort((a, b) => b.amount - a.amount || b.orders - a.orders)
      .slice(0, 10),
    categories: sorted(byCategory),
    brands: sorted(byBrand),
    promotions: sorted(promotions),
    ways,
    noCourier,
    customers: people.size,
    customerOrders,
  };
}

/** What the server sends with a store order about Bastah's commission (server/storeOrders.ts MerchantStoreOrder): the
    rate kept with it, and once delivered its commission as the Wallet counts it, whether Bastah's answer to an objection
    set it, and the time it counts from */
export type OrderCommission = { commissionBp?: number; commission?: number; commissionAnswered?: true; commissionAt?: number };

/** One order's Bastah commission as the Wallet counts it (server/commission.ts ledger), or null when it owes none: an
    order placed on his online store and delivered (an order he added himself owes none, nor does a test order or a
    refunded one), on its products after the discount without the delivery fee. The server sends it with Bastah's answer
    to an objection applied (waived: 0, corrected: the corrected amount) and at the order's own kept rate, so a later rate
    change never changes older orders (owner, 18 Dec 2026); an order without one is worked out here the same way, at its
    kept rate, else `rateBp`, the store's rate now (as the server does). `at`: the day it counts on, as in the Wallet:
    the first time it was delivered. `bp`: its rate, null when Bastah's answer set it. */
export function orderCommissionOf(o: CountedOrder & OrderCommission, rateBp: number): { fee: number; at: number; bp: number | null } | null {
  if (o.channel !== 1 || o.status !== "delivered" || isTestOrder(o)) return null;
  const bp = o.commissionBp ?? rateBp;
  return {
    fee: o.commission ?? orderCommission(o.total - (o.delivery ?? 0), bp),
    at: o.commissionAt ?? o.doneAt ?? o.created,
    bp: o.commissionAnswered ? null : bp,
  };
}

/** Bastah's commission in a period, with the rates it was worked out at (so the page never names one rate when the
    orders had several) and how many orders Bastah's answer to an objection set. `by` picks the day an order counts on:
    - "delivered" (the Wallet's rule): the orders delivered in the period (orderCommissionOf `at`)
    - "placed": the orders placed in the period, the day salesFigures counts every sale, cost and profit on (net sales,
      cost of goods, delivery fees, costedFee), so the Summary's rows add up: net sales − total costs = net profit
    An order counts in one period only, either way. */
export function commissionIn(
  orders: (CountedOrder & OrderCommission)[],
  span: Span,
  rateBp: number,
  by: "delivered" | "placed" = "delivered",
): { fee: number; rates: number[]; answered: number } {
  let n = 0;
  const rates = new Set<number>();
  let answered = 0;
  for (const o of orders) {
    const c = orderCommissionOf(o, rateBp);
    const day = by === "placed" ? o.created : c?.at ?? 0;
    if (!c || !(day > 0 && day >= span.from && day < span.to)) continue;
    n += c.fee;
    if (c.bp === null) answered += 1;
    else rates.add(c.bp);
  }
  return { fee: roundFils(n), rates: Array.from(rates).sort((a, b) => a - b), answered };
}


/** The Summary tab's money (components/ReportSections.tsx), every row on one day rule, the day the order was placed (as
    salesFigures counts sales, costs and profit everywhere in Reports), so its rows add up: net sales − total costs =
    net profit (plus what was paid for products with no cost price, less its commission, which the profit leaves out:
    `figures.costless`). `wallet`: the Wallet's commission for the same days (by the day delivered), apart, so the page
    can show it beside the row when the two differ. */
export function summaryFigures(
  orders: (CountedOrder & OrderCommission)[],
  products: Product[],
  span: Span,
  rateBp: number,
): { figures: SalesFigures; commission: ReturnType<typeof commissionIn>; wallet: ReturnType<typeof commissionIn>; costs: number; profit: number | null } {
  /* each order's commission, for the profit's share of it on the products with a cost (salesFigures costedFee) */
  const figures = salesFigures(orders, products, span, (o) => orderCommissionOf(o, rateBp)?.fee ?? 0);
  const commission = commissionIn(orders, span, rateBp, "placed");
  return {
    figures,
    commission,
    wallet: commissionIn(orders, span, rateBp, "delivered"),
    costs: roundFils(figures.cogs + (figures.shipping ?? 0) + commission.fee),
    /* the profit is made of the products with a cost price only, so it takes only their share of the commission (a
       product with no cost price is not in it, nor is the commission on it) */
    profit: figures.profit === null ? null : roundFils(figures.profit - figures.costedFee),
  };
}
