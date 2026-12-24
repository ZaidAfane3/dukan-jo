/* An Instagram post's caption as a product (components/InstagramImport.tsx, server/instagram.ts): its first line is the
   name, the rest the description, and a price written in it clearly ("15 JD", «١٥ دينار», "JOD 15", "السعر: 15") the
   price. Shared by the server (which makes the products) and the page (which shows what each post will become). No
   React and no browser APIs. */

import { latin } from "./digits";
import { jordanParts } from "./jordanTime";
import { money, PRODUCT_MAX } from "./records";
import { cleanLine, cleanLines, cutText, visibleLength } from "./safe";

/** The longest name a post gives its product: shorter than a product name may be, as a caption's first line is often a
    whole sentence (the rest goes to the description) */
export const IG_NAME_MAX = 80;

/* hashtags (#سهرة, #dress_2024), with what is in front of them kept */
const HASHTAG = /(^|[^\p{L}\p{N}_&])#[\p{L}\p{N}_]+/gu;
/* emoji and what joins or colours them (skin tones, flags, keycaps, the variation marks) */
const EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}‍︎️⃣]/gu;

/* space within a line only: a price never runs across a line break («20 دينار\n0791234567» is one price, not two) */
const H = String.raw`[^\S\r\n]*`;
/* an amount as written: digits, then a decimal part ("15.5", "15,500"); never a piece of a run of numbers ("15,20,25",
   «١٥،٢٠،٢٥»: a list, not a price, so no price is guessed from it) */
const AMOUNT = String.raw`(?<!\d[.,،]?)(\d{1,7}(?:[.,]\d{1,3})?)(?![.,،]?\d)`;
/* Jordan's dinar as people write it: JD, JOD, J.D, دينار (أردني), دنانير, د.أ */
const CURRENCY = String.raw`(?:(?<![A-Za-z])(?:JODs?|JDs?|J\.D\.?)(?![A-Za-z])|دنانير|دينار(?:${H}أردني)?|د\.?[^\S\r\n]?أ(?![\p{L}]))`;
const PRICE_WORD = String.raw`(?:(?<![A-Za-z])price(?![A-Za-z])|السعر|سعره|سعرها|بسعر)`;
/* the ways a price is written, in one pattern read once from left to right: after the word "price" / «السعر» (with
   the currency after it, if any), the amount before the currency, or after it. One pass, so a currency word belongs to
   one amount only: in "35 JD 50ml" or «فستان 25 دينار 3 ألوان» the JD / «دينار» is 35's / 25's, and the 50 / 3 after it
   is no second price. The amount is in group 1, 2 or 3 (priceAmount). */
const PRICE = new RegExp(
  `${PRICE_WORD}${H}[:：\\-–]?${H}${AMOUNT}(?:${H}${CURRENCY})?|${AMOUNT}${H}${CURRENCY}|${CURRENCY}${H}[:：]?${H}${AMOUNT}`,
  "giu",
);
const priceAmount = (m: RegExpMatchArray) => m[1] ?? m[2] ?? m[3] ?? "";
/* ---------------- an amount that may be something else ----------------
   An amount written like a price is taken as the price only when nothing else could be meant. These say when something
   else could: the caption then gives no price, and the review card asks him to check it (doubtfulPrice). */

/* a number standing on its own: not a piece of a longer one, nor a phone's 07... */
const NUM = String.raw`(?!0\d)\d{1,7}(?:[.,]\d{1,3})?(?!\d)`;
/* what a number counts or measures when it is no price: "50ml", «3 ألوان», "2-3 days", "24/7", "50%", "21 USD" */
const UNIT = String.raw`(?:[.,]?\d|[-–]\d{1,2}(?!\d)|${H}(?:[%٪]|[/:*×x]${H}\d|(?:ml|cl|g|gm|gr|grams?|kg|mg|oz|lbs?|cm|mm|inch(?:es)?|ft|gb|tb|mah|hz|am|pm|pcs?|pieces?|items?|packs?|pairs?|boxes|colou?rs?|sizes?|shades?|designs?|models?|styles?|types?|flavou?rs?|scents?|options?|layers?|persons?|people|years?|yrs?|months?|weeks?|stars?|days?|hours?|hrs?|min(?:ute)?s?|left|usd|eur|sar|aed|kwd|dollars?|euros?)(?![A-Za-z])|[$€£"″]|(?:مل|ملم|مم|سم|متر|م|لتر|غم|غ|جم|جرام|غرام|غرامات|كغم|كغ|كيلو|كجم|إنش|انش|بوصة|قطع|قطعة|قطعه|حبة|حبه|حبات|علب|علبة|عبوات|أزواج|ازواج|ألوان|الوان|لون|لونًا|لونا|مقاسات|مقاس|قياسات|قياس|أحجام|احجام|موديلات|تصاميم|أشكال|اشكال|أنواع|انواع|نكهات|روائح|طبقات|أشخاص|اشخاص|شخص|سنوات|سنة|سنه|أشهر|اشهر|شهور|شهر|أسابيع|اسابيع|نجوم|أيام|ايام|يوم|يومًا|ساعات|ساعة|ساعه|دقائق|دقيقة|دولار|يورو|ريال|درهم)(?!\p{L})))`;
/* the ones of them that make a number after "price" a quantity, not the price ("price 2 pieces 15"); «السعر 15 مقاسات
   38 40» and "Price 15 / pair" are the price */
