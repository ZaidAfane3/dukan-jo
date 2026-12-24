/* Arabic counted nouns, for the pages and the server (no React, no browser APIs). */

/** A count as every page writes it: "1,250" (Latin digits in both languages, with the thousands comma); `decimals`: always that many ("12.5") */
export const countNum = (n: number, decimals?: number): string => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals ?? 3 });

/** Arabic counted noun: 1 «منتج واحد», 2 «منتجان», 3–10 «3 منتجات», 11 and more «11 منتجًا», but 100, 101, 102, 200…
    «100 منتج» (after a hundred the noun is singular, without the ending ًا), and so is none: «0 منتج». `shown`: the
    number as the page writes it, when not countNum's way */
export function arCount(n: number, w: { one: string; two: string; few: string; many: string }, shown: string = countNum(n)): string {
  if (n === 1) return w.one;
  if (n === 2) return w.two;
  return `${shown} ${arFew(n) ? w.few : arManyAt(n, w.many)}`;
}

/** A count of products as the subject: «منتج واحد», «منتجان», «3 منتجات», «11 منتجًا», «100 منتج» */
export const arProducts = (n: number): string => arCount(n, { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" });

/** Whether a count takes the plural (3 to 10 of each hundred): its verb is then feminine («نُقلت 3 طلبات», «نُقل 11 طلبًا») */
export const arFew = (n: number): boolean => n % 100 >= 3 && n % 100 <= 10;

/** The "many" words for a count: as they are from 11 to 99 of each hundred; from 100 with 0, 1 or 2 after the hundreds
    (100, 101, 102, 1000…), and at 0, each word loses its ending ًا («متجرًا مطابقًا» -> «متجر مطابق») */
export const arManyAt = (n: number, many: string): string => {
  const r = Math.abs(n) % 100;
  return (n === 0 || Math.abs(n) >= 100) && r <= 2 ? many.replace(/ًا(?=[^؀-ۿ]|$)/g, "").replace(/ةً/g, "ة") : many;
};

/** The noun alone, for a number drawn apart from it (a big figure above it): 0, 1, 2 and a fraction («2.5 طلب») take
    the singular, the others as in arCount */
export const arNoun = (n: number, w: { one: string; few: string; many: string }): string =>
  !Number.isInteger(n) || n <= 2 ? w.one : arFew(n) ? w.few : arManyAt(n, w.many);

/** Which of a sentence's four Arabic forms a count takes (the words written whole, with the number in them) */
export const arForm = (n: number): "one" | "two" | "few" | "many" => (n === 1 ? "one" : n === 2 ? "two" : arFew(n) ? "few" : "many");

const AR_SPANS = {
  hour: { one: "ساعة", two: ["ساعتان", "ساعتين"], few: "ساعات", many: "ساعة", alone: "ساعة واحدة" },
  day: { one: "يوم", two: ["يومان", "يومين"], few: "أيام", many: "يومًا", alone: "يوم واحد" },
  month: { one: "شهر", two: ["شهران", "شهرين"], few: "أشهر", many: "شهرًا", alone: "شهر واحد" },
} as const;
/** A length of time: "1 hour", "3 days"; in Arabic after a word that governs it («قبل يومين», «كل 3 أيام»), or with
    `subject` on its own («يومان»); `alone`: one says it is one («يوم واحد», not «يوم») */
export function spanText(n: number, unit: keyof typeof AR_SPANS, lang: "ar" | "en", { subject = false, alone = false } = {}): string {
  if (lang === "en") return en(n, unit, `${unit}s`);
  const w = AR_SPANS[unit];
  return arCount(n, { one: alone ? w.alone : w.one, two: w.two[subject ? 0 : 1], few: w.few, many: w.many });
}

/* counts more than one page shows, in both languages */
const en = (n: number, one: string, many: string) => `${countNum(n)} ${n === 1 ? one : many}`;
export const visitsText = (n: number, ar: boolean): string =>
  ar ? arCount(n, { one: "زيارة واحدة", two: "زيارتان", few: "زيارات", many: "زيارة" }) : en(n, "visit", "visits");
export const viewsText = (n: number, ar: boolean): string =>
  ar ? arCount(n, { one: "مشاهدة صفحة واحدة", two: "مشاهدتا صفحة", few: "مشاهدات صفحة", many: "مشاهدة صفحة" }) : en(n, "page view", "page views");
export const ordersText = (n: number, ar: boolean): string =>
  ar ? arCount(n, { one: "طلب واحد", two: "طلبان", few: "طلبات", many: "طلبًا" }) : en(n, "order", "orders");

/** The most letters a text can have, after «حتى» / «إلى»: «40 حرفًا», «150 حرفًا», «100 حرف» */
export const lettersText = (n: number): string => arCount(n, { one: "حرف واحد", two: "حرفين", few: "أحرف", many: "حرفًا" });

/** "1 second", "5 seconds"; in Arabic the counted form the number takes after "بعد" (in): ثانية واحدة, ثانيتين,
    3 to 10 ثوانٍ, 11 and up ثانية. For every "send a new code in" countdown. */
export const secondsText = (n: number, lang: "ar" | "en"): string =>
  lang === "ar" ? arCount(n, { one: "ثانية واحدة", two: "ثانيتين", few: "ثوانٍ", many: "ثانية" }) : en(n, "second", "seconds");
