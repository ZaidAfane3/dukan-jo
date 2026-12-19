/* The numbers of «أقسام التقارير» / "Report sections" (components/ReportSections.tsx) that the shared report maths
   (storeNumbers.ts: salesFigures, ordersReport, customersReport) does not already give: sales and orders by channel, by
   product, option, category and brand, by discount, by delivery way, each day's average order, orders per customer, the
   delivery orders with no courier yet, and Bastah's commission. The same rules as storeNumbers.ts: a sale is saleState
   "sale", a card or CliQ test order (nothing charged) is never counted, an order with no saved date is in no period,
   every day is a Jordan day, and an order's money is its one split (storeNumbers.ts orderSplit).

   No React and no browser APIs, so it can be tested on its own. Money is added up in whole fils and turned back into
   JOD once at the end. */

import { orderCommission } from "./commission";
import { jordanDayNumber, jordanDays } from "./jordanTime";
import type { Product } from "./records";
import { customerKey, fromFils, isTestOrder, orderSplit, salesDay, salesFigures, saleState, toFils, type CountedOrder, type SalesFigures, type Span } from "./storeNumbers";

const inSpan = (o: Pick<CountedOrder, "created">, s: Span) => o.created > 0 && o.created >= s.from && o.created < s.to;
const inDays = (t: number, s: Span) => t > 0 && t >= s.from && t < s.to;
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
/* every amount is added up in whole fils, and turned into JOD here */
const sorted = (map: Map<string, Row>, by: "amount" | "orders" = "amount") =>
  Array.from(map.values())
    .map((r) => ({ ...r, amount: fromFils(r.amount) }))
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
  /** each Jordan day of the period, oldest first: its start, its net sales and sold orders (by salesDay), and the orders
      placed on it */
  days: { day: number; sales: number; sold: number; orders: number }[];
  /** the sold orders' net sales, and their count, by channel (channelOf) */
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
  /** the sold orders that had a discount, by its name (a code, or the name customers saw): their net sales and count */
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
  /* sold in the period: by the day its money counts on (storeNumbers.ts salesDay) */
  const sold = orders.filter((o) => isSold(o) && inDays(salesDay(o), span));

  /* the Jordan days of the period (jordanTime.ts) */
  const dayList = jordanDays(span, 400);
  const index = new Map(dayList.map((d, i) => [d.day, i]));
  const days: SectionNumbers["days"] = dayList.map((d) => ({ day: d.from, sales: 0, sold: 0, orders: 0 }));
  for (const o of placed) {
    const i = index.get(jordanDayNumber(o.created));
    if (i !== undefined) days[i].orders += 1;
  }
  for (const o of sold) {
    const i = index.get(jordanDayNumber(salesDay(o)));
    if (i === undefined) continue;
    days[i].sales += orderSplit(o).net;
    days[i].sold += 1;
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
    /* net sales, in whole fils (turned into JOD by `sorted`) */
    const net = orderSplit(o).net;
    tally(salesByChannel, channelOf(o), net);
    /* each discount the order had (an older order: its coupon's code) brought this order in */
    const names = o.discountNames?.length ? o.discountNames : o.coupon?.code ? [o.coupon.code] : [];
    for (const n of new Set(names)) tally(promotions, n, net);
    /* the products, options, categories and brands it sold (a category or brand counts the order once) */
    const seen = { category: new Set<string>(), brand: new Set<string>() };
    for (const line of o.items ?? []) {
      const p = find(line);
      const name = p?.name ?? line.name;
      const value = toFils(line.price) * line.qty;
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
    days: days.map((d) => ({ ...d, sales: fromFils(d.sales) })),
    salesByChannel: sorted(salesByChannel),
    ordersByChannel: sorted(ordersByChannel, "orders"),
    /* products by what they brought in; `orders` holds their units */
    products: sorted(byProduct).slice(0, 10),
    options: Array.from(byOption.values())
      .map((r) => ({ ...r, amount: fromFils(r.amount) }))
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
    refunded one), on its net sales (its products after the discount, without the delivery fee: storeNumbers.ts
    orderSplit). The server sends it with Bastah's answer to an objection applied (waived: 0, corrected: the corrected
    amount) and at the order's own kept rate, so a later rate change never changes older orders (owner, 18 Dec 2026); an
    order without one is worked out here the same way, at its kept rate, else `rateBp`, the store's rate now (as the
    server does). `at`: the day it counts on, as in the Wallet: the first time it was delivered. `bp`: its rate, null when
    Bastah's answer set it. `base`: the net sales it was worked out on (JOD). */
