import type { Lang } from "../content";
import { colourName, colourStock, sizeKey } from "../safeOrder";
import { sizeOrder } from "../sizeOrder";
import { categoriesOf, inCategory } from "./categories";
import { foldText } from "./search";
import type { StoreProduct } from "./useStoreData";
import { FILTER_KEYS, type CategoryPageConfig, type FilterKey, type SortKey } from "./config";

export { FILTER_KEYS, SORT_KEYS, type CategoryPageConfig, type FilterKey, type SortKey } from "./config";

/* The filters and the sorting of a category page and of the search results (missing features #30, 17 Dec 2026): a
   shopper narrows the products by price, "in stock", size, colour and category, and sorts them. The merchant turns
   filters and sorting on or off and picks which filters show, in the designer («صفحة التصنيفات» / "Category page");
   saved in the design as `categoryPage` (config.ts). No React here, so the rules can be checked on their own.

   How each filter reads a product (the same numbers the cards and the cart use):
   - price: what one piece costs now, the sale price when there is one (sale ?? price). A product with no price is left
     out as soon as a price is typed.
   - in stock: something can be sold (an unlimited product always; a product in sizes or colours when any size or colour
     has stock).
   - size / colour: the product has that size / colour. With "in stock" on, that size (in that colour) must have stock
     too, so "M, in stock" never shows a product whose M is sold out.
   - category: the product is in one of the categories chosen (a product can be in several).
   Within one filter the choices are "any of" (M or L); across filters "all of" (M and red and in stock). */

/** What the merchant chose in the designer (none saved: filters and sorting on, every filter shown, the theme's title at
    the start, a short row in the middle) */
export function categoryPageOf(c: CategoryPageConfig | undefined): { filters: boolean; sort: boolean; show: FilterKey[]; titleSize?: number; titleAlign: "start" | "center"; rows: "center" | "start" } {
  return {
    ...(typeof c?.titleSize === "number" ? { titleSize: c.titleSize } : {}),
    titleAlign: c?.titleAlign === "center" ? "center" : "start",
    rows: c?.rows === "start" ? "start" : "center",
    filters: c?.filters !== false,
    sort: c?.sort !== false,
    show: Array.isArray(c?.show) ? FILTER_KEYS.filter((k) => c.show!.includes(k)) : [...FILTER_KEYS],
  };
}

/** What a shopper picked: a price range (null: no limit), in stock only, and the keys of the sizes, colours and categories */
export type Picked = { min: number | null; max: number | null; stock: boolean; sizes: string[]; colours: string[]; cats: string[] };
export const NOTHING_PICKED: Picked = { min: null, max: null, stock: false, sizes: [], colours: [], cats: [] };
export const pickedCount = (f: Picked) => (f.min !== null || f.max !== null ? 1 : 0) + (f.stock ? 1 : 0) + f.sizes.length + f.colours.length + f.cats.length;

/** What one piece of a product costs now (its sale price when it has one), or null when it has no price */
export const priceNow = (p: StoreProduct): number | null => (p.price === null ? null : p.sale ?? p.price);

/** A colour's key: its name in the language shown, folded, so "Red" on two products is one choice */
const colourKey = (c: { ar?: string; en?: string }, lang: Lang) => foldText(colourName(c, lang));
const catKey = (c: string) => c.trim().toLowerCase();

/* Each way a product can be bought (a size in a colour, a size, a colour, or the product itself) and its stock */
type Variant = { size: string | null; colour: string | null; qty: number };
function variants(p: StoreProduct, lang: Lang): Variant[] {
  const sizes = p.sizes ?? [];
  const colours = p.colours ?? [];
  if (colours.length && sizes.length) return colours.flatMap((c) => sizes.map((z) => ({ size: sizeKey(z.name), colour: colourKey(c, lang), qty: colourStock(p, c.id, z.name) })));
  if (colours.length) return colours.map((c) => ({ size: null, colour: colourKey(c, lang), qty: colourStock(p, c.id) }));
  if (sizes.length) return sizes.map((z) => ({ size: sizeKey(z.name), colour: null, qty: z.quantity }));
  return [{ size: null, colour: null, qty: p.quantity }];
}

