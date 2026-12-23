"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useLeaveGuard } from "../leaveGuard";
import type { Lang } from "../content";
import { editLocked } from "../demoSandbox";
import { picFill } from "../storefront/parts";
import { load as loadPages, loadSaved as loadSavedPages, newPageId, pageTemplates, SAME_NAME_WORDS, sameNamePage, savePages } from "../InfoPages";
import { input } from "./controls";
import { cleanLine, visibleLength } from "../safe";
import { staffStorePage } from "../staffStore";
import { returnsBoth } from "../returnsPromise";
import { returnDaysNow } from "../storeReturnsNow";
import { safeDesignLink } from "../safeDesign";
import { usePublicSettings } from "../platformPublic";
import { categoryLink, categoryOfLink, isPhoneLink, productLink, productOfLink } from "../storefront/categoryLinks";
import { matchCategory, readCategoryList, readProducts, storeCategoriesNow } from "../storefront/useStoreData";
import { nameOpensCategory } from "../storefront/sections";
import { designerCategoryName, menuCategories, type CategoryItem } from "../storefront/categories";
import { samplePageId } from "../storefront/config";
import { useTextLang } from "./translations";
import { useStoreLanguage } from "../storefront/storeLanguageNow";
import { pageMissingIn, shownLangs } from "../storefront/pageLanguage";

/* Where a button can lead: a part of this page, a category of the store, a page of the store (one he wrote, or one that starts from a ready template), or a web address.
   A link is stored as plain text: "" (nowhere), the id of a part of the page, "cat:<name>" (a category: storefront/categoryLinks.ts,
   offered while Diwan's mega_menu switch is on), "product:12" (a product of the store), "page:5" (a page of the store) or a web address. */

/** Opens a page of the store in the designer (given by the designer around its forms) */
export const OpenPage = createContext<((id: number) => void) | null>(null);

/** The parts of the page being designed (the list is given by the designer around the forms) */
/* hidden: customers don't see that part (hidden, nothing in it yet, or only the welcome pop-up: sections.tsx partUnseen, the
   store's own check): the list marks it, a button leading there goes nowhere */
export const LinkTargets = createContext<{ id: string; name: string; hidden?: boolean }[]>([]);

