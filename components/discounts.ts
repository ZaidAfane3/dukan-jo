/* The checkout rules of the «الخصومات» / Discounts page (13 Dec 2026): which of a store's discounts a cart gets, and how
   much each takes off. The cart (components/storefront/Cart.tsx) and the server (server/storeOrders.ts placeStoreOrder)
   both run this, so the total the customer sees is the one the server charges; the server's answer always wins (it alone
   knows the customer's earlier orders and every discount's uses).

   A discount is a coupon record (records.ts Coupon) with the Discounts fields. A coupon saved before them reads as a code
   for an amount off the whole order (or free delivery), for every customer, combined with nothing: what it always did.
   The free delivery offer saved by the old Free delivery page ("seen-freedelivery" { on, min }) still counts: it is read
   as one automatic free delivery discount (legacyFreeDelivery) until the merchant edits it on the Discounts page.

   How a cart's discounts are chosen (priceDiscounts):
   - each discount must be on, inside its dates and hours (Jordan time), not used up, allowed by Bastah (the Diwan
     switches, discountAllowed), for this customer (new or returning, once per customer) and met by the cart (its
     minimum, its products);
   - the code the customer typed is always taken when it can be; then the automatic ones, the one saving the most first,
     each only when it combines with every one already taken: two discounts go together only when each one's
     "combinations" tick the other's kind (products, the order, delivery); a free delivery whose minimum the cart doesn't
     reach takes nothing off and keeps no other discount out, and so does a typed code that takes nothing off this cart
     (free delivery on a pickup or another city, a product code a better discount beats): the total is then the one
     without it;
   - one product discount per product (the one taking the most off it), any number of order discounts (on what the
     products come to after the product discounts), one free delivery.

   No React and no browser APIs here. */

import { DISCOUNT_FEATURES, type DiscountFeatures } from "./diwan/platformSettings";
import { percentOf, roundFils } from "./moneyText";
import { fromFils, splitFils, toFils } from "./storeNumbers";
import { cleanCoupon, COUPON_CODE, countCouponUse, couponDates, count, discountType, type Coupon, type CouponRefusal, type DiscountType, type Order } from "./records";
import { KNOWN_CITIES } from "./safeOrder";
import { latin } from "./digits";
import { anyCategoryOf, renamedCategories, type CategoryItem, type CategoryRenames } from "./storefront/categories";
import { storeToday, storeTime } from "./jordanTime";

/** The three kinds a discount combines with (amount off products and buy X get Y are both product discounts) */
export type DiscountClass = "prod" | "order" | "ship";
export const classOf = (t: DiscountType): DiscountClass => (t === "bxgy" ? "prod" : t);

/** What a discount combines with. Saved before the Discounts page (no `dtype`), a coupon went with the old free delivery
    offer (the cart took both), so an old order coupon still combines with free delivery, and the old offer with
    product and order discounts; one saved from the page has its own choice. */
export function combOf(c: Coupon): NonNullable<Coupon["comb"]> {
  if (c.comb) return c.comb;
  if (c.id === LEGACY_FD_ID) return { prod: true, order: true };
  return !c.dtype && classOf(discountType(c)) === "order" ? { ship: true } : {};
}

/** Every Diwan switch on: what a store gets while the setting was never saved */
export const ALL_FEATURES: DiscountFeatures = Object.fromEntries(DISCOUNT_FEATURES.map((k) => [k, true])) as DiscountFeatures;

/** Whether Bastah's switches (Diwan > Platform settings > Discounts) allow this discount: its kind and every option it
    uses must be on. Combining is not checked here: with it off, discounts just never combine. */
export function discountAllowed(c: Coupon, f: DiscountFeatures): boolean {
  const t = discountType(c);
  /* (a switch missing from a copy saved before it existed counts as on) */
  if (f[t] === false) return false;
  if (c.method === "auto" && f.auto === false) return false;
  if (c.who && f.who === false) return false;
  if (c.oneEach && f.oneEach === false) return false;
  if (c.cities?.length && f.cities === false) return false;
  if (c.cap && f.cap === false) return false;
  if (c.minQty && f.minQty === false) return false;
  return true;
}

/** The longest prefix of a next-order coupon: 6 letters or digits are added to it for each customer's code
    (server/nextOrderCodes.ts) */
export const NEXT_PREFIX_MAX = 14;

