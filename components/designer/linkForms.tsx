"use client";

/* His own links, and what the side menu shows: one editor for the menu, the footer links and his own footer columns. */

import { useContext, useEffect, useState } from "react";
import type { Lang } from "../content";
import { drawerShows, footerColumns, type StorefrontConfig } from "../storefront/config";
import { drawerHeading } from "../storefront/parts";
import { safeUrl } from "../safe";
import { RudeNote } from "../RudeNote";
import { isOther, menuCategories, sameCategory } from "../storefront/categories";
import { categoryOfLink, partLinkShows, productOfLink } from "../storefront/categoryLinks";
import { Field, input } from "./controls";
import { dc } from "./copy";
import { LinkPicker, LinkTargets, useCategoryList, useStoreCategories, useStorePages } from "./PageLink";
import { useTextLang } from "./translations";
import { usePublicSettings } from "../platformPublic";
import { load as loadInfoPages } from "../infoPagesStore";
import { popT, limitWords, listB } from "./panelWords";
import { type SetCfg, gripIcon, CharCount } from "./panelParts";
import { LinkAsk, ItemList, AddLimited, ItemCard, newId, reorder, OnOff, MoveRow, useGrip, useDragRow, Grip, OrderRow } from "./listParts";

/* The footer's columns are drawn only when their own switch (columns[].visible) is on and, for the links, contact and social ones,
   the footer's older switch too. Every switch here shows that real state, and turning one on turns both on. */
