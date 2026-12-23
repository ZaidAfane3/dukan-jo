/* The rules for what a store visitor sends: the cart, the checkout form and the newsletter email.

   Visitors are strangers, so nothing they send is trusted: the cart only says which products and how many,
   and the prices, the stock and the total always come from the store's own catalog. Today the browser runs
   these rules; once Bastah has a backend, the server must run the same functions on its own catalog before
   it saves an order. No React and no browser APIs in this file, so the server can import it as it is. */

import { isJordanMobile, jordanMobile } from "./phone";
import { cleanLine, cleanMoney, cleanParagraph, cleanText, MONEY_MAX, visibleLength } from "./safe";
import { lineNames, type LineNames } from "./productWords";
import { roundFils } from "./moneyText";
import { FAST_LEVELS, LEVEL_NAMES, type Bi, type DeliveryRules, type BastahShip, type ShipLevel } from "./diwan/platformSettings";

export const ORDER_LIMITS = {
  name: 80,
  address: 200,
  note: 300,
  /* the customer's note for the courier («ملاحظات التوصيل»), a delivered order only */
  deliveryNote: 200,
  email: 120,
  /* the most of one product (or one size) in a single order: its stock, never more than the most stock a product can
     have (stock() below), and the most different products */
  qty: 1_000_000,
  /* a product with no limit on its stock: at most this many of it in one order */
  unlimitedQty: 999,
  lines: 50,
  /* no price in JOD can be higher than this: the product form's own limit, so a price it takes can always be bought */
  price: MONEY_MAX,
  /* no order's products can come to more than this, in JOD (the most any amount in a store can be) */
  total: MONEY_MAX,
};

/** The cities orders are delivered to today. Anything else sent as a city for a new order is refused. */
export const CITIES = {
  ar: ["عمّان", "إربد", "السلط"],
  en: ["Amman", "Irbid", "Salt"],
};

/** A list of cities with Amman first, always (owner, 22 Dec 2026), and the rest in their own order. `name`: a city's
    name, in either language. */
export const ammanFirst = <T,>(list: readonly T[], name: (x: T) => string): T[] => {
  const amman = (x: T) => name(x) === KNOWN_CITIES.en[0] || name(x) === KNOWN_CITIES.ar[0];
  return [...list.filter(amman), ...list.filter((x) => !amman(x))];
};

/** Every city an order may have been saved with (orders placed when more cities were offered keep theirs) */
export const KNOWN_CITIES = {
  ar: ["عمّان", "الزرقاء", "إربد", "السلط", "مادبا", "العقبة", "جرش", "عجلون", "المفرق", "الكرك", "الطفيلة", "معان"],
  en: ["Amman", "Zarqa", "Irbid", "Salt", "Madaba", "Aqaba", "Jerash", "Ajloun", "Mafraq", "Karak", "Tafilah", "Ma'an"],
};

/** A city saved on an order (in either language) */
export const isKnownCity = (s: unknown): s is string => typeof s === "string" && (KNOWN_CITIES.en.includes(s) || KNOWN_CITIES.ar.includes(s));

/** How the order reaches the customer. Pickup is offered only when the store allows it. */
export const FULFILS = ["delivery", "pickup"] as const;
export type Fulfil = (typeof FULFILS)[number];

/** The cities a merchant with his own courier delivers to, from the list he saved (the English names of KNOWN_CITIES, as
    the Delivery page and the setup save them), in both languages. Nothing saved (stores from before he could choose), or
    nothing left that is on the list: every city. */
export function ownCities(saved: unknown): { en: string[]; ar: string[] } {
  const picked = Array.isArray(saved) ? KNOWN_CITIES.en.map((_, i) => i).filter((i) => saved.includes(KNOWN_CITIES.en[i])) : [];
  const at = picked.length ? picked : KNOWN_CITIES.en.map((_, i) => i);
  return { en: at.map((i) => KNOWN_CITIES.en[i]), ar: at.map((i) => KNOWN_CITIES.ar[i]) };
}

/** A merchant's delivery cities as they are saved: the English names of KNOWN_CITIES he picked, each once, in the list's
    order (an empty list is not a choice: the pages ask for at least one) */
export const savedCities = (v: unknown): string[] => (Array.isArray(v) ? KNOWN_CITIES.en.filter((c) => v.includes(c)) : []);

/** The cities a store's checkout offers for delivery. With Bastah Ship: the cities Ship serves, as Bastah's staff set
    them in Diwan. With his own courier: the cities he chose on the Delivery page or in setup (`own`, see ownCities; none
    saved: every city). No choice made yet: none (home delivery is not offered, see storeDelivery). The checkout
    (Cart.tsx) and the server (server/storeOrders.ts) take the list from here, so they accept the same cities; the
    add-order form (Orders.tsx) takes every city when he has no choice yet (he types his own order). An order already
    placed keeps its city when he takes that city off later. */
export const deliveryCities = (mode: "own" | "seen" | null | undefined, ship: { en: readonly string[]; ar: readonly string[] }, own?: unknown): { en: readonly string[]; ar: readonly string[] } =>
  mode === "own" ? ownCities(own) : mode === "seen" ? ship : { en: [], ar: [] };

/** What a store's checkout offers for home delivery, the same on the page (Cart.tsx) and on the server
    (server/storeOrders.ts). null: he has not chosen how he delivers yet, so home delivery is not offered at all (only
    pickup when he offers it; neither: no order can be placed, the server answers "no-delivery"). Otherwise the cities
    (deliveryCities) and the fee per order: his own courier's fee as saved (none ever set: null, the store confirms it,
    never "Free"), or Bastah Ship's price from Diwan. No city to deliver to (Bastah Ship with every city taken off in
    Diwan): null too, so the checkout says the store has not set up delivery yet instead of an empty list of cities. */
export function storeDelivery(
  mode: "own" | "seen" | null | undefined,
  ship: { price: number; cities: { en: readonly string[]; ar: readonly string[] } },
  own: { fee?: number; cities?: unknown } = {},
): { cities: { en: readonly string[]; ar: readonly string[] }; fee: number | null } | null {
  if (mode !== "own" && mode !== "seen") return null;
  const cities = deliveryCities(mode, ship.cities, own.cities);
  if (!cities.en.length) return null;
  return {
    cities,
    fee: mode === "own" ? (typeof own.fee === "number" && Number.isFinite(own.fee) ? toFils(own.fee) : null) : toFils(ship.price),
  };
}

/** With his own courier: his own options his free delivery covers, as saved (shipping.free): ids of his options only,
    each once. Not saved: Diwan's default (freeKeys). */
export const savedFreeOwn = (v: unknown, options: readonly Pick<OwnSpeed, "id">[]): string[] | undefined => (Array.isArray(v) ? options.map((o) => o.id).filter((id) => v.includes(id)) : undefined);

/** The speeds a store's free delivery covers besides standard (standard always is), the same on the page (Cart.tsx, the
    Delivery page) and on the server (server/storeOrders.ts). Bastah Ship: none, a free delivery order always goes at the
    standard speed (owner, 22 Dec 2026). His own courier: the options he chose (savedFreeOwn) while Diwan lets merchants
    choose (rules.freeChoice), else Diwan's default (rules.freeDefault.own: all of them). Keys as speedKey gives them. */
export function freeKeys(mode: "own" | "seen" | null | undefined, shipping: { free?: unknown; options?: unknown } | null | undefined, rules: DeliveryRules): string[] {
  if (mode !== "own") return [];
  const options = savedOwnSpeeds(shipping?.options);
  const chosen = rules.freeChoice ? savedFreeOwn(shipping?.free, options) : undefined;
  return chosen ?? (rules.freeDefault.own ? options.map((o) => o.id) : []);
}

/** Whether free delivery (a free delivery discount the cart reaches) covers this speed: standard always, another one
    when it is among `keys` (freeKeys). No speed (pickup, nothing to choose): yes, as before speeds. */
export const freeCovers = (keys: readonly string[], speed: SpeedOffer | null | undefined): boolean => !speed || speedKey(speed) === "standard" || keys.includes(speedKey(speed));

/* ---------- a merchant's own courier's delivery options (owner, 14 Dec 2026) ----------
   "Optional, they have one and they fill it as they want": with his own courier a merchant may add his own options
   beside his standard fee, each with a name and a time he writes (both languages), a price, and on or off. Diwan
   switches the whole feature (dukkan_ship.rules.ownSpeeds) and caps how many a checkout offers (rules.ownMax). */
export type OwnSpeed = { id: string; name: Bi; price: number; time: Bi; on: boolean };
/** The longest name and time, the highest price (JOD, his own fee's cap), and the most options kept in a setup */
export const OWN_SPEED_LIMITS = { name: 40, time: 60, price: 100, most: 8 };
/** An option's id: "o" and a few letters or digits, never one of Bastah Ship's speed names */
export const OWN_SPEED_ID = /^o[0-9a-z]{1,12}$/;

/** His own options as saved (shipping.options): each with a good id (once), a name in both languages, a price from 0 to
    the cap with at most 3 decimals, a time in both languages or in neither, and on or off. Anything else is left out,
    never guessed; at most OWN_SPEED_LIMITS.most. */
