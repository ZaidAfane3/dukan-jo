/* His categories (categories.ts): the list with what only his products name, one made or taken off in a product's box, and
   the window's Save, which reaches everything that names a category. No database, no page. */
import { beforeEach, describe, expect, it } from "vitest";
import type { Product } from "../records";
import { CATEGORY_LIST_MAX, categoryRenames, renamedCategories, type CategoryItem } from "../storefront/categories";
import { afterRows, applyRows, categoryList, categoryOps, looseCategories, LIST, productHolder, productsWithCategories, rowsToSend, savedCategories, withProductCategories, type CategoryHolder, type CategoryRow } from "./categories";
import { draftHolder, draftList } from "./igDraft";
import { LISTS, readKind, type Kind, type ListKind, type Row } from "./kinds";
import { holdOver, OPS, readOp, runOps, type Op, type OpRule } from "./ops";
import { productList } from "./products";

/* the discounts, as an example of another kind that names categories */
const DISCOUNTS = "discounts" as ListKind;
const discountHolder: CategoryHolder = {
  kind: DISCOUNTS,
  async rename(held, r) {
    const rows = await held.rows(DISCOUNTS);
    const next = rows.map((d) => {
      const cats = renamedCategories(d.cats as string[], r);
      return cats === d.cats ? d : { ...d, cats };
    });
    if (next.some((d, i) => d !== rows[i])) held.setRows(DISCOUNTS, next);
  },
};
const HOLDERS = [discountHolder, productHolder, draftHolder];
Object.assign(LISTS, { products: productList, categories: categoryList, igDraft: draftList, discounts: { key: "seen-coupons", clean: (r: Row) => r, groups: [] } });
(OPS as Record<string, Readonly<Record<string, OpRule>>>).categories = categoryOps(HOLDERS);

const NOW = 1_800_000_000_000;
const [N1, N2] = ["naaaaaaaa", "nbbbbbbbb"];
let saved: Record<string, string>;
const held = () => holdOver(async (key) => saved[key] ?? null, NOW);
async function ask(op: string, id: string, parts: object = {}) {
  const read = readOp(JSON.parse(JSON.stringify({ op, kind: "categories", id, ...parts })));
  if (!read) return "not an op";
  const h = held();
  const r = await runOps(h, [read] as Op[], { now: NOW, facts: {} });
  if (!("no" in r)) for (const w of await h.written()) saved[w.key] = w.text;
  return r;
}
const rowsIn = (key: string) => JSON.parse(saved[key] ?? "[]") as Row[];
const list = () => readKind("categories" as Kind, saved["seen-categories"] ?? null) as unknown as CategoryItem[];
const all = () => withProductCategories(list(), rowsIn("seen-products"));
const cat = (id: string, ar: string, en: string, x: Partial<CategoryItem> = {}): CategoryItem => ({ id, ar, en, ...x });
const women = cat("c1", "نسائي", "Women", { made: true });
const men = cat("c2", "", "Men", { made: true });
const kids = cat("c3", "", "Kids");
const keep = (key: string, ...rows: object[]) => void (saved[key] = JSON.stringify(rows));
const product = (id: number, categories: string[], x: object = {}) => ({ id, name: `P${id}`, price: 1, categories, category: categories[0] ?? "", ...x });
const windowSave = (edit: (rows: (CategoryItem & { gone?: boolean })[]) => (CategoryItem & { gone?: boolean })[], start = all()) => ask("list", LIST, { rows: rowsToSend(start, edit(start.map((c) => ({ ...c })))) });

beforeEach(() => {
  saved = {};
  keep("seen-categories", women, men, kids);
});

