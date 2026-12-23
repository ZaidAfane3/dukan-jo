"use client";

/* «التصنيفات» / "Categories" on the Products page (owner, 17 Dec 2026, decision #20): his categories list in one small
   window, to add a category before any product is in it (the store lists it, so a menu can link to it), rename one (on
   every product in it) or delete one (its products lose it). Nothing changes until Save; Cancel leaves it as it was.
   A store in both languages gets an Arabic and an English name for each (decision #19); the store shows the one of the
   shopper's language, or the one name he wrote when he wrote only one. A store in Arabic only gets one name.
   Each category can sit under a main category (decision #18): the store's menus, side menu and filters show it there,
   and the main category's page shows its products too. One level: a main category is under none.
   The list is kept as "seen-categories" (storefront/categories.ts CategoryItem); products keep naming their categories
   by their words (categoryKey), and so do his discounts and his store design: a rename or a delete changes all of them
   at once on Save (applyCategoryChanges). */

import { useEffect, useRef, useState } from "react";
import type { Lang } from "./content";
import { DashModal } from "./DashModal";
import { useLeaveGuard } from "./leaveGuard";
import { useSaveHold } from "./saveHold";
import { StatefulButton, type SaveState } from "./StatefulButton";
import { NEW_CATEGORY_MAX, productCategories, type Product } from "./records";
import { cleanLine } from "./safe";
import { CATEGORY_LIST_MAX, categoryItemOf, categoryOfName, categoryRenames, madeCategory, renamedCategories, withCategoryNames, type CategoryItem, type CategoryRenames } from "./storefront/categories";
import { designListsLosing, designWithCategoryRenames } from "./storefront/categoryLinks";
import { arCount, countNum } from "./arCount";
import { sameJson } from "./undo";
import { loadCategoryList, newCategoryId, saveCategoryList, useCategoryItems, XIcon } from "./productFields";
import { DRAFT_KEY as IMPORT_DRAFT_KEY } from "./instagramDraft";
import { announceCategoryRenames } from "./categoryChanges";
import { oneNameField, type StoreLanguage } from "./storeEnglish";
import { langOr } from "./langs";
export { oneNameField };

