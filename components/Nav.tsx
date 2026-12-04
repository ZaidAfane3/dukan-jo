"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { brandName } from "./content";
import { LangSwitch, ThemeToggle, usePrefs } from "./Prefs";
import { linkAttrs, withSupport } from "./siteContent";
import { supportLinks, usePublicSettings } from "./platformPublic";
import { useHomeLink, useSite, useSiteLang } from "./useSiteContent";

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

/* The Resources link opens a small menu with the help links (set in components/siteContent.ts). A link with no address is left out. */
function ResourcesMenu() {
  const { s } = useSite();
  const reg = s.legal;
  const mailto = supportLinks(usePublicSettings()).mailto;
  /* "#faq" stays on the landing page (also /en, which a link to / would leave for the Arabic page) and leads back to it from
     the other pages (useHomeLink) */
  const homeLink = useHomeLink();
  const links = s.nav.resourceLinks.map((l) => ({ ...l, href: homeLink(withSupport(l.href, mailto)) })).filter((l) => l.href && l.label);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (links.length === 0 && !reg.number) return null;
  return (
    <li ref={box} data-nav-item className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="flex items-center gap-1 transition-colors hover:text-fg">
        {s.nav.resources}
        <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <ul role="menu" className="absolute start-1/2 top-full z-50 mt-3 w-48 -translate-x-1/2 overflow-hidden rounded-2xl bg-card p-2 text-fg shadow-2xl ring-1 ring-fg/10 rtl:translate-x-1/2">
          {links.map((l, i) => (
            <li key={i}>
              <a {...linkAttrs(l.href)} role="menuitem" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors hover:bg-soft">
                {l.label}
              </a>
            </li>
          ))}
          {/* The same proof of trust as in the footer */}
          {reg.number && <li role="none" className="mt-1 border-t border-fg/10 pt-1">
            <a {...(reg.url ? linkAttrs(reg.url) : {})} title={reg.url ? reg.howTo : undefined} role="menuitem" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2.5 transition-colors hover:bg-soft">
              <span className="flex items-center gap-1.5 text-xs font-bold text-primary">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logos/jo-ministry.png" alt="" className="h-6 w-auto" />
                {reg.verified}
              </span>
              <span className="mt-0.5 block text-xs text-muted">
                {reg.label}: <span dir="ltr" className="font-semibold text-fg">{reg.number}</span>
              </span>
            </a>
          </li>}
        </ul>
      )}
    </li>
  );
}

/* The phone menu: below the md size the header has no room for the links (Solutions, Industries, Themes, Resources) or
   the "Log in" button, so a menu button beside "Start free" opens them in a sheet that rises from the bottom of the
   screen, where the thumb is, over a dimmed page. The Resources menu's links (FAQ, contact...) are listed under its
   name, as there is no room for a second menu inside the sheet; below the sm size the dark mode switch is in it too
   (no room in the header), and "Log in" and "Start free" sit at its bottom, side by side.
   - It is drawn into <body> (a portal): the header's blurred glass (backdrop-filter) would otherwise hold a fixed box
     inside the header's own frame.
   - It closes on a link, on Escape, on the dimmed page, on the close button, and when the screen grows to the md size
     (where the links are back in the header). While it is open the page behind does not scroll, Tab stays inside it,
     and on closing the focus goes back to the menu button.
   - Its bottom keeps clear of the phone's home bar (env(safe-area-inset-bottom)), it is never taller than the visible
     screen (dvh, which follows the browser's own bars) and it scrolls inside itself if it has to.
   - It slides up (globals.css dk-sheet) only for visitors who allow motion; every row is at least 44 px tall. */