const words = {
  en: {
    nowhere: "None",
    hiddenPart: "customers don't see it",
    hiddenNote: "Customers don't see this part (it is hidden, or has nothing in it yet), so this leads nowhere for them. Fill or show it, or pick another place.",
    here: "A part of this page",
    pages: "A page of the store",
    web: "Website, phone or email",
    outside: "Outside the store",
    webPh: "shop.com",
    newPage: "+ Make a new page…",
    title: "New page",
    start: "Start from",
    pageTitle: "Page title",
    content: "Page text",
    create: "Create the page",
    cancel: "Cancel",
    errTitle: "Write the page title",
    hint: "Write the page title. The page starts hidden: write its text next, then turn on “Published” and its link shows in the footer.",
    hiddenPageNote: "Customers don't see this page yet (it is hidden), so they don't see this link or button either. Open the page and turn on “Published”.",
    pageGone: "Deleted page",
    pageGoneNote: "This page was deleted, so customers don't see this link or button. Pick another place.",
    /* a published page with no title in a language of the store (storefront/pageLanguage.ts pageOpensIn) */
    untitledNote: {
      ar: "This page has no Arabic title, so customers reading Arabic don't see it, or this link or button. Open the page and give it an Arabic title.",
      en: "This page has no English title, so customers reading English don't see it, or this link or button. Open the page and give it an English title.",
    },
    demo: "Pages cannot be made in the demo",
    full: "The browser has no room to save the page",
    open: "Open this page to design it",
    webBad: "This link can't be used, so the store won't keep it. Write a web address (shop.com), an email or a phone number.",
    cats: "A category of the store",
    catGone: "no longer in the store",
    catGoneNote: "This category is no longer in the store (renamed or removed): menus leave this link out and buttons show all the products. Pick another category.",
    products: "A product of the store",
    partGone: "A part that is no longer on the page",
    partGoneNote: "This part is no longer on the page (another theme was put on, or it was removed): menus leave this link out and buttons go nowhere. Pick where it goes again.",
    productGone: "Deleted or hidden product",
    productGoneNote: "This product is no longer shown in the store (deleted or hidden): menus leave this link out and buttons show all the products. Pick another product.",
  },
  ar: {
    nowhere: "لا شيء",
    hiddenPart: "لا يراه العملاء",
    hiddenNote: "لا يرى العملاء هذا الجزء (مخفي أو فارغ بعد)، لذلك لا يؤدي إلى أي مكان عندهم. املأه أو أظهره، أو اختر مكانًا آخر.",
    here: "جزء من هذه الصفحة",
    pages: "صفحة من المتجر",
    web: "رابط موقع أو رقم أو إيميل",
    outside: "رابط خارجي",
    webPh: "shop.com",
    newPage: "+ إنشاء صفحة جديدة…",
    title: "صفحة جديدة",
    start: "ابدأ من",
    pageTitle: "عنوان الصفحة",
    content: "نص الصفحة",
    create: "إنشاء الصفحة",
    cancel: "إلغاء",
    errTitle: "اكتب عنوان الصفحة",
    hint: "اكتب عنوان الصفحة. تبدأ الصفحة مخفية: اكتب نصها بعد ذلك، ثم فعّل «منشورة» ليظهر رابطها في التذييل.",
    hiddenPageNote: "لا يرى العملاء هذه الصفحة بعد (مخفية)، لذلك لا يرون هذا الرابط أو الزر أيضًا. افتح الصفحة وفعّل «منشورة».",
    pageGone: "صفحة محذوفة",
    pageGoneNote: "حُذفت هذه الصفحة، لذلك لا يرى العملاء هذا الرابط أو الزر. اختر مكانًا آخر.",
    untitledNote: {
      ar: "هذه الصفحة بلا عنوان بالعربية، لذلك لا يراها العملاء بالعربية ولا يرون هذا الرابط أو الزر. افتح الصفحة وأضف لها عنوانًا بالعربية.",
      en: "هذه الصفحة بلا عنوان بالإنجليزية، لذلك لا يراها العملاء بالإنجليزية ولا يرون هذا الرابط أو الزر. افتح الصفحة وأضف لها عنوانًا بالإنجليزية.",
    },
    demo: "لا يمكن إنشاء صفحات في النسخة التجريبية",
    full: "لا توجد مساحة في المتصفح لحفظ الصفحة",
    open: "افتح هذه الصفحة لتصميمها",
    webBad: "لا يمكن استخدام هذا الرابط، لذلك لن يحفظه المتجر. اكتب عنوان موقع (shop.com) أو بريدًا إلكترونيًا أو رقم هاتف.",
    cats: "تصنيف من المتجر",
    catGone: "لم يعد في المتجر",
    catGoneNote: "لم يعد هذا التصنيف في المتجر (تغيّر اسمه أو حُذف): تُخفي القوائم هذا الرابط وتعرض الأزرار كل المنتجات. اختر تصنيفًا آخر.",
    products: "منتج من المتجر",
    partGone: "جزء لم يعد في الصفحة",
    partGoneNote: "لم يعد هذا الجزء في الصفحة (وُضع ثيم آخر أو حُذف): تُخفي القوائم هذا الرابط ولا تؤدي الأزرار إلى أي مكان. اختر وجهته من جديد.",
    productGone: "منتج محذوف أو مخفي",
    productGoneNote: "لم يعد هذا المنتج ظاهرًا في المتجر (حُذف أو أُخفي): تُخفي القوائم هذا الرابط وتعرض الأزرار كل المنتجات. اختر منتجًا آخر.",
  },
};

