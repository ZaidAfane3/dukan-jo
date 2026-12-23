/* The records a merchant keeps in his dashboard (products, orders, coupons, reminders, invoice settings), and the
   rules that make each one safe to save. Every record read back from storage goes through these too, because what is
   stored can be old, broken or changed by hand.

   No React and no browser APIs here: once Bastah has a backend, the server runs the same rules on what it receives. */

import { INVOICE_SEND_AT, STATUS_KEYS, defaultInvoice, type InvoiceSettings, type StatusKey } from "./ordersContent";
import { latin, plainAmount } from "./digits";
import { foldText, searchMatches } from "./foldText";
import { yearsBefore } from "./jordanTime";
import { emailMatches, maskedEmail } from "./safeEmail";
import { percentOf, roundFils } from "./moneyText";
import { PLAN_NUMBER_MAX } from "./plans";
import { cleanCount, cleanDate, cleanLine, cleanLines, cleanMoney, isMediaUrl, MONEY_MAX, safeColor, safeImage, shownName, visibleLength } from "./safe";
import { otherLang, wordKey, type ProductWords, type WordField } from "./productWords";
import { cleanSku, cleanSkus, cleanVatBp, lineFactsOf } from "./reportFacts";
import { COLOUR_MAX, inBin, isKnownCity, isUnlimited, KNOWN_CITIES, kindHasSizes, lineColour, productColours, productKind, productSizes, sizeName, soldOnline, tookColoursOf, visitorEmail, withColourTotals, type LineColour, type ProductKind, type SizeStock } from "./safeOrder";

/* ============================== shared ============================== */

/** The biggest amount of money anything in a store can cost or total, in JOD. */
export const MAX_MONEY = MONEY_MAX;
/** The biggest quantity, limit or count a merchant can type. */
export const MAX_COUNT = 1_000_000;

/** A number of money in JOD (at most 3 decimals, 0 to MAX_MONEY), or null. */
export function money(v: unknown): number | null {
  const s = cleanMoney(v, MAX_MONEY);
  return s === "" ? null : Number(s);
}

/** A whole number from `min` to `max`, or `fallback`. */
export function count(v: unknown, fallback = 0, max = MAX_COUNT, min = 0): number {
  const n = cleanCount(typeof v === "number" ? Math.trunc(v) : v, max);
  return n === null || n < min ? fallback : n;
}

/** An amount as he types it: Arabic digits become Latin, one dot, at most `decimals` decimals (3 for JOD: its fils, the
    same as money() keeps), no extra zeros in front ("007" becomes "7"). Commas are read as plainAmount (digits.ts) says.
    Letters (with the dots of «د.أ»), minus signs and exponents ("1e9") are dropped. Its box takes no maxLength: the
    browser would cut a pasted "100,000.125" before the comma is gone. */
export const typedMoney = (v: string, decimals = 3) =>
  plainAmount(latin(v).replace(/(\p{L})[.,،]+/gu, "$1").replace(/[^\d.,،]/g, "")).replace(/(\..*)\./g, "$1").replace(new RegExp(`^(\\d*\\.\\d{0,${decimals}}).*$`), "$1").replace(/^0+(?=\d)/, "").slice(0, 10);

/** A whole number as he types it: what comes after a decimal point is dropped ("1.5" and "1,5" are 1, not 15), a
    comma before three digits is thousands ("1,000" is 1000), no extra zeros in front, and never above `max`. */
export const typedCount = (v: string, max?: number) => {
  const d = latin(v).replace(/[,،](?=\d{3}(?!\d))/g, "").split(/[.,،]/)[0].replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  return max !== undefined && d && Number(d) > max ? String(max) : d;
};

export const oneOf =<T>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

/** A record's id: a whole number above 0, or null. */
export const recordId = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null);

/** A point in time kept as milliseconds: a real date between 2000 and 2100, or `fallback`. */
export function time(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 946_684_800_000 && v <= 4_102_444_800_000 ? Math.trunc(v) : fallback;
}

/** A picture kept with a record: picture data, a picture kept on Bastah's server (/media/..., server/media.ts), or a
    picture file of the site itself (the demo store's photos). */
export function picture(v: unknown): string {
  if (typeof v !== "string") return "";
  if (safeImage(v) || isMediaUrl(v)) return v;
  return /^\/[a-z0-9_-]+(\/[a-z0-9_-]+)*\/[a-z0-9_.-]+\.(jpe?g|png|webp|gif)$/i.test(v) && !v.includes("..") ? v : "";
}

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** A saved list: each entry is cleaned, and the ones that can't be are dropped. Anything else gives an empty list. */
export function cleanList<T>(raw: unknown, clean: (x: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    const r = record(x);
    const c = r && clean(r);
    return c ? [c] : [];
  });
}

/** Today's date in the store's time zone (yyyy-mm-dd). Coupon dates are compared with this, on the server too. */
export function storeToday(now = new Date(), timeZone = "Asia/Amman"): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** The latest birthday a shopper may give: 10 years before today in Jordan (his page's calendar and the server) */
export const latestBirthday = (today = storeToday()): string => yearsBefore(today, 10);

/** The time of day in the store's time zone (HH:MM). A discount's start and end hours are compared with this. */
export function storeTime(now = new Date(), timeZone = "Asia/Amman"): string {
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  } catch {
    return now.toISOString().slice(11, 16);
  }
}

/** The Jordan date and time of a moment as one number (ms, as if it were UTC): two of them are compared to know how far
    off a phone's Jordan time is, whether its clock or its time zone rules are wrong */
export function jordanWall(now = Date.now()): number {
  const at = new Date(now);
  return Date.parse(`${storeToday(at)}T${storeTime(at)}:00Z`) + (((now % 60_000) + 60_000) % 60_000);
}

/* ============================== products ============================== */

export type SendBy = "whatsapp" | "email" | "both";
const SEND_BY: readonly SendBy[] = ["whatsapp", "email", "both"];

