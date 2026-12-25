"use client";

/* The header's forms: the side menu button, search and cart, the links and their dropdown menus, its look and the announcement bar. */

import { useContext, useEffect, useState } from "react";
import type { Lang } from "../content";
import { dropNavHidden, NAV_MENU_CARDS_MAX, NAV_MENU_LINKS_MAX, NAV_MENU_NAME_MAX, NAV_MENU_SUB_MAX, type NavLink, type NavMenu, type NavMenuCard, type NavMenuLink, type NavMenuSubLink, ANNOUNCE_MESSAGES_MAX, ANNOUNCE_TEXT_MAX, HAS_SAVED_LIST, type StorefrontConfig, ANNOUNCE_LEAD_MAX, BAR_LINKS_MAX, BAR_LINK_MAX, swapNavHidden, FREE_DELIVERY_AMOUNT } from "../storefront/config";
import { copy as storeCopy, onColor } from "../storefront/parts";
import { useItemKeys } from "./itemKeys";
import { RudeNote } from "../RudeNote";
import { matchCategory } from "../storefront/useStoreData";
import { menuCategories, type CategoryItem } from "../storefront/categories";
import { categoryOfLink, isPhoneLink, productOfLink } from "../storefront/categoryLinks";
import { Blocked, ColorPicker, Field, input, SecondsPicker, Toggle } from "./controls";
import { dc } from "./copy";
import { LinkPicker, NameOpensCategory, pageLinkNote, pageLinkState, useCategoryList, useStoreLangs, useStoreCategories, useStoreProducts } from "./PageLink";
import { inView, useTextLang } from "./translations";
import { coverFirstAnywhere } from "../storefront/sections";
import { usePublicSettings } from "../platformPublic";
import { headerWithLanguage, storeOnlyLang } from "../storeEnglish";
import { load as loadInfoPages } from "../infoPagesStore";
import { hex, legibleOn, readsOn } from "../storefront/footerColors";
import { langOr } from "../langs";
import { popT, itemWords, limitWords, englishT, megaWords } from "./panelWords";
import { why, type SetCfg, Seg, FillPicker, ColorChip, ShopNow, usePartData, Part, CharCount, Bad, PhotoPicker } from "./panelParts";
import { LinkAsk, ItemList, AddLimited, ItemCard, newKey, StackArrows } from "./listParts";
import { NamePlace } from "./identityForms";
import { DrawerItemsForm, ownLinkUnseen, useLinkUnseen } from "./linkForms";

/** A link with no name yet that is sent to a page of the store (one just made from its list too) takes the page's title,
    each language its own (a title missing in one language leaves that name empty). Written as the panels see the design
    (`lang`: the designer's, `textLang`: the language the boxes write, translations.ts inView), so on an Arabic-only store in
    the English designer the Arabic title lands in the store's Arabic */
function pageNames(link: { en: string; ar: string }, to: string, lang: Lang, textLang: Lang): { en?: string; ar?: string } {
  const m = /^page:(\d+)$/.exec(to);
  if (!m || link.en.trim() || link.ar.trim()) return {};
  const page = loadInfoPages().find((p) => p.id === Number(m[1]));
  return page ? inView({ en: (page.title.en ?? "").trim().slice(0, 30), ar: (page.title.ar ?? "").trim().slice(0, 30) }, lang, textLang) : {};
}

/** The sidebar (the button at the top that opens the store's side list): whether it shows, what it lists and his own links in it */
export function SidebarSettingsForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const t = dc[lang];
  return (
    <>
      <div>
        <Toggle on={cfg.header.showMenu} onChange={(v) => setCfg((c) => ({ ...c, header: { ...c.header, showMenu: v } }))} label={t.header.showMenu} />
        {!cfg.header.showMenu && <Tip text={t.header.tipMenu} />}
        {cfg.theme.fx?.includes("sideMenu") && <p className="mt-1 text-[11px] leading-relaxed text-muted">{why(lang, "في هذا الثيم يظهر رأس الصفحة على الكمبيوتر عمودًا بجانب الصفحة بلا هذا الزر، وعلى الهاتف يظهر الزر دائمًا.", "On a computer this theme shows the header as a column beside the page, without this button; on phones the button always shows.")}</p>}
      </div>
      <Blocked when={!cfg.header.showMenu} why={why(lang, `يعمل فقط عند تشغيل «${t.header.showMenu}».`, `Works only when “${t.header.showMenu}” is on.`)}>
        <DrawerItemsForm lang={lang} cfg={cfg} setCfg={setCfg} />
      </Blocked>
    </>
  );
}

/* The words of the Search and cart screen */
const scT = {
  ar: {
    search: "البحث",
    cart: "السلة",
    searchLook: "البحث مفتوح دائمًا",
    barOn: "خانة البحث ظاهرة دائمًا في رأس الصفحة.",
    barOff: "تظهر أيقونة بحث، وتفتح الخانة عند الضغط عليها.",
    suggest: "اقتراحات أثناء الكتابة",
    suggestOn: "أثناء كتابة العميل تظهر تحت خانة البحث حتى 5 منتجات مطابقة، مع «عرض كل النتائج». وتظهر النتائج كلها عند الضغط على Enter.",
    suggestOff: "تظهر النتائج كلها أثناء الكتابة، بلا قائمة تحت الخانة.",
    size: "عرض خانة البحث",
    sizeIcon: "عرض الخانة عندما تُفتح بالضغط على الأيقونة.",
    small: "صغير",
    medium: "متوسط",
    large: "كبير",
    place: "مكان شريط البحث",
    middle: "في الوسط",
    byMenu: "بجانب زر القائمة",
    byCart: "بجانب السلة",
    words: "نص خانة البحث",
    phone: "على الجوال يظهر البحث كأيقونة دائمًا لضيق المساحة.",
    cartLook: "شكل السلة",
    saved: "زر المفضلة",
    withTotal: "أيقونة ومبلغ السلة",
    iconAlone: "أيقونة فقط",
    pillCart: "زر دائري (شكل «لَمّة»)",
    language: "اللغة",
    langBtn: "زر تغيير اللغة",
    langOn: "يظهر زر في رأس الصفحة يبدّل المتجر بين العربية والإنجليزية للزائر، ويتذكّر اختياره في هذا المتجر.",
    langOff: "يظهر المتجر بلغة الزائر دون زر لتغييرها.",
    langWrite: "اكتب عناوينك ونصوصك باللغتين: النص المكتوب بلغة واحدة يظهر كما هو في اللغة الأخرى.",
  },
  en: {
    search: "Search",
    cart: "Cart",
    searchLook: "Search always open",
    barOn: "The search box always shows in the header.",
    barOff: "A search icon shows, and the box opens when it is pressed.",
    suggest: "Suggestions while typing",
    suggestOn: "As customers type, up to 5 matching products show under the search box, with “See all results”. All the results show when they press Enter.",
    suggestOff: "All the results show as customers type, with no list under the box.",
    size: "Search width",
    sizeIcon: "How wide the field is when it opens from the icon.",
    small: "Small",
    medium: "Medium",
    large: "Large",
    place: "Search bar place",
    middle: "In the middle",
    byMenu: "Beside the menu button",
    byCart: "Beside the cart",
    words: "Search field text",
    phone: "On phones the search is always an icon, as there is little room.",
    cartLook: "Cart look",
    saved: "Favourites button",
    withTotal: "Icon and cart total",
    iconAlone: "Icon only",
    pillCart: "Round button (Lamma style)",
    language: "Language",
    langBtn: "Language switch button",
    langOn: "A button in the header switches the store between Arabic and English for the visitor, and remembers the choice for this store.",
    langOff: "The store shows in the visitor's language, with no button to change it.",
    langWrite: "Write your titles and texts in both languages: a text written in one language only shows as it is in the other.",
  },
} as const;