describe("the list", () => {
  it("keeps a main category of an item read alone, and one that is there of the whole", () => {
    expect(categoryList.clean({ ...kids, main: "c1" })).toEqual({ ...kids, main: "c1" });
    keep("seen-categories", women, { ...men, main: "gone" }, { ...kids, main: "c1" });
    expect(list()).toEqual([women, men, { ...kids, main: "c1" }]);
  });

  it("with what only his products name: the same ids each time, not of one in the bin or deleted", () => {
    const products = [product(1, ["women", "Shoes"]), product(2, ["SHOES", "حقائب"]), product(3, ["Bin"], { deletedAt: 5 }), product(4, ["Gone"], { removed: 5 }), { id: 5, category: "Old" }];
    const with2 = withProductCategories([women], products);
    expect(with2).toEqual([women, cat("n:shoes", "", "Shoes"), cat("n:حقائب", "حقائب", ""), cat("n:old", "", "Old")]);
    expect(withProductCategories([women], products)).toEqual(with2);
    /* an id that another name has already */
    expect(withProductCategories([cat("n:shoes", "", "Boots")], [product(1, ["Shoes"])])[1].id).toBe("n:shoes~2");
  });

  it("read from its text: names alone too, without the ones taken off", () => {
    expect(savedCategories(JSON.stringify(["Shoes", "أحذية", "Bags"]))).toEqual([cat("n:shoes", "", "Shoes"), cat("n:أحذية", "أحذية", ""), cat("n:bags", "", "Bags")]);
    expect(savedCategories(JSON.stringify([women, { ...men, removed: 5 }, { ...kids, main: "c2" }]))).toEqual([women, kids]);
    for (const none of [null, undefined, "", "{", "{}", "null"]) expect(savedCategories(none)).toEqual([]);
  });

  it("thousands of names are no work to speak of", async () => {
    keep("seen-products", ...Array.from({ length: 2000 }, (_, i) => product(i + 1, Array.from({ length: 10 }, (_, k) => `Made up ${i} ${k}`))));
    const start = performance.now();
    expect(await ask("add", N1, { value: { ar: "", en: "Shoes" } })).toEqual({ outcomes: { [N1]: "full" } });
    const shown = all();
    expect(shown).toHaveLength(20_003);
    expect(new Set(shown.map((c) => c.id)).size).toBe(20_003);
    expect(await windowSave((rows) => rows.map((c) => (c.id === "n:made up 7 7" ? { ...c, en: "Lamps" } : c)), shown)).toEqual({ data: { renames: [["made up 7 7", "Lamps"]] } });
    expect(rowsIn("seen-products")[7].categories).toContain("Lamps");
    /* it was half a minute when each name went through the whole list */
    expect(performance.now() - start).toBeLessThan(5000);
  }, 60_000);

  it("the products take the new names, each once, and a deleted one leaves them", () => {
    const products = [product(1, ["Women", "Kids"]), product(2, ["نسائي", "Women"]), product(3, [])] as unknown as Product[];
    const out = productsWithCategories(products, new Map([["women", "Ladies"], ["نسائي", "Ladies"], ["kids", null]]));
    expect(out.map((p) => [p.categories, p.category])).toEqual([[["Ladies"], "Ladies"], [["Ladies"], "Ladies"], [[], ""]]);
    expect(out[2]).toBe(products[2]);
    expect(productsWithCategories(products, new Map([["men", "Gents"]]))).toBe(products);
  });
});

describe("one made in a product's box", () => {
  it("goes at the end, is not one he made for his menus, and the same one twice is one", async () => {
    const value = { ar: "", en: "Shoes" };
    expect(await ask("add", N1, { value })).toEqual({});
    expect(await ask("add", N1, { value })).toEqual({});
    expect(list()).toEqual([women, men, kids, { id: N1, ...value }]);
    expect(await ask("add", N2, { value: { ar: "", en: "WOMEN" } })).toEqual({ outcomes: { [N2]: "already" }, data: { category: women } });
    expect(list()).toHaveLength(4);
  });

  it("a full list leaves it out and refuses nothing: its product keeps the name", async () => {
    keep("seen-categories", ...Array.from({ length: CATEGORY_LIST_MAX - 1 }, (_, i) => cat(`c${i}`, "", `C${i}`)));
    keep("seen-products", product(1, ["Shoes"]));
    expect(await ask("add", N1, { value: { ar: "", en: "Shoes" } })).toEqual({});
    expect(await ask("add", N2, { value: { ar: "", en: "Bags" } })).toEqual({ outcomes: { [N2]: "full" } });
    expect(list()).toHaveLength(CATEGORY_LIST_MAX);
  });

  it("takes only what a page may send", async () => {
    for (const value of [{ ar: "", en: "" }, { ar: "", en: " a" }, { ar: "", en: "x".repeat(31) }, { en: "a" }, { ar: "", en: "a", made: true }, { ar: 1, en: "a" }]) expect(await ask("add", N1, { value })).toBe("not an op");
    expect(await ask("add", "c9", { value: { ar: "", en: "a" } })).toBe("not an op");
  });
});