/** A next-order coupon's terms as every code made from it works (server/nextOrderCodes.ts usableNextCode) and as it is
    allowed by Bastah (nextCouponOn): who the coupon is for (new or returning customers) and once per customer are left
    out. Each code is made for one customer, who already received an order, and works once: "new customers only" could
    never let him use it, and "once per customer" would refuse his second code because his first one (the same coupon)
    was used, after he was promised it. The Discounts page doesn't ask either for a next-order coupon; one saved before
    with them still works, without them (and Bastah switching those options off doesn't stop it). */
export function nextCodeTerms(c: Coupon): Coupon {
  const { who: _w, oneEach: _o, ...terms } = c;
  return terms;
}

/** A next-order coupon («كوبون الطلب القادم», server/nextOrderCodes.ts) still on: kept as one, switched on, allowed by
    Bastah (for the terms its codes have, nextCodeTerms). Its codes are made only while it is (giveNextCode), and they
    work only while it is and it isn't used up (usableNextCode). Its own dates are not asked: they are for the orders
    placed while it runs (runningNextCoupon). */
export function nextCouponOn(c: Coupon | undefined, f: DiscountFeatures): c is Coupon {
  return !!c && c.type === 3 && c.method !== "auto" && !!c.code && c.active && discountAllowed(nextCodeTerms(c), f);
}

/** The next-order coupon an order placed now will get a code from once it is delivered: the first one running (on,
    inside its dates, not used up), or none. The one rule for the server (server/storeOrders.ts placeStoreOrder), the
    merchant's own preview and the designer's sample thank-you (components/storefront/Cart.tsx). */
export function runningNextCoupon(list: Coupon[], f: DiscountFeatures, today = storeToday(), now = storeTime()): Coupon | null {
  return list.find((c) => nextCouponOn(c, f) && couponDates(c, today, now) === "now" && !(c.limit > 0 && c.used >= c.limit)) ?? null;
}

/** The free delivery offer the old Free delivery page saved ("seen-freedelivery"), as the automatic discount it is now.
    null when it is off, was never saved, or was moved into the discounts list (`moved`, see DiscountsPage.tsx). */
export const LEGACY_FD_ID = "free-delivery";
export function legacyFreeDelivery(raw: unknown): Coupon | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const v = raw as Record<string, unknown>;
  if (v.on !== true || v.moved === true) return null;
  const min = typeof v.min === "number" && Number.isFinite(v.min) && v.min > 0 ? roundFils(v.min) : 25;
  return legacyCoupon(min, true);
}
/** The automatic discounts the store sent the cart, checked before use. The old free delivery offer has no name of its
    own, so it is read by its id: cleanCoupon drops an automatic discount without one. */
export function sentDiscounts(list: unknown): Coupon[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((x) => {
    if (!x || typeof x !== "object" || Array.isArray(x)) return [];
    const v = x as Record<string, unknown>;
    const c = v.id === LEGACY_FD_ID ? legacyFreeDelivery({ on: v.active, min: v.minOrder }) : cleanCoupon(v);
    return c ? [c] : [];
  });
}
/** The old offer as a discount row (`on`: its switch), for the Discounts list too */
export function legacyCoupon(min: number, on: boolean): Coupon {
  return { id: LEGACY_FD_ID, type: 1, name: "", code: "", kind: "shipping", value: 0, minOrder: min, start: "", end: "", limit: 0, validDays: 0, used: 0, active: on, dtype: "ship", method: "auto" };
}

/** A discount as a customer's cart may know it: what it takes off and when, without its uses, its note or when it was
    made (the server sends these with the store and with a code that was accepted) */
export function discountTerms(c: Coupon): Coupon {
  const { used: _u, usedOnline: _o, description: _d, created: _c, limit: _l, ...rest } = c;
  return { ...rest, used: 0, limit: 0 };
}

/** One line of the cart as the discounts read it: its product, how many, the price of one, and its categories */
export type DiscountLine = { id: number; qty: number; price: number; cats?: string[] };

/** The customer, known by the mobile or email at checkout: how many orders he placed at the store before (not counting
    cancelled or refunded ones), and the discounts those orders used (ids). null: not known yet (the cart before he
    types them): a discount for new customers or once per customer is then shown, and the server decides. */
export type DiscountCustomer = { orders: number; used: string[] } | null;

