"use client";

/* The Products page's own fields and icons (components/Products.tsx), shared with the Instagram import's product editor
   (components/InstagramReview.tsx), so both edit a product the same way: the field label with its *, the categories
   picker, the two-tone icons, and how a saved amount shows in a box. Their look is components/products.css (inside .pp
   or .pp-ov). */

import { useEffect, useMemo, useRef, useState } from "react";
import { productsCopy } from "./productsContent";
import { NEW_CATEGORY_MAX, PRODUCT_MAX, type Product } from "./records";
import { cleanLine } from "./safe";
import type { Lang } from "./content";
import { merchantMoney } from "./moneyText";
import { CATEGORY_LIST_MAX, categoryItemOf, categoryKey, categoryLabel, categoryOfName, cleanCategoryList, keptInList, type CategoryItem } from "./storefront/categories";
import { offerUndo } from "./undo";
import { listOnlyCategories } from "./ProductCategories";
import { useKind } from "./store/memory";
import { onCategoryRenames } from "./categoryChanges";
import { storageEventIs } from "./demoSandbox";

/* A saved amount as the box shows it when the product opens: two decimals like the mock-up ("38.00"), three when it has fils */
export const amountText = (n: number | null) => (n === null ? "" : merchantMoney(n).replace(/,/g, ""));

/* ---------- icons: the mock-up's Keyline icons, two-tone (the icon rule: Dark line, one Lavender-tint shape) ---------- */
export function Ico({ d, tint, size = 20 }: { d: string; tint?: string; size?: number }) {
  return (
    <svg className="pp-i2" viewBox="0 0 24 24" width={size} height={size} fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      {tint && <path className="tn" d={tint} />}
      <path d={d} />
    </svg>
  );
}
const FUNNEL = "M3.2903 4.7025C2.6666 4.0707 3.1142 3 4.002 3L19.998 3C20.8858 3 21.3334 4.0707 20.7097 4.7025L14.2883 11.2079C14.1036 11.3951 14 11.6474 14 11.9104L14 18.4997C14 18.8146 13.8516 19.1112 13.5996 19.3L11.5996 20.7985C10.9403 21.2925 10 20.822 10 19.9982L10 11.9104C10 11.6474 9.8964 11.3951 9.7117 11.2079L3.2903 4.7025C2.6666 4.0707 3.1142 3 4.002 3Z";
const BOX_TINT = "M12.9075 2.2178L20.9075 6.2914C21.5779 6.6328 22 7.3214 22 8.0737L22 15.9263C22 16.6786 21.5779 17.3672 20.9075 17.7086L12.9075 21.7822C12.3373 22.0726 11.6627 22.0726 11.0925 21.7822L3.0925 17.7086C2.4221 17.3672 2 16.6786 2 15.9263L2 8.0737C2 7.3214 2.4221 6.6328 3.0925 6.2914L11.0925 2.2178C11.6627 1.9274 12.3373 1.9274 12.9075 2.2178Z";
export const IC = {
  box: { d: `M2.3084 7.0066L12 12M12 12L21.6916 7.0066M12 12L12 22M7 4.3017L17 9.4239${BOX_TINT}`, tint: BOX_TINT },
  search: { d: "M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10ZM15 15L21 21", tint: "M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10Z" },
  funnel: { d: FUNNEL, tint: FUNNEL },
  star: { d: "M11.5349 2.3165C11.6102 2.1255 11.7947 2 12 2C12.2053 2 12.3898 2.1255 12.4651 2.3165L14.8592 8.3875C14.9289 8.5643 15.0929 8.6863 15.2822 8.7023L21.5421 9.2315C21.801 9.2534 22 9.4699 22 9.7298C22 9.8712 21.9401 10.006 21.8352 10.1008L17.0274 14.4444C16.9225 14.5392 16.8626 14.674 16.8626 14.8154C16.8626 14.8525 16.8667 14.8895 16.8749 14.9257L18.3368 21.3897C18.345 21.4259 18.3491 21.4629 18.3491 21.5C18.3491 21.7761 18.1253 22 17.8491 22C17.7531 22 17.6591 21.9723 17.5784 21.9203L12.2708 18.5012C12.19 18.4492 12.096 18.4215 12 18.4215C11.904 18.4215 11.81 18.4492 11.7292 18.5012L6.4216 21.9203C6.3409 21.9723 6.2469 22 6.1509 22C5.8747 22 5.6509 21.7761 5.6509 21.5C5.6509 21.4629 5.655 21.4259 5.6632 21.3897L7.1251 14.9257C7.1333 14.8895 7.1374 14.8525 7.1374 14.8154C7.1374 14.674 7.0775 14.5392 6.9726 14.4444L2.1648 10.1008C2.0599 10.006 2 9.8712 2 9.7298C2 9.4699 2.199 9.2534 2.4579 9.2315L8.7178 8.7023C8.9071 8.6863 9.0711 8.5643 9.1408 8.3875L11.5349 2.3165Z" },
  trash: { d: "M10 2H14M4 7H20M6 7H18V19C18 20.6569 16.6569 22 15 22H9C7.34315 22 6 20.6569 6 19V7ZM10 11L10 18M14 11L14 18", tint: "M6 7H18V19C18 20.6569 16.6569 22 15 22H9C7.34315 22 6 20.6569 6 19V7Z" },
  up: { d: "M12 14V3M8 7L12 3L16 7M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18", tint: "M4 18H20V19C20 20.1046 19.1046 21 18 21H6C4.89543 21 4 20.1046 4 19Z" },
};
export const XIcon = () => <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 7L17 17M17 7L7 17" /></svg>;