const words = {
  en: {
    open: "Categories",
    title: "Your categories",
    hint: "The categories your store shows. Add one before any product is in it and link to it from your menus; a new name changes it everywhere: on its products, in your discounts and in your store's links and menus.",
    none: "No categories yet. Add your first one below.",
    name: "Name",
    nameAr: "Arabic name",
    nameEn: "English name",
    oneEnough: "One name is enough: the store shows it in both languages until you write the other.",
    main: "Main category",
    mainNone: "None (it is a main category)",
    hasSubs: "Other categories are under it, so it stays a main category.",
    newPh: "e.g. Men, Women, Boys, Girls",
    add: "Add",
    count: (n: number) => (n === 0 ? "No products yet" : n === 1 ? "1 product" : `${countNum(n)} products`),
    remove: "Delete this category",
    removed: (n: number) => (n ? `Deleted on Save: ${n === 1 ? "its product loses" : `its ${countNum(n)} products lose`} this category` : "Deleted on Save"),
    keep: "Keep it",
    twice: "Another category has this name.",
    empty: "Write a name, or delete this category.",
    max: (n: number) => `Up to ${n} categories.`,
    save: "Save",
    cancel: "Cancel",
    close: "Close",
    ask: "Save these categories?",
    askYes: "Save anyway",
    discountsLose: (names: string[], count: number) => `${count === 1 ? "A discount" : `${countNum(count)} discounts`} on a deleted category will no longer cover it${names.length ? `: ${names.map((x) => `“${x}”`).join(", ")}` : ""}.`,
    listsLose: (names: string[], count: number, emptied: number) =>
      `${count === 1 ? "A product list of your store design (a Product grid or one of its tabs) shows" : `${count} product lists of your store design (Product grids and their tabs) show`} a deleted category.${names.length ? ` ${names.length === 1 ? "List" : "Lists"}: ${names.map((x) => `“${x}”`).join(", ")}.` : ""} ${
        emptied === 0
          ? `${count === 1 ? "It" : "They"} will stop showing its products.`
          : emptied === count
            ? `With no category left that has a product on show, ${count === 1 ? "it" : "they"} will show all your products.`
            : `${emptied === 1 ? "One of them has" : `${emptied} of them have`} no category left with a product on show and will show all your products.`
      } Change ${count === 1 ? "it" : "them"} in the store designer.`,
  },
  ar: {
    open: "التصنيفات",
    title: "تصنيفاتك",
    hint: "التصنيفات التي يعرضها متجرك. أضف تصنيفًا قبل أن تضع فيه منتجات واربطه من قوائم متجرك؛ والاسم الجديد يتغيّر في كل مكان: في منتجاته وخصوماتك وروابط متجرك وقوائمه.",
    none: "لا توجد تصنيفات بعد. أضف أول تصنيف بالأسفل.",
    name: "الاسم",
    nameAr: "الاسم بالعربية",
    nameEn: "الاسم بالإنجليزية",
    oneEnough: "يكفي اسم واحد: يعرضه المتجر باللغتين حتى تكتب الآخر.",
    main: "التصنيف الرئيسي",
    mainNone: "لا شيء (هو تصنيف رئيسي)",
    hasSubs: "تحته تصنيفات أخرى، لذا يبقى تصنيفًا رئيسيًا.",
    newPh: "مثال: رجالي، نسائي، أولاد، بنات",
    add: "إضافة",
    count: (n: number) => (n === 0 ? "لا منتجات فيه بعد" : arCount(n, { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتجًا" })),
    remove: "حذف هذا التصنيف",
    removed: (n: number) => (n ? `يُحذف عند الحفظ: ${n === 1 ? "يفقد منتجه" : n === 2 ? "يفقد منتجاه" : "تفقد منتجاته"} هذا التصنيف` : "يُحذف عند الحفظ"),
    keep: "إبقاؤه",
    twice: "لتصنيف آخر هذا الاسم.",
    empty: "اكتب اسمًا، أو احذف هذا التصنيف.",
    max: (n: number) => `حتى ${arCount(n, { one: "تصنيف واحد", two: "تصنيفين", few: "تصنيفات", many: "تصنيفًا" })}.`,
    save: "حفظ",
    cancel: "إلغاء",
    close: "إغلاق",
    ask: "حفظ هذه التصنيفات؟",
    askYes: "احفظ على أي حال",
    discountsLose: (names: string[], count: number) => `${arCount(count, { one: "خصم", two: "خصمان", few: "خصومات", many: "خصمًا" })} على تصنيف محذوف لن ${count === 1 ? "يشمله" : count === 2 ? "يشملاه" : "تشمله"} بعد الآن${names.length ? `: ${names.map((x) => `«${x}»`).join("، ")}` : ""}.`,
    listsLose: (names: string[], count: number, emptied: number) =>
      `${count === 1 ? "في تصميم متجرك قائمة منتجات (شبكة منتجات أو أحد تبويباتها) تعرض" : `في تصميم متجرك ${arCount(count, { one: "قائمة منتجات واحدة", two: "قائمتا منتجات", few: "قوائم منتجات", many: "قائمة منتجات" })} (شبكات منتجات وتبويباتها) ${count === 2 ? "تعرضان" : "تعرض"}`} تصنيفًا محذوفًا.${names.length ? ` ${names.length === 1 ? "القائمة" : "القوائم"}: ${names.map((x) => `«${x}»`).join("، ")}.` : ""} ${
        emptied === 0
          ? `لن ${count === 2 ? "تعرضا" : "تعرض"} منتجاته بعد الآن.`
          : emptied === count
            ? `ولن يبقى ${count === 2 ? "فيهما" : "فيها"} تصنيف فيه منتج معروض، ${count === 2 ? "فستعرضان" : "فستعرض"} كل منتجاتك.`
            : `${emptied === 1 ? `${count === 2 ? "إحداهما" : "واحدة منها"} لن يبقى فيها تصنيف فيه منتج معروض، فستعرض` : emptied === 2 ? "اثنتان منها لن يبقى فيهما تصنيف فيه منتج معروض، فستعرضان" : `${emptied} منها لن يبقى فيها تصنيف فيه منتج معروض، فستعرض`} كل منتجاتك.`
      } ${count === 2 ? "غيّرهما" : "غيّرها"} من مصمم المتجر.`,
  },
} satisfies Record<Lang, unknown>;

/** The button that opens the list */
export const categoriesButtonWords = (lang: Lang) => words[lang].open;
/** The question before a save that loses links of his store design */
export const categoriesAsk = (lang: Lang) => ({ msg: words[lang].ask, yes: words[lang].askYes });

/* one category as the window edits it; `gone`: deleted on Save; `made`: added in this window, on purpose (kept: the
   store lists it even with no product in it, categories.ts madeCategory) */
type Row = { id: string; ar: string; en: string; main?: string; made?: true; gone?: boolean };
/* a row kept after all ("Keep it"): as it was before he marked it, so it is not a change of its own */
const withoutGone = ({ gone: _gone, ...r }: Row): Row => r;
/* a category as the window's row shows it, untouched */
const rowOf = (c: CategoryItem): Row => ({ id: c.id, ar: c.ar, en: c.en, ...(c.main ? { main: c.main } : {}), ...(c.made ? { made: true as const } : {}) });

/* what he can change on a row: its Arabic name, its English name, its main category (`gone`, his delete, is not a change
   of the category: it is kept as he marked it) */
const ROW_FIELDS = ["ar", "en", "main"] as const;
const fieldOf = (x: Row | CategoryItem, f: (typeof ROW_FIELDS)[number]) => x[f] ?? "";

/** The window's rows once his list changed while it was open (`start`: the list it went by; `fresh`: the list now, renamed,
    deleted or added to in another tab), field by field: each name (and the main category) he changed stays as he typed
    it, every other takes the list as it is now (renamed there: the new name; so editing only the English name keeps the
    other tab's new Arabic name), and his delete mark stays. A row deleted there is gone, never offered back with "Keep
    it", unless he typed in it; a row he added stays. In the order of the list now, his added rows last. The window then
    goes by `fresh`, so its Save changes only what he changed, never putting an old name back. */
export function rebaseCategoryRows(rows: Row[], start: CategoryItem[], fresh: CategoryItem[]): Row[] {
  const was = new Map(start.map((c) => [c.id, c] as const));
  /* the fields he changed on a row of the list he went by */
  const edited = (r: Row) => {
    const c = was.get(r.id);
    return c ? ROW_FIELDS.filter((f) => fieldOf(r, f) !== fieldOf(c, f)) : [];
  };
  const byId = new Map(rows.map((r) => [r.id, r] as const));
  const out = fresh.map((c) => {
    const r = byId.get(c.id);
    const row = rowOf(c);
    if (!r || !was.has(r.id)) return row;
    for (const f of edited(r)) {
      if (f !== "main") row[f] = r[f];
      else if (r.main) row.main = r.main;
      else delete row.main;
    }
    return r.gone ? { ...row, gone: true } : row;
  });
  const now = new Set(fresh.map((c) => c.id));
  /* gone from the list now: kept only when he added it here or typed new names in it */
  for (const r of rows) if (!now.has(r.id) && (!was.has(r.id) || (!r.gone && edited(r).length > 0))) out.push(r);
  return out;
}

/** The products after the categories were renamed or deleted (`r`: categoryRenames): a renamed category takes its new
    name on each product, a deleted one leaves them, the rest stays (the same list when nothing changed) */
export function productsWithCategories(products: Product[], r: CategoryRenames): Product[] {
  if (!r.size) return products;
  let changed = false;
  const next = products.map((x) => {
    const names = renamedCategories(x.categories, r);
    if (names === x.categories) return x;
    const categories = productCategories({ categories: names });
    if (categories.length === x.categories.length && categories.every((c, i) => c === x.categories[i])) return x;
    changed = true;
    return { ...x, categories, category: categories[0] ?? "" };
  });
  return changed ? next : products;
}

/* his saved discounts as kept (any fields), or null */
const COUPONS = "seen-coupons";
function readKey(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}
/* his discounts on categories with the categories renamed (a deleted one left out); the same list when none changed */
function discountsWithCategories(v: unknown, r: CategoryRenames): unknown {
  if (!Array.isArray(v) || !r.size) return v;
  let changed = false;
  const next = v.map((c) => {
    if (!c || typeof c !== "object" || !Array.isArray((c as { cats?: unknown }).cats)) return c;
    const cats = (c as { cats: unknown[] }).cats;
    if (!cats.every((x) => typeof x === "string")) return c;
    const now = renamedCategories(cats as string[], r);
    if (now === cats) return c;
    changed = true;
    return { ...(c as object), cats: now };
  });
  return changed ? next : v;
}

/** What his discounts lose when the categories window deletes categories, said in one sentence ("" when none): each
    discount on categories that loses one of its categories */
export function discountsLosing(r: CategoryRenames, lang: Lang): string {
  const list = readKey(COUPONS);
  if (!Array.isArray(list)) return "";
  const hit = list.filter((c): c is { name?: unknown; code?: unknown; cats: string[] } => {
    const cats = c && typeof c === "object" ? (c as { cats?: unknown }).cats : null;
    return Array.isArray(cats) && cats.some((x) => typeof x === "string" && r.has(x.trim().toLowerCase()) && r.get(x.trim().toLowerCase()) === null);
  });
  if (!hit.length) return "";
  const names = hit.map((c) => (typeof c.name === "string" && c.name.trim()) || (typeof c.code === "string" && c.code.trim()) || "").filter(Boolean);
  return words[lang].discountsLose(Array.from(new Set(names)).slice(0, 5), hit.length);
}

/* the keys that keep his store design as the store shows it or will (the designer's draft, his pages) */
const DESIGN_KEYS = ["seen-storefront", "seen-design-draft", "seen-pages"];

/** What his store design's product lists lose when the categories window deletes categories, said in one sentence (""
    when none): each Product grid (or tab) showing a deleted category, by its title as his store shows it (`onlyLang`:
    a store in one language names it in that one), and whether it will show all the products instead (categoryLinks.ts
    designListsLosing: the store grid's own rule). `products`: his products once saved (productsWithCategories), `list`:
    his categories list once saved; the ones on show are named as the store names them (useStoreData.ts). */
export function listsLosing(r: CategoryRenames, lang: Lang, onlyLang: "ar" | "en" | null, products: Product[], list: CategoryItem[]): string {
  if (![...r.values()].includes(null)) return "";
  const shown = withCategoryNames(products.filter((x) => !x.deletedAt && !x.hidden).map((x) => { const c = productCategories(x); return { id: x.id, category: c[0] ?? "", categories: c }; }), list, lang);
  const { names, count, emptied } = designListsLosing(DESIGN_KEYS.map(readKey), r, shown, list, lang, onlyLang);
  return count ? words[lang].listsLose(names.slice(0, 5), count, emptied) : "";
}

/* the Instagram import's waiting draft (instagramDraft.ts) with each product's categories renamed (a deleted one left
   out); the same value when none changed */
function importDraftWithCategories(v: unknown, r: CategoryRenames): unknown {
  const items = v && typeof v === "object" ? (v as { items?: unknown }).items : null;
  if (!Array.isArray(items)) return v;
  let changed = false;
  const next = items.map((x) => {
    const cats = x && typeof x === "object" ? (x as { categories?: unknown }).categories : null;
    if (!Array.isArray(cats) || !cats.every((c) => typeof c === "string")) return x;
    const now = renamedCategories(cats as string[], r);
    if (now === cats) return x;
    changed = true;
    return { ...(x as object), categories: now };
  });
  return changed ? { ...(v as object), items: next } : v;
}

/** EVERY key of this browser (each sent to the server with the next save: serverSync) that keeps a category by its
    words, besides his products, with how it takes a rename or a delete. The one list: a new place that keeps a category
    name goes here, so the categories window reaches it too and nothing brings an old name back later. */
const CATEGORY_KEYS: [string, (v: unknown, r: CategoryRenames) => unknown][] = [
  /* his discounts on categories */
  [COUPONS, discountsWithCategories],
  /* his store design: the store's, the designer's draft (its design and its unsaved pages) and his pages (their blocks) */
  ...DESIGN_KEYS.map((k): [string, typeof designWithCategoryRenames] => [k, designWithCategoryRenames]),
  /* his saved themes (My themes): each look is a whole design, put on the store again later */
  ["seen-themes", designWithCategoryRenames],
  /* the Instagram import's draft: finishing the import later gives its products their categories */
  [IMPORT_DRAFT_KEY, importDraftWithCategories],
];

/** The ids of the categories of `cands` that only his list names: not made on purpose in this window (the store lists
    those, so a menu can link to them) and named by no key of CATEGORY_KEYS (no discount, store design, saved theme or
    Instagram import draft). Only such a category, with no product in it either, may go without this window (the × under
    a product's categories, a product form closed unsaved: productFields.tsx): taking it out of the list loses nothing,
    so there is nothing to warn about. Any other delete goes through this window, its warnings and applyCategoryChanges. */
export function listOnlyCategories(cands: CategoryItem[]): Set<string> {
  const out = new Set<string>();
  const loose = cands.filter((c) => !madeCategory(c));
  if (!loose.length) return out;
  const kept = CATEGORY_KEYS.map(([k, fn]) => [readKey(k), fn] as const).filter(([v]) => v !== null);
  for (const c of loose) {
    const r = categoryRenames([c], []);
    if (kept.every(([v, fn]) => fn(v, r) === v)) out.add(c.id);
  }
  return out;
}

/** His categories list saved from the window (`list`; `before`: as the window opened): the ONE place a rename or a delete
    reaches everything that keeps a category by its words, so nothing still names the old one: the list itself, his
    products (returned, for the Products page to show) and every key of CATEGORY_KEYS (his discounts on categories, his
    store design saved and in the designer's draft: links to a category, product blocks and their tabs, the menus'
    left-out categories, categoryLinks.ts designWithCategoryRenames; his saved themes; the Instagram import's draft).
    Each is written to this browser's storage, which sends it with the next save (serverSync). */
export function applyCategoryChanges(list: CategoryItem[], before: CategoryItem[], products: Product[]): Product[] {
  const r = categoryRenames(before, list);
  saveCategoryList(list);
  const after = productsWithCategories(products, r);
  if (!r.size) return after;
  const write = (key: string, fn: (v: unknown) => unknown) => {
    const v = readKey(key);
    if (v === null) return;
    const next = fn(v);
    if (next === v) return;
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* storage unavailable: that part keeps the old name */
    }
  };
  if (after !== products) {
    try {
      localStorage.setItem("seen-products", JSON.stringify(after));
    } catch {
      /* storage unavailable: the Products page still shows them, and keeps them with its next save */
    }
  }
  for (const [k, fn] of CATEGORY_KEYS) write(k, (v) => fn(v, r));
  /* a page holding a copy in memory (the designer open in another tab, an open form) takes the same renames, so it never
     writes the old names back (categoryChanges.ts) */
  announceCategoryRenames(r);
  return after;
}

/** What the name typed in the «Add» box makes: its new row, "twice" when the list has that name, "full" when the list
    has no room, null with nothing typed */
export function typedCategory(typed: string, live: Row[]): Row | "twice" | "full" | null {
  const v = cleanLine(typed, NEW_CATEGORY_MAX);
  if (!v) return null;
  if (live.some((r) => [r.ar, r.en].some((n) => cleanLine(n, NEW_CATEGORY_MAX).toLowerCase() === v.toLowerCase()))) return "twice";
  if (live.length >= CATEGORY_LIST_MAX) return "full";
  /* its one name goes in the language its letters are in; with both languages the other box waits for its twin */
  const c = categoryOfName(v, newCategoryId());
  return { id: c.id, ar: c.ar, en: c.en, made: true };
}

export function ProductCategories({ lang, languages, products, onClose, onSave, state, refused = false, asking = false }: {
  lang: Lang;
  /* the languages the store shows (its «لغة المتجر» / "Store language": storeEnglish.ts): both, an Arabic and an English
     name for each; one, a name in it */
  languages: StoreLanguage;
  products: Product[];
  onClose: () => void;
  /* the list and the products as they are once saved (Products.tsx keeps both and sends them); `applied`: called once
     the list was put on everything (applyCategoryChanges), with that list */
  onSave: (list: CategoryItem[], before: CategoryItem[], applied: (list: CategoryItem[]) => void) => void;
  state: SaveState;
  /* the server did not keep the last Save (useSendSave.ts): leaving asks */
  refused?: boolean;
  /* the page's own question is open over this window: Escape answers that one only */
  asking?: boolean;
}) {
  const w = words[lang];
  /* the list as everything names it now: as the window opened, then the list its last Save put on everything. A Save
     changes only what differs from it, so each rename or delete is made once: "Try again" after a failed send (or a
     second Save) renames nothing again, and only his new edits are changes */
  const [start, setStart] = useState(() => loadCategoryList(products));
  const [rows, setRows] = useState<Row[]>(() => start.map(rowOf));
  /* his list changed while the window is open (another tab renamed, deleted or added one; its products changed): the
     window goes on from the list as it is now, keeping what he typed (rebaseCategoryRows) */
  const fresh = useCategoryItems(products);
  const startNow = useRef(start);
  startNow.current = start;
  useEffect(() => {
    const s = startNow.current;
    if (sameJson(fresh) === sameJson(s)) return;
    setRows((all) => rebaseCategoryRows(all, s, fresh));
    setStart(fresh);
  }, [fresh]);
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const live = rows.filter((r) => !r.gone);
  const clean = (v: string) => cleanLine(v, NEW_CATEGORY_MAX);
  /* its names as they will be saved, and the one it is called by here */
  const namesOf = (r: Row) => [clean(r.ar), clean(r.en)].filter(Boolean).map((n) => n.toLowerCase());
  const nameOf = (r: Row) => (lang === "ar" ? clean(r.ar) || clean(r.en) : clean(r.en) || clean(r.ar));
  /* each name once in the whole list (any case); its own two names may be the same word */
  const twice = (r: Row) => live.some((o) => o.id !== r.id && namesOf(o).some((n) => namesOf(r).includes(n)));
  const problem = (r: Row) => (r.gone ? "" : !namesOf(r).length ? w.empty : twice(r) ? w.twice : "");
  const both = languages === "both";
  /* the one name of a store in one language: the name he has in it (an older category may have only the other one),
     chosen once per row (oneNameField), and again only if the store's language changes while the window is open */
  const pins = useRef({ languages, map: new Map<string, "ar" | "en">() });
  if (pins.current.languages !== languages) pins.current = { languages, map: new Map() };
  const oneField = (r: Row): "ar" | "en" => oneNameField(pins.current.map, langOr(languages), r);
  /* its main category while that one stays (deleted, or under another itself: none) */
  const mainOf = (r: Row) => {
    const m = r.main ? live.find((o) => o.id === r.main) : undefined;
    return m && !m.main ? m.id : "";
  };
  /* the categories under it: it can't go under another (one level) */
  const hasSubs = (r: Row) => live.some((o) => o.id !== r.id && mainOf(o) === r.id);
  const count = (id: string) => {
    const c = start.find((x) => x.id === id);
    return c ? products.filter((x) => !x.deletedAt && x.categories.some((n) => !!categoryItemOf(n, [c]))).length : 0;
  };
  const edit = (id: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  /* why the typed name was not added, until he changes it */
  const [typedBad, setTypedBad] = useState<"twice" | "full" | null>(null);
  const typedBox = useRef<HTMLInputElement>(null);
  /* the typed name as a row of the list; false when it can't be added (said under its box) */
  const takeTyped = (): Row | null | false => {
    const r = typedCategory(typed, live);
    if (typeof r === "string") {
      setTypedBad(r);
      typedBox.current?.focus();
      return false;
    }
    if (r) setRows((all) => [...all, r]);
    setTyped("");
    setTypedBad(null);
    return r;
  };
  const add = () => void takeTyped();
  const save = () => {
    setTried(true);
    if (live.some((r) => problem(r))) return;
    /* not again while it is sending or has just been saved (the window then closes) */
    if (state === "loading" || state === "success") return;
    /* a name still in the «Add» box is added first, never dropped */
    const more = takeTyped();
    if (more === false) return;
    onSave((more ? [...live, more] : live).map((r) => ({ id: r.id, ar: clean(r.ar), en: clean(r.en), ...(mainOf(r) ? { main: mainOf(r) } : {}), ...(r.made ? { made: true as const } : {}) })), start, applied);
  };
  /* The list his Save put on everything (`list`; the products, his discounts and his store design took it already, even
     when sending it then fails): the window goes on from it, so it only offers what can still be undone. A category it
     deleted is gone from the rows (no "Keep it": its products, discounts and lists lost it already, so keeping it would
     bring it back empty, with no warning); the next Save changes only what differs from it. Any row he changed since stays
     as he typed it. */
  const applied = (list: CategoryItem[]) => {
    const was = new Set(start.map((c) => c.id));
    const now = new Set(list.map((c) => c.id));
    setRows((all) => all.filter((r) => now.has(r.id) || !was.has(r.id)));
    setStart(list);
  };
  /* the names as a Save would keep them, against the list it opened with (or last saved) */
  const key = (all: Row[]) => JSON.stringify(all.map((r) => [r.id, clean(r.ar), clean(r.en), r.main && all.some((o) => o.id === r.main) ? r.main : ""]));
  const leave = useLeaveGuard(state !== "success" && (refused || typed.trim() !== "" || key(live) !== key(start.map(rowOf))));
  const close = () => leave(onClose);
  /* nothing typed while it saves, or as it closes, is lost: the fields wait */
  const hold = useSaveHold(state === "loading" || state === "success");
  const footer = (
    <>
      <StatefulButton type="button" state={state} disabled={state === "success"} onClick={save} className="pp-btn pp-btn--ink">{w.save}</StatefulButton>
      <button type="button" onClick={close} className="pp-btn pp-btn--ghost">{w.cancel}</button>
    </>
  );
  return (
    <DashModal title={w.title} onClose={close} locked={asking} footer={footer} labelId="pp-cats-title" closeLabel={w.close}>
      <div ref={hold}>
      <p className="text-[13px] leading-relaxed text-dk-muted">{w.hint}</p>
      {both && <p className="mt-1 text-[12.5px] leading-relaxed text-dk-muted">{w.oneEnough}</p>}
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-dk-muted">{w.none}</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {rows.map((r) => {
            const n = count(r.id);
            const bad = tried || twice(r) ? problem(r) : "";
            return (
              <li key={r.id} className="rounded-2xl border border-dk-line p-3">
                {r.gone ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 text-sm">
                      <b dir="auto" className="font-semibold text-dk-muted line-through">{nameOf(r)}</b>
                      <span className="ms-2 text-[12.5px] text-dk-muted">{w.removed(n)}</span>
                    </span>
                    <button type="button" onClick={() => setRows((all) => all.map((x) => (x.id === r.id ? withoutGone(x) : x)))} className="pp-btn pp-btn--ghost pp-btn--sm">{w.keep}</button>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      {both ? (
                        /* the Arabic name and the English one, side by side (one under the other on a phone) */
                        <div className="grid gap-2 sm:grid-cols-2">
                          <label className="block">
                            <span className="mb-1 block text-[12px] text-dk-muted">{w.nameAr}</span>
                            <input value={r.ar} onChange={(e) => edit(r.id, { ar: e.target.value })} maxLength={NEW_CATEGORY_MAX} aria-invalid={!!bad} dir="rtl" lang="ar" className={`pp-field ${bad ? "bad" : ""}`} />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-[12px] text-dk-muted">{w.nameEn}</span>
                            <input value={r.en} onChange={(e) => edit(r.id, { en: e.target.value })} maxLength={NEW_CATEGORY_MAX} aria-invalid={!!bad} dir="ltr" lang="en" className={`pp-field ${bad ? "bad" : ""}`} />
                          </label>
                        </div>
                      ) : (
                        <label className="block">
                          <span className="sr-only">{w.name}</span>
                          <input value={r[oneField(r)]} onChange={(e) => edit(r.id, { [oneField(r)]: e.target.value })} maxLength={NEW_CATEGORY_MAX} aria-label={w.name} aria-invalid={!!bad} dir="auto" className={`pp-field ${bad ? "bad" : ""}`} />
                        </label>
                      )}
                      {/* the main category it sits under (the ones that are under none, never itself) */}
                      {live.length > 1 && (
                        <label className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="text-[12px] text-dk-muted">{w.main}</span>
                          <select value={mainOf(r)} disabled={hasSubs(r)} onChange={(e) => edit(r.id, { main: e.target.value || undefined })} className="pp-field h-9 min-w-0 flex-1 py-1 text-[13px] disabled:opacity-60">
                            <option value="">{w.mainNone}</option>
                            {live.filter((o) => o.id !== r.id && !mainOf(o) && nameOf(o)).map((o) => (
                              <option key={o.id} value={o.id}>{nameOf(o)}</option>
                            ))}
                          </select>
                          {hasSubs(r) && <span className="w-full text-[12px] text-dk-muted">{w.hasSubs}</span>}
                        </label>
                      )}
                      <span className="mt-1 block text-[12px] text-dk-muted">{w.count(n)}</span>
                      {bad && <span role="alert" className="mt-1 block text-[12.5px] text-[#c0362c]">{bad}</span>}
                    </div>
                    <button type="button" onClick={() => edit(r.id, { gone: true })} aria-label={`${w.remove}: ${nameOf(r)}`} title={w.remove} className={`${both ? "mt-6" : "mt-1.5"} grid h-8 w-8 shrink-0 place-items-center rounded-full border border-dk-line bg-white text-dk-muted transition hover:border-dk-ink-2 hover:text-dk-ink`}>
                      <XIcon />
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {live.length < CATEGORY_LIST_MAX || typed.trim() ? (
        <div className="mt-4 flex items-center gap-2">
          <input
            ref={typedBox}
            value={typed}
            onChange={(e) => { setTyped(e.target.value); setTypedBad(null); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder={w.newPh}
            aria-label={w.newPh}
            maxLength={NEW_CATEGORY_MAX}
            dir="auto"
            data-autofocus
            aria-invalid={!!typedBad}
            aria-describedby={typedBad ? "pp-cats-new-e" : undefined}
            className={`pp-field ${typedBad ? "bad" : ""}`}
          />
          <button type="button" onClick={add} className="pp-btn pp-btn--ghost pp-btn--sm shrink-0">{w.add}</button>
        </div>
      ) : (
        <p className="mt-4 text-[12.5px] text-dk-muted">{w.max(CATEGORY_LIST_MAX)}</p>
      )}
      </div>
      {typedBad && <p id="pp-cats-new-e" role="alert" className="mt-1 text-[12.5px] text-[#c0362c]">{typedBad === "full" ? w.max(CATEGORY_LIST_MAX) : w.twice}</p>}
    </DashModal>
  );
}
