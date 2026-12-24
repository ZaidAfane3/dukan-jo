import { NEW_CATEGORY_MAX, productCategories, type Product } from "../records";
import { inBin } from "../safeOrder";
import { cleanLine } from "../safe";
import { CATEGORY_LIST_MAX, categoryItemOf, categoryOfName, categoryRenames, cleanCategoryList, keptInList, madeCategory, renamedCategories, type CategoryItem, type CategoryRenames } from "../storefront/categories";
import { hasExactly, same, TEMP_ID } from "./item";
import type { Kind, ListKind, ListRule, Row } from "./kinds";
import type { Held, Op, OpRule } from "./ops";
import { isObj } from "../isObj";

/* HIS CATEGORIES, the same for the server, the tour and the guest's store. Everything that names a category does it by its
   words (a product, a discount, a link of his design...), so a new name or a delete goes to all of them in the same
   request: `CategoryHolder`, one for each kind that keeps such words. No database, no browser. */

/** A kind that names categories by their words */
export type CategoryHolder = { kind: Kind; rename: (held: Held, renames: CategoryRenames) => Promise<void> };

const [PRODUCTS, CATEGORIES] = ["products", "categories"] as unknown as [ListKind, ListKind];
const isRemoved = (r: Row) => typeof r.removed === "number";
const fold = (s: string) => s.trim().toLowerCase();
const words = (c: CategoryItem) => [c.ar, c.en].filter(Boolean).map(fold);

/** For LISTS in kinds.ts. Changed by the ops below only: a new name has to reach everything that has the old one. */
export const categoryList: ListRule<CategoryItem> = {
  key: "seen-categories",
  clean(row) {
    const [c] = cleanCategoryList([row]);
    /* alone it has no main category: that one is looked for in the whole list (tidy) */
    const main = cleanLine(row.main, 60);
    return c ? { ...c, ...(main && main !== c.id ? { main } : {}) } : null;
  },
  tidy: cleanCategoryList,
  groups: [],
};
const listIn = async (held: Held) => cleanCategoryList((await held.rows(CATEGORIES)).filter((r) => !isRemoved(r)));

/** His list with the categories only his products name (not the ones in the bin), each with the same id wherever this is
    asked. There may be thousands of names: none is looked for by going through them all. */
export function withProductCategories(list: readonly CategoryItem[], products: readonly (Row | Product)[]): CategoryItem[] {
  const out = [...list];
  const [names, ids] = [new Set(list.flatMap(words)), new Set(list.map((c) => c.id))];
  /* the last number given to ids that start the same */
  const last = new Map<string, number>();
  for (const n of products.flatMap((p) => (inBin(p) || isRemoved(p as Row) ? [] : productCategories(p)))) {
    const name = fold(n);
    if (names.has(name)) continue;
    const start = `n:${name}`.slice(0, 55);
    let id = `n:${name}`.slice(0, 60);
    for (let k = (last.get(start) ?? 1) + 1; ids.has(id); k++) {
      id = `${start}~${k}`;
      last.set(start, k);
    }
    names.add(name);
    ids.add(id);
    out.push(categoryOfName(n, id));
  }
  return out;
}

/** His categories from the text they are saved as, for the readers on the server. A list still saved as names alone is
    read too (storefront/categories.ts cleanCategoryList). */
export function savedCategories(text: string | null | undefined): CategoryItem[] {
  try {
    const list: unknown = JSON.parse(text ?? "[]");
    return cleanCategoryList(Array.isArray(list) ? list.filter((r) => !(isObj(r) && isRemoved(r))) : []);
  } catch {
    return [];
  }
}

/** The products after categories were renamed or deleted: a new name in place of the old one, a deleted one taken off
    them (the same list when nothing changed) */
export function productsWithCategories(products: Product[], r: CategoryRenames): Product[] {
  const next = products.map((p) => renamedProduct(p, p.categories, r));
  return next.some((p, i) => p !== products[i]) ? next : products;
}
function renamedProduct<T extends object>(p: T, names: string[], r: CategoryRenames): T {
  const categories = productCategories({ categories: renamedCategories(names, r) });
  return same(categories, names) ? p : { ...p, categories, category: categories[0] ?? "" };
}
/** The products as a holder: each as it is saved, also in the bin and deleted for good, which can come back */
export const productHolder: CategoryHolder = {
  kind: PRODUCTS,
  async rename(held, r) {
    const rows = await held.rows(PRODUCTS);
    const next = rows.map((p) => renamedProduct(p, productCategories(p), r));
    if (next.some((p, i) => p !== rows[i])) held.setRows(PRODUCTS, next);
  },
};

const usedBy = (c: CategoryItem, products: readonly (Row | Product)[]) => products.some((p) => !inBin(p) && !isRemoved(p as Row) && productCategories(p).some((n) => !!categoryItemOf(n, [c])));

/** The ones of `cands` that may go with the picker's x, with nothing to warn about: not made in the categories window, no
    product in it, and named by nothing else he has. The page and the server ask the same. */
