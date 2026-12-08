"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { brandName } from "./content";
import { onServer } from "./merchantApi";
import { usePrefs } from "./Prefs";
import { linkAttrs, withSupport, type MenuIcon, type SiteView } from "./siteContent";
import { supportLinks, useSupportContact } from "./platformPublic";
import { useHomeLink, useSite, useSiteLang } from "./useSiteContent";
import { twinPath } from "./site/sitePages";

/** Dukkan's logo as the dashboard, the sign-up page and the suspended-store notice show it (the landing page's header
    and footer draw their own, SiteLogo below) */
export function Logo({ light = false }: { light?: boolean }) {
  const lang = useSiteLang();
  return (
    <a href="/" data-nav-item className={`flex items-center gap-2 text-xl font-extrabold tracking-tight ${light ? "text-white" : "text-fg"}`}>
      <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary text-white">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M2 7.5L2 6.362C2 6.1281 2.082 5.9016 2.2318 5.7219L4.2002 3.3598C4.3901 3.1318 4.6716 3 4.9684 3L19.0316 3C19.3284 3 19.6099 3.1318 19.7998 3.3598L21.7682 5.7219C21.918 5.9016 22 6.1281 22 6.362L22 7.5C22 8.8807 20.8807 10 19.5 10C18.8281 10 18.1845 9.7296 17.7143 9.2496C17.5262 9.0577 17.2688 8.9495 17 8.9495C16.7312 8.9495 16.4738 9.0577 16.2857 9.2496C15.8155 9.7296 15.1719 10 14.5 10C13.8281 10 13.1845 9.7296 12.7143 9.2496C12.5262 9.0577 12.2688 8.9495 12 8.9495C11.7312 8.9495 11.4738 9.0577 11.2857 9.2496C10.8155 9.7296 10.1719 10 9.5 10C8.8281 10 8.1845 9.7296 7.7143 9.2496C7.5262 9.0577 7.2688 8.9495 7 8.9495C6.7312 8.9495 6.4738 9.0577 6.2857 9.2496C5.8155 9.7296 5.1719 10 4.5 10C3.1193 10 2 8.8807 2 7.5ZM4 10L4 19C4 20.1046 4.8954 21 6 21L18 21C19.1046 21 20 20.1046 20 19L20 10M9 21L9 15C9 14.4477 9.4477 14 10 14L14 14C14.5523 14 15 14.4477 15 15L15 21M7 8.9495L7 6.362M12 8.9495L12 6.362M17 8.9495L17 6.362" fill="none" />
        </svg>
      </span>
      {brandName(lang)}
    </a>
  );
}

/* ---------- what the website's header, sections and footer share ---------- */

