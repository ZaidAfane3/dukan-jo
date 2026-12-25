/* The visitor's basket between tabs, and one with a size the merchant renamed */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sizeNow, sizesNow, type Sellable } from "../safeOrder";
import { withoutOrdered } from "./basketKeys";

const kept = new Map<string, string>();
vi.stubGlobal("window", globalThis);
vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
const { basketAsWritten, basketStorageKey, writeBasket } = await import("./visitorBasket");
const KEY = basketStorageKey("Shop");

beforeEach(() => kept.clear());

describe("the basket another tab wrote", () => {
  it("is taken whole, also what this page's products don't have", () => {
    writeBasket(KEY, { "1": 2, "9~red|New size": 3 });
    expect(basketAsWritten(KEY)).toEqual({ "1": 2, "9~red|New size": 3 });
    kept.clear();
    expect(basketAsWritten(KEY)).toEqual({});
  });

  it("broken lines, and one older than a month, are not", () => {
    kept.set(KEY, JSON.stringify({ at: Date.now(), items: { "1": 2, x: 1, "2": -1, "3": 1.5, "4": "5", "": 1 } }));
    expect(basketAsWritten(KEY)).toEqual({ "1": 2 });
    kept.set(KEY, JSON.stringify({ at: Date.now() - 31 * 86_400_000, items: { "1": 2 } }));
    expect(basketAsWritten(KEY)).toEqual({});
  });
});

describe("a size renamed while his page was open", () => {
  const catalog = [{ id: 1, name: "Shirt", price: 5, quantity: 9, sizes: [{ name: "Medium", was: ["M"], quantity: 9 }, { name: "L", quantity: 9 }] }] as unknown as Sellable[];

  it("is said once, by its old name and its new one", () => {
    const list = sizesNow([{ id: 1, size: "M" }, { id: 1, size: "M" }, { id: 1, size: "L" }, { id: 2, size: "M" }, { id: 1 }], catalog);
    expect(list).toEqual([{ id: 1, from: "M", to: "Medium" }]);
    expect([sizeNow(list, 1, "M"), sizeNow(list, 1, "L"), sizeNow(list, 2, "M"), sizeNow(undefined, 1, "M"), sizeNow(list, 1)]).toEqual(["Medium", "L", "M", "M", undefined]);
  });

  it("its line leaves the basket with the order, and only it", () => {
    const sent = [{ id: 1, qty: 2, size: "M" }, { id: 1, qty: 1, size: "L" }];
    expect(withoutOrdered({ "1|M": 2, "1|L": 1, "2": 1 }, [{ id: 1, qty: 2, size: "Medium" }, { id: 1, qty: 1, size: "L" }], sent)).toEqual({ "2": 1 });
  });
});
