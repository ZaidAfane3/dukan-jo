import type { Lang } from "./content";

/** The brand is "Bastah" in English and "بسطة" in Arabic. (Apart from content.ts, the dashboard's words: every page says it.) */
export const brandName = (lang: Lang) => (lang === "ar" ? "بسطة" : "Bastah");