const QUANTITY = String.raw`${H}(?:[%٪]|(?:ml|cl|g|gm|gr|grams?|kg|mg|oz|cm|mm|pcs?|pieces?|items?|packs?|pairs?)(?![A-Za-z])|(?:مل|ملم|سم|لتر|غم|غ|جم|جرام|غرام|كغم|كغ|كيلو|كجم|قطع|قطعة|قطعه|حبة|حبه|حبات|علب|علبة|عبوات)(?!\p{L}))`;
/* another country's money right after the amount (or its «دينار») */
const FOREIGN = String.raw`(?:[$€£]|(?:usd|us|eur|gbp|sar|aed|kwd|kd|iqd|bhd|egp|try|dollars?|euros?|pounds?|riyals?|dirhams?)(?![A-Za-z])|(?:دولار|يورو|ريال|درهم|دراهم|جنيه|ليرة|شيكل|كويتي|عراقي|بحريني|تونسي|جزائري|ليبي)(?!\p{L}))`;
/* the amount goes on: thousands, fils and piastres («15 دينار و500 فلس», "15k"), a half or a quarter */
const GOES_ON = String.raw`(?:(?:k|thousand)(?![A-Za-z])|(?:ألف|الف|آلاف|الاف)(?!\p{L})|و?${H}\d+${H}(?:فلس|فلسا|فلسًا|قرش|قروش|fils)|و?${H}(?:نصف|نص|ربع)(?!\p{L}))`;
const COINS = String.raw`(?:(?:فلس|فلسا|فلسًا|قرش|قروش)(?!\p{L})|(?:fils|piast\w*)(?![A-Za-z]))`;
/* another number after it that no unit explains: "iPhone 15 JOD 500", "15 JD - 20". One that starts a list of more
   numbers («25 دينار - 38 40 42») is his sizes. */
const OTHER_NUM = String.raw`(?:(?:[-–—/:]|to|or|إلى|الى|أو|او)${H})?(?!20[12]\d${H}\p{L})${NUM}(?!${UNIT})(?!(?<=(?<!\d)\d{1,2})${H}[-–—/،,]?${H}\d{1,2}(?!\d|${H}\p{L}))`;
const AFTER_ANY = new RegExp(`^(?:${H}(?:${FOREIGN}|${GOES_ON}|${OTHER_NUM}))`, "iu");
/* an amount with no currency beside it may count anything: "price 2 pieces 15", «السعر 500 فلس», "price 2 for 15" */
const AFTER_BARE = new RegExp(`^(?:${QUANTITY}|${H}(?:${COINS}|(?:for|x|×|\\*)${H}${NUM}(?!${UNIT})))`, "iu");
/* a fee or money off, said after it: "3 JD delivery", "5 JD off" (not "20 JD delivery included") */
const AFTER_FEE = new RegExp(`^${H}(?:(?:delivery|shipping|off|discount)|(?:لل)?(?:توصيل|التوصيل|خصم))${H}(?=$|[\\r\\n.,،!|)])`, "iu");

/* a first number of a range or a deal, right before it: "10 to 15 JD", "2 for 15 JD", «حبتين بـ 15 دينار» */
const BEFORE_PAIR = new RegExp(`(?:\\d${H}(?:to|or|for|إلى|الى|أو|او|بـ?)|(?<!\\p{L})(?:حبتين|حبتان|قطعتين|قطعتان))${H}(?:بـ?)?${H}$`, "iu");
/* "10-15 JD", "10 / 15 JD": the two are close enough to be a range ("iPhone 15 - 500 JD" is a model and its price) */
const BEFORE_RANGE = new RegExp(`(?<![\\d.,])(${NUM})(${H})[-–—/]${H}$`, "u");
/* "1 500 JD" is 1500 as often as it is 500 */
const BEFORE_THOUSANDS = new RegExp(`(?<![\\d.,])[1-9]\\d{0,2}${H}$`, "u");
/* what the amount is, said before it: money off, the old price, a deposit, the order that ships free */
const BEFORE_OTHER = new RegExp(
  `(?:(?<!\\p{L})(?:(?<!(?:بعد|after)${H})(?:ال)?خصم|(?:وفّ?ر|توفير)|قبل${H}(?:ال)?خصم|بدلا?ً?(?:${H}من)?|بدلًا${H}من|كان|كانت|عربون|دفعة|فوق|(?:أ|ا)كثر${H}من|تزيد${H}عن|تتجاوز)|(?<![A-Za-z])(?:save|(?<!after${H})discount|instead${H}of|was|before|deposit|over|above|more${H}than))${H}[:：]?${H}$`,
  "iu",
);
/* the delivery's own fee: «التوصيل 2 دينار», «رسوم التوصيل داخل عمان: 3 دنانير»; not «شامل التوصيل 20 دينار», nor a
   free delivery followed by the price */
