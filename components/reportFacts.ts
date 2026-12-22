/* The facts the reports need that are kept at the moment they happen (owner's report rebuild, step 1, 19 Dec 2026), as
   plain rules with no browser APIs and no database, shared by the server (server/reportData.ts writes them) and the
   merchant's pages (his own orders and the product form):

   - each order line keeps what its product cost him, its sales tax rate (VAT) and its SKU as they were when the line
     was made (lineFacts), so a later change of the product never changes an old order;
   - the stock of every product, size and colour, flattened into "leaves" (stockLeaves), so any change between two saved
     copies of the products is a list of moves (stockMoves) the stock history keeps;
   - the status changes of the orders he keeps himself (handOrderMoves), found by comparing his saved list with the one he
     sends.

   Money is JOD to the fils. Prices are tax-included (owner, 19 Dec 2026): a line's VAT is worked out backwards from its
   price by whoever reads it, never added on top. */

import type { SalesTax } from "./diwan/platformSettings";
import { latin } from "./digits";
import { colourIdOf, inBin, isUnlimited, productColours, productSizes, sizeName } from "./safeOrder";

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

/* ---------------- SKU ---------------- */

/** The longest SKU kept */
export const SKU_MAX = 40;
/** A SKU as it is kept: Latin letters and digits, with ".", "-", "_" and "/" between them (Arabic digits become Latin,
    spaces go), at most SKU_MAX; "" when nothing usable is left. Marks before the first letter or digit go, the rest is
    kept ("-0042" is "0042": r1 PR #47 saved it empty with no word). Optional everywhere. */
export function cleanSku(v: unknown): string {
  if (typeof v !== "string") return "";
  return skuChars(v).replace(/^[._/-]+/, "").slice(0, SKU_MAX);
}
/* the characters a SKU keeps: Latin letters, digits and . - _ / (Arabic digits become Latin, spaces and anything else go) */
const skuChars = (v: string) => latin(v).replace(/\s+/g, "").replace(/[^A-Za-z0-9._/-]/g, "");
/** What the SKU box keeps while he types: the characters cleanSku keeps, in the order he types them, marks first too,
    so editing a code never loses a mark ("A-100": deleting the "A" to type "B" leaves "-100" in the box until he does,
    r2 PR #47). The box shows cleanSku's answer once he leaves it (on blur), and the save keeps cleanSku's, so what he
    sees after typing is what is saved. */
export const typedSku = (v: string): string => skuChars(v).slice(0, SKU_MAX);

/** The key of a size's or a colour's own SKU in a product's `skus` */
export const sizeSkuKey = (size: string) => `s:${size}`;
export const colourSkuKey = (colourId: string) => `c:${colourId}`;

/* a code's key as it is kept: a size's under its cleaned name (safeOrder sizeName), one saved before names were cleaned too */
const skuKey = (k: string) => (k.startsWith("s:") ? sizeSkuKey(sizeName(k.slice(2))) : k);

/** A product's SKUs for its sizes and colours as they are kept: only keys of a size or a colour it has, each cleaned;
    none: undefined */
