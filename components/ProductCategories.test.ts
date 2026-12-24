/* The categories window's Save (components/ProductCategories.tsx applyCategoryChanges): a rename or a delete reaches his
   products, his store design and his saved themes, all kept in this browser's storage (a stand-in here); his discounts
   take it as a change of their own (store/lists.test.ts). Also what the window warns about before a delete, and which
   categories may go without it. */
import { beforeEach, describe, expect, it } from "vitest";
import { cleanCoupon, type Coupon, type Product } from "./records";
import { CATEGORY_LIST_MAX, type CategoryItem } from "./storefront/categories";

/* a stand-in for the browser's storage */
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
});

const { applyCategoryChanges, discountsLosing, listOnlyCategories, oneNameField, productsWithCategories, typedCategory } = await import("./ProductCategories");
const { onCategoryRenames } = await import("./categoryChanges");
const { clearSlots, putSlot } = await import("./store/now");

const product = (id: number, categories: string[], x: Partial<Product> = {}): Product => ({
  id, name: `P${id}`, price: 10, sale: null, cost: null, categories, category: categories[0] ?? "", brand: "", description: "", quantity: 1, hidden: false, featured: false, shipping: true, lowAt: 5, restockMin: 15, restockPct: 100, created: 0, ...x,
});
const read = (k: string) => JSON.parse(store.get(k) ?? "null") as unknown;

const before: CategoryItem[] = [{ id: "w", ar: "نسائي", en: "Women", made: true }, { id: "k", ar: "", en: "Kids", made: true }];

/* his discounts as the page knows them; not known until then */
const discounts = (list: object[]) => putSlot("discounts", { state: "ready", value: list.map((x, i) => cleanCoupon({ id: `d${i}`, kind: "percent", value: 5, code: `CODE${i}`, ...x }) as Coupon) });

beforeEach(() => {
  store.clear();
  clearSlots();
});

describe("productsWithCategories", () => {
  it("no change: the same list", () => {
    const list = [product(1, ["Women"])];
    expect(productsWithCategories(list, new Map())).toBe(list);
    expect(productsWithCategories(list, new Map([["men", "Gents"]]))).toBe(list);
  });
  it("renamed, deleted, and two names becoming one are each kept once", () => {
    const out = productsWithCategories([product(1, ["Women", "Kids"]), product(2, ["نسائي", "Women"]), product(3, [])], new Map([["women", "Ladies"], ["نسائي", "Ladies"], ["kids", null]]));
    expect(out.map((p) => [p.categories, p.category])).toEqual([[["Ladies"], "Ladies"], [["Ladies"], "Ladies"], [[], ""]]);
  });
  it("an empty product list stays empty", () => {
    expect(productsWithCategories([], new Map([["a", null]]))).toEqual([]);
  });
});

describe("applyCategoryChanges", () => {
  it("a rename and a delete reach the products, the design and the saved themes", () => {
    store.set("seen-storefront", JSON.stringify({ nav: { links: [{ to: "cat:Women" }] }, sections: [{ type: "products", settings: { categories: ["Kids", "Women"] } }] }));
    store.set("seen-themes", JSON.stringify([{ nav: { links: [{ to: "cat:women" }] } }]));
    const after: CategoryItem[] = [{ id: "w", ar: "نسائي", en: "Ladies", made: true }];
    const products = applyCategoryChanges(after, before, [product(1, ["Women", "Kids"]), product(2, ["Men"])]);
    expect(products.map((p) => p.categories)).toEqual([["Ladies"], ["Men"]]);
    expect(read("seen-products")).toEqual(products);
    expect(read("seen-storefront")).toEqual({ nav: { links: [{ to: "cat:Ladies" }] }, sections: [{ type: "products", settings: { categories: ["Ladies"] } }] });
    expect(read("seen-themes")).toEqual([{ nav: { links: [{ to: "cat:Ladies" }] } }]);
  });

  it("Arabic names: a rename in Arabic reaches what was saved in Arabic", () => {
    store.set("seen-storefront", JSON.stringify({ nav: { links: [{ to: "cat:نسائي" }] } }));
    const after: CategoryItem[] = [{ id: "w", ar: "نساء", en: "Women", made: true }, before[1]];
    const products = applyCategoryChanges(after, before, [product(1, ["نسائي"])]);
    expect(products[0].categories).toEqual(["نساء"]);
    expect(read("seen-storefront")).toEqual({ nav: { links: [{ to: "cat:نساء" }] } });
  });

  it("the pages holding a copy in memory (the designer in another tab, an open form) hear the renames once; a second Save of the same list says nothing", () => {
    const heard: [string, string | null][][] = [];
    const stop = onCategoryRenames((r) => heard.push([...r]));
    try {
      const after: CategoryItem[] = [{ id: "w", ar: "نسائي", en: "Ladies", made: true }];
      applyCategoryChanges(after, before, [product(1, ["Women"])]);
      applyCategoryChanges(after, after, [product(1, ["Ladies"])]);
      expect(heard).toEqual([[["women", "Ladies"], ["kids", null]]]);
    } finally {
      stop();
    }
  });

  it("nothing renamed: the products come back as they were and nothing else is written", () => {
    store.set("seen-themes", "[]");
    const list = [product(1, ["Women"])];
    expect(applyCategoryChanges(before, before, list)).toBe(list);
    expect(store.has("seen-products")).toBe(false);
  });

  it("broken saved data is left as it is, never a crash", () => {
    store.set("seen-themes", "{not json");
    store.set("seen-storefront", "42");
    expect(() => applyCategoryChanges([], before, [product(1, ["Women"])])).not.toThrow();
    expect(store.get("seen-themes")).toBe("{not json");
  });

  it("storage that refuses to save (full, private mode): the products are still returned", () => {
    const real = globalThis.localStorage.setItem;
    globalThis.localStorage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    try {
      expect(applyCategoryChanges([], before, [product(1, ["Kids"])])[0].categories).toEqual([]);
    } finally {
      globalThis.localStorage.setItem = real;
    }
  });
});

