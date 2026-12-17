"use client";

/* «التصنيفات» / "Categories" on the Products page (owner, 17 Dec 2026, decision #20): his categories list in one small
   window, to add a category before any product is in it (the store lists it, so a menu can link to it), rename one (on
   every product in it) or delete one (its products lose it). Nothing changes until Save; Cancel leaves it as it was.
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
type Row = { id: string; name: string; gone?: boolean };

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

export function ProductCategories({ lang, products, onClose, onSave, state }: {
  lang: Lang;
  products: Product[];
  onClose: () => void;
  /* the list and the products as they are once saved (Products.tsx keeps both and sends them) */
  onSave: (list: CategoryItem[], before: CategoryItem[]) => void;
  state: SaveState;
}) {
  const w = words[lang];
  const [start] = useState(() => loadCategoryList(products));
  const [rows, setRows] = useState<Row[]>(() => start.map((c) => ({ id: c.id, name: c.ar || c.en })));
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const live = rows.filter((r) => !r.gone);
  const nameOf = (r: Row) => cleanLine(r.name, NEW_CATEGORY_MAX);
  /* each name once in the whole list (any case) */
  const twice = (r: Row) => !!nameOf(r) && live.some((o) => o.id !== r.id && nameOf(o).toLowerCase() === nameOf(r).toLowerCase());
  const problem = (r: Row) => (r.gone ? "" : !nameOf(r) ? w.empty : twice(r) ? w.twice : "");
  const count = (id: string) => {
    const c = start.find((x) => x.id === id);
    return c ? products.filter((x) => !x.deletedAt && x.categories.some((n) => !!categoryItemOf(n, [c]))).length : 0;
  };
  const edit = (id: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const add = () => {
    const v = cleanLine(typed, NEW_CATEGORY_MAX);
    if (!v || live.length >= CATEGORY_LIST_MAX || live.some((r) => nameOf(r).toLowerCase() === v.toLowerCase())) return;
    setRows((all) => [...all, { id: newCategoryId(), name: v }]);
    setTyped("");
  };
  const save = () => {
    setTried(true);
    if (live.some((r) => problem(r))) return;
    onSave(live.map((r) => categoryOfName(nameOf(r), r.id)), start);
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
                    <label className="min-w-0 flex-1">
                      <span className="sr-only">{w.name}</span>
                      <input value={r.name} onChange={(e) => edit(r.id, { name: e.target.value })} maxLength={NEW_CATEGORY_MAX} aria-label={w.name} aria-invalid={!!bad} dir="auto" className={`pp-field ${bad ? "bad" : ""}`} />
                      <span className="mt-1 block text-[12px] text-dk-muted">{w.count(n)}</span>
                      {bad && <span role="alert" className="mt-1 block text-[12.5px] text-[#c0362c]">{bad}</span>}
                    </label>
                    <button type="button" onClick={() => edit(r.id, { gone: true })} aria-label={`${w.remove}: ${nameOf(r)}`} title={w.remove} className="mt-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-dk-line bg-white text-dk-muted transition hover:border-dk-ink-2 hover:text-dk-ink">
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
