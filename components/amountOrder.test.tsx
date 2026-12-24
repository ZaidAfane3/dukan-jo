/* Amounts and weights on an Arabic page read number first, then the currency, each under its own heading (24 Dec 2026);
   the money boxes are as tall as the boxes beside them, and a discount's status has room for its words */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InvoiceSheet, sampleSheet } from "./InvoiceSheet";
import { defaultInvoice } from "./ordersContent";

const file = (name: string) => readFileSync(path.join(__dirname, name), "utf8");
const store = { name: "S", logo: {} as never, color: "#000", url: "" };
const sheet = (lang: "ar" | "en") => renderToStaticMarkup(createElement(InvoiceSheet, { s: { ...defaultInvoice, summary: true, invoiceLang: lang }, data: { ...sampleSheet(lang), discount: 1 }, marks: false, store }));

describe("the A4 invoice", () => {
  it("the line total's cell follows the sheet's direction, so it ends where its heading ends", () => {
    for (const lang of ["ar", "en"] as const) {
      const html = sheet(lang);
      expect(html.match(/<span class="text-end">/g)).toHaveLength(3); /* the heading and the sample's two lines */
      expect(html).not.toMatch(/<span class="text-end" dir=/);
    }
  });
  it("the fee's plus is in the number's own piece, as the discount's minus is", () => {
    for (const [lang, dir, cur] of [["ar", "rtl", "د.أ"], ["en", "ltr", "JOD"]] as const) {
      const html = sheet(lang);
      expect(html).toContain(`<span dir="${dir}"><bdi dir="ltr">+2.50</bdi> <span>${cur}</span></span>`);
      expect(html).toContain(`<span dir="${dir}"><bdi dir="ltr">-1.00</bdi> <span>${cur}</span></span>`);
    }
  });
  it("the weight takes the direction of its own unit", () => {
    expect(sheet("ar")).toContain("<bdi>0.4 كجم</bdi>");
    expect(sheet("en")).toContain("<bdi>0.4 kg</bdi>");
  });
});

it("the reports' rows never force an Arabic amount or count left to right", () => {
  for (const name of ["reportCards.tsx", "ReportSections.tsx"]) {
    const rows = file(name).match(/<(?:b|span)[^>]*>\{(?:r|row)\.shown\b/g) ?? [];
    expect([name, rows.length]).toEqual([name, 1]);
    expect(rows[0]).not.toContain("dir=");
  }
});

it("a box with the currency in it keeps the other boxes' height: only its sides are set", () => {
  const rules = file("products.css").match(/^.*\.pp-suf \.pp-field \{[^}]*\}/gm) ?? [];
  expect(rules).toHaveLength(2);
  for (const r of rules) expect(r).not.toMatch(/padding(?:-block|-top|-bottom)?:/);
});

it("the discounts list goes to its phone columns as one, and the status column never gets narrower than its longest word", () => {
  const src = file("DiscountsPage.tsx");
  const grid = /const grid = "([^"]+)"/.exec(src)?.[1] ?? "";
  expect(grid).toContain("minmax(5.75rem,.8fr)");
  expect(grid).toContain("max-[600px]:grid-cols-[minmax(0,1fr)_5.75rem_");
  expect(src).toContain('const wide = "max-[600px]:hidden"');
  expect(src).toContain("hidden text-[11.5px] max-[600px]:block");
});

it("a discount's code and its uses stand under their headings in Arabic", () => {
  const src = file("DiscountsPage.tsx");
  expect(src).toMatch(/block truncate text-sm font-semibold \$\{c\.method === "auto" \? "" : "rtl:text-right"\}/);
  expect(src).toMatch(/<span className="text-\[13px\] font-semibold">\s*<bdi dir="ltr">\s*\{c\.used\}/);
});