/** A line icon of the website (24 x 24, drawn with the text colour) */
export function Icon({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
/* The website's icon drawings come from Keyline Icons (stroke set, https://github.com/keyline-icons/keyline-icons),
   MIT licence, Copyright (c) 2026 Keyline Icons: full text in licenses/keyline-icons-LICENSE.txt. */
/** The arrow after a button's words; `flip`: it turns to point the way the page reads (home.css) */
export const Arrow = ({ flip = true }: { flip?: boolean }) => (
  <Icon className={flip ? "flip" : undefined}>
    <path d="M5 12H18.0587M12.1229 5L18.8261 11.5875C19.058 11.8153 19.058 12.1847 18.8261 12.4125L12.1229 19" />
  </Icon>
);

/* The pictures of the header menus' links, named in components/siteContent.ts */
export const menuIcons: Record<MenuIcon, React.ReactNode> = {
  card: <><path d="M5 3L15 3C16.6569 3 18 4.3431 18 6L18 7C19.6569 7 21 8.3431 21 10L21 18C21 19.6569 19.6569 21 18 21L6 21C4.3431 21 3 19.6569 3 18L3 5C3 3.8954 3.8954 3 5 3ZM3 5C3 6.1046 3.8954 7 5 7L18 7M21 12L18 12C16.8954 12 16 12.8954 16 14C16 15.1046 16.8954 16 18 16L21 16" fill="none" /></>,
  truck: <><path d="M14 18L14 7C14 5.34315 12.6569 4 11 4L2 4M2 8L8 8M2 12L5 12M2 16L2 17C2 17.5523 2.44772 18 3 18L4 18M10 18L14 18M20 18L21 18C21.5523 18 22 17.5523 22 17L22 13C22 12.4696 21.7893 11.9609 21.4142 11.5858L18.4142 8.58579C18.0391 8.21071 17.5304 8 17 8L14 8M9 18C9 19.1046 8.1046 20 7 20C5.8954 20 5 19.1046 5 18C5 16.8954 5.8954 16 7 16C8.1046 16 9 16.8954 9 18ZM19 18C19 19.1046 18.1046 20 17 20C15.8954 20 15 19.1046 15 18C15 16.8954 15.8954 16 17 16C18.1046 16 19 16.8954 19 18Z" fill="none" /></>,
  brush: <><path d="M15.2184 21.4679C14.1819 21.8203 13.0947 22 12 22C6.4772 22 2 17.5228 2 12C2 6.4772 6.4772 2 12 2C17.5228 2 22 6.4772 22 12C22 13.7005 20.6215 15.079 18.921 15.079C18.7666 15.079 18.6124 15.0674 18.4598 15.0443C18.3111 15.0217 18.1608 15.0104 18.0104 15.0104C16.3536 15.0104 15.0104 16.3536 15.0104 18.0104C15.0104 18.6956 15.2449 19.3601 15.675 19.8935C15.8184 20.0713 15.8965 20.2928 15.8965 20.5212C15.8965 20.9494 15.6238 21.3301 15.2184 21.4679Z" fill="none" /><path d="M11.6189 17.1683C11.6189 17.9967 10.9473 18.6683 10.1189 18.6683C9.2905 18.6683 8.6189 17.9967 8.6189 17.1683C8.6189 16.3399 9.2905 15.6683 10.1189 15.6683C10.9473 15.6683 11.6189 16.3399 11.6189 17.1683ZM8.1304 13.1904C8.1304 14.0188 7.4588 14.6904 6.6304 14.6904C5.8019 14.6904 5.1304 14.0188 5.1304 13.1904C5.1304 12.362 5.8019 11.6904 6.6304 11.6904C7.4588 11.6904 8.1304 12.362 8.1304 13.1904ZM9.6109 8.1109C9.6109 8.9393 8.9393 9.6109 8.1109 9.6109C7.2825 9.6109 6.6109 8.9393 6.6109 8.1109C6.6109 7.2825 7.2825 6.6109 8.1109 6.6109C8.9393 6.6109 9.6109 7.2825 9.6109 8.1109ZM14.6904 6.6304C14.6904 7.4588 14.0188 8.1304 13.1904 8.1304C12.362 8.1304 11.6904 7.4588 11.6904 6.6304C11.6904 5.8019 12.362 5.1304 13.1904 5.1304C14.0188 5.1304 14.6904 5.8019 14.6904 6.6304ZM18.6683 10.1189C18.6683 10.9473 17.9967 11.6189 17.1683 11.6189C16.3399 11.6189 15.6683 10.9473 15.6683 10.1189C15.6683 9.2905 16.3399 8.6189 17.1683 8.6189C17.9967 8.6189 18.6683 9.2905 18.6683 10.1189Z" fill="currentColor" stroke="none" /></>,
  megaphone: <><path d="M16 5.5C17.42 4.886 18.788 4.02 20 3.214C20.186 3.095 20.407 3.022 20.638 3.004C20.869 2.986 21.101 3.024 21.309 3.113C21.517 3.202 21.691 3.339 21.813 3.508C21.935 3.677 22 3.872 22 4.071V17.429C22 17.628 21.935 17.823 21.813 17.992C21.691 18.161 21.517 18.298 21.309 18.387C21.101 18.476 20.869 18.516 20.638 18.496C20.407 18.478 20.186 18.405 20 18.286C18.788 17.48 17.42 16.614 16 16C14.849 15.4 13.664 15 12.5 15H5C3.34315 15 2 13.6569 2 12V9.5C2 7.84315 3.34315 6.5 5 6.5H12.5C13.664 6.5 14.849 6.1 16 5.5ZM10 15V19C10 20.1046 9.10457 21 8 21C6.2 21 5.5 18.5 5.5 15M16 5.5V16" /></>,
  help: <><path d="M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z" /><path d="M9.6 9.4C9.6 8.0745 10.6745 7 12 7C13.3255 7 14.4 8.0745 14.4 9.4C14.4 10.3689 13.8174 11.2427 12.9231 11.6154C12.3641 11.8483 12 12.3944 12 13" /><path d="M13 17C13 17.5523 12.5523 18 12 18C11.4477 18 11 17.5523 11 17C11 16.4477 11.4477 16 12 16C12.5523 16 13 16.4477 13 17Z" fill="currentColor" stroke="none" /></>,
  book: <path d="M4 4L8 4C10.2091 4 12 5.7909 12 8C12 5.7909 13.7909 4 16 4L20 4C21.1046 4 22 4.8954 22 6L22 15C22 16.1046 21.1046 17 20 17L15 17C13.3431 17 12 18.3431 12 20C12 18.3431 10.6569 17 9 17L4 17C2.8954 17 2 16.1046 2 15L2 6C2 4.8954 2.8954 4 4 4ZM12 8L12 20" fill="none" />,
  building: <><path d="M12 2L20 2C21.1046 2 22 2.8954 22 4L22 20C22 21.1046 21.1046 22 20 22L12 22C10.8954 22 10 21.1046 10 20L10 4C10 2.8954 10.8954 2 12 2ZM10 22L3.5 22C2.6716 22 2 21.3284 2 20.5L2 7.5C2 6.6716 2.6716 6 3.5 6L10 6M14 6L14 8M14 12L14 14M18 6L18 8M18 12L18 14M6 10L6 12M6 16L6 18M14 22L14 20C14 18.8954 14.8954 18 16 18C17.1046 18 18 18.8954 18 20L18 22" fill="none" /></>,
  mail: <><path d="M5 4H19C20.6569 4 22 5.34315 22 7V17C22 18.6569 20.6569 20 19 20H5C3.34315 20 2 18.6569 2 17V7C2 5.34315 3.34315 4 5 4ZM2 7L11.2929 11C11.7154 11.2817 12.2846 11.2817 12.7071 11L22 7" /></>,
};

/** Whether a merchant is signed in on this browser: the website's "Start free" and "Log in" then lead to the dashboard.
    Known only in the browser, so the server's page (and the first drawing) is the signed-out one. */
export function useSignedIn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(onServer()), []);
  return on;
}

