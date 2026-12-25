/* The product form's categories: the most a product may have, said and never dropping what he typed */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CategoryPicker, categoryOver } from "./productFields";
import { productsCopy } from "./productsContent";
import { PRODUCT_MAX } from "./records";
import { categoryOfName } from "./storefront/categories";

const ten = Array.from({ length: PRODUCT_MAX.categories }, (_, i) => `Cat ${i}`);
const list = [...ten, "Extra"].map((n, i) => categoryOfName(n, `c${i}`));

describe("a product's categories", () => {
  it("a typed one has room under the limit, or when it is already picked", () => {
    expect(categoryOver(ten.slice(1), "New", list)).toBe(false);
    expect(categoryOver(ten, "", list)).toBe(false);
    expect(categoryOver(ten, "   ", list)).toBe(false);
    expect(categoryOver(ten, "cat 3", list)).toBe(false);
  });
  it("one over the limit is caught, new or from his list", () => {
    expect(categoryOver(ten, "New", list)).toBe(true);
    expect(categoryOver(ten, "Extra", list)).toBe(true);
  });
  it("both languages say the limit, and nothing is said until it is passed", () => {
    expect(productsCopy.en.catFull(10)).toContain("Up to 10 categories for a product");
    expect(productsCopy.ar.catFull(10)).toContain("حتى 10 تصنيفات للمنتج");
    const html = renderToStaticMarkup(<CategoryPicker lang="en" value={ten} onChange={() => {}} onTyped={() => {}} products={[]} words={productsCopy.en} />);
    expect(html).not.toContain("p-category-full");
  });
});
