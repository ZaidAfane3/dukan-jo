/* What the categories window warns about before a delete (a rename or a delete itself reaches everything on the server:
   store/categories.test.ts, store/lists.test.ts, store/design.test.ts), and which
   categories may go without it. */
import { beforeEach, describe, expect, it } from "vitest";
import { cleanCoupon, type Coupon } from "./records";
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

const { discountsLosing, listOnlyCategories, oneNameField, typedCategory } = await import("./ProductCategories");
const { clearSlots, putSlot } = await import("./store/now");

const before: CategoryItem[] = [{ id: "w", ar: "نسائي", en: "Women", made: true }, { id: "k", ar: "", en: "Kids", made: true }];

/* his discounts as the page knows them; not known until then */
const discounts = (list: object[]) => putSlot("discounts", { state: "ready", value: list.map((x, i) => cleanCoupon({ id: `d${i}`, kind: "percent", value: 5, code: `CODE${i}`, ...x }) as Coupon) });

beforeEach(() => {
  store.clear();
  clearSlots();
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
  const design = (sections: object[] = []) => putSlot("design", { state: "ready", value: { config: { sections } } as never });
  it("one no discount and no design names, once all of them are known", () => {
    discounts([]);
    expect(listOnlyCategories([typed, before[1]])).toEqual(new Set());
    design();
    putSlot("draft", { state: "ready", value: { kept: null, work: null, language: null } });
    putSlot("pages", { state: "ready", value: { list: [], saved: false } as never });
    expect(listOnlyCategories([typed, before[1]])).toEqual(new Set());
    putSlot("themes", { state: "ready", value: { owned: [], custom: [], active: "", names: {} } });
    discounts([{ dtype: "prod", applies: "cats", cats: ["Women"] }]);
    /* and the import's draft, whose posts may name it */
    expect(listOnlyCategories([typed, before[1]])).toEqual(new Set());
    putSlot("igDraft", { state: "ready", value: [] });
    /* one made on purpose in the window stays */
    expect(listOnlyCategories([typed, before[1]])).toEqual(new Set(["t"]));
    discounts([{ dtype: "prod", applies: "cats", cats: ["hats"] }]);
    expect(listOnlyCategories([typed])).toEqual(new Set());
    discounts([]);
    design([{ type: "products", settings: { categories: ["Hats"] } }]);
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
