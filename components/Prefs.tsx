"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type { Lang } from "./content";
import { UP } from "./loadFailKeys";
export type { Lang };
type Theme = "light" | "dark";

/* The landing page's first words, kept as `t` for any page that still reads it. The landing page itself no longer reads
   them from here: its words come from components/siteContent.ts (through useSiteContent.ts). */
const en = {
    solutions: "Solutions",
    industries: "Industries",
    resources: "Resources",
    themes: "Themes",
    login: "Log in",
    start: "Start free",
    h1a: "Commerce, made ",
    h1b: "simple",
    h1c: " and smart.",
    sub: "Build your store in minutes and connect payments, shipping, inventory and marketing in one place. Your success shouldn't need complexity.",
    cta1: "Create your store for free",
    cta2: "Try the demo",
    note: "Built for merchants in Jordan.",
    industriesTitle: "Launch in any industry",
};

const ar: typeof en = {
    solutions: "الحلول",
    industries: "القطاعات",
    resources: "الموارد",
    themes: "الثيمات",
    login: "تسجيل دخول",
    start: "ابدأ مجانًا",
    h1a: "التِّجارة، بشكلٍ ",
    h1b: "بسيطٍ",
    h1c: " وذكيٍّ.",
    sub: "أنشئ متجرك الإلكتروني في دقائق، واربط المدفوعات والشحن والمخزون والتسويق في مكانٍ واحد. نجاحك لا يحتاج إلى تعقيد.",
    cta1: "أنشئ متجرك مجانًا",
    cta2: "تجربة المنصة",
    note: "مُصمّم للتجّار في الأردن.",
    industriesTitle: "انطلق بتجارتك مهما كان قطاعك",
};

export type Copy = typeof en;

export const dict: Record<Lang, Copy> = { en, ar };

/* circleFrom: the button the new colours spread out from (the circle); spotFrom: the button pressed, with the usual fade,
   so a quick second press on it is still caught while the page is switching */
type ThemeSwitch = { circleFrom?: HTMLElement | null; spotFrom?: HTMLElement | null };

type Ctx = {
  lang: Lang;
  theme: Theme;
  /** quiet: shows the page in a language without keeping it as the visitor's choice (no saving, no animation), for a
      page that opens in a language of its own, e.g. the language of the email a link came from (app/unsubscribe/dukkan).
      firstChoice (with quiet): a visitor who never chose a language keeps this one as his choice (the English home page
      at /en: its links to sign-up, the legal pages and the rest of the site then open in English, not the first visit's
      Arabic); a choice he made stays */
  setLang: (l: Lang, o?: { quiet?: boolean; firstChoice?: boolean }) => void;
  /** circleFrom: the new colours spread as a circle from this button (the sign-up page) instead of the usual fade. It can
      also be given straight to onClick (the click it then gets changes nothing). */
  toggleTheme: (o?: ThemeSwitch | React.SyntheticEvent) => void;
  t: Copy;
};

const PrefsContext = createContext<Ctx & { ready: boolean } | null>(null);

/* The language of a page with a language of its own in its address (/en, components/PageLang.tsx). PrefsProvider sits in
   app/layout.tsx, which is the same for every address and can't know it, so the page passes it down here. Until
   PrefsProvider has read the address in the browser, that page's part is drawn in it: the server's HTML of /en is English
   (crawlers that run no scripts read English there), and the browser's first drawing matches it. */
export const PageLangContext = createContext<Lang | null>(null);

export function usePrefs(): Ctx {
  const ctx = useContext(PrefsContext);
  const pageLang = useContext(PageLangContext);
  if (!ctx) throw new Error("usePrefs must be used inside <PrefsProvider>");
  /* once ready, the visitor's language wins (it is the page's own language then, unless he switched on this page) */
  if (pageLang && !ctx.ready) return { ...ctx, lang: pageLang, t: dict[pageLang] };
  return ctx;
}

function safeGet(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable, preference just won't persist */
  }
}

/* The language in a cookie too, so the server knows it when someone signs in, and the emails sent to them later are in it
   (server/lang.ts) */
