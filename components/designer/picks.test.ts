import { describe, expect, it } from "vitest";
import { addPick, swapShown } from "./picks";
import { sanitizeDesign } from "../safeDesign";
import { defaultConfig, GRID_CATEGORIES_MAX, GRID_PICKS_MAX, HERO_PICKS_MAX, ROW_PICKS_MAX, SECTIONS_MAX, newCollection, type SectionConfig, type StorefrontConfig } from "../storefront/config";

describe("the products he picked by hand", () => {
  it("a move changes only the two that show: a hidden one keeps its place and stays picked", () => {
    /* 9 is hidden */
    expect(swapShown([1, 9, 2, 3], [1, 2, 3], 2, -1)).toEqual([2, 9, 1, 3]);
    expect(swapShown([1, 9, 2, 3], [1, 2, 3], 1, 1)).toEqual([2, 9, 1, 3]);
    expect(swapShown([9, 1, 2], [1, 2], 2, -1)).toEqual([9, 2, 1]);
  });
  it("nowhere to go: the same list", () => {
    const ids = [1, 9, 2];
    expect(swapShown(ids, [1, 2], 1, -1)).toBe(ids);
    expect(swapShown(ids, [1, 2], 2, 1)).toBe(ids);
    expect(swapShown(ids, [1, 2], 9, 1)).toBe(ids);
  });
  it("a new pick is never the one cut off when it is saved", () => {
    expect(addPick([1, 2], [1, 2], 3, 5)).toEqual([1, 2, 3]);
    expect(addPick([8, 1, 9], [1], 3, 3)).toEqual([1, 9, 3]);
    expect(addPick([1, 2], [1, 2], 3, 2)).toEqual([1, 2]);
    expect(addPick([1, 2], [1, 2], 2, 5)).toEqual([1, 2]);
  });
});

describe("the designer stops where the saved design stops", () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
  const save = (sections: SectionConfig[]) => sanitizeDesign({ ...defaultConfig, sections } as StorefrontConfig)!.sections!;
  const of = (type: string, patch: object) => {
    const base = type === "collection" ? newCollection("x") : defaultConfig.sections.find((s) => s.type === type)!;
    return { ...base, id: "x", settings: { ...base.settings, ...patch } } as SectionConfig;
  };
  it("products and categories", () => {
    const cats = (n: number) => many(n).map((i) => `c${i}`);
    const grid = save([of("products", { productIds: many(150), categories: cats(50), tabs: [{ key: "a", label: { en: "", ar: "" }, productIds: many(150), categories: cats(50) }] })])[0].settings as { productIds: number[]; categories: string[]; tabs: { productIds: number[]; categories: string[] }[] };
    for (const g of [grid, grid.tabs[0]]) {
      expect(g.productIds).toHaveLength(GRID_PICKS_MAX);
      expect(g.categories).toHaveLength(GRID_CATEGORIES_MAX);
    }
    for (const type of ["featured", "collection"]) expect((save([of(type, { productIds: many(150) })])[0].settings as { productIds: number[] }).productIds).toHaveLength(ROW_PICKS_MAX);
    expect((save([of("hero", { cardIds: many(150) })])[0].settings as { cardIds: number[] }).cardIds).toHaveLength(HERO_PICKS_MAX);
  });
  it("the blocks of a page", () => {
    expect(save(many(80).map((i) => ({ ...of("products", {}), id: `s${i}` })))).toHaveLength(SECTIONS_MAX);
  });
});