export function savedOwnSpeeds(v: unknown): OwnSpeed[] {
  if (!Array.isArray(v)) return [];
  const out: OwnSpeed[] = [];
  for (const x of v) {
    if (out.length >= OWN_SPEED_LIMITS.most) break;
    if (!x || typeof x !== "object" || Array.isArray(x)) continue;
    const o = x as Record<string, unknown>;
    if (typeof o.id !== "string" || !OWN_SPEED_ID.test(o.id) || out.some((y) => y.id === o.id)) continue;
    const n = o.name && typeof o.name === "object" ? (o.name as Record<string, unknown>) : {};
    const t = o.time && typeof o.time === "object" ? (o.time as Record<string, unknown>) : {};
    const name = { en: cleanLine(n.en, OWN_SPEED_LIMITS.name), ar: cleanLine(n.ar, OWN_SPEED_LIMITS.name) };
    const time = { en: cleanLine(t.en, OWN_SPEED_LIMITS.time), ar: cleanLine(t.ar, OWN_SPEED_LIMITS.time) };
    const price = cleanMoney(typeof o.price === "number" ? String(o.price) : o.price, OWN_SPEED_LIMITS.price);
    if (!visibleLength(name.en) || !visibleLength(name.ar) || price === "" || !visibleLength(time.en) !== !visibleLength(time.ar)) continue;
    out.push({ id: o.id, name, price: Number(price), time, on: o.on !== false });
  }
  return out;
}

/** A speed's key, the one the checkout sends and the server checks: Bastah Ship's level, or the id of his own option */
export const speedKey = (o: SpeedOffer): string => o.key ?? o.level;
/** A speed's name for the customer and the merchant: his own option's, else Bastah's name of the level */
export const speedName = (o: SpeedOffer, lang: "en" | "ar"): string => (o.name ? o.name[lang] : LEVEL_NAMES[o.level][lang]);

/** The options a customer of a store delivering with its own courier can pick, standard first: standard always (his
    fee, `fee`; null: none set, the store confirms it: `open`), then his own options that are on, while Diwan has the
    feature on, at most Diwan's cap (rules.ownMax), in his order. The checkout shows these and the server accepts only
    these, each priced from his saved setup, never from the browser. */
export function ownSpeeds(shipping: { options?: unknown } | null | undefined, fee: number | null, rules: DeliveryRules): SpeedOffer[] {
  const out: SpeedOffer[] = [{ level: "standard", fee: fee === null ? 0 : toFils(fee), time: { en: "", ar: "" }, ...(fee === null ? { open: true } : {}) }];
  if (!rules.ownSpeeds) return out;
  for (const o of savedOwnSpeeds(shipping?.options).filter((x) => x.on).slice(0, rules.ownMax)) {
    /* drawn with the faster truck: they are his extra options, whatever he calls them */
    out.push({ level: "express", key: o.id, name: o.name, fee: toFils(o.price), time: o.time });
  }
  return out;
}

/** The hour it is now in Jordan (Asia/Amman, 0-23): same day delivery stops at its cut-off hour there, wherever the
    server or the customer's phone is */
export function jordanHour(now: number = Date.now()): number {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Amman", hour: "2-digit", hourCycle: "h23" }).format(new Date(now)));
  return Number.isFinite(h) ? h % 24 : new Date(now).getUTCHours();
}

/** One delivery speed a customer can pick: which, its fee and the time it takes, as Diwan wrote it. A merchant's own
    courier option (ownSpeeds) also has its `key` (its id), its `name` as he wrote it, and its picture `level`; `open`:
    his standard fee was never set, the store confirms it (never "Free"). */
export type SpeedOffer = { level: ShipLevel; fee: number; time: Bi; key?: string; name?: Bi; open?: boolean };

/** The Bastah Ship speeds a customer of this store can pick for this city now, standard first: standard always (the
    city is one Bastah Ship serves: storeDelivery checks that), express and same day when Bastah's team has them on (the
    merchant can't switch one off: owner, 22 Dec 2026), the speed choice is on in Diwan (levels.on) and they run in the city; same day only before its cut-off hour, Jordan
    time. The checkout (storefront/Cart.tsx) shows these and the server (server/storeOrders.ts) accepts only these, each
    priced from Diwan's settings, never from the browser. No city yet: every speed that runs in at least one city. */
/* (`anyHour`: leave the cut-off out, to tell whether only the hour keeps same day away) */
export function shipSpeeds(ship: Pick<BastahShip, "price" | "cities" | "levels">, city: string, now: number = Date.now(), anyHour = false): SpeedOffer[] {
  const served = city ? ship.cities.find((c) => c.en === city || c.ar === city) : undefined;
  const out: SpeedOffer[] = [{ level: "standard", fee: toFils(ship.price), time: ship.levels.standard.time }];
  /* Diwan switched the speed choice off as a whole: standard only */
  if (!ship.levels.on) return out;
  for (const k of FAST_LEVELS) {
    const l = ship.levels[k];
    if (!l.on) continue;
    const runs = l.cities === null ? ship.cities.length > 0 : city ? !!served && l.cities.includes(served.en) : l.cities.length > 0;
    if (!runs) continue;
    if (k === "sameDay" && !anyHour && jordanHour(now) >= ship.levels.sameDay.cutoff) continue;
    out.push({ level: k, fee: toFils(l.price), time: l.time });
  }
  return out;
}

/** Same day would be offered for this city now but for its cut-off: the checkout says it is back tomorrow */
export function sameDayPast(ship: Pick<BastahShip, "price" | "cities" | "levels">, city: string, now: number = Date.now()): boolean {
  if (!city || jordanHour(now) < ship.levels.sameDay.cutoff) return false;
  return shipSpeeds(ship, city, now, true).some((x) => x.level === "sameDay");
}

/** The delivery way a store's checkout goes by: the merchant's own choice, Bastah Ship or his own courier. Nothing is ever
    chosen for him (owner, 16 Dec 2026: "make him choose himself the shipping, ours or his"): a store with no choice saved
    offers no home delivery (null), only pickup when he allows it, and is not ready to sell without pickup (readyToSell
    "delivery"). The public store (server/publicStore.ts), the order (server/storeOrders.ts) and his own preview all ask
    this, so the checkout offers what the server accepts. */
export const checkoutShipMode = (setup: { pickup?: boolean; shipping?: { mode?: "own" | "seen" | null } | null } | null | undefined): "own" | "seen" | null => {
  const mode = setup?.shipping?.mode;
  return mode === "own" || mode === "seen" ? mode : null;
};

/** How the order can reach the customer at this store: delivery when storeDelivery offers it, pickup when he allows it.
    Neither: the store hasn't set up delivery, no order is taken. */
export const storeFulfils = (delivery: boolean, pickup: boolean): Fulfil[] => [...(delivery ? (["delivery"] as const) : []), ...(pickup ? (["pickup"] as const) : [])];

/** A city orders are delivered to now (in either language): Bastah Ship's cities from Diwan when given, else the list above. */
export const isCity = (s: unknown, list: { en: readonly string[]; ar: readonly string[] } = CITIES): s is string =>
  typeof s === "string" && (list.en.includes(s) || list.ar.includes(s));

/** A choice from a list kept in two languages (a city) in the language of the page. It is saved in the language it was chosen
    in, so it is found in either; a value that is not on the list comes back as it was. */
export function inLang(v: string, list: { en: readonly string[]; ar: readonly string[] }, lang: "en" | "ar"): string {
  const i = list.en.includes(v) ? list.en.indexOf(v) : list.ar.indexOf(v);
  return i < 0 ? v : list[lang][i] ?? v;
}

/** What a picker of that list shows and what is sent, in the language of the page: "" (its prompt) for a value the list no
    longer has. A native select given a value that is not one of its options shows its first one instead. */
export const pickedIn = (v: string, list: { en: readonly string[]; ar: readonly string[] }, lang: "en" | "ar"): string => (isCity(v, list) ? inLang(v, list, lang) : "");

export const PAYMENTS = ["cliq", "cash", "card"] as const;
export type Payment = (typeof PAYMENTS)[number];

/** The ways to pay a merchant chose for his store, as saved in his setup (`pays`): only known ways, each once, in the
    checkout's order. Not saved (undefined: a store from before he could choose): undefined, every way Bastah has on. An
    empty list (a new store that has not chosen yet) stays empty. */
export const savedPays = (v: unknown): Payment[] | undefined => (Array.isArray(v) ? PAYMENTS.filter((p) => v.includes(p)) : undefined);

/** The ways a store's customer can pay now, the same on the page (Cart.tsx) and on the server (server/storeOrders.ts):
    the ones Bastah has on (Diwan, `dukkanOn`) that the merchant chose (`chosen`, see savedPays; not saved: all of
    Bastah's). None: the store can't take orders. */
export const orderPays = (bastahOn: readonly Payment[], chosen: readonly Payment[] | undefined): Payment[] =>
  PAYMENTS.filter((p) => bastahOn.includes(p) && (chosen === undefined || chosen.includes(p)));

