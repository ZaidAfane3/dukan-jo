import type { Lang } from "../content";

/** A page's words, as saved (InfoPages.tsx): its title in each language */
type PageTitle = { title?: Partial<Record<Lang, string>>; auto?: unknown };

/** Whether a page of his is not in `lang` (the language shown) in a store in both languages: it has no title in it
    (owner, 19 Dec 2026: "if Arabic is hidden, English is hidden, and vice versa": the footer leaves out a page with no
    title, so the page is not there at all, whatever text it has; the merchant writes both versions). No link leads to
    it, and its address shows the store's "page not found" (useStoreData build, app/[slug]/page.tsx firstView). The
    merchant's pages list and editor say which title is missing (InfoPages.tsx missingIn). A policy Bastah writes for him
    (`auto`) never is: Bastah writes both. No React, so the server reads a page the same way. */
export function pageNotIn(p: PageTitle, lang: Lang): boolean {
  if (p.auto === true) return false;
  return !p.title?.[lang]?.trim();
}