/** The links into the app ("Start free", "Log in"), for a signed-in merchant his dashboard instead */
export function useAppLink(): (href: string) => string {
  const signedIn = useSignedIn();
  return useCallback((href: string) => (signedIn && (href === "/signup" || href.startsWith("/signup?")) ? "/dashboard" : href), [signedIn]);
}

/** A primary button drifts a little toward the mouse (only with a fine pointer, and when motion is allowed) */
export function useMagnetic<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(pointer: fine)").matches) return;
    let r: DOMRect | null = null;
    let tx = 0, ty = 0, cx = 0, cy = 0;
    let raf = 0;
    const loop = () => {
      cx += (tx - cx) * 0.18;
      cy += (ty - cy) * 0.18;
      el.style.transform = `translate(${cx.toFixed(2)}px,${cy.toFixed(2)}px)`;
      raf = Math.abs(tx - cx) > 0.1 || Math.abs(ty - cy) > 0.1 ? requestAnimationFrame(loop) : 0;
    };
    const enter = () => (r = el.getBoundingClientRect());
    const move = (e: MouseEvent) => {
      r = r || el.getBoundingClientRect();
      tx = (e.clientX - (r.left + r.width / 2)) * 0.25;
      ty = (e.clientY - (r.top + r.height / 2)) * 0.35;
      if (!raf) raf = requestAnimationFrame(loop);
    };
    const leave = () => {
      tx = ty = 0;
      r = null;
      if (!raf) raf = requestAnimationFrame(loop);
    };
    el.addEventListener("mouseenter", enter);
    el.addEventListener("mousemove", move);
    el.addEventListener("mouseleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("mouseenter", enter);
      el.removeEventListener("mousemove", move);
      el.removeEventListener("mouseleave", leave);
      el.style.transform = "";
    };
  }, []);
  return ref;
}

