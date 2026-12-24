import { LEVEL_NAMES, type BastahShip, type DiscountFeatures, type SalesTax } from "../diwan/platformSettings";
import { countDiscountUses, priceDiscounts, runningNextCoupon, type AppliedDiscount, type DiscountCustomer } from "../discounts";
import { storeTime, storeToday } from "../jordanTime";
import { roundFils } from "../moneyText";
import { lineFacts, taxNumberAtSale, taxRegistered, waivedFee } from "../reportFacts";
import { lineNames } from "../productWords";
import { cleanCoupon, cleanList, cleanProductWords, money, phoneDigits, picture, PRODUCT_MAX, productCategories, type Coupon, type CouponRefusal, type Order, type OrderItem } from "../records";
import { cleanLine, safeStoredImage } from "../safe";
import {
  ammanFirst,
  checkCheckout,
  checkoutShipMode,
  freeCovers,
  freeKeys,
  isCity,
  lineColour,
  ORDER_LIMITS,
  orderPays,
  ownSpeeds,
  priceCart,
  productColours,
  productId,
  productShips,
  productSizes,
  salePrice,
  sellableStock,
  shipSpeeds,
  SIZE_MAX,
  sizeName,
  sizesNow,
  speedKey,
  storeDelivery,
  storeFulfils,
  UNLIMITED_STOCK,
  type CheckoutValue,
  type Fulfil,
  type LineColour,
  type Payment,
  type PricedLine,
  type Sellable,
  type SizeNow,
  type SpeedOffer,
} from "../safeOrder";
import type { SavedSetup } from "../setup";
import { cleanCategoryList, type CategoryItem } from "../storefront/categories";
import { hasExactly, TEMP_ID } from "./item";
import type { Row } from "./kinds";
import type { Did, Not } from "./ops";
import { addOwnOrder, madeBy, setupOf, type OrderCtx, type OrderHeld, type OwnOrder } from "./ownOrders";
import { isObj } from "../isObj";

/* AN ORDER HE PLACES IN HIS OWN STORE PREVIEW: what the checkout offers, and the order it makes, priced from his saved
   products and discounts as the public store prices one (server/storeOrders.ts placeStoreOrder). The checkout shows
   these answers and the server gives the same ones. It takes no stock before he confirms it (ownOrders.ts). */

/** What Bastah has on (Diwan), for his preview's checkout */
export type PreviewSettings = {
  pays: readonly Payment[];
  ship: Pick<BastahShip, "price" | "cities" | "levels" | "rules">;
  features: DiscountFeatures;
  /** an order nobody delivers may have the email alone */
  emailOnly: boolean;
  /** the proof of his own courier; false: it doesn't deliver yet. Left out: not known, it counts. */
  courierApproved?: boolean;
};

/** The customer's earlier orders among his own, by mobile or email */
export function previewCustomer(orders: readonly Row[], phone: string, email: string): DiscountCustomer {
  const ph = phoneDigits(phone);
  const em = email.trim().toLowerCase();
  const mine = orders.filter(
    (o) => o.status !== "cancelled" && o.status !== "refunded" && ((ph && typeof o.phone === "string" && phoneDigits(o.phone) === ph) || (em && typeof o.email === "string" && o.email.toLowerCase() === em)),
  );
  const used = mine.flatMap((o) => (Array.isArray(o.discounts) ? o.discounts.flatMap((d: unknown) => (typeof d === "string" ? [d] : isObj(d) && typeof d.id === "string" ? [d.id] : [])) : []));
  return { orders: mine.length, used };
}

/** What the checkout offers and what the delivery costs */
export type PreviewTerms = {
  cities: { en: readonly string[]; ar: readonly string[] };
  /** home delivery is offered */
  delivers: boolean;
  pickup: boolean;
  pays: Payment[];
  fulfils: Fulfil[];
  fulfil: Fulfil;
  speeds: SpeedOffer[];
  speed: SpeedOffer | null;
  /** 0 as well when the store confirms it (`feeAsk`) */
  fee: number;
  feeAsk: boolean;
  /** a free delivery covers this speed */
  covered: boolean;
};
/** `ships`: something in the cart is delivered. `speed`: the key of the one picked (safeOrder.ts speedKey); one that is
    not offered now is the standard one. */