/** What a store still needs before it can sell: "pay" (no way to pay is on: orderPays is empty) and "delivery" (no way
    for customers to get their orders: pickup is off and there is no valid delivery choice). */
export type SellNeed = "pay" | "delivery" | "setup";

/** How many first-time setup steps there are (Onboarding): all of them must be marked done before a store can go live */
export const SETUP_STEPS = 6;

/** The setup step where he chooses how orders are delivered (Onboarding ShippingStep), by its number (1 to SETUP_STEPS) */
export const SHIP_STEP = 5;

/** Whether the shipping step has what it needs beyond its Done: with his own courier, a proof sent for it (`courierProof`,
    see readyToSell; left out, not counted). Bastah Ship and pickup need none. */
export const shipStepProved = (setup: { shipping?: { mode?: "own" | "seen" | null } | null } | null | undefined, courierProof?: boolean): boolean =>
  setup?.shipping?.mode !== "own" || courierProof !== false;

/** The parts of a saved setup (setup.ts SavedSetup, safeAccount cleanSetup) that decide whether the store can sell */
type SellSetup = {
  done?: readonly boolean[];
  pays?: readonly Payment[];
  pickup?: boolean;
  shipping?: { mode?: "own" | "seen" | null; name?: string; phone?: string; fee?: number; cities?: unknown } | null;
} | null | undefined;

/** Whether a store is ready to sell, the same on every page and on the server: at least one way to pay is on (his
    choice of the ways Bastah has on in Diwan, orderPays; no choice saved: every way Bastah has on), and customers have
    a way to get their orders: pickup on, or a delivery choice storeDelivery offers with at least one city (Bastah Ship:
    a city Ship serves in Diwan; his own courier: the courier's name and Jordan mobile as the Delivery page asks, and his
    cities; the fee may be left for the store to confirm). A store that is not ready can't be made live (the designer's
    first save, the profile menu's open switch, app/api/store PUT "not-ready"); a live one is never taken offline by it,
    but he can't make a change that leaves it so. `platform`: what Diwan has on now (platformPublic storePays and
    shipCityLists on the pages; server/storeOrders.ts sellPlatform on the server). */
/* `courierApproved`: whether Diwan approved his own courier's proof (server/courierProof.ts). Only the server knows; left
   out (the browser's own check) it is not counted. Until it is approved his own courier does not deliver (testing T-5),
   so a store with only that and no pickup can't take an order and can't go live (owner decision 2026-11-23).
   `courierProof`: whether his own courier has a proof sent, waiting for Bastah's review or approved for it (sellWhy.ts
   proofSent). The shipping step can't be finished with his own courier and no proof (owner decision 2026-12-04), so
   without one that step counts as not done: "setup", which only stops a store going live the first time (liveMissing),
   never one already live. A store that saved his own courier before the proof was asked is told to send one (step
   SHIP_STEP), not taken offline. Left out (the tour, a page that did not read his proofs) it is not counted. */
export function readyToSell(setup: SellSetup, platform: { pays: readonly Payment[]; shipCities: { en: readonly string[]; ar: readonly string[] }; courierApproved?: boolean; courierProof?: boolean }): { ok: boolean; missing: SellNeed[] } {
  const missing: SellNeed[] = [];
  if (orderPays(platform.pays, setup?.pays ? savedPays(setup.pays) : undefined).length === 0) missing.push("pay");
  const ship = setup?.shipping;
  const offer = storeDelivery(ship?.mode, { price: 0, cities: platform.shipCities }, { fee: ship?.fee, cities: ship?.cities });
  const courierOk = ship?.mode !== "own" || (visibleLength(ship.name ?? "") >= 2 && isJordanMobile(ship.phone ?? "") && platform.courierApproved !== false);
  const delivers = !!offer && offer.cities.en.length > 0 && courierOk;
  if (setup?.pickup !== true && !delivers) missing.push("delivery");
  /* every setup step finished (its Done pressed), not only the ones selling needs */
  const done = setup?.done ?? [];
  if (done.length < SETUP_STEPS || done.slice(0, SETUP_STEPS).some((d) => d !== true) || !shipStepProved(setup, platform.courierProof)) missing.push("setup");
  return { ok: missing.length === 0, missing };
}

/** What a store that was live (its design saved once) still needs to take orders, from readyToSell's `missing`: setup
    steps left don't stop it (only going live the first time needs them). A way for customers to get their orders always
    counts: a store with no delivery choice and no pickup is not ready, nothing delivers for it by default (owner, 16 Dec
    2026). The same rule keeps a live store selling (its pages, ReadyToSell) and lets a paused one open again
    (app/api/store PUT). */
export const liveMissing = (missing: SellNeed[]): SellNeed[] => missing.filter((m) => m !== "setup");

/* ============================== catalog ============================== */

/** Amounts in JOD are kept to the fils (3 decimals), half a fils going up: the one rule of moneyText.ts roundFils, so
    the cart in the browser and the server's order pricing (priceCart, server/storeOrders.ts) round alike. */
export const toFils = roundFils;

/** A price that can be charged: a finite amount from 0 up to the limit, otherwise null. */
export function money(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= ORDER_LIMITS.price ? toFils(v) : null;
}

/** How many the store has: a whole number of 0 or more. Anything else counts as none. */
export function stock(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 1_000_000) : 0;
}

/** The stock a product with no limit counts as: never sold out and never "only a few left". A visitor can still
    order at most ORDER_LIMITS.unlimitedQty of it at a time (lineMost). */
export const UNLIMITED_STOCK = 1_000_000;

/** The stock had no limit. Saved products say so with `unlimited: true`. Products saved before that flag existed
    used a quantity of exactly 9999 to mean "unlimited" (the old setup choice), so a product without the flag and
    with that quantity is read as unlimited too. Once saved again it carries the flag, and 9999 is a real count. */
export function isUnlimited(p: { unlimited?: unknown; quantity?: unknown }): boolean {
  if (typeof p.unlimited === "boolean") return p.unlimited;
  return p.unlimited === undefined && Number(p.quantity) === 9999;
}

/** The most pieces a product can be given as a set number (owner, 14 Dec 2026). A merchant who types more than this is
    selling something he doesn't run out of, so the product becomes unlimited: the stock box does it as he types
    (StockChoice.tsx) and the server does it again when it keeps a save (server/storeOrders.ts bigStockUnlimited).
    Products saved with more before this rule keep their number. */
export const LIMITED_STOCK_MAX = 999;

/** What kind of product it is. It decides what the product form asks: clothing and shoes have sizes (with a stock for
    each size), digital codes / gift cards and services are not shipped. Old products have none: "standard". */
export const PRODUCT_KINDS = ["standard", "clothing", "shoes", "digital", "service"] as const;
export type ProductKind = (typeof PRODUCT_KINDS)[number];
export const productKind = (v: unknown): ProductKind => (PRODUCT_KINDS.includes(v as ProductKind) ? (v as ProductKind) : "standard");
/** The kind is sold in sizes, each with its own stock */
export const kindHasSizes = (k: ProductKind) => k === "clothing" || k === "shoes";
/** The kind is something delivered to an address (a code, a gift card or a service is not) */
export const kindShips = (k: ProductKind) => k !== "digital" && k !== "service";
/** A saved product is delivered to an address: its kind ships (kindShips) and he did not switch "Needs shipping" off
    (`shipping: false`, the product form). Products saved before that switch ship. A cart of only products that don't
    ship has no delivery fee and asks no city or address, the same in the cart (Cart.tsx) and on the server
    (server/storeOrders.ts); a cart with one product that ships is delivered as usual. */
export const productShips = (p: { kind?: unknown; shipping?: unknown }) => kindShips(productKind(p.kind)) && p.shipping !== false;

/** One size of a product and how many of it the store has. `was`: the names it had before the merchant renamed it
    (renamedSizes), so the orders, baskets and "Remind me" requests that name it the old way still find it (sizeOf) */
export type SizeStock = { name: string; quantity: number; was?: string[] };
export const SIZE_MAX = { name: 12, count: 30, was: 5 };
/** A size's name as it is saved: one short line cleaned like every other name (no hidden marks, no < or >), or "" */
export const sizeName = (v: unknown): string => cleanLine(v, SIZE_MAX.name);
/* the name as it was kept before sizes were cleaned (capitals aside): two saved sizes that only became the same by the
   cleaning ("<40" and "40") differ here, and are counted together as one, so none of their stock is lost */
const sizeAsKept = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, SIZE_MAX.name).toLowerCase() : "");
/** Two sizes are the same size when their names differ only in capitals or spaces ("M", "m", " M ", "X L" and "XL"):
    a product can't have both, or one of them would lose its stock */
export const sizeKey = (v: unknown) => sizeName(v).toLowerCase().replace(/\s/g, "");
/** The first size named twice in a list (see sizeKey), as he typed it, or "" when each size has its own name */
export function sizeTwice(sizes: unknown): string {
  if (!Array.isArray(sizes)) return "";
  const seen = new Set<string>();
  for (const x of sizes) {
    const name = x && typeof x === "object" ? sizeName((x as { name?: unknown }).name) : "";
    if (!name) continue;
    if (seen.has(sizeKey(name))) return name;
    seen.add(sizeKey(name));
  }
  return "";
}
/** A save of the products (`incoming`) that names a size twice in a product sold in sizes, where the server's copy of
    that product (`stored`) does not already have exactly those sizes (an old product saved that way before this rule is
    not held against a save that leaves it as it is). The server refuses such a save. */
