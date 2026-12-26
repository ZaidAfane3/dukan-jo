/* The app's two languages: which one a value names, and a text kept in both. No React, no browser APIs.
   Whose language is used where: a merchant's page is in his own (Prefs.tsx), a store's page, basket and emails in one the
   store is in (storeEnglish.ts, server/storeEnglish.ts mailLangOf), Bastah's emails in the reader's (server/lang.ts). */

export type AppLang = "ar" | "en";

/** The language a value names, or null when it names none */
export const langOf = (v: unknown): AppLang | null => (v === "ar" || v === "en" ? v : null);
/** The same, Arabic when it names none (every page's and store's first language) */
export const langOr = (v: unknown): AppLang => langOf(v) ?? "ar";

/** A text kept in both languages, in the reader's: what is missing there is said in the other one, never left empty */
export const textIn = (b: { ar?: string; en?: string } | null | undefined, lang: AppLang): string => (b ? (lang === "ar" ? b.ar || b.en : b.en || b.ar) || "" : "");