/** Anaqa's header is a column beside the page on a computer (theme.fx sideMenu): the choices that shape the header row say
    where they show */
function SideHeadNote({ lang, cfg, tablet }: { lang: Lang; cfg: StorefrontConfig; /* the choice shows on tablets only (a phone always has the icon) */ tablet?: boolean }) {
  if (!cfg.theme.fx?.includes("sideMenu")) return null;
  return <p className="text-[11px] leading-relaxed text-muted">{tablet ? why(lang, "في هذا الثيم يظهر رأس الصفحة على الكمبيوتر عمودًا بجانب الصفحة، لذلك يظهر هذا على الجهاز اللوحي فقط.", "On a computer this theme shows the header as a column beside the page, so this shows on tablets only.") : why(lang, "في هذا الثيم يظهر رأس الصفحة على الكمبيوتر عمودًا بجانب الصفحة، لذلك يظهر هذا على الهاتف والجهاز اللوحي فقط.", "On a computer this theme shows the header as a column beside the page, so this shows on phones and tablets only.")}</p>;
}

/** Search and cart: how the header's search and cart look, their size and where they sit, in one screen */
export function SearchCartForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const w = scT[lang];
  const nav = cfg.nav;
  const setNav = (patch: Partial<StorefrontConfig["nav"]>) => setCfg((c) => ({ ...c, nav: { ...c.nav, ...patch } }));
  const centered = cfg.identity.align === "center";
  /* the search box open all the time, or an icon (with none chosen: open beside a name at the side in the sidebar-button header) */
  const bar = (nav.searchLook ?? (nav.style === "button" && !centered ? "bar" : "icon")) === "bar";
  const words = cfg.texts.search[lang] ?? "";
  const heading = "text-xs font-bold uppercase tracking-wide text-muted";
  const englishFeature = usePublicSettings().store_english.on;
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <h3 className={heading}>{w.search}</h3>
        {(
          /* on: the search box is open all the time; off: an icon that opens it when pressed */
          <div>
            <Toggle on={bar} onChange={(on) => setNav({ searchLook: on ? "bar" : "icon" })} label={w.searchLook} />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">{bar ? w.barOn : w.barOff}</p>
            <SideHeadNote lang={lang} cfg={cfg} tablet />
          </div>
        )}
        {/* the width of the always-open bar, or of the field the icon opens */}
        {(
          <Part lang={lang} label={w.size} hint={bar ? undefined : w.sizeIcon}>
            <Seg value={nav.searchSize ?? "medium"} onChange={(searchSize) => setNav({ searchSize })} cols={3} options={[{ key: "small", label: w.small }, { key: "medium", label: w.medium }, { key: "large", label: w.large }]} />
          </Part>
        )}
        {/* the place is a choice only in the sidebar-button header (in the others it sits with the buttons) */}
        {(
          <Blocked when={!bar || nav.style !== "button"} why={!bar ? why(lang, `يعمل فقط عند تشغيل «${w.searchLook}».`, `Works only when “${w.searchLook}” is on.`) : why(lang, `لا يعمل مع روابط داخل رأس الصفحة («${dc[lang].rows.navigation}»): تبقى خانة البحث بجانب السلة.`, `Doesn't work with links in the header (“${dc[lang].rows.navigation}”): the search box stays beside the cart.`)}>
          <Part lang={lang} label={w.place}>
            <Seg value={nav.searchPlace ?? "middle"} onChange={(searchPlace) => setNav({ searchPlace })} options={[{ key: "middle", label: centered ? w.byMenu : w.middle }, { key: "cart", label: w.byCart }]} />
          </Part>
          </Blocked>
        )}
        {/* «اقتراحات أثناء الكتابة» (decision #25): on unless he turns it off */}
        <div>
          <Toggle on={nav.suggest !== false} onChange={(suggest) => setNav({ suggest })} label={w.suggest} />
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{nav.suggest !== false ? w.suggestOn : w.suggestOff}</p>
        </div>
        <Part lang={lang} label={w.words} preview={words || storeCopy[lang].search}>
          <input value={words} onChange={(e) => { const v = e.target.value; setCfg((c) => ({ ...c, texts: { ...c.texts, search: { ...c.texts.search, [lang]: v } } })); }} placeholder={storeCopy[lang].search} maxLength={60} className={`${input} h-11`} />
          <CharCount value={words} max={60} text={cfg.texts.search} />
          <RudeNote lang={lang} text={words} />
        </Part>
        <p className="text-[11px] leading-relaxed text-muted">{w.phone}</p>
      </div>
      <div className="space-y-3 border-t border-fg/10 pt-4">
        <h3 className={heading}>{w.cart}</h3>
        <Part lang={lang} label={w.cartLook}>
          {nav.style === "button" && <Seg value={/* (Hadiya's cart in the row of links has no total until it is asked for) */ nav.cartTotal ?? !cfg.theme.fx?.includes("hadiya") ? "total" : "icon"} onChange={(v) => setNav({ cartTotal: v === "total" })} options={[{ key: "total", label: w.withTotal }, { key: "icon", label: w.iconAlone }]} />}
          {nav.style === "links" && (
            <Blocked when={!!cfg.theme.fx?.includes("sideMenu")} why={why(lang, "في هذا الثيم تبقى السلة أيقونة: على الكمبيوتر رأس الصفحة عمود بجانب الصفحة، وعلى الهاتف والجهاز اللوحي لا مكان للكلمات.", "In this theme the cart stays an icon: on a computer the header is a column beside the page, and phones and tablets have no room for the words.")}>
              <Seg value={nav.cartLook ?? "icon"} onChange={(cartLook) => setNav({ cartLook })} options={[{ key: "icon", label: popT[lang].cartIcon }, { key: "text", label: popT[lang].cartText }]} />
              {nav.cartLook === "text" && !!cfg.theme.fx?.length && <p className="mt-1 text-[11px] leading-relaxed text-muted">{why(lang, "على الهاتف والجهاز اللوحي تبقى أيقونات، لضيق المكان.", "On phones and tablets they stay icons, as there is little room.")}</p>}
            </Blocked>
          )}
          {nav.style === "button" && <SideHeadNote lang={lang} cfg={cfg} tablet />}
          {nav.style === "pill" && <p className="text-xs text-muted">{w.pillCart}</p>}
        </Part>
        {/* the heart (or the word "Saved") beside the basket: only the links header has one, and only once there is a
            saved list for it to open (HAS_SAVED_LIST in storefront/config.ts); until then the switch is not shown */}
        {HAS_SAVED_LIST && <Blocked when={nav.style !== "links"} why={why(lang, `يعمل فقط مع «${dc[lang].luxe.navLinks}» (من «${dc[lang].luxe.navStyle}»).`, `Works only with “${dc[lang].luxe.navLinks}” (in “${dc[lang].luxe.navStyle}”).`)}>
          <Toggle on={nav.showSaved !== false} onChange={(showSaved) => setNav({ showSaved })} label={w.saved} />
        </Blocked>}
      </div>
      {/* the visitors' language button (header.showLanguage), in every header look; off unless he turns it on. With Diwan's
          store_english switch on it follows the store's language, in Store identity (StoreLanguagePicker): only said here */}
      <div className="space-y-3 border-t border-fg/10 pt-4">
        <h3 className={heading}>{w.language}</h3>
        {englishFeature ? (
          <p className="text-[11px] leading-relaxed text-muted">{englishT[lang].header}</p>
        ) : (
        <div>
          {/* Diwan's switch off: every store is in both languages and this is only the button. A store language chosen while
              it was on follows it (on: both; off: the one it had, Arabic for both), so turning Diwan's switch on again keeps
              what he sees now */}
          <Toggle on={cfg.header.showLanguage} onChange={(showLanguage) => setCfg((c) => ({ ...c, header: c.header.storeLanguage ? headerWithLanguage(c.header, showLanguage ? "both" : langOr(c.header.storeLanguage)) : { ...c.header, showLanguage } }))} label={w.langBtn} />
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{cfg.header.showLanguage ? w.langOn : w.langOff}</p>
          {cfg.header.showLanguage && <p className="mt-1 text-[11px] leading-relaxed text-muted">{w.langWrite}</p>}
        </div>
        )}
      </div>
    </div>
  );
}

