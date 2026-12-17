"use client";

/* «التصنيفات» / "Categories" on the Products page (owner, 17 Dec 2026, decision #20): his categories list in one small
   window, to add a category before any product is in it (the store lists it, so a menu can link to it), rename one (on
   every product in it) or delete one (its products lose it). Nothing changes until Save; Cancel leaves it as it was.
   A store in both languages gets an Arabic and an English name for each (decision #19); the store shows the one of the
   shopper's language, or the one name he wrote when he wrote only one. A store in Arabic only gets one name.
   Each category can sit under a main category (decision #18): the store's menus, side menu and filters show it there,
   and the main category's page shows its products too. One level: a main category is under none.
   The list is kept as "seen-categories" (storefront/categories.ts CategoryItem); products keep naming their categories
   by their words (productFields.tsx categoryKey). */

import { useState } from "react";
import type { Lang } from "./content";
import { DashModal } from "./DashModal";
import { StatefulButton, type SaveState } from "./StatefulButton";
import { NEW_CATEGORY_MAX, productCategories, type Product } from "./records";
import { cleanLine } from "./safe";
import { CATEGORY_LIST_MAX, categoryItemOf, categoryOfName, type CategoryItem } from "./storefront/categories";
import { categoryKey, loadCategoryList, newCategoryId, XIcon } from "./productFields";

const words = {
  en: {
    open: "Categories",
    title: "Your categories",
    hint: "The categories your store shows. Add one before any product is in it and link to it from your menus; a new name changes it on every product in it.",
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
    count: (n: number) => (n === 0 ? "No products yet" : n === 1 ? "1 product" : `${n} products`),
    remove: "Delete this category",
    removed: (n: number) => (n ? `Deleted on Save: ${n === 1 ? "its product loses" : `its ${n} products lose`} this category` : "Deleted on Save"),
    keep: "Keep it",
    twice: "Another category has this name.",
    empty: "Write a name, or delete this category.",
    max: (n: number) => `Up to ${n} categories.`,
    save: "Save",
    cancel: "Cancel",
    close: "Close",
    ask: "Save these categories?",
    askYes: "Save anyway",
  },
  ar: {
    open: "التصنيفات",
    title: "تصنيفاتك",
    hint: "التصنيفات التي يعرضها متجرك. أضف تصنيفًا قبل أن تضع فيه منتجات واربطه من قوائم متجرك؛ والاسم الجديد يتغيّر في كل منتجاته.",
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
    count: (n: number) => (n === 0 ? "لا منتجات فيه بعد" : n === 1 ? "منتج واحد" : n === 2 ? "منتجان" : n <= 10 ? `${n} منتجات` : `${n} منتجًا`),
    remove: "حذف هذا التصنيف",
    removed: (n: number) => (n ? `يُحذف عند الحفظ: ${n === 1 ? "يفقد منتجه" : n === 2 ? "يفقد منتجاه" : "تفقد منتجاته"} هذا التصنيف` : "يُحذف عند الحفظ"),
    keep: "إبقاؤه",
    twice: "لتصنيف آخر هذا الاسم.",
    empty: "اكتب اسمًا، أو احذف هذا التصنيف.",
    max: (n: number) => `حتى ${n} تصنيفًا.`,
    save: "حفظ",
    cancel: "إلغاء",
    close: "إغلاق",
    ask: "حفظ هذه التصنيفات؟",
    askYes: "احفظ على أي حال",
  },
} satisfies Record<Lang, unknown>;

/** The button that opens the list */
export const categoriesButtonWords = (lang: Lang) => words[lang].open;
/** The question before a save that loses links of his store design */
export const categoriesAsk = (lang: Lang) => ({ msg: words[lang].ask, yes: words[lang].askYes });

/* one category as the window edits it; `gone`: deleted on Save */
type Row = { id: string; ar: string; en: string; main?: string; gone?: boolean };

/** The products after the list changed from `before` to `after`: a renamed category takes its new name on each product,
    a deleted one leaves them, the rest stays (the same list when nothing changed) */
export function productsWithCategories(products: Product[], before: CategoryItem[], after: CategoryItem[]): Product[] {
  let changed = false;
  const next = products.map((x) => {
    const names = x.categories.flatMap((n) => {
      const was = categoryItemOf(n, before);
      if (!was) return [n];
      const now = after.find((c) => c.id === was.id);
      if (!now) return [];
      /* the name of the same language when it still has one, else its name */
      const k = n.trim().toLowerCase();
      if (was.ar && was.ar.trim().toLowerCase() === k && now.ar) return [now.ar];
      if (was.en && was.en.trim().toLowerCase() === k && now.en) return [now.en];
      return [categoryKey(now)];
    });
    const categories = productCategories({ categories: names });
    if (categories.length === x.categories.length && categories.every((c, i) => c === x.categories[i])) return x;
    changed = true;
    return { ...x, categories, category: categories[0] ?? "" };
  });
  return changed ? next : products;
}

export function ProductCategories({ lang, both, products, onClose, onSave, state }: {
  lang: Lang;
  /* the store shows both languages (its English on: storeEnglish.ts): an Arabic and an English name for each */
  both: boolean;
  products: Product[];
  onClose: () => void;
  /* the list and the products as they are once saved (Products.tsx keeps both and sends them) */
  onSave: (list: CategoryItem[], before: CategoryItem[]) => void;
  state: SaveState;
}) {
  const w = words[lang];
  const [start] = useState(() => loadCategoryList(products));
  const [rows, setRows] = useState<Row[]>(() => start.map((c) => ({ id: c.id, ar: c.ar, en: c.en, ...(c.main ? { main: c.main } : {}) })));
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
  /* the one name of a store in Arabic only: the name he has (an older category may have only an English one) */
  const oneField = (r: Row): "ar" | "en" => (r.ar || !r.en ? "ar" : "en");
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
  const add = () => {
    const v = cleanLine(typed, NEW_CATEGORY_MAX);
    if (!v || live.length >= CATEGORY_LIST_MAX || live.some((r) => namesOf(r).includes(v.toLowerCase()))) return;
    /* its one name goes in the language its letters are in; with both languages the other box waits for its twin */
    const c = categoryOfName(v, newCategoryId());
    setRows((all) => [...all, { id: c.id, ar: c.ar, en: c.en }]);
    setTyped("");
  };
  const save = () => {
    setTried(true);
    if (live.some((r) => problem(r))) return;
    onSave(live.map((r) => ({ id: r.id, ar: clean(r.ar), en: clean(r.en), ...(mainOf(r) ? { main: mainOf(r) } : {}) })), start);
  };
  const footer = (
    <>
      <StatefulButton type="button" state={state} onClick={save} className="pp-btn pp-btn--ink">{w.save}</StatefulButton>
      <button type="button" onClick={onClose} className="pp-btn pp-btn--ghost">{w.cancel}</button>
    </>
  );
  return (
    <DashModal title={w.title} onClose={onClose} footer={footer} labelId="pp-cats-title" closeLabel={w.close}>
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
                    <button type="button" onClick={() => edit(r.id, { gone: false })} className="pp-btn pp-btn--ghost pp-btn--sm">{w.keep}</button>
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
      {live.length < CATEGORY_LIST_MAX ? (
        <div className="mt-4 flex items-center gap-2">
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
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
            className="pp-field"
          />
          <button type="button" onClick={add} className="pp-btn pp-btn--ghost pp-btn--sm shrink-0">{w.add}</button>
        </div>
      ) : (
        <p className="mt-4 text-[12.5px] text-dk-muted">{w.max(CATEGORY_LIST_MAX)}</p>
      )}
    </DashModal>
  );
}
