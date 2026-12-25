import { describe, expect, it } from "vitest";
import type { SectionConfig } from "./config";
import { categoryTiles } from "./Banners";
import { emptyForCustomers, type PartData, type Sells } from "./sections";

/* A theme's category row (settings.auto) has no pictures of its own: on a merchant's store it shows his categories, so the
   check that leaves empty blocks out must not drop it. */
const row = (auto: boolean): SectionConfig => ({ id: "types", type: "tiles", visible: true, settings: { title: { en: "Categories", ar: "الأقسام" }, items: [], columns: 4, ...(auto ? { auto: true } : {}) } });
const product = (id: number, category: string, image: string) => ({ id, name: `p${id}`, category, image, price: 5 });
const store = (products: ReturnType<typeof product>[]) => ({ products, categories: [...new Set(products.map((p) => p.category))], catList: [], isDemo: false }) as unknown as PartData;
const sells = {} as Sells;

describe("a theme's category row", () => {
  it("shows on a store with two categories that have photos", () => {
    expect(emptyForCustomers(row(true), store([product(1, "Soap", "/a.jpg"), product(2, "Oils", "/b.jpg")]), "ar", sells, "")).toBe(false);
  });
  it("stays out with one category, with no photos, and when the theme did not ask for it", () => {
    expect(emptyForCustomers(row(true), store([product(1, "Soap", "/a.jpg")]), "ar", sells, "")).toBe(true);
    expect(emptyForCustomers(row(true), store([product(1, "Soap", ""), product(2, "Oils", "")]), "ar", sells, "")).toBe(true);
    expect(emptyForCustomers(row(false), store([product(1, "Soap", "/a.jpg"), product(2, "Oils", "/b.jpg")]), "ar", sells, "")).toBe(true);
  });
  it("shows another photo where a product is in several categories", () => {
    const both = { ...product(1, "Soap", "/a.jpg"), categories: ["Soap", "Oils"] };
    const data = { ...store([both as ReturnType<typeof product>, product(2, "Oils", "/b.jpg")]), categories: ["Soap", "Oils"] };
    expect(categoryTiles(data).map((x) => x.image)).toEqual(["/a.jpg", "/b.jpg"]);
  });
});
