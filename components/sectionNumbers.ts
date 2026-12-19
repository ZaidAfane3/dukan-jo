/* The numbers of «أقسام التقارير» / "Report sections" (components/ReportSections.tsx) that the shared report maths
   (storeNumbers.ts: salesFigures, ordersReport, customersReport) does not already give: sales and orders by channel, by
   product, option, category and brand, by discount, by delivery way, each day's average order, orders per customer, the
   delivery orders with no courier yet, and Bastah's commission. The same rules as storeNumbers.ts: a sale is saleState
   "sale", a card or CliQ test order (nothing charged) is never counted, an order with no saved date is in no period,
   every day is a Jordan day, and an order's money is its one split (storeNumbers.ts orderSplit).

   No React and no browser APIs, so it can be tested on its own. Money is added up in whole fils and turned back into
   JOD once at the end. */

import { commissionMoves, orderCommission } from "./commission";
import { jordanDayNumber, jordanDays } from "./jordanTime";
import { owesMovesOf } from "./orderFacts";
import { FREE_DELIVERY_OFFER, type Order, type Product } from "./records";
import { customerTotals, freeDeliveryEntries, fromFils, isTestOrder, orderAt, orderCogs, orderSplit, orderVat, refundsIn, saleEntries, salesDay, salesFigures, soldIn, toFils, type CountedOrder, type SalesFigures, type Span } from "./storeNumbers";

const inSpan = (o: Pick<CountedOrder, "created">, s: Span) => o.created > 0 && o.created >= s.from && o.created < s.to;
const inDays = (t: number, s: Span) => t > 0 && t >= s.from && t < s.to;

/** The names an order's discounts go by on the discount card and in the files: the discounts that took money off
    (discountNames) and the free delivery ones (shipNames: owner, 19 Dec 2026, free delivery offers are discounts too);
    an older order with neither: its coupon's code */
export function promotionNames(o: Pick<Order, "discountNames" | "shipNames" | "coupon">): string[] {
  const names = [...(o.discountNames ?? []), ...(o.shipNames ?? [])];
  return Array.from(new Set(names.length ? names : o.coupon?.code ? [o.coupon.code] : []));
}

/** A discount's name as the card and the files write it: the store's older automatic free delivery offer (no code, no
    name: records.ts FREE_DELIVERY_OFFER) as the Discounts page names that kind, «توصيل مجاني» / "Free delivery" */
export const promotionName = (key: string, lang: "ar" | "en"): string => (key === FREE_DELIVERY_OFFER ? FREE_DELIVERY_WORDS[lang] : key);
/* the Discounts page's own name of the kind (discountsContent.ts types.ship.t; kept here so this file stays free of React,
   a test holds them equal) */
export const FREE_DELIVERY_WORDS = { ar: "توصيل مجاني", en: "Free delivery" } as const;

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
  sortRows(Array.from(map.values()).map((r) => ({ ...r, amount: fromFils(r.amount) })), by);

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
  /** the sold orders that had a discount (a free delivery one too), by its name (a code, or the name customers saw):
      their net sales and count */
  promotions: Row[];
  /** every order placed (not test orders), by delivery way ("nothing": nothing in it to deliver) */
  ways: Record<Way, number>;
  /** delivery orders still open (not delivered, cancelled or refunded) with no courier chosen */
  noCourier: number;
  /** customers who bought in the period (by phone or email), and their orders that became sales in it (storeNumbers.ts
      customerTotals, as customersReport counts them) */
  customers: number;
  customerOrders: number;
};

/** How many products and options the sections show (the lists keep every one) */
export const SECTION_TOP = 10;

/** The rows by key in the sections' order (most amount first, then most orders, then by key): the one sort sectionNumbers
    and a period made of saved months use */
export const sortRows = (rows: Row[], by: "amount" | "orders" = "amount"): Row[] => rows.sort((a, b) => b[by] - a[by] || b.orders - a.orders || a.key.localeCompare(b.key));
/** The options in their order (most amount first, then most units) */
export const sortOptions = <T extends Row>(rows: T[]): T[] => rows.sort((a, b) => b.amount - a.amount || b.orders - a.orders);