/* (ProductWords: its name and description in the store's other language, components/productWords.ts) */
export type Product = ProductWords & {
  id: number;
  /* Photos of the product (small pictures kept with it), the first one is the main one */
  images?: string[];
  /* The part of the main picture that stays visible when the store crops it (percent from the left and the top) */
  focus?: { x: number; y: number; zoom?: number };
  name: string;
  /* What kind of product it is (none: "standard"): clothing and shoes are sold in sizes, digital codes and services are not shipped */
  kind?: ProductKind;
  /* Clothing and shoes: each size and its own stock. The product's `quantity` is then all of them together */
  sizes?: SizeStock[];
  /* Clothing and shoes: a picture of his size chart, opened from the product page beside the sizes */
  sizeChart?: string;
  /* Its colours, all inside this one product (safeOrder.ts productColours): none when it has no colours. With them the
     product's `quantity` (and each size's) is all its colours together */
  colours?: ProductColour[];
  /* each colour has its own pictures (the form's «صورة مختلفة لكل لون»); a colour without any shows the product's */
  colourPics?: boolean;
  price: number | null;
  sale: number | null;
  cost: number | null;
  /* Optional: his own code for the product (SKU), and one for each of its sizes and colours (`skus`, components/
     reportFacts.ts sizeSkuKey / colourSkuKey). An order line keeps the one it sold (reportFacts.ts lineSku). */
  sku?: string;
  skus?: Record<string, string>;
  /* Its sales tax (VAT) rate in hundredths of a percent, one of Diwan's (platform setting sales_tax), chosen only by a
     store registered for sales tax; none: Diwan's standard rate (reportFacts.ts productVat) */
  vatBp?: number;
  /* Optional, and a product can be in several: none means the store shows it under "Other" ("أخرى") */
  categories: string[];
  /* The first of them ("" when none): kept for whatever reads one category (old saved products had only this) */
  category: string;
  brand: string;
  description: string;
  /* Shown on the store's product card: a short notes line, and a small label on the picture */
  notes?: string;
  badge?: string;
  /* How many are in stock. Not used while `unlimited` is on (it keeps the last count he typed) */
  quantity: number;
  /* The stock has no limit: never sold out, never low. Old products saved 9999 for this; they are read as unlimited */
  unlimited?: boolean;
  hidden: boolean;
  featured: boolean;
  shipping: boolean;
  lowAt: number;
  restockMin: number;
  restockPct: number;
  /* how the notifications go out: to him when it runs low, and to the customers waiting for it */
  lowBy?: SendBy;
  restockBy?: SendBy;
  /* he switched this product's notifications off (owner, 16 Dec 2026): no "running low" / "run out" for it */
  alertsOff?: boolean;
  created: number;
  deletedAt?: number;
  /* How many the public store sold online, per size ("" without sizes): kept as it is, so the server can tell how many
     orders his copy has not seen yet (safeOrder.ts SOLD_ONLINE) */
  soldOnline?: Record<string, number>;
  /* Made from one of his Instagram posts (components/InstagramImport.tsx): Instagram's id of the post. The server also
     keeps it (instagram_imports), so the same post is never imported twice */
  instagram?: string;
};

/** One colour of a product as it is saved: an id made when it was added, its name in Arabic and English (one is enough),
    its swatch ("#rrggbb"), its own pictures (when the product has `colourPics`), and its stock: `quantity` for a product
    without sizes, `sizes` (size name -> stock) for one in sizes. */
export type ProductColour = { id: string; ar: string; en: string; hex: string; images?: string[]; quantity?: number; sizes?: Record<string, number> };

/** A product's colours as they are saved (none: it has no colours), each cleaned (safeOrder productColours) with its own
    pictures (at most 6, only when the product has `colourPics`) */
export function cleanColours(x: Record<string, unknown>, pic: (v: unknown) => string = picture): ProductColour[] {
  const stock = productColours(x);
  if (!stock.length) return [];
  const raw = Array.isArray(x.colours) ? x.colours : [];
  const own = x.colourPics === true;
  return stock.map((c) => {
    const r = raw.find((y) => record(y)?.id === c.id) as Record<string, unknown> | undefined;
    const images = own && Array.isArray(r?.images) ? r.images.map(pic).filter(Boolean).slice(0, COLOUR_MAX.pictures) : [];
    return { id: c.id, ar: c.ar, en: c.en, hex: c.hex, ...(images.length ? { images } : {}), ...(c.sizes ? { sizes: c.sizes } : { quantity: c.quantity }) };
  });
}

/** The limits of each product field, shared by the form and the checks. */
/* (13 Dec 2026, the mock-up's limits: name 120, brand 60, notes 120, badge 24. A new category is typed in at most 30,
   while one saved before at up to 40 still reads whole.) */
export const PRODUCT_MAX = { name: 120, category: 40, categories: 10, brand: 60, notes: 120, badge: 24, description: 2000 };
/** The most a new category can be typed in (the product form's box) */
export const NEW_CATEGORY_MAX = 30;

/** A product's words in the store's other language as they are saved (components/productWords.ts), cleaned and cut like its
    main words. One other language a field, never the main words' own: words left in it after a rename go
    (productWords.ts otherLang; the form says so first, unusedWords). */
export function cleanProductWords(x: Record<string, unknown>): ProductWords {
  const out: ProductWords = {};
  const name = (v: unknown) => cleanLine(v, PRODUCT_MAX.name);
  const description = (v: unknown) => cleanLines(v, PRODUCT_MAX.description);
  const badge = (v: unknown) => cleanLine(v, PRODUCT_MAX.badge);
  const notes = (v: unknown) => cleanLine(v, PRODUCT_MAX.notes);
  const words = { notes: notes(x.notes), notesAr: notes(x.notesAr), notesEn: notes(x.notesEn), badge: badge(x.badge), badgeAr: badge(x.badgeAr), badgeEn: badge(x.badgeEn), name: name(x.name), nameAr: name(x.nameAr), nameEn: name(x.nameEn), description: description(x.description), descriptionAr: description(x.descriptionAr), descriptionEn: description(x.descriptionEn) };
  for (const f of ["name", "description", "notes", "badge"] as WordField[]) {
    const k = wordKey(f, otherLang(words, f));
    if (words[k]) out[k] = words[k];
  }
  return out;
}

export type ProductProblem = "name" | "price" | "sale" | "images" | "quantity" | "sizes";

/** What is wrong with a product before it is saved, field by field (empty when nothing is).
    The category is optional (an empty one shows under "Other" in the store). At least one photo is required: only
    pictures that are really there count (one still uploading or that failed to load is not in `images`).
    The quantity is required unless the stock is unlimited; `quantity` null means the field was left empty. */
export function productProblems(p: Pick<Product, "name" | "price" | "sale"> & { images?: unknown[]; quantity: number | null; unlimited?: boolean; kind?: ProductKind; sizes?: { name: string; quantity: unknown }[] }): ProductProblem[] {
  const out: ProductProblem[] = [];
  if (visibleLength(cleanLine(p.name, PRODUCT_MAX.name)) < 2) out.push("name");
  if (p.price === null || money(p.price) === null) out.push("price");
  if (p.sale !== null && (p.price === null || money(p.sale) === null || !(p.sale < p.price))) out.push("sale");
  if (!(Array.isArray(p.images) && p.images.some((x) => !!picture(x)))) out.push("images");
  /* clothing and shoes need at least one size with a name (their stock is the sizes'); the others need their quantity */
  if (kindHasSizes(productKind(p.kind))) {
    if (!(p.sizes ?? []).some((s) => sizeName(s.name))) out.push("sizes");
  } else if (p.unlimited !== true && (p.quantity === null || count(p.quantity, -1) < 0)) out.push("quantity");
  return out;
}

