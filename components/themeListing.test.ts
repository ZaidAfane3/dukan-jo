/* A Diwan theme's id never takes one the code already reads as its own (review of PR #47, 19 Dec 2026): "bastah" is the
   default design (themes.ts findTheme), so a theme with it opened as the free default and could not be bought. */
import { describe, expect, it } from "vitest";
import { cleanBi, cleanBiList, cleanPrice, CODE_THEME_IDS, LISTING_LIMITS, listingProblem, listingProblemText, orderWith, themeIdOk } from "./themeListing";

/* a listing's words are refused over their limit, never cut (review of PR #52, 23 Dec 2026: 8 tags said "Saved" and 6
   were kept) */
describe("listingProblem", () => {
  const L = LISTING_LIMITS;
  const both = (n: number) => ({ en: "a".repeat(n), ar: "ب".repeat(n) });
  const lines = (n: number, len = 3) => Array.from({ length: n }, () => both(len));

  it("lets through what is kept whole, spaces and empty lines not counted", () => {
    const full = { name: both(L.name), tagline: both(L.tagline), about: both(L.about), features: lines(L.features, L.feature), tags: lines(L.tags, L.tag), demo: { name: both(L.name), about: both(L.tagline) } };
    expect(listingProblem(full)).toBeNull();
    expect(cleanBi(full.about, L.about, true)).toEqual(full.about);
    expect(cleanBiList(full.features, L.features, L.feature)).toHaveLength(L.features);
    expect(listingProblem({ name: { en: `  ${"a".repeat(L.name)}  `, ar: "" }, tags: [...lines(L.tags), { en: " ", ar: "" }] })).toBeNull();
    for (const v of [{}, { name: null, features: null, demo: null }, { name: 5, tags: "x", demo: "x" }]) expect(listingProblem(v)).toBeNull();
  });
  it("names the field, the language and the limit", () => {
    expect(listingProblem({ name: { en: "ok", ar: "ب".repeat(L.name + 1) } })).toEqual({ field: "name", why: "long", lang: "ar", max: L.name });
    expect(listingProblem({ tagline: both(L.tagline + 1) })).toEqual({ field: "tagline", why: "long", lang: "en", max: L.tagline });
    expect(listingProblem({ about: { en: `${"a".repeat(L.about)}\nb`, ar: "" } })).toEqual({ field: "about", why: "long", lang: "en", max: L.about });
    expect(listingProblem({ features: [...lines(1), { en: "", ar: "ب".repeat(L.feature + 1) }] })).toEqual({ field: "features", why: "long", lang: "ar", max: L.feature });
    expect(listingProblem({ features: lines(L.features + 1) })).toEqual({ field: "features", why: "many", count: L.features + 1, max: L.features });
    expect(listingProblem({ tags: lines(8) })).toEqual({ field: "tags", why: "many", count: 8, max: L.tags });
    expect(listingProblem({ demo: { name: both(L.name + 1) } })).toMatchObject({ field: "demoName", why: "long" });
    expect(listingProblem({ demo: { about: both(L.tagline + 1) } })).toMatchObject({ field: "demoAbout", why: "long" });
  });
  it("says it with the limit in both languages", () => {
    const tags = listingProblem({ tags: lines(8) })!;
    expect(listingProblemText(tags, "en")).toBe("Tags: up to 6 lines, and there are 8 now. Nothing was saved.");
    expect(listingProblemText(tags, "ar")).toBe("الوسوم: الحد الأقصى 6 أسطر، وعددها الآن 8. لم يُحفظ شيء.");
    const about = listingProblem({ about: both(L.about + 1) })!;
    expect(listingProblemText(about, "en")).toBe("About it (English): it is too long, up to 1,200 characters. Nothing was saved.");
    expect(listingProblemText(about, "ar")).toBe("عنه (بالإنجليزية): النص أطول من المسموح، والحد الأقصى 1,200 حرف. لم يُحفظ شيء.");
  });
});

describe("cleanPrice", () => {
  it("reads a typed price as every amount box does, and refuses what is not one", () => {
    expect(["12,5", "١٢٫٥", "12.5", "5.", "0", "12.3456", "1,000"].map(cleanPrice)).toEqual([12.5, 12.5, 12.5, 5, 0, 12.346, 1]);
    expect([12.5, 0].map(cleanPrice)).toEqual([12.5, 0]);
    expect(["", " ", ".", "-5", "abc", "1e2", "0x10", "1000.5", -1, NaN, null, undefined].map(cleanPrice)).toEqual(Array(12).fill(null));
  });
});

describe("themeIdOk", () => {
  it("refuses the code's themes and the default's other name", () => {
    for (const id of [...CODE_THEME_IDS, "bastah"]) expect(themeIdOk(id)).toBe(false);
  });
  it("takes a new name, and the next free one after bastah", () => {
    expect(themeIdOk("noir-blanc")).toBe(true);
    expect(themeIdOk("bastah-2")).toBe(true);
  });
  it("refuses saved designs' ids and bad shapes", () => {
    expect(themeIdOk("mine-1")).toBe(false);
    expect(themeIdOk("Bad Id")).toBe(false);
    expect(themeIdOk(3)).toBe(false);
  });
});

describe("orderWith", () => {
  const rows = [{ id: "a", featured: false }, { id: "b", featured: true }, { id: "c", featured: false }, { id: "d", featured: true }, { id: "e", featured: false }];
  it("keeps the order when nothing moved", () => {
    expect(orderWith(rows, ["b", "d"], ["a", "c", "e"])).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("trades places only among featured themes, or only among the others", () => {
    expect(orderWith(rows, ["d", "b"], ["a", "c", "e"])).toEqual(["a", "d", "c", "b", "e"]);
    expect(orderWith(rows, ["b", "d"], ["e", "a", "c"])).toEqual(["e", "b", "a", "d", "c"]);
  });
});