export function sectionNumbers(orders: CountedOrder[], products: Product[], span: Span): SectionNumbers {
  const find = productFinder(products);
  /* placed in the period, as they stood at its end (storeNumbers.ts orderAt): a closed period never changes */
  const placed = orders.filter((o) => inSpan(o, span)).map((o) => orderAt(o, span.to)).filter((o) => !isTestOrder(o));
  /* sold in the period: the orders that became sales in it (storeNumbers.ts soldIn), whatever they are now */
  const sold = orders.filter((o) => soldIn(o, span));

  /* the Jordan days of the period (jordanTime.ts), however many */
  const dayList = jordanDays(span, Infinity);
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
    for (const n of promotionNames(o)) tally(promotions, n, net);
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
  const { people } = customerTotals(orders, span);
  let customerOrders = 0;
  for (const p of people.values()) customerOrders += p.orders;

  return {
    days: days.map((d) => ({ ...d, sales: fromFils(d.sales) })),
    salesByChannel: sorted(salesByChannel),
    ordersByChannel: sorted(ordersByChannel, "orders"),
    /* products by what they brought in; `orders` holds their units. Every one (the page shows the first SECTION_TOP),
       so the months of a quarter or a year add up (components/closedMonths.ts) */
    products: sorted(byProduct),
    options: sortOptions(Array.from(byOption.values()).map((r) => ({ ...r, amount: fromFils(r.amount) }))),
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
    set it and when Bastah gave that answer (`commissionAnsweredAt`), and the time it counts from. `store`: a store order
    Bastah counts commission on, one the server sent (or the platform tour's made-up store orders); an order from his own
    store preview, kept only in his browser, owes none (the Wallet never sees it: owner, 19 Dec 2026). */
export type OrderCommission = { commissionBp?: number; commission?: number; commissionAnswered?: true; commissionAnsweredAt?: number; commissionAt?: number; store?: true };

/** A store order Bastah counts commission on (the Wallet's orders: store_orders), never one he keeps himself */
export const owesCommission = (o: Pick<CountedOrder, "channel"> & OrderCommission): boolean => o.channel === 1 && o.store === true;

/** One order's Bastah commission as the Wallet counts it now (server/commission.ts ledger), or null when it owes none
    now: a store order (owesCommission) delivered (an order he added himself or from his store preview owes none, nor
    does a test order or a refunded one), on its net sales (its products after the discount, without the delivery fee:
    storeNumbers.ts orderSplit). The server sends it with Bastah's answer to an objection applied (waived: 0, corrected:
    the corrected amount) and at the order's own kept rate, so a later rate change never changes older orders (owner, 18
    Dec 2026); an order without one is worked out here the same way, at its kept rate, else `rateBp`, the store's rate
    now (as the server does). `at`: the day it counts on, as in the Wallet: the first time it was delivered. `bp`: its
    rate, null when Bastah's answer set it. `base`: the net sales it was worked out on (JOD). Per order only: a period's
    commission is commissionIn, where an answer is its own entry on the answer day. */
export function orderCommissionOf(o: CountedOrder & OrderCommission, rateBp: number): { fee: number; at: number; bp: number | null; base: number } | null {
  if (!owesCommission(o) || o.status !== "delivered" || isTestOrder(o)) return null;
  const bp = o.commissionBp ?? rateBp;
  const base = fromFils(orderSplit(o).net);
  return {
    fee: o.commission ?? orderCommission(base, bp),
    at: o.commissionAt ?? o.doneAt ?? o.created,
    bp: o.commissionAnswered ? null : bp,
    base,
  };
}

/** A store order's commission entries (owner, 19 Dec 2026: "last week's data never changes"; components/commission.ts
    commissionMoves, the one rule): `d` +1 each time it began to owe commission (delivered and paid), −1 each time it
    stopped (refunded, cancelled or moved back), each on its own day, from its status history (orderFacts.ts owes), so a
    refund after a period gives the commission back in the period of the refund and never changes the one before; and
    `d` 0: Bastah's answer to an objection on it (waived or corrected), the difference it made (answer − its commission
    before), on the day Bastah answered, so a later answer never changes the period the order was delivered in. An order
    whose history is not known goes by what it is now: one entry on the day it counts from (`by` "delivered": the day
    delivered; "sold": the day it became a sale), if it owes now (and its answer on its day). `fee`: the signed amount
    the entry adds (JOD); `bp`: the rate, null when Bastah's answer set it; `base`: the signed net sales it adds to the
    commission base (0 for an answer). */
export function commissionEntries(o: CountedOrder & OrderCommission, rateBp: number, by: "delivered" | "sold" = "delivered"): { at: number; d: 1 | -1 | 0; fee: number; bp: number | null; base: number }[] {
  if (!owesCommission(o)) return [];
  const bp = o.commissionBp ?? rateBp;
  const baseFils = orderSplit(o).net;
  /* its commission before any answer (at its kept rate), and Bastah's answer with its day */
  const was = o.commissionAnswered ? orderCommission(fromFils(baseFils), bp) : (o.commission ?? orderCommission(fromFils(baseFils), bp));
  const answer = o.commissionAnswered && o.commission !== undefined ? { fee: o.commission, at: o.commissionAnsweredAt ?? null } : null;
  let moves = owesMovesOf(o);
  if (moves === null) {
    const c = orderCommissionOf(o, rateBp);
    if (!c) return [];
    const at = by === "sold" ? salesDay(o) : c.at;
    /* (an answer dated before the day it counts on: on that day, so it never lands before the order itself) */
    moves = [{ at: answer?.at != null && answer.at < at ? answer.at : at, on: true }];
  }
  return commissionMoves(moves, was, answer).map((m) => ({
    at: m.at,
    d: m.d,
    fee: fromFils(m.fils),
    bp: m.answered ? null : bp,
    base: m.d === 0 ? 0 : fromFils(m.d * baseFils),
  }));
}

/** Bastah's commission in a period, with the rates it was worked out at (so the page never names one rate when the
    orders had several), how many orders Bastah's answer to an objection set, and its base: the net sales of the orders
    that owe it «أساس العمولة» (never assumed to be the period's net sales: orders he added himself owe none, the days
    can differ). Each order's entries in the period (commissionEntries): one that stopped owing in it (refunded,
    cancelled, moved back) gives its commission back there, and Bastah's answers given in it to objections change it
    there (`adjusted`: their sum, usually below 0, also inside `fee`). `by` is the day an order with no known history
    counts on (see commissionEntries). Added up in whole fils. */
export function commissionIn(
  orders: (CountedOrder & OrderCommission)[],
  span: Span,
  rateBp: number,
  by: "delivered" | "sold" = "delivered",
): { fee: number; rates: number[]; answered: number; adjusted: number; base: number; orders: number } {
  let fee = 0;
  let base = 0;
  let count = 0;
  let adjusted = 0;
  const rates = new Set<number>();
  let answered = 0;
  for (const o of orders) {
    for (const c of commissionEntries(o, rateBp, by)) {
      if (!inDays(c.at, span)) continue;
      fee += toFils(c.fee);
      base += toFils(c.base);
      count += c.d;
      if (c.d === 0) {
        adjusted += toFils(c.fee);
        answered += 1;
        continue;
      }
      if (c.d < 0) continue;
      if (c.bp === null) answered += 1;
      else rates.add(c.bp);
    }
  }
  return { fee: fromFils(fee), rates: Array.from(rates).sort((a, b) => a - b), answered, adjusted: fromFils(adjusted), base: fromFils(base), orders: count };
}

/** One order's profit entries, each on its own day, in whole fils (owner, 19 Dec 2026, the ONE profit identity:
    profit = net sales after refunds − total costs, where total costs are exactly the cost rows shown), or null when any
    of its lines has no cost kept at sale (or it has only a total): such an order is left out of the profit entirely,
    with all its later entries. The entries:
    - its sale (storeNumbers.ts saleEntries): + its net sales − its cost of goods − the sales tax inside it, on the day it
      became a sale; each later move out of a sale (a refund, a cancel or a move back) the same taken off on its day (the
      goods come back, the tax is given back), and a move back into a sale put back on its day;
    - its free delivery (storeNumbers.ts freeDeliveryEntries): − on the sale day, given back on the day a sale that never
      went out was cancelled;
    - Bastah's commission (commissionEntries, the very entries of the Commission row): − each time it began to owe, + each
      time it was given back, and Bastah's answers to objections on their own days. An order that never owed has none.
    Delivery fees customers paid pass through: never a cost, never income. */
export function profitEntries(o: CountedOrder & OrderCommission, rateBp: number): { at: number; fils: number }[] | null {
  const s = orderSplit(o);
  if (s.totalOnly) return null;
  const c = orderCogs(o);
  if (!c.complete) return null;
  const margin = s.net - c.fils - (orderVat(o) ?? 0);
  const out: { at: number; fils: number }[] = [];
  for (const e of saleEntries(o)) out.push({ at: e.at, fils: e.d * margin });
  for (const e of freeDeliveryEntries(o)) out.push({ at: e.at, fils: -e.fils });
  for (const e of commissionEntries(o, rateBp, "sold")) out.push({ at: e.at, fils: -toFils(e.fee) });
  return out;
}

/** One order's profit over all time in whole fils (profitEntries added up), or null when a cost is not known */
export function orderProfit(o: CountedOrder & OrderCommission, rateBp: number): number | null {
  const es = profitEntries(o, rateBp);
  return es === null ? null : es.reduce((n, e) => n + e.fils, 0);
}

/** The profit of `span` and the figures that make it, in whole fils (owner, 20 Dec 2026, R13 + R23: ONE identity
    whatever costs are known):
      net sales after refunds − sales with unknown cost − total costs = profit, exactly, on every day and any period.
    - `profit`: the profit entries in it (profitEntries) of the orders whose every cost is known;
    - `costs`: those orders' costs only: their cost of goods (less the goods coming back), sales tax due, free delivery
      and Bastah's commission, each entry on its own day (the commission, sales tax and free delivery of an order whose
      cost is not known are not in it: they show in their own rows, which cover every order);
    - `cogs`: those orders' cost of goods (less the goods coming back, `cogsBack`);
    - `unknown`: «مبيعات بتكلفة غير معروفة (خارج الربح)»: the net sales after refunds of the orders with a cost not known
      (their sale on its day, a refund taken off on its day), left out of the profit whole;
    - `costed`: the orders that became sales in it with every cost known; `unknownSold`: the net sales of those that
      became sales in it with a cost not known;
    - `withEntries`: the orders with every cost known that have any entry in it (a sale, a refund, commission, free
      delivery), so a profit is shown; 0: nothing in it has a known cost (how to see a profit);
    - `estimated`: some of the free delivery inside `costs` and `profit` is an estimate (his own courier); the free
      delivery of an order whose cost is not known is in neither, so it never marks them (finding 6 of 20 Dec 2026).
    A period with none costed has a profit of 0. Any period is the sum of its days, and a closed one never changes. */
export function profitIn(
  orders: (CountedOrder & OrderCommission)[],
  span: Span,
  rateBp: number,
): { profit: number; costs: number; cogs: number; cogsBack: number; unknown: number; costed: number; unknownSold: number; withEntries: number; estimated: boolean } {
  let profit = 0;
  let costs = 0;
  let cogs = 0;
  let cogsBack = 0;
  let unknown = 0;
  let unknownSold = 0;
  let costed = 0;
  let withEntries = 0;
  let estimated = false;
  for (const o of orders) {
    const s = orderSplit(o);
    const c = s.totalOnly ? null : orderCogs(o);
    const known = c !== null && c.complete;
    const sales = saleEntries(o);
    if (!known) {
      /* left out of the profit whole: its net sales after refunds in the period, said apart */
      for (let i = 0; i < sales.length; i++) {
        const e = sales[i];
        if (!inDays(e.at, span)) continue;
        unknown += e.d * s.net;
        if (i === 0) unknownSold += s.net;
      }
      continue;
    }
    if (soldIn(o, span)) costed += 1;
    const tax = orderVat(o) ?? 0;
    let any = false;
    for (const e of sales) {
      if (!inDays(e.at, span)) continue;
      any = true;
      profit += e.d * (s.net - c.fils - tax);
      costs += e.d * (c.fils + tax);
      cogs += e.d * c.fils;
      if (e.d < 0) cogsBack += c.fils;
      else if (e !== sales[0]) cogsBack -= c.fils;
    }
    for (const e of freeDeliveryEntries(o)) {
      if (!inDays(e.at, span)) continue;
      any = true;
      if (!e.exact) estimated = true;
      profit -= e.fils;
      costs += e.fils;
    }
    for (const e of commissionEntries(o, rateBp, "sold")) {
      if (!inDays(e.at, span)) continue;
      any = true;
      const f = toFils(e.fee);
      profit -= f;
      costs += f;
    }
    if (any) withEntries += 1;
  }
  return { profit, costs, cogs, cogsBack, unknown, costed, unknownSold, withEntries, estimated };
}

/** The Summary's money (components/ReportSections.tsx, the older Reports view, the Sales file), the one identity
    (owner, 19-20 Dec 2026): gross − discounts = net; net + delivery = total charged; net − refunds = net sales after
    refunds; and net sales after refunds − sales with unknown cost − total costs = profit, to the fils, on every day and
    any period (profitIn: total costs and profit cover only the orders whose every cost is known; the others' net sales
    after refunds are `unknownCost`). The cost rows shown: cost of goods (those orders, less the goods coming back);
    Bastah's commission (`commission`: every order, the same dated entries as the Wallet: owes, back, answers); free
    delivery he paid for (`freeDelivery`: every order); the sales tax due (`vat`: every order, a store registered for
    sales tax: the tax inside its sales less the tax given back with refunds; null when no order of the period kept a
    rate). Every entry on its own day, so any period is the sum of its days and a closed one never changes. `wallet`:
    the Wallet's commission for the same days, apart (left out with `wallet: false`, for the files that never show it).
    `estimated`: some of the free delivery row is an estimate (his own courier); `costsEstimated`: some of the free
    delivery inside total costs and profit is (profitIn: only the orders whose every cost is known);
    `costedEntries`: the orders with every cost known that have anything in these days (0: no profit to show).
    `asOf`: the moment the orders placed in `span` are read at for what is still on its way (salesFigures). */
export function summaryFigures(
  orders: (CountedOrder & OrderCommission)[],
  products: Product[],
  span: Span,
  rateBp: number,
  opts: { asOf?: number; wallet?: boolean } = {},
): {
  figures: SalesFigures;
  commission: ReturnType<typeof commissionIn>;
  wallet: ReturnType<typeof commissionIn>;
  cogs: number;
  cogsBack: number;
  freeDelivery: number;
  vat: number | null;
  vatRefunds: number;
  costs: number;
  profit: number;
  unknownCost: number;
  estimated: boolean;
  costsEstimated: boolean;
  costedEntries: number;
  refunds: ReturnType<typeof refundsIn>;
  afterRefunds: number;
} {
  const figures = salesFigures(orders, products, span, opts.asOf ?? span.to);
  const commission = commissionIn(orders, span, rateBp, "sold");
  const refunds = refundsIn(orders, span);
  const p = profitIn(orders, span, rateBp);
  const vat = figures.vat === null && !refunds.vat ? null : toFils(figures.vat ?? 0) - toFils(refunds.vat);
  return {
    figures,
    commission,
    wallet: opts.wallet === false ? commission : commissionIn(orders, span, rateBp, "delivered"),
    cogs: fromFils(p.cogs),
    cogsBack: fromFils(p.cogsBack),
    freeDelivery: figures.freeDelivery,
    vat: vat === null ? null : fromFils(vat),
    vatRefunds: refunds.vat,
    costs: fromFils(p.costs),
    profit: fromFils(p.profit),
    unknownCost: fromFils(p.unknown),
    estimated: figures.freeDeliveryEstimated,
    costsEstimated: p.estimated,
    costedEntries: p.withEntries,
    refunds,
    afterRefunds: fromFils(figures.fils.net - toFils(refunds.net)),
  };
}