const percent = (v: unknown) => Math.max(0, Math.min(100, typeof v === "number" && Number.isFinite(v) ? v : 50));

export function cleanProduct(raw: Record<string, unknown>): Product | null {
  /* a product in colours counts its colours: its sizes and quantity are theirs together */
  const x = withColourTotals(raw);
  const id = recordId(x.id);
  if (id === null) return null;
  const price = money(x.price);
  const sale = money(x.sale);
  const f = record(x.focus);
  const images = Array.isArray(x.images) ? x.images.map(picture).filter(Boolean).slice(0, 6) : [];
  const categories = productCategories(x);
  return {
    id,
    images,
    focus: f ? { x: percent(f.x), y: percent(f.y), ...(typeof f.zoom === "number" && Number.isFinite(f.zoom) ? { zoom: Math.max(1, Math.min(4, f.zoom)) } : {}) } : undefined,
    name: shownName(cleanLine(x.name, PRODUCT_MAX.name)),
    ...cleanProductWords(x),
    ...(() => {
      const kind = productKind(x.kind);
      const sizes = productSizes(x);
      const chart = kindHasSizes(kind) ? picture(x.sizeChart) : "";
      return kind === "standard" ? {} : { kind, ...(kindHasSizes(kind) ? { sizes } : {}), ...(chart ? { sizeChart: chart } : {}) };
    })(),
    ...(() => {
      const colours = cleanColours(x);
      return colours.length ? { colours, ...(x.colourPics === true ? { colourPics: true } : {}) } : {};
    })(),
    price,
    /* a sale price that is not below the price is no sale */
    sale: sale !== null && price !== null && sale < price ? sale : null,
    cost: money(x.cost),
    ...(cleanSku(x.sku) ? { sku: cleanSku(x.sku) } : {}),
    ...(cleanSkus(x.skus, x) ? { skus: cleanSkus(x.skus, x) } : {}),
    ...(cleanVatBp(x.vatBp) !== undefined ? { vatBp: cleanVatBp(x.vatBp) } : {}),
    categories,
    category: categories[0] ?? "",
    brand: cleanLine(x.brand, PRODUCT_MAX.brand),
    description: cleanLines(x.description, PRODUCT_MAX.description),
    notes: cleanLine(x.notes, PRODUCT_MAX.notes),
    badge: cleanLine(x.badge, PRODUCT_MAX.badge),
    /* an old product whose 9999 meant "unlimited" keeps no fake count */
    /* a product in sizes counts all of its sizes, and is never "unlimited" */
    quantity: productSizes(x).length ? productSizes(x).reduce((n, s) => n + s.quantity, 0) : isUnlimited(x) && x.unlimited === undefined ? 0 : count(x.quantity),
    unlimited: kindHasSizes(productKind(x.kind)) ? false : isUnlimited(x),
    hidden: x.hidden === true,
    featured: x.featured === true,
    shipping: x.shipping !== false,
    lowAt: count(x.lowAt, 5),
    restockMin: count(x.restockMin, 15),
    restockPct: count(x.restockPct, 100, 100),
    lowBy: oneOf(x.lowBy, SEND_BY, "both"),
    restockBy: oneOf(x.restockBy, SEND_BY, "both"),
    ...(x.alertsOff === true ? { alertsOff: true } : {}),
    created: time(x.created, 0),
    ...(inBin(x) ? { deletedAt: time(x.deletedAt, Date.now()) } : {}),
    ...(Object.keys(soldOnline(x.soldOnline)).length ? { soldOnline: soldOnline(x.soldOnline) } : {}),
    ...(typeof x.instagram === "string" && INSTAGRAM_ID.test(x.instagram) ? { instagram: x.instagram } : {}),
  };
}

/** Instagram's id of a post: digits (and, to be safe, "_" between its parts), at most 40 */
export const INSTAGRAM_ID = /^[0-9][0-9_]{0,39}$/;

/** A category name as it is saved, or "" when nothing is left of it. */
export const cleanCategory = (v: unknown) => cleanLine(v, PRODUCT_MAX.category);

/** A product's categories as they are saved: each one cleaned, once, at most 10. A product saved before it could have
    several has only `category`, which becomes a list of one. */
export function productCategories(x: { categories?: unknown; category?: unknown }): string[] {
  const raw = Array.isArray(x.categories) ? x.categories : [x.category];
  return Array.from(new Set(raw.map(cleanCategory).filter(Boolean))).slice(0, PRODUCT_MAX.categories);
}

/* ============================== orders ============================== */

export type OrderItem = { id?: number; name: string; qty: number; price: number; image?: string; /* the size chosen (clothing and shoes) */ size?: string; /* the colour chosen (a product in colours): its id, names and swatch */ colour?: LineColour; /* how many pieces it took out of the stock (safeOrder stockTaken): a cancel gives back exactly that. Older orders have none (their qty) */ took?: number; /* a line with no colour of a product in colours: what each colour gave (colour id -> pieces), so a cancel gives each its own */ tookColours?: Record<string, number>; /* kept from its product when the line was made (components/reportFacts.ts lineFacts), never changed after: what one piece cost him (none when he set no cost price), its sales tax rate (hundredths of a percent; only for a store registered for sales tax) and its SKU */ cost?: number; vatBp?: number; sku?: string; /* what the order's product discounts took off this line at checkout (JOD; components/discounts.ts priceDiscounts lineOff), so its tax is worked out on what it was really sold for. Left out: nothing, or an older order */ off?: number };

