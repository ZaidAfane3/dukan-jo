/* What a store in both languages is missing in one of them, said the same way everywhere (the Pages list and editor, the
   products list and form, the store's description): a small chip beside the row, and a short notice in the form. It only
   informs: nothing is ever stopped from saving. */

import type { WordField } from "./productWords";
import type { Lang } from "./content";

/** The «ينقصها الإنجليزية» / "English missing" chip */
export function MissingChip({ children, small = false }: { children: React.ReactNode; small?: boolean }) {
  return <span className={`inline-flex whitespace-nowrap rounded-lg bg-dk-warn-tint font-semibold leading-5 text-dk-warn ${small ? "flex-none px-2 text-xs" : "px-2.5 py-0.5 text-[13px]"}`}>{children}</span>;
}

/** The notice: what visitors in that language see */
export function MissingNote({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p role="note" className={`flex items-start gap-2.5 rounded-xl bg-dk-warn-tint px-4 py-3 text-[13px] leading-relaxed text-fg ${className}`}>
      <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="mt-0.5 shrink-0 text-dk-warn"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16v.01" /></svg>
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** The words about a product (components/productWords.ts) and about the store's description, in the dashboard's language.
    `l`: the language that is missing. */
export const missingCopy = {
  en: {
    chip: { en: "English missing", ar: "Arabic missing" } as Record<Lang, string>,
    boxes: {
      name: { en: "Name in English", ar: "Name in Arabic" },
      description: { en: "Description in English", ar: "Description in Arabic" },
      notes: { en: "Short description in English", ar: "Short description in Arabic" },
      badge: { en: "Label in English", ar: "Label in Arabic" },
    } as Record<WordField, Record<Lang, string>>,
    optional: "(optional)",
    product: (l: Lang, fields: WordField[]): string => {
      const said = fields.map((f) => (f === "badge" ? "label" : f === "notes" ? "short description" : f));
      const what = said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said[said.length - 1]}` : said[0];
      const [here, main] = l === "en" ? ["English", "Arabic"] : ["Arabic", "English"];
      return `Visitors who read your store in ${here} see this product's ${what} in ${main}.`;
    },
    description: (l: Lang): string => `Visitors who read your store in ${l === "en" ? "English" : "Arabic"} see no description.`,
    /* productWords.ts unusedWords; the words themselves follow */
    unused: (l: Lang, f: WordField): string => {
      const what = f === "badge" ? "label" : f === "notes" ? "short description" : f;
      return `The ${l === "en" ? "English" : "Arabic"} ${what} you wrote before is no longer shown, because the main ${what} is used instead. Saving removes it:`;
    },
  },
  ar: {
    chip: { en: "ينقصه الإنجليزية", ar: "ينقصه العربية" } as Record<Lang, string>,
    boxes: {
      name: { en: "الاسم بالإنجليزية", ar: "الاسم بالعربية" },
      description: { en: "الوصف بالإنجليزية", ar: "الوصف بالعربية" },
      notes: { en: "الوصف القصير بالإنجليزية", ar: "الوصف القصير بالعربية" },
      badge: { en: "الشارة بالإنجليزية", ar: "الشارة بالعربية" },
    } as Record<WordField, Record<Lang, string>>,
    optional: "(اختياري)",
    product: (l: Lang, fields: WordField[]): string => {
      const first = { name: "اسم المنتج", description: "وصف المنتج", notes: "الوصف القصير للمنتج", badge: "شارة المنتج" };
      const more = { name: "واسمه", description: "ووصفه", notes: "ووصفه القصير", badge: "وشارته" };
      const what = fields.map((f, i) => (i ? more[f] : first[f])).join(" ");
      const [here, main] = l === "en" ? ["بالإنجليزية", "بالعربية"] : ["بالعربية", "بالإنجليزية"];
      return `زوار متجرك ${here} يرون ${what} ${main}.`;
    },
    description: (l: Lang): string => `زوار متجرك ${l === "en" ? "بالإنجليزية" : "بالعربية"} لا يرون أي وصف.`,
    unused: (l: Lang, f: WordField): string => {
      if (f === "badge") return `الشارة ${l === "en" ? "الإنجليزية" : "العربية"} التي كتبتها سابقًا لم تعد تظهر، لأن الشارة الأساسية تظهر بدلًا منها. عند الحفظ تُحذف:`;
      const what = f === "name" ? "الاسم" : f === "notes" ? "الوصف القصير" : "الوصف";
      return `${what} ${l === "en" ? "الإنجليزي" : "العربي"} الذي كتبته سابقًا لم يعد يظهر، لأن ${what} الأساسي يظهر بدلًا منه. عند الحفظ يُحذف:`;
    },
  },
};
