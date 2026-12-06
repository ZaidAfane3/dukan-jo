"use client";

import { useEffect, useMemo, useRef } from "react";
import { onServer } from "@/components/merchantApi";
import { usePrefs } from "@/components/Prefs";
import { LANDING_HTML } from "./landingHtml";

/* Dukkan's landing page (the redesign, owner 6 Dec 2026): the same page as the approved static site, drawn from its own
   markup (landingHtml.ts) with its own styles (public/landing/landing.css, every rule kept inside .lp so the rest of the
   app looks as before) and woken up by public/landing/landing.js (header menus, the phone sheet, the reveals and the
   live cards). What it shares with the rest of the app:
   - language: the app's own (Prefs.tsx setLang, the same glide of the header and fade of the page); the address follows
     it, / in Arabic and /en in English;
   - dark mode: the app's own switch and key (seen-theme, html[data-theme]);
   - the support address from Diwan's platform settings ({{EMAIL}} in the markup);
   - a signed-in merchant's "start" and "log in" links go to their dashboard.
   A language switch draws the page again (key), and landing.js wakes the new drawing up. */

declare global {
  interface Window {
    __lpBoot?: (o: { signedIn: boolean }) => void;
    __lpTheme?: () => void;
    __lpLang?: (l: "ar" | "en") => void;
  }
}

const SCRIPT = "/landing/landing.js?v=1";
let loading: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.__lpBoot) return Promise.resolve();
  if (!loading) {
    loading = new Promise((done, fail) => {
      const s = document.createElement("script");
      s.src = SCRIPT;
      s.async = true;
      s.onload = () => done();
      s.onerror = () => {
        loading = null;
        fail(new Error("landing script"));
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}

export function Landing({ email }: { email: string }) {
  const { lang, setLang, toggleTheme } = usePrefs();
  const html = useMemo(() => LANDING_HTML[lang].replaceAll("{{EMAIL}}", email), [lang, email]);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.__lpTheme = toggleTheme;
    window.__lpLang = (l) => {
      setLang(l);
      /* the address says the language too, so a reload or a shared link opens the same page */
      try {
        window.history.replaceState(null, "", l === "en" ? "/en" : "/");
      } catch {}
    };
    return () => {
      delete window.__lpTheme;
      delete window.__lpLang;
    };
  }, [setLang, toggleTheme]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let alive = true;
    loadScript()
      .then(() => {
        /* once per drawing, also when React runs this twice in development */
        if (!alive || !el.isConnected || el.dataset.booted) return;
        el.dataset.booted = "1";
        window.__lpBoot?.({ signedIn: onServer() });
      })
      .catch(() => {
        /* the page still reads and every link works without its script */
      });
    return () => {
      alive = false;
    };
  }, [lang]);

  return (
    <>
      {/* React keeps one copy of a stylesheet with a precedence; every rule in it is inside .lp */}
      <link rel="stylesheet" href="/landing/landing.css?v=1" precedence="default" />
      <div key={lang} ref={box} className="lp is-home" dangerouslySetInnerHTML={{ __html: html }} />
    </>
  );
}