export function previewTerms(setup: SavedSetup | null, s: PreviewSettings, asked: { ships: boolean; city?: string; fulfil?: unknown; speed?: string }, now: number): PreviewTerms {
  const saved = checkoutShipMode(setup);
  const mode = saved === "own" && s.courierApproved === false ? null : saved;
  const shipping = setup?.shipping;
  const served = ammanFirst(s.ship.cities, (c) => c.en);
  const offer = storeDelivery(mode, { price: s.ship.price, cities: { en: served.map((c) => c.en), ar: served.map((c) => c.ar) } }, { fee: shipping?.fee, cities: shipping?.cities });
  const cities = offer?.cities ?? { en: [], ar: [] };
  const pickup = setup?.pickup === true;
  const fulfils = storeFulfils(!!offer, pickup);
  const fulfil = fulfils.find((x) => x === asked.fulfil) ?? fulfils[0] ?? "delivery";
  const speeds = !offer || !asked.ships || fulfil !== "delivery" || !isCity(asked.city, cities) ? [] : mode === "seen" ? shipSpeeds(s.ship, asked.city, now) : ownSpeeds(shipping, offer.fee, s.ship.rules);
  const speed = speeds.find((x) => speedKey(x) === asked.speed) ?? speeds[0] ?? null;
  const fast = speed && speedKey(speed) !== "standard" ? speed : null;
  const feeAsk = !fast && !!offer && offer.fee === null;
  return {
    cities,
    delivers: !!offer,
    pickup,
    pays: orderPays(s.pays, setup?.pays),
    fulfils,
    fulfil,
    speeds,
    speed,
    fee: feeAsk ? 0 : (fast?.fee ?? offer?.fee ?? 0),
    feeAsk,
    covered: freeCovers(freeKeys(mode, shipping, s.ship.rules), speed),
  };
}

/** A product of the theme's own samples: its files are the browser's, so the line says it whole. `price`: of one. `cats`:
    its categories, for the discounts on them. */
export type PreviewSample = { name: string; price: number; image?: string; colour?: LineColour; cats?: string[] };
/** `colour`: its id */
export type PreviewLine = { id: number; qty: number; size?: string; colour?: string; sample?: PreviewSample };
/** What the cart can hold */
export type PreviewCatalog = {
  items: Sellable[];
  /** a product's first picture, and a colour's own under "<id>|<colour id>" */
  images: Map<number | string, string>;
  noShip: Set<number>;
  cats: Map<number, string[]>;
  /** he has no product in his store: the lines are samples */
  samples: boolean;
};

/** From his saved products: those in his store, hidden ones left out. With none at all, the samples his lines name. */
export function previewCatalog(products: readonly Row[], lines: readonly PreviewLine[], coloursOff = false): PreviewCatalog {
  const out: PreviewCatalog = { items: [], images: new Map(), noShip: new Set(), cats: new Map(), samples: false };
  for (const p of products) {
    const id = productId(p.id);
    if (id === null || out.cats.has(id) || p.deletedAt || p.hidden || typeof p.removed === "number") continue;
    const price = money(p.price);
    const sizes = productSizes(p);
    const colours = coloursOff ? [] : productColours(p);
    out.items.push({ id, name: cleanLine(p.name, PRODUCT_MAX.name), ...lineNames(cleanProductWords(p)), price, sale: salePrice(price, p.sale), quantity: sellableStock(p), ...(sizes.length ? { sizes } : {}), ...(colours.length ? { colours } : {}) });
    if (!productShips(p)) out.noShip.add(id);
    out.cats.set(id, productCategories(p));
    const first = (v: unknown) => (Array.isArray(v) ? safeStoredImage(v[0]) : "");
    if (first(p.images)) out.images.set(id, first(p.images));
    if (colours.length && p.colourPics === true && Array.isArray(p.colours)) for (const c of p.colours) if (isObj(c) && first(c.images)) out.images.set(`${id}|${String(c.id)}`, first(c.images));
  }
  if (out.items.length) return out;
  /* a sample is there in each size and colour it was picked in, with no end to its stock */
  const byId = new Map<number, Sellable>();
  for (const { id, size, colour, sample } of lines) {
    if (!sample) continue;
    const price = money(sample.price);
    const name = cleanLine(sample.name, PRODUCT_MAX.name);
    if (price === null || !name) continue;
    const p = byId.get(id) ?? { id, name, price, sale: null, quantity: UNLIMITED_STOCK };
    byId.set(id, p);
    const c = sample.colour && sample.colour.id === colour ? lineColour(sample.colour) : null;
    if (size && sizeName(size) && !p.sizes?.some((z) => z.name === sizeName(size))) p.sizes = [...(p.sizes ?? []), { name: sizeName(size), quantity: UNLIMITED_STOCK }];
    if (c && !p.colours?.some((x) => x.id === c.id)) p.colours = [...(p.colours ?? []), { ...c, quantity: UNLIMITED_STOCK }];
    const image = picture(sample.image);
    if (image) out.images.set(c ? `${id}|${c.id}` : id, image);
    out.cats.set(id, productCategories({ categories: sample.cats ?? [] }));
  }
  /* a size's stock of a colour is its own, so each colour says it in every size */
  for (const p of byId.values()) if (p.sizes && p.colours) p.colours = p.colours.map((c) => ({ ...c, sizes: Object.fromEntries((p.sizes ?? []).map((z) => [z.name, UNLIMITED_STOCK])) }));
  return { ...out, items: [...byId.values()], samples: byId.size > 0 };
}