/** The language link: the other language's name. It switches in place with the app's own animation (Prefs.tsx
    setLang); on the landing page the address follows (/ in Arabic, /en in English), so a reload or a shared link opens
    the same page. With Ctrl or a middle click it opens the other address. */
function useLangLink() {
  const { lang, setLang } = usePrefs();
  const path = usePathname();
  const other = lang === "ar" ? "en" : "ar";
  /* a page of the website with an address per language (the landing page, components/site/sitePages.ts) goes to its twin */
  const twin = twinPath(path || "/", other);
  const home = twin !== null;
  /* where this tab's address goes after an in-place switch */
  const addr = twin ?? (path || "/");
  /* the link itself (a new tab, a copied link): /en has its own language; any other address carries ?lang=, which opens
     it in that language without changing the visitor's saved choice (app/layout.tsx and Prefs.tsx read it) */
  /* the Arabic twin also says so (?lang=ar): its plain address follows the visitor's saved choice, which may be English */
  const href = twin && other === "en" ? addr : `${addr}?lang=${other}`;
  const onClick = (e: React.MouseEvent) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    setLang(other);
    if (home) {
      try {
        window.history.replaceState(null, "", addr);
      } catch {}
    }
  };
  return { href, onClick, hrefLang: other, lang: other };
}

/** The landing page's own logo: the orange shop mark and the name */
export function SiteLogo({ navItem = false, label }: { navItem?: boolean; label?: string }) {
  const lang = useSiteLang();
  return (
    <a className="logo" href={lang === "en" ? "/en" : "/"} aria-label={label} {...(navItem ? { "data-nav-item": "" } : {})}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/landing/dukkan-icon.svg" alt="" width={36} height={36} />
      <span>{brandName(lang)}</span>
    </a>
  );
}

/** A header menu's links with their own addresses: "#faq" stays on the landing page and leads back to it from the
    other pages (useHomeLink), the contact link takes support's email from Diwan and goes when there is none */
function useMenuLinks() {
  const { s } = useSite();
  const mailto = supportLinks({ support_contact: useSupportContact() }).mailto;
  const homeLink = useHomeLink();
  const fix = <T extends { href: string }>(l: T) => ({ ...l, href: homeLink(withSupport(l.href, mailto)) });
  return {
    s,
    solutions: s.nav.solutionLinks.map(fix).filter((l) => l.href && l.label),
    links: s.nav.links.map(fix).filter((l) => l.href && l.label),
    resources: s.nav.resourceLinks.map(fix).filter((l) => l.href && l.label),
  };
}

/* ---------- the header ---------- */

type MenuItem = SiteView["nav"]["solutionLinks"][number];

/* One header menu (Solutions, Resources): opens on hover with a mouse and on click, closes on Escape, a click elsewhere
   or leaving it; a soft pill glides behind the link under the cursor */
