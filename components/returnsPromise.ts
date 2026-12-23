import { spanText } from "./arCount";

/* What a store's pages promise about returns, in one place: every line Bastah itself wrote (the themes' boxes, bars and
   words strips, the automatic policy, the invoice's sample) says the days the store's return settings accept
   (server/returns.ts storeReturns), and nothing when its customers can't ask. The merchant's own words stay as he wrote
   them. Plain TypeScript: the server, the store and the designer read the same rule. */

type Lang = "ar" | "en";
type Words = Partial<Record<Lang, string>>;
/** The days a store takes returns for; null: its customers can't ask for one; undefined: not known (the words stay) */
export type ReturnDays = number | null | undefined;

/** The days from the settings (Diwan's switch, whether customers may ask, and the days) */
export const returnDaysOf = (s: { on: boolean; ask: boolean; days: number }): number | null => (s.on && s.ask ? s.days : null);

/** "within 7 days" / «خلال 7 أيام» («خلال يومين» after the word) */
export const withinDays = (n: number, lang: Lang): string => (lang === "ar" ? `خلال ${spanText(n, "day", lang, { alone: true })}` : `within ${spanText(n, "day", lang)}`);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* the words compared: digits as 0-9, every spelling of «يومًا» the same */
const plain = (s: string | undefined) =>
  (s ?? "").replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/يوم(?:ًا|اً|ا)/g, "يوم").replace(/\s+/g, " ").trim().toLowerCase();

/* the lines Bastah's themes wrote, today's and the ones in designs saved before */
const TITLES: Record<string, string> = { "easy returns": "Easy returns", "free returns": "Easy returns", "إرجاع سهل": "إرجاع سهل", "إرجاع مجاني": "إرجاع سهل" };
const LINE = /^(?:within (?:7|14) days|خلال (?:7 أيام|14 يوم))$/;
const BAR = /^(?:returns within 14 days|إرجاع خلال 14 يوم)$/;

type Perk = { icon?: string; title?: Words; desc: Words };
const stockLine = (p: Perk, lang: Lang) => LINE.test(plain(p.desc[lang])) && (p.icon === "returns" || !!TITLES[plain(p.title?.[lang])]);

/** A box's line about returns: Bastah's own with the store's days, null when it has nothing to promise, his own as it is */
export function returnsLine(p: Perk, lang: Lang, days: ReturnDays): string | null {
  const said = p.desc[lang] ?? "";
  const stock = stockLine(p, lang);
  if (days === null && (stock || (!said.trim() && !!TITLES[plain(p.title?.[lang])]))) return null;
  return stock && days ? capital(withinDays(days, lang)) : said.trim() ? said : "";
}
/** Its title: Bastah's old "Free returns" over Bastah's line promised a free one, which no setting says */
export const returnsTitle = (p: Perk, lang: Lang): string => (stockLine(p, lang) && TITLES[plain(p.title?.[lang])]) || (p.title?.[lang] ?? "");

/** Short words in a row (the bar's message, the words strip), between "·" when a message holds two: "" when nothing is left */
export function returnsWords(text: string, lang: Lang, days: ReturnDays): string {
  if (days === undefined) return text;
  const parts = text.split("·");
  const kept = parts.flatMap((x) => {
    if (BAR.test(plain(x))) return days === null ? [] : [lang === "ar" ? `إرجاع ${withinDays(days, "ar")}` : `Returns ${withinDays(days, "en")}`];
    return days === null && TITLES[plain(x)] ? [] : [x.trim()];
  });
  /* nothing of Bastah's in it: the very same text */
  return kept.length === parts.length && kept.every((x, i) => x === parts[i].trim()) ? text : kept.join(" · ");
}

/* a return period inside a longer text; "3 working days" / «3 أيام عمل» is something else */
const PERIOD = /\bwithin\s+[\d٠-٩]+\s+days?\b|خلال\s+(?:[\d٠-٩]+\s+(?:أيام|يوم(?:ًا|اً|ا)?)|يومين|يوم واحد)(?![\u0600-\u06FF])(?!\s+عمل)/i;
const ABOUT = /\breturn|\bexchange|إرجاع|ارجاع|استرجاع|استبدال/i;
const MONEY = /refund|money|المبلغ|استرداد/i;

/** A text Bastah wrote (the automatic return policy, the invoice's sample) with the store's days in place of the period
    it names; when customers can't ask, the paragraph promising that period is left out */
export function returnsText(text: string, lang: Lang, days: ReturnDays): string {
  if (days === undefined) return text;
  const gap = text.includes("\n\n") ? "\n\n" : "\n";
  const blocks = text.split(gap);
  for (let i = 0; i < blocks.length; i++) {
    if (!ABOUT.test(blocks[i])) continue;
    const said = blocks[i].split(/(?<=[.!?؟\n])/);
    const at = said.findIndex((x) => PERIOD.test(x) && !MONEY.test(x));
    if (at < 0) continue;
    if (days === null) return blocks.filter((_, j) => j !== i).join(gap);
    said[at] = said[at].replace(PERIOD, (m) => (/^W/.test(m) ? capital(withinDays(days, lang)) : withinDays(days, lang)));
    blocks[i] = said.join("");
    return blocks.join(gap);
  }
  return text;
}
export const returnsBoth = (b: { en: string; ar: string }, days: ReturnDays): { en: string; ar: string } => ({ en: returnsText(b.en, "en", days), ar: returnsText(b.ar, "ar", days) });