/** The published pages of the store (read again when the list changes: in the designer, its unsaved pages, InfoPages.tsx) */
export function useStorePages(lang: Lang, version = 0) {
  const [list, setList] = useState<{ id: number; title: string }[]>([]);
  useEffect(() => {
    const other = lang === "ar" ? "en" : "ar";
    const read = () => setList(loadPages().filter((p) => p.published).map((p) => ({ id: p.id, title: p.title[lang] || p.title[other] })));
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, [lang, version]);
  return list;
}

/** Said before a page is deleted: the links that lead to it go with it */
export const pageLinksNote = (lang: Lang, names: string[]) =>
  lang === "ar" ? `تُحذف معها الروابط إليها: ${names.map((n) => `«${n}»`).join("، ")}` : `Links to it go too: ${names.map((n) => `“${n}”`).join(", ")}`;

/** The store's categories, as its visitors see them (read again when the products change in another tab) */
export function useStoreCategories(lang: Lang) {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    /* the categories the store shows: a category whose products are all hidden isn't one (publicStore lists shown ones) */
    const read = () => setList(storeCategoriesNow(lang));
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, [lang]);
  return list;
}

/** His categories list (the Products page), read again when it changes in another tab: a category a link or a block
    names in the other language is still that category (categories.ts sameCategory) */