export async function looseCategories(held: Held, holders: readonly CategoryHolder[], cands: readonly CategoryItem[]): Promise<CategoryItem[]> {
  const products = await held.rows(PRODUCTS);
  const out: CategoryItem[] = [];
  for (const c of cands) {
    if (madeCategory(c) || usedBy(c, products)) continue;
    let named = false;
    const note = () => void (named = true);
    /* nothing is written: a holder that would, names it */
    const asked: Held = { ...held, rows: async (k) => (await held.rows(k)).filter((r) => !isRemoved(r)), setRows: note, setValue: note, put: note };
    for (const h of holders) if (h.kind !== PRODUCTS && !named) await h.rename(asked, categoryRenames([c], []));
    if (!named) out.push(c);
  }
  return out;
}

/* ---------------- the categories window's Save ---------------- */

export type CategoryNames = { ar: string; en: string; main: string | null };
/** One row of the window, in his order: as it was; changed (`was`, `set`); deleted (`was`, `gone`); or new (`set`) */
export type CategoryRow = { id: string; was?: CategoryNames; set?: CategoryNames; gone?: true };
const namesOf = (c: CategoryItem): CategoryNames => ({ ar: c.ar, en: c.en, main: c.main ?? null });

/** What the window sends. `start`: the list it goes by; `rows`: what is in it, the deleted ones marked. */
export function rowsToSend(start: readonly CategoryItem[], rows: readonly (CategoryItem & { gone?: boolean })[]): CategoryRow[] {
  const live = new Map(rows.filter((r) => !r.gone).map((r) => [r.id, r]));
  const there = new Map(start.map((c) => [c.id, c]));
  /* a main category that is deleted, or is under another itself, is none */
  const mainOf = (r: CategoryItem): string | null => {
    const m = live.get(r.main ?? "");
    return m && !live.has(m.main ?? "") ? m.id : null;
  };
  return rows.flatMap((r): CategoryRow[] => {
    const c = there.get(r.id);
    if (r.gone) return c ? [{ id: r.id, was: namesOf(c), gone: true }] : [];
    const typed = (f: "ar" | "en") => (c && r[f] === c[f] ? c[f] : cleanLine(r[f], NEW_CATEGORY_MAX));
    const set: CategoryNames = { ar: typed("ar"), en: typed("en"), main: mainOf(r) };
    if (!c) return [{ id: r.id, set }];
    return [same(set, namesOf(c)) ? { id: r.id } : { id: r.id, was: namesOf(c), set }];
  });
}

/** The list he goes by once rows he sent before are done, their answer lost at first */
export const afterRows = (saw: readonly CategoryItem[], rows: readonly CategoryRow[]): CategoryItem[] =>
  rows.flatMap(({ id, set, gone }) => (gone ? [] : set ? [{ id, ar: set.ar, en: set.en, ...(set.main ? { main: set.main } : {}) }] : saw.filter((c) => c.id === id)));

/** The list after the window's rows. "changed": one is not as he saw it, or its new name is one he can't see there;
    "twice": two of his have one name; "full": more than a list has. */
export function applyRows(list: readonly CategoryItem[], rows: readonly CategoryRow[]): CategoryItem[] | "changed" | "invalid" | "twice" | "full" {
  const out: CategoryItem[] = [];
  const there = new Map(list.map((c) => [c.id, c]));
  for (const { id, was, set, gone } of rows) {
    const c = there.get(id);
    if (!set) {
      /* one he left as it was, or wants gone, may be gone already */
      if (c && gone && !same(namesOf(c), was)) return "changed";
      if (c && !gone) out.push(c);
      continue;
    }
    if (was ? !c || !(same(namesOf(c), was) || same(namesOf(c), set)) : c) return "changed";
    if (!set.ar && !set.en) return "invalid";
    for (const f of ["ar", "en"] as const) if (set[f] !== c?.[f] && set[f] !== cleanLine(set[f], NEW_CATEGORY_MAX)) return "invalid";
    out.push({ id, ar: set.ar, en: set.en, ...(set.main ? { main: set.main } : {}), ...(!c || c.made ? { made: true as const } : {}) });
  }
  const each = out.flatMap((c) => [...new Set(words(c))]);
  const his = new Set(each);
  if (his.size !== each.length) return "twice";
  /* made elsewhere since: they stay, at the end */
  const named = new Set(rows.map((r) => r.id));
  const others = list.filter((c) => !named.has(c.id));
  if (others.some((c) => words(c).some((n) => his.has(n)))) return "changed";
  out.push(...others);
  if (out.length > CATEGORY_LIST_MAX && out.length > list.length) return "full";
  /* one level only: a main category is one that is there and under none */
  const tops = new Set(out.filter((c) => !c.main).map((c) => c.id));
  if (rows.some((r) => r.set?.main && r.set.main !== r.was?.main && !tops.has(r.set.main))) return "changed";
  return out.map((c) => (c.main && !tops.has(c.main) ? { id: c.id, ar: c.ar, en: c.en, ...(c.made ? { made: c.made } : {}) } : c));
}