export type Order = {
  id: number;
  customer: string;
  phone: string;
  /* The customer's email. A store order has his phone or his email, or both (owner, 15 Dec 2026: an order nobody delivers
     may have the email alone, then `phone` is ""; a delivered one always has the phone) */
  email?: string;
  /* A store order's email comes masked (components/safeEmail.ts: "sa***@gmail.com", owner 18 Dec 2026), so two customers
     may look the same: `emailKey` tells them apart (the server's fingerprint of the full address at this store, never
     the address). Left out on orders he added himself (their email is his own typing) and with no email. */
  emailKey?: string;
  total: number;
  status: StatusKey;
  channel: 0 | 1;
  /* For orders added by hand: where the customer ordered (WhatsApp, Instagram, ...) */
  source?: number;
  /* What was ordered: the product name, how many, and the price of one */
  items?: OrderItem[];
  /* Orders placed in the store also carry where to deliver, a note and how the customer pays */
  /* "pickup": the customer collects it from the store, so there is no city or address */
  fulfil?: "delivery" | "pickup";
  city?: string;
  address?: string;
  note?: string;
  /* the customer's note for the courier («ملاحظات التوصيل»), a delivered order only */
  deliveryNote?: string;
  pay?: "cliq" | "cash" | "card";
  /* The coupon used at checkout: its code and what it took off (the total is already after it) */
  coupon?: { code: string; discount: number };
  /* Orders from his store preview (the Discounts page): the ids of the discounts it got, so a cancel gives each one's
     use back. Older orders have none (their coupon code is used) */
  discounts?: string[];
  /* What its discounts took off the products and the order (the total is already after it; free delivery is in
     `delivery`), a typed code's or an automatic one's, and their names (a code, or the name customers saw), for the order
     panel and the invoice. Left out when nothing was taken off. */
  discount?: number;
  discountNames?: string[];
  /* The free delivery discounts it got (a code, or the name customers saw), apart from discountNames: free delivery is in
     the delivery line, never the discount. The Reports' discount card lists them too (owner, 19 Dec 2026). */
  shipNames?: string[];
  /* Orders from the store: the delivery fee the customer paid (already in the total; 0 when delivery was free). Older
     orders and orders added by hand have none, so Reports leaves their delivery out instead of guessing it */
  delivery?: number;
  /* Orders from the store: true when no fee was in the total because the store confirms it (his own courier with no fee
     set), false when the delivery was free or charged. Older orders have none (the Orders page works it out as before) */
  feeOpen?: boolean;
  /* An order from his own store preview: whether it took its stock from the products saved in this browser. Since
     2026-11-22 it takes it only once he confirms it (safeOrder holdsStockAfter), and is saved with false until then;
     left out on older ones, which took it when they were placed (they hold it unless cancelled or refunded). */
  held?: boolean;
  /* The order archive (components/orderArchive.ts): when it went to the archive (by hand; on a store order the server
     also sends the time the store's rule took it there), when he put it back on the board, and when it was delivered (an
     order he added himself keeps its own, set when he marks it delivered). Left out while there is none. */
  archived?: number;
  boardAt?: number;
  doneAt?: number;
  /* An order he added himself and then deleted: why, in his words. It is kept in the archive as a cancelled order marked
     «محذوف» (owner, 23 Dec 2026); left out again when he puts it back or gives it another status. */
  deletedWhy?: string;
  /* who takes it to the customer (the order panel's «الطريقة»): Bastah Ship, the store's own courier, or pickup. Store
     orders have it from the server; one added by hand keeps the way he chose. */
  shipBy?: "dukkan" | "own" | "pickup" | "none";
  /* the store's sales tax number as it was when the order was placed (R33: components/reportFacts.ts taxNumberAtSale), ""
     when the store was not registered for sales tax then; its invoice prints this one. Left out on older orders. */
  taxNumber?: string;
  created: number;
};

export const ORDER_MAX = { customer: 60 };

export function cleanOrder(x: Record<string, unknown>): Order | null {
  const id = recordId(x.id);
  if (id === null) return null;
  const items = cleanList(x.items, (i) => {
    /* as long as a product's name may be (the server keeps order lines at it too), so two that differ late stay apart */
    const name = cleanLine(i.name, PRODUCT_MAX.name);
    const price = money(i.price);
    const image = picture(i.image);
    const id = recordId(i.id);
    const size = sizeName(i.size);
    const colour = lineColour(i.colour);
    /* up to the most a line can have (safeOrder ORDER_LIMITS.qty: a product's whole stock) */
    const qty = count(i.qty, 1, MAX_COUNT, 1);
    const took = typeof i.took === "number" && Number.isSafeInteger(i.took) && i.took >= 0 ? Math.min(i.took, qty) : null;
    /* what each colour gave a line with no colour (safeOrder stockTaken), cleaned as the server cleans it */
    const from = colour ? null : tookColoursOf(i.tookColours);
    return name && price !== null ? { ...(id ? { id } : {}), name, qty, price, ...(image ? { image } : {}), ...(size ? { size } : {}), ...(colour ? { colour } : {}), ...(took !== null ? { took } : {}), ...(from ? { tookColours: from } : {}), ...lineFactsOf(i) } : null;
  });
  /* only a cancelled or refunded order can be a deleted one */
  const ended = x.status === "cancelled" || x.status === "refunded";
  return {
    id,
    customer: shownName(cleanLine(x.customer, ORDER_MAX.customer)),
    phone: cleanLine(x.phone, 20).replace(/[^\d+ ]/g, ""),
    /* an address typed (an order he added himself), or a store order's as the server masked it */
    ...(visitorEmail(x.email) || maskedEmail(x.email) ? { email: visitorEmail(x.email) || maskedEmail(x.email) } : {}),
    ...(typeof x.emailKey === "string" && /^[0-9a-f]{16,64}$/.test(x.emailKey) ? { emailKey: x.emailKey } : {}),
    total: money(x.total) ?? 0,
    status: oneOf(x.status, STATUS_KEYS, "pending"),
    channel: x.channel === 1 ? 1 : 0,
    ...(x.source !== undefined ? { source: count(x.source, 0, 20) } : {}),
    ...(items.length ? { items } : {}),
    /* (an order with nothing to deliver is never a pickup, whatever an older one was kept as) */
    ...(x.fulfil === "pickup" || x.fulfil === "delivery" ? { fulfil: x.shipBy === "none" ? ("delivery" as const) : x.fulfil } : {}),
    /* a city of the list (in either language), or one staff added to Bastah Ship's cities in Diwan: a short plain name,
       kept only when it needs no cleaning */
    ...(isKnownCity(x.city) || (typeof x.city === "string" && x.city !== "" && cleanLine(x.city, 40) === x.city) ? { city: x.city } : {}),
    ...(typeof x.address === "string" ? { address: cleanLine(x.address, 200) } : {}),
    ...(typeof x.note === "string" ? { note: cleanLines(x.note, 500) } : {}),
    ...(typeof x.deliveryNote === "string" && x.deliveryNote ? { deliveryNote: cleanLines(x.deliveryNote, 300) } : {}),
    ...(x.pay !== undefined ? { pay: oneOf(x.pay, ["cliq", "cash", "card"] as const, "cash") } : {}),
    ...(couponOf(x.coupon) ? { coupon: couponOf(x.coupon) } : {}),
    /* saved as the discounts it got ({ id, ... }) or their ids: kept as ids */
    ...(Array.isArray(x.discounts) ? { discounts: x.discounts.flatMap((d) => (typeof d === "string" ? [d] : d && typeof d === "object" && typeof (d as { id?: unknown }).id === "string" ? [(d as { id: string }).id] : [])).map((d) => cleanLine(d, 60)).filter(Boolean).slice(0, 20) } : {}),
    ...discountOf(x),
    ...shipNamesOf(x),
    ...(money(x.delivery) !== null ? { delivery: money(x.delivery) as number } : {}),
    ...(typeof x.feeOpen === "boolean" ? { feeOpen: x.feeOpen } : {}),
    ...(typeof x.held === "boolean" ? { held: x.held } : {}),
    /* (a deleted order that is live again by an older mix of two devices' copies: neither the reason nor the archive's mark) */
    ...(time(x.archived, 0) && !(x.deletedWhy && !ended) ? { archived: time(x.archived, 0) } : {}),
    ...(time(x.boardAt, 0) ? { boardAt: time(x.boardAt, 0) } : {}),
    ...(time(x.doneAt, 0) ? { doneAt: time(x.doneAt, 0) } : {}),
    ...(ended && typeof x.deletedWhy === "string" && cleanLines(x.deletedWhy, 500) ? { deletedWhy: cleanLines(x.deletedWhy, 500) } : {}),
    ...(x.shipBy === "dukkan" || x.shipBy === "own" || x.shipBy === "pickup" || x.shipBy === "none" ? { shipBy: x.shipBy } : {}),
    ...(typeof x.taxNumber === "string" ? { taxNumber: taxNumber(x.taxNumber) } : {}),
    created: time(x.created, 0),
  };
}

