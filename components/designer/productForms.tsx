"use client";

/* The forms of the blocks that show products: the grid and its tabs, Featured products, and picking products. */

import { useContext, useEffect, useState } from "react";
import { searchMatches } from "../foldText";
import type { Lang } from "../content";
import { arCount as arCounted } from "../arCount";
import type { ProductRows, SectionConfig, ProductTab, FeaturedSource } from "../storefront/config";
import { isGradient, onColor } from "../storefront/parts";
import { swapShown } from "./picks";
import { GRID_CATEGORIES_MAX, GRID_PICKS_MAX, ROW_PICKS_MAX } from "../storefront/config";
import { RudeNote } from "../RudeNote";
import { countDiscounted, readProducts, useStoreLists } from "../storefront/useStoreData";
import { designerCategoryName, sameCategory } from "../storefront/categories";
import { Blocked, Field, input, Toggle } from "./controls";
import { dc } from "./copy";
import { LinkPicker, useCategoryList, useStoreCategories } from "./PageLink";
import { legibleOn } from "../storefront/footerColors";
import { popT, limitWords } from "./panelWords";
import { why, settingsSetter, ic, Seg, FillPicker, ColorChip, TitleLookFields, Part, CharCount, withNumbers, UsingTheme, themeSetting, PhotoPicker, Leads } from "./panelParts";
import { ItemList, LimitLine, AddLimited, ItemCard, newKey } from "./listParts";

