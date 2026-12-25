/* The words a theme puts on a merchant's store before anything is changed. They are read by customers as the store's own, so
   none promises what the store never said (delivery, returns, a guarantee, speed, a price, where things are made), and
   none speaks to the merchant. A perk or a moving line about delivery or returns may stay: the store leaves it out by
   itself when it does not deliver or has no return policy (sections.tsx perkLineWith, ribbonWords). */
import { describe, expect, it } from "vitest";
import { themes } from "../themes";
import type { SectionConfig } from "./config";
import { perkHiddenBy } from "./sections";

/* the themes from before this rule keep their words */
const older = new Set(["mada", "atelier", "lamma"]);
const cases = themes.filter((t) => !older.has(t.id)).flatMap((t) => (["ar", "en"] as const).map((lang) => [t.id, lang, t.build(lang, { samples: false }).sections] as const));

type Words = { en: string; ar: string };
const wordsOf = (v: unknown): string[] => {
  if (!v || typeof v !== "object") return [];
  const o = v as Words;
  if (typeof o.en === "string" && typeof o.ar === "string") return [o.en, o.ar].filter(Boolean);
  return Object.values(v).flatMap(wordsOf);
};
const DELIVERY = /deliver|shipping|to your door|(sent?|on its way) to you|bring it to you|توصيل|نوصل|يوصل|تصلك|لتصل|شحن|باب بيتك/i;
const RETURNS = /\breturns?\b|exchange|refund|إرجاع|استرجاع|استرداد|استبدال/i;
const PROMISES = /guarantee|warrant|authentic|100%|\bfast\b|\bquick(ly)?\b|same day|next day|within \d|fair(ly)? pric|priced|(good|best|low|great) price|cheap|exclusive|hand-?made|made in |local(ly)?\b|jordan|ourselves before|ضمان|مضمون|أصلي|سريع|بسرعة|خلال \d|سعر عادل|أسعار (جيدة|جميلة|عادلة|منافسة)|أفضل سعر|أرخص|حصري|صنع يدوي|صُنع في|محلي|أردني|نعاين/i;
const TO_THE_MERCHANT = /under your picture|you offer|you sell|choose you\b|your (customers|store|picks|collections|picture)\b|a line about|تقدّمها|صورتك|عملاؤك|متجرك|زبائنك|مجموعاتك|اختياراتك|سطر (عن|قصير)/i;

describe("the words of a theme on a merchant's store", () => {
  it.each(cases)("%s (%s): promise nothing the store never said, and speak to its customers", (_id, _lang, sections) => {
    /* a question with no answer is not shown; "Offers" shows only while something is on sale */
    const plain = sections.filter((s) => s.type !== "perks" && s.type !== "ribbon" && s.type !== "faq" && s.type !== "discounts");
    expect(wordsOf(plain.map((s) => s.settings)).filter((w) => DELIVERY.test(w) || RETURNS.test(w) || PROMISES.test(w))).toEqual([]);
    expect(wordsOf(sections.map((s) => s.settings)).filter((w) => TO_THE_MERCHANT.test(w))).toEqual([]);
    for (const s of sections) if (s.type === "ribbon") expect(wordsOf(s.settings).filter((w) => PROMISES.test(w))).toEqual([]);
  });

  it.each(cases)("%s (%s): a perk says no speed or guarantee, and one about delivery or returns goes when the store has none", (_id, lang, sections) => {
    const perks = sections.flatMap((s) => (s.type === "perks" ? (s as Extract<SectionConfig, { type: "perks" }>).settings.items : []));
    for (const p of perks) {
      const said = wordsOf(p).join(" / ");
      expect(said).not.toMatch(PROMISES);
      if (DELIVERY.test(said)) expect(perkHiddenBy(p, lang, { pays: ["cash"], delivers: false, returns: 1 }), said).toBe("delivery");
      if (RETURNS.test(said)) expect(perkHiddenBy(p, lang, { pays: ["cash"], delivers: true, returns: null }), said).toBe("returns");
    }
  });
});
