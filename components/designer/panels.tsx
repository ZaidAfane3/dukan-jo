"use client";

import { Fragment, useContext, useEffect, useState } from "react";
import { foldText } from "../foldText";
import type { Lang } from "../content";
import { drawnWhere, defaultConfig, fontFamily, newBanners, newChips, newCollection, newPerks, newContact, newFaq, newNewsletter, newVideo, newRibbon, newSlides, newTextSection, newTiles, type PatternKey, type ThemeFont, type SectionConfig, type SectionType, type StorefrontConfig, HeroBg } from "../storefront/config";
import { icons as storeIcons, onColor } from "../storefront/parts";
import { patterns } from "../storefront/patterns";
import { FocusPicker } from "../FocusPicker";
import type { Focus as PicFocus } from "../pictureFocus";
import { blockLook } from "./autoLook";
import { SECTIONS_MAX, sectionTitleSizeOf } from "../storefront/config";
import { useSpotWhile } from "../storefront/spotSignal";
import { Blocked, ColorPicker, input, Toggle } from "./controls";
import { DeleteAsk } from "./DeleteAsk";
import { dc } from "./copy";
import { LinkTargets } from "./PageLink";
import { emptyForCustomers, partUnseen, showOnWords } from "../storefront/sections";
import { cardGround, dimOn, inkOn, legibleOn, readsOn } from "../storefront/footerColors";
import { isDarkPageText, isLightPageBg } from "../storefront/lightPage";
import { cartT, productPageT, categoryPageT, popT, limitWords } from "./panelWords";
import { why, type Draft, type Update, type Focus, configSetter, ic, gripIcon, Seg, StoreColorNow, BlockNow, ColorChip, Stepper, roundBtnSm, menuBtn, roundBtn, ShopNow, usePartData, PartFocus, Part, SampleProducts, type SubKey, type FootBlock, subSpot, RowLink, SubShell, FontGrid, Bad, Cropping } from "./panelParts";
import { LimitLine, newId } from "./listParts";
import { PageBgChoice } from "./pageBackground";
import { NameLogoForm } from "./identityForms";
import { SidebarSettingsForm, SearchCartForm, NavigationForm, AnnouncementForm, HeaderLookForm } from "./headerForms";
import { FooterForm } from "./footerForms";
import { emptyRow, focusField, ElementForm } from "./elementForm";
import { cameWith } from "../storefront/ownChoices";

function Accordion({ title, info, open, onToggle, children }: { title: string; info: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section className="border-b border-fg/10">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start">
        <span className="text-sm font-bold text-black">{title}</span>
        <span className={`grid h-6 w-6 place-items-center rounded-full border border-fg/15 text-muted transition-transform ${open ? "rotate-180" : ""}`}>{ic.chevron}</span>
      </button>
      {open && (
        <div className="px-4 pb-4">
          <p className="mb-3 text-xs leading-relaxed text-muted">{info}</p>
          {children}
        </div>
      )}
    </section>
  );
}

/** What Cancel puts back of a cover background a picture took the place of: all that the picture changed, its kind too (a
    plain color became a picture) */
export const bgBefore = ({ kind, color, image, pos }: HeroBg): NonNullable<Cropping["before"]> => ({ kind, color, image, pos });

/** A block's name in the designer's lists: its kind, numbered when the page has more than one of that kind ("Promo banners 2") */
function blockName(s: SectionConfig, all: SectionConfig[], lang: Lang): string {
  const same = all.filter((x) => x.type === s.type);
  /* the number is held to the name's last word (a no-break space), so it never drops onto a line of its own */
  return same.length > 1 ? `${dc[lang].elements[s.type]}\u00a0${same.indexOf(s) + 1}` : dc[lang].elements[s.type];
}
/** The block's own words that tell it apart: its title, or its first picture's title (empty when it has none) */
function blockTitle(s: SectionConfig, lang: Lang): string {
  const other = lang === "ar" ? "en" : "ar";
  type Words = { en: string; ar: string };
  const st = s.settings as { title?: Words; items?: { title?: Words; label?: Words }[] };
  const bi = st.title && typeof st.title === "object" ? st.title : st.items?.[0]?.title ?? st.items?.[0]?.label;
  const own = (bi?.[lang]?.trim() || bi?.[other]?.trim() || "").replace(/\s+/g, " ");
  /* a title that only repeats the kind's name ("Customer reviews") tells nothing more */
  return own.toLowerCase() === dc[lang].elements[s.type].toLowerCase() ? "" : own;
}

/* «يظهر على» / "Show on" in a block's ⋯ menu: both screen sizes (default), only a phone or only a computer (decision #64) */
const showOnMenu = {
  en: { label: "Show on:", both: "Both", phone: "Phone", computer: "Computer" },
  ar: { label: "يظهر على:", both: "كلاهما", phone: "الجوال", computer: "الكمبيوتر" },
};

/* New coloured buttons start with no link (owner, 19 Dec 2026): a chip with none is hidden from customers until he picks
   where each goes (its card says so). A banner button with none already leads to the products, so a new banner has none. */
function defaultSection(type: SectionType, lang: Lang): SectionConfig {
  if (type === "text") return newTextSection(newId("text"));
  if (type === "collection") return newCollection(newId("collection"));
  if (type === "slides") return newSlides(newId("slides"));
  if (type === "tiles") return newTiles(newId("tiles"));
  if (type === "banners") return newBanners(newId("banners"));
  if (type === "perks") return newPerks(newId("perks"));
  if (type === "ribbon") return newRibbon(newId("ribbon"));
  if (type === "chips") return newChips(newId("chips"));
  if (type === "newsletter") return newNewsletter(newId("newsletter"));
  if (type === "contact") return newContact(newId("contact"));
  if (type === "video") return newVideo(newId("video"));
  if (type === "faq") return newFaq(newId("faq"));
  const base = defaultConfig.sections.find((s) => s.type === type);
  const copy = base ? (JSON.parse(JSON.stringify(base)) as SectionConfig) : (null as never);
  copy.id = newId(type);
  copy.visible = true;
  void lang;
  return copy;
}

/* ------------------------------------------------------------------ */
/*  Store pages: header, page elements, footer                         */
/* ------------------------------------------------------------------ */

/* Which part of the footer's screen owns a text clicked in the preview */
const footerBlockOf = (field: string): FootBlock =>
  ["phone", "whatsapp", "telegram", "email", "address"].includes(field) || field === "title-contact" ? "contact" : field.startsWith("social") || field === "title-social" ? "social" : field === "licenses" || field === "licenseNumber" || field === "title-licenses" ? "licenses" : field === "title-pages" ? "links" : "layout";