/** Whether something in the cart is delivered to an address */
const previewShips = (lines: readonly PreviewLine[], catalog: PreviewCatalog): boolean => lines.some((l) => !catalog.noShip.has(l.id));

export type PreviewIn = {
  lines: readonly PreviewLine[];
  code?: string;
  /** the checkout's details, checked (safeOrder.ts checkCheckout) */
  to: CheckoutValue;
  catalog: PreviewCatalog;
  terms: PreviewTerms;
  discounts: readonly Coupon[];
  categories: CategoryItem[];
  features: DiscountFeatures;
  /** his own orders, for the customer's earlier ones */
  orders: readonly Row[];
  now: number;
  /** For the order that is kept: his products as saved, and Diwan's rates when he is registered for sales tax (null: not).
      Each line keeps its cost, tax rate and SKU as they are now, as every other order does. */
  tax?: { products: readonly Row[]; rates: SalesTax | null };
  /** For the order that is kept: who delivers for him (safeOrder.ts checkoutShipMode) */
  by?: ReturnType<typeof checkoutShipMode>;
};
export type PreviewMade =
  | { made: Omit<Order, "id" | "status" | "created" | "discounts"> & { discounts?: AppliedDiscount[] }; uses: string[] }
  /** the cart as it can be ordered now */
  | { no: "lines"; items: PricedLine[]; /* sizes renamed since the page opened */ sizes?: SizeNow[] }
  | { no: "coupon"; why: CouponRefusal }
  | { no: "too-big" };