export function newSizeTwice(incoming: unknown[], stored: unknown[]): boolean {
  const before = new Map<number, string>();
  for (const s of stored) {
    const id = s && typeof s === "object" && !Array.isArray(s) ? productId((s as Record<string, unknown>).id) : null;
    if (id !== null) before.set(id, JSON.stringify((s as Record<string, unknown>).sizes ?? null));
  }
  return incoming.some((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
    const p = raw as Record<string, unknown>;
    if (!kindHasSizes(productKind(p.kind)) || !sizeTwice(p.sizes)) return false;
    const id = productId(p.id);
    return id === null || before.get(id) !== JSON.stringify(p.sizes ?? null);
  });
}
/* each size's old names as they are kept: never one a size of the product has now (that size is the one it names), nor one
   an earlier size of the list keeps; the last few */
function withOldNames(sizes: SizeStock[], old: unknown[]): SizeStock[] {
  if (!old.some((v) => Array.isArray(v) && v.length)) return sizes;
  const taken = new Set(sizes.map((z) => sizeKey(z.name)));
  return sizes.map((z, i) => {
    const names: string[] = [];
    /* the newest first, so the last few are kept */
    for (const v of (Array.isArray(old[i]) ? (old[i] as unknown[]) : []).slice(-4 * SIZE_MAX.was).reverse()) {
      const n = sizeName(v);
      if (!n || taken.has(sizeKey(n)) || names.length >= SIZE_MAX.was) continue;
      taken.add(sizeKey(n));
      names.unshift(n);
    }
    return names.length ? { ...z, was: names } : z;
  });
}
/** The sizes as a form saves them: a row he renamed (`from`: the name it had when the form opened) keeps that name among
    its old ones. A row he added has no `from`, so a size deleted and another added are never one size. */
export function renamedSizes(rows: { name: string; quantity: number; from?: string; was?: string[] }[]): SizeStock[] {
  return withOldNames(
    rows.map(({ name, quantity }) => ({ name, quantity })),
    rows.map((z) => [...(z.was ?? []), ...(z.from && sizeKey(z.from) !== sizeKey(z.name) ? [z.from] : [])]),
  );
}
/** The sizes of a product (only a kind sold in sizes has them): each named once, with a whole stock */
export function productSizes(p: { kind?: unknown; sizes?: unknown }): SizeStock[] {
  if (!kindHasSizes(productKind(p.kind)) || !Array.isArray(p.sizes)) return [];
  const seen = new Map<string, { at: SizeStock; kept: Set<string> }>();
  const out: SizeStock[] = [];
  const old: unknown[] = [];
  for (const x of p.sizes) {
    if (!x || typeof x !== "object") continue;
    const { name: raw, quantity, was } = x as { name?: unknown; quantity?: unknown; was?: unknown };
    const name = sizeName(raw);
    if (!name) continue;
    const had = seen.get(name.toLowerCase());
    if (had) {
      /* the same size only since names are cleaned (sizeAsKept): its stock counts too */
      if (!had.kept.has(sizeAsKept(raw))) had.at.quantity = stock(had.at.quantity + stock(quantity));
      had.kept.add(sizeAsKept(raw));
      continue;
    }
    if (out.length >= SIZE_MAX.count) continue;
    const at = { name, quantity: stock(quantity) };
    seen.set(name.toLowerCase(), { at, kept: new Set([sizeAsKept(raw)]) });
    out.push(at);
    old.push(was);
  }
  return withOldNames(out, old);
}
/* the saved sizes with their new stock (`left`: productSizes with it), keeping anything else they carry. Sizes counted
   together as one (productSizes) have all of it on the first, so read again it is the same. */
function withSizeStock(saved: unknown, left: SizeStock[]): unknown[] {
  const done = new Set<string>();
  return (Array.isArray(saved) ? saved : []).map((z) => {
    if (!z || typeof z !== "object") return z;
    const k = sizeName((z as { name?: unknown }).name).toLowerCase();
    const hit = left.find((l) => l.name.toLowerCase() === k);
    if (!hit) return z;
    const quantity = done.has(k) ? 0 : hit.quantity;
    done.add(k);
    return { ...(z as Record<string, unknown>), quantity };
  });
}

/** How many can be sold: the stock, or UNLIMITED_STOCK when it has no limit. A product in sizes: all its sizes together. */
export function sellableStock(p: { unlimited?: unknown; quantity?: unknown; kind?: unknown; sizes?: unknown }): number {
  const sizes = productSizes(p);
  if (sizes.length) return sizes.reduce((n, s) => n + s.quantity, 0);
  return isUnlimited(p) ? UNLIMITED_STOCK : stock(p.quantity);
}

/** The size of a product an order line names: the one saved with exactly that name, or else the first one that is the
    same size (sizeKey). An order keeps the size as it was when it was placed, and the merchant may since have written it
    with other capitals or spaces ("m" -> "M"), or renamed it ("M" -> "Medium", `was`): taking or giving back its stock
    still finds it. A size that has the name now always comes before one that had it. undefined: none. */
export function sizeOf(sizes: SizeStock[], size: unknown): SizeStock | undefined {
  const name = sizeName(size);
  if (!name) return undefined;
  const k = sizeKey(name);
  return sizes.find((z) => z.name === name) ?? sizes.find((z) => sizeKey(z.name) === k) ?? sizes.find((z) => z.was?.some((n) => sizeKey(n) === k));
}

/* ============================== colours ==============================
   A product can come in colours, all inside the one product (owner, 16 Dec 2026): each colour has its name (Arabic and
   English, one is enough), its swatch, optionally its own pictures (`colourPics` on the product), and its own stock:
   one number for a product without sizes, or one per size (a grid: colours × sizes) for clothing and shoes. The
   product's `quantity` (and each size's) is then all its colours together, kept so by every writer (the form,
   takeStock, the server's save: server/productColours.ts), so whatever reads only the totals stays right. A product
   with no limit keeps its colours with no count of their own. Diwan can switch colours off (platform setting
   product_colours): the store then treats every product as having none, without deleting them. */

/** One colour of a product as the stock reads it. `sizes`: size name -> its stock, only for a product in sizes. */
export type ColourStock = { id: string; ar: string; en: string; hex: string; quantity: number; sizes?: Record<string, number> };
/** The colour an order line records, next to its size: its id (to take and give back its stock), names and swatch */
export type LineColour = { id: string; ar: string; en: string; hex: string };
export const COLOUR_MAX = { count: 12, name: 24, pictures: 6 };
const COLOUR_ID = /^[a-z0-9]{1,12}$/;
/** A colour's id: a few small letters and digits, made once when it is added, so a renamed colour keeps its stock and orders */
export const colourIdOf = (v: unknown): string => {
  const s = typeof v === "string" ? v : v && typeof v === "object" && !Array.isArray(v) ? (v as { id?: unknown }).id : "";
  return typeof s === "string" && COLOUR_ID.test(s) ? s : "";
};
/** A swatch as it is saved: "#rrggbb" in small letters, or "" */
export const colourHex = (v: unknown): string => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : "");
/** A colour's name as it is saved: one short line, or "" */
export const colourWord = (v: unknown): string => cleanLine(v, COLOUR_MAX.name);
/** A colour's name in a language, the other language's when that one was left empty */
export const colourName = (c: { ar?: string; en?: string } | null | undefined, lang: "ar" | "en"): string => (c ? (lang === "ar" ? c.ar || c.en : c.en || c.ar) || "" : "");

/** The cell of a colour's size grid that a size is in: exactly that name, or else the same size (sizeKey), or else one still
    under a name it had before (`was`) */
function cellOf(cells: Record<string, unknown>, size: string, was: string[] = []): unknown {
  if (Object.hasOwn(cells, size)) return cells[size];
  const k = Object.keys(cells).find((n) => sizeKey(n) === sizeKey(size));
  if (k !== undefined) return cells[k];
  return was.length ? cellOf(cells, was[was.length - 1], was.slice(0, -1)) : undefined;
}
/* a colour's size grid with its sizes' names as they are kept now (sizeName); sizes counted together as one
   (productSizes) are together here too */
function cleanCells(cells: Record<string, unknown>): Record<string, unknown> {
  const names = Object.keys(cells);
  if (names.every((n) => sizeName(n) === n)) return cells;
  const out = new Map<string, unknown>();
  const from = new Map<string, Set<string>>();
  for (const n of names) {
    const name = sizeName(n);
    const same = [...out.keys()].find((k) => k.toLowerCase() === name.toLowerCase());
    const kept = same === undefined ? undefined : from.get(same);
    if (same !== undefined && kept && !kept.has(sizeAsKept(n))) {
      out.set(same, stock(stock(out.get(same)) + stock(cells[n])));
      kept.add(sizeAsKept(n));
    } else if (name && !out.has(name)) {
      out.set(name, cells[n]);
      from.set(name, new Set([sizeAsKept(n)]));
    }
  }
  return Object.fromEntries(out);
}

