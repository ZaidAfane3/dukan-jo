"use client";

import { useEffect, useId, useMemo, useState } from "react";
import type { Lang } from "../content";
import { plainAmount } from "../digits";
import { typedMoney } from "../records";
import { categoryPageOf, choicesOf, filterProducts, NOTHING_PICKED, pickedCount, sortProducts, SORT_KEYS, type CategoryPageConfig, type Choice, type FilterKey, type Picked, type SortKey } from "./filters";
import { icons } from "./parts";
import { productCount } from "./search";
import type { StoreProduct } from "./useStoreData";
import { currencyWord } from "../moneyText";

/* The shopper's filters and sorting above (and, on a wide screen, beside) the products of a category page or of the
   search results (filters.ts holds the rules). The merchant decides in the designer whether they show and which filters
   are offered (categoryPage in the design); a filter that could not narrow anything here (every product in the one
   size, no colours, every price the same) is not offered. In the store's own colours (--sf-*), right to left in Arabic. */

const words = {
  en: {
    filter: "Filter",
    sortBy: "Sort by",
    sorts: { store: "Store's choice", best: "Best selling", newest: "Newest", priceUp: "Price: low to high", priceDown: "Price: high to low" } as Record<SortKey, string>,
    titles: { price: "Price", stock: "Availability", size: "Size", colour: "Colour", category: "Category" } as Record<FilterKey, string>,
    from: "From",
    to: "To",
    inStock: "In stock only",
    clearAll: "Clear all",
    none: "No products match these filters.",
    clear: "Clear filters",
    shown: (n: number, of: number) => `${n} of ${of}`,
    results: (n: number) => `Show results (${n})`,
  },
  ar: {
    filter: "تصفية",
    sortBy: "ترتيب حسب",
    sorts: { store: "اختيار المتجر", best: "الأكثر مبيعًا", newest: "الأحدث", priceUp: "السعر: من الأقل إلى الأعلى", priceDown: "السعر: من الأعلى إلى الأقل" } as Record<SortKey, string>,
    titles: { price: "السعر", stock: "التوفر", size: "المقاس", colour: "اللون", category: "التصنيف" } as Record<FilterKey, string>,
    from: "من",
    to: "إلى",
    inStock: "المتوفر فقط",
    clearAll: "مسح الكل",
    none: "لا توجد منتجات تطابق هذه الاختيارات.",
    clear: "مسح التصفية",
    shown: (n: number, of: number) => `${n} من ${of}`,
    results: (n: number) => `عرض النتائج (${n})`,
  },
} satisfies Record<Lang, unknown>;

/** The price boxes' hints: whole amounts with no thousands comma, so a hint typed back as shown is read the same ("1,200"
    is 1.200 there: digits.ts plainAmount) */
export const priceHint = (range: { lo: number; hi: number }) => ({ from: String(Math.floor(range.lo)), to: String(Math.ceil(range.hi)) });

