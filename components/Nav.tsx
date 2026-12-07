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
          <path d="M4 9 5.5 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6" />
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
/** The arrow after a button's words; `flip`: it turns to point the way the page reads (home.css) */
export const Arrow = ({ flip = true }: { flip?: boolean }) => (
  <Icon className={flip ? "flip" : undefined}>
    <path d="M5 12h14" />
    <path d="m12 5 7 7-7 7" />
  </Icon>
);

/* The pictures of the header menus' links, named in components/siteContent.ts */
export const menuIcons: Record<MenuIcon, React.ReactNode> = {
  card: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></>,
  truck: <><path d="M14 18V6H2v12h2" /><path d="M14 9h4l4 4v5h-2" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /><path d="M9 18h6" /></>,
  brush: <><path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08" /><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" /></>,
  megaphone: <><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></>,
  help: <><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><path d="M12 17h.01" /></>,
  book: <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />,
  building: <><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4" /><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" /></>,
  mail: <><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></>,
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
          <path d="m6 9 6 6 6-6" />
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
    <circle cx="12" cy="12" r="10" />
    <path d="M2 12h20" />
    <path d="M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20" />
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
                <path d="M4 7h16" />
                <path d="M4 12h16" />
                <path d="M4 17h16" />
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
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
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