/** A field's label, with the purple * when it must be filled */
export function Lbl({ id, children, required = false, opt }: { id?: string; children: React.ReactNode; required?: boolean; opt?: string }) {
  const inner = (
    <>
      {children}
      {required && <> <b className="pp-req">*</b></>}
      {opt && <> <span className="pp-opt">{opt}</span></>}
    </>
  );
  return id ? <label htmlFor={id} className="pp-lb">{inner}</label> : <span className="pp-lb">{inner}</span>;
}

/* His own categories (بنطلون، جينز، تيشرت…): he makes them once and picks one or more for each product. Kept as his
   categories list ("seen-categories": storefront/categories.ts CategoryItem, edited whole on the Products page's
   «التصنيفات» list, ProductCategories.tsx), with the categories his products already have. */
const CATS = "seen-categories";

/** A new category's id: never one another category had */
export const newCategoryId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
/** The name a product keeps for a category of the list (a product names its categories by their words) */
export { categoryKey };

/** His saved list as saved (checked), with nothing added */
export function savedCategoryList(): CategoryItem[] {
  try {
    return cleanCategoryList(JSON.parse(localStorage.getItem(CATS) ?? "[]"));
  } catch {
    return [];
  }
}
/** Keeps his list: only the categories he made (and any that holds more than a product's name: keptInList). One that
    only a product had, or a name of an older list, is not kept: the products name it, so it is read again from them
    while one has it (loadCategoryList), and the store lists it only while a product on show is in it (storeCategories) */
export function saveCategoryList(list: CategoryItem[]) {
  try {
    localStorage.setItem(CATS, JSON.stringify(list.filter((c) => keptInList(c, list))));
  } catch {
    /* storage unavailable */
  }
  for (const fn of [...savedHere]) fn();
}

/* the pages of this tab showing his list (watchCategoryList), told when it is saved here */
const savedHere = new Set<() => void>();

/** Calls `fn` whenever his categories list may have changed: saved in this tab (a product form's picker, the categories
    window), saved in another tab of this browser, or renamed or deleted by his categories window (categoryChanges.ts);
    returns the way to stop. A page showing or picking from his list reads it again then (useCategoryItems), so it never
    offers a category that was renamed or deleted, nor writes an old copy of the list back. */
export function watchCategoryList(fn: () => void): () => void {
  const onStorage = (e: StorageEvent) => (e.key === null || storageEventIs(e, CATS)) && fn();
  savedHere.add(fn);
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  const stop = onCategoryRenames(fn);
  return () => {
    savedHere.delete(fn);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
    stop();
  };
}

/** His categories list as it is now (with `products`: loadCategoryList, else as saved: savedCategoryList), read again
    whenever it may have changed (watchCategoryList): the one way a page holds his list, never a copy read once */
export function useCategoryItems(products?: Product[]): CategoryItem[] {
  const [seen, setSeen] = useState(0);
  useEffect(() => watchCategoryList(() => setSeen((n) => n + 1)), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (products ? loadCategoryList(products) : savedCategoryList()), [products, seen]);
}

/** His categories list as the Products page shows it: the saved list, then each category a product has that the list
    has not (an older product, an Instagram import), as a category of that one name */