export type DiscountInput = {
  /* the store's discounts (code and automatic) and the old free delivery offer if it is on */
  list: Coupon[];
  /* the code the customer typed, if any */
  code?: string;
  lines: DiscountLine[];
  /* his categories list (storefront/categories.ts): a discount on categories covers a product in one of them by any of
     its names (Arabic or English), as the cart and the server both read it */
  catList?: CategoryItem[];
  /* something in the cart is delivered, and he chose home delivery (not pickup); the city he chose (either language) */
  delivery: boolean;
  city?: string;
  /* the delivery fee before any discount; null: the store confirms it (his own courier with no fee set) */
  fee: number | null;
  customer: DiscountCustomer;
  features?: DiscountFeatures;
  /* discounts the server said this customer can't have (the cart leaves them out after its answer) */
  skip?: string[];
  /* the order is being placed (server/storeOrders.ts): a code still waiting for the cart is left out, so an order it
     took nothing off neither records it nor uses one of its uses */
  placing?: boolean;
  today?: string;
  now?: string;
};

/** One discount the cart got and what it took off (free delivery: the fee, 0 when the store confirms it) */
export type AppliedDiscount = { id: string; code: string; name: string; dtype: DiscountType; amount: number };

export type DiscountResult = {
  /* every discount taken, the code first */
  applied: AppliedDiscount[];
  /* the typed code when it was taken, or why it was not */
  coupon: Coupon | null;
  refusal: CouponRefusal | null;
  /* the code is taken but takes nothing off this cart as it is: it is kept (listed first in `applied`, 0) until it does,
     and the other discounts are the ones the cart gets without it */
  waits: boolean;
  /* off the products, and off the order */
  productOff: number;
  orderOff: number;
  /* the two together (the order's `discount`): never more than the products come to */
  discount: number;
  /* what the product discounts took off each line, by the index of input.lines (the line's own product discount, kept
     on the order line at checkout so its sales tax is worked out on what it was sold for: storeNumbers.ts orderVat) */
  lineOff: number[];
  freeDelivery: boolean;
  /* discounts left out only because of who the customer is (new / returning / used it before): the server sends them
     back so the cart can leave them out too */
  notFor: string[];
};

const isPick = (ids: number[] | undefined, id: number) => !!ids?.includes(id);

/* the lines a product discount is for: its products, or the products in its categories */
function forProducts(c: Coupon, lines: DiscountLine[], list: CategoryItem[] = []): DiscountLine[] {
  if (c.applies === "cats") return lines.filter((l) => anyCategoryOf(l.cats ?? [], c.cats, list));
  return lines.filter((l) => isPick(c.picks, l.id));
}

/* the customer's city as the English name of KNOWN_CITIES (the cities a discount keeps), or "" */
function cityKey(city: string | undefined): string {
  if (!city) return "";
  const i = KNOWN_CITIES.en.includes(city) ? KNOWN_CITIES.en.indexOf(city) : KNOWN_CITIES.ar.indexOf(city);
  return i < 0 ? "" : KNOWN_CITIES.en[i];
}

/* Is the discount running now: switched on, inside its dates and hours, not used up, allowed by Bastah (a next-order
   coupon's days count for each code made from it: server/nextOrderCodes.ts) */
function running(c: Coupon, f: DiscountFeatures, today: string, now: string): CouponRefusal | null {
  if (!c.active) return "off";
  const when = couponDates(c, today, now);
  if (when !== "now") return when;
  if (c.limit > 0 && c.used >= c.limit) return "usedUp";
  if (!discountAllowed(c, f)) return "unknown";
  return null;
}

/* Is it for this customer (unknown: yes, the server decides) */
function forCustomer(c: Coupon, who: DiscountCustomer): boolean {
  if (!who) return true;
  if (c.who === "new" && who.orders > 0) return false;
  if (c.who === "back" && who.orders === 0) return false;
  if (c.oneEach && who.used.includes(c.id)) return false;
  return true;
}

/* `percent` % taken ONCE on the total of `values` (the lines at `idx`, in JOD), never more than that total, then shared
   over those lines by value with the largest-remainder rule (splitFils) in whole fils, written into `off` */
function spreadPercent(off: number[], idx: number[], values: number[], percent: number): void {
  if (!idx.length) return;
  const total = roundFils(values.reduce((n, v) => n + v, 0));
  const take = Math.min(total, percentOf(total, percent));
  const parts = splitFils(toFils(take), values.map(toFils));
  idx.forEach((i, k) => (off[i] = fromFils(parts[k])));
}

/* What a product discount (amount off products, buy X get Y) takes off each line, by line index; null when the cart
   doesn't meet it (`why`: its minimum, or none of its products) */