/** A phone's digits without the country code or leading 0, so 079…, 79… and +962 79… (in any digits) compare the same */
export const phoneDigits = (v: string) => latin(v).replace(/\D/g, "").replace(/^(00962|962|0)/, "");

/** The Orders page's search: an order whose number, customer name, phone or email has what was typed. A phone is found
    however it is typed (079…, 79… or +962 79…); the email is matched as the merchant sees it, masked (a whole address
    typed finds the orders with its masked form: components/safeEmail.ts emailMatches). The server searches its store
    orders with this too (server/storeOrders.ts), over the masked address only, never the full one it keeps, so the
    hidden part can't be found out or a guessed address confirmed by searching. */
export function orderMatches(x: { id: number; customer: string; phone: string; email?: string }, query: string): boolean {
  const q = foldText(query).replace(/^#/, "");
  if (!q) return true;
  const qd = phoneDigits(q);
  return String(x.id).includes(q) || searchMatches([x.customer], q) || x.phone.includes(q) || emailMatches(x.email, q) || (qd.length >= 3 && phoneDigits(x.phone).includes(qd));
}

/** An order's coupon as saved: a valid code and a discount, or nothing */
function couponOf(v: unknown): Order["coupon"] {
  if (!v || typeof v !== "object") return undefined;
  const o = v as Record<string, unknown>;
  const code = typeof o.code === "string" ? o.code.toUpperCase() : "";
  const discount = money(o.discount);
  return COUPON_CODE.test(code) && discount !== null ? { code, discount } : undefined;
}

/* An order's discount and the names of the discounts that took it off: as sent (`discount`, the server's order) or worked
   out from the discounts it got (`discounts` as { code, name, dtype, amount }: his store preview's orders), else its
   coupon's; the names from those discounts (free delivery left out: it is in the delivery line), or as kept
   (`discountNames`), else the coupon's code */
function discountOf(x: Record<string, unknown>): Pick<Order, "discount" | "discountNames"> {
  const took = (Array.isArray(x.discounts) ? x.discounts : []).filter(
    (d): d is Record<string, unknown> => !!d && typeof d === "object" && (d as Record<string, unknown>).dtype !== "ship" && (money((d as Record<string, unknown>).amount) ?? 0) > 0,
  );
  const coupon = couponOf(x.coupon);
  const sum = took.reduce((n, d) => n + (money(d.amount) ?? 0), 0);
  const amount = money(x.discount) || coupon?.discount || (sum ? roundFils(sum) : 0);
  if (!amount) return {};
  const named = took.length ? took.map((d) => (typeof d.code === "string" && d.code) || d.name) : Array.isArray(x.discountNames) ? x.discountNames : coupon ? [coupon.code] : [];
  const names = named.map((n) => cleanLine(n, 80)).filter(Boolean).slice(0, 10);
  return { discount: amount, ...(names.length ? { discountNames: names } : {}) };
}

/** The name kept for a free delivery offer with no code and no name (the store's older automatic "free delivery over X"
    offer): the pages write it as the Discounts page names that kind, «توصيل مجاني» / "Free delivery"
    (sectionNumbers.ts promotionName) */
export const FREE_DELIVERY_OFFER = "*free-delivery*";

/* An order's free delivery discounts by name: from the discounts it got (dtype "ship", a code or the name customers saw;
   one with neither: FREE_DELIVERY_OFFER), else as kept */
function shipNamesOf(x: Record<string, unknown>): Pick<Order, "shipNames"> {
  const ship = (Array.isArray(x.discounts) ? x.discounts : []).filter((d): d is Record<string, unknown> => !!d && typeof d === "object" && (d as Record<string, unknown>).dtype === "ship");
  const named = ship.length ? ship.map((d) => (typeof d.code === "string" && d.code) || (typeof d.name === "string" && d.name) || FREE_DELIVERY_OFFER) : Array.isArray(x.shipNames) ? x.shipNames : [];
  const names = named.map((n) => cleanLine(n, 80)).filter(Boolean).slice(0, 5);
  return names.length ? { shipNames: names } : {};
}

/* ============================== coupons ============================== */

export type CouponType = 0 | 1 | 2 | 3; /* discount, free shipping, custom, next order */
export type CouponKind = "percent" | "fixed" | "shipping";

export type Coupon = {
  id: string;
  type: CouponType;
  /* Optional: "" means none, and the code is shown in its place */
  name: string;
  code: string;
  /* Optional note about the coupon, a few lines */
  description?: string;
  kind: CouponKind;
  value: number;
  minOrder: number;
  start: string; /* YYYY-MM-DD, or "" for "starts now" */
  end: string; /* YYYY-MM-DD, or "" for "no end date" */
  limit: number; /* 0 = unlimited */
  validDays: number; /* only for next-order coupons */
  /* next-order coupons: the day it was made (YYYY-MM-DD), from which its days are counted when it has no start date */
  from?: string;
  used: number;
  /* How many of those uses were orders on the public store, counted by the server: kept as it is, so a save of an older
     copy of the coupons gets the uses it has not seen added again (mergeUsedOnline) */
  usedOnline?: number;
  active: boolean;
  /* When it was made (ms), kept when it is edited: two copies of it with the same id are the same coupon saved twice,
     not two (listMerge.ts sameMaking). Coupons made before it have none. */
  created?: number;

  /* ---- The «الخصومات» / Discounts page (13 Dec 2026): coupons and the free delivery offer became one list of discounts.
     Every field below is optional and left out when it has its starting value, so a coupon saved before them reads the
     same as it always did (a code, the whole order, every customer, no other discount with it) and is never rewritten.
     The checkout rules for them are in components/discounts.ts. ---- */
  /* what it takes off: products, buy X get Y, the order, or the delivery. Left out: worked out from `kind` (discountType) */
  dtype?: DiscountType;
  /* "auto": applied by itself, with no code (its `name` is what customers see). Left out: a code the customer types */
  method?: "auto";
  /* amount off products: chosen categories ("cats") instead of chosen products (left out) */
  applies?: "cats";
  /* the chosen products (ids) or categories (names) */
  picks?: number[];
  cats?: string[];
  /* buy X get Y: the customer buys `buyQty` pieces, or spends `buyAmt` JOD ("amt"), of `buyPicks`, and gets `getQty`
     pieces of `getPicks` free, `getVal` percent off, or `getVal` JOD off each ("each"); at most `perOrder` times in one
     order (left out: as many times as the cart allows) */
  buyBy?: "amt";
  buyQty?: number;
  buyAmt?: number;
  buyPicks?: number[];
  getQty?: number;
  getPicks?: number[];
  getKind?: "pct" | "each";
  getVal?: number;
  perOrder?: number;
  /* free delivery: only to these cities (KNOWN_CITIES English names; left out: every city), and only when the delivery
     fee is at most `cap` JOD */
  cities?: string[];
  cap?: number;
  /* who can use it: customers with no order at the store yet ("new") or with one ("back"); left out: everyone */
  who?: "new" | "back";
  /* a minimum number of pieces instead of `minOrder` (an amount) */
  minQty?: number;
  /* once per customer, known by the mobile number or email used at checkout */
  oneEach?: boolean;
  /* the other kinds of discount it can be used with in one cart; left out: none */
  comb?: { prod?: boolean; order?: boolean; ship?: boolean };
  /* the hour it starts and ends on its days (HH:MM, Jordan time). Left out: the whole day, as coupons always had */
  startT?: string;
  endT?: string;
};

/** The four kinds of discount, in the order the type window lists them */
export const DISCOUNT_TYPES = ["prod", "bxgy", "order", "ship"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

/** What a discount takes off. A coupon saved before discounts had types: a free shipping one is free delivery, any other
    (discount, custom, next order) is an amount off the order. */
export const discountType = (c: Pick<Coupon, "dtype" | "kind">): DiscountType => c.dtype ?? (c.kind === "shipping" ? "ship" : "order");

/** A coupon code: 3 to 20 Latin capital letters and digits (16 before the Discounts page: those codes still pass). */
export const COUPON_CODE = /^[A-Z0-9]{3,20}$/;

/** The limits of the coupon's text fields. */
export const COUPON_MAX = { name: 50, description: 300 };

/** A coupon's name as it is saved: "" when nothing visible is left (only spaces or invisible characters). */
export const cleanCouponName = (v: unknown) => {
  const s = cleanLine(v, COUPON_MAX.name);
  return visibleLength(s) ? s : "";
};

/** A coupon's description as it is saved: "" when nothing visible is left. */
export const cleanCouponDescription = (v: unknown) => {
  const s = cleanLines(v, COUPON_MAX.description);
  return visibleLength(s) ? s : "";
};

/* The name is optional, so it is not checked: an empty one shows the code */
export type CouponProblem = "code" | "dup" | "value" | "percent" | "overMin" | "min" | "past" | "dates" | "days";

/** What is wrong with a coupon before it is saved. `taken` are the codes of his other coupons; `keepEnd` is the end
    date it already had (an expired coupon can be edited without moving its date). */
export function couponProblems(c: Omit<Coupon, "id" | "used" | "active">, taken: string[], keepEnd = "", today = storeToday()): CouponProblem[] {
  const out: CouponProblem[] = [];
  if (!COUPON_CODE.test(c.code)) out.push("code");
  else if (taken.some((t) => t.toUpperCase() === c.code)) out.push("dup");
  if (c.kind !== "shipping") {
    if (!(c.value > 0) || money(c.value) === null) out.push("value");
    else if (c.kind === "percent" && c.value > 100) out.push("percent");
    /* A fixed discount bigger than the smallest allowed order would make the order free */
    else if (c.kind === "fixed" && c.minOrder > 0 && c.value > c.minOrder) out.push("overMin");
  }
  /* a minimum above what a store can charge would be read back as no minimum at all (money() gives null) */
  if (c.minOrder > 0 && money(c.minOrder) === null) out.push("min");
  if ((c.start && !cleanDate(c.start)) || (c.end && !cleanDate(c.end))) out.push("dates");
  else if (c.end && c.end < today && c.end !== keepEnd) out.push("past");
  /* both dates count, so a coupon may start and end on the same day */
  else if (c.start && c.end && c.end < c.start) out.push("dates");
  if (c.type === 3 && !(c.validDays >= 1 && c.validDays <= 365)) out.push("days");
  return out;
}

/** Where a coupon is in its dates today, in Jordan time with both days counting: before its start day ("soon"), after
    its end day ("ended"), or inside them ("now"). The checkout (checkCoupon, here and on the server) and the merchant's
    coupons list (Coupons.tsx) both go by this. */
export function couponDates(c: { start: string; end: string; startT?: string; endT?: string }, today = storeToday(), now = storeTime()): "soon" | "ended" | "now" {
  /* a discount with hours (the Discounts page) starts and ends at them on its first and last day */
  if (c.start && (today < c.start || (today === c.start && !!c.startT && now < c.startT))) return "soon";
  if (c.end && (today > c.end || (today === c.end && !!c.endT && now > c.endT))) return "ended";
  return "now";
}

/** A next-order coupon past its days: counted from its start date, or the day it was made, both days included */
export function nextOrderEnded(c: { type?: CouponType; validDays?: number; start?: string; from?: string }, today = storeToday()): boolean {
  if (c.type !== 3 || !c.validDays || c.validDays <= 0) return false;
  const base = c.start || c.from;
  if (!base || !/^\d{4}-\d{2}-\d{2}$/.test(base)) return false;
  const last = new Date(`${base}T00:00:00Z`);
  last.setUTCDate(last.getUTCDate() + c.validDays - 1);
  return today > last.toISOString().slice(0, 10);
}

/** Why a code typed at checkout is not taken */
/* (Discounts, components/discounts.ts: "items": none of the products it is for is in the cart; "customer": this
   customer can't use it, a new customers' code on a second order or a once-per-customer code used before; "origin": a
   next-order code whose order is no longer delivered; "offerEnded": a next-order code past its days, or its coupon
   deleted, switched off, used up or not allowed by Bastah: server/nextOrderCodes.ts usableNextCode) */
export type CouponRefusal = "unknown" | "off" | "soon" | "ended" | "usedUp" | "min" | "items" | "customer" | "origin" | "offerEnded";

/** A coupon code typed at checkout, checked against the store's coupons. The server must do the same with its own list:
    found whatever its case and spaces, switched on, inside its dates (Jordan time, both days count), not used up, and the
    order reaching its minimum. The discount is worked out from the subtotal and never goes over it. */
export function checkCoupon(code: unknown, coupons: Coupon[], subtotal: number, today = storeToday()): { ok: true; coupon: Coupon; discount: number; freeDelivery: boolean } | { ok: false; why: CouponRefusal } {
  const typed = typeof code === "string" ? latin(code).replace(/\s+/g, "").toUpperCase() : "";
  /* an automatic discount has no code to type */
  /* (a next-order coupon's prefix is no code: each order gets its own, server/nextOrderCodes.ts) */
  const c = COUPON_CODE.test(typed) ? coupons.find((x) => x.method !== "auto" && x.type !== 3 && x.code.toUpperCase() === typed) : undefined;
  if (!c) return { ok: false, why: "unknown" };
  if (!c.active) return { ok: false, why: "off" };
  const when = couponDates(c, today);
  if (when !== "now") return { ok: false, why: when };
  if (c.limit > 0 && c.used >= c.limit) return { ok: false, why: "usedUp" };
  if (c.minOrder > 0 && subtotal < c.minOrder) return { ok: false, why: "min" };
  /* a percent is worked out in whole fils, half a fils going up (moneyText.ts percentOf): the same in the cart and on the server */
  const off = c.kind === "percent" ? percentOf(subtotal, c.value) : c.kind === "fixed" ? c.value : 0;
  return { ok: true, coupon: c, discount: roundFils(Math.min(subtotal, Math.max(0, off))), freeDelivery: c.kind === "shipping" };
}

/** The saved coupons after an order used one: that code counts one more use (its limit is checked against this).
    Every other part of each coupon is kept exactly as saved. Used by the merchant's preview (Cart.tsx) and the server
    (server/storeOrders.ts). `by: -1`: an order that used it was cancelled or refunded, so the use is given back (never
    below zero); it counts again (+1) when the order comes back, even past the coupon's limit (that order already had
    its discount). */
export function countCouponUse(list: unknown[], code: string, o: { online?: boolean; by?: 1 | -1 } = {}): unknown[] {
  const typed = code.toUpperCase();
  const by = o.by ?? 1;
  return list.map((c) => {
    if (!c || typeof c !== "object" || Array.isArray(c)) return c;
    const x = c as Record<string, unknown>;
    /* an automatic discount has no code: never counted by one (countDiscountUses counts it by its id) */
    if (!typed || x.method === "auto" || typeof x.code !== "string" || x.code.toUpperCase() !== typed) return x;
    const used = Math.max(0, (typeof x.used === "number" && x.used >= 0 ? x.used : 0) + by);
    if (!o.online) return { ...x, used };
    /* an order on the public store also counts as an online use (see mergeUsedOnline); none left: left out */
    const online = Math.max(0, count(x.usedOnline) + by);
    const { usedOnline: _was, ...rest } = x;
    return online > 0 ? { ...rest, used, usedOnline: online } : { ...rest, used };
  });
}

/** The merchant's coupons as he saves them (`incoming`), with their online uses brought to the server's count, from the
    coupons as the server has them (`stored`), matched by their id: uses his copy has not seen yet are added, and uses
    given back since (an order cancelled or refunded) are taken off, so his copy ends on the server's count and saving it
    again changes nothing more (as safeOrder.ts mergeSoldOnline does for stock). A coupon the server does not have yet
    (new in his copy) is kept as it is. Every other part is kept. */
export function mergeUsedOnline(incoming: unknown[], stored: unknown[]): unknown[] {
  const server = new Map<string, number>();
  for (const s of stored) if (s && typeof s === "object" && typeof (s as Record<string, unknown>).id === "string") server.set((s as Record<string, unknown>).id as string, count((s as Record<string, unknown>).usedOnline));
  return incoming.map((c) => {
    if (!c || typeof c !== "object" || Array.isArray(c)) return c;
    const x = c as Record<string, unknown>;
    const known = typeof x.id === "string" ? server.get(x.id) : undefined;
    if (known === undefined) return x;
    const mine = count(x.usedOnline);
    if (known === mine) return x;
    const { usedOnline: _was, ...rest } = x;
    const used = Math.max(0, count(x.used) + (known - mine));
    return known > 0 ? { ...rest, used, usedOnline: known } : { ...rest, used };
  });
}

const KINDS: readonly CouponKind[] = ["percent", "fixed", "shipping"];

/** The most categories a store's list keeps, and so the most one discount can be for */
export const CATEGORY_LIST_MAX = 100;
/** The most products one discount can be for: as many as any plan can have (the Discounts form says so past it) */
export const PICKS_MAX = PLAN_NUMBER_MAX.products;

/* a list of product ids or of short names, each once, at most `max` */
const idList = (v: unknown, max = PICKS_MAX): number[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is number => recordId(x) !== null))].slice(0, max) : []);
const nameList = (v: unknown, max: number, len: number): string[] => (Array.isArray(v) ? [...new Set(v.map((x) => cleanLine(x, len)).filter(Boolean))].slice(0, max) : []);
const cityList = (v: unknown): string[] => (Array.isArray(v) ? KNOWN_CITIES.en.filter((c) => v.includes(c)) : []);
const hhmm = (v: unknown): string => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : "");

