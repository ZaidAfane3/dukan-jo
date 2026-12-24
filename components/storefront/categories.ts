import type { Lang } from "../content";
import { CATEGORY_LIST_MAX, cleanCategory } from "../records";
import { cleanLine } from "../safe";
import { textIn } from "../langs";

/* A store's categories as its visitors see them: the names, the "Other" group and how an address or a link names one.
   No React and no browser APIs here, so the store's page on the server (app/[slug]/page.tsx: its first drawing, title
   and canonical address) reads a category exactly as the browser does (useStoreData.ts, StorefrontTheme). */

/** The group of products that have no category. A category the merchant named "Other" or "أخرى" himself is the
    same group, so the store never shows two of them. */
export const OTHER_CATEGORY: Record<Lang, string> = { en: "Other", ar: "أخرى" };
/** The "Other" group (no category), in either language: «أخرى» and "Other" are the same group */
export const isOther = (c: string) => {
  const v = c.trim().toLowerCase();
  return !v || v === OTHER_CATEGORY.en.toLowerCase() || v === OTHER_CATEGORY.ar;
};

/** How the designer names the products with no category (owner, 17 Dec 2026, decision #59): never «أخرى», which reads
    like a category he made. The store's menus and its side menu leave that group out (menuCategories); its product grid
    filters still offer it as «أخرى» / "Other". */
export const NO_CATEGORY: Record<Lang, string> = { en: "No category", ar: "بلا تصنيف" };
/** A category as the designer names it: the group with no category is «بلا تصنيف» / "No category" */
export const designerCategoryName = (c: string, lang: Lang) => (isOther(c) ? NO_CATEGORY[lang] : c);
/** The categories a menu lists (the header's dropdown, the side menu, a link's choices): all but the "Other" group */
export const menuCategories = (cats: string[]) => cats.filter((c) => !isOther(c));

/** Every category a store product is in (one, or several) */
export const categoriesOf = (p: { category: string; categories?: string[] }): string[] => (p.categories?.length ? p.categories : [p.category]);

/** Whether two names are one category: the same words (any case), or the Arabic and English names of one category of
    his list (`list`: a link or a block saved while the designer was in the other language) */
export function sameCategory(a: string, b: string, list: CategoryItem[] = []): boolean {
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true;
  const x = list.length ? categoryItemOf(a, list) : null;
  return !!x && x === categoryItemOf(b, list);
}

/** Whether a product is in a category he named (the "Other" group, in either language, holds the products with none).
    `list`: his categories list, so a category named in the other language counts too (sameCategory). */
export const inCategory = (p: { category: string; categories?: string[] }, c: string, list: CategoryItem[] = []): boolean => {
  const k = c.trim().toLowerCase();
  return categoriesOf(p).some((x) => (isOther(k) ? isOther(x) : sameCategory(x, k, list)));
};

/** One product list of his store design: a Product grid's own list, or one of its tabs (config.ts) */
export type ProductListChoice = { source?: string; categories?: string[]; productIds?: number[] };
/** The products a product list holds by his choice (`products`: the store's products on show, named as the store names
    them; `list`: his categories list): the ones he picked (in his order), or the ones in any of his chosen categories;
    null when it holds them all ("all", or "categories" with none chosen). An empty result is a choice that matches no
    product. Either way the store's grid shows ALL his products there instead (sections.tsx Products: it is where the
    store's links lead, so it never goes empty), and the categories window says so before a delete leaves a list so
    (categoryLinks.ts designListsLosing): the ONE rule both read, so the warning and the store never disagree. */
export function chosenProducts<P extends { id: number; category: string; categories?: string[] }>(l: ProductListChoice, products: P[], list: CategoryItem[] = []): P[] | null {
  if (l.source === "picked") return (l.productIds ?? []).map((id) => products.find((p) => p.id === id)).filter((p): p is P => !!p);
  const cats = (l.categories ?? []).filter((x) => x.trim());
  if (l.source === "categories" && cats.length) return products.filter((p) => cats.some((x) => inCategory(p, x, list)));
  return null;
}
/** Whether a product list shows all his products in place of his choice (chosenProducts: none chosen, or it matches none) */
export const listShowsAll = (l: ProductListChoice, products: { id: number; category: string; categories?: string[] }[], list: CategoryItem[] = []) => !chosenProducts(l, products, list)?.length;

/** The store's own spelling of a category a link or an address names (any case, spaces around it, or its name in the
    other language when `list`, his categories list, has both), or null when the store has no such category. "Other" and
    "أخرى" both name the group of products with none. `list` has to be given (undefined only where the store has none:
    the sample store), so no reader of a saved name can forget the other-language name. */