/** Navigation design: how visitors move around the store from the top of the page (a sidebar button, links in the header or
    pill buttons), the header links themselves and their colors */
/* what a header link still needs before customers see it */
/* on a link customers do not see (it is not in the preview's header either): what it is missing, as a button that opens it */
const navMissing = {
  en: { both: "Hidden from customers: write its name and choose where it goes.", name: "Hidden from customers: write its name.", to: "Hidden from customers: choose where it goes." },
  ar: { both: "مخفي عن العملاء: اكتب اسمه واختر وجهته.", name: "مخفي عن العملاء: اكتب اسمه.", to: "مخفي عن العملاء: اختر وجهته." },
};

/** A header link's dropdown: a plain link or a dropdown, and what the dropdown shows */
const newMenuId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
function NavDropdownForm({ lang, link, onChange }: { lang: Lang; link: NavLink; onChange: (menu: NavMenu | undefined) => void }) {
  const w = megaWords[lang];
  /* the categories the dropdown lists: never the "Other" group, as on the store (menuCategories) */
  const cats = menuCategories(useStoreCategories(lang));
  const catList = useCategoryList();
  /* a link customers miss (to a block they don't see, words naming no category): said under it, as on the header's links */
  const linkUnseen = useLinkUnseen(lang);
  const m = link.menu;
  const kids = m?.links ?? [];
  const setKids = (links: NavMenuLink[]) => m && onChange({ ...m, links });
  const editKid = (j: number, patch: Partial<NavMenuLink>) => setKids(kids.map((x, n) => (n === j ? { ...x, ...patch } : x)));
  const moveKid = (j: number, d: -1 | 1) => {
    const to = j + d;
    if (to < 0 || to >= kids.length) return;
    const next = [...kids];
    [next[j], next[to]] = [next[to], next[j]];
    setKids(next);
  };
  const cards = m?.cards ?? [];
  const setCards = (list: NavMenuCard[]) => m && onChange({ ...m, cards: list });
  /* the categories he left out of "All categories" (matched like the store matches them) */
  const hidden = (c: string) => (m?.hide ?? []).some((h) => matchCategory(h, [c], catList));
  const x = (onClick: () => void, label: string) => (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-rose-50 hover:text-rose-600">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden className="h-4 w-4"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>
  );
  const name = (value: string, set: (v: string) => void, label: string, text?: object) => (
    <div className="min-w-0 flex-1">
      <input value={value} onChange={(e) => set(e.target.value)} placeholder={label} aria-label={label} maxLength={NAV_MENU_NAME_MAX} className={`${input} h-10 w-full`} />
      <CharCount value={value} max={NAV_MENU_NAME_MAX} text={text} />
      <RudeNote lang={lang} text={value} />
    </div>
  );
  return (
    <div className="space-y-3">
      <Field label={w.type}>
        <Seg value={m ? "menu" : "link"} onChange={(v) => onChange(v === "menu" ? { kind: "categories", pictures: true } : undefined)} options={[{ key: "link", label: w.link }, { key: "menu", label: w.menu }]} />
      </Field>
      {m && (
        <>
          <Field label={w.look}>
            <Seg value={m.look ?? "panel"} onChange={(look) => onChange({ ...m, look })} options={[{ key: "panel", label: w.lookPanel }, { key: "list", label: w.lookList }]} />
          </Field>
          <Field label={w.shows}>
            <div className="space-y-2.5">
              <Seg value={m.kind} onChange={(kind) => onChange({ ...m, kind })} options={[{ key: "categories", label: w.all }, { key: "links", label: w.picked }]} />
              {m.kind === "categories" ? (
                <>
                  <p className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed ${cats.length ? "bg-soft text-muted" : "bg-amber-50 text-amber-800"}`}>{cats.length ? w.catsHint(cats.length) : w.noCats}</p>
                  {/* which categories show (menu test #6): every one is ticked until he leaves it out; new ones show by themselves */}
                  {cats.length > 0 && (
                    <ul className="divide-y divide-fg/10 rounded-lg border border-fg/10">
                      {cats.map((c) => (
                        <li key={c}>
                          <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm">
                            <input type="checkbox" checked={!hidden(c)} onChange={(e) => onChange({ ...m, hide: e.target.checked ? (m.hide ?? []).filter((h) => !matchCategory(h, [c], catList)) : [...(m.hide ?? []), c] })} className="h-4 w-4 accent-[rgb(var(--primary))]" />
                            <span className={`min-w-0 truncate ${hidden(c) ? "text-muted line-through" : ""}`}>{c}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Toggle on={m.pictures !== false} onChange={(pictures) => onChange({ ...m, pictures })} label={w.pictures} />
                  <Toggle on={!!m.counts} onChange={(counts) => onChange({ ...m, counts })} label={w.counts} />
                </>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[11px] leading-relaxed text-muted">{w.linksHint}</p>
                  {kids.map((k, j) => {
                    const subs = k.links ?? [];
                    const setSubs = (list: NavMenuSubLink[]) => editKid(j, { links: list.length ? list : undefined });
                    return (
                      <div key={k.id} className="space-y-2 rounded-xl border border-fg/10 p-2.5">
                        <div className="flex items-start gap-2">
                          <StackArrows lang={lang} first={j === 0} last={j === kids.length - 1} onMove={(d) => moveKid(j, d)} />
                          {name(k.label[lang] ?? "", (v) => editKid(j, { label: { ...k.label, [lang]: v } }), subs.length ? w.headingName : w.childName, k.label)}
                          {x(() => setKids(kids.filter((_, n) => n !== j)), w.remove)}
                        </div>
                        <LinkPicker lang={lang} value={k.link} onChange={(to) => editKid(j, { link: to })} label={subs.length ? w.headingTo : w.childTo} labels={[k.label.en, k.label.ar]} />
                        {linkUnseen(k.link, [k.label.en, k.label.ar]) && <p className="text-[11px] font-semibold text-amber-700">{subs.length ? headingLinkUnseen[lang] : ownLinkUnseen[lang]}</p>}
                        {subs.length > 0 && !k.link.trim() && <p className="text-[11px] leading-relaxed text-muted">{w.headingPlain}</p>}
                        {/* his own picture for the link (shown while "Pictures" is on) */}
                        {m.pictures && (
                          <Field label={w.ownPic}>
                            <PhotoPicker lang={lang} value={k.image ?? ""} onChange={(image) => editKid(j, { image: image || undefined })} max={600} />
                          </Field>
                        )}
                        {/* the links under it: it becomes the heading of a column (menu test #1) */}
                        {subs.length > 0 && (
                          <ul className="space-y-2 border-s-2 border-fg/10 ps-3">
                            {subs.map((sub, n) => (
                              <li key={sub.id} className="space-y-1.5">
                                <div className="flex items-start gap-2">
                                  {name(sub.label[lang] ?? "", (v) => setSubs(subs.map((y, q) => (q === n ? { ...y, label: { ...y.label, [lang]: v } } : y))), w.subName, sub.label)}
                                  {x(() => setSubs(subs.filter((_, q) => q !== n)), w.remove)}
                                </div>
                                <LinkPicker lang={lang} value={sub.link} onChange={(to) => setSubs(subs.map((y, q) => (q === n ? { ...y, link: to } : y)))} label={w.childTo} labels={[sub.label.en, sub.label.ar]} />
                                {linkUnseen(sub.link, [sub.label.en, sub.label.ar]) && <p className="text-[11px] font-semibold text-amber-700">{ownLinkUnseen[lang]}</p>}
                              </li>
                            ))}
                          </ul>
                        )}
                        {subs.length < NAV_MENU_SUB_MAX && (
                          <button type="button" onClick={() => setSubs([...subs, { id: newMenuId("s"), label: { en: "", ar: "" }, link: "" }])} className="text-xs font-semibold text-primary hover:underline">{w.addSub}</button>
                        )}
                      </div>
                    );
                  })}
                  {kids.length < NAV_MENU_LINKS_MAX && (
                    <button type="button" onClick={() => setKids([...kids, { id: newMenuId("m"), label: { en: "", ar: "" }, link: "" }])} className="text-sm font-semibold text-primary hover:underline">{w.add}</button>
                  )}
                  <Toggle on={!!m.pictures} onChange={(pictures) => onChange({ ...m, pictures })} label={w.linkPictures} />
                </div>
              )}
            </div>
          </Field>
          {/* pictures beside the links, each with his own picture, words and link (menu test #2) */}
          <Field label={w.cards} hint={w.cardsHint}>
            <div className="space-y-2.5">
              {cards.map((k, j) => (
                <div key={k.id} className="space-y-2 rounded-xl border border-fg/10 p-2.5">
                  <div className="flex items-start gap-2">
                    {name(k.label[lang] ?? "", (v) => setCards(cards.map((y, q) => (q === j ? { ...y, label: { ...y.label, [lang]: v } } : y))), w.cardName, k.label)}
                    {x(() => setCards(cards.filter((_, q) => q !== j)), w.removeCard)}
                  </div>
                  <PhotoPicker lang={lang} value={k.image} onChange={(image) => setCards(cards.map((y, q) => (q === j ? { ...y, image } : y)))} max={900} />
                  {!k.image && <p className="text-[11px] font-semibold text-amber-700">{w.cardNoPic}</p>}
                  <LinkPicker lang={lang} value={k.link} onChange={(to) => setCards(cards.map((y, q) => (q === j ? { ...y, link: to } : y)))} label={w.childTo} labels={[k.label.en, k.label.ar]} />
                  {linkUnseen(k.link, [k.label.en, k.label.ar]) && <p className="text-[11px] font-semibold text-amber-700">{ownLinkUnseen[lang]}</p>}
                </div>
              ))}
              {cards.length < NAV_MENU_CARDS_MAX && <button type="button" onClick={() => setCards([...cards, { id: newMenuId("c"), image: "", label: { en: "", ar: "" }, link: "" }])} className="text-sm font-semibold text-primary hover:underline">{w.addCard}</button>}
            </div>
          </Field>
        </>
      )}
    </div>
  );
}

/** Whether a dropdown has something to show customers (the store's rule: StorefrontTheme navOwn, megaOf). `unseen`: a link
    customers miss, to a block they don't see (useLinkUnseen, the store's one rule), which fills nothing. */
const dropdownFilled = (m: NavMenu, cats: string[], lang: Lang, list: CategoryItem[] = [], unseen: (link: string, labels: (string | undefined)[]) => boolean = () => false) => {
  const named = (x: { label: { en: string; ar: string } }) => !!x.label[lang]?.trim();
  const goes = (x: { label: { en: string; ar: string }; link: string }) => !!x.link.trim() && !unseen(x.link, [x.label.en, x.label.ar]);
  if ((m.cards ?? []).some((k) => k.image && !unseen(k.link, [k.label.en, k.label.ar]))) return true;
  return m.kind === "categories"
    ? menuCategories(cats).some((c) => !(m.hide ?? []).some((h) => matchCategory(h, [c], list)))
    : (m.links ?? []).some((x) => named(x) && (x.links?.length ? x.links.some((k) => named(k) && goes(k)) : goes(x)));
};

export function NavigationForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const lx = dc[lang].luxe;
  /* the language the boxes write (translations.ts TextLang): a link named after its page takes the title in it */
  const textLang = useTextLang(lang);
  /* a link customers miss: to a block they don't see, with words that name no category (the store's one rule) */
  const linkUnseen = useLinkUnseen(lang);
  /* dropdowns and links to categories (Diwan's mega_menu switch) */
  const megaOn = usePublicSettings().mega_menu.on;
  /* a dropdown's "View all" with nowhere of his own (or one customers don't see) leads where the store's does: a dropdown
     of categories to all the products (the store's Shop now target, HomeShopNow: the same one as StorefrontTheme megaOf),
     and with no such products part customers see, nowhere: then the dropdown has no "View all" at all */
  const shopNow = useContext(ShopNow);
  const viewAllNone = (m: NavMenu) => m.kind === "links" || !shopNow;
  const navCats = useStoreCategories(lang);
  const navList = useCategoryList();
  const navProducts = useStoreProducts();
  /* the store's languages: a link to a page with no title in one of them is hidden from its customers */
  const storeLangs = useStoreLangs();
  /* the header link whose trash was pressed: it asks before it goes */
  const [asking, setAsking] = useState<number | null>(null);
  /* a link just added opens by itself, the others stay closed under their names */
  const [added, setAdded] = useState<number | null>(null);
  const navKeys = useItemKeys(cfg.nav.links);
  /* a link just added: once its card has slid open, the cursor waits in its name (then it is let go: another link that
     comes to its place is not the one he added) */
  useEffect(() => {
    if (added === null) return;
    const t = setTimeout(() => {
      (document.querySelector(`[data-nav-name="${added}"]`) as HTMLInputElement | null)?.focus();
      setAdded(null);
    }, 260);
    return () => clearTimeout(t);
  }, [added]);
  /* the note on a hidden link pressed: its card opens, with where it goes open too (or its name, when that is what is
     missing), and the cursor goes there; let go right after, so the next press opens it again */
  const [aim, setAim] = useState<{ i: number; to: boolean } | null>(null);
  useEffect(() => {
    if (!aim) return;
    const t = setTimeout(() => {
      const el = aim.to
        ? document.querySelector<HTMLElement>(`[data-nav-to="${aim.i}"] :is(button, select, input)`)
        : document.querySelector<HTMLElement>(`[data-nav-name="${aim.i}"]`);
      el?.focus();
      setAim(null);
    }, 260);
    return () => clearTimeout(t);
  }, [aim]);
  return (
    <>
      <Part lang={lang} label={lx.navStyle}>
        <Seg value={cfg.nav.style} onChange={(style) => setCfg((c) => ({ ...c, nav: { ...c.nav, style } }))} cols={3} options={[{ key: "button", label: lx.navButton }, { key: "links", label: lx.navLinks }, { key: "pill", label: popT[lang].navPill }]} />
        <SideHeadNote lang={lang} cfg={cfg} />
      </Part>
      {/* a style that would show nothing says why, instead of seeming to do nothing (outside the fold, so it shows while closed) */}
      {cfg.nav.style === "button" && !cfg.header.showMenu && !cfg.nav.links.some((l) => (l.en.trim() || l.ar.trim()) && (l.to?.trim() || l.menu)) && <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">{popT[lang].navSidebarOff}</p>}
      {cfg.nav.style !== "button" && !cfg.nav.links.some((l) => (l.en.trim() || l.ar.trim()) && (l.to?.trim() || l.menu)) && <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">{popT[lang].navNoLinks}</p>}
      <div className="space-y-3.5">
          <p className="text-xs text-muted">{cfg.nav.style === "button" ? popT[lang].navBarHint : lx.navHint}</p>
          {/* each link folds up under its own words, in its own color */}
          <ItemList>
            {cfg.nav.links.map((l, i) => (
              <ItemCard
                key={navKeys[i]}
                lang={lang}
                name={l[lang]?.trim() || l[lang === "ar" ? "en" : "ar"]}
                empty={itemWords[lang].newLink}
                icon={<span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-fg/15" style={{ background: l.color || cfg.theme.text }} />}
                force={added === i || aim?.i === i}
                extra={cfg.nav.links.length > 1 ? <StackArrows lang={lang} first={i === 0} last={i === cfg.nav.links.length - 1} onMove={(d) => { setAdded(null); setCfg((c) => { const links = [...c.nav.links]; [links[i], links[i + d]] = [links[i + d], links[i]]; /* the side menu's left-out links are kept by their place: they move along */ return { ...c, nav: { ...c.nav, links }, drawer: swapNavHidden(c.drawer, i, i + d) }; }); }} /> : undefined}
                note={(() => {
                  /* customers only see a link with a name and somewhere to go: the card says so, open or closed */
                  const noName = !(l.en.trim() || l.ar.trim()), noTo = !l.menu && !l.to?.trim();
                  /* a link to a category the store no longer has (renamed or removed): it shows all the products */
                  const gone = categoryOfLink(l.to);
                  const goneProduct = productOfLink(l.to);
                  /* a part of the page this design no longer has (another theme was put on since) */
                  const to = l.to?.trim() ?? "";
                  const partGone = !!to && to !== "footer" && !isPhoneLink(to) && /^[\w-]{1,60}$/.test(to) && gone === null && goneProduct === null && !cfg.sections.some((x) => x.id === to);
                  if (!noName && !l.menu && ((gone !== null && !matchCategory(gone, navCats, navList)) || (goneProduct !== null && !navProducts.some((p) => p.id === goneProduct)) || partGone))
                    return (
                      <button type="button" onClick={() => setAim({ i, to: true })} className="flex w-full items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-rose-700 transition hover:bg-rose-100">
                        <span aria-hidden>⚠</span>
                        {megaWords[lang].gone}
                      </button>
                    );
                  /* a link to one of his pages that was deleted (red), is hidden or has no title in a language of the
                     store (amber): customers (in that language) don't see it (pages test #1, #11; pageLanguage.ts); the
                     same words as the picker, so it is seen with the card folded too */
                  const pageState = !noName && !l.menu ? pageLinkState(l.to, storeLangs) : null;
                  if (pageState === "gone")
                    return (
                      <button type="button" onClick={() => setAim({ i, to: true })} className="flex w-full items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-rose-700 transition hover:bg-rose-100">
                        <span aria-hidden>⚠</span>
                        {pageLinkNote(lang, pageState)}
                      </button>
                    );
                  if (pageState)
                    return (
                      <button type="button" onClick={() => setAim({ i, to: true })} className="flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-amber-800 transition hover:bg-amber-100">
                        <span aria-hidden>⚠</span>
                        {pageLinkNote(lang, pageState)}
                      </button>
                    );
                  /* a dropdown with nothing in it yet (no categories, or no finished link) */
                  if (!noName && l.menu && !dropdownFilled(l.menu, navCats, lang, navList, linkUnseen))
                    return (
                      <p className="flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-amber-800">
                        <span aria-hidden>⚠</span>
                        {megaWords[lang].empty}
                      </p>
                    );
                  /* everything set, but it leads to a part customers don't see (switched off or empty), and its words name
                     no category (one that does opens the category's page): nothing to fix on the link itself */
                  /* (a dropdown while Diwan's switch is on shows with what is in it; only its "View all" goes: said by that picker) */
                  if (!noName && !noTo && l.to && !(megaOn && l.menu) && linkUnseen(l.to, [l.en, l.ar]))
                    return (
                      <p className="flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-amber-800">
                        <span aria-hidden>⚠</span>
                        {ownLinkUnseen[lang]}
                      </p>
                    );
                  if (!noName && !noTo) return null;
                  return (
                    <button type="button" onClick={() => setAim({ i, to: noTo })} className="flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-amber-800 transition hover:bg-amber-100">
                      <span aria-hidden>⚠</span>
                      {navMissing[lang][noName ? (noTo ? "both" : "name") : "to"]}
                    </button>
                  );
                })()}
                /* it asks before it goes: while asking, the question takes the button's place */
                onRemove={asking === i ? undefined : () => setAsking(i)}
                removeLabel={lx.navRemove}
              >
                <Field label={lx.navLink}>
                  <input data-nav-name={i} value={l[lang] ?? ""} onChange={(e) => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, j) => (j === i ? { ...x, [lang]: e.target.value } : x)) } }))} placeholder={itemWords[lang].linkTextPh} aria-label={lx.navLink} maxLength={30} className={`${input} h-10`} />
                  <CharCount value={l[lang] ?? ""} text={l} max={30} />
                  <RudeNote lang={lang} text={l[lang]} />
                </Field>
                {/* a dropdown instead of a plain link (while Diwan's switch is on) */}
                {megaOn && <NavDropdownForm lang={lang} link={l} onChange={(menu) => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, j) => { if (j !== i) return x; const { menu: _was, ...rest } = x; void _was; return menu ? { ...rest, menu } : rest; }) } }))} />}
                <Part lang={lang} label={megaOn && l.menu ? megaWords[lang].viewAll : lx.navTarget} hint={megaOn && l.menu ? (viewAllNone(l.menu) ? megaWords[lang].viewAllHintLinks : megaWords[lang].viewAllHint) : undefined} force={added === i || (aim?.i === i && aim.to)}>
                  <div data-nav-to={i}>
                    <LinkPicker lang={lang} value={l.to ?? ""} onChange={(to) => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, j) => (j === i ? { ...x, to: to || undefined, /* he chose: the place it had before another theme is forgotten */ was: undefined, ...pageNames(x, to, lang, textLang) } : x)) } }))} label={megaOn && l.menu ? megaWords[lang].viewAll : lx.navTarget} {...(megaOn && l.menu ? { labels: [], hiddenSays: viewAllNone(l.menu) ? megaWords[lang].viewAllUnseenLinks : megaWords[lang].viewAllUnseen } : { labels: [l.en, l.ar] })} />
                    {!l.menu && <NameOpensCategory lang={lang} labels={[l.en, l.ar]} link={l.to} onLink={(to) => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, k) => (k === i ? { ...x, to } : x)) } }))} />}
                  </div>
                </Part>
                {/* a link can stand out in a color of its own, like a red "Sale" */}
                <ColorChip lang={lang} label={popT[lang].linkColor} value={l.color} onChange={(color) => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, j) => (j === i ? { ...x, color } : x)) } }))} onReset={() => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, j) => (j === i ? { ...x, color: undefined } : x)) } }))} on={[cfg.nav.style === "pill" ? "#ffffff" : cfg.theme.background, ...(cfg.header.showMenu ? [cfg.theme.titleStyle === "pop" ? "#ffffff" : cfg.theme.background] : [])]} />
                {asking === i && <LinkAsk lang={lang} onYes={() => { setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.filter((_, j) => j !== i) }, /* the links he left out of the side menu stay the same links */ drawer: dropNavHidden(c.drawer, [i]) })); setAsking(null); }} onNo={() => setAsking(null)} />}
              </ItemCard>
            ))}
          </ItemList>
          <AddLimited compact count={cfg.nav.links.length} max={8} label={lx.navAdd} words={limitWords[lang].links} onAdd={() => { setAdded(cfg.nav.links.length); setCfg((c) => ({ ...c, nav: { ...c.nav, links: [...c.nav.links, { key: newKey(), en: "", ar: "" }] } })); }} />
      </div>
      {/* two looks of the menu that need another setting first: after the links, which he came for */}
      <Blocked
        when={cfg.nav.style !== "links" || cfg.identity.align !== "center"}
        why={why(lang, `يعمل فقط عندما تكون الروابط داخل رأس الصفحة («${lx.navLinks}») والاسم في المنتصف («${popT[lang].placeCenter}»).`, `Works only with the links in the header (“${lx.navLinks}”) and the name in the middle (“${popT[lang].placeCenter}”).`)}
        fix={{ label: why(lang, "اضبطهما الآن", "Set both now"), run: () => setCfg((c) => ({ ...c, nav: { ...c.nav, style: "links" }, identity: { ...c.identity, align: "center" } })) }}
      >
        <Part lang={lang} label={popT[lang].navPlace}>
          <Seg value={cfg.nav.place ?? "below"} onChange={(place) => setCfg((c) => ({ ...c, nav: { ...c.nav, place } }))} options={[{ key: "below", label: popT[lang].navBelow }, { key: "start", label: popT[lang].navStart }]} />
          <SideHeadNote lang={lang} cfg={cfg} tablet />
        </Part>
      </Blocked>
      <Blocked when={cfg.nav.style !== "pill"} why={why(lang, `يعمل فقط مع «${popT[lang].navPill}» (من «${lx.navStyle}»).`, `Works only with “${popT[lang].navPill}” (in “${lx.navStyle}”).`)} fix={{ label: why(lang, `اختر «${popT[lang].navPill}»`, `Use “${popT[lang].navPill}”`), run: () => setCfg((c) => ({ ...c, nav: { ...c.nav, style: "pill" } })) }}>
        <div className="space-y-3">
          <ColorChip lang={lang} label={popT[lang].navActive} value={cfg.nav.activeColor} auto="#ff8fb1" onChange={(activeColor) => setCfg((c) => ({ ...c, nav: { ...c.nav, activeColor } }))} onReset={() => setCfg((c) => ({ ...c, nav: { ...c.nav, activeColor: undefined } }))} />
          {/* the round basket button's color; "Automatic" is Bastah's brand colour (the store draws it in StorefrontTheme's pillCart) */}
          <ColorChip lang={lang} label={popT[lang].navCart} value={cfg.nav.cartColor} auto="#ae72ff" onChange={(cartColor) => setCfg((c) => ({ ...c, nav: { ...c.nav, cartColor } }))} onReset={() => setCfg((c) => ({ ...c, nav: { ...c.nav, cartColor: undefined } }))} />
        </div>
      </Blocked>
    </>
  );
}

/* a dropdown heading (links under it) whose link goes to a block customers don't see: the store shows it as plain words */
const headingLinkUnseen = { en: "Customers see this heading as plain words: the section it leads to is hidden or empty.", ar: "يرى العملاء هذا العنوان كنص فقط: القسم الذي يقود إليه مخفي أو فارغ." };

/* a message of the bar whose link goes to a block customers don't see: the store shows the message without its link */
const freeCodeNote = {
  en: `Customers see your free delivery amount in place of ${FREE_DELIVERY_AMOUNT}. While free delivery is off, they do not see this message.`,
  ar: `يرى عملاؤك مبلغ التوصيل المجاني مكان ${FREE_DELIVERY_AMOUNT}. وحين يكون التوصيل المجاني متوقفًا لا تظهر لهم هذه الرسالة.`,
} as const;
/* a message of the bar whose link goes to a block customers don't see: the store shows the message without its link */
export function AnnouncementForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const t = dc[lang].sub.announcement;
  const a = cfg.announcement;
  const set = (patch: Partial<StorefrontConfig["announcement"]>) => setCfg((c) => ({ ...c, announcement: { ...c.announcement, ...patch } }));
  const edit = (i: number, patch: Partial<StorefrontConfig["announcement"]["messages"][number]>) => set({ messages: a.messages.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const last = a.messages[a.messages.length - 1];
  /* a link customers miss (to a block they don't see, words naming no category: the store's one rule) */
  const linkUnseen = useLinkUnseen(lang);
  /* a message he has just added opens by itself, and once its card has slid open the cursor waits in its words (as a new header link) */
  const [added, setAdded] = useState<number | null>(null);
  const messageKeys = useItemKeys(a.messages);
  const barLinkKeys = useItemKeys(a.links ?? []);
  useEffect(() => {
    if (added === null) return;
    const t = setTimeout(() => {
      (document.querySelector(`[data-announce-text="${added}"]`) as HTMLInputElement | null)?.focus();
      setAdded(null);
    }, 260);
    return () => clearTimeout(t);
  }, [added]);
  /* a side link he has just added opens, and its words box takes the cursor */
  const [addedLink, setAddedLink] = useState<number | null>(null);
  useEffect(() => {
    if (addedLink === null) return;
    const t = setTimeout(() => {
      (document.querySelector(`[data-bar-link="${addedLink}"]`) as HTMLInputElement | null)?.focus();
      setAddedLink(null);
    }, 260);
    return () => clearTimeout(t);
  }, [addedLink]);
  const seg = (on: boolean) => `h-10 flex-1 rounded-lg text-sm font-semibold transition ${on ? "bg-ink text-onink" : "text-muted hover:bg-fg/5"}`;
  type Msg = StorefrontConfig["announcement"]["messages"][number];
  /* the bar color and the text color: of one message (fading), or of the whole bar (scrolling) */
  const msgColors = (m: Msg, put: (patch: Partial<Msg>) => void) => (
    <>
      <Field label={t.color}>
        <FillPicker lang={lang} value={m.color} fallback="#ae72ff" onChange={(color) => put({ color })} label={t.color} />
      </Field>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold text-fg/80">{t.textColor}</p>
          {m.textColor && <button type="button" onClick={() => put({ textColor: "" })} className="text-xs font-semibold text-primary hover:underline">{t.auto}</button>}
        </div>
        <ColorPicker value={m.textColor || onColor(m.color)} onChange={(textColor) => put({ textColor })} label={t.textColor} bad={dc[lang].identity.hexBad} list={["#ffffff", "#1f0433", "#ffd166", "#dcc6ff", "#ffb4b4"]} />
        {/* the words' color follows the bar's until he picks one: said, so a bar color that turns the words dark is no surprise */}
        {!m.textColor && <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{lang === "ar" ? "يتغيّر وحده مع لون الشريط ليبقى سهل القراءة. اختر لونًا لتثبيته." : "It changes by itself with the bar color so it stays easy to read. Pick a color to keep it."}</p>}
        <Bad show={!!m.textColor && !readsOn(m.textColor, m.color)} text={popT[lang].lowContrast} />
      </div>
    </>
  );
  return (
    <>
      <Toggle on={a.show} onChange={(show) => set({ show })} label={t.show} />
      <Blocked when={!a.show} why={why(lang, `يعمل فقط عند تشغيل «${t.show}».`, `Works only when “${t.show}” is on.`)}>
      <div className="space-y-4">

      <Part lang={lang} label={t.motion}>
        <div className="flex gap-1 rounded-xl border border-fg/15 bg-card p-1">
          <button type="button" aria-pressed={a.motion === "fade"} onClick={() => set({ motion: "fade" })} className={seg(a.motion === "fade")}>{t.fade}</button>
          <button type="button" aria-pressed={a.motion === "ticker"} onClick={() => set({ motion: "ticker", messages: a.messages.map((m) => ({ ...m, color: a.messages[0].color, textColor: a.messages[0].textColor })) })} className={seg(a.motion === "ticker")}>{t.ticker}</button>
        </div>
        <p className="mt-1.5 text-xs text-muted">{a.motion === "ticker" ? t.tickerHint : t.fadeHint}</p>
      </Part>

      <Blocked when={a.motion !== "fade" || a.messages.length < 2} why={a.motion !== "fade" ? why(lang, `يعمل فقط مع «${t.fade}» (من «${t.motion}»).`, `Works only with “${t.fade}” (in “${t.motion}”).`) : why(lang, "يعمل فقط مع رسالتين أو أكثر.", "Works only with two messages or more.")}>
        <Part lang={lang} label={t.every}>
          <SecondsPicker value={a.seconds} onChange={(seconds) => set({ seconds })} presets={[3, 4, 6, 8]} />
        </Part>
      </Blocked>
      <Blocked when={a.motion !== "fade" || a.messages.length < 2} why={a.motion !== "fade" ? why(lang, `يعمل فقط مع «${t.fade}» (من «${t.motion}»).`, `Works only with “${t.fade}” (in “${t.motion}”).`) : why(lang, "يعمل فقط مع رسالتين أو أكثر.", "Works only with two messages or more.")}>
        <div>
          <Toggle on={!!a.arrows} onChange={(arrows) => set({ arrows })} label={t.arrows} />
          <p className="mt-1.5 text-xs text-muted">{t.arrowsHint}</p>
        </div>
      </Blocked>

      {/* a scrolling bar: its speed, and one pair of colors for the whole bar (kept on every message, so fading keeps them too) */}
      <Blocked when={a.motion !== "ticker"} why={why(lang, `يعمل فقط مع «${t.ticker}» (من «${t.motion}»).`, `Works only with “${t.ticker}” (in “${t.motion}”).`)}>
        <div className="space-y-4">
          <Part lang={lang} label={t.speed}>
            <Seg lang={lang} value={a.speed ?? "normal"} onChange={(speed) => set({ speed })} cols={3} options={[{ key: "slow", label: t.slow }, { key: "normal", label: t.normal }, { key: "fast", label: t.fast }]} />
          </Part>
          <Part lang={lang} label={t.barColors}>
            <p className="mb-3 text-xs text-muted">{t.barColorsHint}</p>
            {msgColors(a.messages[0], (patch) => set({ messages: a.messages.map((m) => ({ ...m, ...patch })) }))}
          </Part>
        </div>
      </Blocked>

      {/* each message folds up under its own words, with its color beside them */}
      <ItemList>
        {a.messages.map((m, i) => (
          <ItemCard
            key={messageKeys[i]}
            lang={lang}
            name={m.text[lang]?.trim() || m.text[lang === "ar" ? "en" : "ar"]}
            /* a theme's free delivery message holds a code in place of the amount */
            note={`${m.text.en}${m.text.ar}`.includes(FREE_DELIVERY_AMOUNT) ? <p className="rounded-lg bg-soft px-2.5 py-1.5 text-[11px] leading-relaxed text-muted">{freeCodeNote[lang]}</p> : undefined}
            empty={itemWords[lang].newMessage}
            icon={<span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-fg/15" style={{ background: m.color }} />}
            force={added === i}
            onRemove={a.messages.length > 1 ? () => set({ messages: a.messages.filter((_, j) => j !== i) }) : undefined}
            removeLabel={t.remove}
          >
            <Field label={t.textLabel}>
              <input data-announce-text={i} value={m.text[lang]} onChange={(e) => edit(i, { text: { ...m.text, [lang]: e.target.value } })} aria-label={t.textLabel} placeholder={itemWords[lang].messagePh} maxLength={ANNOUNCE_TEXT_MAX} className={`${input} h-11`} />
              <CharCount value={m.text[lang]} text={m.text} max={ANNOUNCE_TEXT_MAX} always />
              <RudeNote lang={lang} text={m.text[lang]} />
            </Field>
            {/* a few words in bold before the message (this language only; the other one keeps its own) */}
            <Field label={t.lead} hint={t.leadHint}>
              <input value={m.lead?.[lang] ?? ""} onChange={(e) => edit(i, { lead: { en: m.lead?.en ?? "", ar: m.lead?.ar ?? "", [lang]: e.target.value } })} aria-label={t.lead} maxLength={ANNOUNCE_LEAD_MAX} className={`${input} h-11 font-bold`} />
              <CharCount value={m.lead?.[lang] ?? ""} text={m.lead} max={ANNOUNCE_LEAD_MAX} />
              <RudeNote lang={lang} text={m.lead?.[lang] ?? ""} />
            </Field>
            <Blocked when={a.motion === "ticker"} why={why(lang, `لا يعمل مع «${t.ticker}» (من «${t.motion}»).`, `Doesn't work with “${t.ticker}” (in “${t.motion}”).`)}>
              <div className="space-y-3">{msgColors(m, (patch) => edit(i, patch))}</div>
            </Blocked>
          </ItemCard>
        ))}
      </ItemList>

      <AddLimited
        count={a.messages.length}
        max={ANNOUNCE_MESSAGES_MAX}
        label={t.add}
        words={limitWords[lang].messages}
        onAdd={() => { setAdded(a.messages.length); set({ messages: [...a.messages, { text: { en: "", ar: "" }, link: "", color: last.color, textColor: last.textColor }] }); }}
      />

      {/* the bar's side parts: short links at its start and his social accounts at its end (a computer only) */}
      <Part lang={lang} label={t.sideLinks}>
        <p className="mb-3 text-xs text-muted">{t.sideLinksHint}</p>
        <ItemList>
          {(a.links ?? []).map((l, k) => (
            <ItemCard key={barLinkKeys[k]} lang={lang} name={l.text[lang]?.trim()} empty={dc[lang].sub.announcement.sideLinkText} force={addedLink === k} onRemove={() => set({ links: (a.links ?? []).filter((_, j) => j !== k) })} removeLabel={t.removeSideLink}>
              <Field label={t.sideLinkText}>
                <input data-bar-link={k} value={l.text[lang] ?? ""} onChange={(e) => set({ links: (a.links ?? []).map((x, j) => (j === k ? { ...x, text: { ...x.text, [lang]: e.target.value } } : x)) })} aria-label={t.sideLinkText} maxLength={BAR_LINK_MAX} className={`${input} h-11`} />
                <CharCount value={l.text[lang] ?? ""} text={l.text} max={BAR_LINK_MAX} />
                <RudeNote lang={lang} text={l.text[lang] ?? ""} />
              </Field>
              <Field label={t.linkLabel}>
                <LinkPicker lang={lang} value={l.link} onChange={(link) => set({ links: (a.links ?? []).map((x, j) => (j === k ? { ...x, link } : x)) })} label={t.linkLabel} labels={[l.text.en, l.text.ar]} />
                {linkUnseen(l.link, [l.text.en, l.text.ar]) && <p className="mt-1.5 text-[11px] font-semibold text-amber-700">{ownLinkUnseen[lang]}</p>}
              </Field>
            </ItemCard>
          ))}
        </ItemList>
        <AddLimited count={(a.links ?? []).length} max={BAR_LINKS_MAX} label={t.addSideLink} words={limitWords[lang].links} onAdd={() => { setAddedLink((a.links ?? []).length); set({ links: [...(a.links ?? []), { text: { en: "", ar: "" }, link: "" }] }); }} />
      </Part>
      <div>
        <Toggle on={!!a.social} onChange={(social) => set({ social })} label={t.social} />
        <p className="mt-1.5 text-xs text-muted">{Object.values(cfg.footer.social).some((v) => v?.trim()) ? t.socialHint : t.socialNone}</p>
      </div>
      </div>
      </Blocked>
    </>
  );
}

/** The footer's colors and the size of its texts */
/* «ألوان رأس الصفحة» / "Header colors": the header bar's own color and the color of its words and links. Nothing chosen: the
   page's, as before. The store draws an automatic words color where his does not read on the bar (StorefrontTheme headInk). */
const headerLookT = {
  ar: { bg: "لون الشريط", bgHint: "خلفية رأس الصفحة الذي فيه الشعار والروابط والسلة.", samePage: "مثل خلفية الصفحة", text: "لون الكلام والروابط", over: "رأس شفاف فوق صورة الغلاف", overHint: "في الصفحة الرئيسية يظهر رأس الصفحة فوق الغلاف بلا شريط وبكلام أبيض، ويعود بلونه عندما يمرّر العميل الصفحة.", overSide: "في هذا الثيم يظهر رأس الصفحة على الكمبيوتر عمودًا بجانب الصفحة، فيعمل هذا الخيار على الهاتف والجهاز اللوحي فقط." },
  en: { bg: "Bar color", bgHint: "The background of the header, where the logo, the links and the cart are.", samePage: "Same as the page", text: "Words and links color", over: "See-through over the cover", overHint: "On the home page the header sits over the cover with no bar and white words, and gets its colors back once the customer scrolls.", overSide: "On a computer this theme shows the header as a column beside the page, so this works on phones and tablets only." },
} as const;
export function HeaderLookForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const w = headerLookT[lang];
  /* the store's first block skips one showing nothing (config.ts firstDrawn), which can differ by language (a text block
     with words in one only) and by screen size: offered when the store puts the header over the cover in ANY language it
     shows, at either size (sections.tsx coverFirstAnywhere). A store in one language shows only it, which is in the
     boxes' language here (translations.ts TextLang: the designer in the other language writes it in its own places) */
  const { partData, sells } = usePartData(lang);
  const swappedHere = useTextLang(lang) !== lang;
  const only = storeOnlyLang(cfg, usePublicSettings().store_english.on);
  const storeLangs: Lang[] = only ? [swappedHere ? lang : only] : ["ar", "en"];
  const pp = popT[lang];
  const hd = cfg.header;
  const set = (patch: Partial<StorefrontConfig["header"]>) => setCfg((c) => ({ ...c, header: { ...c.header, ...patch } }));
  const ground = hex(hd.background) || cfg.theme.background;
  const autoInk = legibleOn(cfg.theme.text, ground, cfg.theme.text);
  return (
    <>
      <NamePlace lang={lang} cfg={cfg} setCfg={setCfg} />
      <Part lang={lang} label={w.bg} hint={w.bgHint} preview={hd.background ? hd.background : w.samePage} icon={<span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: ground }} />}>
        <div className="space-y-3">
          <Seg value={hd.background ? "own" : "auto"} onChange={(k) => set({ background: k === "auto" ? "" : "#1f0433" })} options={[{ key: "auto", label: w.samePage }, { key: "own", label: pp.pickColor }]} />
          {hd.background && <ColorPicker value={hd.background} onChange={(background) => set({ background })} label={w.bg} bad={dc[lang].identity.hexBad} list={["#1f0433", "#3c1c54", "#ffffff"]} />}
        </div>
      </Part>
      <ColorChip lang={lang} label={w.text} value={hd.text || undefined} auto={autoInk} on={ground} onChange={(text) => set({ text })} onReset={() => set({ text: "" })} />
      {/* a theme's bar at the bottom of the phone (theme.fx bottomBar): only where the theme has one */}
      {cfg.theme.fx?.includes("bottomBar") && <Toggle on={hd.phoneBar !== false} onChange={(on) => set({ phoneBar: on ? undefined : false })} label={lang === "ar" ? "شريط أسفل الشاشة على الهاتف" : "Bar at the bottom of the phone"} />}
      {/* offered only when the home page starts with an edge-to-edge cover (owner's decision #15; storefront/config.ts coverUnderHeader) */}
      {coverFirstAnywhere(cfg, partData, storeLangs, sells) && (
        <div>
          <Toggle on={!!hd.overCover} onChange={(overCover) => set({ overCover })} label={w.over} />
          <p className="mt-1.5 text-xs leading-relaxed text-muted">{w.overHint}{cfg.theme.fx?.includes("sideMenu") ? ` ${w.overSide}` : ""}</p>
        </div>
      )}
    </>
  );
}

/** A small amber note that appears when a choice may make the store harder to use. */
function Tip({ text }: { text: string }) {
  return (
    <p role="note" className="flex items-start gap-2 rounded-xl bg-amber-500/12 px-3 py-2.5 text-xs leading-relaxed text-amber-800">
      <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 3 2.500 20h19L12 3ZM12 10v4.500M12 17.500v.01" />
      </svg>
      {text}
    </p>
  );
}
