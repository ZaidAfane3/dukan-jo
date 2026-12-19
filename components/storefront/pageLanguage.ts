import type { Lang } from "../content";
import { richEmpty, type RichDoc } from "../richDoc";

/** A page's words, as saved (InfoPages.tsx): its title and text in each language */
type PageWords = { title?: Partial<Record<Lang, string>>; content?: Partial<Record<Lang, string>>; rich?: Partial<Record<Lang, RichDoc | undefined>>; auto?: unknown };

/** Whether a page of his is written in the other language only (`lang`: the language shown): no title and no text in
    `lang`, and a title or text in the other one. In a store in both languages such a page is not in `lang` at all
    (owner, 19 Dec 2026: "if Arabic is hidden, English is hidden, and vice versa"; the merchant writes both versions):
    no link leads to it, and its address shows the store's "page not found" (useStoreData build, app/[slug]/page.tsx
    firstView). A policy Bastah writes for him (`auto`) never is: Bastah writes both. No React, so the server reads a
    page the same way. */
export function onlyInOther(p: PageWords, lang: Lang): boolean {
  if (p.auto === true) return false;
  const other: Lang = lang === "ar" ? "en" : "ar";
  const words = (l: Lang) => !!p.title?.[l]?.trim() || !!p.content?.[l]?.trim() || !richEmpty(p.rich?.[l]);
  return !words(lang) && words(other);
}