function Dropdown({ id, label, items, narrow, open, setOpen }: { id: string; label: string; items: MenuItem[]; narrow?: boolean; open: boolean; setOpen: (o: boolean) => void }) {
  const timer = useRef(0);
  const hl = useRef<HTMLSpanElement>(null);
  const first = useRef(true);
  const [hlOn, setHlOn] = useState(false);
  const hover = () => typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;
  const glide = (a: HTMLAnchorElement) => {
    const h = hl.current;
    if (!h) return;
    if (first.current) h.style.transition = "none";
    h.style.width = `${a.offsetWidth}px`;
    h.style.height = `${a.offsetHeight}px`;
    h.style.transform = `translate(${a.offsetLeft}px,${a.offsetTop}px)`;
    if (first.current) {
      void h.offsetWidth;
      h.style.transition = "";
      first.current = false;
    }
    setHlOn(true);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (!items.length) return null;
  return (
    <div
      data-nav-item
      className={`dd${open ? " open" : ""}`}
      onMouseEnter={() => {
        if (!hover()) return;
        window.clearTimeout(timer.current);
        setOpen(true);
      }}
      onMouseLeave={() => {
        if (!hover()) return;
        timer.current = window.setTimeout(() => setOpen(false), 160);
      }}
    >
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(hover() ? true : !open)}>
        {label}
        <Icon>
          <path d="M6 9L12 15L18 9" />
        </Icon>
      </button>
      <div
        className={`dd__panel has-hl${narrow ? " dd__panel--narrow" : ""}`}
        id={id}
        onMouseLeave={() => {
          setHlOn(false);
          first.current = true;
        }}
      >
        <span ref={hl} className={`dd__hl${hlOn ? " on" : ""}`} aria-hidden="true" />
        {items.map((l, i) => (
          <a key={i} {...linkAttrs(l.href)} onMouseEnter={(e) => glide(e.currentTarget)} onFocus={(e) => glide(e.currentTarget)} onClick={() => setOpen(false)}>
            <span className="dd__ic">
              <Icon>{menuIcons[l.icon]}</Icon>
            </span>
            <span>
              <b>{l.label}</b>
              <span>{l.desc}</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}

/** The sun / moon button: the app's own dark mode switch (Prefs.tsx: the same choice on every page) */
function ThemeButton() {
  const { theme, toggleTheme } = usePrefs();
  const { s } = useSite();
  const dark = theme === "dark";
  return (
    <button type="button" className="theme-tg" data-nav-item aria-pressed={dark} aria-label={dark ? s.nav.lightMode : s.nav.darkMode} onClick={toggleTheme}>
      <Icon>
        <g className="theme-tg__sun">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
        </g>
        <path className="theme-tg__moon" d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
      </Icon>
    </button>
  );
}

const globe = (
  <Icon>
    <path d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12ZM2 12H22M12 2C14.6667 5 16 8.5 16 12C16 15.5 14.6667 19 12 22C9.33333 19 8 15.5 8 12C8 8.5 9.33333 5 12 2Z" />
  </Icon>
);

/** The website's header (the landing page, the privacy policy and terms, /your-store): the logo, the Solutions and
    Resources menus and the section links, then dark mode, the language, "Log in" and "Start free"; below the desktop
    size a menu button opens the phone menu (a sheet over the page). Styled by components/home.css, inside .lp (on the
    other pages a box of its own that takes no room, so their content keeps its look). */
export function Nav() {
  const { s, solutions, links, resources } = useMenuLinks();
  const nav = s.nav;
  const langLink = useLangLink();
  const signedIn = useSignedIn();
  const appLink = useAppLink();
  const magnet = useMagnetic<HTMLAnchorElement>();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const burger = useRef<HTMLButtonElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const sheetBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* a click elsewhere closes the menus (React listens on the document too, so a click in a menu is told apart here);
     Escape closes them and the phone menu */
  useEffect(() => {
    const click = (e: MouseEvent) => !(e.target instanceof Element && e.target.closest(".dd")) && setMenu(null);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(null);
      setSheet((o) => {
        if (o) burger.current?.focus();
        return false;
      });
    };
    document.addEventListener("click", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", click);
      document.removeEventListener("keydown", key);
    };
  }, []);

  /* while the phone menu is open the page behind does not scroll; while it is shut nothing in it takes the focus (inert,
     set by hand: React 18 does not know the attribute) */
  useEffect(() => {
    sheetBox.current?.toggleAttribute("inert", !sheet);
    if (!sheet) return;
    /* once the sheet has started to show: a hidden button takes no focus */
    const f = window.setTimeout(() => closeBtn.current?.focus(), 60);
    document.body.style.overflow = "hidden";
    /* Tab goes round the sheet's own buttons and links, not to the page hidden behind it */
    const onTab = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !sheetBox.current) return;
      const all = [...sheetBox.current.querySelectorAll<HTMLElement>("a[href], button")].filter((x) => x.offsetParent !== null);
      const first = all[0];
      const last = all[all.length - 1];
      if (!first) return;
      const at = document.activeElement;
      if (e.shiftKey ? at === first || !sheetBox.current.contains(at) : at === last || !sheetBox.current.contains(at)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    /* the sheet is for narrow screens only: it closes when the window gets wide (home.css shows the full menu from 1081 px) */
    const wide = window.matchMedia("(min-width: 1081px)");
    const onWide = () => wide.matches && setSheet(false);
    document.addEventListener("keydown", onTab);
    wide.addEventListener("change", onWide);
    return () => {
      window.clearTimeout(f);
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onTab);
      wide.removeEventListener("change", onWide);
    };
  }, [sheet]);

  const start = nav.start.href && { ...nav.start, href: appLink(nav.start.href), label: signedIn ? nav.dashboard : nav.start.label };
  const login = !signedIn && nav.login.href ? nav.login : null;
  const closeSheet = () => setSheet(false);
  const soon = (l: { soon?: boolean }) => (l.soon ? { "data-pricing": "" } : {});

  return (
    <div className="lp lp--part">
      <a className="skip" href="#main">
        {nav.skip}
      </a>
      <header className={`hdr${scrolled ? " scrolled" : ""}`}>
        <div className="wrap hdr__in">
          <SiteLogo navItem label={nav.home} />
          <nav className="nav" aria-label={nav.label}>
            <Dropdown id="dd-sol" label={nav.solutions} items={solutions} open={menu === "sol"} setOpen={(o) => setMenu(o ? "sol" : null)} />
            {links.map((l, i) => (
              <a key={i} data-nav-item {...linkAttrs(l.href)} {...soon(l)}>
                {l.label}
              </a>
            ))}
            <Dropdown id="dd-res" label={nav.resources} items={resources} narrow open={menu === "res"} setOpen={(o) => setMenu(o ? "res" : null)} />
          </nav>
          <div className="hdr__end">
            <ThemeButton />
            <a data-nav-item className="lang" href={langLink.href} onClick={langLink.onClick} hrefLang={langLink.hrefLang} lang={langLink.lang} aria-label={nav.otherLangLabel}>
              {globe}
              {nav.otherLang}
            </a>
            {login && (
              <a data-nav-item className="login" {...linkAttrs(login.href)}>
                {login.label}
              </a>
            )}
            {start && (
              <a ref={magnet} data-nav-item className="btn btn--fill btn--sm" {...linkAttrs(start.href)}>
                {start.label}
              </a>
            )}
            <button ref={burger} data-nav-item className="burger" type="button" aria-expanded={sheet} aria-controls="sheet" aria-label={nav.menu} onClick={() => setSheet(true)}>
              <Icon>
                <path d="M4 6H20M4 12H20M4 18H20" />
              </Icon>
            </button>
          </div>
        </div>
      </header>

      {/* The phone menu: the same links in two groups, the language and the two buttons */}
      <div className={`sheet${sheet ? " open" : ""}`} id="sheet" role="dialog" aria-modal="true" aria-label={nav.menu} ref={sheetBox}>
        <div className="sheet__top">
          <SiteLogo />
          <button
            ref={closeBtn}
            className="burger"
            style={{ display: "inline-flex" }}
            type="button"
            aria-label={nav.close}
            onClick={() => {
              closeSheet();
              burger.current?.focus();
            }}
          >
            <Icon>
              <path d="M7 7L17 17M17 7L7 17" />
            </Icon>
          </button>
        </div>
        <div className="sheet__body">
          {solutions.length > 0 && <div className="sheet__group">{nav.solutions}</div>}
          {solutions.map((l, i) => (
            <a key={i} className="sl" {...linkAttrs(l.href)} onClick={closeSheet}>
              {l.label}
            </a>
          ))}
          <div className="sheet__group">{nav.more}</div>
          {[...links, ...resources].map((l, i) => (
            <a key={i} className="sl" {...linkAttrs(l.href)} {...soon(l)} onClick={closeSheet}>
              {l.label}
            </a>
          ))}
          <a
            className="sl"
            href={langLink.href}
            hrefLang={langLink.hrefLang}
            lang={langLink.lang}
           
            onClick={(e) => {
              langLink.onClick(e);
              closeSheet();
            }}
          >
            {nav.otherLang}
          </a>
          <div className="sheet__cta">
            {start && (
              <a className="btn btn--fill btn--lg" {...linkAttrs(start.href)} onClick={closeSheet}>
                {start.label}
              </a>
            )}
            {login && (
              <a className="btn btn--ghost btn--lg" {...linkAttrs(login.href)} onClick={closeSheet}>
                {login.label}
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
