/* Diwan's objection card: "Bastah's count" (base × rate = commission) is written to the fils with Diwan's money writer
   (ui.tsx useFmt jod), the same as the card's "Paid" line and every other Bastah screen; toFixed(2) wrote 0.362 as 0.36 */
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PageLangContext, PrefsProvider } from "@/components/Prefs";
import { commissionOf } from "@/components/commission";
import { BastahCount } from "./ShopCommission";

const shown = (base: string, bp: number, fee: string, lang: "en" | "ar" = "en") =>
  renderToStaticMarkup(createElement(PrefsProvider, null, createElement(PageLangContext.Provider, { value: lang }, createElement(BastahCount, { base, bp, fee }))))
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

describe("objection card: Bastah's count to the fils", () => {
  it("14.475 at 2.5% is 0.362, not 14.47 × 2.5% = 0.36", () => {
    expect(commissionOf(14.475, 250)).toBe(0.362);
    expect(shown("14.475", 250, "0.362")).toBe("14.475 JOD × 2.5% = 0.362 JOD");
  });

  it("49.500 at 2.5% is 1.238 (not 1.24); a fee of 1.005 stays 1.005", () => {
    expect(shown("49.500", 250, "1.238")).toBe("49.50 JOD × 2.5% = 1.238 JOD");
    expect(shown("40.200", 250, "1.005")).toBe("40.20 JOD × 2.5% = 1.005 JOD");
  });

  it("in Arabic too", () => {
    expect(shown("14.475", 250, "0.362", "ar")).toContain("0.362");
  });
});
