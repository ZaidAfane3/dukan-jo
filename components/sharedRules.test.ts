/* The rules every page, email, file and query shares are written once (root cause 3, Dec 2026): money, numbers, dates and
   times, languages, order words, what counts as a sale, and the longest texts. The first half reads the code and fails
   when one is written again by hand; the second half checks what the shared ones answer.
   A new exception goes in the list of its rule with the reason. */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { spanText } from "./arCount";
import { dateText } from "./jordanTime";
import { langOr, textIn } from "./langs";
import { currencyWord, jodText, keptMoney, moneyText, roundFils } from "./moneyText";
import { howPaid, merchantStatuses, statusWord } from "./orderWords";

const files = ["components", "app", "server"]
  .flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).map((f) => `${d}/${f.replace(/\\/g, "/")}`))
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
/* the code without its comments (kept as blank lines, so the line numbers stay) */
const code = new Map(files.map((f) => [f, readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).replace(/^\s*\/\/.*$/gm, "")]));
/** Every line that matches, outside the files allowed to (`except`: file -> why) */
const found = (what: RegExp, except: Record<string, string> = {}): string[] =>
  files.flatMap((f) => (except[f] ? [] : code.get(f)!.split("\n").flatMap((l, i) => (what.test(l) ? [`${f}:${i + 1} ${l.trim().slice(0, 140)}`] : []))));