export function cleanSkus(v: unknown, p: { kind?: unknown; sizes?: unknown; colours?: unknown }): Record<string, string> | undefined {
  if (!isObj(v)) return undefined;
  const keys = new Set([...productSizes(p).map((s) => sizeSkuKey(s.name)), ...productColours(p).map((c) => colourSkuKey(c.id))]);
  const out: Record<string, string> = {};
  for (const [k, raw] of Object.entries(v)) {
    const sku = cleanSku(raw);
    /* the key exactly as kept wins over one that became it */
    if (sku && keys.has(skuKey(k)) && (k === skuKey(k) || !out[skuKey(k)])) out[skuKey(k)] = sku;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The SKU of what a line sold: its colour's own, else its size's own, else the product's ("" none) */
export function lineSku(p: Record<string, unknown>, line: { size?: unknown; colour?: unknown }): string {
  const skus = isObj(p.skus) ? p.skus : {};
  const colour = colourIdOf(line.colour);
  const size = sizeName(line.size);
  const ofSize = size ? skus[sizeSkuKey(size)] ?? skus[Object.keys(skus).find((k) => skuKey(k) === sizeSkuKey(size)) ?? ""] : "";
  return cleanSku(colour ? skus[colourSkuKey(colour)] : "") || cleanSku(ofSize) || cleanSku(p.sku);
}

/* ---------------- sales tax (VAT) ---------------- */

/** Whether a store charges sales tax: it said it is registered and typed its tax number (the invoice settings,
    components/records.ts cleanInvoice: taxOn and taxNumber; both optional). A store that did not keeps no rate. */
export const taxRegistered = (inv: { taxOn?: unknown; taxNumber?: unknown } | null | undefined): boolean =>
  !!inv && inv.taxOn === true && typeof inv.taxNumber === "string" && inv.taxNumber.length > 0;

/** The tax number an order keeps the moment it is placed (R33: a store order at checkout, server/storeOrders.ts; one he
    adds by hand when he saves it, components/Orders.tsx): the store's number while it is registered for sales tax, ""
    while it is not. Its invoice prints this one for good, never a number typed later (components/sheetVat.ts invoiceTax). */
export const taxNumberAtSale = (inv: { taxOn?: unknown; taxNumber?: unknown } | null | undefined): string =>
  taxRegistered(inv) ? (inv?.taxNumber as string) : "";

/** The sales tax rates the lines of an order he adds by hand keep (R33, finding 14): Diwan's list only once this page has
    heard it from the server (components/platformPublic.ts useSettingsHeard). Before that the page has only the starting
    values or an old copy kept in this browser, which may offer a rate Diwan no longer gives: then the lines keep no rate
    (`tax` null) and `unheard` says so, for the panel to tell him. A store not registered for sales tax keeps none. */
export function handOrderTax(registered: boolean, heard: boolean, tax: SalesTax): { tax: SalesTax | null; unheard: boolean } {
  if (!registered) return { tax: null, unheard: false };
  return heard ? { tax, unheard: false } : { tax: null, unheard: true };
}

/** A product's VAT rate in hundredths of a percent (1600 = 16%): the one he chose when it is one of Diwan's rates now,
    else Diwan's standard rate (a product with none chosen, or one Bastah took off the list) */
export function productVat(p: { vatBp?: unknown }, tax: SalesTax): number {
  const own = typeof p.vatBp === "number" && Number.isInteger(p.vatBp) ? p.vatBp : null;
  return own !== null && tax.rates.includes(own) ? own : tax.standard;
}

/** A product's own chosen rate as it is kept: a whole number from 0 to 10000 (100%), or undefined (Diwan's standard) */
export const cleanVatBp = (v: unknown): number | undefined => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 10_000 ? v : undefined);

/* ---------------- an order line's facts ---------------- */

export type LineFacts = { cost?: number; vatBp?: number; sku?: string; off?: number };

/** What an order line keeps of its product the moment it is made: its cost price (none when he set none), its VAT rate
    (only for a store registered for sales tax: `tax` null otherwise) and its SKU (none when it has none). `p`: the
    product as saved. */
export function lineFacts(p: Record<string, unknown> | null | undefined, line: { size?: unknown; colour?: unknown }, tax: SalesTax | null): LineFacts {
  if (!p) return {};
  const cost = typeof p.cost === "number" && Number.isFinite(p.cost) && p.cost >= 0 ? Math.round(p.cost * 1000) / 1000 : null;
  const sku = lineSku(p, line);
  return { ...(cost !== null ? { cost } : {}), ...(tax ? { vatBp: productVat(p, tax) } : {}), ...(sku ? { sku } : {}) };
}

/** A line's kept facts as they are read back (an order of any age: each one only when it is right) */
export function lineFactsOf(it: Record<string, unknown>): LineFacts {
  const cost = typeof it.cost === "number" && Number.isFinite(it.cost) && it.cost >= 0 ? it.cost : null;
  const vat = cleanVatBp(it.vatBp);
  const sku = cleanSku(it.sku);
  /* what its product discounts took off it at checkout (none: nothing, or an older order) */
  const off = typeof it.off === "number" && Number.isFinite(it.off) && it.off > 0 ? Math.round(it.off * 1000) / 1000 : null;
  return { ...(cost !== null ? { cost } : {}), ...(vat !== undefined ? { vatBp: vat } : {}), ...(sku ? { sku } : {}), ...(off !== null ? { off } : {}) };
}

/* ---------------- delivery ---------------- */

/** The delivery fee a free delivery discount waived on an order (a coupon, an automatic discount or the "free delivery
    over X" offer): the fee the order would have paid, which the merchant pays the courier (owner, 19 Dec 2026: his only
    own delivery cost). null when nothing was waived: nothing delivered, pickup, not free, or no fee to waive (his own
    courier with no fee set: unknown). */
export function waivedFee(o: { ships: boolean; fulfil: string; free: boolean; fee: number | null }): number | null {
  return o.ships && o.fulfil === "delivery" && o.free && o.fee !== null && o.fee > 0 ? Math.round(o.fee * 1000) / 1000 : null;
}

/* ---------------- stock ---------------- */

/** One counted piece of stock: a product, its size ("" none) and colour id ("" none), and how many there are (null:
    unlimited, never counted) */
export type StockLeaf = { productId: number; size: string; colour: string; stock: number | null };

const leafKey = (l: Pick<StockLeaf, "productId" | "size" | "colour">) => `${l.productId}|${l.size}|${l.colour}`;
const productIdOf = (v: unknown): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null);