export function matchCategory(name: string | null | undefined, categories: string[], list: CategoryItem[] | undefined): string | null {
  const k = (name ?? "").trim().toLowerCase();
  if (!k) return null;
  return categories.find((c) => c.trim().toLowerCase() === k) ?? (isOther(k) ? categories.find((c) => isOther(c)) ?? null : list?.length ? categories.find((c) => sameCategory(c, k, list)) ?? null : null);
}

/** Every product with a category to show: no category (or "Other") becomes the "Other" group of this language. */
export function withOtherCategory<T extends { category: string }>(products: T[], lang: Lang): T[] {
  return products.map((p) => (isOther(p.category) ? { ...p, category: OTHER_CATEGORY[lang] } : p));
}

/** The categories the store shows: his list's first (the Products page's categories list, in its order, also the ones
    he made that no product is in yet, so a menu can link to them: owner, 17 Dec 2026), then any other a product is in,
    in the order the products have them, with "Other" always last and only when a product is in it. A category of the
    list he did not make on purpose in the categories window (one made in a product's box, an older list's name, one only
    a product had: madeCategory) shows only while a product shown (`products`) is in it, so a hidden product's, an
    abandoned or a leftover category never leads to an empty page. Used by
    every theme (filters, the menu, the footer column). */
export function storeCategories(products: { category: string; categories?: string[] }[], lang: Lang, list: CategoryItem[] = []): string[] {
  const named: string[] = [];
  const seen = new Set<string>();
  const shown = list.filter((x) => madeCategory(x) || products.some((p) => categoriesOf(p).some((n) => !!categoryItemOf(n, [x]))));
  for (const c of [...shown.map((x) => categoryLabel(x, lang)), ...products.flatMap(categoriesOf)]) {
    const k = c.trim().toLowerCase();
    if (isOther(c) || seen.has(k)) continue;
    seen.add(k);
    named.push(c);
  }
  /* each sub-category right after its main category */
  const nested = nestCategories(named, list).flatMap((g) => [g.name, ...g.subs]);
  return [...nested, ...(products.some((p) => isOther(p.category)) ? [OTHER_CATEGORY[lang]] : [])];
}

/* ---------------- his categories list (the Products page) ----------------
   Kept in his saved data as "seen-categories" (store/categories.ts), read by the public store too
   (server/publicStore.ts). A product still names its categories by their words (records.ts productCategories), so
   products saved before the list, an Instagram import and an older page all keep working: a name of the list is that
   category, a name not in it is a category of its own, as before. An older list was only names: each becomes a
   category of the list with that one name. */

/** One category of his list: its name in Arabic and in English (one of them may be empty, never both), and the main
    category it sits under (`main`: that one's id; owner, 17 Dec 2026, decision #18). One level only: a main category
    is never under another. `made`: he made it on purpose in the Products page's categories window (madeCategory). */
export type CategoryItem = { id: string; ar: string; en: string; main?: string; made?: true };
/** The most categories his list keeps (records.ts: a discount can be for all of them) */
export { CATEGORY_LIST_MAX };
const ARABIC = /[\u0600-\u06FF]/;
const fold = (s: string) => s.trim().toLowerCase();

/** The name a product (and anything else that names a category: a discount, a link, a block) keeps for a category of
    the list: its Arabic name, else its English one */
export const categoryKey = (c: CategoryItem) => c.ar || c.en;
/** Whether he made this category on purpose, to be in his store before any product is in it: only the Products page's
    categories window marks one so (`made`, ProductCategories.tsx). One made in passing (the box under a product's
    categories, there or in the Instagram import's editor), a name of an older list (a list of plain names) or a category
    only a product had ("n:<name>") is not: the store lists it only while a product on show is in it (storeCategories). */
export const madeCategory = (c: CategoryItem) => c.made === true;
/** Whether a category of the list has to be kept in the saved list: he made it (in the window, or in the box under a
    product's categories: an id of its own, store/item.ts tempId, so the next product can pick it too), or it
    holds more than one product name could (its second name, a main category, categories under it). Any other is read
    again from the products. */
export const keptInList = (c: CategoryItem, list: CategoryItem[]) => madeCategory(c) || !c.id.startsWith("n:") || (!!c.ar && !!c.en) || !!c.main || list.some((o) => o.main === c.id);

/** Whether any of `names` (a product's categories, as saved) is one of `picked` (a discount's categories): the same
    category by any of its names (sameCategory through his list), so a discount saved with a name in one language still
    covers a product saved with the other; and a product in a sub-category is in its main category too (decision #18:
    a discount on "Women" covers what is in "Women › Dresses"), as the store's own pages put it there
    (withCategoryNames). The cart and the server (components/discounts.ts) both ask this. */
