/* People type numbers with whatever keyboard they have. Arabic-Indic (٠١٢٣) and
   Persian (۰۱۲۳) digits become the Latin digits the site uses everywhere. */
const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

export function latin(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(PERSIAN.indexOf(d)))
    .replace(/٫/g, ".") /* Arabic decimal separator */
    .replace(/٬/g, ""); /* Arabic thousands separator */
}

/** An amount as people write it, with its decimal mark as "." and no thousands marks ("," and «،» are the same comma):
    - one comma and no dot is the decimal mark: "12,5" is 12.5, "1,250" is 1.250;
    - commas before a dot, or more than one, are thousands: "1,250.50" is 1250.50, "1,250,000" is 1250000;
    - a second mark after "1.250" makes the first one thousands. A box shows a typed "1,250" as "1.250", so this is how
      "1,250.50" and "1,250,000" come out right typed key by key too.
    Anything else in the text stays, so whoever reads it can still refuse it. The one rule for every amount box
    (records.ts typedMoney) and every route that takes an amount as text. */
export function plainAmount(value: string): string {
  let t = latin(value).replace(/،/g, ",").trim();
  if (/^[1-9]\d{0,2}\.\d{3}[.,]/.test(t)) t = t.replace(".", "").replace(/^(\d+),$/, "$1");
  return t.includes(".") || t.indexOf(",") !== t.lastIndexOf(",") ? t.replace(/,/g, "") : t.replace(",", ".");
}

/** A 6-digit code as typed or pasted: spaces, dashes and anything else around the digits go. Its box takes no maxLength:
    the browser would cut a pasted " 123 456" before the spaces are gone. */
export const codeDigits = (value: string) => latin(value).replace(/\D/g, "").slice(0, 6);