export function loadCategoryList(products: Product[]): CategoryItem[] {
  const out = savedCategoryList();
  for (const n of products.filter((x) => !x.deletedAt).flatMap((x) => x.categories)) {
    if (categoryItemOf(n, out)) continue;
    let id = `n:${n.trim().toLowerCase()}`.slice(0, 60);
    while (out.some((c) => c.id === id)) id = `${id.slice(0, 54)}${Math.random().toString(36).slice(2, 6)}`;
    out.push(categoryOfName(n, id));
  }
  return out;
}

/** Whether a category typed in the box has no room on this product: it has the most it may, and this isn't one of them */
export function categoryOver(value: string[], typed: string, list: CategoryItem[]): boolean {
  const v = cleanLine(typed, NEW_CATEGORY_MAX);
  if (!v || value.length < PRODUCT_MAX.categories) return false;
  const c = categoryItemOf(v, list);
  return !(c ? value.some((x) => !!categoryItemOf(x, [c])) : value.includes(v));
}

/** The categories of a product: his categories as chips to pick (as many as he wants; a picked one is tinted with ✓), a
    box to make a new one, and × only on the ones no product uses, not picked here and named only by his list (not made
    in the categories window, in no discount or store design: listOnlyCategories), so deleting one loses nothing; any
    other is deleted in the categories window, with its warnings. None picked: the store shows the product under «أخرى». A category shows its name in `lang` (else its one
    name); the product keeps the category's name (categoryKey), and a name it had before still counts as that category.
    `forgetUnsaved`: only the Products form, whose Cancel throws the product away, asks for its new categories to go again
    when it closes unsaved; the Instagram import's editor closes with its product still waiting in the review (saved
    later), so the categories made there stay. */
