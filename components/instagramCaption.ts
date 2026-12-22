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
const CURRENCY = String.raw`(?:(?<![A-Za-z])(?:JOD|JD|J\.D\.?)(?![A-Za-z])|دنانير|دينار(?:${H}أردني)?|د\.?[^\S\r\n]?أ(?![\p{L}]))`;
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

/* the caption with Arabic digits made Latin, so the patterns read «١٥» as 15; an Arabic comma «،» or thousands mark «٬»
   between two digits with exactly three digits after it is a "," first («٢،٥٠٠» / «٢٬٥٠٠» are "2,500", which may be
   dinars or fils: UNSURE), not cut out or read as the end of the amount. Any other one between digits separates a list
   («١٥،٢٠،٢٥», «١٠،١٥»): it stays a «،», and AMOUNT reads no price out of such a run */
const DIGIT = "[\\d٠-٩۰-۹]";
const plain = (s: string) =>
  latin(
    s.replace(new RegExp(`(?<=${DIGIT})[،٬](?=${DIGIT})`, "g"), (_, at: number, all: string) =>
      new RegExp(`^${DIGIT}{3}(?!${DIGIT})`).test(all.slice(at + 1)) ? "," : "،",
    ),
  );

/** The price the caption gives, when it gives one clearly: every amount written as a price is the same one. Two
    different ones ("was 20 JD, now 15 JD"), none, one Bastah does not accept, or one that may be dinars or fils ("2,500
    دينار": unsurePrice): null, and the product waits for his price. */
export function captionPrice(caption: string): number | null {
  const text = plain(caption);
  const found = new Set<number>();
  for (const m of text.matchAll(PRICE)) {
    if (UNSURE.test(priceAmount(m))) return null;
    const n = amountOf(priceAmount(m));
    if (n !== null && n > 0) found.add(n);
  }
  return found.size === 1 ? [...found][0] : null;
}

/* a line as a name: no hashtags, no emoji, no separators left hanging at its ends, and no price written in it when the
   caption's price is clear, with the words around it (PRICE_AROUND: «فستان السعر 25 دينار» is «فستان»; `price`; two
   prices, "was 20 JD now 15 JD", stay in the name, as no price is taken) */
function nameOf(line: string, price: boolean): string {
  let t = plain(line).replace(HASHTAG, "$1").replace(EMOJI, " ");
  if (price) {
    t = t.replace(PRICE, PRICE_MARK);
    t = t.replace(PRICE_AROUND, " ");
  }
  t = t.replace(/\s+/g, " ").replace(/^[\s\-–—|:：•·*.,،/]+|[\s\-–—|:：•·*,،/]+$/gu, "");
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