export function cleanCoupon(x: Record<string, unknown>): Coupon | null {
  const auto = x.method === "auto";
  const code = typeof x.code === "string" ? x.code.toUpperCase() : "";
  /* a code discount needs its code; an automatic one needs the name customers see instead */
  if (typeof x.id !== "string" || !x.id || (auto ? !cleanCouponName(x.name) : !COUPON_CODE.test(code))) return null;
  const type = oneOf(x.type, [0, 1, 2, 3] as const, 0);
  const kind = type === 1 ? "shipping" : oneOf(x.kind, KINDS, "percent");
  const value = kind === "shipping" ? 0 : money(x.value) ?? 0;
  const dtype = x.dtype === undefined ? undefined : oneOf(x.dtype, DISCOUNT_TYPES, kind === "shipping" ? "ship" : "order");
  const pos = (v: unknown) => count(v, 0);
  const amt = (v: unknown) => money(v) ?? 0;
  const comb = record(x.comb);
  return {
    id: cleanLine(x.id, 60),
    type,
    name: cleanCouponName(x.name),
    code: auto ? "" : code,
    description: cleanCouponDescription(x.description),
    kind,
    value: kind === "percent" ? Math.min(100, value) : value,
    minOrder: money(x.minOrder) ?? 0,
    start: cleanDate(x.start),
    end: cleanDate(x.end),
    limit: count(x.limit),
    validDays: type === 3 ? count(x.validDays, 30, 365, 1) : 0,
    ...(type === 3 && cleanDate(x.from) ? { from: cleanDate(x.from) } : {}),
    used: count(x.used),
    ...(count(x.usedOnline) > 0 ? { usedOnline: count(x.usedOnline) } : {}),
    active: x.active !== false,
    ...(time(x.created, 0) ? { created: time(x.created, 0) } : {}),
    /* the Discounts fields: each only when it is set (see the type above) */
    ...(dtype ? { dtype } : {}),
    ...(auto ? { method: "auto" as const } : {}),
    ...(x.applies === "cats" ? { applies: "cats" as const } : {}),
    ...(idList(x.picks).length ? { picks: idList(x.picks) } : {}),
    ...(nameList(x.cats, CATEGORY_LIST_MAX, PRODUCT_MAX.category).length ? { cats: nameList(x.cats, CATEGORY_LIST_MAX, PRODUCT_MAX.category) } : {}),
    ...(x.buyBy === "amt" ? { buyBy: "amt" as const } : {}),
    ...(pos(x.buyQty) ? { buyQty: pos(x.buyQty) } : {}),
    ...(amt(x.buyAmt) ? { buyAmt: amt(x.buyAmt) } : {}),
    ...(idList(x.buyPicks).length ? { buyPicks: idList(x.buyPicks) } : {}),
    ...(pos(x.getQty) ? { getQty: pos(x.getQty) } : {}),
    ...(idList(x.getPicks).length ? { getPicks: idList(x.getPicks) } : {}),
    ...(x.getKind === "pct" || x.getKind === "each" ? { getKind: x.getKind } : {}),
    ...(amt(x.getVal) ? { getVal: x.getKind === "pct" ? Math.min(100, amt(x.getVal)) : amt(x.getVal) } : {}),
    ...(pos(x.perOrder) ? { perOrder: pos(x.perOrder) } : {}),
    ...(cityList(x.cities).length ? { cities: cityList(x.cities) } : {}),
    ...(amt(x.cap) ? { cap: amt(x.cap) } : {}),
    ...(x.who === "new" || x.who === "back" ? { who: x.who } : {}),
    ...(pos(x.minQty) ? { minQty: pos(x.minQty) } : {}),
    ...(x.oneEach === true ? { oneEach: true } : {}),
    ...(comb && (comb.prod === true || comb.order === true || comb.ship === true) ? { comb: { ...(comb.prod === true ? { prod: true } : {}), ...(comb.order === true ? { order: true } : {}), ...(comb.ship === true ? { ship: true } : {}) } } : {}),
    ...(hhmm(x.startT) ? { startT: hhmm(x.startT) } : {}),
    ...(hhmm(x.endT) ? { endT: hhmm(x.endT) } : {}),
  };
}