/** The colours of a product as the stock reads them (none: it has no colours): each with an id, a name, a swatch, and its
    stock: per size (in the product's sizes, a size missing from its grid has none) or one number. At most 12. */
export function productColours(p: { kind?: unknown; sizes?: unknown; colours?: unknown }): ColourStock[] {
  if (!Array.isArray(p.colours)) return [];
  const sizes = productSizes(p);
  const seen = new Set<string>();
  const out: ColourStock[] = [];
  for (const x of p.colours) {
    if (!x || typeof x !== "object" || Array.isArray(x) || out.length >= COLOUR_MAX.count) continue;
    const c = x as Record<string, unknown>;
    const id = colourIdOf(c.id);
    const ar = colourWord(c.ar);
    const en = colourWord(c.en);
    const hex = colourHex(c.hex);
    if (!id || seen.has(id) || (!ar && !en) || !hex) continue;
    seen.add(id);
    if (sizes.length) {
      const cells = c.sizes && typeof c.sizes === "object" && !Array.isArray(c.sizes) ? cleanCells(c.sizes as Record<string, unknown>) : {};
      const grid: Record<string, number> = {};
      for (const z of sizes) grid[z.name] = stock(cellOf(cells, z.name, z.was));
      out.push({ id, ar, en, hex, quantity: Object.values(grid).reduce((n, q) => n + q, 0), sizes: grid });
    } else out.push({ id, ar, en, hex, quantity: stock(c.quantity) });
  }
  return out;
}

/** What an order line keeps of a colour: its id, names and swatch, or null when it is not a colour */
export function lineColour(v: unknown): LineColour | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const c = v as Record<string, unknown>;
  const id = colourIdOf(c.id);
  const ar = colourWord(c.ar);
  const en = colourWord(c.en);
  const hex = colourHex(c.hex);
  return id && (ar || en) && hex ? { id, ar, en, hex } : null;
}

/** The stock one colour (and size) of a product has: its grid's cell, its own number, or for a product with no limit
    UNLIMITED_STOCK. 0 for a colour it does not have. */
export function colourStock(p: { quantity: number; sizes?: SizeStock[]; colours?: ColourStock[] }, colour: unknown, size?: string): number {
  const c = p.colours?.find((x) => x.id === colourIdOf(colour));
  if (!c) return 0;
  if (p.sizes?.length) return size ? c.sizes?.[size] ?? 0 : c.quantity;
  return p.quantity >= UNLIMITED_STOCK ? p.quantity : c.quantity;
}

/** A product (as saved) with its totals made from its colours: each size all the colours' stock of it, and the quantity
    all of them. Nothing changes for a product with no colours or with no limit. Every other part is kept as it is. */
export function withColourTotals<T extends Record<string, unknown>>(p: T): T {
  const colours = productColours(p);
  if (!colours.length || (isUnlimited(p) && !productSizes(p).length)) return p;
  const sizes = productSizes(p);
  if (!sizes.length) return { ...p, quantity: colours.reduce((n, c) => n + c.quantity, 0) };
  const sizesOut = withSizeStock(p.sizes, sizes.map((z) => ({ name: z.name, quantity: colours.reduce((n, c) => n + (c.sizes?.[z.name] ?? 0), 0) })));
  return { ...p, sizes: sizesOut, quantity: colours.reduce((n, c) => n + c.quantity, 0) };
}

/** The key of a size and a colour of a product ("" for neither): "M", "#c1a2", "M#c1a2". The online-sales count
    (soldOnline) and the "Remind me when it's back" requests (server/storeSignups.ts) keep one per key. A size's own
    name may end in "#" and letters or digits too ("Ring #2", "#7"): which one a key is takes the product (variantOf). */
export const variantKey = (size: string, colour: string) => (colour ? `${size}#${colour}` : size);
/** The size and the colour id a variantKey would name if its end is a colour id; without the product it can't be told
    from a size named so (variantOf tells them apart) */
export const variantParts = (k: string): { size: string; colour: string } => {
  const m = /^([^]*)#([a-z0-9]{1,12})$/.exec(k);
  return m ? { size: m[1], colour: m[2] } : { size: k, colour: "" };
};
/** The size and the colour id a variantKey names for this product: a size of it named exactly the whole key is that
    size ("Ring #2"); else an end that is one of its colours' ids is that colour (with the size before it); else a size
    of it that is the same size as the whole key (sizeKey: "Ring#2"); else the key read as size#colour (a colour or a
    size removed since: nothing of the product has it). */
export function variantOf(p: { kind?: unknown; sizes?: unknown; colours?: unknown } | null | undefined, k: string): { size: string; colour: string } {
  const split = variantParts(k);
  if (!p || !split.colour) return split;
  const sizes = productSizes(p);
  if (sizes.some((z) => z.name === k)) return { size: k, colour: "" };
  if (productColours(p).some((c) => c.id === split.colour)) return split;
  if (sizeOf(sizes, k)) return { size: k, colour: "" };
  return split;
}
/** A variantKey as it is kept: as it came when it already is one (a size's own name, "Ring #2", or "M#c1a2"); else its
    size cleaned (sizeName), its colour an id or none */
export const cleanVariant = (v: unknown): string => {
  const s = typeof v === "string" ? v : "";
  if (s === "" || sizeName(s) === s) return s;
  const parts = variantParts(s);
  return variantKey(sizeName(parts.size), colourIdOf(parts.colour));
};
const soldKeyOf = variantKey;

/** Whether a saved product is in the bin: the one rule for every place that counts, limits, shows or sells products. Any
    empty `deletedAt` (none, null, 0, "") means it is in the store. */
export const inBin = (p: { deletedAt?: unknown }): boolean => !!p.deletedAt;

/** A product id: a whole number (sample products use negative ones). */
export function productId(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v.trim()) ? Number(v) : NaN;
  return Number.isSafeInteger(n) ? n : null;
}

/** The sale price counts only when it is a real price below the normal one. */
export function salePrice(price: number | null, sale: unknown): number | null {
  const s = money(sale);
  return price !== null && s !== null && s < price ? s : null;
}

export type Sellable = LineNames & { id: number; name: string; price: number | null; sale: number | null; quantity: number; /* clothing and shoes: each size and its stock */ sizes?: SizeStock[]; /* its colours and their stock (productColours): one must be chosen */ colours?: ColourStock[] };

/** What one piece costs: the sale price when there is a valid one, otherwise the price. null: it cannot be sold. */
export function unitPrice(p: { price: unknown; sale?: unknown }): number | null {
  const price = money(p.price);
  return salePrice(price, p.sale) ?? price;
}

/** The most of one product (or one size) a single order takes, from its stock: all of it (at most ORDER_LIMITS.qty),
    and for a product with no limit (UNLIMITED_STOCK) ORDER_LIMITS.unlimitedQty. The cart's + button, the checkout and
    the server all stop there. */
export function lineMost(available: unknown): number {
  const s = stock(available);
  return s >= UNLIMITED_STOCK ? ORDER_LIMITS.unlimitedQty : Math.min(s, ORDER_LIMITS.qty);
}

/** A quantity a visitor asks for, cut to what can be sold: a whole number from 0 to the stock (lineMost). */
export function cartQty(n: unknown, available: unknown): number {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.floor(n) : 0;
  return Math.max(0, Math.min(v, lineMost(available)));
}

/* (LineNames: the name in the store's other language, when the product has one: components/productWords.ts) */
export type PricedLine = LineNames & { id: number; name: string; qty: number; price: number; /* the size chosen (clothing and shoes) */ size?: string; /* the colour chosen (a product in colours) */ colour?: LineColour };

/** The cart rebuilt from the catalog: unknown, unsellable and sold out products are left out, quantities are cut to
    the stock, and every price is the catalog's. `changed` tells that what the visitor asked for could not all be kept,
    so he should look at his cart again before the order is placed. */