function langCookie(l: Lang) {
  try {
    document.cookie = `seen-lang=${l}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
  } catch {
    /* cookies blocked: their emails stay in both languages */
  }
}

/* A switch is saved on the signed-in account and Diwan staff member right away (app/api/prefs/lang); nobody signed in:
   nothing is saved, and the cookie is read at the next sign-in */
function saveLang(l: Lang) {
  fetch("/api/prefs/lang", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lang: l }), keepalive: true }).catch(() => {});
}

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  /* a first visit is Arabic and light; a saved choice wins (app/layout.tsx applies it before the first paint) */
  const [lang, setLangState] = useState<Lang>("ar");
  const [theme, setTheme] = useState<Theme>("light");
  /* false on the server and in the browser's first drawing, until the saved choice and the address have been read below */
  const [ready, setReady] = useState(false);

  /* the language a page showed quietly (setLang's quiet): never written into the cookie, as it isn't the visitor's choice */
  const quietLang = useRef<Lang | null>(null);

  /* Runs before paint so a saved English page never flashes Arabic first. The English text is drawn before the browser
     paints again, so the page hidden by app/layout.tsx is shown here, already switched. */
  useIsoLayoutEffect(() => {
    const savedLang = safeGet("seen-lang");
    /* an address in a language of its own (/en, components/PageLang.tsx) opens in it, quietly: the saved choice stays */
    const p = location.pathname;
    if (p === "/en" || p.startsWith("/en/")) {
      /* a visitor who never chose a language keeps English as his choice (see setLang's firstChoice) */
      if (savedLang !== "ar" && savedLang !== "en") {
        safeSet("seen-lang", "en");
        quietLang.current = null;
      } else quietLang.current = "en";
      setLangState("en");
    } else if (/[?&]lang=(ar|en)/.test(location.search)) {
      /* ?lang=ar or ?lang=en (the language link opened in a new tab, components/Nav.tsx): shown in it quietly, the saved
         choice stays */
      const asked = /[?&]lang=(ar|en)/.exec(location.search)![1] as Lang;
      quietLang.current = asked;
      setLangState(asked);
    } else if (savedLang === "ar" || savedLang === "en") setLangState(savedLang);
    setTheme(safeGet("seen-theme") === "dark" ? "dark" : "light");
    setReady(true);
    delete document.documentElement.dataset.boot;
    /* the page's code is running: a file that fails from now on is left to the pages' error pages (components/loadFailScript.ts) */
    (window as unknown as Record<string, unknown>)[UP] = true;
  }, []);

  /* Not before the language has been read: the first drawing's "ar" is only a starting value, and writing it into the
     cookie on /en replaced the English a visitor chose before (emails then came in Arabic). app/layout.tsx has set the
     page's language and direction for the first paint. */
  useEffect(() => {
    if (!ready) return;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    if (quietLang.current !== lang) langCookie(lang);
  }, [lang, ready]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const switching = useRef(false);
  /* presses of a language switch made while the page is still moving from the last one: each asks for the other
     language, so once the move ends an odd number of them switches once more (a quick double press comes back) */
  const morePresses = useRef(0);

  /* Switch language like Salla. The top bar items glide to the middle and
     bunch up while the page text fades out. The language changes behind the
     scenes, the bar spreads out toward the new reading side, and the text
     then settles in block by block, top to bottom, so it never pops in all
     at once. */
  const setLang = useCallback((l: Lang, o?: { quiet?: boolean; firstChoice?: boolean }) => {
    if (switching.current) {
      if (!o?.quiet) morePresses.current += 1;
      return;
    }
    if (o?.quiet) {
      const chose = safeGet("seen-lang");
      if (o.firstChoice && chose !== "ar" && chose !== "en") {
        safeSet("seen-lang", l);
        quietLang.current = null;
      } else quietLang.current = l;
      document.documentElement.lang = l;
      document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
      setLangState(l);
      return;
    }
    quietLang.current = null;
    safeSet("seen-lang", l);
    langCookie(l);
    saveLang(l);

    const apply = () => {
      document.documentElement.lang = l;
      document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
      flushSync(() => setLangState(l));
    };

    /* Only items inside a header take part (not the footer logo). */
    let items = Array.from(document.querySelectorAll<HTMLElement>("header [data-nav-item]"));
    let content = Array.from(document.querySelectorAll<HTMLElement>("[data-lang-fade]"));
    /* Sidebar entries fade and slide in one after another instead of gathering. */
    let side = Array.from(document.querySelectorAll<HTMLElement>("aside [data-side-item]"));
    /* A block that changes sides with the language (the sign-up page's dark panel) slides out past its own edge, and the
       new one slides in from its edge; one that isn't shown (a phone) takes no part */
    const slides = () => Array.from(document.querySelectorAll<HTMLElement>("[data-lang-slide]")).filter((el) => el.getBoundingClientRect().width > 0);
    const outward = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return (r.left + r.width / 2 < window.innerWidth / 2 ? -1 : 1) * 60;
    };
    const slideOut = slides();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || items.length === 0 || typeof items[0].animate !== "function") {
      apply();
      return;
    }

    switching.current = true;
    const centerX = window.innerWidth / 2;
    const offsetToCenter = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return centerX - (r.left + r.width / 2);
    };

    const outs = items.map((el) =>
      el.animate(
        [
          { transform: "translateX(0) scale(1)", opacity: 1 },
          /* Gone before the items pile up on top of each other */
          { opacity: 0, offset: 0.6 },
          { transform: `translateX(${offsetToCenter(el)}px) scale(0.85)`, opacity: 0 },
        ],
        { duration: 360, easing: "cubic-bezier(0.55, 0, 0.9, 0.4)", fill: "forwards" },
      ),
    );

    const textOut = [...content, ...side].map((el) =>
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: "ease-in", fill: "forwards" }),
    );
    slideOut.forEach((el) =>
      textOut.push(
        el.animate(
          [
            { transform: "none", opacity: 1 },
            { transform: `translateX(${outward(el)}px) scale(.97)`, opacity: 0 },
          ],
          { duration: 360, easing: "cubic-bezier(0.55, 0, 0.9, 0.4)", fill: "forwards" },
        ),
      ),
    );

    Promise.all([...outs, ...textOut].map((a) => a.finished.catch(() => undefined))).then(() => {
      /* Hide everything while the page re-renders in the new language. */
      items.forEach((el) => (el.style.opacity = "0"));
      content.forEach((el) => (el.style.opacity = "0"));
      side.forEach((el) => (el.style.opacity = "0"));
      slideOut.forEach((el) => (el.style.opacity = "0"));
      outs.forEach((a) => a.cancel());
      textOut.forEach((a) => a.cancel());
      apply();
      /* a sliding block drawn again in the new language stays hidden until it slides in */
      slides().forEach((el) => (el.style.opacity = "0"));

      /* If the page was rebuilt for the new language (as in the tour), these are new elements: take them and hide them too */
      if (items.some((el) => !el.isConnected)) {
        items = Array.from(document.querySelectorAll<HTMLElement>("header [data-nav-item]"));
        content = Array.from(document.querySelectorAll<HTMLElement>("[data-lang-fade]"));
        side = Array.from(document.querySelectorAll<HTMLElement>("aside [data-side-item]"));
        [...items, ...content, ...side].forEach((el) => (el.style.opacity = "0"));
      }

      /* Give the browser two frames to lay out and paint the new page, so
         the heavy work finishes before any animation starts. */
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          /* the sliding blocks as drawn in the new language (the old ones may have been replaced) */
          const slideIn = slides();
          const ins = items.map((el) => {
            const from = offsetToCenter(el);
            el.style.opacity = "";
            return el.animate(
              [
                { transform: `translateX(${from}px) scale(0.85)`, opacity: 0 },
                /* Only becomes visible once the items have started to spread apart */
                { opacity: 0, offset: 0.35 },
                { opacity: 1, offset: 0.8 },
                { transform: "translateX(0) scale(1)", opacity: 1 },
              ],
              { duration: 520, easing: "cubic-bezier(0.2, 0.65, 0.3, 1)", fill: "backwards" },
            );
          });

          /* Page text: reveal the blocks in order. Pages made of a few big
             columns reveal what is inside them instead. */
          content.forEach((el) => (el.style.opacity = ""));
          const toward = l === "ar" ? 10 : -10; /* the sidebar sits on the reading-start side */
          side.forEach((el, i) => {
            el.style.opacity = "";
            ins.push(
              el.animate(
                [
                  { opacity: 0, transform: `translateX(${toward}px)` },
                  { opacity: 1, transform: "translateX(0)" },
                ],
                { duration: 420, delay: 80 + i * 45, easing: "cubic-bezier(0.2, 0.65, 0.3, 1)", fill: "backwards" },
              ),
            );
          });
          slideOut.forEach((el) => (el.style.opacity = ""));
          slideIn.forEach((el) => {
            el.style.opacity = "";
            ins.push(
              el.animate(
                [
                  { transform: `translateX(${outward(el)}px) scale(.97)`, opacity: 0 },
                  { transform: "none", opacity: 1 },
                ],
                { duration: 650, delay: 60, easing: "cubic-bezier(0.2, 0.65, 0.3, 1)", fill: "backwards" },
              ),
            );
          });
          let blocks = content.flatMap((el) => Array.from(el.children) as HTMLElement[]);
          if (blocks.length <= 3) {
            blocks = blocks.flatMap((b) => (b.children.length > 1 ? (Array.from(b.children) as HTMLElement[]) : [b]));
          }
          /* Blocks far below the screen don't need to animate. */
          const onScreen = blocks.filter((el) => el.getBoundingClientRect().top < window.innerHeight);
          onScreen.forEach((el, i) => {
            ins.push(
              el.animate(
                [
                  { opacity: 0, transform: "translateY(14px)" },
                  { opacity: 1, transform: "translateY(0)" },
                ],
                { duration: 520, delay: 120 + Math.min(i * 50, 400), easing: "cubic-bezier(0.2, 0.65, 0.3, 1)", fill: "backwards" },
              ),
            );
          });

          Promise.all(ins.map((a) => a.finished.catch(() => undefined))).then(() => {
            switching.current = false;
            const again = morePresses.current % 2 === 1;
            morePresses.current = 0;
            if (again) setLangRef.current?.(document.documentElement.lang === "ar" ? "en" : "ar");
          });
        }),
      );
    });
  }, []);

  const setLangRef = useRef<typeof setLang | null>(null);
  setLangRef.current = setLang;

  /* Switch between light and dark as one smooth fade of the whole page. Many parts of the page have their own colour
     transitions (some short, some long, some none), so letting each one change by itself left the page half light and
     half dark for a moment. While the theme switches, those transitions are turned off (html[data-theme-switching] in
     globals.css): every colour changes at once, and the browser crossfades a picture of the old page into the new one.
     Browsers without that crossfade, and visitors who asked for less motion, get the new colours at once. */
  const themeSwitches = useRef(0);
  /* the colours the latest press asked for, until they are on screen: a second quick press flips from these (the page
     can still show the old ones while the first switch is drawing) */
  const wantTheme = useRef<Theme | null>(null);
  const toggleTheme = useCallback((o?: ThemeSwitch | React.SyntheticEvent) => {
    const root = document.documentElement;
    /* onClick={toggleTheme} hands over the click itself: only a real button asks for the circle */
    const from = o && typeof o === "object" && "circleFrom" in o && o.circleFrom instanceof HTMLElement ? o.circleFrom : null;
    const next: Theme = (wantTheme.current ?? root.dataset.theme) === "dark" ? "light" : "dark";
    wantTheme.current = next;
    safeSet("seen-theme", next);

    const turn = ++themeSwitches.current;
    root.dataset.themeSwitching = "";
    const apply = () => {
      root.dataset.theme = next;
      flushSync(() => setTheme(next));
    };
    /* Only the latest switch puts the transitions back, so pressing twice quickly never leaves them off or on too early */
    const done = () => {
      if (turn === themeSwitches.current) {
        wantTheme.current = null;
        delete root.dataset.themeSwitching;
        delete root.dataset.themeCircle;
      }
    };

    const doc = document as Document & { startViewTransition?: (update: () => void) => { ready: Promise<void>; finished: Promise<void>; skipTransition?: () => void } };
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof doc.startViewTransition === "function" && !reduced) {
      /* the circle: the page in its new colours is uncovered from the middle of the button out to the farthest corner
         (globals.css turns the usual fade off for it) */
      const r = from?.getBoundingClientRect();
      if (r) root.dataset.themeCircle = "";
      else delete root.dataset.themeCircle;
      const vt = doc.startViewTransition(apply);
      /* While the new colours are being uncovered, the browser lays a picture of the page over everything, so a second
         quick press never reaches the button: a press on the button's spot is taken as that second press */
      const spotFrom = o && typeof o === "object" && "spotFrom" in o && o.spotFrom instanceof HTMLElement ? o.spotFrom : null;
      const btn = from ?? spotFrom ?? (o && typeof o === "object" && "currentTarget" in o && o.currentTarget instanceof HTMLElement ? o.currentTarget : null);
      const spot = btn?.getBoundingClientRect();
      const again = (e: PointerEvent) => {
        if (!spot || e.clientX < spot.left || e.clientX > spot.right || e.clientY < spot.top || e.clientY > spot.bottom) return;
        document.removeEventListener("pointerdown", again, true);
        /* on a phone the tap's click can still reach the button once the picture is gone: that click is the same
           press, so it is dropped (else two taps would switch twice) */
        const swallow = (c: MouseEvent) => {
          c.stopPropagation();
          c.preventDefault();
        };
        document.addEventListener("click", swallow, { capture: true, once: true });
        window.setTimeout(() => document.removeEventListener("click", swallow, true), 700);
        /* the second press ends the first switch's picture at once and turns the colours back with no second picture
           (two at once can freeze the page) */
        vt.skipTransition?.();
        const back: Theme = next === "dark" ? "light" : "dark";
        const flip = () => {
          ++themeSwitches.current;
          wantTheme.current = null;
          safeSet("seen-theme", back);
          root.dataset.theme = back;
          setTheme(back);
          delete root.dataset.themeSwitching;
          delete root.dataset.themeCircle;
        };
        vt.finished.then(flip, flip);
      };
      if (spot) {
        document.addEventListener("pointerdown", again, true);
        const off = () => document.removeEventListener("pointerdown", again, true);
        vt.finished.then(off, off);
      }
      if (r) {
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
        vt.ready
          .then(() => {
            root.animate(
              { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
              { duration: 550, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" },
            );
          })
          .catch(() => undefined);
      }
      vt.finished.then(done, done);
      return;
    }
    apply();
    /* The page takes its new colours in the next frame with the transitions still off, and only then are they put back */
    requestAnimationFrame(() => requestAnimationFrame(done));
  }, []);

  return (
    <PrefsContext.Provider value={{ lang, theme, setLang, toggleTheme, t: dict[lang], ready }}>
      {children}
    </PrefsContext.Provider>
  );
}

/* One button: shows the language you will switch to, flips on every press. */
export function LangSwitch({ onDark = false, iconOnly = false }: { onDark?: boolean; iconOnly?: boolean }) {
  const { lang, setLang } = usePrefs();
  const target: Lang = lang === "ar" ? "en" : "ar";

  return (
    <button
      data-nav-item
      onClick={() => setLang(target)}
      /* the name read out holds the letters shown (EN / AR), so a voice command saying what is on screen finds it */
      aria-label={target === "en" ? "Switch language to English (EN)" : "التبديل إلى اللغة العربية (AR)"}
      title={target === "en" ? "English" : "العربية"}
      className={`flex h-9 items-center gap-1.5 rounded-lg border text-xs font-semibold transition ${iconOnly ? "relative w-9 justify-center after:absolute after:-inset-1 after:content-['']" : "px-2.5"} ${onDark ? "border-white/30 text-white hover:bg-white/10" : "border-fg/15 text-fg hover:bg-card"}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" />
      </svg>
      {!iconOnly && (target === "en" ? "EN" : "AR")}
    </button>
  );
}

export function ThemeToggle({ onDark = false, circle = false }: { onDark?: boolean; circle?: boolean }) {
  const { theme, toggleTheme } = usePrefs();
  const dark = theme === "dark";

  return (
    <button
      data-nav-item
      onClick={(e) => toggleTheme(circle ? { circleFrom: e.currentTarget } : { spotFrom: e.currentTarget })}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={`grid h-9 w-9 place-items-center rounded-lg border transition ${onDark ? "border-white/30 text-white hover:bg-white/10" : "border-fg/15 text-fg hover:bg-card"}`}
    >
      {dark ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
        </svg>
      )}
    </button>
  );
}