it("the window's Save after one that had no answer and was done: only what he changed since is sent, and it is kept", async () => {
  const typed = [{ ...women, en: "Ladies" }, men, { id: N1, ar: "", en: "Shoes" }];
  const first = rowsToSend(all(), [...typed, { ...kids, gone: true }]);
  expect(await ask("list", LIST, { rows: first })).toMatchObject({ data: {} });
  const saw = afterRows([women, men, kids], first);
  expect(saw.map((c) => c.id)).toEqual([women.id, men.id, N1]);
  const now = rowsToSend(saw, [{ ...women, en: "Ladies" }, men, { id: N1, ar: "", en: "Boots" }]);
  expect(now).toMatchObject([{ id: women.id }, { id: men.id }, { id: N1, was: { en: "Shoes" }, set: { en: "Boots" } }]);
  expect(await ask("list", LIST, { rows: now })).toMatchObject({ data: {} });
  expect(list().map((c) => c.en)).toEqual(["Ladies", men.en, "Boots"]);
});

describe("one taken off in a product's box", () => {
  it("goes only when nothing names it, and comes back to its place", async () => {
    const shoes = cat("c4", "", "Shoes");
    keep("seen-categories", kids, shoes, men);
    expect(await ask("remove", "c3")).toEqual({});
    expect(list()).toEqual([shoes, men]);
    expect(await ask("remove", "c3")).toEqual({});
    expect(await ask("restore", "c3")).toEqual({});
    expect(await ask("restore", "c3")).toEqual({});
    expect(list()).toEqual([kids, shoes, men]);
    expect(rowsIn("seen-categories")[0]).toEqual(kids);
    expect(await ask("restore", "c9")).toMatchObject({ no: "changed" });
  });

  it("stays when he made it for his menus, a product is in it, or a discount or the draft names it", async () => {
    const stays = async () => {
      expect(await ask("remove", "c3")).toMatchObject({ no: "changed" });
      expect(list()).toContainEqual(kids);
    };
    expect(await ask("remove", "c2")).toMatchObject({ no: "changed" });
    keep("seen-products", product(1, ["kids"]));
    await stays();
    keep("seen-products", product(1, ["kids"], { deletedAt: 5 }), product(2, ["kids"], { removed: NOW }));
    keep("seen-coupons", { id: 1, cats: ["Kids"] });
    await stays();
    keep("seen-coupons", { id: 1, cats: ["Kids"], removed: NOW });
    keep("seen-ig-draft", { id: "7", categories: ["Kids"] });
    await stays();
    keep("seen-ig-draft");
    const h = held();
    expect(await looseCategories(h, HOLDERS, list())).toEqual([kids]);
    /* asking writes nothing */
    expect(await h.written()).toEqual([]);
    expect(await ask("remove", "c3")).toEqual({});
  });

  it("does not come back beside another of its name", async () => {
    await ask("remove", "c3");
    await ask("add", N1, { value: { ar: "", en: "KIDS" } });
    expect(await ask("restore", "c3")).toMatchObject({ no: "changed" });
    expect(list().map((c) => c.id)).toEqual(["c1", "c2", N1]);
  });
});