describe("written once", () => {
  it("reads the code", () => expect(files.length).toBeGreaterThan(300));

  it("numbers and dates are formatted by moneyText.ts, arCount.ts and jordanTime.ts only", () => {
    expect(
      found(/\bIntl\.|\.toLocale(String|DateString|TimeString)\(|getTimezoneOffset|["'`]ar-(EG|JO|SA)/, {
        "components/moneyText.ts": "amounts",
        "components/arCount.ts": "plain numbers",
        "components/jordanTime.ts": "dates and times",
      }),
    ).toEqual([]);
  });

  it("the time zone is Jordan's, from jordanTime.ts (server/jordanSql.ts in a query)", () => {
    expect(found(/Asia\/Amman/, { "components/jordanTime.ts": "its home" })).toEqual([]);
    expect(found(/\.(get|set)(Hours|Minutes|Date|Day|Month|FullYear)\(/, { "components/dash/DatePicker.tsx": "its grid's own days, made and read in the same zone, never a moment" })).toEqual([]);
  });

  it("an amount is written by jodText or Jod: the number first, then the currency", () => {
    /* the currency before a number, in either language */
    expect(found(/(JOD|د\.أ)[\s\u00a0]*(\$\{|\{\w*(money|total|price|amount)|[0-9])/i, { "components/instagramCaption.ts": "reads prices people typed" })).toEqual([]);
    /* a number made with its currency by hand. A limit in a sentence ("a price from 0 to 100 JOD") is no amount of money */
    expect(found(/\$\{(?!LIMITS\.|n\}|max\}|LISTING_LIMITS\.)[^}]*\} ?(JOD|د\.أ)/)).toEqual([]);
    /* an amount in a left-to-right box: the Arabic one turns around, the currency first */
    expect(found(/dir="ltr"[^>]*>\s*\{\w*(jod|priceText|jodText)\w*\(/i)).toEqual([]);
    /* the word alone, beside a number drawn next to it */
    expect(found(/>\s*(JOD|د\.أ)\s*</)).toEqual([]);
  });

  it("fils are rounded by roundFils, and kept amounts written by keptMoney", () => {
    expect(
      found(/\* ?1_?000\) ?\/ ?1_?000/, {
        "components/moneyText.ts": "its home",
        "components/safeDesign.ts": "a picture's zoom and place",
        "components/storefront/MoveTools.tsx": "a sticker's scale",
      }),
    ).toEqual([]);
    expect(found(/(total|price|amount|sales|fee|pays|sum)\w*\)?\.toFixed\(/i)).toEqual([]);
  });

  it("the language is read by langs.ts", () => {
    expect(found(/=== "en" \? "en" : "ar"|=== "ar" \? "ar" : "en"/, { "components/langs.ts": "its home", "components/demoSandbox.ts": "the tour's stand-in storage, read before anything else runs" })).toEqual([]);
  });

  it("order words come from orderWords.ts", () => {
    /* a list of status words made again: two of them given beside their keys on one line */
    expect(found(/\bprocessing: ?["[{(].*\bdelivered: ?["[{(]/, { "components/orderWords.ts": "its home", "components/orderNoticeRules.ts": "names steps, no words" })).toEqual([]);
    expect(found(/(cash|cod): ?["'][^"']*(Cash on|عند الاستلام).*cliq: ?["']/i, { "components/orderWords.ts": "its home", "components/storefront/promises.ts": "the end of the sentence «ادفع ...», one way to pay only" })).toEqual([]);
  });

  it("a name in the other language stays on its line's side (.cut-end), whatever its first letter", () => {
    expect(found(/dir="auto"[^>]*className="(block truncate|nm)\b/)).toEqual([]);
  });

  it("a query asks orderSql.ts whether an order counts or is a sale", () => {
    expect(found(/payment_method (NOT )?IN \('card', ?'cliq'\)|payment_status (<>|=) 'paid' (AND|OR)/, { "server/orderSql.ts": "its home" })).toEqual([]);
  });

  /* the store designer's panels */
  const DESIGNER_FORMS = ["panelParts", "elementForm", "coverForms", "productForms", "sectionForms", "headerForms", "footerForms", "linkForms", "identityForms", "pageWordForms"].map((n) => `components/designer/${n}.tsx`);

  it("a form's longest text is the limit its save uses, never a number of its own", () => {
    /* one digit: a box for a number of days, hours or codes; a designer text's limit stands beside its counter (below) */
    expect(
      found(/maxLength=\{?"?[0-9]{2,}/, {
        ...Object.fromEntries(DESIGNER_FORMS.map((f) => [f, "each beside its CharCount; the save keeps more (safeDesign.ts)"])),
        "components/designer/PageEditor.tsx": "the save keeps more (safeDesign.ts)",
        "components/designer/PageLink.tsx": "the save keeps more (safeDesign.ts)",
        "components/YourStore.tsx": "a link as it is typed: cleaned and cut to a link's length after",
        "components/storefront/ReturnRequest.tsx": "an order number",
        "app/diwan/(console)/pages/page.tsx": "a page's address, checked whole by its rule",
        "app/diwan/(console)/settings/page.tsx": "a list of percentages, checked one by one",
        "app/diwan/login/LoginForm.tsx": "the set-up key",
        "components/diwan/MediaTakedown.tsx": "a file's address, only looked up",
      }),
    ).toEqual([]);
    /* the designer: a text's counter shows the same limit as its box */
    const panels = DESIGNER_FORMS.map((f) => code.get(f)).join("\n");
    const pairs = [...panels.matchAll(/maxLength=\{([\w.]+)\}(?:(?!maxLength=)[\s\S]){0,900}?<CharCount [^\n]*? max=\{([\w.]+)\}/g)];
    expect(pairs.length).toBeGreaterThan(25);
    expect(pairs.filter((p) => p[1] !== p[2]).map((p) => p[0].slice(-160))).toEqual([]);
  });
});

describe("what they answer", () => {
  it("money: the number, then the currency, in both languages", () => {
    expect(jodText(46, "en", { fixed: true })).toBe("46.00 JOD");
    expect(jodText(46, "ar", { fixed: true })).toBe("46.00 د.أ");
    expect(jodText(1250.5, "en")).toBe("1,250.50 JOD");
    expect(jodText(14.475, "ar")).toBe("14.475 د.أ");
    expect(jodText(-5, "en")).toBe("-5 JOD");
    /* taken off: the minus stays in front of the number, which stays before the currency */
    expect(jodText(-5, "ar")).toBe("\u2066-5\u2069 د.أ");
    /* inside a text of the other language the amount keeps its own order */
    expect(jodText(46, "en", { within: "ar" })).toBe("\u206646 JOD\u2069");
    expect(jodText(46, "ar", { within: "en" })).toBe("\u206746 د.أ\u2069");
    expect([currencyWord("en"), currencyWord("ar")]).toEqual(["JOD", "د.أ"]);
    expect([moneyText(22), moneyText(22, { fixed: true }), moneyText(4, { fils: true }), keptMoney(12.5), roundFils(0.5025)]).toEqual(["22", "22.00", "4.000", "12.500", 0.503]);
  });

  it("dates: Jordan's day whatever zone the machine is in", () => {
    const zone = process.env.TZ;
    const at = Date.UTC(2026, 11, 3, 21, 30); /* 00:30 on 4 December in Jordan */
    const seen = ["UTC", "America/Los_Angeles", "Pacific/Auckland"].map((z) => {
      process.env.TZ = z;
      return [dateText(at, "en", "day"), dateText(at, "ar", "day")].join(" | ");
    });
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
    expect(new Set(seen).size).toBe(1);
    expect(seen[0]).toMatch(/\b4\b.*Dec.*\| .*4.*ديسمبر/);
  });

  it("Arabic counts agree with their noun", () => {
    expect([1, 2, 3, 11, 0].map((n) => spanText(n, "day", "ar"))).toMatchInlineSnapshot(`
      [
        "يوم",
        "يومين",
        "3 أيام",
        "11 يومًا",
        "0 يوم",
      ]
    `);
  });

  it("languages: Arabic unless English is asked for; a missing word falls back to the other language", () => {
    expect([langOr("en"), langOr("ar"), langOr("fr"), langOr(undefined)]).toEqual(["en", "ar", "ar", "ar"]);
    expect([textIn({ ar: "عود", en: "Oud" }, "en"), textIn({ ar: "عود", en: "" }, "en")]).toEqual(["Oud", "عود"]);
  });

  it("order words: a pickup order is never on its way", () => {
    expect(statusWord("shipping", "delivery", "en")).not.toBe(statusWord("shipping", "pickup", "en"));
    expect(howPaid("cash", "delivery", "en")).not.toBe(howPaid("cash", "pickup", "en"));
    for (const lang of ["ar", "en"] as const) expect(new Set(Object.values(merchantStatuses(lang)).map(String)).size).toBeGreaterThan(0);
  });
});
