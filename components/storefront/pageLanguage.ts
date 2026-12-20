import type { Lang } from "../content";

/** A page's words, as saved (InfoPages.tsx): its title in each language */
type PageTitle = { title?: Partial<Record<Lang, string>>; auto?: unknown };

/** Whether a page of his is not in `lang` (the language shown): it has no title in it (owner, 19 Dec 2026: "if Arabic is
    hidden, English is hidden, and vice versa": the footer leaves out a page with no title, so the page is not there at
    all, whatever text it has; the merchant writes both versions). The same in a store in one language, which is always
    shown in its own language: a page with no title in it is not in the store. No link leads to it, and its address shows
    the store's "page not found". The merchant's pages list and editor say which title is missing (InfoPages.tsx
    missingIn), the designer marks every link, tile and menu card to it (designer/PageLink.tsx pageLinkState). A policy
    Bastah writes for him (`auto`) never is: Bastah writes both. No React, so the server reads a page the same way. */
export function pageNotIn(p: PageTitle, lang: Lang): boolean {
  if (p.auto === true) return false;
  return !p.title?.[lang]?.trim();
}

/** The one rule for whether a published page of his opens in `lang`, the language the store is shown in (a store in one
    language is shown in it only): every reader asks this one: the store in the browser (useStoreData build: its page
    list, so every link, tile and menu card to it is left out: config.ts hideDeadPageLinks), the server's first drawing
    and canonical address (app/[slug]/page.tsx), the 404 check before it (app/api/store-exists, middleware.ts) and the
    designer's notes (designer/PageLink.tsx pageLinkState). */
export function pageOpensIn(p: PageTitle, lang: Lang): boolean {
  return !pageNotIn(p, lang);
}

/** The pages of a store (as saved, or as the server sends them) that open in `lang` (pageOpensIn): what the server's
    first drawing and canonical address read (app/[slug]/page.tsx), the same list useStoreData builds in the browser.
    Anything that is not a page is left for the reader to skip. */
export function pagesOpenIn(pages: unknown[] | null, lang: Lang): unknown[] | null {
  return pages?.filter((x) => !x || typeof x !== "object" || pageOpensIn(x as PageTitle, lang)) ?? null;
}

/** The first of a store's languages (`langs`: its one language, or both) a page of his is not in (pageOpensIn), for the
    designer's notes; null when customers in each of them can open it */
export function pageMissingIn(p: PageTitle, langs: readonly Lang[]): Lang | null {
  return langs.find((l) => !pageOpensIn(p, l)) ?? null;
}

/** The languages a store is shown in: its one language, or both (storeEnglish.ts StoreLanguage) */
export const shownLangs = (l: "ar" | "en" | "both"): Lang[] => (l === "both" ? ["ar", "en"] : [l]);

/** The language a link of the public store names (?lang=), so a page opened from it (a new tab, a copied link: the
    checkout's policies) is in the language the visitor reads: a store in both languages, shown in English (an address
    without ?lang= is drawn in Arabic unless the browser's cookie says English: app/[slug]/page.tsx visitorLang; the
    store's canonical addresses carry ?lang=en the same way), or in a language the address itself names (a shared link
    in Arabic, read by a browser whose cookie says English), kept in step as the language button keeps the address's.
    None for a store in one language: it is drawn in it whatever the address says. */
export function storeLinkLang(lang: "ar" | "en", onlyLang: "ar" | "en" | undefined, addressNamesLang: boolean): "ar" | "en" | undefined {
  if (onlyLang) return undefined;
  return lang === "en" || addressNamesLang ? lang : undefined;
}
