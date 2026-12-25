/* A header with its links beside the store's name: when the row is too short for them (a tablet, many links), they go on
   a row of their own under it, as the headers with the name in the middle have them. Whether they fit is measured from
   what is really in the row (its links, buttons, logo and name), never guessed from the screen's width. */

/** A header on a phone, every look of it, by how many of its buttons show (menu, language, search, account, basket): with
    four or more the name had no room left, so the logo and the buttons are a little smaller (`tight`); with all five the
    language button goes into the side menu. A store in one language has no such button, and its name the same room. This
    row has no links beside the name (no `data-fit`), so the script below leaves it as the server drew it. */
export const phoneRoom = (buttons: unknown[]) => {
  const n = buttons.filter(Boolean).length;
  return { tight: n >= 4, langInMenu: n === 5 };
};

/** Marks the row (`data-fit`) with `data-under` when its links do not fit; the classes in StorefrontTheme do the rest. It
    is sent to the browser as text too (HEADER_FIT_SCRIPT), so it uses nothing from outside itself. */
export function fitHeader(row: HTMLElement) {
  const nav = Array.from(row.children).find((e) => e.tagName === "NAV") as HTMLElement | undefined;
  /* the open search is in the links' place: it stays where they were */
  if (!nav || !row.clientWidth) return;
  /* always measured from the one row, so the answer never depends on the last one */
  row.removeAttribute("data-under");
  const px = (v: string) => parseFloat(v) || 0;
  /* beside a search box that is always open the name is not cut for the links: they go under it first (a very long name
     still ends with "…") */
  const bar = !!row.querySelector("[data-bar]");
  const nameMost = bar ? 260 : 64;
  /* the width a part needs: a name keeps room for its start (64px) and ends with "…"; a logo that gives way, its height */
  const needs = (el: HTMLElement): number => {
    const s = getComputedStyle(el);
    if (s.position === "absolute" || s.position === "fixed" || s.display === "none") return 0;
    if (s.textOverflow === "ellipsis") return Math.min(el.scrollWidth, nameMost);
    if (s.flexShrink === "100") return el.offsetHeight;
    const kids = Array.from(el.children).filter((c) => c instanceof HTMLElement) as HTMLElement[];
    /* (a part's own width is what it needs, unless it is one the row stretches, or it holds the name, which can shrink) */
    if (el !== nav && el.parentElement !== row && !el.querySelector(".truncate")) return el.offsetWidth;
    const all = kids.map(needs).filter((w) => w > 0);
    const pad = px(s.paddingLeft) + px(s.paddingRight) + px(s.borderLeftWidth) + px(s.borderRightWidth);
    if (s.display.indexOf("flex") < 0 || s.flexDirection.indexOf("column") === 0) return pad + Math.max(0, ...all);
    return pad + all.reduce((a, b) => a + b, 0) + px(s.columnGap) * Math.max(0, all.length - 1);
  };
  const r = getComputedStyle(row);
  const left = row.clientWidth - px(r.paddingLeft) - px(r.paddingRight) - 2 * px(r.columnGap) - needs(nav);
  const sides = Array.from(row.children).filter((e) => e !== nav) as HTMLElement[];
  const named = sides.find((e) => e.querySelector('[data-spot="identity"]'));
  /* (and a few pixels more there: widths are read rounded, and a name short of one of them ends with "…") */
  const name = named ? needs(named) + (bar ? 4 : 0) : 0;
  const buttons = sides.filter((e) => e !== named).reduce((a, e) => a + needs(e), 0);
  /* the name beside the links has what the buttons leave, and never more than half (the row's columns); in the middle,
     what the links and the buttons leave */
  const room = row.getAttribute("data-fit") === "middle" ? left - buttons : left - Math.max(buttons, left / 2);
  if (room < name) row.setAttribute("data-under", "");
}

/** The widths at which the themes' own styles change (globals.css: `[data-sf-under~="1024"]`, a store narrower than 1024px).
    The store's own width, not the window's: a theme's preview is narrower than its page. An attribute, not `@container`: the
    store's root is never a size container (StorefrontTheme.tsx storeWidthVars). */
export const STORE_WIDTHS = [720, 768, 816, 912, 1024, 1072, 1180, 1280, 1328];
export const storeUnder = (width: number) => STORE_WIDTHS.filter((w) => width < w).join(" ");

/** The public store's first HTML, before its code runs (drawn for a computer on a tablet too: Anaqa's side column is taken
    away under 1024px, `data-sf-noside` in globals.css): the same check as soon as the header arrives, and the store's width
    marked for its theme's styles (storeUnder), so its links are in their place at
    the first paint and nothing jumps. The header's height is kept too (--sf-head0), so a cover under
    a see-through header is there from the first paint (StorefrontTheme.tsx --sf-over). The store takes over (and stops this) once it is running. */
export const HEADER_FIT_SCRIPT = `(function(){try{var fit=${fitHeader.toString()};var at=${JSON.stringify(STORE_WIDTHS)};var go=function(){document.querySelectorAll("[data-sf-fx]").forEach(function(r){r.toggleAttribute("data-sf-noside",r.clientWidth<1024&&!!r.querySelector("[data-sf-side]"));var w=r.clientWidth-(parseFloat(getComputedStyle(r).paddingInlineStart)||0);if(w>0)r.setAttribute("data-sf-under",at.filter(function(n){return w<n}).join(" "))});document.querySelectorAll("[data-fit]").forEach(function(r){fit(r)});var h=0;document.querySelectorAll(".store-preview header").forEach(function(e){h=Math.max(h,e.offsetHeight)});if(h)document.documentElement.style.setProperty("--sf-head0",h+"px")};var o=new MutationObserver(go);o.observe(document.documentElement,{childList:true,subtree:true});window.__sfFit=o;if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener("loadingdone",go);window.addEventListener("load",function(){setTimeout(function(){o.disconnect()},10000)})}catch(e){}})()`;