export function priceCart(lines: { id: unknown; qty: unknown; size?: unknown; colour?: unknown }[], catalog: Sellable[]): { items: PricedLine[]; subtotal: number; changed: boolean } {
  const byId = new Map<number, Sellable>();
  for (const p of catalog) if (!byId.has(p.id)) byId.set(p.id, p);
  /* one line per product, and per size for a product in sizes, and per colour for a product in colours */
  const wanted = new Map<string, { id: number; size: string; colour: string; q: number }>();
  let changed = false;
  for (const l of Array.isArray(lines) ? lines : []) {
    const id = productId(l?.id);
    const q = typeof l?.qty === "number" && Number.isFinite(l.qty) ? Math.floor(l.qty) : 0;
    /* a size counts only for a product sold in sizes: any other product is one line whatever size is sent with it, so
       two lines of it with different sizes can't each take its whole stock */
    /* (one he picked before the merchant renamed it is that size under its name now: sizeOf) */
    const sizes = id !== null ? byId.get(id)?.sizes : undefined;
    const size = sizes?.length ? sizeOf(sizes, l?.size)?.name ?? sizeName(l?.size) : "";
    /* the same for a colour: only a product in colours has one */
    const colour = id !== null && byId.get(id)?.colours?.length ? colourIdOf(l?.colour) : "";
    if (id === null || q <= 0) {
      changed = true;
      continue;
    }
    const key = `${id}|${size}|${colour}`;
    wanted.set(key, { id, size, colour, q: (wanted.get(key)?.q ?? 0) + q });
  }
  const items: PricedLine[] = [];
  for (const { id, size, colour, q } of Array.from(wanted.values())) {
    const p = byId.get(id);
    const price = p ? unitPrice(p) : null;
    /* a product in sizes is sold by size (a size it does not have, or none chosen, cannot be bought); the others ignore a size */
    const sized = !!p?.sizes?.length;
    const has = sized ? p?.sizes?.find((z) => z.name === size) : undefined;
    /* a product in colours is sold by colour, and its stock is that colour's (of that size): a colour it does not have,
       or none chosen, cannot be bought */
    const c = p?.colours?.length ? p.colours.find((x) => x.id === colour) : undefined;
    const coloured = !!p?.colours?.length;
    const qty = !p ? 0 : coloured ? (c && (!sized || has) ? cartQty(q, colourStock(p, colour, size)) : 0) : sized ? (has ? cartQty(q, has.quantity) : 0) : cartQty(q, p.quantity);
    if (!p || price === null || qty === 0 || items.length >= ORDER_LIMITS.lines) {
      changed = true;
      continue;
    }
    if (qty !== q) changed = true;
    items.push({ id, name: cleanText(p.name, 120), ...lineNames(p), qty, price, ...(sized ? { size } : {}), ...(c ? { colour: { id: c.id, ar: c.ar, en: c.en, hex: c.hex } } : {}) });
  }
  return { items, subtotal: toFils(items.reduce((s, it) => s + it.qty * it.price, 0)), changed };
}

/* ============================== checkout form ============================== */

/* Characters that take no space: they don't count as something written */
const INVISIBLE = /[\s\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g;
const visible = (s: string) => s.replace(INVISIBLE, "").length;

export type CheckoutField = "name" | "phone" | "email" | "city" | "address" | "note" | "pay" | "fulfil";

/* how the customer can be reached (owner, 15 Dec 2026): a Jordan mobile (`phone`, +962…) or an email (`email`), one of
   them at least; a delivered order always has the mobile (the courier calls him), its email optional. "" for the one he
   did not give. */
/* `note`: his note to the store; `deliveryNote`: his note for the courier (owner, 16 Dec 2026), only on an order that is
   delivered to an address ("" otherwise) */
export type CheckoutValue = { customer: string; phone: string; email: string; fulfil: Fulfil; city: string; address: string; note: string; deliveryNote: string; pay: Payment };

/** Checks the checkout form. Returns the cleaned order details, or the fields that are wrong. A delivered order needs a
    Jordan mobile (`phone`), its email (`email`) optional. An order nobody delivers (pickup, or `ships: false`) needs one
    of the two when `emailOnly` (Diwan's email_checkout switch), else the mobile too. Whatever is given must be right: a
    wrong email is refused, never dropped. `contact` ("phone" / "email") is the one the customer chose to give, so a form
    with neither names that field. The city and the address are asked only for delivery; "pickup" counts only
    when the store allows it (`pickup`); `delivery: false` (no delivery choice yet, see storeDelivery) refuses a
    delivered order ("fulfil"). `pays`: the ways to pay this store takes now (orderPays: Bastah's and his own choice); one
    that is off is refused like one that does not exist. `ships: false`: nothing in the cart is delivered to an address
    (productShips), so no city, no address and no delivery choice are asked. */
export function checkCheckout(f: Record<string, unknown>, opts: { pickup?: boolean; delivery?: boolean; pays?: readonly Payment[]; cities?: { en: readonly string[]; ar: readonly string[] }; ships?: boolean; emailOnly?: boolean } = {}): { ok: true; value: CheckoutValue } | { ok: false; errors: CheckoutField[] } {
  const errors: CheckoutField[] = [];
  const name = cleanText(f.name, ORDER_LIMITS.name).replace(/\s+/g, " ").trim();
  if (visible(name) < 2) errors.push("name");
  const phoneIn = typeof f.phone === "string" ? f.phone.trim() : "";
  const emailIn = typeof f.email === "string" ? f.email.trim() : "";
  const mobile = phoneIn ? jordanMobile(phoneIn) : "";
  const email = emailIn ? visitorEmail(emailIn) : "";
  const fulfil: Fulfil = opts.pickup && f.fulfil === "pickup" ? "pickup" : "delivery";
  /* the mobile is a must for anything delivered (and for every order while Diwan has email-only checkout off) */
  const needsPhone = (fulfil === "delivery" && opts.ships !== false) || !opts.emailOnly;
  if ((phoneIn && !mobile) || (needsPhone && !phoneIn)) errors.push("phone");
  if (emailIn && !email) errors.push("email");
  if (!needsPhone && !phoneIn && !emailIn) errors.push(f.contact === "email" ? "email" : "phone");
  /* pickup asked for at a store that no longer offers it (he turned it off while the page was open): refused ("fulfil",
     the delivery options changed), never quietly turned into a delivery the customer did not choose */
  const pickupGone = f.fulfil === "pickup" && !opts.pickup;
  if (pickupGone) errors.push("fulfil");
  const ships = opts.ships !== false;
  const delivered = fulfil === "delivery" && ships && !pickupGone;
  const deliverable = delivered && opts.delivery !== false;
  if (delivered && !deliverable) errors.push("fulfil");
  const city = deliverable && typeof f.city === "string" ? f.city : "";
  if (deliverable && !isCity(city, opts.cities)) errors.push("city");
  const address = deliverable ? cleanText(f.address, ORDER_LIMITS.address).replace(/\s+/g, " ").trim() : "";
  if (deliverable && visible(address) < 3) errors.push("address");
  const note = cleanParagraph(f.note, ORDER_LIMITS.note).trim();
  const deliveryNote = deliverable ? cleanParagraph(f.deliveryNote, ORDER_LIMITS.deliveryNote).trim() : "";
  const pay = (opts.pays ?? PAYMENTS).find((p) => p === f.pay);
  if (!pay) errors.push("pay");
  if (errors.length || !pay) return { ok: false, errors };
  return { ok: true, value: { customer: name, phone: mobile ? `+962${mobile}` : "", email, fulfil, city, address, note, deliveryNote, pay } };
}

/* ============================== newsletter ============================== */

/** An email a visitor leaves: plain letters, digits and the usual signs, exactly as typed (only case and outer
    spaces change). Anything that would have to be cleaned to fit is refused rather than quietly changed. */
export function visitorEmail(s: unknown): string {
  if (typeof s !== "string") return "";
  const t = s.trim();
  if (!t || t.length > ORDER_LIMITS.email) return "";
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(t) && !/\.\.|^\.|\.@|@-|-\./.test(t) ? t.toLowerCase() : "";
}

/** The inbox an email lands in, for counting what is sent to one person (never shown or saved): lower case, the
    "+tag" dropped (name+1@x and name+2@x reach name@x), and for Gmail the dots too (n.ame@gmail.com is name@gmail.com;
    googlemail.com is gmail.com). So one address written many ways counts as one. */
export function inboxKey(s: unknown): string {
  if (typeof s !== "string") return "";
  const t = s.trim().toLowerCase();
  const at = t.lastIndexOf("@");
  if (at < 1) return t;
  let local = t.slice(0, at);
  let domain = t.slice(at + 1);
  local = local.split("+")[0] || local;
  if (domain === "gmail.com" || domain === "googlemail.com") {
    domain = "gmail.com";
    local = local.replace(/\./g, "");
  }
  return `${local}@${domain}`;
}

/* ============================== stock taken by an order ============================== */

/** The saved products after an order took what it bought: each size bought leaves its own stock (and a product in
    sizes has all its sizes again as its stock), a product with a stock leaves what was bought, and a product with no
    limit stays as it is. Every other part of each product is kept exactly as saved. The merchant's preview (Cart.tsx)
    and the server (server/storeOrders.ts) both take stock with this. */
export function takeStock(list: unknown[], items: { id?: unknown; qty: number; size?: string; colour?: unknown; tookColours?: unknown }[], o: { online?: boolean } = {}): unknown[] {
  return list.map((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    const id = productId((raw as Record<string, unknown>).id);
    const mine = items.filter((x) => id !== null && productId(x.id) === id);
    if (!mine.length) return raw;
    let p = raw as Record<string, unknown>;
    const sizes = productSizes(p);
    /* an order from the public store also counts, on the product, how many it sold online (per size): see SOLD_ONLINE */
    if (o.online) {
      const sold = { ...soldOnline(p.soldOnline) };
      /* a line with a quantity below zero gives stock back (an order cancelled: server/storeOrders.ts), and the count
         goes down with it; a count that reaches zero is left out */
      const hasColours = productColours(p).length > 0;
      for (const x of mine) {
        const k = soldKeyOf(sizes.length ? sizeName(x.size) : "", hasColours ? colourIdOf(x.colour) : "");
        const n = (sold[k] ?? 0) + x.qty;
        if (n > 0) sold[k] = n;
        else delete sold[k];
      }
      if (Object.keys(sold).length) p = { ...p, soldOnline: sold };
      else {
        /* nothing sold online any more: the product is as it was before its first online order */
        const { soldOnline: _none, ...rest } = p as Record<string, unknown>;
        p = rest as typeof p;
      }
    }
    /* a product in colours: each line takes from (or gives back to) its colour's own stock (of its size), and the product's
       totals are all its colours again (withColourTotals). A line with no colour (placed while Diwan had colours off)
       takes from the colours in their order, as far as each has it (stockTaken keeps what each gave: `tookColours`), and
       gives back exactly that to each; what a colour removed since gave, and all of it for an older line without the
       record, goes back to the first colour. A line's colour removed since takes and gives nothing (stockNotBack names
       it). */
    const colours = productColours(p);
    if (colours.length && !(isUnlimited(p) && !sizes.length)) {
      const left = colours.map((c) => ({ ...c, sizes: c.sizes ? { ...c.sizes } : undefined }));
      const cell = (c: (typeof left)[number], size: string) => (c.sizes ? c.sizes[size] ?? 0 : c.quantity);
      const put = (c: (typeof left)[number], size: string, n: number) => {
        if (c.sizes) c.sizes[size] = Math.max(0, n);
        else c.quantity = Math.max(0, n);
      };
      for (const x of mine) {
        const z = sizes.length ? sizeOf(sizes, x.size) : undefined;
        if (sizes.length && !z) continue;
        const size = z?.name ?? "";
        const cid = colourIdOf(x.colour);
        if (cid) {
          const c = left.find((y) => y.id === cid);
          if (c) put(c, size, cell(c, size) - x.qty);
          continue;
        }
        if (x.qty < 0) {
          const from = tookColoursOf(x.tookColours);
          if (!from) {
            put(left[0], size, cell(left[0], size) - x.qty);
            continue;
          }
          /* at most what the line gives back now (its `took`), colour by colour as they gave it */
          let rest = -x.qty;
          for (const [cid, n] of Object.entries(from)) {
            const give = Math.min(n, rest);
            if (give <= 0) break;
            const c = left.find((y) => y.id === cid) ?? left[0];
            put(c, size, cell(c, size) + give);
            rest -= give;
          }
          continue;
        }
        let need = x.qty;
        for (const c of left) {
          const take = Math.min(need, cell(c, size));
          put(c, size, cell(c, size) - take);
          need -= take;
          if (need <= 0) break;
        }
      }
      /* the saved colours keep anything else they carry (names, pictures); only their stock changes */
      const saved = Array.isArray(p.colours) ? p.colours : [];
      const coloursOut = saved.map((c) => {
        if (!c || typeof c !== "object" || Array.isArray(c)) return c;
        const hit = left.find((l) => l.id === colourIdOf((c as { id?: unknown }).id));
        if (!hit) return c;
        return hit.sizes ? { ...(c as Record<string, unknown>), sizes: hit.sizes } : { ...(c as Record<string, unknown>), quantity: hit.quantity };
      });
      return withColourTotals({ ...p, colours: coloursOut });
    }
    if (sizes.length) {
      /* each line takes from (or gives back to) the one size sizeOf finds for it, also when its capitals or spaces differ */
      const left = sizes.map((z) => ({ ...z, quantity: Math.max(0, z.quantity - mine.filter((x) => sizeOf(sizes, x.size) === z).reduce((n, x) => n + x.qty, 0)) }));
      /* the saved sizes keep anything else they carry; only their stock changes */
      return { ...p, sizes: withSizeStock(p.sizes, left), quantity: left.reduce((n, z) => n + z.quantity, 0) };
    }
    if (isUnlimited(p)) return p;
    return { ...p, quantity: Math.max(0, stock(p.quantity) - mine.reduce((n, x) => n + x.qty, 0)) };
  });
}

/** What a line with no colour took from each colour of its product (colour id -> pieces), as kept on the order line
    (`tookColours`, stockTaken), or null when it has none (an older line, or one that took from no colour) */
export function tookColoursOf(v: unknown): Record<string, number> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v as Record<string, unknown>).slice(0, COLOUR_MAX.count)) {
    if (colourIdOf(k) === k && typeof n === "number" && Number.isSafeInteger(n) && n > 0) out[k] = Math.min(n, ORDER_LIMITS.qty);
  }
  return Object.keys(out).length ? out : null;
}