function productSavings(c: Coupon, lines: DiscountLine[], list: CategoryItem[] = []): { off: number[] } | { why: "min" | "items" } {
  const off = lines.map(() => 0);
  const t = discountType(c);
  if (t === "prod") {
    const mine = forProducts(c, lines, list);
    if (!mine.length) return { why: "items" };
    /* the minimum counts the chosen products only */
    const amount = roundFils(mine.reduce((n, l) => n + l.qty * l.price, 0));
    const pieces = mine.reduce((n, l) => n + l.qty, 0);
    if ((c.minOrder > 0 && amount < c.minOrder) || ((c.minQty ?? 0) > 0 && pieces < (c.minQty ?? 0))) return { why: "min" };
    if (c.kind === "percent") {
      /* a percent is taken once on the total of its own lines, then shared over them by line value (largest remainder),
         never rounded per line and added up: the same goods on two lines or on one get the same off */
      const idx = lines.map((l, i) => (mine.includes(l) ? i : -1)).filter((i) => i >= 0);
      spreadPercent(off, idx, idx.map((i) => roundFils(lines[i].qty * lines[i].price)), c.value);
      return { off };
    }
    lines.forEach((l, i) => {
      if (!mine.includes(l)) return;
      /* a fixed amount off each piece, never more than the line */
      off[i] = Math.min(roundFils(l.qty * l.price), roundFils(l.qty * Math.min(l.price, c.value)));
    });
    return { off };
  }
  /* buy X get Y: pieces of the "buy" products earn the "get" products. A piece counts once: a product in both lists
     is either bought or got. */
  const buyIds = c.buyPicks ?? [];
  const getIds = c.getPicks ?? [];
  const bq = Math.max(1, c.buyQty ?? 1);
  const gq = Math.max(1, c.getQty ?? 1);
  let onlyBuy = 0;
  let onlyGet = 0;
  let both = 0;
  let buyAmount = 0;
  for (const l of lines) {
    const b = buyIds.includes(l.id);
    const g = getIds.includes(l.id);
    if (b) buyAmount += l.qty * l.price;
    if (b && g) both += l.qty;
    else if (b) onlyBuy += l.qty;
    else if (g) onlyGet += l.qty;
  }
  if (!onlyGet && !both) return { why: "items" };
  /* The pieces that are got k times over (`gotFor(k)`: how many of each line, null when the cart can't earn it k times):
     the cheapest first (the merchant's side, as stores usually do; at the same price one only in the "get" list first).
     A piece in both lists that is got is no longer bought, so it is got only while what is left still earns the k times
     (k x bq pieces, or k x the amount spent): `room` is what the bought pieces have to spare, in pieces or in money.
     When a cheap piece in both lists would leave too little bought, a dearer one only in the "get" list is got instead
     (buy 2 get 1, with 2 X and 1 Z: Z is free). */
  const byAmount = c.buyBy === "amt";
  const need = c.buyAmt ?? 0;
  const getOrder = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => getIds.includes(l.id))
    .sort((a, b) => a.l.price - b.l.price || Number(buyIds.includes(a.l.id)) - Number(buyIds.includes(b.l.id)));
  const gotFor = (k: number): number[] | null => {
    let room = byAmount ? roundFils(buyAmount - k * need) : onlyBuy + both - k * bq;
    if (room < 0) return null;
    const got = lines.map(() => 0);
    let left = k * gq;
    for (const { l, i } of getOrder) {
      if (left <= 0) break;
      let n = Math.min(left, l.qty);
      if (buyIds.includes(l.id)) {
        const cost = byAmount ? l.price : 1;
        if (cost > 0) n = Math.min(n, Math.floor(room / cost + 1e-9));
        room = roundFils(room - n * cost);
      }
      got[i] = n;
      left -= n;
    }
    return left > 0 ? null : got;
  };
  /* the most times k the cart earns: k x the amount spent on the "buy" products, or k x bq pieces bought, with k x gq
     pieces got, never the same piece twice */
  let times = 0;
  const most = byAmount
    ? need > 0 ? Math.min(Math.floor(roundFils(buyAmount) / need + 1e-9), Math.floor((onlyGet + both) / gq)) : 0
    : Math.floor((onlyBuy + onlyGet + both) / (bq + gq));
  for (let k = most; k >= 1; k--) {
    if (gotFor(k)) {
      times = k;
      break;
    }
  }
  if (c.perOrder) times = Math.min(times, c.perOrder);
  if (times < 1) return { why: (onlyBuy + both) > 0 ? "min" : "items" };
  /* the pieces got (gotFor above; fewer times always fit too) are the ones discounted */
  const gotN = gotFor(times) ?? [];
  if (c.getKind === "pct") {
    /* a percent is taken once on all the got pieces' total (as a product discount's percent is), then shared over
       their lines by value: never rounded per piece or per line and added up, which took a fils too many off */
    const idx = gotN.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
    spreadPercent(off, idx, idx.map((i) => roundFils(gotN[i] * lines[i].price)), c.getVal ?? 0);
    return { off };
  }
  gotN.forEach((n, i) => {
    if (!n) return;
    const l = lines[i];
    /* an amount each or free is exact per piece */
    const got = roundFils(n * l.price);
    const take = c.getKind === "each" ? n * Math.min(l.price, c.getVal ?? 0) : got;
    off[i] = roundFils(Math.min(l.qty * l.price, take));
  });
  return { off };
}

