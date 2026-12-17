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
