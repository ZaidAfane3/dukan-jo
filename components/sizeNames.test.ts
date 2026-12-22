/* A size's name is cleaned like every other name (safeOrder.ts sizeName), and products saved before that keep their exact
   stock; one price limit from the product form to the checkout; no cut leaves half an emoji (safe.ts cutText). */
import { describe, expect, it } from "vitest";
import { productFromCaption } from "./instagramCaption";
import { cleanOrder, cleanProduct, MAX_MONEY, productProblems } from "./records";
import { cleanSkus, lineSku, stockLeaves } from "./reportFacts";
import { cleanLine, cleanLines, cleanText, cutText } from "./safe";
import { cleanWords } from "./safeDesign";
import { mergeSoldOnline, ORDER_LIMITS, priceCart, productColours, productSizes, sellableStock, sizeName, sizeTwice, soldOnline, stockNotBack, stockTaken, takeStock, unitPrice } from "./safeOrder";

const shirt = (sizes: { name: string; quantity: number }[], more: Record<string, unknown> = {}) => ({ id: 5, name: "Shirt", price: 10, kind: "clothing", images: [], sizes, quantity: 0, ...more });
const RLM = "\u200f";
const odd = ["<40", "2>3", `كبير${RLM}`, `${RLM}وسط`, "4\u200b2", "X\u0000L", "\u202e44"];

describe("odd size names saved before they were cleaned", () => {
  it.each(odd)("%j keeps its stock, and an order of it takes and gives back the same pieces", (name) => {
    const p = shirt([{ name, quantity: 7 }, { name: "Z", quantity: 3 }]);
    expect(productSizes(p)).toEqual([{ name: sizeName(name), quantity: 7 }, { name: "Z", quantity: 3 }]);
    expect(cleanProduct(p)?.quantity).toBe(10);
    /* a line saved with the old name, and the same line read by the dashboard */
    for (const size of [name, cleanOrder({ id: 1, items: [{ id: 5, name: "Shirt", qty: 2, price: 10, size: name }] })?.items?.[0].size]) {
      const t = stockTaken([p], [{ id: 5, qty: 2, size }]);
      expect(t.short).toEqual([]);
      const after = takeStock([p], t.lines) as (typeof p)[];
      expect(productSizes(after[0])[0].quantity).toBe(5);
      expect(stockNotBack(after, t.lines)).toEqual([]);
      expect(productSizes((takeStock(after, t.lines.map((l) => ({ ...l, qty: -l.took }))) as (typeof p)[])[0])).toEqual(productSizes(p));
    }
    expect(priceCart([{ id: 5, qty: 1, size: name }], [{ id: 5, name: "Shirt", price: 10, sale: null, quantity: 10, sizes: productSizes(p) }]).items[0].size).toBe(sizeName(name));
  });

  it("two names that became the same are one size with both stocks, and stay so after a sale", () => {
    const p = shirt([{ name: "<40", quantity: 4 }, { name: "40", quantity: 3 }, { name: "M", quantity: 1 }]);
    expect(sizeTwice(p.sizes)).toBe("40");
    expect(productSizes(p)).toEqual([{ name: "40", quantity: 7 }, { name: "M", quantity: 1 }]);
    const after = (takeStock([p], [{ id: 5, qty: 5, size: "40" }]) as (typeof p)[])[0];
    expect(productSizes(after)).toEqual([{ name: "40", quantity: 2 }, { name: "M", quantity: 1 }]);
    expect(sellableStock(after)).toBe(3);
    expect(cleanProduct(cleanProduct(after) as unknown as Record<string, unknown>)?.sizes).toEqual(productSizes(after));
  });

  it("a size named twice as before (only its capitals differ) still counts once", () => {
    expect(productSizes(shirt([{ name: "M", quantity: 5 }, { name: "m", quantity: 3 }]))).toEqual([{ name: "M", quantity: 5 }]);
  });

  it("colours keep their stock of the size, together when two names became one", () => {
    const p = shirt([{ name: "<40", quantity: 0 }, { name: "40", quantity: 0 }, { name: `L${RLM}`, quantity: 0 }], {
      colours: [{ id: "c1", ar: "أسود", en: "Black", hex: "#000000", sizes: { "<40": 4, "40": 2, [`L${RLM}`]: 6 } }],
    });
    expect(productColours(p)[0].sizes).toEqual({ "40": 6, L: 6 });
    expect(cleanProduct(p)?.quantity).toBe(12);
    const after = (takeStock([p], [{ id: 5, qty: 1, size: "<40", colour: "c1" }]) as (typeof p)[])[0];
    expect(productSizes(after)).toEqual([{ name: "40", quantity: 5 }, { name: "L", quantity: 6 }]);
    expect(productColours(after)[0].quantity).toBe(11);
    expect([...stockLeaves([after]).values()].map((l) => l.stock)).toEqual([5, 6]);
  });

  it("the size's own code and its online sales follow the name", () => {
    const p = { ...shirt([{ name: "<40", quantity: 4 }]), skus: { "s:<40": "A-40" }, sku: "A" };
    expect(cleanSkus(p.skus, p)).toEqual({ "s:40": "A-40" });
    expect(lineSku(p, { size: "40" })).toBe("A-40");
    expect(soldOnline({ "<40": 2, "40": 1, "<40#c1": 3 })).toEqual({ "40": 3, "40#c1": 3 });
    /* his older copy, saved after 2 more were sold online: exactly those 2 go */
    const merged = mergeSoldOnline([{ ...p, soldOnline: { "<40": 1 } }], [{ ...p, soldOnline: { "40": 3 } }]) as (typeof p)[];
    expect(productSizes(merged[0])[0].quantity).toBe(2);
  });
});

describe("one price limit", () => {
  it("what the product form takes, the store can sell", () => {
    expect(ORDER_LIMITS.price).toBe(MAX_MONEY);
    for (const price of [100_000.001, 120_000, 1_000_000]) {
      expect(productProblems({ name: "Land", price, sale: null, images: ["x"], quantity: 1 } as Parameters<typeof productProblems>[0])).not.toContain("price");
      expect(unitPrice({ price })).toBe(price);
      expect(priceCart([{ id: 1, qty: 1 }], [{ id: 1, name: "Land", price, sale: null, quantity: 1 }]).subtotal).toBe(price);
    }
    expect(unitPrice({ price: 1_000_000.001 })).toBeNull();
  });
});

describe("no cut leaves half a character", () => {
  const whole = (s: string) => !/[\ud800-\udfff]/.test(s.replace(/[\ud800-\udbff][\udc00-\udfff]/g, ""));
  it.each([1, 2, 3, 11, 12, 13])("cut at %i", (max) => {
    for (const s of ["😀".repeat(20), `a${"𝐛".repeat(20)}`, `abcdefghijk😀`, "\ud83d x", "x\ude00\ud83d"]) {
      for (const out of [cutText(s, max), cleanText(s, max), cleanLine(s, max), cleanLines(s, max), cleanWords(s, max) ?? ""]) {
        expect(whole(out)).toBe(true);
        expect(out.length).toBeLessThanOrEqual(max);
      }
    }
  });
  it("an emoji that fits stays, a size and an Instagram name are whole", () => {
    expect(cleanLine("ab😀", 4)).toBe("ab😀");
    expect(sizeName("abcdefghijk😀")).toBe("abcdefghijk");
    expect(whole(productFromCaption("a" + "𝐛".repeat(60)).name)).toBe(true);
  });
});