/* The minimum of an order or delivery discount: an amount (on `amount`) or a number of pieces */
const meetsMin = (c: Coupon, amount: number, pieces: number) => !(c.minOrder > 0 && amount < c.minOrder) && !((c.minQty ?? 0) > 0 && pieces < (c.minQty ?? 0));

/* what a product discount takes off, by discount, kept between tries of the same products (moreForFree) */
type Savings = Map<Coupon, ReturnType<typeof productSavings>>;

/** The discounts a cart gets (see the top of this file) */
export const priceDiscounts = (input: DiscountInput): DiscountResult => priceWith(input, new Map());

function priceWith(input: DiscountInput, saved: Savings): DiscountResult {
  const f = input.features ?? ALL_FEATURES;
  const today = input.today ?? storeToday();
  const now = input.now ?? storeTime();
  const lines = input.lines.filter((l) => l.qty > 0);
  const savings = (c: Coupon) => {
    const s = saved.get(c) ?? productSavings(c, lines, input.catList);
    saved.set(c, s);
    return s;
  };
  const subtotal = roundFils(lines.reduce((n, l) => n + l.qty * l.price, 0));
  const pieces = lines.reduce((n, l) => n + l.qty, 0);
  const skip = new Set(input.skip ?? []);
  const notFor: string[] = [];
  /* (each of input.lines: one with no pieces takes nothing) */
  const offOf = (off: number[]) => {
    let i = 0;
    return input.lines.map((l) => (l.qty > 0 ? (off[i++] ?? 0) : 0));
  };
  const empty: DiscountResult = { applied: [], coupon: null, refusal: null, waits: false, productOff: 0, orderOff: 0, discount: 0, freeDelivery: false, notFor, lineOff: input.lines.map(() => 0) };

  /* free delivery: delivered to an address, the city among its cities, and the fee within its limit */
  const shipFits = (c: Coupon): boolean => {
    if (!input.delivery) return false;
    if (c.cities?.length && !c.cities.includes(cityKey(input.city))) return false;
    if (c.cap && (input.fee === null || input.fee > c.cap)) return false;
    return true;
  };
  /* what one discount alone takes off, to rank the automatic ones (null: the cart doesn't meet it) */
  const alone = (c: Coupon): { value: number } | { why: CouponRefusal } => {
    const t = discountType(c);
    if (t === "prod" || t === "bxgy") {
      const s = savings(c);
      return "why" in s ? s : { value: s.off.reduce((a, b) => a + b, 0) };
    }
    if (t === "order") {
      if (!meetsMin(c, subtotal, pieces)) return { why: "min" };
      return { value: Math.min(subtotal, c.kind === "percent" ? percentOf(subtotal, c.value) : c.value) };
    }
    if (!shipFits(c)) return { why: "items" };
    /* (its minimum is on what is paid after the discounts it goes with, never more than the cart: a cart below it can't
       reach it, so it is not ranked above the ones it would keep out) */
    if (!meetsMin(c, subtotal, pieces)) return { why: "min" };
    return { value: input.fee ?? 0 };
  };

  /* the typed code */
  let coupon: Coupon | null = null;
  let refusal: CouponRefusal | null = null;
  const typed = input.code ? latin(input.code).replace(/\s+/g, "").toUpperCase() : "";
  if (typed) {
    /* (a next-order coupon's prefix is no code: each order gets its own, server/nextOrderCodes.ts) */
    const c = COUPON_CODE.test(typed) ? input.list.find((x) => x.method !== "auto" && x.type !== 3 && x.code.toUpperCase() === typed) : undefined;
    const why = !c ? "unknown" : running(c, f, today, now);
    if (!c || why) refusal = why ?? "unknown";
    else if (skip.has(c.id) || !forCustomer(c, input.customer)) refusal = "customer";
    else {
      const a = alone(c);
      /* free delivery the cart can't use now (pickup, or another city) is still taken: it counts once it can */
      if ("why" in a && discountType(c) !== "ship") refusal = a.why;
      else coupon = c;
    }
  }

  /* the automatic ones that run for this cart, the one saving the most first */
  const autos = input.list
    .filter((c) => c.method === "auto" && !running(c, f, today, now))
    .filter((c) => {
      if (skip.has(c.id)) return false;
      if (!forCustomer(c, input.customer)) {
        notFor.push(c.id);
        return false;
      }
      return true;
    })
    .map((c) => ({ c, a: alone(c) }))
    .filter((x): x is { c: Coupon; a: { value: number } } => "value" in x.a)
    .sort((x, y) => y.a.value - x.a.value)
    .map((x) => x.c);

  /* the code, then each automatic one that combines with every one already taken (`out`: left out, see below) */
  const pick = (code: Coupon | null, out: Set<string>): Coupon[] => {
    const chosen: Coupon[] = [];
    /* the kinds taken, and the kinds every one taken goes with: a long list is read once, not each against each */
    const taken = new Set<DiscountClass>();
    let goes: DiscountClass[] = ["prod", "order", "ship"];
    const take = (c: Coupon) => {
      chosen.push(c);
      taken.add(classOf(discountType(c)));
      goes = goes.filter((k) => combOf(c)[k]);
    };
    if (code) take(code);
    for (const c of autos) {
      if (out.has(c.id)) continue;
      const kind = classOf(discountType(c));
      if (kind === "ship" && taken.has("ship")) continue;
      /* two go together when each one ticks the other's kind */
      if (!chosen.length || (f.combine !== false && goes.includes(kind) && [...taken].every((k) => combOf(c)[k]))) take(c);
    }
    return chosen;
  };

  /* what the chosen discounts take off, each by its id */
  const settle = (chosen: Coupon[]) => {
    /* products: one discount per line, the best one */
    const lineBest = lines.map(() => ({ off: 0, id: "" }));
    for (const c of chosen) {
      const t = discountType(c);
      if (t !== "prod" && t !== "bxgy") continue;
      const s = savings(c);
      if ("why" in s) continue;
      s.off.forEach((v, i) => {
        if (v > lineBest[i].off) lineBest[i] = { off: v, id: c.id };
      });
    }
    const amountOf = new Map<string, number>();
    for (const b of lineBest) if (b.id) amountOf.set(b.id, roundFils((amountOf.get(b.id) ?? 0) + b.off));
    const productOff = roundFils(Math.min(subtotal, lineBest.reduce((n, b) => n + b.off, 0)));

    /* the order: each on what the products come to after their discounts; its minimum on the cart before any */
    const base = roundFils(subtotal - productOff);
    let orderOff = 0;
    for (const c of chosen) {
      if (discountType(c) !== "order" || !meetsMin(c, subtotal, pieces)) continue;
      const v = roundFils(Math.min(base - orderOff, c.kind === "percent" ? percentOf(base, c.value) : c.value));
      if (v > 0) {
        orderOff = roundFils(orderOff + v);
        amountOf.set(c.id, v);
      }
    }

    /* delivery: its minimum on what is paid for the products after the discounts (as the old free delivery offer did) */
    const paid = roundFils(subtotal - productOff - orderOff);
    let freeDelivery = false;
    for (const c of chosen) {
      if (discountType(c) !== "ship" || !shipFits(c) || !meetsMin(c, paid, pieces)) continue;
      freeDelivery = true;
      amountOf.set(c.id, input.fee ?? 0);
    }
    return { amountOf, productOff, orderOff, freeDelivery, lineOff: lineBest.map((b) => b.off) };
  };

  /* A free delivery the cart is delivered to but doesn't reach (its minimum is on what is paid after the discounts it
     goes with) takes nothing off, yet it kept out the discounts that don't combine with it: the discounts are chosen
     again without it, until every free delivery taken applies. `short`: the code itself is the one. */
  const work = (code: Coupon | null) => {
    const out = new Set<string>();
    for (;;) {
      const chosen = pick(code, out);
      const got = settle(chosen);
      const missed = chosen.filter((c) => discountType(c) === "ship" && !got.amountOf.has(c.id) && shipFits(c));
      const short = !!code && missed.includes(code);
      if (short || !missed.length) return { chosen, got, short };
      for (const c of missed) out.add(c.id);
    }
  };
  let done = work(coupon);
  /* A code that takes nothing off never costs the customer the discounts it doesn't combine with: they are chosen as if
     it was not typed. Free delivery under its minimum is refused for it, as any coupon; any other code waits. (Free
     delivery with the fee still to be confirmed does give something: no fee will be asked.) */
  let waits = false;
  if (coupon) {
    const gives = (done.got.amountOf.get(coupon.id) ?? 0) > 0 || (input.fee === null && done.got.amountOf.has(coupon.id));
    if (done.short) {
      coupon = null;
      refusal = "min";
    } else waits = !gives;
    if (done.short || waits) done = work(null);
    /* left out of an order being placed: not kept with it, and none of its uses spent */
    if (waits && input.placing) {
      coupon = null;
      waits = false;
    }
  }
  const { chosen } = done;
  if (!chosen.length && !waits) return { ...empty, refusal };
  const { amountOf, productOff, orderOff, freeDelivery, lineOff } = done.got;

  /* the ones that took something off (free delivery: that it applied, whatever the fee) */
  const applied: AppliedDiscount[] = chosen
    .filter((c) => amountOf.has(c.id))
    .map((c) => ({ id: c.id, code: c.method === "auto" ? "" : c.code, name: c.name, dtype: discountType(c), amount: amountOf.get(c.id) ?? 0 }));
  /* the code stays taken while it waits for the cart (free delivery chosen before the city): shown, nothing off yet */
  if (coupon && waits) applied.unshift({ id: coupon.id, code: coupon.code, name: coupon.name, dtype: discountType(coupon), amount: 0 });
  return { applied, coupon, refusal, waits, productOff, orderOff, discount: roundFils(Math.min(subtotal, productOff + orderOff)), freeDelivery, notFor, lineOff: offOf(lineOff) };
}