/* ============================== reminders ============================== */

export type Reminder = {
  id: number;
  name: string;
  amount: number;
  unit: 0 | 1; /* hours, days */
  channel: 0 | 1; /* email, SMS */
  discount: number; /* percent, 0 = none */
  active: boolean;
};

export const REMINDER_MAX = { name: 50, amount: 999, discount: 90 };

export function cleanReminder(x: Record<string, unknown>): Reminder | null {
  const id = recordId(x.id);
  const amount = count(x.amount, 0, REMINDER_MAX.amount);
  const name = cleanLine(x.name, REMINDER_MAX.name);
  if (id === null || amount < 1 || !name) return null;
  return { id, name, amount, unit: x.unit === 1 ? 1 : 0, channel: x.channel === 1 ? 1 : 0, discount: count(x.discount, 0, REMINDER_MAX.discount), active: x.active !== false };
}

/* ============================== invoice settings ============================== */

const POS = ["right", "center", "left"] as const;

/* The watermark's or the stamp's picture: its address on Bastah's server ("/media/<id>"), or picture data (a PNG, JPEG or
   WebP) while it could not be sent yet (signed out, the tour, no connection: the next save sends it, components/media.ts
   picturesOutOf); anything else is no picture */
const INVOICE_PICTURE_MAX = 3_000_000;
const invoicePicture = (v: unknown): string =>
  typeof v === "string" && (isMediaUrl(v) || (v.length <= INVOICE_PICTURE_MAX && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v))) ? v : "";

