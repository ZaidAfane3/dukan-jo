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

/* The language main words are surely in, by their letters: «سماعة JBL» is Arabic, "JBL Flip 6" English. Null when it
   can't be told: no letters ("501"), or mostly English words that start in English with an Arabic one among them. */
function sureLang(s: string): Lang | null {
  const letters = s.match(/\p{L}/gu) ?? [];
  const ar = letters.filter((c) => textLang(c) === "ar").length;
  if (ar) return textLang(letters[0] ?? "") === "ar" || ar * 2 >= letters.length ? "ar" : null;
  return letters.length ? "en" : null;
}

/** The other language of a field: the one its main words are not in, also when words saved before are in the main words'
    own language (he renamed the product into it: unusedWords). Where the main words' language can't be told, the one its
    extra words are already in. An empty description goes by its extra words, then the name, and with nothing written yet
    the main words count as `fallback` (the dashboard's language). */
export function otherLang(p: Words, f: WordField, fallback: Lang = "ar"): Lang {
  const sure = sureLang(text(p[f]));
  if (sure) return opposite(sure);
  const ar = !!text(p[wordKey(f, "ar")]);
  const en = !!text(p[wordKey(f, "en")]);
  if (ar !== en) return ar ? "ar" : "en";
  const main = text(p[f]) || text(p.name);
  return opposite(main ? textLang(main) : fallback);
}

/** The extra words no customer sees any more, as the main words are in their language now: the form says so before a save
    takes them off (records.ts cleanProductWords). The same words as the main ones are no loss. */
export function unusedWords(p: Words): { field: WordField; lang: Lang; text: string }[] {
  return FIELDS.map((field) => {
    const lang = opposite(otherLang(p, field));
    return { field, lang, text: text(p[wordKey(field, lang)]) };
  }).filter((x) => x.text && x.text !== text(p[x.field]));
}

/** What a product of a store in both languages is missing: each field with main words and none in the other language */
export function missingWords(p: Words): { field: WordField; lang: Lang }[] {
  return FIELDS.filter((f) => text(p[f]) && !text(p[wordKey(f, otherLang(p, f))])).map((field) => ({ field, lang: otherLang(p, field) }));
}

/** A product as customers reading `lang` see it: its name and description in that language, the main words where it has
    none, or where the main words are in that language themselves. `mainName`: its main name, only when another one is shown in its place (toStoreProduct keeps it). */
export function productInLang<T extends Record<string, unknown>>(p: T, lang: Lang): T {
  const said = (f: WordField) => (otherLang(p, f) === lang ? text(p[wordKey(f, lang)]) : "");
  const name = said("name");
  const description = said("description");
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