/** Which products the Product grid shows: all of them, the ones in categories he ticks, or the ones he picks (in his order) */
export function GridProducts({ lang, s, onChange }: { lang: Lang; s: Extract<SectionConfig, { type: "products" }>; onChange: (s: SectionConfig) => void }) {
  const t = dc[lang].form;
  const set = settingsSetter(s, onChange);
  const source = s.settings.source ?? "all";
  const chosen = (s.settings.categories ?? []).filter((c) => c.trim());
  const ids = s.settings.productIds ?? [];
  /* the store's categories as they are now (renamed or deleted in another tab: read again) */
  const cats = useStoreCategories(lang);
  const lists = useStoreLists();
  const [live, setLive] = useState(0);
  const idsKey = ids.join(",");
  useEffect(() => {
    const products = readProducts(true);
    setLive(ids.filter((id) => products.some((p) => p.id === id)).length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, idsKey, lists]);
  /* one category, also when ticked while the designer was in the other language (his list's two names) */
  const catList = useCategoryList();
  const same = (a: string, b: string) => sameCategory(a, b, catList);
  /* a ticked category that no product has any more stays listed, so it can be unticked */
  const offered = [...cats, ...chosen.filter((c) => !cats.some((x) => same(x, c)))];
  const catsFull = chosen.length >= GRID_CATEGORIES_MAX;
  const tick = (c: string) => set({ categories: chosen.some((x) => same(x, c)) ? chosen.filter((x) => !same(x, c)) : catsFull ? chosen : [...chosen, c] });
  const limit = s.settings.limit ?? 0;
  return (
    <Part lang={lang} label={t.gridSource}>
      <div className="space-y-3">
        <Seg value={source} cols={3} onChange={(v) => set({ source: v as "all" | "categories" | "picked" })} options={[{ key: "all", label: t.gridAll }, { key: "categories", label: t.gridCategories }, { key: "picked", label: t.gridPicked }]} />
        {source === "all" && <p className="text-xs text-muted">{t.gridAllHint}</p>}
        {source === "categories" && (
          <div>
            <p className="text-sm font-bold text-black">{t.gridCats}</p>
            <p className="mt-0.5 text-xs text-muted">{t.gridCatsHint}</p>
            {cats && offered.length === 0 ? (
              <div className="mt-3 rounded-xl bg-soft px-4 py-4 text-sm text-muted">
                <p>{t.gridCatsNone}</p>
                <a href="/products" target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-primary hover:underline">{t.addProducts}</a>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {offered.map((c) => {
                  const on = chosen.some((x) => same(x, c));
                  const gone = !cats.some((x) => same(x, c));
                  return (
                    <button key={c} type="button" aria-pressed={on} disabled={catsFull && !on} onClick={() => tick(c)} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${on ? "border-ink bg-ink text-onink" : catsFull ? "cursor-not-allowed border-fg/15 opacity-45" : "border-fg/15 hover:bg-soft"} ${gone ? "line-through opacity-70" : ""}`}>
                      <bdi>{designerCategoryName(c, lang)}</bdi>
                    </button>
                  );
                })}
              </div>
            )}
            {catsFull && <LimitLine count={chosen.length} max={GRID_CATEGORIES_MAX} words={limitWords[lang].categories} />}
            {cats && offered.length > 0 && chosen.length === 0 && <p className="mt-2 text-xs text-muted">{t.gridCatsEmpty}</p>}
          </div>
        )}
        {source === "picked" && (
          <>
            <ProductChecklist lang={lang} ids={ids} onChange={(productIds) => set({ productIds })} max={GRID_PICKS_MAX} hint={t.gridPickedHint} empty={t.gridPickedEmpty} title={t.gridPickTitle} />
            {limit > 0 && live > limit && <p className="text-xs font-semibold text-amber-700">{t.gridLimitNote(limit, live)}</p>}
          </>
        )}
      </div>
    </Part>
  );
}

/* «تبويبات» / "Tabs" of a Product grid: the block's own list gets a tab name, and each more list has its name and its products
   (picked the same way as the block's own, GridProducts) */
const tabsT = {
  en: { title: "Tabs (Optional)", hint: "Show more lists in this block, each behind its own tab (like “New” and “Best sellers”). Tabs show when two or more lists have a name; a list with an empty name has no tab.", first: "Tab name of the list above", name: "Tab name", newTab: "New list", add: "Add a list", remove: "Remove this list", products: "Its products" },
  ar: { title: "تبويبات (اختياري)", hint: "اعرض قوائم أخرى في هذا القسم، لكل قائمة تبويب خاص (مثل «الجديد» و«الأكثر مبيعًا»). تظهر التبويبات عندما يكون لقائمتين أو أكثر اسم؛ القائمة بلا اسم لا تبويب لها.", first: "اسم تبويب القائمة أعلاه", name: "اسم التبويب", newTab: "قائمة جديدة", add: "إضافة قائمة", remove: "حذف هذه القائمة", products: "منتجاتها" },
} as const;
export function GridTabs({ lang, s, onChange }: { lang: Lang; s: Extract<SectionConfig, { type: "products" }>; onChange: (s: SectionConfig) => void }) {
  const w = tabsT[lang];
  const tabs = s.settings.tabs ?? [];
  const set = settingsSetter(s, onChange);
  const edit = (i: number, patch: Partial<ProductTab>) => set({ tabs: tabs.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const first = s.settings.tabName ?? { en: "", ar: "" };
  return (
    <Part lang={lang} label={w.title} hint={w.hint}>
      <div className="space-y-3.5">
        <Field label={w.first}>
          <input value={first[lang] ?? ""} onChange={(e) => set({ tabName: { ...first, [lang]: e.target.value } })} maxLength={30} aria-label={w.first} className={`${input} h-10`} />
          <CharCount value={first[lang] ?? ""} text={first} max={30} />
          <RudeNote lang={lang} text={first[lang]} />
        </Field>
        {tabs.length > 0 && (
          <ItemList>
            {tabs.map((x, i) => (
              <ItemCard key={x.key ?? i} lang={lang} name={x.label?.[lang]?.trim() || x.label?.[lang === "ar" ? "en" : "ar"]} empty={w.newTab} onRemove={() => set({ tabs: tabs.filter((_, j) => j !== i) })} removeLabel={w.remove}>
                <Field label={w.name}>
                  <input value={x.label?.[lang] ?? ""} onChange={(e) => edit(i, { label: { ...(x.label ?? { en: "", ar: "" }), [lang]: e.target.value } })} maxLength={30} aria-label={w.name} className={`${input} h-10`} />
                  <CharCount value={x.label?.[lang] ?? ""} text={x.label} max={30} />
                  <RudeNote lang={lang} text={x.label?.[lang]} />
                </Field>
                {/* the same choice as the block's own list: all, by category, or picked */}
                <GridProducts
                  lang={lang}
                  s={{ ...s, settings: { ...s.settings, source: x.source ?? "all", categories: x.categories, productIds: x.productIds } }}
                  onChange={(n) => {
                    const ns = (n as typeof s).settings;
                    edit(i, { source: ns.source, categories: ns.categories, productIds: ns.productIds });
                  }}
                />
              </ItemCard>
            ))}
          </ItemList>
        )}
        <AddLimited compact count={tabs.length} max={4} label={w.add} words={limitWords[lang].tabs} onAdd={() => set({ tabs: [...tabs, { key: newKey(), label: { en: "", ar: "" }, source: "all" }] })} />
      </div>
    </Part>
  );
}

/** The products of a section, picked from his own: a search box and a list to tick, numbered in the order he picks them.
    Used by Pinned products, Featured products and the Product grid. `hint`/`empty` replace the usual words under the title and when none is picked.
    The picked ones come first, in his order, with buttons to move them; a picked product that was deleted is named with a way to remove it. */
/* Where the products of Deals / Featured products come from, with a link to the Products page (a new tab, so the design he
   has not saved stays open here; the preview reloads the products when he comes back). Deals also says plainly when none of
   his products has a discount, since customers then don't see the block. */
const productsNote = {
  en: {
    discounts: "This block shows your products that have a discount. To add a discount, open the",
    featured: "To pin products, turn on “Feature this product” for them on the",
    page: "Products page",
    none: "None of your products has a discount yet, so customers don't see this block.",
  },
  ar: {
    discounts: "يعرض هذا القسم منتجاتك التي عليها خصم. لإضافة خصم، افتح",
    featured: "لتثبيت منتجات، فعّل «تثبيت المنتج» لها في",
    page: "صفحة المنتجات",
    none: "لا توجد منتجات عليها خصم بعد، فلن يظهر هذا القسم للعملاء.",
  },
};
/* «أي المنتجات» / "Which products" of Featured products (owner, decision #38, 17 Dec 2026: Featured and Pinned products are
   one block): the ones he pins on the Products page, with the link to it, or the ones he picks by hand (`children`: the list
   to pick from). A block saved before the choice: his picks when he picked any, else the pinned ones (featuredItems). */
const whichT = {
  en: { label: "Which products", pinned: "The ones you pin on the Products page", picked: "Pick by hand" },
  ar: { label: "أي المنتجات", pinned: "التي تثبّتها في صفحة المنتجات", picked: "تختارها بنفسك" },
} as const;
export const featuredSource = (s: { source?: FeaturedSource; productIds?: number[] }): FeaturedSource => s.source ?? ((s.productIds?.length ?? 0) > 0 ? "picked" : "pinned");
export function WhichProducts({ lang, value, onChange, children }: { lang: Lang; value: FeaturedSource; onChange: (v: FeaturedSource) => void; children: React.ReactNode }) {
  const w = whichT[lang];
  return (
    <div className="mb-4 space-y-3">
      <Field label={w.label}>
        <Seg value={value} onChange={onChange} options={[{ key: "pinned", label: w.pinned }, { key: "picked", label: w.picked }]} />
      </Field>
      {value === "pinned" ? <ProductsPageNote lang={lang} kind="featured" /> : children}
    </div>
  );
}
export function ProductsPageNote({ lang, kind }: { lang: Lang; kind: "discounts" | "featured" }) {
  const w = productsNote[lang];
  const [onSale, setOnSale] = useState<number | null>(null);
  const lists = useStoreLists(kind === "discounts");
  useEffect(() => {
    if (kind === "discounts" && !lists.wait) setOnSale(countDiscounted());
  }, [kind, lists]);
  return (
    <div className="mb-4 space-y-2">
      <p className="text-xs leading-relaxed text-muted">
        {w[kind]}{" "}
        <a href="/products" target="_blank" rel="noopener" className="font-semibold text-primary underline underline-offset-2 hover:no-underline">{w.page}</a>.
      </p>
      {kind === "discounts" && onSale === 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-800">{w.none}</p>
      )}
    </div>
  );
}

export function ProductChecklist({ lang, ids, onChange, max, hint, empty, title, shows }: { lang: Lang; ids: number[]; onChange: (ids: number[]) => void; /* the most that are kept (the hidden ones count too): at it, no other can be ticked */ max: number; hint?: string; empty?: string; title?: string; /* how many the block shows (its number of products, and that setting's name): fewer than he picked is said */ shows?: { n: number; label: string } }) {
  const t = dc[lang].form;
  const a = dc[lang].actions;
  const [q, setQ] = useState("");
  const lists = useStoreLists();
  const [products, setProducts] = useState<{ id: number; name: string; category: string }[] | null>(null);
  useEffect(() => {
    if (!lists.wait) setProducts(readProducts(true));
  }, [lists]);
  const list = products ?? [];
  const atMax = ids.length >= max;
  const toggle = (id: number) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : atMax ? ids : [...ids, id]);
  const live = ids.filter((id) => list.some((p) => p.id === id));
  const move = (id: number, d: -1 | 1) => {
    /* only the two change places: a picked product he hid keeps its own (it is not in the list, and stays picked) */
    const next = swapShown(ids, live, id, d);
    if (next === ids) return;
    onChange(next);
    setRows(layout(next.filter((x) => live.includes(x))));
  };
  /* the rows keep their places while he ticks: picked ones first, in their order, as the list stood when it opened (or after
     he moved one with the arrows). Re-sorting on every tick moved the row under the mouse, so the next click hit another. */
  const layout = (picked: number[]) => [...picked, ...list.filter((p) => !picked.includes(p.id)).map((p) => p.id)];
  const [rows, setRows] = useState<number[] | null>(null);
  useEffect(() => {
    if (products) setRows(layout(ids.filter((id) => products.some((p) => p.id === id))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products]);
  /* only once his products are read, so a slow first read never calls them deleted */
  const gone = products ? ids.length - live.length : 0;
  const match = (p: { name: string; category: string }) => searchMatches([p.name, p.category], q);
  const shown = (rows ?? layout(live)).map((id) => list.find((p) => p.id === id)).filter((p): p is (typeof list)[number] => !!p).filter(match);
  const orderBtnXs = "grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-fg/15 text-muted transition hover:bg-soft hover:text-fg disabled:opacity-30 [&_svg]:h-3.5 [&_svg]:w-3.5";
  return (
      <div>
        <p className="text-sm font-bold text-black">{title ?? t.collection}</p>
        <p className="mt-0.5 text-xs text-muted">{hint ?? t.collectionHint}</p>
        {gone > 0 && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-800">
            <span>{t.pickedGone(gone)}</span>
            <button type="button" onClick={() => onChange(live)} className="shrink-0 underline underline-offset-2 hover:no-underline">{t.pickedGoneRemove}</button>
          </div>
        )}
        {!products ? null : list.length === 0 ? (
          <div className="mt-3 rounded-xl bg-soft px-4 py-4 text-sm text-muted">
            <p>{t.collectionNone}</p>
            <a href="/products" target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-primary hover:underline">{t.addProducts}</a>
          </div>
        ) : (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.collectionSearch} aria-label={t.collectionSearch} className={`${input} mt-3 h-10`} />
            <p className="mt-2 text-xs font-semibold text-primary">
              {live.length} {t.collectionPicked}
            </p>
            {/* fewer shown than picked: the last ones wait, said (designer notes: they disappeared without a word) */}
            {shows && shows.n < live.length && (
              <p role="status" className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">
                {lang === "ar" ? `يظهر أول ${shows.n} فقط من ${arCounted(live.length, { one: "منتج واحد", two: "منتجين", few: "منتجات", many: "منتجًا" })} اخترتها. زِد «${shows.label}» لتظهر كلها.` : `Only the first ${shows.n} of the ${live.length} products you picked show. Raise “${shows.label}” to show them all.`}
              </p>
            )}
            {q.trim() && shown.length === 0 && <p className="mt-2 rounded-xl bg-soft px-3 py-3 text-xs text-muted">{lang === "ar" ? `لا توجد منتجات تطابق «${q.trim()}».` : `No products match “${q.trim()}”.`}</p>}
            <ul className={`mt-2 max-h-64 divide-y divide-fg/10 overflow-y-auto rounded-xl border border-fg/10 ${q.trim() && shown.length === 0 ? "hidden" : ""}`}>
              {shown.map((p) => {
                const order = live.indexOf(p.id);
                const full = atMax && order < 0;
                return (
                  <li key={p.id} className="flex items-center gap-1 pe-2">
                    <label className={`flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-sm transition ${full ? "cursor-not-allowed opacity-45" : "cursor-pointer hover:bg-fg/[0.04]"}`}>
                      <input type="checkbox" checked={order >= 0} disabled={full} onChange={() => toggle(p.id)} className="peer sr-only" />
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-control bg-card text-xs font-bold text-transparent transition peer-checked:border-ink peer-checked:bg-ink peer-checked:text-onink peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40">
                        {order >= 0 ? order + 1 : ""}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{p.name}</span>
                        {/* a product with no category says so («بلا تصنيف»), never «أخرى» */}
                        <span className="block truncate text-xs text-muted">{designerCategoryName(p.category, lang)}</span>
                      </span>
                    </label>
                    {order >= 0 && live.length > 1 && (
                      <>
                        <button type="button" className={orderBtnXs} disabled={order === 0} onClick={() => move(p.id, -1)} aria-label={`${a.up}: ${p.name}`} title={a.up}>{ic.up}</button>
                        <button type="button" className={orderBtnXs} disabled={order === live.length - 1} onClick={() => move(p.id, 1)} aria-label={`${a.down}: ${p.name}`} title={a.down}>{ic.down}</button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            {atMax && <LimitLine count={ids.length} max={max} words={limitWords[lang].products} />}
            {ids.length === 0 && <p className="mt-2 text-xs text-muted">{empty ?? t.collectionEmpty}</p>}
          </>
        )}
      </div>
  );
}

/* «عدد المنتجات في الصف»: the products a row of a product block holds on a computer and on a phone, and one sliding row or
   as many rows as they need. Shared by the product grid, the featured products, the deals and the pinned products. */
const rowsT = {
  ar: { edge: "حتى حافة الصفحة، مع عدّاد الصفحات", computer: "على الكمبيوتر", phone: "على الجوال", arrange: "طريقة العرض", slide: "صف واحد يتحرك", rows: "صفوف تحت بعضها", slideHint: "المنتجات الزائدة عن الصف تظهر بالسحب أو بالأسهم.", rowsHint: "كل المنتجات تظهر في صفوف تحت بعضها." },
  en: { edge: "Run to the page edge, with a page count", computer: "On a computer", phone: "On a phone", arrange: "How they sit", slide: "One sliding row", rows: "Rows under each other", slideHint: "Products that don't fit in the row show with a swipe or the arrows.", rowsHint: "Every product shows, in rows under each other." },
} as const;
export function ProductRowsFields({ lang, value, base = 4, onChange }: { lang: Lang; value: ProductRows; /* the block's own number when he chose none */ base?: number; onChange: (patch: ProductRows) => void }) {
  const w = rowsT[lang];
  const pick = (on: boolean) => `h-10 flex-1 rounded-xl border text-sm font-semibold transition ${on ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`;
  const cols = value.columns ?? base;
  const phone = value.phoneColumns ?? 2;
  const arrange = value.arrange ?? "slide";
  return (
    <Part lang={lang} label={dc[lang].form.columns} preview={`${cols} · ${phone}`}>
      <div className="space-y-4">
        <Field label={w.computer}>
          <div className="flex gap-2">
            {([2, 3, 4, 5, 6] as const).map((n) => (
              <button key={n} type="button" onClick={() => onChange({ columns: n })} aria-pressed={cols === n} className={pick(cols === n)}>{n}</button>
            ))}
          </div>
        </Field>
        <Field label={w.phone}>
          <div className="flex gap-2">
            {([1, 2, 3] as const).map((n) => (
              <button key={n} type="button" onClick={() => onChange({ phoneColumns: n })} aria-pressed={phone === n} className={pick(phone === n)}>{n}</button>
            ))}
          </div>
        </Field>
        <Field label={w.arrange}>
          <Seg value={arrange} onChange={(a) => onChange({ arrange: a })} options={[{ key: "slide", label: w.slide }, { key: "rows", label: w.rows }]} />
          <p className="mt-2 text-xs leading-relaxed text-muted">{arrange === "rows" ? w.rowsHint : w.slideHint}</p>
        </Field>
        {/* the sliding row can run off the page's edge, with a page count instead of dots */}
        <Blocked when={arrange === "rows"} why={why(lang, `يعمل فقط مع «${w.slide}».`, `Works only with “${w.slide}”.`)}>
          <Toggle on={!!value.edge} onChange={(edge) => onChange({ edge })} label={w.edge} />
        </Blocked>
      </div>
    </Part>
  );
}

/* ------------------------------------------------------------------ */
/*  Pinned products: pick which products show, name it, set the count  */
/* ------------------------------------------------------------------ */

type CollectionEl = Extract<SectionConfig, { type: "collection" }>;

const besideT = {
  en: { title: "Picture beside the products", hint: "With no picture, the products take the whole width.", side: "Side of the picture" },
  ar: { title: "الصورة بجانب المنتجات", hint: "من دون صورة تأخذ المنتجات العرض كله.", side: "جهة الصورة" },
} as const;

export function CollectionForm({ lang, s, onChange, text }: { lang: Lang; s: CollectionEl; onChange: (s: SectionConfig) => void; text: (v: { en: string; ar: string }, set: (b: { en: string; ar: string }) => void, label: string, area?: boolean, field?: string, more?: React.ReactNode) => React.ReactNode }) {
  const t = dc[lang].form;
  const [hadPhoto] = useState(!!s.settings.photo);
  const ids = s.settings.productIds ?? [];
  const usingTheme = useContext(UsingTheme);
  const set = settingsSetter(s, onChange);

  return (
    <>
      {text(s.settings.title, (title) => set({ title }), dc[lang].form.title, false, "title", <TitleLookFields lang={lang} s={s} value={s.titleLook} auto={s.settings.background ? (s.settings.color && isGradient(s.settings.background) ? s.settings.color : legibleOn(s.settings.color || onColor(s.settings.background), s.settings.background, onColor(s.settings.background))) : undefined} onChange={(titleLook) => onChange({ ...s, titleLook })} />)}
      {/* a theme's picture beside the row, with its own words and button (settings.photo): shown while the block has one, or had
          one when this form opened, so taking it off can be turned back */}
      {(hadPhoto || !!s.settings.photo) && (
        <Part lang={lang} label={besideT[lang].title} hint={besideT[lang].hint} field="photo">
          <div className="space-y-3">
            <PhotoPicker lang={lang} value={s.settings.photo ?? ""} onChange={(photo) => set({ photo })} max={1600} />
            {([["photoTitle", dc[lang].form.title, 60], ["photoText", dc[lang].form.subtitle, 200], ["photoButton", t.button, 40]] as const).map(([k, label, max]) => (
              <Field key={k} label={label}>
                <input data-field={k} value={s.settings[k]?.[lang] ?? ""} onChange={(e) => set({ [k]: { en: "", ar: "", ...s.settings[k], [lang]: e.target.value } })} aria-label={label} maxLength={max} className={`${input} h-11`} />
                <CharCount value={s.settings[k]?.[lang] ?? ""} text={s.settings[k]} max={max} />
                <RudeNote lang={lang} text={s.settings[k]?.[lang]} />
              </Field>
            ))}
            <Leads lang={lang} label={popT[lang].buttonLeads} value={s.settings.photoLink ?? ""} onChange={(photoLink) => set({ photoLink })} words={s.settings.photoButton} />
            <Field label={besideT[lang].side}>
              <Seg value={s.settings.photoSide ?? "start"} onChange={(photoSide) => set({ photoSide })} options={[{ key: "start", label: t.sideStart }, { key: "end", label: t.sideEnd }]} />
            </Field>
          </div>
        </Part>
      )}
      <Part lang={lang} label={popT[lang].viewAllLeads}>
        <LinkPicker lang={lang} value={s.settings.link ?? ""} onChange={(link) => set({ link })} label={popT[lang].viewAllLeads} none={popT[lang].viewAllEvery} />
      </Part>
      <Toggle on={!!s.settings.background} onChange={(on) => set(on ? { background: "#f5f4f6", color: "#1f0433" } : { background: "", color: "" })} label={popT[lang].bandOn} />
      <Blocked when={!s.settings.background} why={why(lang, `يعمل فقط عند تشغيل «${popT[lang].bandOn}».`, `Works only when “${popT[lang].bandOn}” is on.`)}>
        <div className="space-y-2">
          <FillPicker lang={lang} label={popT[lang].bandBg} value={s.settings.background ?? ""} fallback="#f2eee6" onChange={(background) => set({ background })} />
          {/* with no color chosen, the box shows the one the band really uses (white on a dark band), and warns when his
              color doesn't read on the band (the store then uses that automatic one) */}
          <ColorChip lang={lang} label={popT[lang].bandText} value={s.settings.color || undefined} auto={s.settings.background ? legibleOn(onColor(s.settings.background), s.settings.background, onColor(s.settings.background)) : undefined} on={s.settings.background || undefined} onChange={(color) => set({ color })} onReset={() => set({ color: "" })} />
        </div>
      </Blocked>
      <Part lang={lang} label={t.collectionLimit}>
        <div className="flex gap-2">
          {withNumbers([2, 3, 4, 6, 8, 12], s.settings.count, themeSetting(usingTheme, s, "count")).map((n) => (
            <button key={n} type="button" onClick={() => set({ count: n })} aria-pressed={s.settings.count === n} className={`h-10 flex-1 rounded-xl border text-sm font-semibold transition ${s.settings.count === n ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              {n}
            </button>
          ))}
        </div>
      </Part>
      <ProductRowsFields lang={lang} value={s.settings} base={s.settings.columns} onChange={(patch) => set(patch as Partial<CollectionEl["settings"]>)} />

      {/* «أي المنتجات», as in Featured products (decision #38): his picks (as this block always had), or the pinned ones */}
      <WhichProducts lang={lang} value={s.settings.source ?? "picked"} onChange={(source) => set({ source })}>
        <ProductChecklist lang={lang} ids={ids} onChange={(productIds) => set({ productIds })} max={ROW_PICKS_MAX} shows={{ n: s.settings.count, label: t.collectionLimit }} />
      </WhichProducts>
    </>
  );
}