/** The order the preview's checkout makes, and the discounts it uses; or why it can't be made */
export function pricePreview({ lines, code, to, catalog, terms, discounts, categories, features, orders, now, tax, by }: PreviewIn): PreviewMade {
  const priced = priceCart([...lines], catalog.items);
  if (priced.changed || !priced.items.length) return { no: "lines", items: priced.items, sizes: sizesNow(lines, catalog.items) };
  if (priced.subtotal > ORDER_LIMITS.total) return { no: "too-big" };
  const ships = previewShips(lines, catalog);
  const delivered = ships && to.fulfil === "delivery";
  const at = new Date(now);
  const used = priceDiscounts({
    list: [...discounts],
    code: code || undefined,
    lines: priced.items.map((it) => ({ id: it.id, qty: it.qty, price: it.price, cats: catalog.cats.get(it.id) ?? [] })),
    delivery: delivered && terms.covered,
    city: to.city,
    fee: terms.feeAsk ? null : terms.fee,
    customer: previewCustomer(orders, to.phone, to.email),
    features,
    catList: categories,
    today: storeToday(at),
    now: storeTime(at),
    /* a code that takes nothing off is not on the order, and none of its uses is counted (as on the public store) */
    placing: true,
  });
  if (code && used.refusal) return { no: "coupon", why: used.refusal };
  const paysFee = delivered && !used.freeDelivery;
  const fee = paysFee ? terms.fee : 0;
  const total = roundFils(priced.subtotal - used.discount + fee);
  if (total > ORDER_LIMITS.total) return { no: "too-big" };
  const items = priced.items.map((it, i): OrderItem => {
    const image = (it.colour && catalog.images.get(`${it.id}|${it.colour.id}`)) || catalog.images.get(it.id);
    /* a sample's number is no product's of his: confirming the order must never take stock from one */
    const { id, ...line } = it;
    const off = used.lineOff[i] ?? 0;
    return { ...(catalog.samples ? line : { id, ...line }), ...(image ? { image } : {}), ...(catalog.samples || !tax ? {} : lineFacts(tax.products.find((p) => productId(p.id) === id), it, tax.rates)), ...(off > 0 ? { off } : {}) };
  });
  const fast = delivered && terms.speed && speedKey(terms.speed) !== "standard" ? terms.speed : null;
  /* what a free delivery costs him: his own courier's fee only. Bastah Ship never gets an order of his preview. */
  const waived = by === "own" ? waivedFee({ ships, fulfil: to.fulfil, free: used.freeDelivery, fee: terms.feeAsk ? null : terms.fee }) : null;
  return {
    made: {
      ...to,
      /* nothing to deliver is never a pickup */
      ...(!ships ? { fulfil: "delivery" as const, shipBy: "none" as const } : !delivered ? { shipBy: "pickup" as const } : by ? { shipBy: by === "own" ? ("own" as const) : ("dukkan" as const) } : {}),
      ...(fast ? { speedName: fast.name ?? LEVEL_NAMES[fast.level] } : {}),
      ...(waived ? { waivedFee: waived } : {}),
      total,
      delivery: roundFils(fee),
      feeOpen: terms.feeAsk && paysFee,
      items,
      ...(used.coupon ? { coupon: { code: used.coupon.code, discount: used.discount } } : {}),
      ...(used.applied.length ? { discounts: used.applied } : {}),
      channel: 1,
      held: false,
    },
    uses: used.applied.map((d) => d.id),
  };
}

/** What the thank-you shows of the order as it was kept. `names`: of the discounts that took something off the products
    or the order. `nextLater`: a next-order code comes once it is delivered. */
export type PlacedPreview = Pick<Order, "fulfil"> & { number: number; items: OrderItem[]; subtotal: number; discount: number; coupon: string | null; names: string[]; delivery: number; feeOpen: boolean; total: number; ships: boolean; nextLater: boolean };
export function placedPreview(o: OwnOrder, nextLater: boolean): PlacedPreview {
  const items = o.items ?? [];
  return {
    number: o.id,
    items,
    subtotal: roundFils(items.reduce((n, it) => n + it.qty * it.price, 0)),
    discount: o.discount ?? 0,
    coupon: o.coupon?.code ?? null,
    names: o.discountNames ?? [],
    delivery: o.delivery ?? 0,
    feeOpen: o.feeOpen === true,
    fulfil: o.fulfil,
    total: o.total,
    ships: o.shipBy !== "none",
    nextLater,
  };
}

/* ---------------- its op ---------------- */

/** What the checkout sends: its details as typed, the key of the speed picked, the lines and the code */
export type PreviewForm = { name: string; phone: string; email: string; contact?: "phone" | "email"; fulfil: Fulfil; city: string; address: string; note: string; deliveryNote: string; pay: string; speed?: string; lines: PreviewLine[]; code?: string };
export type PreviewOp = { op: "preview"; kind: "orders"; id: string; value: PreviewForm; expect: number; feeOpen?: boolean };

const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const isSample = (v: unknown): v is PreviewSample =>
  isObj(v) &&
  hasExactly(v, ["name", "price"], ["image", "colour", "cats"]) &&
  text(v.name, PRODUCT_MAX.name) &&
  money(v.price) !== null &&
  (v.image === undefined || text(v.image, 300)) &&
  (v.colour === undefined || lineColour(v.colour) !== null) &&
  (v.cats === undefined || (Array.isArray(v.cats) && v.cats.length <= PRODUCT_MAX.categories && v.cats.every((c) => text(c, 80))));
const isLine = (l: unknown): l is PreviewLine =>
  isObj(l) &&
  hasExactly(l, ["id", "qty"], ["size", "colour", "sample"]) &&
  Number.isSafeInteger(l.id) &&
  Number.isSafeInteger(l.qty) &&
  (l.qty as number) >= 1 &&
  (l.size === undefined || text(l.size, SIZE_MAX.name)) &&
  (l.colour === undefined || text(l.colour, 12)) &&
  (l.sample === undefined || isSample(l.sample));