export function anyCategoryOf(names: string[], picked: string[] | undefined, list: CategoryItem[] | undefined): boolean {
  if (!picked?.length) return false;
  const all = list ?? [];
  return names.some((n) => {
    if (!n.trim()) return false;
    const it = all.length ? categoryItemOf(n, all) : null;
    const main = it ? mainCategoryOf(it, all) : null;
    return picked.some((k) => sameCategory(n, k, all) || (!!main && categoryItemOf(k, all) === main));
  });
}

/* ---------------- renaming and deleting categories ----------------
   A category is kept by its words in many places (a product's categories, a discount's, the design's links "cat:<name>",
   a product block's and its tabs' categories, the names a dropdown or the side menu leaves out). When his categories
   window renames or deletes one, every such place changes the same way (store/categories.ts; in the design: categoryLinks.ts designWithCategoryRenames). */

/** What became of each name of the categories of `before` once the list is `after` (by its folded words): its new name
    (renamed), or null (deleted). Names that stay as they are are not in it. */
export type CategoryRenames = Map<string, string | null>;
export function categoryRenames(before: CategoryItem[], after: CategoryItem[]): CategoryRenames {
  const out: CategoryRenames = new Map();
  const left = new Map(after.map((c) => [c.id, c]));
  for (const was of before) {
    const now = left.get(was.id) ?? null;
    for (const lang of ["ar", "en"] as const) {
      const old = was[lang];
      if (!old) continue;
      /* the name of the same language when it still has one, else its name */
      const next = now ? now[lang] || categoryKey(now) : null;
      if (next !== old) out.set(fold(old), next);
    }
  }
  return out;
}
/** A name after the renames: its new name, null when its category was deleted, or the name itself */
export function renamedCategory(name: string, r: CategoryRenames): string | null {
  const k = fold(name);
  return r.has(k) ? r.get(k) ?? null : name;
}
/** Names after the renames: each one's new name, the deleted ones left out, each name once (the same list when nothing
    changed) */
export function renamedCategories(names: string[], r: CategoryRenames): string[] {
  if (!r.size) return names;
  const out: string[] = [];
  for (const n of names) {
    const v = renamedCategory(n, r);
    if (v !== null && !out.some((x) => fold(x) === fold(v))) out.push(v);
  }
  return out.length === names.length && out.every((x, i) => x === names[i]) ? names : out;
}

/** A category of one name, put in the language its letters are in (Arabic letters: the Arabic name) */
export const categoryOfName = (name: string, id: string): CategoryItem => (ARABIC.test(name) ? { id, ar: name, en: "" } : { id, ar: "", en: name });

/** His saved list, checked: each category with an id and at least one name, a name used once in the whole list, at most
    CATEGORY_LIST_MAX. A name alone (an older list) becomes a category with that name. Anything else is dropped. */
export function cleanCategoryList(v: unknown): CategoryItem[] {
  if (!Array.isArray(v)) return [];
  const out: CategoryItem[] = [];
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const x of v) {
    if (out.length >= CATEGORY_LIST_MAX) break;
    let item: CategoryItem | null = null;
    if (typeof x === "string") {
      const n = cleanCategory(x);
      if (n) item = categoryOfName(n, `n:${fold(n)}`.slice(0, 60));
    } else if (x && typeof x === "object" && !Array.isArray(x)) {
      const o = x as Record<string, unknown>;
      const id = cleanLine(o.id, 60);
      const main = cleanLine(o.main, 60);
      if (id) item = { id, ar: cleanCategory(o.ar), en: cleanCategory(o.en), ...(main && main !== id ? { main } : {}), ...(o.made === true ? { made: true as const } : {}) };
    }
    if (!item || ids.has(item.id)) continue;
    /* a name another category of the list already has is not kept on this one */
    if (item.ar && names.has(fold(item.ar))) item.ar = "";
    if (item.en && names.has(fold(item.en))) item.en = "";
    if (!item.ar && !item.en) continue;
    ids.add(item.id);
    [item.ar, item.en].filter(Boolean).forEach((n) => names.add(fold(n)));
    out.push(item);
  }
  /* a main category is one of the list that is not under another itself */
  const tops = new Set(out.filter((c) => !c.main).map((c) => c.id));
  return out.map((c) => {
    if (!c.main || tops.has(c.main)) return c;
    const { main: _gone, ...rest } = c;
    void _gone;
    return rest;
  });
}

