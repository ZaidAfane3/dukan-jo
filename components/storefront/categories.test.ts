/* Edge cases of a store's categories (storefront/categories.ts, categoryLinks.ts): the saved list read back (duplicates,
   junk, Arabic and English names, too many), renames and deletes reaching every place that names a category, and
   the design's links to a category. */
import { describe, expect, it } from "vitest";
import { CATEGORY_LIST_MAX, categoryRenames, cleanCategoryList, matchCategory, renamedCategories, renamedCategory, storeCategories, type CategoryItem } from "./categories";
import { categoryLink, categoryOfLink, designListsLosing, designWithCategoryRenames, partLinkShows, productOfLink } from "./categoryLinks";

describe("cleanCategoryList", () => {
  it("anything that is not a list is an empty list", () => {
    for (const v of [null, undefined, "Women", 5, {}, { 0: "a" }]) expect(cleanCategoryList(v)).toEqual([]);
  });

  it("an older list of names: each name a category, put in its language by its letters, each once (any case)", () => {
    expect(cleanCategoryList(["Women", "women", " WOMEN ", "نسائي", "", "   ", 5, null, []])).toEqual([
      { id: "n:women", ar: "", en: "Women" },
      { id: "n:نسائي", ar: "نسائي", en: "" },
    ]);
  });

  it("a name already used by another category is dropped from this one; one with no name left goes", () => {
    const out = cleanCategoryList([
      { id: "a", ar: "نسائي", en: "Women" },
      { id: "b", ar: "نسائي", en: "Ladies" },
      { id: "c", ar: "", en: "women" },
      { id: "a", ar: "x", en: "y" },
      { id: "", ar: "q", en: "" },
    ]);
    expect(out).toEqual([{ id: "a", ar: "نسائي", en: "Women" }, { id: "b", ar: "", en: "Ladies" }]);
  });

  it("names are cleaned and cut; markup does not survive", () => {
    const [c] = cleanCategoryList([{ id: "c", ar: "x".repeat(100), en: "<b>y</b>" }]);
    expect(c.ar).toHaveLength(40);
    expect(c.en).toBe("by/b");
  });

  it("one level only: a category under itself or under a missing / sub category stands alone", () => {
    const out = cleanCategoryList([
      { id: "w", ar: "نسائي", en: "Women" },
      { id: "d", ar: "فساتين", en: "", main: "w" },
      { id: "self", ar: "ذاتي", main: "self" },
      { id: "lost", ar: "ضائع", main: "nowhere" },
      { id: "deep", ar: "عميق", main: "d" },
    ]);
    expect(out.find((c) => c.id === "d")?.main).toBe("w");
    for (const id of ["self", "lost", "deep"]) expect(out.find((c) => c.id === id)).not.toHaveProperty("main");
  });

  it("at most CATEGORY_LIST_MAX categories", () => {
    expect(cleanCategoryList(Array.from({ length: 1000 }, (_, i) => `c${i}`))).toHaveLength(CATEGORY_LIST_MAX);
  });
});

describe("renames and deletes", () => {
  const before: CategoryItem[] = [{ id: "a", ar: "نسائي", en: "Women" }, { id: "b", ar: "", en: "Kids" }, { id: "c", ar: "رجالي", en: "Men" }];

  it("nothing changed: no renames", () => {
    expect(categoryRenames(before, before).size).toBe(0);
    expect(categoryRenames([], []).size).toBe(0);
  });

  it("a rename in one language, a delete, and a name cleared falls back to the other name", () => {
    const r = categoryRenames(before, [{ id: "a", ar: "نساء", en: "Women" }, { id: "c", ar: "", en: "Men" }]);
    expect(r.get("نسائي")).toBe("نساء");
    expect(r.get("kids")).toBeNull();
    expect(r.get("رجالي")).toBe("Men");
    expect(r.has("women")).toBe(false);
  });

  it("renamedCategories: new names, deleted ones left out, each once, same list when nothing changes", () => {
    const r = new Map<string, string | null>([["women", "Ladies"], ["kids", null], ["نسائي", "Ladies"]]);
    expect(renamedCategories(["Women", "women", "Kids", "Men", "نسائي"], r)).toEqual(["Ladies", "Men"]);
    const same = ["Men"];
    expect(renamedCategories(same, r)).toBe(same);
    expect(renamedCategories([], r)).toEqual([]);
    expect(renamedCategory("  WOMEN ", r)).toBe("Ladies");
  });

  it("designWithCategoryRenames reaches links, product blocks, their tabs and the menus' left-out lists", () => {
    const cfg = {
      nav: { links: [{ en: "W", ar: "W", to: "cat:Women" }, { to: "cat:Kids" }, { to: "page:3" }] },
      sections: [{ type: "products", settings: { categories: ["Women", "Kids", "Men"], tabs: [{ categories: ["kids"] }] } }],
      drawer: { kind: "categories", hidden: ["Women"] },
      other: { categories: [1, 2] },
    };
    const out = designWithCategoryRenames(cfg, new Map([["women", "Ladies"], ["kids", null]]));
    expect(out.nav.links.map((l) => l.to)).toEqual(["cat:Ladies", "cat:Kids", "page:3"]);
    expect(out.sections[0].settings.categories).toEqual(["Ladies", "Men"]);
    expect(out.sections[0].settings.tabs[0].categories).toEqual([]);
    expect(out.drawer.hidden).toEqual(["Ladies"]);
    expect(out.other.categories).toEqual([1, 2]);
  });

  it("designWithCategoryRenames gives back the same object when nothing changes, and survives junk", () => {
    const cfg = { nav: { links: [{ to: "cat:Men" }] } };
    expect(designWithCategoryRenames(cfg, new Map([["women", "Ladies"]]))).toBe(cfg);
    expect(designWithCategoryRenames(cfg, new Map())).toBe(cfg);
    for (const junk of [null, undefined, 5, "x", [], [null, [1, [2]]]]) expect(() => designWithCategoryRenames(junk, new Map([["a", "b"]]))).not.toThrow();
  });

  it("designListsLosing counts the product lists a delete empties, named as he sees them", () => {
    const design = { sections: [{ id: "g1", type: "products", settings: { title: { en: "New in", ar: "وصل حديثًا" }, source: "categories", categories: ["Kids"] } }] };
    const r = new Map<string, string | null>([["kids", null]]);
    expect(designListsLosing([design, design], r, [], [], "en")).toEqual({ names: ["New in"], count: 1, emptied: 1 });
    expect(designListsLosing([design], r, [], [], "ar").names).toEqual(["وصل حديثًا"]);
    expect(designListsLosing([], r, [], [], "en")).toEqual({ names: [], count: 0, emptied: 0 });
  });
});