/** The saved discounts after an order used them: each counts one more use, by its id (`by: -1`: the order was
    cancelled or refunded, the use is given back). The same as records.ts countCouponUse, which counts a code. */
export function countDiscountUses(list: unknown[], ids: string[], o: { online?: boolean; by?: 1 | -1 } = {}): unknown[] {
  const by = o.by ?? 1;
  const set = new Set(ids);
  return list.map((c) => {
    if (!c || typeof c !== "object" || Array.isArray(c)) return c;
    const x = c as Record<string, unknown>;
    if (typeof x.id !== "string" || !set.has(x.id)) return x;
    const used = Math.max(0, (typeof x.used === "number" && x.used >= 0 ? x.used : 0) + by);
    if (!o.online) return { ...x, used };
    const online = Math.max(0, count(x.usedOnline) + by);
    const { usedOnline: _was, ...rest } = x;
    return online > 0 ? { ...rest, used, usedOnline: online } : { ...rest, used };
  });
}

/** Uses to count: of these discounts, or of the one with this code; `by` -1 gives them back */
export type UseMove = { ids?: string[]; code?: string; by: 1 | -1 };
/** The saved discounts with these uses counted */
export const usesCounted = (list: unknown[], moves: readonly UseMove[], o: { online?: boolean } = {}): unknown[] =>
  moves.reduce((l, { ids, code, by }) => (ids ? countDiscountUses(l, ids, { ...o, by }) : countCouponUse(l, code ?? "", { ...o, by })), list);

