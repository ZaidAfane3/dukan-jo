/* A store's «اللغة الإنجليزية» / "English" switch (owner, 16 Dec 2026). Kept in the store's design as header.showLanguage
   (the language button's switch it always was, so a theme put on keeps it: themes.ts composeDesign, themeLooks.ts), saved
   and cleaned with the design (safeDesign.ts); a design without it has English off. While Diwan's store_english switch is
   on (components/diwan/platformSettings.ts), a store with English off is Arabic only: no language button, and every
   visitor, his checkout, the order page and his emails are in Arabic (app/[slug], server/storeEnglish.ts). With Diwan's
   switch off every store is in both languages, as before: the visitor's language, and the button by its header switch.
   Plain TypeScript, read by the server and the browser alike. */

/** Whether a store is in Arabic only: Diwan's switch on (`featureOn`) and the design's English off (or no design) */
export function storeArabicOnly(design: unknown, featureOn: boolean): boolean {
  if (!featureOn) return false;
  const header = design && typeof design === "object" ? (design as { header?: unknown }).header : null;
  return !(header && typeof header === "object" && (header as { showLanguage?: unknown }).showLanguage === true);
}