export function orderCommissionOf(o: CountedOrder & OrderCommission, rateBp: number): { fee: number; at: number; bp: number | null; base: number } | null {
  if (o.channel !== 1 || o.status !== "delivered" || isTestOrder(o)) return null;
  const bp = o.commissionBp ?? rateBp;
  const base = fromFils(orderSplit(o).net);
  return {
    fee: o.commission ?? orderCommission(base, bp),
    at: o.commissionAt ?? o.doneAt ?? o.created,
    bp: o.commissionAnswered ? null : bp,
    base,
  };
}

/** Bastah's commission in a period, with the rates it was worked out at (so the page never names one rate when the
    orders had several), how many orders Bastah's answer to an objection set, and its base: the net sales of the orders
    that owe it «أساس العمولة» (never assumed to be the period's net sales: orders he added himself owe none, the days
    can differ, and an answer to an objection waives or corrects an order's commission). `by` picks the day an order
    counts on:
    - "delivered" (the Wallet's rule): the orders delivered in the period (orderCommissionOf `at`)
    - "sold": the day its money counts on everywhere in Reports (storeNumbers.ts salesDay: until the day it became a
      sale is kept, the day it was placed), so the Summary's rows add up: net sales − total costs = net profit
    An order counts in one period only, either way. Added up in whole fils. */
export function commissionIn(
  orders: (CountedOrder & OrderCommission)[],
  span: Span,
  rateBp: number,
  by: "delivered" | "sold" = "delivered",
): { fee: number; rates: number[]; answered: number; base: number; orders: number } {
  let fee = 0;
  let base = 0;
  let count = 0;
  const rates = new Set<number>();
  let answered = 0;
  for (const o of orders) {
    const c = orderCommissionOf(o, rateBp);
    if (!c) continue;
    const day = by === "sold" ? salesDay(o) : c.at;
    if (!inDays(day, span)) continue;
    fee += toFils(c.fee);
    base += toFils(c.base);
    count += 1;
    if (c.bp === null) answered += 1;
    else rates.add(c.bp);
  }
  return { fee: fromFils(fee), rates: Array.from(rates).sort((a, b) => a - b), answered, base: fromFils(base), orders: count };
}

/** The profit and costs of a period, the one place they are worked out (the Summary, the older section reports, any
    file), in whole fils:
      total costs = cost of goods + Bastah's commission + free delivery he paid for
      net profit  = net sales − what has no known cost − total costs
    Delivery fees customers paid pass through to the courier: never a cost, never income. Sales with no known cost
    (lines with no cost saved at sale, orders with only a total) are left out of the profit with their amount said
    (`figures.costUnknownSales`), so they never show as 100% profit; the commission and free delivery are taken in full.
    profit null: something sold and no line of it has a known cost (nothing to work a profit out from). */
export function profitOf(figures: SalesFigures, commissionFils: number): { costs: number; profit: number | null; fils: { costs: number; profit: number } } {
  const f = figures.fils;
  const costs = f.cogs + commissionFils + f.freeDelivery;
  const profit = f.net - f.costUnknownSales - costs;
  const known = figures.orders === 0 || figures.products.withCost > 0;
  return { costs: fromFils(costs), profit: known ? fromFils(profit) : null, fils: { costs, profit } };
}

/** The Summary's money (components/ReportSections.tsx, and the older section reports in Reports.tsx), every row on one
    day rule, the day an order's money counts on (storeNumbers.ts salesDay), so its rows add up: gross − discounts =
    net, net + delivery = total charged, net − what has no known cost − total costs = net profit. `wallet`: the Wallet's
    commission for the same days (by the day delivered), apart, so the page can show it beside the row when they differ. */
export function summaryFigures(
  orders: (CountedOrder & OrderCommission)[],
  products: Product[],
  span: Span,
  rateBp: number,
): { figures: SalesFigures; commission: ReturnType<typeof commissionIn>; wallet: ReturnType<typeof commissionIn>; costs: number; profit: number | null } {
  const figures = salesFigures(orders, products, span);
  const commission = commissionIn(orders, span, rateBp, "sold");
  const { costs, profit } = profitOf(figures, toFils(commission.fee));
  return { figures, commission, wallet: commissionIn(orders, span, rateBp, "delivered"), costs, profit };
}