describe("the window's Save", () => {
  beforeEach(() => {
    keep("seen-products", product(1, ["Women", "Kids"]), product(2, ["نسائي"], { deletedAt: 5, more: 1 }), product(3, ["Men"], { removed: NOW }), { id: 4, name: "Old", category: "Men" });
    keep("seen-coupons", { id: 1, cats: ["Women", "Kids"] }, { id: 2, cats: ["Men"], removed: NOW });
    keep("seen-ig-draft", { id: "7", categories: ["Men"] });
  });
  const cats = () => ({ products: rowsIn("seen-products").map((p) => p.categories ?? p.category), discounts: rowsIn("seen-coupons").map((d) => d.cats), draft: rowsIn("seen-ig-draft").map((d) => d.categories) });

  it("a new name and a delete reach everything, also what is in the bin or can still come back", async () => {
    const r = await windowSave((rows) => rows.map((c) => (c.id === "c1" ? { ...c, en: "Ladies" } : c.id === "c2" ? { ...c, en: "Gents" } : { ...c, gone: true })));
    expect(r).toEqual({ data: { renames: [["women", "Ladies"], ["men", "Gents"], ["kids", null]] } });
    expect(cats()).toEqual({ products: [["Ladies"], ["نسائي"], ["Gents"], ["Gents"]], discounts: [["Ladies"], ["Gents"]], draft: [["Gents"]] });
    expect(rowsIn("seen-products")[1]).toMatchObject({ deletedAt: 5, more: 1 });
    expect(list()).toEqual([{ ...women, en: "Ladies" }, { ...men, en: "Gents" }]);
  });

  it("two names swapped are swapped once everywhere", async () => {
    await windowSave((rows) => rows.map((c) => (c.id === "c2" ? { ...c, en: "Kids" } : c.id === "c3" ? { ...c, en: "Men" } : c)));
    expect(cats()).toEqual({ products: [["Women", "Men"], ["نسائي"], ["Kids"], ["Kids"]], discounts: [["Women", "Men"], ["Kids"]], draft: [["Kids"]] });
  });

  it("his order, a new one under a new one, and nothing else written", async () => {
    const before = { ...saved };
    expect(await windowSave((rows) => [rows[2], { id: N1, ar: "", en: "Home" }, { id: N2, ar: "", en: "Rugs", main: N1 }, rows[0], rows[1]])).toEqual({ data: { renames: [] } });
    expect(list()).toEqual([kids, { id: N1, ar: "", en: "Home", made: true }, { id: N2, ar: "", en: "Rugs", main: N1, made: true }, women, men]);
    for (const k of ["seen-products", "seen-coupons", "seen-ig-draft"]) expect(saved[k]).toBe(before[k]);
  });

  it("one only a product names is kept once he does more than its name to it", async () => {
    keep("seen-products", product(1, ["Shoes", "Bags"]));
    expect(await windowSave((rows) => rows.map((c) => (c.id === "n:shoes" ? { ...c, ar: "أحذية" } : c.id === "n:bags" ? { ...c, en: "Purses" } : c)))).toEqual({ data: { renames: [["bags", "Purses"]] } });
    expect(list().map((c) => c.id)).toEqual(["c1", "c2", "c3", "n:shoes"]);
    expect(rowsIn("seen-products")[0].categories).toEqual(["Shoes", "Purses"]);
  });

  it("is not done over what changed elsewhere, and keeps what was added there", async () => {
    const start = all();
    const before = () => ({ ...saved });
    keep("seen-categories", { ...women, en: "Ladies" }, men, kids, cat("c9", "", "Garden"));
    let now = before();
    expect(await windowSave((rows) => rows.map((c) => (c.id === "c1" ? { ...c, en: "Females" } : c)), start)).toMatchObject({ no: "changed" });
    expect(await windowSave((rows) => rows.map((c) => (c.id === "c1" ? { ...c, gone: true } : c)), start)).toMatchObject({ no: "changed" });
    /* a name that is taken by one he does not see */
    expect(await windowSave((rows) => rows.map((c) => (c.id === "c2" ? { ...c, en: "garden" } : c)), start)).toMatchObject({ no: "changed" });
    expect(saved).toEqual(now);
    expect(await windowSave((rows) => rows.map((c) => (c.id === "c2" ? { ...c, en: "Gents" } : c)), start)).toMatchObject({ data: { renames: [["men", "Gents"]] } });
    expect(list().map((c) => c.en)).toEqual(["Ladies", "Gents", "Kids", "Garden"]);
    /* one gone there: left as it was here, or deleted here too, it is simply gone; changed here, he is told */
    keep("seen-categories", women);
    keep("seen-products");
    now = before();
    expect(await windowSave((rows) => rows.map((c) => (c.id === "c2" ? { ...c, gone: true } : c)), start)).toEqual({ data: { renames: [] } });
    expect(list()).toEqual([women]);
    expect(await windowSave((rows) => rows.map((c) => (c.id === "c2" ? { ...c, en: "Gents" } : c)), start)).toMatchObject({ no: "changed" });
    expect(saved).toEqual(now);
  });

  it("no empty name, no name twice, no more than the list has room for", async () => {
    const before = { ...saved };
    expect(await windowSave((rows) => rows.map((c) => (c.id === "c2" ? { ...c, en: "  " } : c)))).toMatchObject({ no: "invalid" });
    expect(await windowSave((rows) => rows.map((c) => (c.id === "c2" ? { ...c, ar: "نسائي" } : c)))).toMatchObject({ no: "twice" });
    const more = Array.from({ length: CATEGORY_LIST_MAX - 2 }, (_, i) => ({ id: `n${String(i).padStart(8, "0")}`, ar: "", en: `C${i}` }));
    expect(await windowSave((rows) => [...rows, ...more])).toMatchObject({ no: "full" });
    expect(saved).toEqual(before);
    expect(await windowSave((rows) => [...rows, ...more.slice(1)])).toMatchObject({ data: { renames: [] } });
    expect(list()).toHaveLength(CATEGORY_LIST_MAX);
    /* one name in both languages is one name */
    expect(applyRows([kids], [{ id: "c3", was: { ar: "", en: "Kids", main: null }, set: { ar: "Kids", en: "Kids", main: null } }])).toEqual([{ ...kids, ar: "Kids" }]);
  });

  it("one level of main categories", async () => {
    const under = (id: string, main?: string) => (rows: CategoryItem[]) => rows.map((c) => (c.id === id ? { ...c, main } : c));
    await windowSave(under("c3", "c1"));
    expect(list()[2]).toEqual({ ...kids, main: "c1" });
    /* one that was made a sub-category elsewhere can't be a main one now */
    const start = all();
    keep("seen-categories", { ...women }, { ...men, main: "c1" }, kids);
    expect(await windowSave(under("c3", "c2"), start.map((c) => ({ ...c, main: undefined })))).toMatchObject({ no: "changed" });
    /* its main category deleted: it stands alone */
    keep("seen-categories", women, men, { ...kids, main: "c1" });
    await windowSave((rows) => rows.map((c) => (c.id === "c1" ? { ...c, gone: true } : c)));
    expect(list()).toEqual([men, kids]);
  });

  it("sends each row once: as it is, changed, deleted or new", () => {
    const long = cat("c5", "", "x".repeat(35));
    const names = (c: CategoryItem) => ({ ar: c.ar, en: c.en, main: c.main ?? null });
    const sent = rowsToSend([women, men, kids, long], [men, { ...women, en: " Ladies " }, { ...kids, gone: true }, long, { id: N1, ar: "", en: "New" }, { id: N2, ar: "", en: "Not", gone: true }]);
    expect(sent).toEqual([{ id: "c2" }, { id: "c1", was: names(women), set: { ...names(women), en: "Ladies" } }, { id: "c3", was: names(kids), gone: true }, { id: "c5" }, { id: N1, set: { ar: "", en: "New", main: null } }]);
  });

  it("takes only what a page may send", async () => {
    const was = { ar: "", en: "Men", main: null };
    const bad: object[][] = [[{ id: "c2", was }], [{ id: "c2", set: was }], [{ id: "c2", was, set: { ar: "", en: "x" } }], [{ id: "c2", was, set: was, gone: true }], [{ id: "c2", was, gone: false }], [{ id: "c2" }, { id: "c2" }], [{ id: "c2", made: true }], [{}]];
    for (const rows of bad) expect(await ask("list", LIST, { rows })).toBe("not an op");
    expect(await ask("list", "c1", { rows: [] })).toBe("not an op");
    expect(await ask("set", "c2", { was: { en: "Men" }, set: { en: "x" } })).toBe("not an op");
  });

  it("the renames are worked out on the list as it is saved, not as the page had it", () => {
    const rows: CategoryRow[] = [{ id: "c1", was: { ar: "نسائي", en: "Women", main: null }, set: { ar: "", en: "Women", main: null } }];
    const after = applyRows([women], rows) as CategoryItem[];
    expect([...categoryRenames([women], after)]).toEqual([["نسائي", "Women"]]);
  });
});