const BEFORE_DELIVERY = new RegExp(`(?:^|[^\\p{L}])(\\p{L}*${H})(?:و?(?:ال|لل)?(?:توصيل|شحن)|delivery|shipping)([^\\d\\r\\n.،,|!]{0,30})$`, "iu");
const WITH_PRICE = /شامل|مع|مجان|سعر|بدون|including|includes|incl|with|free|price|only/iu;

/* how many letters on each side of an amount say what it is: more than any of the patterns above reads. Each amount is
   then little work, however long the caption and however many amounts are in it */
const NEAR = 80;

/* whether the amount of this match may be something other than the price */
function doubted(text: string, m: RegExpMatchArray): boolean {
  const start = m.index ?? 0;
  const before = text.slice(Math.max(0, start - NEAR), start);
  const line = before.slice(before.lastIndexOf("\n") + 1);
  const end = start + m[0].length;
  const after = text.slice(end, end + NEAR);
  const raw = priceAmount(m);
  if (UNSURE.test(raw) || AFTER_ANY.test(after) || AFTER_FEE.test(after)) return true;
  if (m[1] !== undefined) return /\d$/.test(m[0]) && AFTER_BARE.test(after);
  if (BEFORE_OTHER.test(line)) return true;
  const fee = BEFORE_DELIVERY.exec(line);
  if (fee && !WITH_PRICE.test(fee[1] + fee[2])) return true;
  if (m[2] === undefined) return false;
  if (BEFORE_PAIR.test(line)) return true;
  if (/^\d{3}(?:\D|$)/.test(raw) && BEFORE_THOUSANDS.test(line)) return true;
  const range = BEFORE_RANGE.exec(line);
  const from = range ? Number(range[1].replace(",", ".")) : 0;
  const to = Number(raw.replace(",", "."));
  return from > 0 && from < to && to / from <= 5;
}

/* in a name, what is left around a price taken out of it (marked PRICE_MARK): the word that leads to it ("Price:",
   «السعر», «بسعر», «بـ», "for", "at") and the «فقط» / "only" after it, so «عطر بسعر 20 دينار فقط» is «عطر» */
const PRICE_MARK = "\u0000";
const PRICE_AROUND = new RegExp(
  String.raw`(?:(?:${PRICE_WORD}|(?<![\p{L}\p{N}])(?:بـ?|for|at|only))${H}[:：\-–]?${H})?${PRICE_MARK}(?:${H}(?:فقط|only)(?![\p{L}]))?`,
  "giu",
);

/* "2,500" (a comma, then three digits, nothing but 1-999 before it): in Jordan it is as often 2.5 JD (dinars and fils)
   as 2500 JD, so Bastah does not guess; "0,500" is plainly the fils (0.5) */
const UNSURE = /^[1-9]\d{0,2},\d{3}$/;

/* "15", "15.5", "15,500"-style fils ("0,500": 0.5) as a number, or null (an unsure "2,500" too: unsurePrice) */
function amountOf(raw: string): number | null {
  if (UNSURE.test(raw)) return null;
  return money(raw.replace(",", "."));
}

/** The amount as written ("2,500") when the caption gives a price that may be dinars or fils (2.5 JD or 2500 JD): the
    product then waits for his price (captionPrice is null) and the review card asks him to check it. null otherwise. */
export function unsurePrice(caption: string): string | null {
  for (const m of plain(typeof caption === "string" ? caption : "").matchAll(PRICE)) {
    const raw = priceAmount(m);
    if (UNSURE.test(raw)) return raw;
  }
  return null;
}

/** True when the caption has an amount written like a price but Bastah is not certain it is the price: it may be another
    number ("iPhone 15 JOD 500", «التوصيل 2 دينار», "10-15 JD", "Price 25$"), or two different prices are written. The
    product then waits for his price and the review card asks him to check it. */