function PhoneMenu() {
  const { s } = useSite();
  const lang = useSiteLang();
  const nav = s.nav;
  const mailto = supportLinks(usePublicSettings()).mailto;
  const resources = nav.resourceLinks.map((l) => ({ ...l, href: withSupport(l.href, mailto) })).filter((l) => l.href && l.label);
  const links = nav.links.filter((l) => l.href && l.label);
  /* "#industries" and the like lead to the home page's sections also from the other pages that show this header */
  const homeLink = useHomeLink();
  const { theme, toggleTheme } = usePrefs();
  const dark = theme === "dark";
  const [open, setOpen] = useState(false);
  /* closing: the sheet slides back down (dk-sheet-out) before it goes; with reduced motion it goes at once */
  const [closing, setClosing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const shut = () => {
    setClosing(false);
    setOpen(false);
  };
  const close = (focus = true) => {
    if (focus) button.current?.focus();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) shut();
    else setClosing(true);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      /* Tab goes round the sheet's own buttons and links, not to the page behind it */
      if (e.key === "Tab" && sheet.current) {
        const all = [...sheet.current.querySelectorAll<HTMLElement>("a[href], button")];
        const first = all[0];
        const last = all[all.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    const wide = window.matchMedia("(min-width: 768px)");
    const onWide = () => wide.matches && shut();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    sheet.current?.querySelector<HTMLElement>("a[href], button")?.focus();
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [open]);

  if (!links.length && !resources.length && !nav.login.href) return null;
  const hover = "[@media(hover:hover)]:hover:bg-soft";
  const row = `flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-start text-base font-semibold transition-colors ${hover}`;
  const label = lang === "ar" ? "القائمة" : "Menu";
  return (
    <div className="md:hidden">
      {/* 36 px drawn like the language and dark mode buttons, with a 44 px area to press (the after: box) */}
      <button
        ref={button}
        type="button"
        data-nav-item
        onClick={() => (open ? close(false) : setOpen(true))}
        aria-expanded={open}
        aria-controls="phone-menu"
        aria-label={label}
        className={`relative grid h-9 w-9 place-items-center rounded-lg border text-fg transition after:absolute after:-inset-1 after:content-[''] [@media(hover:hover)]:hover:bg-card ${open ? "border-primary bg-card" : "border-fg/15"}`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[60] md:hidden" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
          <button type="button" tabIndex={-1} aria-hidden onClick={() => close()} className={`${closing ? "dk-fade-out" : "dk-fade"} absolute inset-0 h-full w-full cursor-default bg-black/45`} />
          <div
            ref={sheet}
            id="phone-menu"
            role="dialog"
            aria-modal="true"
            aria-label={label}
            onAnimationEnd={() => closing && shut()}
            className={`${closing ? "dk-sheet-out" : "dk-sheet"} absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-3xl bg-card text-fg shadow-[0_-20px_60px_-20px_rgb(0_0_0/0.45)]`}
          >
            {/* the grab line and the title row with its close button */}
            <div className="flex items-center justify-between px-5 pb-2 pt-3">
              <span className="text-sm font-bold text-muted">{label}</span>
              <span aria-hidden className="absolute start-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-fg/15 rtl:translate-x-1/2" />
              <button type="button" onClick={() => close()} aria-label={lang === "ar" ? "إغلاق القائمة" : "Close menu"} className={`-me-2 grid h-11 w-11 place-items-center rounded-full ${hover}`}>
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3">
              <ul className="space-y-0.5">
                {links.map((l, i) => (
                  <li key={i}>
                    <a {...linkAttrs(homeLink(l.href))} onClick={shut} className={`${row} text-lg`}>{l.label}</a>
                  </li>
                ))}
              </ul>
              {resources.length > 0 && (
                <div className="mt-2 border-t border-fg/10 pt-2">
                  <p className="px-3 pb-1 pt-1 text-xs font-bold text-muted">{nav.resources}</p>
                  <ul className="space-y-0.5">
                    {resources.map((l, i) => (
                      <li key={i}>
                        <a {...linkAttrs(homeLink(l.href))} onClick={shut} className={`${row} text-sm font-medium text-fg/80`}>{l.label}</a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {/* below the sm size the dark mode switch is here, not in the header (no room beside the language button) */}
              <div className="mt-2 border-t border-fg/10 pt-2 sm:hidden">
                <button type="button" onClick={toggleTheme} className={`${row} text-sm font-medium`}>
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    {dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></> : <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />}
                  </svg>
                  {dark ? (lang === "ar" ? "الوضع الفاتح" : "Light mode") : lang === "ar" ? "الوضع الداكن" : "Dark mode"}
                </button>
              </div>
            </nav>
            {/* the two main buttons at the bottom, where the thumb is, clear of the home bar */}
            <div className="flex gap-3 border-t border-fg/10 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {nav.login.href && (
                <a {...linkAttrs(nav.login.href)} onClick={shut} className={`flex min-h-[48px] flex-1 items-center justify-center rounded-xl border border-fg/15 px-4 text-base font-semibold transition ${hover}`}>
                  {nav.login.label}
                </a>
              )}
              {nav.start.href && (
                <a {...linkAttrs(nav.start.href)} onClick={shut} className="flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-ink px-4 text-base font-semibold text-white transition [@media(hover:hover)]:hover:bg-deep">
                  {nav.start.label}
                </a>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const { s } = useSite();
  const nav = s.nav;
  const homeLink = useHomeLink();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 backdrop-blur-lg transition-all duration-300 ${
        scrolled ? "bg-card/80 shadow-[0_1px_0_rgba(20,20,20,0.10)]" : "bg-soft/70"
      }`}
    >
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 max-md:gap-1.5 sm:px-5">
        <Logo />
        <ul className="hidden items-center gap-8 text-sm font-medium text-muted md:flex">
          {nav.links.filter((l) => l.href && l.label).map((l, i) => (
            <li key={i} data-nav-item>
              <a {...linkAttrs(homeLink(l.href))} className="transition-colors hover:text-fg">
                {l.label}
              </a>
            </li>
          ))}
          <ResourcesMenu />
        </ul>
        {/* On a phone the links and the "Log in" button don't fit beside "Start free": they are in the menu (PhoneMenu,
            below the md size). Below the sm size the language button also drops its "EN"/"AR", the dark mode button moves
            into the menu and the gaps get a little tighter, so the row fits a 320 px screen. From the sm size up the
            header is as before. */}
        <div className="flex items-center gap-1 sm:gap-3">
          <span className="sm:hidden"><LangSwitch iconOnly /></span>
          <span className="hidden sm:block"><LangSwitch /></span>
          <span className="hidden sm:block"><ThemeToggle /></span>
          {nav.login.href && (
            <a {...linkAttrs(nav.login.href)} data-nav-item className="hidden rounded-lg border border-fg/15 px-4 py-2 text-sm font-semibold transition [@media(hover:hover)]:hover:bg-card sm:block">
              {nav.login.label}
            </a>
          )}
          {nav.start.href && (
            <a {...linkAttrs(nav.start.href)} data-nav-item className="relative rounded-lg bg-ink after:absolute after:-inset-1 after:content-[''] px-2.5 py-2 text-sm font-semibold text-white transition [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:bg-deep max-md:whitespace-nowrap min-[360px]:px-3 sm:px-4">
              {nav.start.label}
            </a>
          )}
          <PhoneMenu />
        </div>
      </nav>
    </header>
  );
}