/** Invoice settings from storage: each field keeps its saved value only when it is the right kind, else the default. */
/** A sales tax number: digits only (Arabic digits become Latin), at most 15. */
export const taxNumber = (v: unknown): string => (typeof v === "string" ? latin(v).replace(/\D/g, "").slice(0, 15) : "");

export function cleanInvoice(raw: unknown): InvoiceSettings {
  const x = record(raw) ?? {};
  const d = defaultInvoice;
  const out = { ...d } as Record<string, unknown>;
  for (const [k, def] of Object.entries(d)) if (typeof def === "boolean") out[k] = typeof x[k] === "boolean" ? x[k] : def;
  const pct = (v: unknown, def: number) => count(typeof v === "number" ? Math.round(v) : v, def, 100);
  /* the one status it is sent at: the last of the three allowed ones saved (settings saved before 13 Dec 2026 could
     have several, or none), else "delivered" */
  const sendAt = Array.isArray(x.sendStatuses) ? x.sendStatuses.filter((s): s is (typeof INVOICE_SEND_AT)[number] => (INVOICE_SEND_AT as readonly unknown[]).includes(s)).pop() : undefined;
  const tax = taxNumber(x.taxNumber);
  return {
    ...(out as InvoiceSettings),
    /* before 13 Dec 2026 a title was used only with titleMode "custom": a saved "default" keeps the default title */
    customTitle: x.titleMode === "default" ? "" : cleanLine(x.customTitle, 40),
    invoiceLang: oneOf(x.invoiceLang, ["ar", "en"] as const, d.invoiceLang),
    storeName: cleanLine(x.storeName, 50),
    taxNumber: tax,
    /* a tax number saved before it had its own on/off (13 Dec 2026) was always shown: it stays on */
    taxOn: typeof x.taxOn === "boolean" ? x.taxOn : !!tax,
    thanksText: cleanLine(x.thanksText, 60),
    sendStatuses: [sendAt ?? "delivered"],
    logoSize: pct(x.logoSize, d.logoSize),
    logoPos: oneOf(x.logoPos, POS, d.logoPos),
    primaryColor: safeColor(x.primaryColor, d.primaryColor),
    secondaryColor: safeColor(x.secondaryColor, d.secondaryColor),
    watermarkImage: invoicePicture(x.watermarkImage),
    watermarkOpacity: pct(x.watermarkOpacity, d.watermarkOpacity),
    stampImage: invoicePicture(x.stampImage),
    stampOpacity: pct(x.stampOpacity, d.stampOpacity),
    stampPos: oneOf(x.stampPos, POS, d.stampPos),
  };
}

/** Reads a saved list and cleans it. Broken JSON gives an empty list. */
export function parseList<T>(json: string | null, clean: (x: Record<string, unknown>) => T | null): T[] {
  if (!json) return [];
  try {
    return cleanList(JSON.parse(json), clean);
  } catch {
    return [];
  }
}