export type FooterCfg = StorefrontConfig["footer"];
export type Tabs = NonNullable<FooterCfg["tabs"]>;
/* gentle checks: they never stop him typing, only say what looks wrong */
/* A web address: a name with a dot and an ending of two letters or more, with or without http(s)://. */
const WEB = /^(https?:\/\/)?[^\s/?#.]+(\.[^\s/?#.]+)*\.[a-z؀-ۿ]{2,}(:\d+)?([/?#]\S*)?$/i;
/** The one check for every web address he types (the footer's links, the license link, the social pages): it must look like one and
    open as http or https, so javascript:, data: and the like are always wrong (safeUrl gives "" for them). */
export const okWeb = (v: string) => !v.trim() || (WEB.test(v.trim()) && !!safeUrl(v.trim()));

/* ------------------------------------------------------------------ */
/*  The store menu (the burger button): what it shows, and in which order */
/* ------------------------------------------------------------------ */

export function DrawerItemsForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const pp = popT[lang];
  /* categories are a kind of link only while Diwan's switch offers them (the help names the kinds the picker has) */
  const catsOn = usePublicSettings().mega_menu.on;
  const t = dc[lang];
  const items = cfg.drawer.items;
  const [handle, setHandle] = useState<number | null>(null);
  const names = { categories: pp.dCategories, pages: pp.dPages, links: pp.dLinks, custom: pp.dCustom };
  const storePages = useStorePages(useTextLang(lang));
  /* the store's categories as they are now (renamed or deleted in another tab: read again) */
  const cats = useStoreCategories(lang);
  const catList = useCategoryList();
  /* what each group would list in the store, with the key the store uses for it */
  const groupRows = (kind: (typeof items)[number]["kind"]): { key: string; title: string; on?: boolean }[] => {
    if (kind === "categories") return menuCategories(cats).map((c) => ({ key: c, title: c }));
    if (kind === "pages") return storePages.map((p) => ({ key: String(p.id), title: p.title }));
    if (kind === "links") return cfg.nav.links.map((l, i) => ({ key: String(i), title: l[lang]?.trim() || l[lang === "ar" ? "en" : "ar"]?.trim() || `#${i + 1}` }));
    return (cfg.drawer.custom ?? []).map((x) => ({ key: x.id, title: x.label[lang]?.trim() || x.label[lang === "ar" ? "en" : "ar"]?.trim() || "…", on: x.visible }));
  };
  /* his own links have their own switch, so ticking one here is that switch; the other groups keep a list of what is left out */
  const include = (i: number, kind: (typeof items)[number]["kind"], key: string, on: boolean) => {
    if (kind === "custom") return setCfg((c) => ({ ...c, drawer: { ...c.drawer, custom: (c.drawer.custom ?? []).map((x) => (x.id === key ? { ...x, visible: on } : x)) } }));
    set(items.map((x, j) => (j === i ? { ...x, hidden: on ? (x.hidden ?? []).filter((k) => !sameRow(kind, k, key)) : [...(x.hidden ?? []), key] } : x)));
  };
  /* the "Other" group is one group in both languages («أخرى» / "Other"), as on the store */
  const sameRow = (kind: (typeof items)[number]["kind"], a: string, b: string) => a === b || (kind === "categories" && ((isOther(a) && isOther(b)) || sameCategory(a, b, catList)));
  const set = (next: typeof items) => setCfg((c) => ({ ...c, drawer: { ...c.drawer, items: next } }));
  const move = (from: number, to: number) => {
    if (from === to) return;
    const next = [...items];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    set(next);
  };
  const dragRow = useDragRow(move, handle, setHandle);
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{pp.drawerTitle}</p>
      <p className="text-xs leading-relaxed text-muted">{pp.drawerHint}</p>
      <ItemList>
      {items.map((it, i) => (
        <div
          key={it.kind}
          {...dragRow(i)}
        >
          <ItemCard
            lang={lang}
            /* the heading customers see in the side menu (his own, else the usual one); where it comes from is said inside */
            name={it.title?.[lang]?.trim() || drawerHeading(it.kind, lang)}
            empty={drawerHeading(it.kind, lang)}
            extra={
              <span aria-hidden title={t.actions.drag} onMouseDown={() => setHandle(i)} onMouseUp={() => setHandle(null)} className="-ms-1 grid h-7 w-6 shrink-0 cursor-grab place-items-center text-muted/70 active:cursor-grabbing">
                {gripIcon}
              </span>
            }
            end={<OnOff on={drawerShows(it)} onChange={(visible) => set(items.map((x, j) => (j === i ? { ...x, visible, byHim: true } : x)))} label={it.title?.[lang]?.trim() || drawerHeading(it.kind, lang)} />}
          >
              <OrderRow lang={lang} i={i} n={items.length} move={move} />
              <Field label={pp.dName}>
                <input value={it.title?.[lang] ?? ""} onChange={(e) => set(items.map((x, j) => (j === i ? { ...x, title: { ...(x.title ?? { en: "", ar: "" }), [lang]: e.target.value } } : x)))} placeholder={`${listB[lang].examplePrefix} ${drawerHeading(it.kind, lang)}`} maxLength={40} className={`${input} h-10`} />
                <CharCount value={it.title?.[lang] ?? ""} text={it.title} max={40} />
                <RudeNote lang={lang} text={it.title?.[lang]} />
                <span className="mt-1 block text-[11px] text-muted">{names[it.kind]}</span>
              </Field>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-fg/80">{pp.dIncludes[it.kind]}</p>
                {groupRows(it.kind).length === 0 ? (
                  <p className="text-xs text-muted">{it.kind === "links" ? pp.dEmptyLinks : pp.dEmpty}</p>
                ) : (
                  <ul className="divide-y divide-fg/10 rounded-lg border border-fg/10">
                    {groupRows(it.kind).map((r) => {
                      const on = it.kind === "custom" ? r.on : !(it.hidden ?? []).some((h) => sameRow(it.kind, h, r.key));
                      return (
                        <li key={r.key}>
                          <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm">
                            <input type="checkbox" checked={on} onChange={(e) => include(i, it.kind, r.key, e.target.checked)} className="h-4 w-4 accent-[rgb(var(--primary))]" />
                            <span className={`min-w-0 truncate ${on ? "" : "text-muted line-through"}`}>{r.title}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
          </ItemCard>
        </div>
      ))}
      </ItemList>
      <div className="pt-3">
        <OwnLinksForm lang={lang} tabs={cfg.drawer.custom ?? []} update={(fn) => setCfg((c) => ({ ...c, drawer: { ...c.drawer, custom: fn(c.drawer.custom ?? []) } }))} title={pp.menuLinksTitle} hint={pp.menuLinksHint(catsOn)} add={pp.menuLinkAdd} others={otherLinks(cfg, lang, "menu")} />
      </div>
    </div>
  );
}

/* ---------------- His own links: one editor for the menu, the footer links and his own footer columns ----------------
   The three lists stay apart in the design (each is drawn in its own place), but they are edited with the same rows, the same
   destination picker and the same checks, and a link made in one can be copied into another. */

type OwnLink = Tabs[number];
type LinkProblem = "target" | "web" | "page" | "outside" | null;

/** A link that stays inside the store: a page of it, a part of the page, or a category (the only kinds the sidebar opens) */
const insideLink = (raw: string, sections: string[]) => {
  const l = (raw ?? "").trim();
  return /^page:\d+$/.test(l) || sections.includes(l) || categoryOfLink(l) !== null || productOfLink(l) !== null;
};

/** What is wrong with where a link leads, by the rules the store follows when it draws it (see resolveLink in the storefront).
    `pages`: every page of his (null while they are still being read): a hidden one is there too (a page made from the picker
    starts hidden), and the picker says it is hidden (PageLink hiddenPageNote); only a page he no longer has is "gone". `sections`: the parts it can scroll to.
    `web` false: a list that leads only inside the store (the sidebar): any other link (a web address, an email or a phone
    from an older or imported design) is "outside", since the store does not show it there (StorefrontTheme). */
export function ownLinkProblem(raw: string, pages: number[] | null, sections: string[], web = true): LinkProblem {
  const l = (raw ?? "").trim();
  if (!l) return "target";
  const pg = /^page:(\d+)$/.exec(l);
  if (pg) return pages && !pages.includes(Number(pg[1])) ? "page" : null;
  if (sections.includes(l)) return null;
  /* a category he picked (one the store no longer has is marked by the picker itself) */
  if (categoryOfLink(l) !== null) return null;
  /* a product he picked (one the store no longer has is marked by the picker itself) */
  if (productOfLink(l) !== null) return null;
  if (!web) return "outside";
  if (/^(javascript|data|vbscript|file):/i.test(l)) return "web";
  if (/^(mailto|tel|sms|whatsapp):\S+$/i.test(l)) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l)) return null;
  if (/^\+?[\d\s\-().]+$/.test(l) && l.replace(/\D/g, "").length >= 7) return null;
  /* a web address, by the same check as every other link of the footer */
  return okWeb(l) ? null : "web";
}

/* a link to a part of the page customers don't see (switched off, or nothing in it yet): the store leaves it out of the
   header, the side menu and the footer (the header's NavigationForm says the same on its links) */
export const ownLinkUnseen = { en: "Hidden from customers: the section it leads to is hidden or empty.", ar: "مخفي عن العملاء: القسم الذي يقود إليه مخفي أو فارغ." };
/** The designer's side of the store's one rule for a link to a block of the home page (categoryLinks.ts partLinkShows,
    StorefrontTheme partShows), so a note never says "hidden" on a link customers see: whether customers miss the link,
    asked with the blocks of LinkTargets (switched off or empty: the store's own check, emptyForCustomers) and the
    store's categories, so a link whose words name one (the store keeps it: it opens that category's page) is never
    marked. Read by the header's links (NavigationForm) and every own-links list (the footer, its columns, the side menu). */
export function useLinkUnseen(lang: Lang) {
  const targets = useContext(LinkTargets);
  const cats = useStoreCategories(lang);
  const list = useCategoryList();
  return (link: string | undefined, labels: (string | undefined)[]) => !partLinkShows(link, labels, (id) => !!targets.find((t) => t.id === id)?.hidden, cats, list);
}

/** A text of a link: only spaces count as nothing (the store would draw an empty link) */
const linkWords = (v: string) => (v.trim() ? v : "");

/** The other lists of his own links in this design, to copy a link from. `self`: the list being edited ("menu", "footer" or a column's id). */
export function otherLinks(cfg: StorefrontConfig, lang: Lang, self: string): { key: string; from: string; links: Tabs }[] {
  const ol = dc[lang].ownLinks;
  const other = lang === "ar" ? "en" : "ar";
  const all = [
    { key: "menu", from: ol.fromMenu, links: cfg.drawer.custom ?? [] },
    { key: "footer", from: ol.fromFooter, links: cfg.footer.tabs ?? [] },
    ...footerColumns(cfg.footer).filter((c) => c.kind === "custom").map((c) => ({ key: c.id, from: `${ol.fromColumn}: ${c.title?.[lang]?.trim() || c.title?.[other]?.trim() || popT[lang].colUntitled}`, links: c.links ?? [] })),
  ];
  return all.filter((g) => g.key !== self).map((g) => ({ ...g, links: g.links.filter((x) => x && (x.label?.[lang]?.trim() || x.label?.[other]?.trim()) && x.link?.trim()) })).filter((g) => g.links.length);
}

/** A list of his own links. `update` gets the list as it is at that moment (never a stale copy). `others`: the other lists, to copy a link from. */
export function OwnLinksForm({ lang, tabs, update, title, hint, add, others = [], web = true }: { lang: Lang; tabs: Tabs; update: (fn: (prev: Tabs) => Tabs) => void; title: string; hint: string; add: string; others?: { key: string; from: string; links: Tabs }[]; /* false: the links lead only inside the store (no web address), like the sidebar's */ web?: boolean }) {
  const pp = popT[lang];
  const ol = dc[lang].ownLinks;
  const other = lang === "ar" ? "en" : "ar";
  const [handle, setHandle] = useGrip();
  /* the link whose trash was pressed: it asks before it goes */
  const [asking, setAsking] = useState<string | null>(null);
  /* the link just added: it opens so he can fill it */
  const [added, setAdded] = useState<string | null>(null);
  /* his pages, hidden ones too, read again when a link changes (a page can be made from the picker) */
  const [pages, setPages] = useState<number[] | null>(null);
  const targets = useContext(LinkTargets);
  const linkUnseen = useLinkUnseen(lang);
  const sections = targets.map((x) => x.id);
  const links = tabs.map((x) => x.link).join("|");
  useEffect(() => setPages(loadInfoPages().map((p) => p.id)), [links]);
  const edit = (id: string, patch: Partial<OwnLink>) => update((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const move = (from: number, to: number) => update((all) => reorder(all, from, to));
  const dragRow = useDragRow(move, handle, setHandle);
  /* a list that leads only inside the store (the sidebar) is offered only links that stay inside it */
  const copyable = others.map((g) => ({ ...g, links: g.links.filter((x) => (web || insideLink(x.link, sections)) && !tabs.some((y) => y.link.trim() === x.link.trim() && (y.label[lang] ?? "").trim() === (x.label[lang] ?? "").trim())) })).filter((g) => g.links.length);
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-xs leading-relaxed text-muted">{hint}</p>
      <ItemList>
      {tabs.map((x, i) => {
        const problem = ownLinkProblem(x.link, pages, sections, web);
        const noWords = !(x.label?.[lang] ?? "").trim() && !(x.label?.[other] ?? "").trim();
        /* set right, but customers don't see where it leads (the store leaves it out) */
        const unseen = !problem && !noWords && x.visible && linkUnseen(x.link, [x.label?.en, x.label?.ar]);
        return (
          <div
            key={x.id}
            data-own-link={x.id}
            {...dragRow(i, `[&:has(button[aria-expanded=true])>p]:hidden ${x.visible ? "" : "opacity-70"}`)}
          >
            <ItemCard
              lang={lang}
              name={x.label?.[lang]?.trim() || x.label?.[other]}
              empty={listB[lang].newLink}
              force={added === x.id}
              extra={<Grip lang={lang} onDown={() => setHandle(i)} />}
              end={<OnOff on={x.visible} onChange={(visible) => edit(x.id, { visible })} label={pp.tabShow} />}
              onRemove={() => setAsking(x.id)}
              removeLabel={pp.tabRemove}
            >
              <Field label={pp.tabLabel}>
                <input value={x.label?.[lang] ?? ""} onChange={(e) => { const v = linkWords(e.target.value); update((all) => all.map((y) => (y.id === x.id ? { ...y, label: { ...y.label, [lang]: v } } : y))); }} placeholder={x.label?.[other]?.trim() || listB[lang].linkPh} aria-label={pp.tabLabel} aria-invalid={noWords} maxLength={30} className={`${input} h-10`} />
                <CharCount value={x.label?.[lang] ?? ""} text={x.label} max={30} />
                <RudeNote lang={lang} text={x.label?.[lang]} />
                {noWords && <p className="mt-1.5 text-xs font-semibold text-amber-700">{ol.labelEmpty}</p>}
              </Field>
              <LinkPicker lang={lang} value={x.link} onChange={(link) => edit(x.id, { link })} label={pp.tabWhere} web={web} labels={[x.label?.en, x.label?.ar]} />
              {problem === "target" && <p className="text-xs font-semibold text-amber-700">{pp.linkPickTarget}</p>}
              {problem === "web" && <p role="alert" className="text-xs font-semibold text-rose-600">{ol.webBad}</p>}
              {/* a page that is gone: the picker above says so in red (PageLink.tsx pageGone) */}
              {problem === "outside" && <p role="alert" className="text-xs font-semibold text-rose-600">{pp.linkOutside}</p>}
              {unseen && <p className="text-xs font-semibold text-amber-700">{ownLinkUnseen[lang]}</p>}
              {tabs.length > 1 && <MoveRow lang={lang} first={i === 0} last={i === tabs.length - 1} onMove={(d) => move(i, i + d)} />}
              {asking === x.id && <LinkAsk lang={lang} onYes={() => { update((all) => all.filter((y) => y.id !== x.id)); setAsking(null); }} onNo={() => setAsking(null)} />}
            </ItemCard>
            {/* a problem shows under the card while it is folded (open, it shows by its field) */}
            {(noWords || problem || unseen) && <p className="mt-1 px-3 text-[11px] font-semibold text-amber-700">{noWords ? ol.labelEmpty : problem === "target" ? pp.linkPickTarget : problem === "web" ? ol.webBad : problem === "outside" ? pp.linkOutside : problem === "page" ? ol.pageGone : ownLinkUnseen[lang]}</p>}
          </div>
        );
      })}
      </ItemList>
      <AddLimited count={tabs.length} max={8} label={add} words={limitWords[lang].links} onAdd={() => { const n = newTab(); setAdded(n.id); update((all) => [...all, n]); }} />
      {/* a link he already made in another list (the menu, the footer links, a column) comes over with its words and its destination */}
      {tabs.length < 8 && copyable.length > 0 && (
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-fg/80">{ol.reuse}</span>
          <select
            value=""
            aria-label={ol.reuse}
            onChange={(e) => {
              const [gi, li] = e.target.value.split(":").map(Number);
              const from = copyable[gi]?.links[li];
              if (from) update((all) => (all.length < 8 ? [...all, { id: newId("tab"), label: { en: from.label.en ?? "", ar: from.label.ar ?? "" }, link: from.link, visible: true }] : all));
            }}
            className={`${input} h-10`}
          >
            <option value="">{ol.reusePick}</option>
            {copyable.map((g, gi) => (
              <optgroup key={g.key} label={g.from}>
                {g.links.map((x, li) => (
                  <option key={x.id} value={`${gi}:${li}`}>{x.label[lang]?.trim() || x.label[other]?.trim()}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/* A new link starts with no words and nowhere to go: the row asks for both */
export const newTab = (): OwnLink => ({ id: newId("tab"), label: { en: "", ar: "" }, link: "", visible: true });