describe("links to a category or a product", () => {
  it("categoryOfLink / categoryLink", () => {
    expect(categoryOfLink("cat:Women")).toBe("Women");
    expect(categoryOfLink(" CAT: فساتين ")).toBe("فساتين");
    for (const l of ["cat:", "cat:   ", "page:3", "", null, undefined]) expect(categoryOfLink(l)).toBeNull();
    expect(categoryLink("x".repeat(500))).toHaveLength(4 + 120);
  });
  it("productOfLink: digits only, at most 12", () => {
    expect(productOfLink("product:12")).toBe(12);
    for (const l of ["product:-1", "product:1.5", "product:abc", `product:${"9".repeat(13)}`, null]) expect(productOfLink(l)).toBeNull();
  });
  it("matchCategory: the store's own spelling, either language, Other / أخرى as one group", () => {
    const list: CategoryItem[] = [{ id: "a", ar: "نسائي", en: "Women" }];
    expect(matchCategory("  women ", ["Women", "Other"], list)).toBe("Women");
    expect(matchCategory("نسائي", ["Women"], list)).toBe("Women");
    expect(matchCategory("أخرى", ["Women", "Other"], list)).toBe("Other");
    expect(matchCategory("", ["Women"], list)).toBeNull();
    expect(matchCategory("<script>", ["Women"], list)).toBeNull();
  });
  it("storeCategories: the list's made ones first, Other last and only when a product is in it", () => {
    const list: CategoryItem[] = [{ id: "a", ar: "نسائي", en: "Women", made: true }, { id: "n:x", ar: "", en: "Leftover" }];
    expect(storeCategories([{ category: "Men" }, { category: "" }], "en", list)).toEqual(["Women", "Men", "Other"]);
    expect(storeCategories([], "ar", [])).toEqual([]);
  });
});

/* the one rule the header, the side menu, the footer and the designer's notes share for a link to a block of the home page */
describe("partLinkShows", () => {
  const hidden = (id: string) => id === "products" || id === "reviews";
  const cats = ["Women", "Men"];
  const list: CategoryItem[] = [{ id: "w", ar: "نسائي", en: "Women" }];
  it("a link to a block customers see shows, whatever its words", () => {
    expect(partLinkShows("hero", ["Sale", "تخفيضات"], hidden, cats, list)).toBe(true);
  });
  it("a link to a block customers don't see is left out when its words name no category", () => {
    expect(partLinkShows("reviews", ["Reviews", "آراء"], hidden, cats, list)).toBe(false);
    expect(partLinkShows(" products ", ["Shop", ""], hidden, cats, list)).toBe(false);
  });
  it("one whose words name a category stays (it opens that category's page), in either language", () => {
    expect(partLinkShows("products", ["women", undefined], hidden, cats, list)).toBe(true);
    expect(partLinkShows("products", ["", "نسائي"], hidden, cats, list)).toBe(true);
  });
  it("links that are not to a block are not this rule's business", () => {
    for (const l of ["page:3", "cat:Women", "product:4", "https://a.com", "", undefined]) expect(partLinkShows(l, [], hidden, cats, list)).toBe(true);
  });
});
