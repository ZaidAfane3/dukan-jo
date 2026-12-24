/* One way to read a typed amount, everywhere (digits.ts plainAmount, records.ts typedMoney / typedCount): a comma was
   dropped, so "12,5" was saved as 125. Pasted and typed key by key, in the boxes and in the routes that take text. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cleanItemFields } from "@/app/api/diwan/marketplace/shape";
import { jodOf } from "@/server/shopActions";
import { plainAmount } from "./digits";
import { cleanSetting } from "./diwan/platformSettings";
import { manualFeeOk } from "./store/manualOrder";
import { typedCount, typedMoney } from "./records";
import { priceHint } from "./storefront/ShopFilters";

/* what the box holds after each key: it filters its own text again every time */
const keys = (text: string, box: (v: string) => string = typedMoney) => [...text].reduce((v, k) => box(v + k), "");

describe("a typed amount", () => {
  const cases: [string, string][] = [
    ["12,5", "12.5"], ["12،5", "12.5"], ["١٢،٥", "12.5"], ["١٢٫٥", "12.5"], ["12.5", "12.5"], ["0,250", "0.250"], ["1,250", "1.250"], [",5", ".5"],
    ["1,250.50", "1250.50"], ["1،250.50", "1250.50"], ["١٬٢٥٠٫٥٠", "1250.50"], ["1,250,000", "1250000"], ["١،٢٥٠،٠٠٠", "1250000"], ["100,000.125", "100000.125"],
    ["12,5,", "12.5"], ["12,,5", "12.5"], ["0.250.5", "0.250"],
  ];
  it.each(cases)("%s is %s, typed key by key", (text, want) => expect(keys(text)).toBe(want));
  it.each(cases.filter(([t]) => t !== "12,5," && t !== "12,,5"))("%s is %s, pasted", (text, want) => expect(typedMoney(text)).toBe(want));
  it("the comma shows as the decimal mark at once, and the box's own text reads the same again", () => {
    expect(typedMoney("12,")).toBe("12.");
    for (const [t] of cases) expect(typedMoney(typedMoney(t)), t).toBe(typedMoney(t));
  });
  it("a pasted amount with its currency, and one written the European way", () => {
    expect(typedMoney("12,5 د.أ")).toBe("12.5");
    expect(typedMoney("د.أ 12.5")).toBe("12.5");
    expect(typedMoney("JOD 1,250.50")).toBe("1250.50");
    expect(typedMoney("1.250,50")).toBe("1250.50");
  });
  it("a whole-number box: thousands stay, decimals go", () => {
    for (const [t, want] of [["1,000", "1000"], ["1،000", "1000"], ["١٬٠٠٠", "1000"], ["1,000,000", "1000000"], ["12,5", "12"], ["12.5", "12"], ["1,000.5", "1000"]]) expect(typedCount(t), t).toBe(want);
    expect(keys("1,000", typedCount)).toBe("1000");
  });
});

/* the store page's price filter: its hints, typed back as they are shown */
describe("the price filter's hints", () => {
  it("read back as the amount shown, typed key by key or pasted", () => {
    const h = priceHint({ lo: 1200.5, hi: 1249999.5 });
    for (const [text, n] of [[h.from, 1200], [h.to, 1250000]] as const) for (const v of [keys(text), typedMoney(text)]) expect(Number(plainAmount(v)), text).toBe(n);
  });
});

describe("an amount sent as text", () => {
  it("is read as the boxes read it, and refused when it is not one", () => {
    expect(["12,5", "١٢٫٥", "1,250.50", "1,000,000", "12.5"].map(jodOf)).toEqual(["12.5", "12.5", "1250.50", "1000000", "12.5"]);
    expect(["", "-5", "abc", "12 JOD", "1e3", "1.2.3", "5,"].map(jodOf)).toEqual(Array(7).fill(null));
    expect(plainAmount("-12,5")).toBe("-12.5");
    expect(cleanItemFields({ name: "Theme", price: "12,5", version: "1.0" })?.price).toBe(12.5);
    expect(cleanItemFields({ name: "Theme", price: 12.5, version: "1.0" })?.price).toBe(12.5);
    expect(cleanItemFields({ name: "Theme", version: "1.0" })).toBeNull();
    expect(manualFeeOk("2,5")).toBe(true);
    expect(manualFeeOk("1,250.50")).toBe(false);
  });
  it("Bastah Ship's price", () => {
    const ship = { price: "2,5", cities: [{ en: "Amman", ar: "عمّان" }], features: [], policy: {} };
    const was = cleanSetting("dukkan_ship", { ...ship, price: "2.5" });
    expect(cleanSetting("dukkan_ship", ship)).toEqual(was);
  });
});

describe("every amount box", () => {
  it("uses typedMoney, and has no maxLength to cut a pasted amount", () => {
    const files = ["components", "app"].flatMap((d) => readdirSync(d, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx")).map((f) => path.join(d, f)));
    const bad: string[] = [];
    let seen = 0;
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/<input\b(?:(?!\/>)[\s\S])*?inputMode=(?:"decimal"|\{[^}]*"decimal")[\s\S]*?\/>/g)) {
        seen++;
        /* the VAT rates box is a list with commas between its rates */
        if (m[0].includes('id="sales-tax-rates"')) continue;
        /* Products names typedMoney `digits` */
        if (!/typedMoney\(/.test(m[0]) && !(f.endsWith("Products.tsx") && /digits\(e\.target/.test(m[0]))) bad.push(`${f}: ${m[0].slice(0, 90)}`);
        else if (/maxLength/.test(m[0])) bad.push(`${f}: maxLength ${m[0].slice(0, 90)}`);
      }
    }
    expect(seen).toBeGreaterThan(18);
    expect(bad).toEqual([]);
  });
});