export function PagesPanel({ lang, draft, update, editing, setEditing, focus, onlyElements = false, onSub, emptyNote }: { lang: Lang; draft: Draft; update: Update; editing: string | null; setEditing: (id: string | null) => void; focus: Focus; /* a page of the store has only elements: no header and no footer */ onlyElements?: boolean; /* what the box says while the list has no blocks (a page with its own content: its text, its product, its results) */ emptyNote?: { title: string; text: string }; /* which screen of the header or footer is open (the designer shows the sidebar open while its settings are) */ onSub?: (sub: string | null) => void }) {
  const t = dc[lang];
  const [open, setOpen] = useState({ header: false, elements: true, footer: false });
  const [picker, setPicker] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  /* the block just moved (arrows or dragging): the preview brings it into view for a moment, outlined (designer notes: after
     a move the preview stayed put or jumped to another block) */
  const [moved, setMoved] = useState<{ id: string; n: number } | null>(null);
  useEffect(() => {
    if (!moved) return;
    const tm = setTimeout(() => setMoved((m) => (m === moved ? null : m)), 1800);
    return () => clearTimeout(tm);
  }, [moved]);
  useSpotWhile(moved ? { key: `sec:${moved.id}`, label: "", ring: false } : null);
  const [sub, setSub] = useState<SubKey | null>(null);
  useEffect(() => {
    onSub?.(sub);
    return () => onSub?.(null);
  }, [sub, onSub]);
  /* the part of the footer's screen to open (asked again with a new n, so the same part can be asked twice) */
  const [footAsk, setFootAsk] = useState<{ block: FootBlock; n: number } | null>(null);
  const cfg = draft.config;
  const storeColor = useContext(StoreColorNow);

  /* Clicking the header or footer in the preview opens that group here. */
  useEffect(() => {
    if (focus?.id === "header") {
      setOpen({ header: true, elements: false, footer: false });
      /* a press on the header while one of its screens is open (a header link pressed while he edits a link) keeps him
         there, not back at the header's list (designer notes) */
      setSub((cur) => (cur && cur !== "announcement" && cur !== "footerSettings" ? cur : null));
    }
    if (focus?.id === "announcement") {
      setOpen({ header: true, elements: false, footer: false });
      setSub("announcement");
    }
    if (focus?.id === "footer") {
      setOpen({ header: false, elements: false, footer: true });
      /* A text of the footer was clicked: the footer's screen opens on the part that owns it, its field's part opens (PartFocus)
         and the cursor goes in its field */
      if (focus.field) {
        setSub("footerSettings");
        setFootAsk({ block: footerBlockOf(focus.field), n: focus.n });
        focusField(focus.field);
      } else setSub(null);
    }
  }, [focus]);

  const setCfg = configSetter(update);
  const setSections = (fn: (s: SectionConfig[]) => SectionConfig[]) => setCfg((c) => ({ ...c, sections: fn(c.sections) }));
  /* a block customers don't see (hidden, or nothing in it yet: the same check as the store's, emptyForCustomers): its row
     says so, and the link lists mark it (designer notes: empty blocks showed in the designer but not on the live store) */
  const { partData, sells } = usePartData(lang);
  /* where a link that leads nowhere goes: the home design's products part (HomeShopNow), on a page's blocks too */
  const shopNow = useContext(ShopNow);
  const unseen = (x: SectionConfig) => !x.visible || emptyForCustomers(x, partData, lang, sells, shopNow);
  /* a link to a block: customers miss it also when the block is only the welcome pop-up (nothing on the page to scroll to);
     a sign-up inside the footer is drawn there, so a link to it leads there (the store's own check: sections.tsx partUnseen).
     Only the home page's blocks are drawn elsewhere: a page's own sign-up is in its place there (config.ts drawnWhere) */
  const home = !onlyElements;
  const targets = (list: SectionConfig[]) => list.map((x) => ({ id: x.id, name: blockName(x, cfg.sections, lang), hidden: partUnseen(x, partData, lang, sells, shopNow, home) }));
  /* the page holds no more blocks: more would be cut off when it is saved */
  const full = cfg.sections.length >= SECTIONS_MAX;
  const removeSection = (sec: SectionConfig) => setSections((all) => all.filter((x) => x.id !== sec.id));

  /* a move goes past the blocks customers don't see next to it, and past the ones drawn elsewhere (a sign-up inside the
     footer, the welcome pop-up: config.ts drawnWhere), so every press changes the store (moving past a hidden block or a
     footer sign-up alone looked like the arrow did nothing); with only such ones left on that side it moves one step */
  const move = (i: number, dir: -1 | 1) => {
    const id = cfg.sections[i]?.id;
    setSections((s) => {
      if (i + dir < 0 || i + dir >= s.length) return s;
      let j = i + dir;
      while (j >= 0 && j < s.length && (unseen(s[j]) || drawnWhere(s[j], home) !== "home")) j += dir;
      if (j < 0 || j >= s.length) j = i + dir;
      const n = [...s];
      const [x] = n.splice(i, 1);
      n.splice(j, 0, x);
      return n;
    });
    if (id) setMoved({ id, n: Date.now() });
  };

  const dropOn = (targetId: string) => {
    if (dragId && dragId !== targetId) {
      setSections((all) => {
        const from = all.findIndex((x) => x.id === dragId);
        const to = all.findIndex((x) => x.id === targetId);
        if (from < 0 || to < 0) return all;
        const n = [...all];
        const [item] = n.splice(from, 1);
        n.splice(to, 0, item);
        return n;
      });
      setMoved({ id: dragId, n: Date.now() });
    }
    setDragId(null);
    setOverId(null);
  };

  if (editing) {
    const s = cfg.sections.find((x) => x.id === editing);
    if (s) return <BlockNow.Provider value={{ look: blockLook(cfg.theme, storeColor, s.bg), titleSize: sectionTitleSizeOf(cfg.theme) }}><LinkTargets.Provider value={targets(cfg.sections.filter((x) => x.id !== s.id))}><ElementForm /* its own form per block: a picture being read or cut never lands in the next block opened */ key={s.id} lang={lang} section={s} home={home} focusField={focus?.id === s.id ? focus.field : undefined} nonce={focus?.n ?? 0} onBack={() => setEditing(null)} onChange={(next) => setSections((all) => all.map((x) => (x.id === s.id ? next : x)))} onDelete={() => { removeSection(s); setEditing(null); }} /></LinkTargets.Provider></BlockNow.Provider>;
  }

  if (sub) {
    return (
      <SubShell lang={lang} title={t.rows[sub]} spot={subSpot[sub]} tag={sub !== "searchCart"} onBack={() => { setSub(null); setFootAsk(null); }}>
        <PartFocus.Provider value={{ field: focus?.id === "footer" ? focus.field : undefined, n: focus?.n ?? 0 }}>
        {sub === "nameLogo" && <NameLogoForm lang={lang} cfg={cfg} setCfg={setCfg} draft={draft} update={update} />}
        {/* the parts of the page a sidebar link can lead to (as the header's links): without them its picker offers none and a link to one is marked as leading outside */}
        {sub === "sidebarSettings" && <LinkTargets.Provider value={[...targets(cfg.sections), { id: "footer", name: t.luxe.navFooter }]}><SidebarSettingsForm lang={lang} cfg={cfg} setCfg={setCfg} /></LinkTargets.Provider>}
        {sub === "navigation" && <LinkTargets.Provider value={[...targets(cfg.sections), { id: "footer", name: t.luxe.navFooter }]}><NavigationForm lang={lang} cfg={cfg} setCfg={setCfg} /></LinkTargets.Provider>}
        {sub === "searchCart" && <SearchCartForm lang={lang} cfg={cfg} setCfg={setCfg} />}
        {sub === "headerLook" && <HeaderLookForm lang={lang} cfg={cfg} setCfg={setCfg} />}
        {sub === "announcement" && <LinkTargets.Provider value={targets(cfg.sections)}><AnnouncementForm lang={lang} cfg={cfg} setCfg={setCfg} /></LinkTargets.Provider>}
        {sub === "footerSettings" && <LinkTargets.Provider value={targets(cfg.sections)}><FooterForm lang={lang} draft={draft} update={update} ask={footAsk} /></LinkTargets.Provider>}
        </PartFocus.Provider>
      </SubShell>
    );
  }

  return (
    <div>
      {!onlyElements && (
      <Accordion title={t.sectionsTitle.header} info={t.sectionsInfo.header} open={open.header} onToggle={() => setOpen((o) => ({ ...o, header: !o.header }))}>
        <ul>
          {/* Store identity lives in the design options (OptionsPanel) */}
          <RowLink icon={sidebarIcon} label={t.rows.sidebarSettings} onClick={() => setSub("sidebarSettings")} />
          <RowLink icon={navIcon} label={t.rows.navigation} onClick={() => setSub("navigation")} />
          <RowLink icon={searchCartIcon} label={t.rows.searchCart} onClick={() => setSub("searchCart")} />
          <RowLink icon={ic.palette} label={t.rows.headerLook} onClick={() => setSub("headerLook")} />
          <RowLink icon={ic.megaphone} label={t.rows.announcement} onClick={() => setSub("announcement")} />
        </ul>
      </Accordion>
      )}

      <Accordion title={t.sectionsTitle.elements} info={t.sectionsInfo.elements} open={open.elements} onToggle={() => setOpen((o) => ({ ...o, elements: !o.elements }))}>
        <ul className="space-y-1.5">
          {cfg.sections.map((s, i) => (
            <li
              key={s.id}
              draggable
              onDragStart={(e) => {
                setDragId(s.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                setOverId(s.id);
              }}
              onDrop={(e) => {
                e.preventDefault();
                dropOn(s.id);
              }}
              onDragEnd={() => {
                setDragId(null);
                setOverId(null);
              }}
              className={`relative rounded-lg border bg-card transition ${overId === s.id && dragId && dragId !== s.id ? "border-primary shadow-[0_0_0_2px_rgb(var(--primary)/0.25)]" : "border-fg/10"} ${dragId === s.id ? "opacity-40" : s.visible ? "" : "opacity-55"}`}
            >
              <div className="flex items-center gap-1 px-1.5 py-1">
                <span aria-hidden title={t.actions.drag} className="grid h-7 w-5 shrink-0 cursor-grab place-items-center text-muted/70 active:cursor-grabbing">
                  {gripIcon}
                </span>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-soft text-primary">{ic.types[s.type]}</span>
                <button type="button" onClick={() => setEditing(s.id)} className="flex min-w-0 flex-1 items-center gap-1.5 px-1 text-start text-sm font-semibold">
                  {/* names wrap onto a second line instead of being cut ("Featured prod…") */}
                  <span className="flex min-w-0 flex-col gap-0.5 py-0.5 leading-tight">
                    <span className="line-clamp-2 break-words" title={blockName(s, cfg.sections, lang)}>{blockName(s, cfg.sections, lang)}</span>
                    {blockTitle(s, lang) && <span className="line-clamp-2 break-words text-[11px] font-medium text-muted" title={blockTitle(s, lang)}>{blockTitle(s, lang)}</span>}
                    {/* nothing in it yet: the store leaves it out (designer notes: empty blocks showed only in the designer) */}
                    {s.visible && unseen(s) && <span title={emptyRow[lang].why} className="mt-0.5 w-fit rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">{emptyRow[lang].tag}</span>}
                    {/* shown on one screen size only («يظهر على» in its ⋯ menu) */}
                    {s.showOn && <span className="mt-0.5 w-fit rounded-full bg-soft px-2 py-0.5 text-[10px] font-bold text-fg">{showOnWords[lang][s.showOn]}</span>}
                  </span>
                </button>
                {/* hidden: said in words, and a press shows it again (designer notes: only a faint eye that couldn't be clicked) */}
                {!s.visible && (
                  <button type="button" onClick={() => setSections((all) => all.map((x) => (x.id === s.id ? ({ ...x, visible: true } as SectionConfig) : x)))} title={t.actions.show} aria-label={`${t.actions.show}: ${blockName(s, cfg.sections, lang)}`} className="flex shrink-0 items-center gap-1 rounded-full bg-fg/5 px-2 py-1 text-[10px] font-bold text-fg transition hover:bg-fg/10">
                    {ic.eyeOff}
                    {emptyRow[lang].hidden}
                  </button>
                )}
                <button type="button" className={roundBtnSm} disabled={i === 0} onClick={() => move(i, -1)} aria-label={t.actions.up} title={t.actions.up}>{ic.up}</button>
                <button type="button" className={roundBtnSm} disabled={i === cfg.sections.length - 1} onClick={() => move(i, 1)} aria-label={t.actions.down} title={t.actions.down}>{ic.down}</button>
                <button type="button" className={roundBtnSm} onClick={() => setMenuId(menuId === s.id ? null : s.id)} aria-expanded={menuId === s.id} aria-label={t.more} title={t.more}>{ic.more}</button>
              </div>

              {menuId === s.id && (
                <div className="flex flex-wrap gap-1 border-t border-fg/10 px-2 py-1.5">
                  <button type="button" onClick={() => { setEditing(s.id); setMenuId(null); }} className={menuBtn}>{ic.edit}{t.actions.edit}</button>
                  <button type="button" onClick={() => { setSections((all) => all.map((x) => (x.id === s.id ? ({ ...x, visible: !x.visible } as SectionConfig) : x))); setMenuId(null); }} className={menuBtn}>{s.visible ? ic.eyeOff : ic.eye}{s.visible ? t.actions.hide : t.actions.show}</button>
                  <button type="button" disabled={full} title={full ? limitWords[lang].blocks.full(SECTIONS_MAX) : undefined} onClick={() => { setSections((all) => { if (all.length >= SECTIONS_MAX) return all; const n = [...all]; n.splice(i + 1, 0, { ...(JSON.parse(JSON.stringify(s)) as SectionConfig), id: newId(s.type), like: s.like ?? s.id }); return n; }); setMenuId(null); }} className={`${menuBtn} disabled:cursor-not-allowed disabled:opacity-45`}>{ic.copy}{t.actions.duplicate}</button>
                  <button type="button" onClick={() => { setConfirm(s.id); setMenuId(null); }} className={`${menuBtn} hover:!text-rose-600`}>{ic.trash}{t.actions.delete}</button>
                  {/* «يظهر على»: the live store leaves the block out on the other screen size; the designer keeps it, marked */}
                  <div role="group" aria-label={showOnMenu[lang].label} className="flex w-full flex-wrap items-center gap-1 pt-1">
                    <span className="text-[11px] font-semibold text-muted">{showOnMenu[lang].label}</span>
                    {(["both", "phone", "computer"] as const).map((k) => {
                      const on = (s.showOn ?? "both") === k;
                      return (
                        <button key={k} type="button" aria-pressed={on} onClick={() => setSections((all) => all.map((x) => (x.id === s.id ? ({ ...x, showOn: k === "both" ? undefined : k } as SectionConfig) : x)))} className={`${menuBtn} ${on ? "!border-ink bg-ink !text-onink hover:bg-deep" : ""}`}>
                          {showOnMenu[lang][k]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {confirm === s.id && (
                <DeleteAsk lang={lang} inRow name={blockName(s, cfg.sections, lang)} onYes={() => { removeSection(s); setConfirm(null); }} onNo={() => setConfirm(null)} />
              )}
            </li>
          ))}
        </ul>
        {/* a page with no blocks: say so, and make adding the first one the obvious next step */}
        {cfg.sections.length === 0 && (
          /* a page with content of its own (its text, its product, its results) is not empty: a calm note, not a warning */
          <div className={`rounded-xl border px-3 py-3 text-xs leading-relaxed ${emptyNote ? "border-fg/10 bg-soft text-muted [&_.font-bold]:text-fg" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
            <p className="text-sm font-bold">{emptyNote ? emptyNote.title : lang === "ar" ? "هذه الصفحة فارغة" : "This page is empty"}</p>
            <p className="mt-1">{emptyNote ? emptyNote.text : lang === "ar" ? "لا يرى عملاؤك فيها إلا رأس الصفحة وتذييلها. أضف أول عنصر لتبدأ، مثل الغلاف الرئيسي أو شبكة المنتجات." : "Your customers see only the header and the footer. Add your first block to start, like a main cover or a product grid."}</p>
          </div>
        )}
        <button type="button" disabled={full} onClick={() => setPicker(true)} className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${cfg.sections.length === 0 && !emptyNote ? "bg-ink text-onink shadow-sm hover:bg-deep" : "border border-dashed border-primary/60 text-primary hover:bg-primary/5"}`}>
          {ic.plus}
          {cfg.sections.length === 0 && !emptyNote ? (lang === "ar" ? "أضف أول عنصر" : "Add your first block") : t.actions.add}
        </button>
        {full && <LimitLine count={cfg.sections.length} max={SECTIONS_MAX} words={limitWords[lang].blocks} />}
      </Accordion>

      {!onlyElements && (
      <Accordion title={t.sectionsTitle.footer} info={t.sectionsInfo.footer} open={open.footer} onToggle={() => setOpen((o) => ({ ...o, footer: !o.footer }))}>
        <ul>
          {/* the whole footer is edited on one screen, in parts that open and close */}
          <RowLink icon={ic.gear} label={t.rows.footerSettings} onClick={() => { setFootAsk(null); setSub("footerSettings"); }} />
        </ul>
      </Accordion>
      )}

      {picker && (
        <Picker
          lang={lang}
          onClose={() => setPicker(false)}
          onPick={(type) => {
            const s = defaultSection(type, lang);
            setSections((all) => (all.length >= SECTIONS_MAX ? all : [...all, s]));
            setPicker(false);
            setEditing(s.id);
          }}
        />
      )}
    </div>
  );
}

/* What each kind of block is, in a line, and the other words a merchant may search for it with (both languages are searched,
   whatever the designer's language). Kept with the picker: a new kind of block gets its line, words and sketch here. */
const blockInfo: Record<SectionType, { en: string; ar: string; words: string }> = {
  hero: { en: "The big first block: title, words, buttons and a picture", ar: "أول عنصر كبير: عنوان وكلام وأزرار وصورة", words: "hero banner cover header top intro welcome بانر بنر غلاف هيرو واجهة ترحيب" },
  perks: { en: "Small boxes with icons: fast delivery, safe payment…", ar: "مربعات صغيرة بأيقونات: توصيل سريع، دفع آمن…", words: "features benefits icons trust delivery shipping مزايا ميزات أيقونات توصيل شحن ضمان ثقة" },
  featured: { en: "The products you pin on the Products page, or ones you pick by hand", ar: "المنتجات التي تثبّتها في صفحة المنتجات، أو تختارها بنفسك", words: "featured best picks highlight products pinned picked selection collection handpicked hand-picked مميزة مختارة أفضل منتجات مثبتة تختارها مجموعة تشكيلة" },
  discounts: { en: "Products on sale, with their old price", ar: "المنتجات المخفّضة مع سعرها القديم", words: "sale discount offers deals promo تخفيضات خصم عروض تنزيلات" },
  products: { en: "All your products in a grid, with filters", ar: "كل منتجاتك في شبكة مع فلاتر", words: "catalog shop all products grid list collection كتالوج كل المنتجات شبكة قائمة متجر" },
  text: { en: "A title and a paragraph: about you, a welcome…", ar: "عنوان وفقرة: من أنتم، رسالة ترحيب…", words: "about paragraph story text words content نص فقرة من نحن قصة كلام محتوى" },
  reviews: { en: "What your customers say about you", ar: "ما يقوله عملاؤك عنك", words: "testimonials reviews ratings stars feedback quotes آراء تقييمات نجوم شهادات مراجعات" },
  /* not offered any more (decision #38: one Featured products block); kept for older designs that have one */
  collection: { en: "The products you pin on the Products page, or ones you pick by hand", ar: "المنتجات التي تثبّتها في صفحة المنتجات، أو تختارها بنفسك", words: "pinned picked selection collection handpicked مثبتة مختارة مجموعة تشكيلة" },
  slides: { en: "Pictures that slide one after another", ar: "صور تتحرك واحدة بعد الأخرى", words: "slider slideshow carousel gallery animated rotating gif gifs جيف صور متحركة سلايدر عرض شرائح شرائح كاروسيل متحركة صور" },
  tiles: { en: "A row of pictures, each with a name and a link", ar: "صف صور، لكل صورة اسم ورابط", words: "gallery images categories photos grid tiles معرض صور أقسام فئات" },
  banners: { en: "Big promo pictures with a title and a button", ar: "صور ترويجية كبيرة بعنوان وزر", words: "promo banner ad advertisement campaign بنر بانر إعلان ترويج حملة" },
  ribbon: { en: "A dark strip of short words that scroll", ar: "شريط داكن بكلمات قصيرة متحركة", words: "marquee ticker strip band words scrolling شريط كلمات متحرك نوتات" },
  chips: { en: "Colored quick buttons for your categories", ar: "أزرار سريعة ملوّنة لأقسامك", words: "buttons tags pills categories quick links أزرار وسوم أقسام روابط سريعة" },
  faq: { en: "Headings customers press to open their text: questions, details, care, delivery", ar: "عناوين يضغطها العميل لتفتح نصها: أسئلة، تفاصيل، عناية، توصيل", words: "faq questions answers accordion collapsible rows details care shipping delivery tabs open close أسئلة أجوبة شائعة صفوف تفاصيل عناية شحن توصيل يفتح يغلق" },
  video: { en: "A YouTube or Vimeo video, from its link", ar: "فيديو من يوتيوب أو فيميو، من رابطه", words: "video youtube vimeo movie clip film reel play فيديو يوتيوب فيميو مقطع فلم تشغيل ريلز" },
  contact: { en: "A form customers fill to send you a message", ar: "نموذج يملؤه العملاء ليرسلوا لك رسالة", words: "contact form message enquiry inquiry question email us get in touch تواصل اتصل نموذج رسالة استفسار سؤال راسلنا" },
  newsletter: { en: "An email box so customers can subscribe", ar: "خانة بريد ليشترك العملاء", words: "newsletter subscribe email signup mailing list نشرة اشتراك بريد إيميل قائمة بريدية" },
};

/** The one way every search compares words (../foldText) */
const searchable = foldText;

/** A small sketch of how each block looks, in the site's colors: currentColor is the brand colour, the faint parts follow the text color */
function BlockSketch({ type }: { type: SectionType }) {
  const soft = "fill-fg/10";
  const mid = "fill-fg/25";
  const accent = "fill-current";
  const shapes: Record<SectionType, React.ReactNode> = {
    hero: <><rect x="4" y="4" width="72" height="40" rx="5" className="fill-current opacity-20" /><rect x="10" y="12" width="30" height="5" rx="2" className={accent} /><rect x="10" y="21" width="24" height="3" rx="1.5" className={mid} /><rect x="10" y="31" width="14" height="6" rx="3" className={accent} /><rect x="50" y="10" width="20" height="28" rx="3" className={mid} /></>,
    perks: <>{[4, 30, 56].map((x) => <g key={x}><rect x={x} y="14" width="22" height="20" rx="3" className={soft} /><circle cx={x + 6} cy="24" r="3.5" className={accent} /><rect x={x + 11} y="21" width="8" height="2.5" rx="1" className={mid} /><rect x={x + 11} y="26" width="6" height="2" rx="1" className={soft} /></g>)}</>,
    featured: <>{[4, 30, 56].map((x) => <g key={x}><rect x={x} y="8" width="20" height="22" rx="3" className={mid} /><path d={`M${x + 16} 11l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3z`} className={accent} /><rect x={x} y="33" width="14" height="3" rx="1.5" className={soft} /><rect x={x} y="38" width="9" height="3" rx="1.5" className={accent} /></g>)}</>,
    discounts: <>{[4, 30, 56].map((x) => <g key={x}><rect x={x} y="8" width="20" height="22" rx="3" className={mid} /><rect x={x + 2} y="10" width="9" height="5" rx="2" className="fill-rose-500" /><rect x={x} y="33" width="9" height="3" rx="1.5" className={accent} /><rect x={x + 11} y="33" width="7" height="3" rx="1.5" className={soft} /></g>)}</>,
    products: <>{[4, 23, 42, 61].flatMap((x) => [6, 27].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="15" height="16" rx="2.5" className={y === 6 ? mid : soft} />))}</>,
    text: <><rect x="20" y="8" width="40" height="5" rx="2" className={accent} /><rect x="12" y="19" width="56" height="3" rx="1.5" className={mid} /><rect x="12" y="25" width="56" height="3" rx="1.5" className={mid} /><rect x="18" y="31" width="44" height="3" rx="1.5" className={mid} /><rect x="26" y="37" width="28" height="3" rx="1.5" className={soft} /></>,
    reviews: <>{[4, 42].map((x) => <g key={x}><rect x={x} y="8" width="34" height="32" rx="4" className={soft} /><path d={`M${x + 5} 15h4v4l-2 3h-2l1.5-3H${x + 5}z`} className={accent} /><rect x={x + 5} y="25" width="24" height="2.5" rx="1" className={mid} /><rect x={x + 5} y="30" width="18" height="2.5" rx="1" className={mid} /></g>)}</>,
    collection: <><rect x="4" y="6" width="22" height="4" rx="2" className={accent} />{[4, 30, 56].map((x) => <g key={x}><rect x={x} y="14" width="20" height="20" rx="3" className={mid} /><circle cx={x + 17} cy="17" r="2" className={accent} /><rect x={x} y="37" width="13" height="3" rx="1.5" className={soft} /></g>)}</>,
    slides: <><rect x="12" y="6" width="56" height="30" rx="4" className={mid} /><rect x="4" y="12" width="6" height="18" rx="2" className={soft} /><rect x="70" y="12" width="6" height="18" rx="2" className={soft} /><circle cx="34" cy="42" r="2" className={accent} /><circle cx="40" cy="42" r="2" className={soft} /><circle cx="46" cy="42" r="2" className={soft} /></>,
    tiles: <>{[4, 23, 42, 61].map((x) => <g key={x}><rect x={x} y="8" width="15" height="24" rx="3" className={mid} /><rect x={x + 2} y="26" width="11" height="4" rx="2" className={accent} /></g>)}</>,
    banners: <><rect x="4" y="8" width="35" height="32" rx="4" className={mid} /><rect x="41" y="8" width="35" height="32" rx="4" className="fill-current opacity-25" /><rect x="8" y="26" width="18" height="3" rx="1.5" className={accent} /><rect x="8" y="32" width="11" height="4" rx="2" className={accent} /><rect x="45" y="26" width="18" height="3" rx="1.5" className={accent} /><rect x="45" y="32" width="11" height="4" rx="2" className={accent} /></>,
    ribbon: <><rect x="0" y="16" width="80" height="16" className="fill-fg/80" />{[6, 30, 54].map((x) => <rect key={x} x={x} y="22" width="16" height="4" rx="2" className="fill-lavender" />)}{[25, 49].map((x) => <circle key={x} cx={x} cy="24" r="1.5" className="fill-lavender opacity-70" />)}</>,
    chips: <>{[[4, 14, "fill-pink-300"], [26, 18, "fill-violet-300"], [48, 12, "fill-amber-300"], [16, 16, "fill-emerald-300"], [38, 20, "fill-sky-300"]].map(([x, w, c], i) => <rect key={i} x={x as number} y={i < 3 ? 12 : 27} width={(w as number) + 6} height="10" rx="5" className={c as string} />)}</>,
    video: <><rect x="8" y="6" width="64" height="36" rx="5" className="fill-current opacity-20" /><path d="M35 16 48 24 35 32Z" className={accent} /></>,
    faq: <>{[8, 20, 32].map((y, i) => <Fragment key={y}><rect x="8" y={y} width="64" height="9" rx="2" className={i === 0 ? mid : "fill-current opacity-20"} /><rect x="64" y={y + 3.5} width="5" height="2" rx="1" className={accent} /></Fragment>)}</>,
    contact: <><rect x="20" y="4" width="40" height="4" rx="2" className={accent} /><rect x="14" y="12" width="25" height="7" rx="2" className="fill-current opacity-20" /><rect x="41" y="12" width="25" height="7" rx="2" className="fill-current opacity-20" /><rect x="14" y="22" width="52" height="12" rx="2" className="fill-current opacity-20" /><rect x="14" y="37" width="18" height="7" rx="3.5" className={accent} /></>,
    newsletter: <><rect x="4" y="6" width="72" height="36" rx="5" className="fill-current opacity-20" /><rect x="22" y="12" width="36" height="4" rx="2" className={accent} /><rect x="14" y="24" width="36" height="9" rx="4.5" className="fill-card" /><rect x="52" y="24" width="14" height="9" rx="4.5" className={accent} /></>,
  };
  return <svg viewBox="0 0 80 48" className="h-full w-full rtl:-scale-x-100" aria-hidden>{shapes[type]}</svg>;
}

/* The add-element list's groups, in this order (owner, 17 Dec 2026, decision #65). A kind of block not named here goes with Text. */
const pickerGroups: { en: string; ar: string; types: SectionType[] }[] = [
  { en: "Products", ar: "منتجات", types: ["featured", "products", "collection", "discounts"] },
  { en: "Pictures", ar: "صور", types: ["hero", "slides", "tiles", "video"] },
  { en: "Text", ar: "نصوص", types: ["text", "faq", "reviews", "perks", "ribbon"] },
  { en: "Marketing", ar: "تسويق", types: ["banners", "chips", "newsletter", "contact"] },
];
const pickerPeek = { en: "Point at a block to see it bigger here.", ar: "مرّر المؤشر على عنصر لتراه هنا بحجم أكبر." };

function Picker({ lang, onClose, onPick }: { lang: Lang; onClose: () => void; onPick: (t: SectionType) => void }) {
  const t = dc[lang];
  const [q, setQ] = useState("");
  /* the block the pointer (or the keyboard) is on: shown bigger beside the list */
  const [peek, setPeek] = useState<SectionType | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  /* every word he types must be found in the block's names (both languages), its line or its other words */
  const words = searchable(q).split(/\s+/).filter(Boolean);
  /* the blocks whose own name has the words come first, then those whose line has them, then the rest ("Promo" gives
     Promo banners before Deals, whose other words say promo too; designer notes: the first one found was the wrong part) */
  const rank = (k: SectionType) => {
    const name = searchable(`${dc.en.elements[k]} ${dc.ar.elements[k]}`);
    if (words.every((w) => name.includes(w))) return 0;
    return words.every((w) => searchable(`${name} ${blockInfo[k].en} ${blockInfo[k].ar}`).includes(w)) ? 1 : 2;
  };
  /* Hand-picked products is now a choice inside Featured products (decision #38): not offered as a block of its own */
  const types = (Object.keys(t.elements) as SectionType[])
    .filter((k) => k !== "collection")
    .filter((k) => {
      const hay = searchable([dc.en.elements[k], dc.ar.elements[k], blockInfo[k].en, blockInfo[k].ar, blockInfo[k].words].join(" "));
      return words.every((w) => hay.includes(w));
    })
    .map((k, i) => ({ k, i, r: words.length ? rank(k) : 0 }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.k);
  /* with nothing typed the blocks come in their groups; a search lists what it found, best first */
  const grouped = words.length === 0;
  const groupOf = (k: SectionType) => pickerGroups.find((g) => g.types.includes(k)) ?? pickerGroups[2];
  const item = (k: SectionType) => (
    <li key={k}>
      <button type="button" onClick={() => onPick(k)} onMouseEnter={() => setPeek(k)} onFocus={() => setPeek(k)} className="group flex h-full w-full flex-col gap-2 rounded-2xl border border-fg/15 p-2.5 text-start transition hover:border-primary hover:bg-primary/5 sm:p-3">
        <span className="block aspect-[5/3] w-full rounded-xl bg-soft p-1.5 text-primary transition group-hover:bg-primary/10">
          <BlockSketch type={k} />
        </span>
        <span className="flex items-center gap-1.5 text-sm font-bold leading-tight">
          <span className="shrink-0 text-primary [&_svg]:h-4 [&_svg]:w-4">{ic.types[k]}</span>
          {t.elements[k]}
        </span>
        <span className="text-[11px] leading-snug text-muted">{blockInfo[k][lang]}</span>
      </button>
    </li>
  );
  const grid = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-3 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={t.picker.title} className="dash flex max-h-[min(44rem,92vh)] w-full max-w-2xl flex-col rounded-3xl bg-card p-4 text-fg shadow-2xl ring-1 ring-fg/10 sm:p-6 lg:max-w-4xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{t.picker.title}</h2>
          <button type="button" onClick={onClose} aria-label={t.picker.close} className={roundBtn}>{ic.close}</button>
        </div>
        <label className="relative mt-4 block shrink-0">
          <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted">{ic.search}</span>
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.picker.search} aria-label={t.picker.search} className={`${input} h-11 ps-11`} />
        </label>
        {types.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold">{t.picker.none}</p>
            <p className="mt-1 text-xs text-muted">{lang === "ar" ? "جرّب كلمة أخرى، مثل: صور، منتجات، نص، آراء." : "Try another word, like: pictures, products, text, reviews."}</p>
            <button type="button" onClick={() => setQ("")} className="mt-3 text-sm font-bold text-primary hover:underline">{lang === "ar" ? "عرض كل العناصر" : "Show all elements"}</button>
          </div>
        ) : (
          <div className="mt-4 flex min-h-0 gap-5">
            <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-1" onMouseLeave={() => setPeek(null)}>
              {grouped ? (
                pickerGroups.map((g) => {
                  const list = types.filter((k) => groupOf(k) === g);
                  return list.length === 0 ? null : (
                    <section key={g.en} className="mb-4 last:mb-0">
                      <h3 className="mb-2 text-xs font-bold text-muted">{g[lang]}</h3>
                      <ul className={grid}>{list.map(item)}</ul>
                    </section>
                  );
                })
              ) : (
                <ul className={grid}>{types.map(item)}</ul>
              )}
            </div>
            {/* the block under the pointer, bigger (on a wide screen, where there is a pointer to point with) */}
            <aside aria-hidden className="hidden w-72 shrink-0 flex-col gap-3 lg:flex">
              {peek ? (
                <>
                  <span className="block aspect-[5/3] w-full rounded-2xl bg-primary/10 p-3 text-primary">
                    <BlockSketch type={peek} />
                  </span>
                  <p className="flex items-center gap-1.5 text-base font-bold leading-tight">
                    <span className="shrink-0 text-primary [&_svg]:h-5 [&_svg]:w-5">{ic.types[peek]}</span>
                    {t.elements[peek]}
                  </p>
                  <p className="text-sm leading-relaxed text-muted">{blockInfo[peek][lang]}</p>
                </>
              ) : (
                <p className="grid aspect-[5/3] w-full place-items-center rounded-2xl border border-dashed border-fg/20 p-4 text-center text-xs leading-relaxed text-muted">{pickerPeek[lang]}</p>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

/** The switch that fills the preview with sample products, so the cards and the product page can be seen and styled */
function SampleSwitch({ lang }: { lang: Lang }) {
  const s = useContext(SampleProducts);
  if (!s) return null;
  return (
    <div className="mb-3 rounded-xl bg-primary/[0.07] p-3">
      <Toggle on={s.on} onChange={s.set} label={lang === "ar" ? "معاينة بمنتجات تجريبية" : "Preview with sample products"} />
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{lang === "ar" ? "متجرك بلا منتجات بعد. اعرض منتجات تجريبية لترى البطاقات وصفحة المنتج، في هذه المعاينة فقط ولا تُحفظ." : "Your store has no products yet. Show sample products to see the cards and the product page. Only in this preview, never saved."}</p>
    </div>
  );
}

/* What the discount color paints, drawn small under its colors: a discount badge, a price after a discount (with the old price
   beside it, which keeps the text color) and the number on the basket. No color of his own: the store color, and the price
   stays in the text color, like the store does. */
/* Merchant colour choices, owner 16 Dec 2026: Bastah's Lavender in each. The discount colours fill a badge with white or Dark words (onColor): reds and
   pinks first, then Cobalt, Dark and Lavender. The title colours are words on the light page, so each has 3:1 or more
   on white (Lavender, the brand, about 3:1): Lavender, Royal, Forest, Cobalt, Crimson, Raspberry, Plum, Dark. */
const SALE_SWATCHES = ["#e11d48", "#b0265e", "#2f54c8", "#1f0433", "#ae72ff"];
const TITLE_SWATCHES = ["#ae72ff", "#2e7d32", "#2f54c8", "#c62839", "#b0265e", "#1f0433"];

function DiscountSample({ lang, color, store, text }: { lang: Lang; color?: string; store: string; text?: string }) {
  const fill = color || store || "#ae72ff";
  const ink = legibleOn(text || "#1f0433", "#ffffff");
  const ar = lang === "ar";
  return (
    <div aria-hidden className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-3 py-2.5 text-fg">
      <span className="text-[11px] font-semibold text-muted">{popT[lang].saleSample}</span>
      <span className="flex items-center gap-3">
        <span className="rounded-full px-2 py-0.5 text-[11px] font-extrabold" style={{ background: fill, color: onColor(fill) }} dir="ltr">-20%</span>
        <span dir="ltr" className="flex items-baseline gap-1.5">
          <span className="text-sm font-extrabold" style={{ color: color ? inkOn(color, "#ffffff", ink) : ink }}>{ar ? "١٥ د.أ" : "15 JOD"}</span>
          <s className="text-[13px] font-medium" style={{ color: dimOn(ink, "#ffffff", 70), textDecorationThickness: 1.5 }}>{ar ? "١٩ د.أ" : "19 JOD"}</s>
        </span>
        <span className="relative grid h-8 w-8 place-items-center rounded-full border border-line text-fg">
          {storeIcons.bag}
          <span className="absolute -end-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-extrabold" style={{ background: fill, color: onColor(fill) }}>{ar ? "٢" : "2"}</span>
        </span>
      </span>
    </div>
  );
}

export function OptionsPanel({ lang, draft, update, attn, ask, openStorePage }: { lang: Lang; draft: Draft; update: Update; attn?: string | null; /* opens the product page or the cart (their designs are on their own screens) */ openStorePage?: (page: "product" | "cart" | "category") => void; /* a screen something asked for: Store identity (a click on the logo or name in the preview, a save problem) or Product card (a click on a card) */ ask?: OptionsScreen | null }) {
  const t = dc[lang].options;
  const th = draft.config.theme;
  const lx = dc[lang].luxe;
  const set = (patch: Partial<StorefrontConfig["theme"]>) => update((d) => ({ ...d, config: { ...d.config, theme: { ...d.config.theme, ...patch } } }));
  const setCfg = configSetter(update);
  /* Store identity (name, logo, store color...) is the first screen of the design options */
  const [screen, setScreen] = useState<OptionsScreen | "sections" | null>(ask ?? null);
  useEffect(() => {
    if (ask) setScreen(ask);
  }, [ask]);
  if (screen === "identity") {
    return (
      <SubShell lang={lang} title={dc[lang].rows.nameLogo} spot={subSpot.nameLogo} onBack={() => setScreen(null)}>
        <NameLogoForm lang={lang} cfg={draft.config} setCfg={setCfg} draft={draft} update={update} />
      </SubShell>
    );
  }
  /* Product card: everything about how a product shows in a list, in one screen */
  if (screen === "cards") {
    return (
      <SubShell lang={lang} title={cardWord[lang]} onBack={() => setScreen(null)}>
      <div>
        <SampleSwitch lang={lang} />
        <p className="mb-2 text-sm font-semibold">{t.cards}</p>
        {(["showName", "showShort", "showBrand", "showCategory", "showColours", "showPrice", "showOldPrice", "showBadge", "showStock", "showAdd", "hoverImage"] as const).map((k) => (
          <Toggle key={k} on={draft.config.cards[k] ?? k === "showColours"} onChange={(v) => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, [k]: v } } }))} label={t[k]} />
        ))}
        {(draft.config.cards.showAdd ?? true) && th.fx?.includes("bareeq") && <p className="mt-1.5 text-xs text-muted">{lang === "ar" ? "في هذا الثيم يظهر زر الإضافة إلى السلة في صفحات التصنيفات والبحث، وليس في الصفحة الرئيسية." : "In this theme the Add to cart button shows on the category and search pages, not on the home page."}</p>}
      </div>
      <Part lang={lang} label={lx.cardInfo}>
        <Seg value={draft.config.cards.info ?? "stack"} onChange={(info) => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, info } } }))} cols={3} options={[{ key: "stack", label: lx.infoStack }, { key: "row", label: lx.infoRow }, { key: "center", label: popT[lang].infoCenter }]} />
      </Part>
      <Blocked when={!(draft.config.cards.showAdd ?? true)} why={why(lang, `يعمل فقط عند تشغيل «${t.showAdd}».`, `Works only when “${t.showAdd}” is on.`)}>
        <Part lang={lang} label={popT[lang].cardAdd}>
          <Seg value={draft.config.cards.add ?? "wide"} onChange={(add) => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, add } } }))} options={[{ key: "wide", label: popT[lang].addWide }, { key: "plus", label: popT[lang].addPlus }, { key: "hover", label: popT[lang].addHover }]} />
        </Part>
      </Blocked>
      <Part lang={lang} label={popT[lang].saleColor} hint={popT[lang].saleColorHint}>
        <ColorPicker value={th.saleColor || (th.primary || draft.identity.color)} onChange={(saleColor) => set({ saleColor })} label={popT[lang].saleColor} bad={dc[lang].identity.hexBad} list={SALE_SWATCHES} />
        <DiscountSample lang={lang} color={th.saleColor} store={th.primary || draft.identity.color} text={th.text} />
        {th.saleColor && (
          <button type="button" onClick={() => set({ saleColor: "" })} className="mt-3 text-sm font-semibold text-primary hover:underline">
            {popT[lang].saleColorAuto}
          </button>
        )}
      </Part>
      <ColorChip lang={lang} label={popT[lang].priceColor} value={draft.config.cards.priceColor || undefined} on={[cardGround(draft.config.cards, draft.config.theme.background), draft.config.theme.background]} onChange={(priceColor) => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, priceColor } } }))} onReset={() => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, priceColor: "" } } }))} />
      <Blocked when={!(draft.config.cards.showAdd ?? true) || draft.config.cards.add !== "plus"} why={!(draft.config.cards.showAdd ?? true) ? why(lang, `يعمل فقط عند تشغيل «${t.showAdd}».`, `Works only when “${t.showAdd}” is on.`) : why(lang, `يعمل فقط مع «${popT[lang].addPlus}» (من «${popT[lang].cardAdd}»).`, `Works only with “${popT[lang].addPlus}” (in “${popT[lang].cardAdd}”).`)}><ColorChip lang={lang} label={popT[lang].addColor} value={draft.config.cards.addColor} auto="#1f0433" onChange={(addColor) => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, addColor } } }))} onReset={() => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, addColor: undefined } } }))} /></Blocked>
      <Part lang={lang} label={t.cardImage}>
        <div className="grid grid-cols-3 gap-2">
          {(["portrait", "square", "wide"] as const).map((r) => (
            <button key={r} type="button" onClick={() => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, image: r } } }))} aria-pressed={draft.config.cards.image === r} className={`flex flex-col items-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition ${draft.config.cards.image === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              <span className="border-2 border-current" style={{ width: r === "wide" ? 40 : r === "square" ? 30 : 26, height: r === "wide" ? 30 : r === "square" ? 30 : 34, borderRadius: 6 }} />
              {t.imageKinds[r]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">{lx.cropNote}</p>
      </Part>
      <Part lang={lang} label={t.cardStyle}>
        <div className="grid grid-cols-2 gap-2">
          {(["shadow", "outline", "flat", "pop"] as const).map((r) => (
            <button key={r} type="button" onClick={() => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, style: r } } }))} aria-pressed={draft.config.cards.style === r} className={`rounded-xl border px-3 py-3 text-xs font-semibold transition ${draft.config.cards.style === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              {r === "pop" ? popT[lang].stylePop : t.styleKinds[r]}
            </button>
          ))}
        </div>
      </Part>
      </SubShell>
    );
  }
  /* Sections: everything that changes the sections' titles, in one screen */
  if (screen === "sections") {
    return (
      <SubShell lang={lang} title={sectionsWord[lang]} onBack={() => setScreen(null)}>
      <Part lang={lang} label={lx.headingFont}>
        <FontGrid lang={lang} value={th.headingFont} onChange={(k) => set({ headingFont: k ?? "" })} first={lx.sameAsFont} firstFamily={fontFamily[th.font] ?? fontFamily.readex} />
      </Part>
      {/* the ornament titles came with a theme that was removed: offered only to a design that already uses them */}
      <Part lang={lang} label={lx.titleStyle}>
        <Seg lang={lang} value={th.titleStyle ?? "bold"} onChange={(titleStyle) => set({ titleStyle })} cols={2} options={[{ key: "bold", label: lx.titleBold }, { key: "light", label: lx.titleLight }, { key: "pop", label: popT[lang].titlePop, theme: "lamma" }, ...(th.titleStyle === "ornament" ? [{ key: "ornament" as const, label: popT[lang].titleOrnament }] : [])]} />
      </Part>
      {/* slanted words: the last word of each section title, or the whole title (missing features #53, #55) */}
      <Part lang={lang} label={slantWords[lang].label}>
        <Seg lang={lang} value={th.titleSlant ?? "none"} onChange={(titleSlant) => set({ titleSlant })} cols={3} options={[{ key: "none", label: slantWords[lang].none }, { key: "last", label: slantWords[lang].last }, { key: "all", label: slantWords[lang].all }]} />
        <p className="mt-1.5 text-xs text-muted">{slantWords[lang].hint}</p>
      </Part>
      {/* the ornament look always centers its titles */}
      <Blocked when={th.titleStyle === "ornament"} why={why(lang, `لا يعمل مع «${popT[lang].titleOrnament}» (من «${lx.titleStyle}»).`, `Doesn't work with “${popT[lang].titleOrnament}” (in “${lx.titleStyle}”).`)}>
        <Part lang={lang} label={lx.titleAlign}>
          <Seg value={th.titleAlign ?? "start"} onChange={(titleAlign) => set({ titleAlign })} options={[{ key: "start", label: lx.alignStart }, { key: "center", label: lx.alignCenter }]} />
        </Part>
      </Blocked>
      <div>
      <Part lang={lang} label={t.titles}>
        <ColorPicker value={th.titleColor || th.text} onChange={(titleColor) => set({ titleColor })} label={t.titles} bad={dc[lang].identity.hexBad} list={TITLE_SWATCHES} />
        {th.titleColor && (
          <button type="button" onClick={() => set({ titleColor: "" })} className="mt-3 text-sm font-semibold text-primary hover:underline">
            {t.sameAsText}
          </button>
        )}
      </Part>
      <Bad show={!!th.titleColor && !readsOn(th.titleColor, th.background)} text={popT[lang].lowContrast} />
      </div>
      <Part lang={lang} label={lx.sectionTitleSize}>
        <Stepper lang={lang} label={lx.textSize} value={sectionTitleSizeOf(th)} auto={th.sectionTitleSize === undefined} min={14} max={80} onChange={(sectionTitleSize) => set({ sectionTitleSize })} onReset={() => set({ sectionTitleSize: undefined })} />
      </Part>
      </SubShell>
    );
  }
  return (
    <div className="divide-y divide-fg/10 px-4 [&>*]:py-5">
      <h2 className="font-bold text-black">{t.title}</h2>
      <ul className="!py-2">
        <RowLink icon={nameLogoIcon} label={dc[lang].rows.nameLogo} onClick={() => setScreen("identity")} />
        <RowLink icon={sectionsIcon} label={sectionsWord[lang]} onClick={() => setScreen("sections")} />
        <RowLink icon={cardIcon} label={cardWord[lang]} onClick={() => setScreen("cards")} />
      </ul>
      {/* The page background: a color, or a picture / GIF / video he attaches (the color still shows through its veil) */}
      <div data-attn="background" className={attn === "background" ? "attention" : ""}>
      <Part lang={lang} force={attn === "background"} label={popT[lang].pageBgTitle}>
        <PageBgChoice lang={lang} draft={draft} update={update} color={<ColorPicker value={th.background} onChange={(background) => set({ background })} label={t.background} bad={dc[lang].identity.hexBad} list={["#ffffff", "#ead7b8", "#b9e3d4", "#b6d3f4", "#f6bfca"]} accept={isLightPageBg} refuse={t.bgTooDark} />} />
      </Part>
      </div>
      <div data-attn="text" className={attn === "text" ? "attention" : ""}>
      <Part lang={lang} force={attn === "text"} label={t.text}>
        <ColorPicker value={th.text} onChange={(text) => set({ text })} label={t.text} bad={dc[lang].identity.hexBad} list={["#1f0433"]} accept={isDarkPageText} refuse={t.textTooLight} />
      </Part>
      {/* outside the boxes, so it shows while he changes the background too */}
      <Bad show={!readsOn(th.text, th.background)} text={popT[lang].lowContrastText} />
      </div>
      <Part lang={lang} label={t.font}>
        <FontGrid lang={lang} value={th.font ?? "readex"} onChange={(k) => k && set({ font: k as ThemeFont, /* titles in the same font as the page go with it (a theme names both) */ ...(th.headingFont && th.headingFont === (th.font ?? "readex") ? { headingFont: k } : {}) })} text />
      </Part>
      <Toggle on={!!th.hairlines} onChange={(hairlines) => set({ hairlines })} label={popT[lang].hairlines} />
      <Toggle on={th.titleWeight === "regular"} onChange={(on) => set({ titleWeight: on ? "regular" : cameWith(th, "title-weight") === "medium" ? "medium" : "bold" })} label={buttonWords[lang].thinTitles} />
      <Toggle on={!!th.reveal} onChange={(reveal) => set({ reveal })} label={buttonWords[lang].reveal} />
      <Part lang={lang} label={lx.spacing}>
        <Seg value={th.spacing ?? "normal"} onChange={(spacing) => set({ spacing })} options={[{ key: "normal", label: lx.spaceNormal }, { key: "airy", label: lx.spaceAiry }]} />
      </Part>
      {/* the product page and the cart have their own screens (the page menu's pages): these open them, with the page in the preview */}
      {openStorePage && (
        <ul className="!py-2">
          <RowLink icon={cardIcon} label={productPageT[lang].title} onClick={() => openStorePage("product")} />
          <RowLink icon={searchCartIcon} label={cartT[lang].title} onClick={() => openStorePage("cart")} />
          <RowLink icon={sectionsIcon} label={categoryPageT[lang].title} onClick={() => openStorePage("category")} />
        </ul>
      )}
      <Part lang={lang} label={popT[lang].pricesTitle}>
        <Seg value={th.prices ?? "auto"} cols={1} onChange={(prices) => set({ prices })} options={[{ key: "auto", label: popT[lang].pricesAuto }, { key: "ar", label: popT[lang].pricesAr }, { key: "en", label: popT[lang].pricesEn }]} />
      </Part>
      <Part lang={lang} label={t.corners}>
        <div className="grid grid-cols-3 gap-2">
          {(["none", "md", "xl"] as const).map((r) => (
            <button key={r} type="button" onClick={() => set({ radius: r })} aria-pressed={th.radius === r} className={`flex flex-col items-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition ${th.radius === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              <span className="h-8 w-12 border-2 border-current" style={{ borderRadius: r === "none" ? 0 : r === "md" ? 8 : 16 }} />
              {t.corner[r]}
            </button>
          ))}
        </div>
      </Part>
      {/* the buttons on the big picture and the banners: their shape and the color of the white ones (missing features #52) */}
      <Part lang={lang} label={buttonWords[lang].title}>
        <p className="mb-3 text-xs text-muted">{buttonWords[lang].hint}</p>
        <Seg lang={lang} value={th.buttonShape ?? "auto"} cols={2} onChange={(buttonShape) => set({ buttonShape })} options={[{ key: "auto", label: buttonWords[lang].auto }, { key: "round", label: buttonWords[lang].round }, { key: "soft", label: buttonWords[lang].soft }, { key: "slight", label: buttonWords[lang].slight }, { key: "square", label: buttonWords[lang].square }]} />
        <Toggle on={th.buttonText === "spaced"} onChange={(on) => set({ buttonText: on ? "spaced" : "plain" })} label={buttonWords[lang].spaced} />
        <div className="mt-3">
          <ColorChip lang={lang} label={buttonWords[lang].color} value={th.buttonColor} auto="#ffffff" onChange={(buttonColor) => set({ buttonColor })} onReset={() => set({ buttonColor: undefined })} />
        </div>
      </Part>
      <div className="space-y-3">
        <p className="text-sm font-semibold">{lx.texture}</p>
        <Part lang={lang} label={lx.patternTitle}>
          <div className="grid grid-cols-3 gap-2">
            {(["none", "stars", "dots", "lines", "diamonds", "waves"] as PatternKey[]).map((k) => {
              const on = draft.config.texture.pattern === k;
              const name = { none: lx.patNone, stars: lx.patStars, dots: lx.patDots, lines: lx.patLines, diamonds: lx.patDiamonds, waves: lx.patWaves }[k];
              return (
                <button key={k} type="button" onClick={() => update((d) => ({ ...d, config: { ...d.config, texture: { ...d.config.texture, pattern: k } } }))} aria-pressed={on} className={`rounded-xl border p-2 text-center transition ${on ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
                  <span aria-hidden className="relative mb-1.5 block h-10 overflow-hidden rounded-lg bg-card ring-1 ring-fg/10">
                    {k !== "none" && <span className="absolute inset-0 opacity-70" style={{ background: "rgb(var(--fg))", WebkitMaskImage: `url("${patterns[k].url}")`, maskImage: `url("${patterns[k].url}")`, WebkitMaskSize: `${patterns[k].w}px ${patterns[k].h}px`, maskSize: `${patterns[k].w}px ${patterns[k].h}px` }} />}
                  </span>
                  <span className="text-xs font-semibold">{name}</span>
                </button>
              );
            })}
          </div>
        </Part>
        {draft.config.texture.pattern !== "none" && (() => {
          const tx = draft.config.texture;
          const setTx = (patch: Partial<typeof tx>) => update((d) => ({ ...d, config: { ...d.config, texture: { ...d.config.texture, ...patch } } }));
          return (
            <>
              <Part lang={lang} label={popT[lang].patArea}>
                <Seg value={tx.area ?? "below"} cols={3} onChange={(area) => setTx({ area })} options={[{ key: "all", label: popT[lang].patAll }, { key: "below", label: popT[lang].patBelow }, { key: "top", label: popT[lang].patTop }]} />
              </Part>
              <Part lang={lang} label={popT[lang].patStrength}>
                <Seg value={tx.strength ?? "light"} cols={3} onChange={(strength) => setTx({ strength })} options={[{ key: "light", label: popT[lang].patLight }, { key: "medium", label: popT[lang].patMedium }, { key: "strong", label: popT[lang].patStrong }]} />
              </Part>
              <Toggle on={tx.fade ?? true} onChange={(fade) => setTx({ fade })} label={popT[lang].patFade} />
            </>
          );
        })()}
      </div>
    </div>
  );
}

