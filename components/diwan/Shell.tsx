"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DkIcon } from "../dash/Icon";
import { DashScrollbars } from "../DashScrollbars";
import { latin } from "../digits";
import { searchMatches } from "../foldText";
import { usePageTitle } from "../pageTitle";
import { LangSwitch } from "../Prefs";
import { NewBadge, useBadges, useNewWords } from "./badges";
import { tell } from "./dialogs";
import { DIWAN_NAV, NAV_GROUPS, navItemFor, type NavGroup } from "./nav";
import { can, type Role } from "./perms";
import { DraftsBack, forgetDrafts } from "./signInAgain";
import { leaveFirst, releaseLeave } from "../leaveGuard";
import { Empty, send, StaffContext, useT } from "./ui";

export type ShellStaff = { name: string; email: string; role: Role };

/* Diwan's look follows the redesign mock-up (work-in-progress-dashboard-diwan.html, 13 Dec 2026): a white page under a
   white sidebar with thin Silver lines, Dark words, and purple only for what is chosen. The sidebar is one flat list
   (html:1190), the top bar has the trail, search, help, the bell and «إعلان جديد» (html:1191). */
/** The sign-in page's paper (app/diwan/login): a warm off-white. The console itself is white, as the mock-up. */
export const PAPER = "bg-page";