/** What a save of his own orders does to the uses of his discounts. An order from his store preview counts one of each
    discount it got while it is on (not cancelled or refunded). One that is only gone from the list gives nothing: a
    deleted order is a cancelled one first. */
export function usesMoved(before: readonly Order[], after: readonly Order[]): UseMove[] {
  const had = new Map(before.map((o) => [o.id, o]));
  const counts = (o: Order | undefined) => !!o && o.channel === 1 && o.status !== "cancelled" && o.status !== "refunded";
  return after.flatMap((o): UseMove[] => {
    const was = had.get(o.id);
    if (counts(o) === counts(was)) return [];
    const by = counts(o) ? 1 : -1;
    /* an order from before discounts were kept has its code */
    return o.discounts ? (o.discounts.length ? [{ ids: o.discounts, by }] : []) : o.coupon ? [{ code: o.coupon.code, by }] : [];
  });
}

/** A saved discount with its categories renamed, a deleted one left out; the same object when none changed */
export function renamedCats(c: unknown, r: CategoryRenames): unknown {
  const cats = c && typeof c === "object" ? (c as { cats?: unknown }).cats : null;
  if (!Array.isArray(cats) || !cats.every((x) => typeof x === "string")) return c;
  const now = renamedCategories(cats as string[], r);
  return now === cats ? c : { ...(c as object), cats: now };
}

/** The "free delivery above N" line of the store's bar and cart: the old offer, or the lowest amount of an automatic
    free delivery for everyone (every city, every customer, no fee limit, a minimum amount) running now. Off when there
    is none. */