export function useCategoryList() {
  const [list, setList] = useState<CategoryItem[]>([]);
  useEffect(() => {
    const read = () => setList(readCategoryList());
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, []);
  return list;
}

/** Under a link whose words name one of the store's categories (a tile called "Women" sent to the product grid): the live
    store opens that category's page instead (sections.tsx nameOpensCategory), so it is said here, with a press that sets
    the link to the category itself so the setting says what happens */
export function NameOpensCategory({ lang, labels, link, onLink }: { lang: Lang; labels: (string | undefined)[]; link: string | undefined; onLink: (to: string) => void }) {
  const cats = useStoreCategories(lang);
  const catList = useCategoryList();
  const cat = nameOpensCategory(labels, link, cats, catList);
  if (!cat) return null;
  return (
    <p className="mt-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">
      {lang === "ar" ? `في متجرك يفتح هذا صفحة فئة «${cat}»، لأن اسمه اسم فئة عندك. ` : `On your store this opens the “${cat}” category page, because its name is one of your categories. `}
      <button type="button" onClick={() => onLink(categoryLink(cat))} className="font-bold text-primary underline underline-offset-2">
        {lang === "ar" ? "اجعل الرابط هذه الفئة" : "Link it to this category"}
      </button>
    </p>
  );
}

/** The store's products customers see (not deleted, not hidden), by name: to pick one a link leads to (read again when
    the products change in another tab) */
export function useStoreProducts() {
  const [list, setList] = useState<{ id: number; name: string }[]>([]);
  useEffect(() => {
    const read = () => setList(readProducts(true).filter((p) => p.name.trim()).map((p) => ({ id: p.id, name: p.name.trim() })));
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, []);
  return list;
}

/** Where a link to one of his pages stands for customers */
export type PageLinkState = "gone" | "hidden" | "untitled-ar" | "untitled-en";

/** Where a link to one of his pages stands for customers (pages test #1, #11): "gone" (the page was deleted), "hidden"
    (not published) or "untitled-ar"/"untitled-en" (published, but with no title in that language of the store: customers
    reading it can't open the page, by the store's own rule, storefront/pageLanguage.ts pageOpensIn), so the store leaves
    the link or button out (config.ts hideDeadPageLinks); null for any other link, a page customers see, or a theme's
    sample page. `langs`: the store's languages (useStoreLangs). Said on a folded link card (panels.tsx NavigationForm)
    with pageLinkNote, the same words the picker shows. */
export function pageLinkState(link: string | undefined, langs: readonly Lang[]): PageLinkState | null {
  const m = /^page:(\d+)$/.exec((link ?? "").trim());
  if (!m || samplePageId(Number(m[1]))) return null;
  const page = loadPages().find((p) => p.id === Number(m[1]));
  if (!page) return "gone";
  if (!page.published) return "hidden";
  const missing = pageMissingIn(page, langs);
  return missing ? `untitled-${missing}` : null;
}
export const pageLinkNote = (lang: Lang, state: PageLinkState) =>
  state === "gone" ? words[lang].pageGoneNote : state === "hidden" ? words[lang].hiddenPageNote : words[lang].untitledNote[state === "untitled-ar" ? "ar" : "en"];

/** The languages his store is shown in (its one language, or both: storeLanguageNow.ts), for pageLinkState */
export function useStoreLangs(): Lang[] {
  const l = useStoreLanguage();
  return shownLangs(l);
}

export function LinkPicker({ lang, value, onChange, label, web = true, none, labels, hiddenSays }: { lang: Lang; value: string; onChange: (v: string) => void; label: string; /* false: no "web address" choice (a link he already had still shows) */ web?: boolean; /* the name of the empty choice where empty means somewhere ("All products"), not "None" */ none?: string; /* the words of the link: one naming a category opens its page on the store (sections.tsx linkProps), so it never "leads nowhere" (the one rule: categoryLinks.ts partLinkShows) */ labels?: (string | undefined)[]; /* what customers get instead when the part is hidden (a dropdown's "View all"), in place of "leads nowhere" */ hiddenSays?: string }) {
  const w = words[lang];
  /* the language of his words (Arabic on an Arabic-only store in the English designer: translations.ts TextLang) */
  const textLang = useTextLang(lang);
  const sections = useContext(LinkTargets);
  const openPage = useContext(OpenPage);
  const [version, setVersion] = useState(0);
  const pages = useStorePages(textLang, version);
  const [making, setMaking] = useState(false);
  const isPage = /^page:\d+$/.test(value);
  /* a page of his that is hidden (a new page starts hidden): still shown as where the link goes, marked */
  const hiddenPage = isPage && !pages.some((p) => `page:${p.id}` === value) ? loadPages().find((p) => `page:${p.id}` === value && !p.published) : undefined;
  /* a page he deleted since (pages test #11): shown as where the link goes, in red, never as "None" (customers don't see
     the link or button: config.ts hideDeadPageLinks). A theme's sample page is led to his own pages by itself. */
  const pageGone = isPage && !hiddenPage && !pages.some((p) => `page:${p.id}` === value) && !samplePageId(Number(value.slice(5))) && !loadPages().some((p) => `page:${p.id}` === value);
  /* a published page of his with no title in a language of the store: customers reading it don't see it, or this link */
  const storeLangs = useStoreLangs();
  const untitled = isPage && !hiddenPage && !pageGone ? pageLinkState(value, storeLangs) : null;
  const isSection = sections.some((s) => s.id === value);
  /* a category: offered while Diwan's switch is on; one he picked before stays shown, marked when the store no longer has it */
  const catsOn = usePublicSettings().mega_menu.on;
  const cats = useStoreCategories(lang);
  const catList = useCategoryList();
  const catName = categoryOfLink(value);
  const catNow = catName !== null ? matchCategory(catName, cats, catList) : null;
  const catGone = catName !== null && !catNow;
  /* a product: any product customers see; one deleted or hidden since stays shown, marked */
  const products = useStoreProducts();
  const productId = productOfLink(value);
  const productGone = productId !== null && !products.some((p) => p.id === productId);
  const [webMode, setWebMode] = useState(false);
  /* the name of a part of the page this design no longer has (another theme was put on since: menu test #12); a phone
     number is a link the store calls, never a part */
  const partGone = !webMode && !isPage && !isSection && catName === null && productId === null && value.trim() !== "footer" && !isPhoneLink(value) && /^[\w-]{1,60}$/.test(value.trim());
  const kind = value === "" && !webMode ? "" : pageGone ? "__pagegone" : isPage ? value : isSection ? `section:${value}` : catName !== null ? (catNow ? categoryLink(catNow) : "__catgone") : productId !== null ? (productGone ? "__productgone" : productLink(productId)) : partGone ? "__partgone" : "web";
  const webBad = kind === "web" && !!value.trim() && !safeDesignLink(value);
  /* the arrow keys move through the list: passing over "+ Make a new page…" stops there without opening its window, which
     opens on Enter (or a click) only (designer notes: the keyboard got stuck on it, and "A web address" was out of reach) */
  const byKeys = useRef(false);
  const [atNew, setAtNew] = useState(false);
  /* the starter template or a Diwan theme has no pages of its own to lead to, or to make */
  const noPages = staffStorePage();

  return (
    <div className="space-y-2">
      <select
        aria-label={label}
        value={atNew ? "__new" : kind}
        onKeyDown={(e) => {
          byKeys.current = /^(Arrow|Page|Home|End)/.test(e.key);
          if (e.key === "Enter" && atNew) {
            e.preventDefault();
            setAtNew(false);
            setMaking(true);
          }
        }}
        onMouseDown={() => (byKeys.current = false)}
        onBlur={() => setAtNew(false)}
        onChange={(e) => {
          const v = e.target.value;
          setAtNew(false);
          if (v === "__new") return byKeys.current ? setAtNew(true) : setMaking(true);
          if (v === "__catgone" || v === "__productgone" || v === "__partgone" || v === "__pagegone") return;
          setWebMode(v === "web");
          if (v === "web") onChange(isPage || isSection || catName !== null || productId !== null || partGone ? "" : value);
          else onChange(v.startsWith("section:") ? v.slice(8) : v);
        }}
        className={`${input} h-10`}
      >
        <option value="">{none ?? w.nowhere}</option>
        {(sections.length > 0 || partGone) && (
          <optgroup label={w.here}>
            {sections.map((s) => (
              <option key={s.id} value={`section:${s.id}`}>{s.hidden ? `${s.name} (${w.hiddenPart})` : s.name}</option>
            ))}
            {partGone && <option value="__partgone">{w.partGone}</option>}
          </optgroup>
        )}
        {((catsOn && cats.length > 0) || catName !== null) && (
          <optgroup label={w.cats}>
            {/* never the "Other" group (products with no category, owner 17 Dec 2026: menus and the footer leave it out),
                unless the link already leads there: then named as the designer names it («بلا تصنيف») */}
            {(catsOn || catNow ? cats.filter((c) => (catsOn && menuCategories([c]).length > 0) || c === catNow) : []).map((c) => (
              <option key={c} value={categoryLink(c)}>{designerCategoryName(c, lang)}</option>
            ))}
            {catGone && <option value="__catgone">{`${catName} (${w.catGone})`}</option>}
          </optgroup>
        )}
        {(products.length > 0 || productId !== null) && (
          <optgroup label={w.products}>
            {products.map((p) => (
              <option key={p.id} value={productLink(p.id)}>{p.name}</option>
            ))}
            {productGone && <option value="__productgone">{w.productGone}</option>}
          </optgroup>
        )}
        {(!noPages || isPage) && <optgroup label={w.pages}>
          {pages.map((p) => (
            <option key={p.id} value={`page:${p.id}`}>{p.title}</option>
          ))}
          {hiddenPage && <option value={value}>{`${hiddenPage.title[textLang] || hiddenPage.title[textLang === "ar" ? "en" : "ar"]} (${w.hiddenPart})`}</option>}
          {pageGone && <option value="__pagegone">{w.pageGone}</option>}
          {!noPages && <option value="__new">{w.newPage}</option>}
        </optgroup>}
        {(web || kind === "web") && (
          <optgroup label={w.outside}>
            <option value="web">{w.web}</option>
          </optgroup>
        )}
      </select>
      {isPage && !pageGone && !noPages && openPage && (
        <button type="button" onClick={() => openPage(Number(value.slice(5)))} className="text-xs font-semibold text-primary hover:underline">{w.open}</button>
      )}
      {kind === "web" && <input dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} placeholder={w.webPh} aria-label={w.web} aria-invalid={webBad} maxLength={160} className={`${input} h-10 text-start`} />}
      {/* an address the store would empty when the design is saved (javascript:, ftp:, a user name and password, …): he is told, not left with a button that leads nowhere */}
      {webBad && <p role="alert" className="text-xs font-semibold text-rose-600">{w.webBad}</p>}
      {/* a category renamed or removed since he picked it: the store shows all the products instead (StorefrontTheme) */}
      {catGone && <p role="alert" className="text-xs font-semibold text-rose-600">{w.catGoneNote}</p>}
      {productGone && <p role="alert" className="text-xs font-semibold text-rose-600">{w.productGoneNote}</p>}
      {partGone && <p role="alert" className="text-xs font-semibold text-rose-600">{w.partGoneNote}</p>}
      {pageGone && <p role="alert" className="text-xs font-semibold text-rose-600">{w.pageGoneNote}</p>}
      {isSection && sections.find((s) => s.id === value)?.hidden && !nameOpensCategory(labels, value, cats, catList) && <p role="status" className="text-xs font-semibold text-amber-800">{hiddenSays ?? w.hiddenNote}</p>}
      {hiddenPage && <p role="status" className="text-xs font-semibold text-amber-800">{w.hiddenPageNote}</p>}
      {(untitled === "untitled-ar" || untitled === "untitled-en") && <p role="status" className="text-xs font-semibold text-amber-800">{pageLinkNote(lang, untitled)}</p>}
      {making && (
        <NewPageDialog
          lang={lang}
          textLang={textLang}
          onClose={() => setMaking(false)}
          onCreated={(id) => {
            setVersion((v) => v + 1);
            setMaking(false);
            setWebMode(false);
            onChange(`page:${id}`);
          }}
        />
      )}
    </div>
  );
}

/** Makes a page of the store: he picks a ready page to start from, then writes its title and text. `textLang`: the language
    his words are written in (translations.ts TextLang): the title box starts in it, is saved in it and checked in it. */
export function NewPageDialog({ lang, textLang = lang, onClose: closed, onCreated }: { lang: Lang; textLang?: Lang; onClose: () => void; onCreated: (id: number) => void }) {
  const w = words[lang];
  const tl = textLang;
  const other = tl === "ar" ? "en" : "ar";
  const [tpl, setTpl] = useState(pageTemplates[0]);
  const [title, setTitle] = useState(pageTemplates[0].title[tl]);
  const [error, setError] = useState("");
  /* a title he typed is not lost by a press outside, Escape or leaving (leaveGuard.ts) */
  const leave = useLeaveGuard(title !== tpl.title[tl]);
  const onClose = useCallback(() => leave(closed), [leave, closed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const create = () => {
    if (editLocked()) return setError(w.demo);
    if (!visibleLength(title)) return setError(w.errTitle);
    const list = loadPages();
    /* never the number of a page deleted before: a link that still names it must not lead to this new page */
    const id = newPageId(list, loadSavedPages());
    /* Untouched, the ready page keeps both of its languages; written by him, the text is in the language he wrote it in */
    const same = title === tpl.title[tl];
    /* it starts hidden: customers see it once he turns on «منشورة» / "Published" on the page (owner, 17 Dec 2026, decision #16) */
    const page = {
      id,
      type: 0 as const,
      published: false,
      footer: true,
      title: same ? tpl.title : ({ [tl]: cleanLine(title), [other]: "" } as { en: string; ar: string }),
      content: returnsBoth(tpl.content, returnDaysNow()),
      created: Date.now(),
    };
    if (!savePages([page, ...list])) return setError(w.full);
    /* the store preview reads its pages again */
    window.dispatchEvent(new Event("storage"));
    onCreated(id);
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={w.title} className="dash max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-card p-6 text-fg shadow-2xl ring-1 ring-fg/10">
        <h2 className="text-lg font-bold">{w.title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">{w.hint}</p>

        <p className="mt-4 text-sm font-semibold">{w.start}</p>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {pageTemplates.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={tpl.id === p.id}
              onClick={() => {
                setTpl(p);
                setTitle(p.title[tl]);
                setError("");
              }}
              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${tpl.id === p.id ? "border-primary bg-primary/10 text-primary" : "border-fg/15 hover:bg-soft"}`}
            >
              {p.name[lang]}
            </button>
          ))}
        </div>

        <label className="mt-4 block text-sm font-semibold">
          {w.pageTitle}
          <input value={title} onChange={(e) => { setTitle(e.target.value); setError(""); }} maxLength={60} className={`${input} mt-1.5 h-11`} />
        </label>
        {sameNamePage(loadPages(), null, tl, title) && <p role="status" className="mt-1.5 text-xs font-semibold text-amber-800">{SAME_NAME_WORDS[lang]}</p>}

        {error && <p role="alert" className="mt-3 text-sm font-semibold text-rose-600">{error}</p>}
        <div className="mt-5 flex gap-2">
          <button type="button" onClick={create} className="h-11 rounded-xl bg-ink px-6 text-sm font-semibold text-onink transition hover:bg-deep">{w.create}</button>
          <button type="button" onClick={onClose} className="h-11 rounded-xl border border-fg/20 px-5 text-sm font-semibold transition hover:bg-soft">{w.cancel}</button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Moving a picture inside its frame ---------------- */

const moveWords = {
  en: { hint: "Drag the picture inside the frame, and use the slider to zoom.", zoom: "Zoom", reset: "Put it back in the middle" },
  ar: { hint: "اسحب الصورة داخل الإطار، واستخدم الشريط للتكبير والتصغير.", zoom: "التكبير", reset: "إرجاعها إلى الوسط" },
};

/** The frame a picture is shown in, drawn at a small size: he pulls the picture with the mouse (or a finger) to where it fits */
export function PictureMover({ lang, image, value, onChange, ratio, radius, fill = false, video = false }: { lang: Lang; image: string; /* `image` is a looping video (the page background): it is moved the same way */ video?: boolean; value?: { x: number; y: number; zoom: number }; /* the picture always fills its frame: it pans and zooms in, never leaving a gap */ fill?: boolean; onChange: (v: { x: number; y: number; zoom: number }) => void; ratio: string; radius: string }) {
  const w = moveWords[lang];
  const v = value ?? { x: 0, y: 0, zoom: 1 };
  const grab = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const lim = fill ? 50 : 90;
  const clamp = (n: number) => Math.round(Math.max(-lim, Math.min(lim, n)));
  if (!image) return null;
  return (
    <div className="space-y-2.5">
      <p className="text-xs leading-relaxed text-muted">{w.hint}</p>
      <div
        className="relative mx-auto w-44 touch-none select-none overflow-hidden bg-soft ring-2 ring-primary/40"
        style={{ aspectRatio: ratio, borderRadius: radius, cursor: grab.current ? "grabbing" : "grab" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          grab.current = { px: e.clientX, py: e.clientY, x: v.x, y: v.y };
        }}
        onPointerMove={(e) => {
          const g = grab.current;
          if (!g) return;
          const r = e.currentTarget.getBoundingClientRect();
          const x = clamp(g.x + ((e.clientX - g.px) / r.width) * 100), y = clamp(g.y + ((e.clientY - g.py) / r.height) * 100);
          /* a press that has not moved it is no change */
          if (x !== v.x || y !== v.y) onChange({ ...v, x, y });
        }}
        onPointerUp={() => (grab.current = null)}
        onPointerCancel={() => (grab.current = null)}
      >
        {video ? (
          <video src={image} muted loop autoPlay playsInline draggable={false} className="pointer-events-none h-full w-full object-cover" style={fill ? picFill(v) : { transform: `translate(${v.x}%, ${v.y}%) scale(${v.zoom})` }} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" draggable={false} className="h-full w-full object-cover" style={fill ? picFill(v) : { transform: `translate(${v.x}%, ${v.y}%) scale(${v.zoom})` }} />
        )}
      </div>
      <label className="flex items-center gap-3 text-xs font-semibold text-fg/80">
        {w.zoom}
        <input type="range" min={fill ? 100 : 50} max={300} value={Math.round(v.zoom * 100)} onChange={(e) => onChange({ ...v, zoom: Number(e.target.value) / 100 })} className="h-2 flex-1 accent-primary" />
        <span className="w-10 text-end tabular-nums" dir="ltr">{Math.round(v.zoom * 100)}%</span>
      </label>
      {(v.x !== 0 || v.y !== 0 || v.zoom !== 1) && (
        <button type="button" onClick={() => onChange({ x: 0, y: 0, zoom: 1 })} className="text-sm font-semibold text-primary hover:underline">{w.reset}</button>
      )}
    </div>
  );
}
