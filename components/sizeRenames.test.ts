/* A size the merchant renames keeps its orders, stock and baskets (review round 5, PR #52: "M" renamed to "Medium" left the
   orders waiting for M refused as out of stock). */
import { describe, expect, it } from "vitest";
import { cleanProduct } from "./records";
import { priceCart, productColours, productSizes, renamedSizes, sizeOf, stockNotBack, stockTaken, takeStock } from "./safeOrder";
import { shortText, stockLines } from "./orderStock";
import { withSizesNow } from "./storefront/basketKeys";
import type { StoreProduct } from "./storefront/useStoreData";

const shirt = (sizes: unknown[], more: object = {}) => ({ id: 5, kind: "clothing", name: "Shirt", price: 10, sale: null, images: ["/media/a"], sizes, ...more });
const row = (name: string, quantity: number, from?: string, was?: string[]) => ({ name, quantity, from, was });

describe("the names a form keeps", () => {
  it("a renamed row keeps its old names; one deleted and added again does not", () => {
    expect(renamedSizes([row("Medium", 5, "M")])).toEqual([{ name: "Medium", quantity: 5, was: ["M"] }]);
    expect(renamedSizes([row("Mid", 5, "Medium", ["M"])])[0].was).toEqual(["M", "Medium"]);
    expect(renamedSizes([row("Medium", 5)])).toEqual([{ name: "Medium", quantity: 5 }]);
    expect(renamedSizes([row("m", 5, "M")])).toEqual([{ name: "m", quantity: 5 }]);
    expect(renamedSizes([row("M", 5, "Medium", ["M"])])[0].was).toEqual(["Medium"]);
  });
  it("a size that has the name now wins, and the old name is dropped for good", () => {
    const z = renamedSizes([row("Medium", 5, "M"), row("M", 2)]);
    expect(z).toEqual([{ name: "Medium", quantity: 5 }, { name: "M", quantity: 2 }]);
    expect(sizeOf([{ name: "Medium", quantity: 5, was: ["M"] }, { name: "M", quantity: 2 }], "M")?.quantity).toBe(2);
  });
  it("at most five, the newest, and anything odd saved there is cleaned", () => {
    expect(renamedSizes([row("G", 1, "F", ["A", "B", "C", "D", "E"])])[0].was).toEqual(["B", "C", "D", "E", "F"]);
    expect(productSizes(shirt([{ name: "L", quantity: 1, was: [5, null, "<XL", "l", ""] }]))).toEqual([{ name: "L", quantity: 1, was: ["XL"] }]);
    expect(productSizes(shirt([{ name: "L", quantity: 1, was: "M" }]))).toEqual([{ name: "L", quantity: 1 }]);
  });
  it("stays when the product is cleaned and saved again", () => {
    const p = cleanProduct(shirt([{ name: "Medium", quantity: 5, was: ["M"] }]));
    expect(p?.sizes).toEqual([{ name: "Medium", quantity: 5, was: ["M"] }]);
  });
});

