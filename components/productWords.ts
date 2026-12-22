/* A product's words in the store's other language (owner, 22 Dec 2026). A product has one name and one description, in
   whichever language the merchant wrote them: those stay the main words, and what every page of his own reads (orders,
   invoices, reports). A store in both languages («لغة المتجر», storeEnglish.ts) can also have the other language's name
   and description, kept beside them under the language they are in (`nameEn`, `nameAr`, `descriptionEn`,
   `descriptionAr`; at most one of each pair: records.ts cleanProductWords). Customers reading that language see them;
   where one is missing they see the main words. A store in one language never shows, asks or sends them.
   Plain TypeScript, read by the server and the browser alike. */

import type { Lang } from "./content";
import { textLang } from "./storeEnglish";

export type WordField = "name" | "description";
export type LineNames = { nameAr?: string; nameEn?: string };
export type ProductWords = LineNames & { descriptionAr?: string; descriptionEn?: string };
type Words = { name?: unknown; description?: unknown; nameAr?: unknown; nameEn?: unknown; descriptionAr?: unknown; descriptionEn?: unknown };

const FIELDS: readonly WordField[] = ["name", "description"];
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const opposite = (l: Lang): Lang => (l === "ar" ? "en" : "ar");

/** The key a field's words in a language are kept under */
export const wordKey = (f: WordField, l: Lang) => `${f}${l === "ar" ? "Ar" : "En"}` as const;

/** The other language of a field: the one its extra words are already in, else the one its main words are not in (Arabic
    letters: Arabic, storeEnglish.ts textLang). An empty description goes by the name, and with nothing written yet the
    main words count as `fallback` (the dashboard's language). */
export function otherLang(p: Words, f: WordField, fallback: Lang = "ar"): Lang {
  if (text(p[wordKey(f, "ar")])) return "ar";
  if (text(p[wordKey(f, "en")])) return "en";
  const main = text(p[f]) || text(p.name);
  return opposite(main ? textLang(main) : fallback);
}

/** What a product of a store in both languages is missing: each field with main words and none in the other language */
export function missingWords(p: Words): { field: WordField; lang: Lang }[] {
  return FIELDS.filter((f) => text(p[f]) && !text(p[wordKey(f, "ar")]) && !text(p[wordKey(f, "en")])).map((field) => ({ field, lang: otherLang(p, field) }));
}

/** A product as customers reading `lang` see it: its name and description in that language, the main words where it has
    none. `mainName`: its main name, only when another one is shown in its place (toStoreProduct keeps it). */
export function productInLang<T extends Record<string, unknown>>(p: T, lang: Lang): T {
  const name = text(p[wordKey("name", lang)]);
  const description = text(p[wordKey("description", lang)]);
  if (!name && !description) return p;
  return { ...p, ...(name ? { name, mainName: p.name } : {}), ...(description ? { description } : {}) };
}

/** A product with its main words only (a store in one language) */
export function mainWordsOnly<T extends Record<string, unknown>>(p: T): T {
  return { ...p, nameAr: undefined, nameEn: undefined, descriptionAr: undefined, descriptionEn: undefined };
}

/** The other-language name an order line or a cart line keeps beside its main name (none: nothing) */
export function lineNames(x: Words): LineNames {
  const ar = text(x.nameAr);
  const en = text(x.nameEn);
  return { ...(ar ? { nameAr: ar } : {}), ...(en ? { nameEn: en } : {}) };
}

/** A line's name for a customer reading `lang`: as it was in that language when it was sold, else its main name */
export const lineName = (x: Words, lang: Lang): string => text(x[wordKey("name", lang)]) || (typeof x.name === "string" ? x.name : "");