/** Diwan's frame: the sidebar (only the pages this role may open), the top bar and the page. */
export function DiwanShell({ staff, children }: { staff: ShellStaff; children: React.ReactNode }) {
  const t = useT();
  const path = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const items = DIWAN_NAV.filter((i) => can(staff, i.perm));
  const active = (href: string) => (href === "/diwan" ? path === "/diwan" : path === href || path.startsWith(href + "/"));
  /* the red numbers: what is new to this staff member on each page since they last opened it (components/diwan/badges.tsx) */
  const { counts, seen } = useBadges(path, items);
  const newWords = useNewWords();
  const allNew = items.reduce((sum, i) => sum + ((i.badge && counts[i.badge]) || 0), 0);
  /* the phone menu closes with Escape, and on any page change */
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  useEffect(() => setOpen(false), [path]);
  /* the tab's title in the staff's language: the page's name (the menu's own words), then « · Diwan» / « · ديوان» (the
     owner's Diwan logo spec, 18 Dec 2026); Overview, and pages that are not in the menu, keep Diwan's own line
     (usePageTitle puts it back when Next's fixed metadata title lands after it) */
  const here = navItemFor(path);
  const pageName = here && here.href !== "/diwan" ? here : undefined;
  usePageTitle(pageName ? t(`${pageName.en} · Diwan`, `${pageName.ar} · ديوان`) : t("Bastah staff · Diwan", "فريق بسطة · ديوان"));

  const signOut = async () => {
    const r = await send("/api/diwan/auth/logout", "POST");
    /* still signed in on this computer: said, never shown the sign-in page as if it worked (401: signed out already) */
    if (!r.ok && r.status !== 401) return void tell({ title: t("You are still signed in. Check the connection and try again.", "ما زلت مسجّل الدخول. تحقّق من الاتصال وحاول مجددًا.") });
    forgetDrafts();
    releaseLeave();
    window.location.href = "/diwan/login";
  };

  /* The fold button makes the sidebar slim (icons only), to give the page more room. Every visit starts with it open (the
     mock-up, sidebar-fold.js: nothing is remembered); it slides only when someone asks for it. */
  const [rail, setRail] = useState(false);
  const railWord = rail ? t("Open the sidebar", "افتح القائمة") : t("Fold the sidebar", "اطوِ القائمة");

  const groups = (Object.keys(NAV_GROUPS) as NavGroup[]).filter((g) => items.some((i) => i.group === g));

  /* a page in the menu: its two-tone icon and name; the chosen one on the Lavender wash with a thin Lavender bar on the
     sidebar's edge (html:59-60). Slim: the icon only, the name in the tooltip and for screen readers, the red number as a
     dot-sized badge on the icon's corner. */
  const link = (i: (typeof items)[number], slim = false) => {
    const on = active(i.href);
    const n = (i.badge && counts[i.badge]) || 0;
    const label = t(i.en, i.ar);
    const slimLabel = n ? t(`${label}, ${newWords(n)}`, `${label}، ${newWords(n)}`) : label;
    return (
      <Link
        key={i.href}
        href={i.href}
        /* opening the page you are already on (its list) clears its number too */
        onClick={() => i.badge && path === i.href && seen(i.badge)}
        aria-current={on ? "page" : undefined}
        aria-label={slim ? slimLabel : undefined}
        title={slim ? slimLabel : undefined}
        className={`relative flex w-full items-center gap-2.5 rounded-[10px] py-2 text-[14px] transition-colors duration-[250ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          slim ? "justify-center px-0" : "px-2.5"
        } ${
          on
            ? "bg-dk-tint font-semibold text-dk-brand-ink before:absolute before:-start-3.5 before:bottom-2 before:top-2 before:w-[3px] before:rounded-[3px] before:bg-brand before:content-['']"
            : "text-dk-ink-2 hover:bg-dk-soft"
        }`}
      >
        <DkIcon name={i.icon} size={20} />
        {!slim && <span className="min-w-0 flex-1 truncate">{label}</span>}
        <NewBadge n={n} corner={slim} quiet={slim} />
      </Link>
    );
  };

  /* The menu: Overview alone at the top, then every section always open under its small grey name (html:55, 1190). Slim:
     the section names go and only the icons stay. */
  const nav = (slim: boolean) => (
    <nav className="flex flex-col gap-[3px]" aria-label={t("Diwan menu", "قائمة الديوان")}>
      {items.filter((i) => !i.group).map((i) => link(i, slim))}
      {groups.map((g) => (
        <div key={g} role="group" aria-label={t(NAV_GROUPS[g].en, NAV_GROUPS[g].ar)} className="flex flex-col gap-[3px]">
          {slim ? (
            <span aria-hidden className="mx-2 mb-1 mt-2.5 h-px bg-dk-line" />
          ) : (
            <p className="px-2.5 pb-1 pt-3 text-[11px] tracking-[.02em] text-dk-muted">{t(NAV_GROUPS[g].en, NAV_GROUPS[g].ar)}</p>
          )}
          {items.filter((i) => i.group === g).map((i) => link(i, slim))}
        </div>
      ))}
    </nav>
  );

  /* the brand at the top of the sidebar, a link to Overview: Diwan's logo (the owner's files, public/diwan/svg, drawn as
     they are: never retyped, recoloured or mirrored, so dir="rtl" can't reorder it). Open: the one-line lockup, 40px high,
     for the white sidebar; slim: the symbol alone, 32px high. The picture's words are its name, read once; the space under
     it keeps the logo's clear margin (half the symbol's height) from the menu. */
  const brand = (slim: boolean) => (
    <Link
      href="/diwan"
      className={`flex shrink-0 items-center rounded-[10px] pb-[18px] pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${slim ? "justify-center px-0" : "px-2"}`}
    >
      {slim ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/diwan/svg/diwan-symbol.svg" alt="ديوان Diwan" width={34} height={32} draggable={false} className="block h-8 w-auto max-w-none select-none" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/diwan/svg/diwan-lockup-horizontal.svg" alt="ديوان Diwan" width={192} height={40} draggable={false} className="block h-10 w-auto max-w-none select-none" />
      )}
    </Link>
  );

  /* the sidebar's foot (html:1190 .side-foot): who is signed in, a round initial, the name and the email (no role: Diwan
     has no roles, the owner's decision of 19 Nov), and the way out; under a line, the fold button (sidebar-fold.js) */
  const foot = (slim: boolean, fold: boolean) => (
    <div className="mt-auto pt-3">
      <div className={`flex items-center gap-2.5 border-t border-dk-line pt-3 text-[13px] ${slim ? "flex-col" : ""}`}>
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-dk-soft font-bold">
          {(staff.name || staff.email || "?").trim().charAt(0).toUpperCase()}
        </span>
        {!slim && (
          <div className="min-w-0 flex-1">
            <b className="block truncate font-semibold">{staff.name}</b>
            <span dir="ltr" className="block truncate text-[12px] text-dk-muted rtl:text-end">{staff.email}</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => leaveFirst(signOut)}
          aria-label={t("Sign out", "خروج")}
          title={t("Sign out", "خروج")}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-dk-muted transition-colors hover:bg-dk-soft hover:text-dk-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <DkIcon name="power" size={18} plain />
        </button>
      </div>
      {fold && (
        <div className={`mt-2 flex border-t border-dk-line pt-2.5 ${slim ? "justify-center" : "justify-end"}`}>
          <button
            type="button"
            onClick={() => setRail((r) => !r)}
            aria-label={railWord}
            title={railWord}
            aria-expanded={!rail}
            aria-controls="diwan-sidebar"
            className="grid h-8 w-8 place-items-center rounded-[9px] border border-transparent text-dk-muted transition-colors hover:bg-dk-soft hover:text-dk-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {/* a panel with its edge on the sidebar's side; it turns round when the sidebar is slim (mirrored in Arabic) */}
            <svg viewBox="0 0 24 24" className={`h-5 w-5 transition-transform duration-[350ms] [transition-timing-function:var(--dk-spring)] ${rail ? "ltr:scale-x-100 rtl:-scale-x-100" : "ltr:-scale-x-100"}`} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <path d="M15 3v18" />
              <path d="m10 9-3 3 3 3" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <StaffContext.Provider value={staff}>
      {/* .diwan-frame (app/globals.css) turns the words Dark and the fonts to the mock-up's (Plex text, Readex titles) */}
      <div className="diwan-frame flex min-h-screen bg-white text-fg">
        {/* the sidebar: as tall as the window, it stays put while the page scrolls and scrolls on its own */}
        <aside
          id="diwan-sidebar"
          className={`sticky top-0 hidden h-screen shrink-0 flex-col overflow-y-auto overflow-x-hidden border-e border-dk-line bg-white py-[18px] transition-[width] duration-[350ms] [transition-timing-function:var(--dk-ease)] motion-reduce:transition-none lg:flex ${
            rail ? "w-[76px] px-3" : "w-[268px] px-3.5"
          }`}
        >
          {brand(rail)}
          {nav(rail)}
          {foot(rail, true)}
        </aside>
        {open && (
          <div className="fixed inset-0 z-50 bg-fg/40 lg:hidden" onClick={() => setOpen(false)}>
            <aside id="diwan-menu" className="flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto bg-white px-3.5 py-[18px] shadow-xl" onClick={(e) => e.stopPropagation()}>
              {brand(false)}
              {nav(false)}
              {foot(false, false)}
            </aside>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <TopBar
            pageName={here ? t(here.en, here.ar) : ""}
            menuButton={
              /* on a narrow screen the menu is behind this button: while it is closed, it carries the red number of
                 everything new */
              <button
                className="relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border border-dk-line bg-white text-dk-ink lg:hidden"
                onClick={() => setOpen((v) => !v)}
                aria-label={allNew && !open ? t(`Menu, ${newWords(allNew)}`, `القائمة، ${newWords(allNew)}`) : t("Menu", "القائمة")}
                aria-expanded={open}
                aria-controls="diwan-menu"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                {!open && <NewBadge n={allNew} corner quiet />}
              </button>
            }
            news={items.filter((i) => i.badge && counts[i.badge]).map((i) => ({ href: i.href, label: t(i.en, i.ar), n: counts[i.badge!] ?? 0, icon: i.icon }))}
            canAnnounce={items.some((i) => i.href === "/diwan/announcements")}
          />
          {/* the page, keyed by its address so its blocks rise in again on every page (.diwan-page, app/globals.css) */}
          <main key={path} className="diwan-page min-w-0 max-w-[1280px] px-4 pb-[60px] pt-[26px] sm:px-7">
            {children}
          </main>
          {/* the text typed before the session ended, put back after signing in again */}
          <DraftsBack page={path} />
        </div>
        {/* the thin purple-grey scrollbars of the page and of every box that scrolls up and down (gradient-scroll.js) */}
        <DashScrollbars />
      </div>
    </StaffContext.Provider>
  );
}

type News = { href: string; label: string; n: number; icon: import("../dash/Icon").DkIconName };

/* The top bar (html:75-90, 1191): the trail «ديوان / <page>», the search pill with «Ctrl K», help, the bell (a red dot
   when something is new, and it rings when the pointer comes over it) and «إعلان جديد». The language button stays at
   the end (the mock-up has its own review bar for that). */
function TopBar({ pageName, menuButton, news, canAnnounce }: { pageName: string; menuButton: React.ReactNode; news: News[]; canAnnounce: boolean }) {
  const t = useT();
  const [pop, setPop] = useState<"help" | "bell" | null>(null);
  const box = useRef<HTMLDivElement>(null);
  /* a panel closes on a click elsewhere or Escape */
  useEffect(() => {
    if (!pop) return;
    const out = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setPop(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPop(null);
    document.addEventListener("mousedown", out);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", out);
      window.removeEventListener("keydown", esc);
    };
  }, [pop]);
  const total = news.reduce((s, x) => s + x.n, 0);
  const ibtn =
    "relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border border-dk-line bg-white transition-transform duration-200 hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
  const panel = "absolute end-0 top-[calc(100%+8px)] z-50 w-[300px] rounded-[18px] border border-dk-line bg-white p-3 text-[13px] shadow-[var(--dk-shadow-lg)] animate-[dk-pop_.3s_var(--dk-spring)_both] motion-reduce:animate-none";
  return (
    <header data-dash-header className="sticky top-0 z-40 flex items-center gap-3 border-b border-dk-line bg-white/[.86] px-4 py-3 backdrop-blur-[14px] sm:px-7">
      {menuButton}
      <div className="flex items-center gap-1.5 whitespace-nowrap text-[13px] text-dk-muted max-sm:hidden">
        {t("Diwan", "ديوان")} <span aria-hidden>/</span> <b className="font-semibold text-dk-ink">{pageName}</b>
      </div>
      <TopSearch />
      <div ref={box} className="relative flex items-center gap-3">
        <button type="button" className={`${ibtn} max-sm:hidden`} aria-label={t("Help", "مساعدة")} aria-expanded={pop === "help"} onClick={() => setPop((p) => (p === "help" ? null : "help"))}>
          <DkIcon name="help" size={20} />
        </button>
        <button
          type="button"
          id="diwan-bell"
          className={`${ibtn} group`}
          aria-label={total ? t(`What's new, ${total}`, `الجديد، ${total}`) : t("What's new", "الجديد")}
          aria-expanded={pop === "bell"}
          onClick={() => setPop((p) => (p === "bell" ? null : "bell"))}
        >
          <span className="diwan-bell-ic block">
            <DkIcon name="bell" size={20} />
          </span>
          {total > 0 && <span aria-hidden className="absolute end-[7px] top-1.5 h-2 w-2 rounded-full border-2 border-white bg-dk-bad" />}
        </button>
        {pop === "help" && (
          <div className={panel} role="dialog" aria-label={t("Help", "مساعدة")}>
            <p className="font-display font-semibold">{t("Getting around Diwan", "التنقل في الديوان")}</p>
            <ul className="mt-2 space-y-1.5 text-dk-muted">
              <li>
                <kbd className="rounded-md border border-dk-line px-1.5 text-[11px]">Ctrl K</kbd> {t("search a store or ticket.", "ابحث عن متجر أو تذكرة.")}
              </li>
              <li>{t("A red number in the menu: what is new since you last opened that page.", "الرقم الأحمر في القائمة: الجديد منذ آخر مرة فتحت الصفحة.")}</li>
              <li>{t("Every change is written in the Staff log.", "كل تغيير يُكتب في سجل الفريق.")}</li>
            </ul>
          </div>
        )}
        {pop === "bell" && (
          <div className={panel} role="dialog" aria-label={t("What's new", "الجديد")}>
            <p className="mb-1.5 font-display font-semibold">{t("What's new", "الجديد")}</p>
            {news.length ? (
              <ul>
                {news.map((x) => (
                  <li key={x.href}>
                    <Link href={x.href} onClick={() => setPop(null)} className="flex items-center gap-2.5 rounded-[10px] px-2 py-2 transition-colors duration-200 hover:bg-dk-hover">
                      <DkIcon name={x.icon} size={20} />
                      <span className="flex-1">{x.label}</span>
                      <span className="rounded-full bg-dk-bad px-1.5 text-[11px] font-semibold text-white">{x.n}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title={t("Nothing new.", "لا جديد.")} compact />
            )}
          </div>
        )}
        {canAnnounce && (
          <Link href="/diwan/announcements?new=1" className="dk-btn dk-btn--ghost max-md:hidden">
            {t("New announcement", "إعلان جديد")}
          </Link>
        )}
        <LangSwitch iconOnly />
      </div>
    </header>
  );
}

/* The search pill (html:1191, 1651-1677): «ابحث عن متجر أو تذكرة…» with «Ctrl K». Typing offers the menu's pages that
   match, a ticket by its number, and a search of the stores and of the tickets; Enter takes the first. It widens while
   in use. */
function TopSearch() {
  const t = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [on, setOn] = useState(false);
  const [pick, setPick] = useState(0);
  /* Ctrl K (⌘K on a Mac) from anywhere in Diwan */
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const text = q.trim();
  const num = /^#?\s*(\d{1,12})$/.exec(latin(text))?.[1];
  const results: { href: string; label: string; icon: import("../dash/Icon").DkIconName }[] = text
    ? [
        ...(num ? [{ href: `/diwan/tickets/${num}`, label: t(`Open ticket #${num}`, `افتح التذكرة #${num}`), icon: "chat" as const }] : []),
        ...DIWAN_NAV.filter((i) => searchMatches([i.en, i.ar], text)).map((i) => ({ href: i.href, label: t(i.en, i.ar), icon: i.icon })),
        { href: `/diwan/shops?q=${encodeURIComponent(text)}`, label: t(`Stores matching “${text}”`, `المتاجر: «${text}»`), icon: "store" as const },
        { href: `/diwan/tickets?q=${encodeURIComponent(text)}&status=`, label: t(`Tickets matching “${text}”`, `التذاكر: «${text}»`), icon: "chat" as const },
      ].slice(0, 7)
    : [];
  const go = (href: string) => {
    setQ("");
    setOn(false);
    input.current?.blur();
    /* asked first when a form of the page holds changes that are not saved (leaveGuard.ts) */
    leaveFirst(() => router.push(href));
  };
  return (
    <div className={`relative ms-auto min-w-0 transition-[width] duration-300 [transition-timing-function:var(--dk-ease)] max-sm:w-auto max-sm:flex-1 ${on || q ? "w-[min(420px,40vw)]" : "w-[260px]"}`}>
      <div className={`flex h-10 items-center gap-2.5 rounded-full border bg-white px-3.5 transition-[border-color,box-shadow] ${on ? "border-primary shadow-[0_0_0_3px_rgb(var(--brand)/.18)]" : "border-control hover:border-dk-muted"}`}>
        <DkIcon name="search" size={20} />
        <input
          ref={input}
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPick(0);
          }}
          onFocus={() => setOn(true)}
          onBlur={() => setTimeout(() => setOn(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setPick((p) => Math.min(results.length - 1, p + 1));
            else if (e.key === "ArrowUp") setPick((p) => Math.max(0, p - 1));
            else if (e.key === "Enter" && results[pick]) go(results[pick].href);
            else if (e.key === "Escape") input.current?.blur();
            else return;
            e.preventDefault();
          }}
          role="combobox"
          aria-expanded={on && results.length > 0}
          aria-controls="diwan-search-results"
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder={t("Search a store or ticket…", "ابحث عن متجر أو تذكرة…")}
          aria-label={t("Search", "بحث")}
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-[14px] text-dk-ink outline-none placeholder:text-dk-muted [&::-webkit-search-cancel-button]:hidden"
        />
        {!on && !q && <kbd className="rounded-md border border-dk-line px-1.5 font-body text-[11px] text-dk-muted max-sm:hidden">Ctrl K</kbd>}
      </div>
      {on && results.length > 0 && (
        <ul id="diwan-search-results" role="listbox" className="absolute inset-x-0 top-[calc(100%+6px)] z-50 rounded-[18px] border border-dk-line bg-white p-1.5 text-[13px] shadow-[var(--dk-shadow-lg)]">
          {results.map((r, i) => (
            <li key={r.href} role="option" aria-selected={i === pick}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => go(r.href)}
                onMouseEnter={() => setPick(i)}
                className={`flex w-full items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-start transition-colors duration-200 ${i === pick ? "bg-dk-hover" : ""}`}
              >
                <DkIcon name={r.icon} size={20} />
                <span className="min-w-0 flex-1 truncate">{r.label}</span>
                {i === pick && <span className="text-[11px] text-dk-muted">{t("Go ↵", "اذهب ↵")}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