/** Every counted stock of a list of saved products, one leaf each: a product in colours by colour (and size), one in
    sizes by size, any other as one; a product in the bin (deletedAt) has none. `only`: just these products. A product
    with no limit and no sizes is one leaf of null ("No limit") even when it has colours: the store sells its colours
    without a count (safeOrder.ts colourStock, withColourTotals), and the colours' saved numbers are old or 0, never
    its stock (r2 PR #47: an unlimited "Oud" in Black and Gold was "Sold out" in every Inventory file). A product in
    sizes is always counted (safeOrder.ts sellableStock). */
export function stockLeaves(products: unknown, only?: ReadonlySet<number>): Map<string, StockLeaf> {
  const out = new Map<string, StockLeaf>();
  for (const p of Array.isArray(products) ? products : []) {
    if (!isObj(p) || inBin(p)) continue;
    const productId = productIdOf(p.id);
    if (productId === null || (only && !only.has(productId))) continue;
    const add = (size: string, colour: string, stock: number | null) => {
      const l = { productId, size, colour, stock };
      if (!out.has(leafKey(l))) out.set(leafKey(l), l);
    };
    const colours = productColours(p);
    const sizes = productSizes(p);
    if (!sizes.length && isUnlimited(p)) add("", "", null);
    else if (colours.length) {
      for (const c of colours) {
        if (c.sizes) for (const [size, n] of Object.entries(c.sizes)) add(size, c.id, n);
        else add("", c.id, c.quantity);
      }
    } else if (sizes.length) for (const s of sizes) add(s.name, "", s.quantity);
    else add("", "", Math.max(0, Math.floor(Number(p.quantity) || 0)));
  }
  return out;
}

/** One change of a counted stock: `change` is the new count less the old (unlimited counts as 0), `after` the new count
    (null: unlimited; 0 for a size, colour or product taken away or put in the bin), `added`: the leaf is new (a new
    product, size or colour), `fromUnlimited`: it was unlimited before this change (so its stock then was "No limit",
    not 0; server/reportData.ts stockAt), only there when so */
export type StockMove = { productId: number; size: string; colour: string; change: number; after: number | null; added: boolean; fromUnlimited?: true };

/** What changed in the stock between two saved copies of the products (`only`: just these products) */
export function stockMoves(before: unknown, after: unknown, only?: ReadonlySet<number>): StockMove[] {
  const a = stockLeaves(before, only);
  const b = stockLeaves(after, only);
  const out: StockMove[] = [];
  for (const [k, now] of b) {
    const was = a.get(k);
    if (was && was.stock === now.stock) continue;
    out.push({ productId: now.productId, size: now.size, colour: now.colour, change: (now.stock ?? 0) - (was?.stock ?? 0), after: now.stock, added: !was, ...(was && was.stock === null ? { fromUnlimited: true as const } : {}) });
  }
  /* a leaf taken away (a size or colour removed, colours or sizes given to a product that had none, or put in the bin)
     goes to 0; an unlimited one is marked, so its stock before this was "No limit", not 0 */
  for (const [k, was] of a)
    if (!b.has(k) && was.stock !== 0)
      out.push({ productId: was.productId, size: was.size, colour: was.colour, change: was.stock === null ? 0 : -was.stock, after: 0, added: false, ...(was.stock === null ? { fromUnlimited: true as const } : {}) });
  return out;
}

/* ---------------- his own orders ---------------- */

/** One status change of an order he keeps himself (added by hand, or from his store preview): `from` null when the order
    is new in this save; `total` its total now (a refund keeps it) */
export type HandMove = { orderNo: number; from: string | null; to: string; total: number };

const orderNoOf = (x: Record<string, unknown>): number | null => (typeof x.id === "number" && Number.isSafeInteger(x.id) && x.id > 0 && x.id < 1e9 ? x.id : null);

/** The status changes between his saved list of orders and the one he sends (`statuses`: the statuses an order can have;
    anything else is not read). An order taken out of the list (deleted) is not a status change. */
export function handOrderMoves(stored: unknown, incoming: unknown, statuses: readonly string[]): HandMove[] {
  const was = new Map<number, string>();
  for (const x of Array.isArray(stored) ? stored : []) {
    const n = isObj(x) ? orderNoOf(x) : null;
    if (n !== null && isObj(x) && typeof x.status === "string" && statuses.includes(x.status) && !was.has(n)) was.set(n, x.status);
  }
  const seen = new Set<number>();
  const out: HandMove[] = [];
  for (const x of Array.isArray(incoming) ? incoming : []) {
    if (!isObj(x)) continue;
    const n = orderNoOf(x);
    if (n === null || seen.has(n) || typeof x.status !== "string" || !statuses.includes(x.status)) continue;
    seen.add(n);
    const from = was.has(n) ? (was.get(n) as string) : null;
    if (from === x.status) continue;
    const total = typeof x.total === "number" && Number.isFinite(x.total) && x.total >= 0 ? Math.round(x.total * 1000) / 1000 : 0;
    out.push({ orderNo: n, from, to: x.status, total });
  }
  return out;
}