/* (what is right in them is checkCheckout's to say) */
const WORDS = ["name", "phone", "email", "fulfil", "city", "address", "note", "deliveryNote", "pay"];
const isForm = (v: unknown): v is PreviewForm =>
  isObj(v) &&
  hasExactly(v, [...WORDS, "lines"], ["contact", "speed", "code"]) &&
  WORDS.every((k) => text(v[k], 1000)) &&
  (v.contact === undefined || v.contact === "phone" || v.contact === "email") &&
  (v.speed === undefined || text(v.speed, 20)) &&
  (v.code === undefined || text(v.code, 40)) &&
  Array.isArray(v.lines) &&
  v.lines.length >= 1 &&
  v.lines.length <= ORDER_LIMITS.lines &&
  v.lines.every(isLine);

/** For OPS. `expect`: the total the checkout showed, `feeOpen`: whether it said the store confirms the delivery fee.
    `data.placed`: the thank-you's. Sent again by the same checkout it is the order as it was placed. */
export const previewOrder = {
  once: true as const,
  read: (v: Row): PreviewOp | null =>
    hasExactly(v, ["op", "kind", "id", "value", "expect"], ["feeOpen"]) &&
    TEMP_ID.test(String(v.id)) &&
    typeof v.expect === "number" &&
    Number.isFinite(v.expect) &&
    (v.feeOpen === undefined || typeof v.feeOpen === "boolean") &&
    isForm(v.value)
      ? (v as PreviewOp)
      : null,
  async run(held: OrderHeld, { id, value: form, expect, feeOpen }: PreviewOp, ctx: OrderCtx): Promise<Did | Not> {
    const s = ctx.facts.preview;
    if (!s) throw new Error("what Bastah has on was not read");
    const rows = await held.rows("discounts");
    const discounts = cleanList(rows.filter((r) => typeof r.removed !== "number"), cleanCoupon);
    const at = new Date(ctx.now);
    const placed = (o: OwnOrder): Did => ({ data: { placed: placedPreview(o, runningNextCoupon(discounts, s.features, storeToday(at), storeTime(at)) !== null) } });
    const had = await madeBy(held, id);
    if (had) return placed(had);

    const setup = await setupOf(held);
    const products = await held.rows("products");
    const catalog = previewCatalog(products, form.lines, ctx.facts.coloursOff);
    const ships = previewShips(form.lines, catalog);
    const terms = previewTerms(setup, s, { ships, city: form.city, fulfil: form.fulfil, speed: form.speed }, ctx.now);
    const checked = checkCheckout(form, { pickup: terms.pickup, delivery: terms.delivers, pays: terms.pays, cities: terms.cities, ships, emailOnly: s.emailOnly });
    if (!checked.ok) return { no: "invalid", more: { fields: checked.errors } };
    const categories = cleanCategoryList((await held.rows("categories")).filter((r) => typeof r.removed !== "number"));
    const invoice = await held.value("invoice");
    const r = pricePreview({ lines: form.lines, tax: { products, rates: taxRegistered(invoice) ? (ctx.facts.tax ?? null) : null }, by: checkoutShipMode(setup), code: form.code, to: checked.value, catalog, terms, discounts, categories, features: s.features, orders: await held.rows("orders"), now: ctx.now });
    if ("no" in r) return { no: r.no, more: r.no === "lines" ? { items: r.items, ...(r.sizes?.length ? { sizes: r.sizes } : {}) } : r.no === "coupon" ? { why: r.why } : {} };
    if (Math.abs(r.made.total - expect) > 0.0005) return { no: "changed" };
    /* free delivery and a fee the store confirms have the same total: the one he was shown (server/storeOrders.ts) */
    if (feeOpen !== undefined && feeOpen !== r.made.feeOpen) return { no: "delivery", more: { ask: r.made.feeOpen, fee: r.made.delivery } };
    if (r.uses.length) held.setRows("discounts", countDiscountUses([...rows], r.uses) as Row[]);
    return placed(await addOwnOrder(held, id, { ...r.made, taxNumber: taxNumberAtSale(invoice) }, ctx));
  },
};
