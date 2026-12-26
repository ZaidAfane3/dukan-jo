import type { Lang } from "./content";

/** The purple script words at the end of a page's title: Aref Ruqaa in Arabic, Amiri italic in English */
export const accent = (lang: Lang) =>
  lang === "ar" ? "font-[family-name:var(--font-ruqaa)] text-[1.12em] font-bold text-primary" : "font-[family-name:var(--font-lp-calli)] font-bold italic text-primary";