/** How many pieces each order line really takes out of the saved products (`took`): what it asks for, as far as the
    product (or its size) has them; none for a product with no limit, and none for a product or size that is not there.
    It is kept on each line of the order, so cancelling it gives back exactly that and nothing else (a product that had no
    limit when it was ordered gets nothing added, whatever it has now). A line with no colour of a product in colours
    also keeps what each colour gave (`tookColours`, taken in the colours' order as takeStock does), so the cancel gives
    each colour back its own. `short`: a line that could not have all it asks for from a product that is still there (a
    product with no limit never is; one deleted for good has nothing to take); `gone` when the product no longer has the
    line's size or colour at all, so adding stock can't help. */
export function stockTaken<T extends { id?: unknown; qty: number; size?: string; colour?: unknown }>(list: unknown[], items: T[]): { lines: (T & { took: number; tookColours?: Record<string, number> })[]; short: (T & { gone?: true })[] } {
  const byId = new Map<number, Record<string, unknown>>();
  for (const raw of list) {
    const id = raw && typeof raw === "object" && !Array.isArray(raw) ? productId((raw as Record<string, unknown>).id) : null;
    if (id !== null && !byId.has(id)) byId.set(id, raw as Record<string, unknown>);
  }
  /* what earlier lines of the same product (and size) already took */
  const used = new Map<string, number>();
  /* each product's colours as the lines before have left them (takeStock takes in the same order) */
  const cellsLeft = new Map<number, ColourStock[]>();
  const short: (T & { gone?: true })[] = [];
  const lines = items.map((it): T & { took: number; tookColours?: Record<string, number> } => {
    const id = productId(it.id);
    const p = id === null ? undefined : byId.get(id);
    if (!p) return { ...it, took: 0 };
    const sizes = productSizes(p);
    if (!sizes.length && isUnlimited(p)) return { ...it, took: 0 };
    /* the size as the product has it now (sizeOf), so two lines naming it with other capitals share its stock */
    const z = sizes.length ? sizeOf(sizes, it.size) : undefined;
    /* a product in colours: the line's colour (of its size) has its own stock; a line with no colour (Diwan had colours
       off) counts against the product's (or size's) total, which is all its colours together */
    const colours = productColours(p);
    const c = colours.length ? colours.find((x) => x.id === colourIdOf(it.colour)) : undefined;
    const cid = c ? c.id : colours.length ? colourIdOf(it.colour) : "";
    const k = `${id}|${sizes.length ? z?.name ?? sizeKey(it.size) : ""}|${cid}`;
    const has = cid ? (c ? (sizes.length ? (z ? c.sizes?.[z.name] ?? 0 : 0) : isUnlimited(p) ? UNLIMITED_STOCK : c.quantity) : 0) : sizes.length ? z?.quantity ?? 0 : stock(p.quantity);
    const took = Math.max(0, Math.min(it.qty, has - (used.get(k) ?? 0)));
    used.set(k, (used.get(k) ?? 0) + took);
    if (took < it.qty) short.push((sizes.length && it.size && !z) || (cid && !c) ? { ...it, gone: true } : it);
    /* a product in colours (with no limit and no sizes takeStock leaves its colours alone): the colours this line takes from */
    if (!colours.length || (sizes.length && !z) || took <= 0) return { ...it, took };
    if (!cellsLeft.has(id as number)) cellsLeft.set(id as number, colours.map((x) => ({ ...x, sizes: x.sizes ? { ...x.sizes } : undefined })));
    const left = cellsLeft.get(id as number) as ColourStock[];
    const size = z?.name ?? "";
    const cell = (x: ColourStock) => (x.sizes ? x.sizes[size] ?? 0 : x.quantity);
    const put = (x: ColourStock, n: number) => {
      if (x.sizes) x.sizes[size] = Math.max(0, n);
      else x.quantity = Math.max(0, n);
    };
    if (cid) {
      const own = left.find((x) => x.id === cid);
      if (own) put(own, cell(own) - took);
      return { ...it, took };
    }
    const from: Record<string, number> = {};
    let need = took;
    for (const x of left) {
      const n = Math.min(need, cell(x));
      if (n > 0) {
        put(x, cell(x) - n);
        from[x.id] = n;
        need -= n;
      }
      if (need <= 0) break;
    }
    return Object.keys(from).length ? { ...it, took, tookColours: from } : { ...it, took };
  });
  return { lines, short };
}