describe("an order for the old name", () => {
  const p = shirt([{ name: "S", quantity: 5 }, { name: "Medium", quantity: 5, was: ["M"] }]);
  it("takes the renamed size's stock and gives it back", () => {
    const t = stockTaken([p], [{ id: 5, qty: 2, size: "M" }, { id: 5, qty: 3, size: "Medium" }]);
    expect(t.short).toEqual([]);
    const after = takeStock([p], t.lines.map((l) => ({ ...l, qty: l.took })), { online: true });
    expect(productSizes(after[0] as typeof p)).toEqual([{ name: "S", quantity: 5 }, { name: "Medium", quantity: 0, was: ["M"] }]);
    expect(stockNotBack(after, t.lines)).toEqual([]);
    expect(productSizes(takeStock(after, t.lines.map((l) => ({ ...l, qty: -l.took })), { online: true })[0] as typeof p)[1].quantity).toBe(5);
    /* the two names share one stock */
    expect(stockTaken([p], [{ id: 5, qty: 3, size: "M" }, { id: 5, qty: 3, size: "Medium" }]).short).toHaveLength(1);
  });
  it("in colours: the colour's own cell, also one still kept under the old name", () => {
    for (const cell of ["Medium", "M"]) {
      const c = shirt([{ name: "Medium", quantity: 4, was: ["M"] }], { colours: [{ id: "red", en: "Red", ar: "", hex: "#ff0000", sizes: { [cell]: 4 } }] });
      expect(productColours(c)[0].sizes).toEqual({ Medium: 4 });
      const t = stockTaken([c], [{ id: 5, qty: 1, size: "M", colour: "red" }]);
      expect(t.short).toEqual([]);
      expect(productColours(takeStock([c], t.lines)[0] as typeof c)[0].sizes).toEqual({ Medium: 3 });
    }
  });
  it("a size really removed is said to be gone, not short of stock", () => {
    const t = stockTaken([shirt([{ name: "S", quantity: 5 }])], [{ id: 5, name: "Shirt", qty: 1, size: "M" }, { id: 5, name: "Shirt", qty: 9, size: "S" }]);
    expect(t.short.map((x) => !!x.gone)).toEqual([true, false]);
    const said = stockLines(JSON.parse(JSON.stringify(t.short)));
    for (const lang of ["ar", "en"] as const) expect(shortText(said, lang)).not.toMatch(/[\u2013\u2014{]/);
    expect(shortText(said.slice(0, 1), "en")).toMatch(/^This size or colour is no longer on the product: Shirt/);
    expect(shortText(said.slice(1), "en")).toMatch(/^Not enough stock left/);
  });
});

describe("a basket with the old name", () => {
  const sizes = [{ name: "Medium", quantity: 5, was: ["M"] }];
  it("is priced and ordered as the size's name now", () => {
    const r = priceCart([{ id: 5, qty: 2, size: "M" }], [{ id: 5, name: "Shirt", price: 10, sale: null, quantity: 5, sizes }]);
    expect(r).toMatchObject({ changed: false, items: [{ size: "Medium", qty: 2 }] });
    expect(priceCart([{ id: 5, qty: 2, size: "XL" }], [{ id: 5, name: "Shirt", price: 10, sale: null, quantity: 5, sizes }]).items).toEqual([]);
  });
  it("open while he renames: its lines move, two of one size add up, nothing renamed is the same object", () => {
    const products = [{ id: 5, sizes }] as unknown as StoreProduct[];
    const red = [{ id: 5, sizes, colours: [{ id: "red" }] }] as unknown as StoreProduct[];
    expect(withSizesNow({ "5~red|M": 1, "9": 1 }, red)).toEqual({ "5~red|Medium": 1, "9": 1 });
    expect(withSizesNow({ "5|M": 1, "5|Medium": 2, "9": 1 }, products)).toEqual({ "5|Medium": 3, "9": 1 });
    const same = { "5|Medium": 2, "5|XL": 1 };
    expect(withSizesNow(same, products)).toBe(same);
    expect(withSizesNow(null, products)).toBe(null);
  });
  it("open while he takes the sizes or colours off: its lines become the product's one line, whose buttons work", () => {
    const of = (o: object) => [{ id: 5, quantity: 9, ...o }] as unknown as StoreProduct[];
    expect(withSizesNow({ "5|M": 1, "5|L": 2, "6|M": 1 }, of({}))).toEqual({ "5": 3, "6|M": 1 });
    expect(withSizesNow({ "5~red": 1, "5~blue": 1 }, of({ colours: [] }))).toEqual({ "5": 2 });
    expect(withSizesNow({ "5~red|M": 1, "5~blue|M": 1 }, of({ sizes }))).toEqual({ "5|Medium": 2 });
    const same = { "5": 2 };
    expect(withSizesNow(same, of({}))).toBe(same);
  });
});
