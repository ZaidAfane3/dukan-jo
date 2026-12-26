/* One way to write an amount of money everywhere in Bastah: the store (cards, product page, cart, checkout), the
   merchant's pages (products, orders, home, reports, invoices, setup), the bell and the emails. JOD has 1000 fils to the
   dinar, so amounts are kept to 3 decimals (records.ts money, safeOrder.ts priceCart) and shown the same way: each amount
   on its own, a whole one without decimals ("22"), one that ends on tens of fils with two ("18.50", never "18.5"), and
   any other with all three ("14.475", never cut to "14.48"). Diwan writes them the same way.
   The merchant's own pages (products, orders, home, reports, invoice preview, coupons, abandoned carts, the bell) give
   every amount at least two decimals, as a price list or an account book does: "22.00", "18.50", and "14.475" still
   with its three (MERCHANT_MONEY, merchantMoney). The store, the cart, the checkout and the emails stay as above.
   Latin digits in both languages, with the thousands comma ("1,250.50"). No React and no browser APIs: the server's
   emails use it too. */

/** How an amount is written. fixed: never without decimals (a whole amount "22.00"), for the merchant's own pages; fils:
    always all three ("22.000"), for the delivery speeds' prices */
export type MoneyStyle = { fixed?: boolean; fils?: boolean };
/** Said under a money box holding more than records.ts MAX_MONEY, which nothing can be saved with */
export const amountTooBig = { en: "Enter an amount up to 1,000,000 JOD.", ar: "أدخل مبلغًا لا يزيد عن 1,000,000 دينار." };
/** The merchant's own pages' way: "22.00", "18.50", "14.475" */
export const MERCHANT_MONEY: MoneyStyle = { fixed: true };

/** An amount of JOD rounded to the fils by one rule everywhere (the cart in the browser, the server's order pricing,
    the reports): half a fils goes up (0.5025 -> 0.503, 0.9995 -> 1.000), and a negative amount mirrors it. A plain
    Math.round(n * 1000) / 1000 does not keep that rule: most halves are not exact in binary, so 0.5025 * 1000 comes out
    as 502.49999999999994 and goes down while 0.1665 goes up. The product by 1000 is first cut to 12 significant digits
    (15 for amounts over a million fils), which drops that binary noise and nothing a real amount has, then rounded. */
export function roundFils(n: number): number {
  if (!Number.isFinite(n)) return n;
  /* already whole fils (nearly every amount the reports add up, tens of thousands at a time): the text below is slow, and
     would give the same number back */
  const near = Math.round(n * 1000);
  if (near !== 0 && Math.abs(near) < 1e14 && near / 1000 === n) return n;
  const f = Math.abs(n) * 1000;
  const whole = Math.round(Number(f.toPrecision(f < 1e9 ? 12 : 15)));
  return whole === 0 ? 0 : (Math.sign(n) * whole) / 1000;
}

/** `percent` % of an amount of JOD, to the fils, half a fils going up (roundFils' rule): 50% of 1.005 is 0.503, 50% of
    0.333 is 0.167, 10% of 9.995 is 1.000. Worked out in whole numbers (the amount in fils times the percent in
    thousandths, both whole since money has at most 3 decimals) so no binary fraction can tip a half either way. Coupons
    in the cart and on the server (records.ts checkCoupon) use it. 0 for a negative or empty amount or percent. */
export function percentOf(amount: number, percent: number): number {
  if (!(amount > 0) || !(percent > 0)) return 0;
  const fils = Math.round(roundFils(amount) * 1000);
  const p = fils * Math.round(percent * 1000); /* amount x percent, in hundred-thousandths of a fils */
  if (!Number.isSafeInteger(p)) return roundFils((amount * percent) / 100);
  return (Math.floor(p / 100_000) + (p % 100_000 >= 50_000 ? 1 : 0)) / 1000;
}

/** How many decimals an amount shows: 0 when whole (2 with `fixed`), 2 when it ends on tens of fils, otherwise 3 */
export function moneyDecimals(n: number, style: MoneyStyle = {}): 0 | 2 | 3 {
  if (style.fils) return 3;
  const fils = Math.round(Math.abs(roundFils(Number.isFinite(n) ? n : 0)) * 1000) % 1000;
  return fils % 10 !== 0 ? 3 : fils === 0 && !style.fixed ? 0 : 2;
}

/** An amount of JOD as it is written, without the currency's word: "22", "18.50", "14.475", "1,250.50" (with `fixed`:
    "22.00", "18.50", "14.475", "1,250.50") */
export function moneyText(n: number, style: MoneyStyle = {}): string {
  const v = Number.isFinite(n) ? roundFils(n) : 0;
  const d = moneyDecimals(v, style);
  return v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}

/* ---------- the currency beside it ---------- */

/** The currency's word: "JOD" / «د.أ» */
export const currencyWord = (lang: "ar" | "en"): string => (lang === "ar" ? "د.أ" : "JOD");

/** An amount with its currency as text, everywhere the number first and then the currency (owner, 23 Dec 2026):
    "22 JOD", «18.50 د.أ»; `fixed`: "22.00 JOD". Drawn on a page, with looks of its own: Jod.tsx. `within`: the language
    of the text it goes in when that can be another (a store's prices have a language of their own): the amount then
    keeps its order there. An amount taken off keeps its minus in front in Arabic too (Unicode isolate marks for both). */
export function jodText(n: number, lang: "ar" | "en", { within = lang, ...style }: MoneyStyle & { within?: "ar" | "en" } = {}): string {
  const num = moneyText(n, style);
  const said = `${lang === "ar" && num.startsWith("-") ? `\u2066${num}\u2069` : num} ${currencyWord(lang)}`;
  return within === lang ? said : `${lang === "ar" ? "\u2067" : "\u2066"}${said}\u2069`;
}

/** An amount as the merchant's own pages write it: "22.00", "18.50", "14.475" */
export const merchantMoney = (n: number) => moneyText(n, MERCHANT_MONEY);

/** A rate as people read it, from hundredths of a percent: "16", "2.5" (Latin digits) */
export const rateText = (rateBp: number): string => String(Math.round(rateBp) / 100);

/** An amount as it is kept and handed to other programs (a notice's payload, a payment's log, a page's product data):
    a plain number with its fils, "12.500", no commas and no currency. Never shown to anyone as it is. */
export const keptMoney = (n: number): string => roundFils(n).toFixed(3);
