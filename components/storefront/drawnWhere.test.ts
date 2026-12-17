import { describe, expect, it } from "vitest";
import { coverUnderHeader, defaultConfig, drawnWhere, newNewsletter, type SectionConfig, type StorefrontConfig } from "./config";
import { partUnseen } from "./sections";

/* where a home block is drawn (in its place, inside the footer, or only as the welcome pop-up): the one answer the store's
   drawing, its "first block", its empty-block measuring and every link to a block (header, side menu, footer, bar,
   dropdowns, the designer's notes) share */
const signup = (extra: Record<string, unknown>): SectionConfig => {
  const s = newNewsletter("n1");
  return { ...s, settings: { ...s.settings, ...extra } } as SectionConfig;
};
const data = { products: [], categories: [], catList: [], isDemo: false, ratings: undefined };
const sells = { delivers: true, pickup: false, pays: [] } as unknown as Parameters<typeof partUnseen>[3];

describe("drawnWhere", () => {
  it("a sign-up inside the footer is drawn in the footer, a welcome one only as the pop-up", () => {
    expect(drawnWhere(signup({}))).toBe("home");
    expect(drawnWhere(signup({ inFooter: true }))).toBe("footer");
    expect(drawnWhere(signup({ welcome: true }))).toBe("popup");
    expect(drawnWhere(signup({ welcome: true, inFooter: true }))).toBe("popup");
  });
});

describe("partUnseen (a link to the block leads nowhere for customers)", () => {
  it("a footer sign-up is seen (a link to it goes to the footer); a pop-up or a switched-off one is not", () => {
    expect(partUnseen(signup({ inFooter: true }), data, "en", sells, "")).toBe(false);
    expect(partUnseen(signup({}), data, "en", sells, "")).toBe(false);
    expect(partUnseen(signup({ welcome: true }), data, "en", sells, "")).toBe(true);
    expect(partUnseen({ ...signup({}), visible: false }, data, "en", sells, "")).toBe(true);
  });
});

describe("coverUnderHeader", () => {
  it("a footer sign-up or pop-up first in the list is not the page's first block", () => {
    const base = defaultConfig as StorefrontConfig;
    const hero = base.sections.find((s) => s.type === "hero");
    expect(hero).toBeTruthy();
    if (!hero) return;
    const cfg = { ...base, nav: { ...base.nav, style: "links" }, sections: [signup({ inFooter: true }), { ...hero, settings: { ...hero.settings, fullWidth: true, layout: "banner" } }] } as StorefrontConfig;
    expect(coverUnderHeader(cfg, false)).toBe(true);
    expect(coverUnderHeader({ ...cfg, sections: [cfg.sections[1], signup({})].reverse() } as StorefrontConfig, false)).toBe(false);
  });
});