const isNames = (v: unknown): v is CategoryNames => isObj(v) && hasExactly(v, ["ar", "en", "main"]) && typeof v.ar === "string" && typeof v.en === "string" && (v.main === null || (typeof v.main === "string" && !!v.main));
const isRow = (r: unknown): r is CategoryRow => {
  if (!isObj(r) || typeof r.id !== "string" || !r.id) return false;
  if (hasExactly(r, ["id"])) return true;
  if (hasExactly(r, ["id", "set"])) return TEMP_ID.test(r.id) && isNames(r.set);
  return isNames(r.was) && (hasExactly(r, ["id", "was", "set"]) ? isNames(r.set) : hasExactly(r, ["id", "was", "gone"]) && r.gone === true);
};

/** The address of the window's Save */
export const LIST = "list";

/** For OPS in ops.ts. `holders`: every kind that names a category (categoryNames.ts), his products too. */
export const categoryOps = (holders: readonly CategoryHolder[]): Readonly<Record<string, OpRule>> => ({
  /* one made in a product's own box, at the end */
  add: {
    read(v) {
      const c = v.value;
      return hasExactly(v, ["op", "kind", "id", "value"]) && TEMP_ID.test(String(v.id)) && isObj(c) && hasExactly(c, ["ar", "en"]) && !!(c.ar || c.en) && [c.ar, c.en].every((n) => typeof n === "string" && n === cleanLine(n, NEW_CATEGORY_MAX)) ? (v as Op) : null;
    },
    async run(held, op: { id: string; value: { ar: string; en: string } }) {
      const rows = await held.rows(CATEGORIES);
      const mine = rows.find((r) => r.id === op.id);
      if (mine) return isRemoved(mine) ? { no: "changed" } : undefined;
      const item: CategoryItem = { id: op.id, ...op.value };
      const list = await listIn(held);
      const there = list.find((c) => words(c).some((n) => words(item).includes(n)));
      if (there) return { outcomes: { [op.id]: "already" }, data: { category: there } };
      /* no room: a product that names it keeps the name */
      const all = withProductCategories(list, await held.rows(PRODUCTS)).filter((c) => !words(c).some((n) => words(item).includes(n)));
      if (all.length >= CATEGORY_LIST_MAX) return { outcomes: { [op.id]: "full" } };
      held.setRows(CATEGORIES, [...rows, item]);
    },
  },
  remove: {
    read: (v) => (hasExactly(v, ["op", "kind", "id"]) ? (v as Op) : null),
    async run(held, op: Op, { now }) {
      const c = (await listIn(held)).find((x) => x.id === op.id);
      if (!c) return;
      if (!(await looseCategories(held, holders, [c])).length) return { no: "changed" };
      held.setRows(CATEGORIES, (await held.rows(CATEGORIES)).map((r) => (r.id === op.id && !isRemoved(r) ? { ...r, removed: now } : r)));
    },
  },
  restore: {
    read: (v) => (hasExactly(v, ["op", "kind", "id"]) ? (v as Op) : null),
    async run(held, op: Op) {
      const rows = await held.rows(CATEGORIES);
      const row = rows.find((r) => r.id === op.id);
      if (row && !isRemoved(row)) return;
      const c = row && categoryList.clean(row);
      const list = await listIn(held);
      /* its name is another one's now, or there is no room */
      if (!c || list.length >= CATEGORY_LIST_MAX || list.some((x) => words(x).some((n) => words(c).includes(n)))) return { no: "changed" };
      held.setRows(CATEGORIES, rows.map((r) => (r === row ? Object.fromEntries(Object.entries(r).filter(([f]) => f !== "removed")) : r)));
    },
  },
  /* all of the window in one: two names may be swapped in it, which done twice would swap them back */
  list: {
    once: true,
    read: (v) => (hasExactly(v, ["op", "kind", "id", "rows"]) && v.id === LIST && Array.isArray(v.rows) && v.rows.every(isRow) && new Set(v.rows.map((r) => r.id)).size === v.rows.length ? (v as Op) : null),
    async run(held, op: { rows: CategoryRow[] }) {
      const rows = await held.rows(CATEGORIES);
      const before = withProductCategories(await listIn(held), await held.rows(PRODUCTS));
      const after = applyRows(before, op.rows);
      if (typeof after === "string") return { no: after };
      /* those taken off before do not come back: their name may be another one's now */
      const [mains, saved] = [new Set(after.map((c) => c.main)), new Map(rows.filter((r) => !isRemoved(r)).map((r) => [r.id, r]))];
      const kept = after.filter((c) => mains.has(c.id) || keptInList(c, [])).map((c) => (same(saved.get(c.id), c) ? (saved.get(c.id) as Row) : { ...c }));
      if (!same(rows, kept)) held.setRows(CATEGORIES, kept);
      const renames = categoryRenames(before, after);
      if (renames.size) for (const h of holders) await h.rename(held, renames);
      return { data: { renames: [...renames] } };
    },
  },
});