export function freeDeliveryShown(list: Coupon[], f: DiscountFeatures = ALL_FEATURES, today = storeToday(), now = storeTime()): { on: boolean; min: number } {
  const mins = list
    .filter((c) => c.method === "auto" && discountType(c) === "ship" && !running(c, f, today, now))
    .filter((c) => !c.who && !c.oneEach && !c.cities?.length && !c.cap && !c.minQty && c.minOrder > 0)
    .map((c) => c.minOrder);
  return mins.length ? { on: true, min: Math.min(...mins) } : { on: false, min: 25 };
}

/* the most an order comes to (safeOrder ORDER_LIMITS.total), in piastres: no more than that is ever tried */
const MOST_PIASTRES = 100_000_000;
/* the most amounts where one automatic discount passes another that are tried (a store with very many discounts) */
const CROSSINGS_MAX = 200;

/** How much more in products gets this basket free delivery (0: it has it), or null when no amount does: another
    discount that doesn't combine with it always takes its place. The one amount the cart, a code's minimum, the store's
    bar and the product page say: the least that any running free delivery gives (`codeId`: the typed code's own only).
    The amount is always tried: priceDiscounts gives free delivery to the basket with one more product of that price (in
    whole piastres, as amounts are shown).
    The discounts a basket gets change only where one reaches its minimum or saves more than another. Between two such
    amounts more products never lose free delivery, so each stretch is asked at its end, and the first that has it is
    halved down to the least. */
export function moreForFree(input: DiscountInput, codeId?: string): number | null {
  const isFree = (r: DiscountResult) => r.freeDelivery && (!codeId || (r.coupon?.id === codeId && !r.waits));
  if (isFree(priceDiscounts(input))) return 0;
  const f = input.features ?? ALL_FEATURES;
  const today = input.today ?? storeToday();
  const now = input.now ?? storeTime();
  const pieces = input.lines.reduce((n, l) => n + Math.max(0, l.qty), 0);
  /* no amount is promised by an offer that asks for more pieces, or that the customer may turn out not to have */
  const list = input.list.filter((c) => c.method !== "auto" || (!running(c, f, today, now) && !(discountType(c) === "ship" && ((c.minQty ?? 0) > pieces || (!input.customer && (c.who || c.oneEach))))));
  /* the products' own savings are the same whatever is added, so they are worked out once */
  const saved: Savings = new Map();
  const free = (piastres: number) => isFree(priceWith({ ...input, list, today, now, lines: [...input.lines, { id: -1, qty: 1, price: piastres / 100 }] }, saved));

  const typed = latin(input.code ?? "").replace(/\s+/g, "").toUpperCase();
  const mine = list.filter((c) => c.method === "auto" || (!!typed && c.code.toUpperCase() === typed));
  const tried = [...input.lines.filter((l) => l.qty > 0), { id: -1, qty: 1, price: 0 }];
  const totals: number[] = [];
  const steady = [input.fee ?? 0];
  const percents: number[] = [];
  for (const c of mine) {
    const t = discountType(c);
    if (t === "prod" || t === "bxgy") {
      const s = productSavings(c, tried, input.catList);
      if ("off" in s) steady.push(roundFils(s.off.reduce((a, b) => a + b, 0)));
      continue;
    }
    if (c.minOrder > 0) totals.push(c.minOrder);
    if (t === "order") (c.kind === "percent" ? percents : steady).push(c.value);
  }
  const has = roundFils(input.lines.reduce((n, l) => n + Math.max(0, l.qty) * l.price, 0));
  const toAdd = (total: number) => Math.ceil(toFils(roundFils(total - has)) / 10);
  const inReach = (n: number) => n > 1 && n < MOST_PIASTRES;
  /* a percent passes a steady saving where it comes to as much, a half fils either way (percentOf rounds) */
  const crossings = [...steady, ...percents.filter((p) => p > 0).flatMap((p) => [...new Set(steady)].flatMap((v) => [((v - 0.0005) * 100) / p, ((v + 0.0005) * 100) / p]))];
  const passes = [...new Set(crossings.map(toAdd))].filter(inReach).sort((a, b) => a - b).slice(0, CROSSINGS_MAX);
  const starts = [...new Set([1, ...totals.map(toAdd).filter(inReach), ...passes])].sort((a, b) => a - b);
  for (let i = 0; i < starts.length; i++) {
    let low = starts[i];
    let high = (starts[i + 1] ?? MOST_PIASTRES + 1) - 1;
    if (!free(high)) continue;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (free(mid)) high = mid;
      else low = mid + 1;
    }
    return high / 100;
  }
  return null;
}

/** A discount's words for the order: its code, or the name customers saw */
export const appliedLabel = (a: Pick<AppliedDiscount, "code" | "name">) => a.code || a.name;
