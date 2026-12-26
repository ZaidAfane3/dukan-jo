/* A promo banner's title: whole words inside its panel (or the banner), at most the size he chose */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultConfig, newBanner, type SectionConfig } from "./config";
import { renderSection, type Ctx } from "./sections";
import { fitTitle, longestWord } from "./titleFit";

/* the size in px the browser works out, on a banner this wide */
const at = (css: string, width: number) =>
  new Function(`const min=Math.min,max=Math.max;return ${css.replace(/([\d.]+)cqi/g, (_, n) => String((+n * width) / 100)).replace(/([\d.]+)rem/g, (_, n) => String(+n * 16)).replace(/([\d.]+)px/g, "$1")}`)() as number;
const WORDS = ["Sportswear", "Accessories", "الإكسسوارات", "مستحضرات التجميل", "New arrivals"];

describe("the size of a banner's title", () => {
  it("its longest word fits in the panel, whatever the banner's width", () => {
    for (const t of WORDS)
      for (const w of [328, 358, 440, 704, 960, 1216]) expect(at(fitTitle(84, 10, t, "panel"), w) * longestWord(t)).toBeLessThanOrEqual(Math.min(0.8 * w, 384) - 64 + 0.5);
  });
  it("across the banner when it has no panel, and never above the size he chose", () => {
    expect(at(fitTitle(84, 13, "Internationalization", "banner"), 328) * longestWord("Internationalization")).toBeLessThanOrEqual(328 - 48 + 0.5);
    expect(at(fitTitle(20, 10, "Sportswear", "panel"), 1216)).toBe(20);
    expect(at(fitTitle(84, 10, "Hi", "panel"), 1216)).toBe(84);
  });
  it("the longest word counts, its marks do not, and Lemonada is wider", () => {
    expect(longestWord("New arrivals")).toBe(longestWord("arrivals"));
    expect(longestWord("مُحَمَّد")).toBe(longestWord("محمد"));
    expect(longestWord("Oud", "var(--font-lemonada)")).toBeGreaterThan(longestWord("Oud"));
    expect(longestWord("")).toBe(0);
  });
});

it("a banner's panel sizes its title by the panel, in both languages, on a phone and a computer", () => {
  const s = { id: "b", type: "banners", visible: true, settings: { items: [{ ...newBanner(), image: "/1.jpg", title: { en: "Sportswear", ar: "الإكسسوارات" }, panel: "light", position: "top-end" }] } } as unknown as SectionConfig;
  for (const lang of ["ar", "en"] as const)
    for (const compact of [true, false]) {
      const ctx = { lang, compact, interactive: true, sells: { pays: ["cash"], delivers: true, returns: 1 }, shop: "products", data: { products: [], categories: [], catList: [], color: "#ae72ff", isDemo: false }, config: defaultConfig } as unknown as Ctx;
      const html = renderToStaticMarkup(<>{renderSection(s, ctx)}</>);
      expect(html).toMatch(/<h3[^>]*font-size:min\(\d+px, [\d.]+cqi, max\(14px, \(min\(80cqi, 24rem\) - 4rem\) \/ [\d.]+\)\)/);
      expect(html).toContain("grid-cols-[minmax(0,1fr)]");
    }
});
