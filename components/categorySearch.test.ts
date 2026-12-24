/* A product keeps one name of its category while the page may show the other (categories.ts shownCategory): every search of
   products finds it by both (review of PR #52, 23 Dec 2026). And a theme deleted in another tab is not "renamed". */
import { beforeEach, describe, expect, it } from "vitest";
import { productIndex } from "./GlobalSearch";
import { categorySearchNames, type CategoryItem } from "./storefront/categories";
import { searchIndex, searchProducts } from "./storefront/search";
import type { StoreProduct } from "./storefront/useStoreData";
import { reload } from "./store/memory";
import { loadThemeState, renameTheme } from "./themes";

const list: CategoryItem[] = [{ id: "c1", ar: "أحذية", en: "Shoes" }, { id: "c2", ar: "", en: "Bags" }];

describe("a category is found by either of its names", () => {
  it("gives both names once, and leaves an unknown name as it is", () => {
    expect(categorySearchNames(["أحذية"], list)).toEqual(["أحذية", "Shoes"]);
    expect(categorySearchNames(["shoes", "Bags", "Hats"], list)).toEqual(["shoes", "أحذية", "Shoes", "Bags", "Hats"]);
    expect(categorySearchNames([], list)).toEqual([]);
  });
  it("the dashboard's search", () => {
    const [p] = productIndex([{ id: 1, name: "Runner", categories: ["أحذية"], category: "أحذية" }], list);
    expect(p.hay).toContain("shoes");
    expect(p.hay).toContain("احذيه");
  });
  it("the store's search, in whichever language it shows, the category's products first", () => {
    const p = (id: number, name: string, category: string) => ({ id, name, category }) as unknown as StoreProduct;
    const goods = [p(1, "Shoes polish", "Bags"), p(2, "Runner", "أحذية")];
    expect(searchProducts(searchIndex(goods, list), "shoes").map((x) => x.id)).toEqual([2, 1]);
    expect(searchProducts(searchIndex(goods, list), "احذية").map((x) => x.id)).toEqual([2]);
    expect(searchProducts(searchIndex(goods), "shoes").map((x) => x.id)).toEqual([1]);
  });
});

describe("renaming a theme", () => {
  beforeEach(async () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage;
    Object.assign(globalThis, { localStorage: store, sessionStorage: store, document: Object.assign(new EventTarget(), { visibilityState: "visible" }), window: Object.assign(new EventTarget(), { localStorage: store, sessionStorage: store, location: new URL("https://x.test/themes") }) });
    await reload(["themes"]);
  });
  it("one deleted meanwhile keeps no name; a free one still takes his", async () => {
    expect(await renameTheme("mine-gone", "Winter")).toMatchObject({ result: "changed" });
    expect(JSON.stringify(loadThemeState().names)).not.toContain("Winter");
    await renameTheme("dukkan", "Mine");
    expect(JSON.stringify(loadThemeState().names)).toContain("Mine");
  });
});
