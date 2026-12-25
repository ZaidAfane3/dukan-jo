"use client";

/* Store wording and the words and settings of the store's own pages (product, cart, thank you, ...). */

import type { Lang } from "../content";
import { cartStyles, cartParts, productPageParts, type CartPart, type ProductPagePart, pageWords, type TextKey, CATEGORY_TITLE, FILTER_KEYS, productPageStyles, type StorefrontConfig, cartAfterOf } from "../storefront/config";
import { categoryPageOf } from "../storefront/filters";
import { copy as storeCopy } from "../storefront/parts";
import { RudeNote } from "../RudeNote";
import { Field, input, NumberBox, Toggle } from "./controls";
import { dc } from "./copy";
import { useTextLang } from "./translations";
import { load as loadInfoPages } from "../infoPagesStore";
import { cartT, productPageT, categoryPageT } from "./panelWords";
import { type Draft, type Update, type Focus, Seg, Stepper, Part, CharCount } from "./panelParts";
import { buttonWords, PagesPanel } from "./panels";

/* Where each wording shows in the store (the "no products" words show to customers only, in an empty store: no place to point at) */
const wordingSpot: Partial<Record<keyof StorefrontConfig["texts"], string>> = { search: "search", viewAll: "viewall" };

export function TextsPanel({ lang, draft, update }: { lang: Lang; draft: Draft; update: Update }) {
  const t = dc[lang].texts;
  const tx = draft.config.texts;
  const set = (k: keyof StorefrontConfig["texts"], v: string) => update((d) => ({ ...d, config: { ...d.config, texts: { ...d.config.texts, [k]: { ...d.config.texts[k], [lang]: v } } } }));
  return (
    <div className="space-y-5 p-4">
      <div>
        <h2 className="font-bold text-black">{t.title}</h2>
        <p className="mt-1 text-xs text-muted">{t.hint}</p>
      </div>
      {/* An empty field shows the store's own wording faintly, so he sees what customers read. ("allFilter" is kept in saved designs but not offered: the store no longer has an "All" filter row.) */}
      {(["search", "viewAll", "noProducts"] as const).map((k) => (
        <Part lang={lang} key={k} label={t[k]} preview={tx[k][lang] || storeCopy[lang][k]} spot={wordingSpot[k]}>
          <input value={tx[k][lang]} onChange={(e) => set(k, e.target.value)} placeholder={storeCopy[lang][k]} maxLength={60} className={`${input} h-11`} />
          <CharCount value={tx[k][lang] ?? ""} text={tx[k]} max={60} />
          <RudeNote lang={lang} text={tx[k][lang]} />
        </Part>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  The store's other pages (the page menu): product page, cart, ...   */
/* ------------------------------------------------------------------ */

/** The store's pages the designer opens besides the home page and the merchant's own pages */
export type StorePage = "product" | "cart" | "checkout" | "thanks" | "category" | "search" | "searchNone" | "notFound";
export const storePageList: StorePage[] = ["product", "category", "search", "searchNone", "cart", "checkout", "thanks", "notFound"];

/* each page's name in the page menu, and a line on what it is and when customers see it */
export const storePageT: Record<Lang, Record<StorePage, [string, string]>> = {
  en: {
    product: ["Product page", "What customers see when they open a product. Blocks you add here show under the product, on every product's page."],
    category: ["Category page", "Opens when a customer picks a category from the menu or a link. Blocks you add here show under its products, on every category."],
    search: ["Search results", "Shows in place of the home page while a customer searches. Blocks you add here show under the results."],
    searchNone: ["Search with no results", "What a customer sees when the search finds nothing. Its blocks are the same as Search results'."],
    cart: ["Cart", "The cart a customer opens from the header: the first step of ordering."],
    checkout: ["Checkout: details", "The second step of the cart: the customer's name, phone and address."],
    thanks: ["Thank you", "Shows once an order is placed. The order here is a sample: nothing is sent."],
    notFound: ["Page not found", "Shows when a customer opens a link to a product or a page that's gone or hidden."],
  },
  ar: {
    product: ["صفحة المنتج", "ما يراه العميل عندما يفتح منتجًا. العناصر التي تضيفها هنا تظهر تحت المنتج، في صفحة كل منتج."],
    category: ["صفحة التصنيف", "تفتح عندما يختار العميل تصنيفًا من القائمة أو من رابط. العناصر التي تضيفها هنا تظهر تحت منتجاته، في كل تصنيف."],
    search: ["نتائج البحث", "تظهر مكان الصفحة الرئيسية أثناء بحث العميل. العناصر التي تضيفها هنا تظهر تحت النتائج."],
    searchNone: ["بحث بلا نتائج", "ما يراه العميل عندما لا يجد البحث شيئًا. عناصرها هي نفسها عناصر «نتائج البحث»."],
    cart: ["السلة", "السلة التي يفتحها العميل من رأس الصفحة: أول خطوة في الطلب."],
    checkout: ["إتمام الطلب: المعلومات", "الخطوة الثانية في السلة: اسم العميل ورقمه وعنوانه."],
    thanks: ["شكرًا لك", "تظهر بعد إرسال الطلب. الطلب هنا مثال فقط: لا يُرسل شيء."],
    notFound: ["صفحة غير موجودة", "تظهر عندما يفتح العميل رابطًا لمنتج أو صفحة أُزيلت أو أُخفيت."],
  },
};

/* the store's words each page uses (Store wording keeps the same words: one place each, both languages) */
const pageWordKeys: Partial<Record<StorePage, TextKey[]>> = {
  product: ["addToCart"],
  cart: ["checkout"],
  category: ["back", "catEmpty"],
  search: ["search"],
  searchNone: ["searchNone", "search"],
  thanks: ["doneTitle", "doneText"],
  notFound: ["notFound", "notFoundText", "back"],
};
const pageWordT: Record<Lang, Record<"title" | "empty" | "colors" | "colorsGo" | "blocks" | "noBlocks" | "noBlocksText" | "doneTextHint" | "backHint" | "shows" | "addHint" | "few" | "fewHint" | "fewAt" | "after" | "afterBox" | "afterOpen" | "afterStay" | "afterHint" | "terms" | "termsHint" | "termsText" | "termsDefault" | "termsPage" | "termsNone" | ProductPagePart | CartPart, string> & Partial<Record<TextKey, string>>> = {
  en: {
    title: "This page's words",
    empty: "Leave a box empty to use your store's own words.",
    colors: "This page uses your store's colours and fonts.",
    colorsGo: "Change them in Design options",
    blocks: "This page's blocks",
    noBlocks: "No extra blocks yet",
    noBlocksText: "Customers see the page as it is. Add a block to show more under it, like a text, banners or pinned products.",
    doneTextHint: "e.g. Thanks for supporting our small shop",
    backHint: "The same button shows on your info pages, the category page and Page not found.",
    back: "'Back to the store' button",
    addToCart: "'Add to cart' button",
    checkout: "'Checkout' button",
    shows: "What this page shows",
    share: "'Share' button",
    few: "Say «Only a few left» when stock is low",
    fewHint: "Shows «Only 3 left» under the price when this many or fewer are in stock. It uses the stock you keep on each product.",
    fewAt: "Say it at this many or fewer",
    after: "After «Add to cart»",
    afterBox: "A small «Added to your cart» box",
    afterOpen: "The cart opens",
    afterStay: "Only the button changes",
    afterHint: "When a customer adds a product from a product card or its page.",
    terms: "«I agree to the terms» box",
    termsHint: "Customers must tick it before they place the order.",
    termsText: "Its words",
    termsDefault: "I agree to the store's terms and policies",
    termsPage: "Page it opens (optional)",
    termsNone: "No link",
    ask: "'Ask about this product' button",
    perks: "Delivery and payment boxes",
    also: "'You may also like'",
    suggest: "'You may also like'",
    coupon: "Coupon box",
    addHint: "Also on your product cards.",
    catEmpty: "When a category has no products",
    searchNone: "When the search finds nothing",
    notFound: "Title",
    notFoundText: "Text",
    doneTitle: "Thank-you title",
    doneText: "Your message to the customer (optional)",
  },
  ar: {
    title: "كلمات هذه الصفحة",
    empty: "اترك المربع فارغًا لتظهر كلمات متجرك الأصلية.",
    colors: "تستخدم هذه الصفحة ألوان متجرك وخطوطه.",
    colorsGo: "غيّرها من خيارات التصميم",
    blocks: "عناصر هذه الصفحة",
    noBlocks: "لا توجد عناصر إضافية بعد",
    noBlocksText: "يرى العملاء الصفحة كما هي. أضف عنصرًا ليظهر تحتها، مثل نص أو بنرات أو منتجات مثبتة.",
    doneTextHint: "مثل: شكرًا لدعمك متجرنا الصغير",
    backHint: "الزر نفسه يظهر في صفحاتك وصفحة التصنيف وصفحة «غير موجودة».",
    back: "زر «العودة إلى المتجر»",
    addToCart: "زر «أضف إلى السلة»",
    checkout: "زر «إتمام الطلب»",
    shows: "ما تعرضه هذه الصفحة",
    share: "زر «مشاركة»",
    few: "عرض «بقيت كمية قليلة» عند قلة المخزون",
    fewHint: "تظهر «بقي 3 فقط» تحت السعر عندما يكون في المخزون هذا العدد أو أقل. تعتمد على المخزون الذي تحفظه لكل منتج.",
    fewAt: "تظهر عند هذا العدد أو أقل",
    after: "بعد «أضف إلى السلة»",
    afterBox: "مربع صغير «أُضيف إلى سلتك»",
    afterOpen: "تُفتح السلة",
    afterStay: "يتغير الزر فقط",
    afterHint: "عندما يضيف العميل منتجًا من بطاقته أو من صفحته.",
    terms: "مربع «أوافق على الشروط»",
    termsHint: "على العميل أن يحدده قبل إرسال الطلب.",
    termsText: "كلماته",
    termsDefault: "أوافق على شروط المتجر وسياساته",
    termsPage: "الصفحة التي يفتحها (اختياري)",
    termsNone: "بلا رابط",
    ask: "زر «اسأل عن هذا المنتج»",
    perks: "مربعات التوصيل والدفع",
    also: "«قد يعجبك أيضًا»",
    suggest: "«قد يعجبك أيضًا»",
    coupon: "مربع كود الخصم",
    addHint: "يظهر أيضًا على بطاقات منتجاتك.",
    catEmpty: "عندما لا يحوي التصنيف منتجات",
    searchNone: "عندما لا يجد البحث شيئًا",
    notFound: "العنوان",
    notFoundText: "النص",
    doneTitle: "عنوان الشكر",
    doneText: "رسالتك للعميل (اختيارية)",
  },
};

/** The category page's settings (also used by the search results): the shoppers' filters and sorting, and the title */
function CategoryPageSettings({ lang, draft, update }: { lang: Lang; draft: Draft; update: Update }) {
  return (
    <Part lang={lang} label={categoryPageT[lang].title} hint={categoryPageT[lang].hint}>
        {(() => {
          const cp = categoryPageOf(draft.config.categoryPage);
          const setCp = (patch: Partial<typeof cp>) => update((d) => ({ ...d, config: { ...d.config, categoryPage: { ...categoryPageOf(d.config.categoryPage), ...patch } } }));
          const w = categoryPageT[lang];
          return (
            <div className="space-y-2">
              <Toggle on={cp.filters} onChange={(filters) => setCp({ filters })} label={w.filters} />
              {cp.filters && (
                <div className="ms-3 space-y-1 border-s-2 border-fg/10 ps-3">
                  <p className="pb-1 text-xs font-semibold text-muted">{w.which}</p>
                  {FILTER_KEYS.map((k) => (
                    <Toggle key={k} on={cp.show.includes(k)} onChange={(on) => setCp({ show: FILTER_KEYS.filter((x) => (x === k ? on : cp.show.includes(x))) })} label={w.keys[k]} />
                  ))}
                  <p className="pt-1 text-xs text-muted">{w.note}</p>
                </div>
              )}
              <Toggle on={cp.sort} onChange={(sort) => setCp({ sort })} label={w.sort} />
              {/* the category's name: as big as he wants (a huge title like some themes have), and where it sits */}
              <div className="space-y-3 pt-3">
                <Stepper lang={lang} label={w.titleSize} value={cp.titleSize ?? 48} auto={cp.titleSize === undefined} min={CATEGORY_TITLE.min} max={CATEGORY_TITLE.max} onChange={(titleSize) => setCp({ titleSize })} onReset={() => setCp({ titleSize: undefined })} />
                <p className="text-sm font-medium">{dc[lang].luxe.titleAlign}</p>
                <Seg value={cp.titleAlign} onChange={(titleAlign) => setCp({ titleAlign })} options={[{ key: "start", label: dc[lang].luxe.alignStart }, { key: "center", label: dc[lang].luxe.alignCenter }]} />
                <p className="text-sm font-medium">{w.rows}</p>
                <Seg value={cp.rows} onChange={(rows) => setCp({ rows })} options={[{ key: "center", label: w.rowsCenter }, { key: "start", label: w.rowsStart }]} />
              </div>
            </div>
          );
        })()}
    </Part>
  );
}

/** One of the store's other pages, opened from the page menu: what it is, its look (the product page's, the cart's), its
    words in the language being edited (the other language's stay as they are), its blocks where it has some (edited with
    the same list as the home page's), and the way to its colours. Every change waits for Save like the rest. */
export function StorePagePanel({ lang, page, draft, update, blocks, onOptions, preview }: { lang: Lang; page: StorePage; draft: Draft; update: Update; /* the product page: which product the preview shows (only on screen) */ preview?: { id: number | null; set: (id: number | null) => void; list: { id: number; name: string }[] }; /* the page's own blocks (product, category and search pages): the list's draft, its update, and what is open in it */ blocks?: { draft: Draft; update: Update; editing: string | null; setEditing: (id: string | null) => void; focus: Focus }; onOptions: () => void }) {
  const w = pageWordT[lang];
  /* his pages' titles are his own words: shown in the language the boxes write (translations.ts TextLang) */
  const textLang = useTextLang(lang);
  const tx = draft.config.texts;
  const set = (k: TextKey, v: string) => update((d) => ({ ...d, config: { ...d.config, texts: { ...d.config.texts, [k]: { ...(d.config.texts[k] ?? { en: "", ar: "" }), [lang]: v } } } }));
  /* a block of the page open: its form takes the panel, as on the home page */
  if (blocks?.editing && blocks.draft.config.sections.some((x) => x.id === blocks.editing)) return <PagesPanel lang={lang} draft={blocks.draft} update={blocks.update} editing={blocks.editing} setEditing={blocks.setEditing} focus={blocks.focus} onlyElements />;
  const keys = pageWordKeys[page] ?? [];
  const isCart = page === "cart" || page === "checkout" || page === "thanks";
  const label = (k: TextKey) => w[k] ?? dc[lang].texts[k as "search"] ?? k;
  const holder = (k: TextKey) => (k === "doneText" ? w.doneTextHint : k === "search" ? storeCopy[lang].search : k === "addToCart" ? storeCopy[lang].add : k === "checkout" ? (lang === "ar" ? "إتمام الطلب" : "Checkout") : pageWords[lang][k as keyof (typeof pageWords)["en"]] ?? "");
  const max = (k: TextKey) => (k === "notFoundText" || k === "doneText" ? 300 : k === "catEmpty" || k === "searchNone" ? 200 : k === "search" ? 60 : k === "addToCart" || k === "checkout" ? 40 : 80);
  /* the parts of the product page and of the cart he can switch off */
  const productOff = draft.config.productPage?.off ?? [];
  const cartOff = draft.config.cart?.off ?? [];
  const setProductOff = (part: ProductPagePart, on: boolean) => update((d) => { const was = d.config.productPage?.off ?? []; const off = on ? was.filter((x) => x !== part) : [...was.filter((x) => x !== part), part]; const { off: _was, ...rest } = d.config.productPage ?? { style: "classic" as const }; void _was; return { ...d, config: { ...d.config, productPage: { ...rest, style: rest.style ?? "classic", ...(off.length ? { off } : {}) } } }; });
  const setCart = (patch: Partial<NonNullable<StorefrontConfig["cart"]>>) => update((d) => ({ ...d, config: { ...d.config, cart: { ...d.config.cart, style: d.config.cart?.style ?? "drawer", ...patch } } }));
  const setProductPage = (patch: Partial<NonNullable<StorefrontConfig["productPage"]>>) => update((d) => ({ ...d, config: { ...d.config, productPage: { ...d.config.productPage, style: d.config.productPage?.style ?? "classic", ...patch } } }));
  const setCartOff = (part: CartPart, on: boolean) => update((d) => { const was = d.config.cart?.off ?? []; const off = on ? was.filter((x) => x !== part) : [...was.filter((x) => x !== part), part]; const { off: _was, ...rest } = d.config.cart ?? {}; void _was; return { ...d, config: { ...d.config, cart: { ...rest, style: d.config.cart?.style ?? "drawer", ...(off.length ? { off } : {}) } } }; });
  return (
    <div className="divide-y divide-fg/10 px-4 [&>*]:py-5">
      <div>
        <h2 className="font-bold text-black">{storePageT[lang][page][0]}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">{storePageT[lang][page][1]}</p>
      </div>
      {(page === "category" || page === "search" || page === "searchNone") && <CategoryPageSettings lang={lang} draft={draft} update={update} />}
      {page === "product" && preview && preview.list.length > 1 && (
        /* see each style with a product in sizes, on sale or sold out before saving */
        <Field label={lang === "ar" ? "المنتج المعروض في المعاينة" : "Product shown in the preview"} hint={lang === "ar" ? "للمعاينة فقط، لا يتغير شيء في متجرك." : "Only for this preview: nothing in your store changes."}>
          {/* the product the preview shows: his pick while the store still shows it, else its first product (StorefrontTheme does the same) */}
          <select value={preview.list.some((p) => p.id === preview.id) ? (preview.id as number) : preview.list[0].id} onChange={(e) => preview.set(Number(e.target.value))} className={`${input} h-11`}>
            {preview.list.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </Field>
      )}
      {page === "product" && (
        <Part lang={lang} label={productPageT[lang].title}>
          {/* the looks' hint above the looks, so it doesn't read as the "Buy it now" switch's under them */}
          <p className="mb-2 text-xs text-muted">{productPageT[lang].hint}</p>
          <div className="grid grid-cols-2 gap-2">
            {productPageStyles.map((r) => (
              <button key={r} type="button" onClick={() => update((d) => ({ ...d, config: { ...d.config, productPage: { ...d.config.productPage, style: r } } }))} aria-pressed={(draft.config.productPage?.style ?? "classic") === r} className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-start text-xs font-semibold transition ${(draft.config.productPage?.style ?? "classic") === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
                {productPageT[lang].kinds[r][0]}
                <span className="text-[11px] font-normal text-muted">{productPageT[lang].kinds[r][1]}</span>
              </button>
            ))}
          </div>
          {/* «اشترِ الآن» / "Buy it now": a second button that checks out this product alone, the basket kept */}
          <div className="mt-4 space-y-2 border-t border-fg/10 pt-3">
            <Toggle on={!!draft.config.productPage?.buyNow} onChange={(buyNow) => update((d) => ({ ...d, config: { ...d.config, productPage: { ...d.config.productPage, style: d.config.productPage?.style ?? "classic", buyNow } } }))} label={productPageT[lang].buyNow} />
            <p className="text-xs text-muted">{productPageT[lang].buyNowHint}</p>
            {draft.config.productPage?.buyNow && (
              <Field label={productPageT[lang].buyNowText}>
                <input
                  value={draft.config.productPage?.buyNowText?.[lang] ?? ""}
                  onChange={(e) => { const v = e.target.value; update((d) => ({ ...d, config: { ...d.config, productPage: { ...d.config.productPage, style: d.config.productPage?.style ?? "classic", buyNowText: { en: "", ar: "", ...d.config.productPage?.buyNowText, [lang]: v } } } })); }}
                  placeholder={productPageT[lang].buyNowDefault}
                  maxLength={40}
                  className={`${input} h-11`}
                />
                <CharCount value={draft.config.productPage?.buyNowText?.[lang] ?? ""} text={draft.config.productPage?.buyNowText} max={40} />
                <RudeNote lang={lang} text={draft.config.productPage?.buyNowText?.[lang] ?? ""} />
              </Field>
            )}
          </div>
        </Part>
      )}
      {isCart && (
        <Part lang={lang} label={cartT[lang].title} hint={cartT[lang].hint}>
          <div className="grid grid-cols-2 gap-2">
            {cartStyles.map((r) => (
              <button key={r} type="button" onClick={() => update((d) => ({ ...d, config: { ...d.config, cart: { ...d.config.cart, style: r } } }))} aria-pressed={(draft.config.cart?.style ?? "drawer") === r} className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-start text-xs font-semibold transition ${(draft.config.cart?.style ?? "drawer") === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
                {cartT[lang].kinds[r][0]}
                <span className="text-[11px] font-normal text-muted">{cartT[lang].kinds[r][1]}</span>
              </button>
            ))}
          </div>
          {draft.config.cart?.style === "luxe" && <Toggle on={!!draft.config.cart.full} onChange={(full) => setCart({ full })} label={buttonWords[lang].cartFull} />}
        </Part>
      )}
      {(page === "product" || page === "cart") && (
        <div>
          <p className="mb-2 text-sm font-bold">{w.shows}</p>
          {page === "product"
            ? productPageParts.map((part) => <Toggle key={part} on={!productOff.includes(part)} onChange={(on) => setProductOff(part, on)} label={w[part]} />)
            : cartParts.map((part) => <Toggle key={part} on={!cartOff.includes(part)} onChange={(on) => setCartOff(part, on)} label={w[part]} />)}
          {page === "product" && (
            /* «بقي N فقط» / "Only N left": from the stock he keeps, said at his number or fewer (productPage.few) */
            <div className="mt-2 space-y-2 border-t border-fg/10 pt-3">
              <Toggle on={draft.config.productPage?.few !== 0} onChange={(on) => setProductPage({ few: on ? 5 : 0 })} label={w.few} />
              <p className="text-xs text-muted">{w.fewHint}</p>
              {draft.config.productPage?.few !== 0 && (
                <Field label={w.fewAt}>
                  {/* it keeps what he types until he leaves it, so it can be emptied to write another number */}
                  <NumberBox value={draft.config.productPage?.few ?? 5} min={1} max={50} onChange={(few) => setProductPage({ few })} label={w.fewAt} className={`${input} h-11 w-28`} />
                </Field>
              )}
            </div>
          )}
          {page === "cart" && (
            <div className="mt-2 space-y-2 border-t border-fg/10 pt-3">
              {/* «أوافق على الشروط» / "I agree to the terms": a tick box the customer must tick before placing the order */}
              <Toggle on={!!draft.config.cart?.terms} onChange={(terms) => setCart({ terms })} label={w.terms} />
              <p className="text-xs text-muted">{w.termsHint}</p>
              {draft.config.cart?.terms && (
                <>
                  <Field label={w.termsText}>
                    <input value={draft.config.cart?.termsText?.[lang] ?? ""} onChange={(e) => { const v = e.target.value; update((d) => ({ ...d, config: { ...d.config, cart: { ...d.config.cart, style: d.config.cart?.style ?? "drawer", termsText: { en: "", ar: "", ...d.config.cart?.termsText, [lang]: v } } } })); }} placeholder={w.termsDefault} maxLength={200} className={`${input} h-11`} />
                    <CharCount value={draft.config.cart?.termsText?.[lang] ?? ""} text={draft.config.cart?.termsText} max={200} />
                  </Field>
                  <Field label={w.termsPage}>
                    <select value={draft.config.cart?.termsPage ?? ""} onChange={(e) => setCart({ termsPage: e.target.value ? Number(e.target.value) : undefined })} className={`${input} h-11`}>
                      <option value="">{w.termsNone}</option>
                      {/* a page hidden since stays the one chosen (it opens again once published), and says so */}
                      {(draft.pages ?? loadInfoPages()).filter((pg) => pg.published || pg.id === draft.config.cart?.termsPage).map((pg) => (
                        <option key={pg.id} value={pg.id}>{pg.title[textLang] || pg.title[textLang === "ar" ? "en" : "ar"]}{pg.published ? "" : lang === "ar" ? " (مخفية)" : " (hidden)"}</option>
                      ))}
                    </select>
                  </Field>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {page === "cart" && (
        <Part lang={lang} label={w.after} hint={w.afterHint}>
          <Seg value={cartAfterOf(draft.config)} cols={1} onChange={(after) => setCart({ after })} options={[{ key: "box", label: w.afterBox }, { key: "open", label: w.afterOpen }, { key: "stay", label: w.afterStay }]} />
        </Part>
      )}
      {keys.length > 0 && (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-bold">{w.title}</p>
            <p className="mt-0.5 text-xs text-muted">{w.empty}</p>
          </div>
          {keys.map((k) => (
            <Field key={k} label={label(k)} hint={k === "back" ? w.backHint : k === "addToCart" ? w.addHint : undefined}>
              {k === "notFoundText" || k === "doneText" ? (
                <textarea value={tx[k]?.[lang] ?? ""} onChange={(e) => set(k, e.target.value)} placeholder={holder(k)} maxLength={max(k)} rows={3} className={`${input} min-h-[5rem] py-2`} />
              ) : (
                <input value={tx[k]?.[lang] ?? ""} onChange={(e) => set(k, e.target.value)} placeholder={holder(k)} maxLength={max(k)} className={`${input} h-11`} />
              )}
              <CharCount value={tx[k]?.[lang] ?? ""} text={tx[k]} max={max(k)} />
              <RudeNote lang={lang} text={tx[k]?.[lang] ?? ""} />
            </Field>
          ))}
        </div>
      )}
      {blocks && (
        <div className="-mx-4 !py-0">
          <PagesPanel lang={lang} draft={blocks.draft} update={blocks.update} editing={blocks.editing} setEditing={blocks.setEditing} focus={blocks.focus} onlyElements emptyNote={{ title: w.noBlocks, text: w.noBlocksText }} />
        </div>
      )}
      <div className="text-xs leading-relaxed text-muted">
        <p>{w.colors}</p>
        <button type="button" onClick={onOptions} className="mt-1.5 text-sm font-semibold text-primary hover:underline">{w.colorsGo}</button>
      </div>
    </div>
  );
}
