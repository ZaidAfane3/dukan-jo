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
import { CATEGORY_LIST_MAX, categoryItemOf, categoryKey, categoryLabel, categoryOfName, type CategoryItem } from "./storefront/categories";
import { offerUndo } from "./undo";
import { listOnlyCategories } from "./ProductCategories";
import { toast } from "./dash/Toast";
import { withProductCategories } from "./store/categories";
import { removeItem, restoreItem, send, undone, useKind } from "./store/memory";
import { tempId, type Op } from "./store/ops";
import { notKept } from "./store/words";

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
   categories list (store/categories.ts, edited whole on the Products page's «التصنيفات» list, ProductCategories.tsx),
   with the categories his products already have. */

/** The name a product keeps for a category of the list (a product names its categories by their words) */
export { categoryKey };

/** His categories list as it is now, with what is on its way: the one way a page holds his list, never a copy read once.
    With `products`: then each category a product has that the list has not (an older product, an Instagram import), as a
    category of that one name */
export function useCategoryItems(products?: Product[]): CategoryItem[] {
  const list = useKind("categories").shown;
  return useMemo(() => (products ? withProductCategories(list, products) : list), [products, list]);
}

/** What puts a category made in a product's own box on his list */
export const addCategory = (c: CategoryItem): Op => ({ op: "add", kind: "categories", id: c.id, value: { ar: c.ar, en: c.en } });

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
    `made`: the categories the Products form made, which it keeps itself until its Save sends them with the product (so one
    he threw away leaves none); the Instagram import's editor has none, as its product waits in the review: there a new
    one goes on his list at once. */
export function CategoryPicker({ lang, value, onChange, onTyped, products, words, made }: { lang: Lang; value: string[]; onChange: (v: string[]) => void; onTyped: (v: string) => void; products: Product[]; words: { catNewPh: string; catAdd: string; catNone: string; catRemove: string }; made?: [CategoryItem[], (l: CategoryItem[]) => void] }) {
  /* his list as it is now: a rename or delete made meanwhile (another tab, the categories window) shows at once */
  const kept = useCategoryItems(products);
  const mine = made?.[0];
  const list = useMemo(() => (mine?.length ? [...kept, ...mine.filter((c) => !categoryItemOf(categoryKey(c), kept))] : kept), [kept, mine]);
  const [typed, setTyped] = useState("");
  const input = useRef<HTMLInputElement>(null);
  /* he picked one more than a product may have: said until he unpicks one */
  const [asked, setAsked] = useState(false);
  const full = value.length >= PRODUCT_MAX.categories;
  useEffect(() => {
    if (!full) setAsked(false);
  }, [full]);
  const over = full && (asked || categoryOver(value, typed, list));
  /* why it was not kept */
  const say = (o: { result: string }) => o.result !== "ok" && toast({ key: "categories", tone: "bad", title: notKept[lang][o.result as keyof (typeof notKept)["en"]] });
  const isOn = (c: CategoryItem) => value.some((v) => !!categoryItemOf(v, [c]));
  const add = () => {
    const v = cleanLine(typed, NEW_CATEGORY_MAX);
    /* nothing typed: the box gets the keyboard, as in the mock-up */
    if (!v) return input.current?.focus();
    /* no room for it: what he typed stays in the box, nothing is made, and the line under it says why */
    if (categoryOver(value, v, list)) {
      setAsked(true);
      return input.current?.focus();
    }
    let c = categoryItemOf(v, list);
    if (!c && list.length < CATEGORY_LIST_MAX) {
      const one = categoryOfName(v, tempId());
      c = one;
      if (made) made[1]([...made[0], one]);
      else void send([addCategory(one)], { show: ((now: CategoryItem[]) => [...now, one]) as never }).then(say);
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
     what the delete changes and puts it on everything: its × is not offered here */
  const discounts = useKind("discounts");
  const waiting = useKind("igDraft");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const loose = useMemo(() => listOnlyCategories(list), [list, discounts, waiting]);
  /* a category no product uses goes at once, with an Undo that puts it back where it was (if it isn't back already) */
  const drop = async (c: CategoryItem) => {
    if (made?.[0].some((x) => x.id === c.id)) return made[1](made[0].filter((x) => x.id !== c.id));
    const r = await removeItem("categories", c.id);
    if (r.result !== "ok") return say(r);
    offerUndo({
      scope: "products",
      label: (l) => productsCopy[l].undoCat(categoryLabel(c, l)),
      undo: async () => undone(await restoreItem("categories", c.id)),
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
                  <button type="button" className="pp-catx" onClick={() => void drop(c)} aria-label={`${words.catRemove}: ${name}`} title={words.catRemove}><XIcon /></button>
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
