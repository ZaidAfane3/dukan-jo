import type { Lang } from "../content";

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

/** Whether a product is in a category he named (the "Other" group, in either language, holds the products with none) */
export const inCategory = (p: { category: string; categories?: string[] }, c: string): boolean => {
  const k = c.trim().toLowerCase();
  return categoriesOf(p).some((x) => (isOther(k) ? isOther(x) : x.trim().toLowerCase() === k));
};

/** The store's own spelling of a category a link or an address names (any case, spaces around it), or null when the
    store has no such category. "Other" and "أخرى" both name the group of products with none. */
export function matchCategory(name: string | null | undefined, categories: string[]): string | null {
  const k = (name ?? "").trim().toLowerCase();
  if (!k) return null;
  return categories.find((c) => c.trim().toLowerCase() === k) ?? (isOther(k) ? categories.find((c) => isOther(c)) ?? null : null);
}

/** Every product with a category to show: no category (or "Other") becomes the "Other" group of this language. */
export function withOtherCategory<T extends { category: string }>(products: T[], lang: Lang): T[] {
  return products.map((p) => (isOther(p.category) ? { ...p, category: OTHER_CATEGORY[lang] } : p));
}

/** The categories the store shows, in the order the products have them, with "Other" always last and only when a
    product is in it. Used by every theme (filters, the menu, the footer column). */
export function storeCategories(products: { category: string; categories?: string[] }[], lang: Lang): string[] {
  const named = Array.from(new Set(products.flatMap(categoriesOf).filter((c) => !isOther(c))));
  return [...named, ...(products.some((p) => isOther(p.category)) ? [OTHER_CATEGORY[lang]] : [])];
}