describe("discountsLosing (the warning before a delete)", () => {
  it("names each discount on a deleted category, or says nothing", () => {
    discounts([{ name: "Eid", dtype: "prod", applies: "cats", cats: ["Kids"] }, { code: "SAVE10", dtype: "prod", applies: "cats", cats: ["kids "] }, { name: "Other", dtype: "prod", applies: "cats", cats: ["Women"] }]);
    const r = new Map<string, string | null>([["kids", null]]);
    const en = discountsLosing(r, "en");
    expect(en).toContain("Eid");
    expect(en).toContain("SAVE10");
    expect(en).not.toContain("Other");
    expect(discountsLosing(r, "ar")).not.toBe("");
    expect(discountsLosing(new Map([["women", "Ladies"]]), "en")).toBe("");
    discounts([]);
    expect(discountsLosing(r, "en")).toBe("");
  });
});

describe("listOnlyCategories (a category that may go without the window)", () => {
  const typed: CategoryItem = { id: "t", ar: "", en: "Hats" };
  it("one no discount and no design names, once his discounts are known", () => {
    expect(listOnlyCategories([typed, before[1]])).toEqual(new Set());
    discounts([{ dtype: "prod", applies: "cats", cats: ["Women"] }]);
    /* one made on purpose in the window stays */
    expect(listOnlyCategories([typed, before[1]])).toEqual(new Set(["t"]));
    discounts([{ dtype: "prod", applies: "cats", cats: ["hats"] }]);
    expect(listOnlyCategories([typed])).toEqual(new Set());
    discounts([]);
    store.set("seen-storefront", JSON.stringify({ sections: [{ type: "products", settings: { categories: ["Hats"] } }] }));
    expect(listOnlyCategories([typed])).toEqual(new Set());
  });
});

/* a store in one language shows one name box per category; which name it edits is chosen once per row, not from the text
   as he types (r3 PR #47: emptying "Shoes" in an English store switched the box to «أحذية», and "Sneakers" was saved as
   «أحذيةSneakers» with no English name) */
describe("oneNameField", () => {
  it("English store, a category saved in both languages: emptied and retyped, the English name is the one edited", () => {
    const pins = new Map<string, "ar" | "en">();
    const row = { id: "s", ar: "أحذية", en: "Shoes" };
    expect(oneNameField(pins, "en", row)).toBe("en");
    expect(oneNameField(pins, "en", { ...row, en: "" })).toBe("en");
    expect(oneNameField(pins, "en", { ...row, en: "Sneakers" })).toBe("en");
  });
  it("Arabic store: the same the other way round", () => {
    const pins = new Map<string, "ar" | "en">();
    const row = { id: "s", ar: "أحذية", en: "Shoes" };
    expect(oneNameField(pins, "ar", row)).toBe("ar");
    expect(oneNameField(pins, "ar", { ...row, ar: "" })).toBe("ar");
  });
  it("a row with only the other language's name edits that name, also once emptied", () => {
    const pins = new Map<string, "ar" | "en">();
    const row = { id: "k", ar: "أطفال", en: "" };
    expect(oneNameField(pins, "en", row)).toBe("ar");
    expect(oneNameField(pins, "en", { ...row, ar: "" })).toBe("ar");
    expect(oneNameField(pins, "en", { id: "n", ar: "", en: "" })).toBe("en");
  });
});

describe("typedCategory (the «Add» box, and Save with a name still in it)", () => {
  const row = (id: string, ar: string, en: string) => ({ id, ar, en });
  it("nothing typed adds nothing", () => {
    expect(typedCategory("", [])).toBeNull();
    expect(typedCategory("   ", [])).toBeNull();
  });
  it("a new name makes its row, in its own language", () => {
    expect(typedCategory(" Shoes ", [row("w", "نسائي", "Women")])).toMatchObject({ ar: "", en: "Shoes", made: true });
    expect(typedCategory("أحذية", [])).toMatchObject({ ar: "أحذية", en: "" });
  });
  it("a name the list has, in either language and any case, is said", () => {
    expect(typedCategory("women", [row("w", "نسائي", "Women")])).toBe("twice");
    expect(typedCategory("نسائي", [row("w", "نسائي", "Women")])).toBe("twice");
  });
  it("no room is said", () => {
    expect(typedCategory("One more", Array.from({ length: CATEGORY_LIST_MAX }, (_, i) => row(`c${i}`, "", `C${i}`)))).toBe("full");
  });
});
