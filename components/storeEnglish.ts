/* A store's language, «لغة المتجر» / "Store language" (owner, 18 Dec 2026): Arabic only, English only, or both. Chosen in
   the setup's Store identity step and in the designer's Store identity (one drop-down each, the same value), and kept in
   the store's design as header.storeLanguage ("ar" | "en" | "both"), with header.showLanguage (the language button's
   switch it always was) on for "both" and off otherwise, so a page that reads only the switch still sees the same store.
   A design from before the choice (no storeLanguage) keeps what it meant: showLanguage on is both languages, off (or no
   design at all) is Arabic only, as it was with the older «اللغة الإنجليزية» / "English" switch (16 Dec 2026). The design
   is saved and cleaned with it (safeDesign.ts), and a theme put on keeps it (themes.ts composeDesign, themeLooks.ts).
   While Diwan's store_english switch is on (components/diwan/platformSettings.ts), a store in one language is in that one
   only: no language button, and every visitor, his checkout, the order page and his emails are in it (app/[slug],
   server/storeEnglish.ts), and the merchant's forms ask his store's words only in it. With Diwan's switch off every store
   is in both languages, as before: the visitor's language, the button by its header switch, every form in both.
   Plain TypeScript, read by the server and the browser alike. */

export type StoreLanguage = "ar" | "en" | "both";
export const STORE_LANGUAGES: readonly StoreLanguage[] = ["ar", "en", "both"];

const isStoreLanguage = (v: unknown): v is StoreLanguage => v === "ar" || v === "en" || v === "both";

/** The language a design chose, whatever Diwan has on: its storeLanguage, else (an older design) both when its language
    button is on, Arabic only when it is off or there is no design */
export function designLanguage(design: unknown): StoreLanguage {
  const header = design && typeof design === "object" ? (design as { header?: unknown }).header : null;
  if (!header || typeof header !== "object") return "ar";
  const h = header as { storeLanguage?: unknown; showLanguage?: unknown };
  if (isStoreLanguage(h.storeLanguage)) return h.storeLanguage;
  return h.showLanguage === true ? "both" : "ar";
}

/** The language the draft («seen-design-draft», store/design.ts DraftValue) keeps for a store not live yet, or null when
    it keeps none: its kept design's choice, else (no design made yet) the one picked in the setup alone, `language`,
    which the designer puts on the design it makes (storage.ts pendingDraftLanguage). His unsaved `work` is never asked. */
export function draftLanguage(draft: unknown): StoreLanguage | null {
  const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
  if (!isObj(draft)) return null;
  if (isObj(draft.kept) && isObj(draft.kept.config)) return designLanguage(draft.kept.config);
  return isStoreLanguage(draft.language) ? draft.language : null;
}

/** The language a store's design chose, whatever Diwan has on: one rule for the merchant's pages (what they have of it,
    storefront/storeLanguageNow.ts) and the server (its copy, server/storeEnglish.ts storeLangOf), so both say the same
    before launch too. The store's own design once it has one (`published`; undefined when it has none: a store not live
    yet), else the designer's draft, where a store not live yet keeps its design (draftLanguage), else Arabic only. */
export function storeDesignLanguage(published: unknown, draft: unknown): StoreLanguage {
  if (published !== undefined) return designLanguage(published);
  return draftLanguage(draft) ?? "ar";
}

/** The languages a store is in: its design's choice while Diwan's switch is on (`featureOn`), both with it off */
export function storeLanguage(design: unknown, featureOn: boolean): StoreLanguage {
  return featureOn ? designLanguage(design) : "both";
}

/** The one language a store is in ("ar" or "en"), or null for a store in both */
export function storeOnlyLang(design: unknown, featureOn: boolean): "ar" | "en" | null {
  const l = storeLanguage(design, featureOn);
  return l === "both" ? null : l;
}

/** Whether a store is in Arabic only: Diwan's switch on (`featureOn`) and the design's language Arabic (or no design) */
export function storeArabicOnly(design: unknown, featureOn: boolean): boolean {
  return storeLanguage(design, featureOn) === "ar";
}

/** Which name the one box of a store in one language («لغة المتجر» Arabic or English) edits on a row (a category in
    ProductCategories.tsx, his own colour in ColoursEditor.tsx): the name it has in the store's language, or the other one
    when it has only that (an older one saved in both languages, or one added with letters of the other). Chosen once, the
    first time the row is shown (`pins`, kept by the editor by the row's id), never from the text as he types: emptying the
    box to type a new name would otherwise switch it to the other name, and what he typed would join that one (r3, r4
    PR #47). */
export function oneNameField(pins: Map<string, "ar" | "en">, language: "ar" | "en", r: { id: string; ar: string; en: string }): "ar" | "en" {
  const pinned = pins.get(r.id);
  if (pinned) return pinned;
  const other = language === "en" ? "ar" : "en";
  const f = r[language] || !r[other] ? language : other;
  pins.set(r.id, f);
  return f;
}

/** The languages a form asks a store's words in, in the order its boxes show: the store's one language, or both (the
    dashboard's language first) */
export function formLangs(l: StoreLanguage, dashboard: "ar" | "en"): ("ar" | "en")[] {
  return l === "both" ? (dashboard === "ar" ? ["ar", "en"] : ["en", "ar"]) : [l];
}

/** The language a text is written in: Arabic when it holds Arabic letters, else English */
export const textLang = (s: string): "ar" | "en" => (/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(s) ? "ar" : "en");

/** A design's header with its language set: storeLanguage, and the language button on only for both */
export function headerWithLanguage<H extends object>(header: H, l: StoreLanguage): H & { storeLanguage: StoreLanguage; showLanguage: boolean } {
  return { ...header, storeLanguage: l, showLanguage: l === "both" };
}

/** The words of the choice, in the dashboard's language (the setup's and the designer's drop-downs; what choosing both
    means: designer/EnglishNotice.tsx) */
export const STORE_LANGUAGE_WORDS = {
  ar: {
    label: "لغة المتجر",
    hint: "اللغة التي يقرأ بها عملاؤك متجرك، وتكتب بها نصوصه في النماذج.",
    options: { ar: "العربية", en: "الإنجليزية", both: "العربية والإنجليزية" } as Record<StoreLanguage, string>,
  },
  en: {
    label: "Store language",
    hint: "The language your customers read your store in, and the one you write its texts in.",
    options: { ar: "Arabic", en: "English", both: "Arabic and English" } as Record<StoreLanguage, string>,
  },
};