/* the buttons on the big picture and the banners (theme.buttonShape, theme.buttonColor) */
export const buttonWords: Record<Lang, { title: string; hint: string; auto: string; round: string; soft: string; slight: string; square: string; color: string; spaced: string; reveal: string; thinTitles: string; cartFull: string }> = {
  en: { title: "Buttons", hint: "The buttons on the big picture and the banners.", auto: "Like the corners", round: "Round", soft: "Slightly rounded", slight: "Barely rounded", square: "Square", color: "Button color (white when not set)", spaced: "Thin, spaced capitals", reveal: "Titles and products fade in while scrolling", thinTitles: "Light titles (not bold)", cartFull: "Fill the whole screen" },
  ar: { title: "الأزرار", hint: "الأزرار على الصورة الكبيرة والبانرات.", auto: "مثل الزوايا", round: "دائرية", soft: "مستديرة قليلًا", slight: "شبه مربعة", square: "مربعة", color: "لون الأزرار (أبيض إن لم تختر)", spaced: "كلمات الأزرار بخط رفيع", reveal: "ظهور العناوين والمنتجات بهدوء أثناء التمرير", thinTitles: "عناوين رفيعة (غير عريضة)", cartFull: "ملء الشاشة كاملة" },
};
/* the section titles' slanted words (theme.titleSlant) */
const slantWords: Record<Lang, { label: string; none: string; last: string; all: string; hint: string }> = {
  en: { label: "Slanted words", none: "None", last: "The last word", all: "The whole title", hint: "Like “Featured Collections” with “Collections” slanted." },
  ar: { label: "كلمات مائلة", none: "بدون", last: "الكلمة الأخيرة", all: "العنوان كله", hint: "مثل «تشكيلات مختارة» وكلمة «مختارة» مائلة." },
};

const nameLogoIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="7.500" cy="12" r="3.500" /><path d="M14 10h7M14 14h5" /></svg>;
const navIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="18" height="5" rx="1.500" /><path d="M6.500 6.500h2M11 6.500h2M15.500 6.500h2M4 14h16M4 18h10" /></svg>;
const sectionsIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 5h10M4 10h16M4 14h16M4 19h10" /></svg>;
/* the design options' screen for the sections' titles (font, style, place, color, size) */
const sectionsWord = { ar: "الأقسام", en: "Sections" } as const;
const cardIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M5 13h14M8 16.500h5M8 19h3" /></svg>;
/* the design options' screen for the product card (what it shows, its look, its colors) */
const cardWord = { ar: "بطاقة المنتج", en: "Product card" } as const;
/** The screens of the design options that something outside can ask for */
export type OptionsScreen = "identity" | "cards";
const searchCartIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="8" cy="8" r="4.500" /><path d="M11.300 11.300 14 14M13 15h8l-1 6h-6zM15 15v-1a2 2 0 0 1 4 0v1" /></svg>;
const sidebarIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M5.500 8h1.500M5.500 11h1.500M5.500 14h1.500" /></svg>;

/** Clicking a product's picture in the preview opens this: choose the part of the picture that stays visible. */
export function ProductPicturePanel({ lang, name, image, value, onChange, onBack, blocked, onBlocked }: { lang: Lang; name: string; image: string; value: PicFocus; onChange: (f: PicFocus) => void; onBack: () => void; blocked: boolean; onBlocked: () => void }) {
  const t = dc[lang];
  return (
    <SubShell lang={lang} title={name} onBack={onBack}>
      <p className="text-xs leading-relaxed text-muted">{t.luxe.picNote}</p>
      <FocusPicker image={image} value={value} onChange={onChange} disabled={blocked} onBlocked={onBlocked} labels={{ tall: t.options.imageKinds.portrait, square: t.options.imageKinds.square, wide: t.options.imageKinds.wide, center: t.luxe.picCenter , zoom: lang === "ar" ? "تكبير (قصّ أقرب)" : "Zoom (crop closer)" }} />
    </SubShell>
  );
}