/** His categories list as the public store gets it (server/publicStore.ts): only the categories customers can see, so
    a name he has not released (a category only hidden products are in, a leftover) never leaves his account: one he made
    on purpose in the categories window (madeCategory: the store lists it), one a product on show (`shown`) is in, and
    the main category of a sub-category kept. Each kept whole, both names, so the cart reads a shown product's category
    by either name as the server does (the server checks the orders against his whole list, server/storeOrders.ts). */
export function publicCategoryList(list: CategoryItem[], shown: { category?: unknown; categories?: unknown }[]): CategoryItem[] {
  const names = shown.flatMap((p) => [...(Array.isArray(p.categories) ? p.categories : []), p.category]).filter((n): n is string => typeof n === "string" && !!n.trim());
  const keep = new Set(list.filter((c) => madeCategory(c) || names.some((n) => !!categoryItemOf(n, [c]))).map((c) => c.id));
  for (const c of list) if (keep.has(c.id) && c.main) keep.add(c.main);
  return list.filter((c) => keep.has(c.id));
}

/** The main category of a category of his list, or null */
export const mainCategoryOf = (c: CategoryItem, list: CategoryItem[]) => (c.main ? list.find((x) => x.id === c.main) ?? null : null);

/** The categories (as the store names them) in groups: each main category with its sub-categories under it, in the
    order given (decision #18: the menus, the side menu and the filters nest them); a category under none, or whose main
    category is not among them, stands alone */
export function nestCategories(cats: string[], list: CategoryItem[]): { name: string; subs: string[] }[] {
  const mainName = (c: string) => {
    const it = list.length ? categoryItemOf(c, list) : null;
    const m = it ? mainCategoryOf(it, list) : null;
    return m ? cats.find((x) => categoryItemOf(x, list) === m) ?? null : null;
  };
  const groups: { name: string; subs: string[] }[] = [];
  const at = new Map<string, { name: string; subs: string[] }>();
  for (const c of cats) {
    if (mainName(c)) continue;
    const g = { name: c, subs: [] as string[] };
    groups.push(g);
    at.set(c, g);
  }
  for (const c of cats) {
    const m = mainName(c);
    if (m) at.get(m)?.subs.push(c);
  }
  return groups;
}

/** The category of his list a name belongs to (either of its names, any case), or null */
export function categoryItemOf(name: string, list: CategoryItem[]): CategoryItem | null {
  const k = fold(name);
  if (!k) return null;
  return list.find((c) => fold(c.ar) === k || fold(c.en) === k) ?? null;
}

/** The words a product's categories are searched by: each as saved, with both names of its category in his list (a product
    keeps one name; the page may show the other) */
export const categorySearchNames = (names: string[], list: CategoryItem[]): string[] =>
  Array.from(new Set(names.flatMap((n) => { const c = categoryItemOf(n, list); return c ? [n, c.ar, c.en] : [n]; }).filter(Boolean)));

/** A category's name in a language: its own name there, else the one name he wrote */
export const categoryLabel = (c: CategoryItem, lang: Lang) => textIn(c, lang);

/** What a category a product names is called in a language: its list name there (owner, 17 Dec 2026, decision #19: a
    shopper reads the categories in his language, and the one name he wrote only when he wrote just one), else as written */
export const shownCategory = (name: string, list: CategoryItem[], lang: Lang) => {
  const c = categoryItemOf(name, list);
  return c ? categoryLabel(c, lang) : name;
};

/** The products with their categories named in the store's language (shownCategory). `catsSaved`: the names as saved,
    kept where they differ, for what has to match the saved names (the cart's discounts by category, as the server works
    them out). The same list when nothing is named otherwise. */
export function withCategoryNames<T extends { category: string; categories?: string[] }>(products: T[], list: CategoryItem[], lang: Lang): (T & { catsSaved?: string[] })[] {
  if (!list.length) return products;
  return products.map((p) => {
    const own = categoriesOf(p);
    /* a product in a sub-category is in its main category too (that category's page and filters show it) */
    const mains = own.flatMap((c) => {
      const it = categoryItemOf(c, list);
      const m = it ? mainCategoryOf(it, list) : null;
      return m ? [categoryLabel(m, lang)] : [];
    });
    const all = Array.from(new Set([...own.map((c) => (isOther(c) ? c : shownCategory(c, list, lang))), ...mains]));
    if (all.length === own.length && all.every((c, i) => c === own[i])) return p;
    const { categories: _was, ...rest } = p;
    void _was;
    return { ...rest, category: all[0] ?? "", ...(all.length > 1 ? { categories: all } : {}), catsSaved: own } as T & { catsSaved?: string[] };
  });
}