export function doubtfulPrice(caption: string): boolean {
  const text = plain(typeof caption === "string" ? caption : "");
  return captionPrice(text) === null && [...text.matchAll(PRICE)].some((m) => (money(priceAmount(m).replace(",", ".")) ?? 0) > 0);
}

/* the caption with Arabic digits made Latin, so the patterns read «١٥» as 15; an Arabic comma «،» or thousands mark «٬»
   between two digits with exactly three digits after it is a "," first («٢،٥٠٠» / «٢٬٥٠٠» are "2,500", which may be
   dinars or fils: UNSURE), not cut out or read as the end of the amount. Any other one between digits separates a list
   («١٥،٢٠،٢٥», «١٠،١٥»): it stays a «،», and AMOUNT reads no price out of such a run. A run of spaces is one space: the
   patterns try every split of a run, so a caption full of spaces would hold the server (200 posts are read in one go) */
const DIGIT = "[\\d٠-٩۰-۹]";
const ARABIC_COMMA = new RegExp(`(?<=${DIGIT})[،٬](?=${DIGIT})`, "g");
const THREE_DIGITS = new RegExp(`^${DIGIT}{3}(?!${DIGIT})`);
const oneSpace = (s: string) => s.replace(/[^\S\r\n]+/g, " ");
const plain = (s: string) =>
  latin(oneSpace(s).replace(ARABIC_COMMA, (_, at: number, all: string) => (THREE_DIGITS.test(all.slice(at + 1, at + 5)) ? "," : "،")));

/** The price the caption gives, when it gives one clearly: every amount written as a price is the same one. Two
    different ones ("was 20 JD, now 15 JD"), none, one Bastah does not accept, one that may be dinars or fils ("2,500
    دينار": unsurePrice), or one that may be something other than the price (doubted): null, and the product waits for
    his price. */
export function captionPrice(caption: string): number | null {
  const text = plain(caption);
  const found = new Set<number>();
  for (const m of text.matchAll(PRICE)) {
    if (doubted(text, m)) return null;
    const n = amountOf(priceAmount(m));
    if (n !== null && n > 0) found.add(n);
    if (found.size > 1) return null;
  }
  return [...found][0] ?? null;
}

/* a line as a name: no hashtags, no emoji, no separators left hanging at its ends, and no price written in it when the
   caption's price is clear, with the words around it (PRICE_AROUND: «فستان السعر 25 دينار» is «فستان»; `price`; two
   prices, "was 20 JD now 15 JD", stay in the name, as no price is taken) */
function nameOf(line: string, price: boolean): string {
  let t = oneSpace(plain(line).replace(HASHTAG, "$1").replace(EMOJI, " "));
  if (price) {
    t = t.replace(PRICE, PRICE_MARK);
    t = t.replace(PRICE_AROUND, " ");
  }
  t = t.replace(/\s+/g, " ").replace(/^[\s\-–—|:：•·*.,،/]+|(?<![\s\-–—|:：•·*,،/])[\s\-–—|:：•·*,،/]+$/gu, "");
  return cleanLine(t, PRODUCT_MAX.name);
}

/* at most `max` letters, cut at the last space before it when there is one past the middle */
function shorten(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = cutText(s, max);
  const space = cut.lastIndexOf(" ");
  return (space > max / 2 ? cut.slice(0, space) : cut).trim();
}

/** What a post becomes: the name (the first line that still says something once hashtags, emoji and the price are taken
    out of it, at most IG_NAME_MAX letters; "" when no line does), the description (the caption after that line; the
    whole of that line too when the name had to be shortened, so nothing he wrote is lost) and the price (captionPrice). */
export function productFromCaption(caption: string): { name: string; description: string; price: number | null } {
  const text = typeof caption === "string" ? caption.replace(/\r\n?/g, "\n") : "";
  const lines = text.split("\n");
  const price = captionPrice(text);
  let name = "";
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const n = nameOf(lines[i], price !== null);
    if (visibleLength(n) < 2) continue;
    name = shorten(n, IG_NAME_MAX);
    break;
  }
  /* the whole caption goes straight into the description, its first line included (owner, 16 Dec 2026); the name is
     still taken from its first line */
  return { name, description: cleanLines(text, PRODUCT_MAX.description), price };
}

/** The name for a post whose caption gives none: «منشور إنستغرام 15/12/2026» / "Instagram post 15/12/2026" */
export function fallbackName(lang: "ar" | "en", at: number): string {
  const p = jordanParts(Number.isFinite(at) && at > 0 ? at : Date.now());
  const date = `${p.d}/${p.m}/${p.y}`;
  return lang === "ar" ? `منشور إنستغرام ${date}` : `Instagram post ${date}`;
}
