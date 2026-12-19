/* The theme store's filter and sort (components/ThemeStore.tsx), like the Shopify Theme Store: a side column with the
   Price group (Free / Paid, each with how many themes it would show) and a Sort drop-down. Owner, 18 Dec 2026: the price
   is the only filter. Both are kept in the page's address so Back and reload keep them:
     /themes?price=free&sort=newest
   Free and Paid together show both. Any other part of the address (?theme=<id>, the designer's "show me this theme") is
   left as it is. Pure code, so it is tested on its own (themeFilters.test.ts). */

export const THEME_SORTS = ["relevance", "newest", "price-asc", "price-desc"] as const;
export type ThemeSort = (typeof THEME_SORTS)[number];
export const PRICE_KEYS = ["free", "paid"] as const;
export type PriceKey = (typeof PRICE_KEYS)[number];

export type ThemeFilters = { price: PriceKey[]; sort: ThemeSort };
export const NO_FILTERS: ThemeFilters = { price: [], sort: "relevance" };

/** What the store needs to know about one theme to filter and sort it */
export type FilterItem = { price: number; releasedAt: number };

/** The filter and sort an address asks for (anything unknown is left out) */
export function filtersFrom(params: URLSearchParams): ThemeFilters {
  const parts = (params.get("price") ?? "").split(",").map((x) => x.trim().toLowerCase());
  const sort = params.get("sort");
  return {
    price: PRICE_KEYS.filter((k) => parts.includes(k)),
    sort: (THEME_SORTS as readonly string[]).includes(sort ?? "") ? (sort as ThemeSort) : "relevance",
  };
}

/** The address with this filter and sort in it; its other parts stay. No price picked and the default sort are left out. */
export function writeFilters(params: URLSearchParams, f: ThemeFilters): URLSearchParams {
  const out = new URLSearchParams(params);
  if (f.price.length) out.set("price", f.price.join(","));
  else out.delete("price");
  if (f.sort !== "relevance") out.set("sort", f.sort);
  else out.delete("sort");
  return out;
}

/** How many options are picked (the sort is not a filter): the Clear link and the phone's Filters button show it */
export const pickedCount = (f: ThemeFilters) => f.price.length;

export const priceKey = (x: FilterItem): PriceKey => (x.price > 0 ? "paid" : "free");

/** The themes that pass, in the chosen order. "Relevance" is the store's own order (featured first, then Diwan's
    places), which is the order the list comes in; the others keep it among equals. */
export function applyFilters<T extends FilterItem>(items: T[], f: ThemeFilters): T[] {
  const kept = items.map((x, i) => ({ x, i })).filter(({ x }) => !f.price.length || f.price.includes(priceKey(x)));
  const by: Record<ThemeSort, (a: T, b: T) => number> = {
    relevance: () => 0,
    newest: (a, b) => b.releasedAt - a.releasedAt,
    "price-asc": (a, b) => a.price - b.price,
    "price-desc": (a, b) => b.price - a.price,
  };
  return kept.sort((a, b) => by[f.sort](a.x, b.x) || a.i - b.i).map(({ x }) => x);
}

/** How many themes in the store are free, or paid */
export const countOf = (items: FilterItem[], k: PriceKey) => items.filter((x) => priceKey(x) === k).length;