/** The products that match everything picked, in the order given */
export function filterProducts(items: StoreProduct[], f: Picked, lang: Lang): StoreProduct[] {
  const sizes = new Set(f.sizes);
  const colours = new Set(f.colours);
  return items.filter((p) => {
    if (f.min !== null || f.max !== null) {
      const now = priceNow(p);
      if (now === null || (f.min !== null && now < f.min) || (f.max !== null && now > f.max)) return false;
    }
    if (f.cats.length && !f.cats.some((c) => inCategory(p, c))) return false;
    if (!f.stock && !sizes.size && !colours.size) return true;
    /* at least one way of buying it has the size and the colour picked (and stock, with "in stock" on) */
    return variants(p, lang).some((v) => (!sizes.size || (v.size !== null && sizes.has(v.size))) && (!colours.size || (v.colour !== null && colours.has(v.colour))) && (!f.stock || v.qty > 0));
  });
}

/** The products in the order chosen. Equal prices keep the store's order; products with no price go last. "newest": the
    highest id first (a product's id grows with each product added). "best": by their place in the store's sales (rank,
    1 first); the ones not sold online yet follow in the store's order. */
export function sortProducts(items: StoreProduct[], by: SortKey): StoreProduct[] {
  if (by === "store") return items;
  const at = new Map(items.map((p, i) => [p.id, i]));
  const list = [...items];
  if (by === "newest") return list.sort((a, b) => b.id - a.id);
  if (by === "best") return list.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || at.get(a.id)! - at.get(b.id)!);
  const dir = by === "priceUp" ? 1 : -1;
  return list.sort((a, b) => {
    const x = priceNow(a);
    const y = priceNow(b);
    if (x === null || y === null) return x === y ? at.get(a.id)! - at.get(b.id)! : x === null ? 1 : -1;
    return (x - y) * dir || at.get(a.id)! - at.get(b.id)!;
  });
}

export type Choice = { key: string; label: string; hex?: string };
/** What can be picked among these products: their sizes, colours and categories (beside the one the page is about),
    and the lowest and highest price. `useful`: whether a list of choices could narrow these products at all (a filter that could not is not offered). */
export function choicesOf(items: StoreProduct[], lang: Lang, pageCat: string | null, catOrder?: string[]) {
  const sizes = new Map<string, Choice>();
  const colours = new Map<string, Choice>();
  const cats = new Map<string, Choice>();
  let lo = Infinity;
  let hi = -Infinity;
  items.forEach((p) => {
    /* one size written two ways ("m", "M"): shown in capitals, whichever product comes first */
    (p.sizes ?? []).forEach((z) => {
      const k = sizeKey(z.name);
      const had = sizes.get(k);
      if (!had || (had.label !== z.name && z.name === z.name.toUpperCase())) sizes.set(k, { key: k, label: z.name });
    });
    (p.colours ?? []).forEach((c) => {
      const k = colourKey(c, lang);
      if (k && !colours.has(k)) colours.set(k, { key: k, label: colourName(c, lang), hex: c.hex });
    });
    categoriesOf(p).forEach((c) => {
      if (c.trim() && (!pageCat || catKey(c) !== catKey(pageCat)) && !cats.has(catKey(c))) cats.set(catKey(c), { key: c, label: c });
    });
    const now = priceNow(p);
    if (now !== null) {
      lo = Math.min(lo, now);
      hi = Math.max(hi, now);
    }
  });
  /* smallest first, as the product page lists them (sizeOrder) */
  const seen = [...sizes.values()];
  const sizeList = sizeOrder(seen.map((s) => ({ name: s.label })), true).map((j) => seen[j]);
  /* a list of choices narrows the products when it has two or more, or one that not every product has */
  const narrows = (field: "sizes" | "colours" | "cats", list: Choice[]) =>
    list.length > 1 || (list.length === 1 && filterProducts(items, { ...NOTHING_PICKED, [field]: [list[0].key] }, lang).length < items.length);
  /* in the store's order when given (a sub-category right after its main one: decision #18), the rest after them */
  const place = (c: Choice) => {
    const i = catOrder?.findIndex((x) => x.trim().toLowerCase() === c.key.trim().toLowerCase()) ?? -1;
    return i < 0 ? Infinity : i;
  };
  const catList = catOrder ? [...cats.values()].sort((a, b) => place(a) - place(b)) : [...cats.values()];
  const colourList = [...colours.values()];
  return {
    useful: { size: narrows("sizes", sizeList), colour: narrows("colours", colourList), category: narrows("cats", catList) },
    sizes: sizeList,
    colours: colourList,
    cats: catList,
    price: lo <= hi && lo < hi ? { lo, hi } : null,
    /* "in stock" only narrows anything when something is sold out (a product, or one of its sizes or colours) */
    stock: items.some((p) => variants(p, lang).some((v) => v.qty <= 0)),
  };
}