export function CategoryPicker({ lang, value, onChange, onTyped, products, words, forgetUnsaved = false }: { lang: Lang; value: string[]; onChange: (v: string[]) => void; onTyped: (v: string) => void; products: Product[]; words: { catNewPh: string; catAdd: string; catNone: string; catRemove: string }; forgetUnsaved?: boolean }) {
  /* his list as it is now: a rename or delete made meanwhile (another tab, the categories window) shows at once */
  const list = useCategoryItems(products);
  const [typed, setTyped] = useState("");
  /* The categories made in this opening of the form: when it closes without a product keeping one (Cancel, or leaving
     without saving), that new category goes again, so the next new product's list doesn't offer a choice from a form he
     threw away (designer notes: categories picked in a cancelled form showed up again). Saved on a product, it stays. */
  const madeHere = useRef<string[]>([]);
  useEffect(
    () => () => {
      const made = madeHere.current;
      if (!made.length) return;
      try {
        const kept = JSON.parse(localStorage.getItem("seen-products") ?? "[]") as { deletedAt?: unknown; categories?: unknown; category?: unknown }[];
        const used = (Array.isArray(kept) ? kept : []).filter((x) => x && !x.deletedAt).flatMap((x) => [...(Array.isArray(x.categories) ? x.categories : []), x.category]).filter((c): c is string => typeof c === "string");
        const saved = savedCategoryList();
        /* only one nothing else names yet (listOnlyCategories): one a discount or his store design took meanwhile stays */
        const loose = listOnlyCategories(saved.filter((c) => made.includes(c.id)));
        const next = saved.filter((c) => !(loose.has(c.id) && !used.some((n) => categoryItemOf(n, [c]))));
        if (next.length !== saved.length) saveCategoryList(next);
      } catch {
        /* storage unavailable: it stays in the list, where × removes it */
      }
    },
    [],
  );
  const input = useRef<HTMLInputElement>(null);
  /* he picked one more than a product may have: said until he unpicks one */
  const [asked, setAsked] = useState(false);
  const full = value.length >= PRODUCT_MAX.categories;
  useEffect(() => {
    if (!full) setAsked(false);
  }, [full]);
  const over = full && (asked || categoryOver(value, typed, list));
  /* a change to his list is made on the list as saved NOW, read again at that moment, never on a copy this form holds: a
     rename, delete or new category made meanwhile in another tab stays (the list shown follows: useCategoryItems) */
  const keep = (change: (now: CategoryItem[]) => CategoryItem[]) => saveCategoryList(change(loadCategoryList(products)));
  const isOn = (c: CategoryItem) => value.some((v) => !!categoryItemOf(v, [c]));
  const add = () => {
    const v = cleanLine(typed, NEW_CATEGORY_MAX);
    /* nothing typed: the box gets the keyboard, as in the mock-up */
    if (!v) return input.current?.focus();
    const now = loadCategoryList(products);
    /* no room for it: what he typed stays in the box, nothing is made, and the line under it says why */
    if (categoryOver(value, v, now)) {
      setAsked(true);
      return input.current?.focus();
    }
    let c = categoryItemOf(v, now);
    if (!c && now.length < CATEGORY_LIST_MAX) {
      const made = categoryOfName(v, newCategoryId());
      c = made;
      keep((cur) => [...cur, made]);
      if (forgetUnsaved) madeHere.current = [...madeHere.current, c.id];
    }
    /* a new category is picked for this product, with the ones already picked */
    const name = c ? categoryKey(c) : v;
    if (!(c ? isOn(c) : value.includes(v)) && value.length < PRODUCT_MAX.categories) onChange([...value, name]);
    setTyped("");
    onTyped("");
    input.current?.focus();
  };
  const used = (c: CategoryItem) => products.some((x) => !x.deletedAt && x.categories.some((n) => !!categoryItemOf(n, [c])));
  /* the ones only his list names (ProductCategories.tsx listOnlyCategories): not made on purpose in the categories
     window, and no discount or store design names them. Any other delete goes through that window, which says first
     what the delete changes and puts it on everything (applyCategoryChanges): its × is not offered here */
  const discounts = useKind("discounts");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const loose = useMemo(() => listOnlyCategories(list), [list, discounts]);
  /* a category no product uses goes at once, with an Undo that puts it back where it was (if it isn't back already) */
  const drop = (c: CategoryItem) => {
    const at = list.findIndex((x) => x.id === c.id);
    keep((cur) => cur.filter((x) => x.id !== c.id));
    offerUndo({
      scope: "products",
      label: (l) => productsCopy[l].undoCat(categoryLabel(c, l)),
      undo: () => {
        const saved = savedCategoryList();
        if (saved.some((x) => x.id === c.id || [c.ar, c.en].some((n) => n && categoryItemOf(n, [x])))) return false;
        saveCategoryList([...saved.slice(0, at), c, ...saved.slice(at)]);
        return true;
      },
    });
  };
  const toggle = (c: CategoryItem) => {
    if (isOn(c)) return onChange(value.filter((v) => !categoryItemOf(v, [c])));
    if (full) return setAsked(true);
    onChange([...value, categoryKey(c)]);
  };
  /* his list and every category this product has: one picked here always shows, ticked, so it can be unticked, even when
     it is no longer in the list (removed in another tab or another product's form, or the browser's list was cleared) */
  const chips = [...list, ...value.filter((v) => !categoryItemOf(v, list)).map((v) => categoryOfName(v, `v:${v}`))];
  return (
    <div>
      {chips.length === 0 ? (
        <p className="pp-off">{words.catNone}</p>
      ) : (
        <div role="group" className="pp-cats">
          {chips.map((c) => {
            const on = isOn(c);
            const name = categoryLabel(c, lang);
            return (
              <span key={c.id} data-cat={categoryKey(c)} className={`pp-cat ${on ? "on" : ""}`}>
                <button type="button" aria-pressed={on} onClick={() => toggle(c)}>{on ? "✓ " : ""}{name}</button>
                {!used(c) && !on && loose.has(c.id) && (
                  <button type="button" className="pp-catx" onClick={() => drop(c)} aria-label={`${words.catRemove}: ${name}`} title={words.catRemove}><XIcon /></button>
                )}
              </span>
            );
          })}
        </div>
      )}
      <div className="pp-catnew">
        <input
          ref={input}
          id="p-category"
          value={typed}
          onChange={(e) => { setTyped(e.target.value); onTyped(e.target.value); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={words.catNewPh}
          maxLength={NEW_CATEGORY_MAX}
          dir="auto"
          className="pp-field"
          aria-invalid={over}
          aria-describedby={over ? "p-category-full" : undefined}
        />
        <button type="button" onClick={add} className="pp-btn pp-btn--ghost pp-btn--sm">{words.catAdd}</button>
      </div>
      {over && <p id="p-category-full" role="alert" className="pp-err">{productsCopy[lang].catFull(PRODUCT_MAX.categories)}</p>}
    </div>
  );
}
