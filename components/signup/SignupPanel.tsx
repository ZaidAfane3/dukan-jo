"use client";

import { useEffect, useRef } from "react";
import { usePrefs } from "@/components/Prefs";
import { PANEL_HTML, PANEL_WORDS } from "./panelHtml";

/* The dark panel beside the sign-up form (the redesign, owner 5-6 Dec 2026): three short pages that take turns, the same
   as the approved mock-up (Desktop/Websites/Dukkan-Dashboard-Redesign/signup.html):
   1. a race to a first order: the orb drives past four steps to the shop;
   2. payments: today's sales count up as each order drops in;
   3. shipping: a truck follows a real route on a map of Amman (OpenStreetMap, with its credit) through four steps.
   It is a picture only (aria-hidden): nothing in it can be pressed except the story bars that pick a page.
   Its markup comes from panelHtml.ts, its look from public/signup/auth.css (every rule inside .aup or an .au__ class)
   and its movement from public/signup/panel.js. A language switch draws it again in the new language on the same page,
   while Prefs.tsx slides the old one out and the new one in ([data-lang-slide]). Below 1024 px it isn't shown. */

declare global {
  interface Window {
    __auPanel?: (panel: HTMLElement, words: unknown, o: { start?: number; still?: boolean }) => () => void;
    __auSlide?: number;
  }
}

const SCRIPT = "/signup/panel.js?v=1";
let loading: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.__auPanel) return Promise.resolve();
  if (!loading) {
    loading = new Promise((done, fail) => {
      const s = document.createElement("script");
      s.src = SCRIPT;
      s.async = true;
      s.onload = () => done();
      s.onerror = () => {
        loading = null;
        fail(new Error("signup panel script"));
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}

export function SignupPanel() {
  const { lang } = usePrefs();
  const box = useRef<HTMLElement>(null);
  /* the language it was first drawn in: drawn again in another one, it goes on from the same page without replaying
     that page's entrance (the switch slides the panel in) */
  const first = useRef(lang);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let stop: (() => void) | undefined;
    let alive = true;
    const again = lang !== first.current;
    loadScript()
      .then(() => {
        if (!alive || !el.isConnected || !window.__auPanel) return;
        stop = window.__auPanel(el, PANEL_WORDS[lang], again ? { start: window.__auSlide ?? 0, still: true } : {});
      })
      .catch(() => {
        /* the panel still shows its first page, only without movement */
      });
    return () => {
      alive = false;
      stop?.();
    };
  }, [lang]);

  return (
    <div className="aup">
      {/* React keeps one copy of a stylesheet with a precedence */}
      <link rel="stylesheet" href="/signup/auth.css?v=1" precedence="default" />
      <aside key={lang} ref={box} data-lang-slide aria-hidden className="au__panel" dangerouslySetInnerHTML={{ __html: PANEL_HTML[lang] }} />
    </div>
  );
}