/* ============================== when an order takes its stock ==============================
   Placing an order takes no stock (anyone can place one, for free, F05): the store refuses only an order larger than the
   stock there is. The stock is taken when the order is really on: a cash order (on delivery or at pickup) once the
   merchant confirms it (moves it to one of CONFIRMED_STATUSES), a card or CliQ order once its payment is confirmed. It is
   checked again then, and the confirmation is refused when there is not enough left. Cancelling or refunding gives back
   what was taken, once; an order that took nothing gives nothing back. A cash order moved back to New
   (an undo of its confirmation) gives it back too. Orders placed before this rule took their stock when they were placed
   and keep it. The server (server/storeOrders.ts) and the merchant's own preview orders (Orders.tsx) both decide with
   holdsStockAfter. */

/** The statuses that mean the merchant confirmed an order paid in cash */
export const CONFIRMED_STATUSES: readonly string[] = ["processing", "shipping", "delivered"];
const stockOff = (status: string) => status === "cancelled" || status === "refunded";

/** Whether an order holds its stock after its status moves from `from` to `to`. `held`: whether it holds it now; `paid`:
    a card or CliQ order whose payment is confirmed. */
export function holdsStockAfter(o: { pay?: string; paid?: boolean }, held: boolean, from: string, to: string): boolean {
  if (stockOff(to)) return false;
  if (o.pay === "card" || o.pay === "cliq") return held || o.paid === true;
  if (CONFIRMED_STATUSES.includes(to)) return true;
  /* back to New from a confirmed status: not confirmed any more */
  if (CONFIRMED_STATUSES.includes(from)) return false;
  return held;
}

/** The lines of an order whose pieces can't go back to the saved stock when it is cancelled: the product is now sold in
    sizes and the line's size is no longer one of them (removed since; a renamed one still is, sizeOf), so nothing is added anywhere for it and
    the merchant is told instead. A product with no limit now needs nothing back; one deleted for good is gone. */
export function stockNotBack<T extends { id?: unknown; size?: string; colour?: unknown; took: number }>(list: unknown[], items: T[]): T[] {
  return items.filter((it) => {
    if (it.took <= 0) return false;
    const id = productId(it.id);
    const p = list.find((raw) => raw && typeof raw === "object" && !Array.isArray(raw) && productId((raw as Record<string, unknown>).id) === id) as Record<string, unknown> | undefined;
    const sizes = p ? productSizes(p) : [];
    /* the same for a colour removed since (a product with colours and no limit needs nothing back) */
    const colours = p && !(isUnlimited(p) && !sizes.length) ? productColours(p) : [];
    const cid = colourIdOf(it.colour);
    return (sizes.length > 0 && !sizeOf(sizes, it.size)) || (colours.length > 0 && !!cid && !colours.some((c) => c.id === cid));
  });
}

/* ============================== stock sold on the public store ==============================
   SOLD_ONLINE: every product an order from the public store took stock from carries `soldOnline`, how many the store
   sold online, per size ("" for a product without sizes). The merchant's own copy of his products (in his browser)
   keeps that count as it was when his copy was made, so when he saves a copy older than some orders, the server sees
   by how much its count is behind and takes that many again from the copy (mergeSoldOnline): his save never puts back
   stock that was sold since, however old the screen he saved from, and a copy that already has them is kept as it is. */

/* how many keys a product's online-sales count keeps: every key a product can have at once (each of its sizes, or none,
   alone or with each of its colours: 31 x 13 = 403), and as many again for sizes and colours renamed or removed since
   whose orders can still be cancelled. Only a bound on what a page can send: a key past it would lose its sales on read,
   and a stale save would put those pieces back on sale. */
const SOLD_KEYS_MAX = 2 * (SIZE_MAX.count + 1) * (COLOUR_MAX.count + 1);

/** A product's online sales as saved: size (or "") -> a whole count */
export function soldOnline(v: unknown): Record<string, number> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v as Record<string, unknown>).slice(0, SOLD_KEYS_MAX)) {
    /* a size, a colour ("#id") or both ("M#id"): see soldKeyOf; a key already as it is kept stays as it is (a size named
       "Ring #2" is never made "Ring#2") */
    const key = k === "" ? "" : cleanVariant(k);
    if ((key || k === "") && typeof n === "number" && Number.isSafeInteger(n) && n > 0) out[key] = Math.min((out[key] ?? 0) + n, 1_000_000_000);
  }
  return out;
}

/** The merchant's products as he saves them (`incoming`), with what the store sold online since his copy was made taken
    out of their stock, from the products as the server has them (`stored`). Every other part of his copy is kept. */
export function mergeSoldOnline(incoming: unknown[], stored: unknown[]): unknown[] {
  const server = new Map<number, Record<string, number>>();
  const storedById = new Map<number, Record<string, unknown>>();
  for (const s of stored) {
    if (!s || typeof s !== "object" || Array.isArray(s)) continue;
    const id = productId((s as Record<string, unknown>).id);
    const sold = soldOnline((s as Record<string, unknown>).soldOnline);
    /* every product the server has, also one with no online sales left (all of them cancelled since) */
    if (id !== null) {
      server.set(id, sold);
      storedById.set(id, s as Record<string, unknown>);
    }
  }
  if (!server.size) return incoming;
  return incoming.map((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    const p = raw as Record<string, unknown>;
    const id = productId(p.id);
    const known = id !== null ? server.get(id) : undefined;
    if (!known) return p;
    const mine = soldOnline(p.soldOnline);
    /* the server's count is the one that holds. Where his copy is behind it (orders placed since), that many are taken
       again; where it is ahead of it (orders cancelled or refunded since, whose stock went back), that many are given
       back. Either way his copy ends on the server's count, so saving it again changes nothing more. */
    const sizes = Array.from(new Set([...Object.keys(known), ...Object.keys(mine)]));
    /* each key read against his copy of the product: a size named "Ring #2" is that size, not "Ring" in colour "2" */
    const diff = sizes.map((k) => ({ id, size: variantOf(p, k).size || undefined, colour: variantOf(p, k).colour || undefined, qty: (known[k] ?? 0) - (mine[k] ?? 0) })).filter((x) => x.qty !== 0);
    if (!diff.length) return p;
    const { soldOnline: _was, ...moved } = takeSince(p, storedById.get(id as number), diff);
    return Object.keys(known).length ? { ...moved, soldOnline: known } : moved;
  });
}

/* What mergeSoldOnline does to one product of his copy: each count's change taken (or given back) with takeStock. The
   one case it can't read from the counts alone: a product in colours given back pieces a line with no colour took (an
   order placed while Diwan had colours off, cancelled since his copy). The cancel gave each colour back what it gave
   (`tookColours`, on the order line, not in the count), so here each colour of that size gets back what the server's
   copy has more of it than his (after the other counts' changes), up to the pieces given back; any left over (he raised
   a colour himself, which hides its share) goes to the first colour he has less of than the server, else the first
   colour, as for an older line. The changes are then taken in one go, in their order, as before: only where those
   pieces go changes. Every other product, and every other change, is taken exactly as before. */
function takeSince(p: Record<string, unknown>, stored: Record<string, unknown> | undefined, diff: { id: number | null; size?: string; colour?: string; qty: number }[]): Record<string, unknown> {
  const sizes = productSizes(p);
  const back = (x: (typeof diff)[number]) => !x.colour && x.qty < 0;
  if (!stored || !productColours(p).length || (isUnlimited(p) && !sizes.length) || !diff.some(back)) return takeStock([p], diff)[0] as Record<string, unknown>;
  /* the copy with every other change taken: what each colour has before the pieces come back */
  let out = takeStock([p], diff.filter((x) => !back(x)))[0] as Record<string, unknown>;
  const split = new Map<(typeof diff)[number], { id: number | null; size?: string; colour: string; qty: number }[]>();
  /* the server's colours, when they hold its stock (with no limit and no sizes no sale moves them) */
  const theirs = isUnlimited(stored) && !productSizes(stored).length ? [] : productColours(stored);
  for (const x of diff.filter(back)) {
    const z = sizes.length ? sizeOf(sizes, x.size) : undefined;
    /* a size he no longer has: takeStock gives it nowhere either */
    if (sizes.length && !z) continue;
    const size = z?.name ?? "";
    const cell = (c: ColourStock) => (c.sizes ? stock(cellOf(c.sizes, size, z?.was)) : c.quantity);
    const room = productColours(out).map((c) => {
      const t = theirs.find((y) => y.id === c.id);
      return { id: c.id, n: t ? cell(t) - cell(c) : 0 };
    });
    let rest = -x.qty;
    const give = new Map<string, number>();
    for (const r of room) {
      const n = Math.min(rest, Math.max(0, r.n));
      if (n > 0) give.set(r.id, n);
      rest -= n;
      if (rest <= 0) break;
    }
    if (rest > 0) {
      const to = (room.find((r) => r.n < 0) ?? room[0]).id;
      give.set(to, (give.get(to) ?? 0) + rest);
    }
    /* given back to each colour as its own line (takeStock: a line in a colour gives back to that colour only) */
    const lines = Array.from(give, ([colour, n]) => ({ id: x.id, size: x.size, colour, qty: -n }));
    split.set(x, lines);
    out = takeStock([out], lines)[0] as Record<string, unknown>;
  }
  return takeStock([p], diff.flatMap((x) => split.get(x) ?? [x]))[0] as Record<string, unknown>;
}