/** A typed amount ("12", "١٢٫٥", "12,5") as a number, or null for an empty or unreadable box */
const amount = (s: string): number | null => {
  const t = plainAmount(s);
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const pill = "inline-flex min-h-[40px] items-center gap-2 rounded-[var(--sf-pill,999px)] px-3.5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-primary)]";
const onPill = "bg-[var(--sf-primary)] text-[var(--sf-on)]";
const offPill = "ring-1 ring-black/[0.14] hover:ring-black/30";

/* What the shopper picked on each page, kept while he is in the store: opening a product from a filtered category and
   coming Back finds the page as he left it (the page itself is drawn again). Only in this tab's memory, never saved. */
type Kept = { picked: Picked; minText: string; maxText: string; sort: SortKey };
const kept = new Map<string, Kept>();

type Props = {
  items: StoreProduct[];
  lang: Lang;
  compact: boolean;
  /* the category the page is about (not offered again as a filter), or null for the search results */
  pageCat: string | null;
  cfg: CategoryPageConfig | undefined;
  /* the line under the title: how many products (and of how many, while filters narrow them) */
  count?: boolean;
  /* the page's name for keeping what was picked ("cat:<name>", "q:<words>"); none: nothing is kept */
  keepAs?: string;
  /* the products a row holds, as the store's product grid has them («عدد المنتجات في الصف», gridPerRow); none: 4 and 2 */
  perRow?: { columns: number; phone: number };
  /* the language the store's prices are in (parts.tsx priceLang: the merchant can set it apart from the page's): the
     price box's currency word follows it, like the product cards; none: the page's language */
  priceLanguage?: Lang;
  /* the store's categories in its order (each sub-category right after its main: storeCategories), for the order of
     the category filters; none: the order the products have them */
  catOrder?: string[];
  /* the grid of the products shown (sorted and filtered), with the number of columns it has room for */
  children: (shown: StoreProduct[], cols: number) => React.ReactNode;
};

export function ShopTools({ items, lang, compact, pageCat, cfg, count = true, keepAs, perRow, priceLanguage, catOrder, children }: Props) {
  const t = words[lang];
  const set = categoryPageOf(cfg);
  const was = keepAs ? kept.get(keepAs) : undefined;
  const [picked, setPicked] = useState<Picked>(was?.picked ?? NOTHING_PICKED);
  const [minText, setMinText] = useState(was?.minText ?? "");
  const [maxText, setMaxText] = useState(was?.maxText ?? "");
  const [sort, setSort] = useState<SortKey>(was?.sort ?? "store");
  useEffect(() => {
    if (!keepAs) return;
    if (kept.size > 50 && !kept.has(keepAs)) kept.delete(kept.keys().next().value as string);
    kept.set(keepAs, { picked, minText, maxText, sort });
  }, [keepAs, picked, minText, maxText, sort]);
  /* on a phone the filters fold under one button */
  const [open, setOpen] = useState(false);
  const sortId = useId();

  const ch = useMemo(() => choicesOf(items, lang, pageCat, catOrder), [items, lang, pageCat, catOrder]);
  /* the filters he offers that could narrow these products (one product alone has nothing to narrow) */
  const offered = set.filters && items.length > 1
    ? set.show.filter((k) => (k === "price" ? !!ch.price : k === "stock" ? ch.stock : ch.useful[k]))
    : [];
  /* only what can still be picked counts (the products of a search change as he types; a filter the merchant turned off
     stops counting at once) */
  const live: Picked = useMemo(() => {
    const has = (k: FilterKey) => offered.includes(k);
    const keep = (list: string[], from: Choice[]) => list.filter((x) => from.some((c) => c.key === x));
    return {
      min: has("price") ? amount(minText) : null,
      max: has("price") ? amount(maxText) : null,
      stock: has("stock") && picked.stock,
      sizes: has("size") ? keep(picked.sizes, ch.sizes) : [],
      colours: has("colour") ? keep(picked.colours, ch.colours) : [],
      cats: has("category") ? keep(picked.cats, ch.cats) : [],
    };
  }, [offered.join(), minText, maxText, picked, ch]); // eslint-disable-line react-hooks/exhaustive-deps
  /* «الأكثر مبيعًا» only while some of these products has a place in the store's sales (Diwan's switch on, something sold
     online); otherwise it is not offered, and a choice kept from before falls back to the store's order */
  const sorts = SORT_KEYS.filter((k) => k !== "best" || items.some((p) => p.rank));
  const sortNow: SortKey = sorts.includes(sort) ? sort : "store";
  const shown = useMemo(() => sortProducts(filterProducts(items, live, lang), set.sort ? sortNow : "store"), [items, live, lang, sortNow, set.sort]);
  const n = pickedCount(live);
  const clearAll = () => {
    setPicked(NOTHING_PICKED);
    setMinText("");
    setMaxText("");
  };
  const flip = (k: "sizes" | "colours" | "cats", key: string) => setPicked((f) => ({ ...f, [k]: f[k].includes(key) ? f[k].filter((x) => x !== key) : [...f[k], key] }));

  const tools = offered.length > 0;
  const side = tools && !compact;
  /* the product grid's own number; beside the filters column, one fewer (never under 2) so the cards keep their size */
  const wide = perRow?.columns ?? 4;
  const cols = compact ? perRow?.phone ?? 2 : side ? Math.max(2, wide - 1) : wide;

  const group = (k: FilterKey) => {
    const title = <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wide opacity-70">{t.titles[k]}</p>;
    if (k === "price") {
      const box = "h-10 w-full min-w-0 rounded-[var(--sf-ri,8px)] border border-black/20 bg-transparent px-3 text-sm font-semibold outline-none focus:border-[var(--sf-primary)]";
      return (
        <fieldset key={k}>
          <legend className="contents">{title}</legend>
          <div className="flex items-center gap-2">
            <input aria-label={`${t.titles.price} ${t.from}`} inputMode="decimal" value={minText} onChange={(e) => setMinText(typedMoney(e.target.value))} placeholder={`${t.from} ${priceHint(ch.price!).from}`} className={box} />
            <span aria-hidden className="opacity-50">-</span>
            <input aria-label={`${t.titles.price} ${t.to}`} inputMode="decimal" value={maxText} onChange={(e) => setMaxText(typedMoney(e.target.value))} placeholder={`${t.to} ${priceHint(ch.price!).to}`} className={box} />
            <span className="shrink-0 text-xs font-bold opacity-60">{currencyWord(priceLanguage ?? lang)}</span>
          </div>
        </fieldset>
      );
    }
    if (k === "stock") {
      return (
        <div key={k}>
          {title}
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm font-semibold">
            <input type="checkbox" checked={picked.stock} onChange={(e) => setPicked((f) => ({ ...f, stock: e.target.checked }))} className="h-[18px] w-[18px] accent-[var(--sf-primary)]" />
            {t.inStock}
          </label>
        </div>
      );
    }
    const list = k === "size" ? ch.sizes : k === "colour" ? ch.colours : ch.cats;
    const field = k === "size" ? "sizes" : k === "colour" ? "colours" : "cats";
    return (
      <fieldset key={k}>
        <legend className="contents">{title}</legend>
        <div className="flex flex-wrap gap-2">
          {list.map((c) => {
            const on = picked[field].includes(c.key);
            return (
              <button key={c.key} type="button" aria-pressed={on} onClick={() => flip(field, c.key)} className={`${pill} ${on ? onPill : offPill}`}>
                {/* the colour's own swatch (a colour the merchant saved) */}
                {c.hex && <span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/20" style={{ background: c.hex }} />}
                <bdi className="max-w-[12rem] truncate">{c.label}</bdi>
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  };

  const panel = tools && (
    <div data-shop-filters className={`space-y-6 ${side ? "" : "rounded-[var(--sf-r2,16px)] p-4 ring-1 ring-black/[0.1]"}`}>
      {offered.map(group)}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {n > 0 && (
          <button type="button" onClick={clearAll} className="text-sm font-bold text-[var(--sf-accenttext,var(--sf-accent))] underline-offset-4 hover:underline">
            {t.clearAll}
          </button>
        )}
        {/* on a phone: fold the filters away and see the products */}
        {compact && (
          <button type="button" onClick={() => setOpen(false)} className={`${pill} ${onPill} ms-auto`}>
            {t.results(shown.length)}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {count && (
          <p role="status" className="text-sm font-semibold text-sf-text/65">
            {n > 0 ? t.shown(shown.length, items.length) : productCount(items.length, lang)}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {/* the filter mark alone, without its word (owner, 22 Dec 2026); how many are on beside it */}
          {tools && compact && (
            <button type="button" aria-label={t.filter} title={t.filter} aria-expanded={open} onClick={() => setOpen((o) => !o)} className={`${pill} ${n > 0 ? onPill : offPill}`}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
              {n > 0 && <span className="tabular-nums">{n}</span>}
            </button>
          )}
          {set.sort && items.length > 1 && (
            <label htmlFor={sortId} className="inline-flex items-center gap-2 text-sm font-semibold">
              {/* on a phone the box alone, so it fits beside the filters button (the label is still read out) */}
              <span className={compact ? "sr-only" : "opacity-70"}>{t.sortBy}</span>
              <select id={sortId} value={sortNow} onChange={(e) => setSort(e.target.value as SortKey)} className="h-10 rounded-[var(--sf-ri,8px)] border border-black/20 bg-transparent pe-8 ps-3 text-sm font-bold outline-none focus:border-[var(--sf-primary)]">
                {sorts.map((k) => (
                  <option key={k} value={k}>{t.sorts[k]}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      {compact && open && <div className="mb-5">{panel}</div>}
      <div className={side ? "grid items-start gap-8" : ""} style={side ? { gridTemplateColumns: "15rem minmax(0, 1fr)" } : undefined}>
        {side && <aside className="sticky top-[calc(var(--sf-head,0px)+1.5rem)]">{panel}</aside>}
        <div className="min-w-0">
          {shown.length ? (
            children(shown, cols)
          ) : (
            <div className="grid place-items-center py-14 text-center">
              <span className="grid h-20 w-20 place-items-center rounded-full bg-black/[0.05]">
                <span className="scale-[1.6]">{icons.search}</span>
              </span>
              <p className="mt-5 max-w-md text-base font-bold">{t.none}</p>
              <button type="button" onClick={clearAll} className={`${pill} mt-5 bg-[var(--sf-primary)] px-6 text-[var(--sf-on)] shadow-md`}>
                {t.clear}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
