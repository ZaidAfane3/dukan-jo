"use client";

import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { syncOnOpen } from "./accounts";
import { merchantPart, notMerchantPage } from "./Boot";
import { isSitePage } from "./safe";
import { carryTour, demoActive, dropCarryFromAddress, endDemo, guideStoreOn, tourLang } from "./demoSandbox";
import { installDemoIfActive, reseedDemo } from "./tourStart";
import { usePrefs, usePrefsReady } from "./Prefs";
import { OtherDeviceScreen } from "./OtherDeviceScreen";
import { OtherTabScreen } from "./OtherTabScreen";
import { SaveNotice } from "./SaveNotice";
import { WelcomeGuide } from "./WelcomeGuide";
import { useGuide } from "./welcomeGuideState";

const words = {
  en: { create: "Create your own store", end: "End the tour" },
  ar: { create: "أنشئ متجرك الخاص", end: "إنهاء التجربة" },
};

/* In the tour every form can be opened and looked at, but never filled in or sent. Text fields are
   switched off (choices stay usable) and say "Fake demo" where they are empty, and a note sits on top of each form.
   It works on the page itself, so it covers every form without changing each page. */
function useFormLock(on: boolean, lang: "en" | "ar") {
  useEffect(() => {
    if (!on) return;
    const text = lang === "ar" ? "تجربة وهمية، لا يمكن التعديل على النصوص" : "Fake demo: texts cannot be edited";
    const note = lang === "ar" ? "تجربة وهمية: النماذج للعرض فقط، ولا يمكن تعبئتها أو إرسالها." : "Fake demo: forms are for viewing only and cannot be filled in or sent.";

    const lockField = (el: HTMLElement) => {
      const f = el as HTMLInputElement;
      if (!f.disabled) f.disabled = true;
      const textual = el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /^(|text|search|tel|email|number|url|password)$/.test(el.type));
      if (textual && !f.value) f.placeholder = text;
      if (el.tagName === "BUTTON") el.title = text;
    };

    const lock = () => {
      /* The sign-up page is where the tour ends, so its form stays usable */
      if (window.location.pathname.startsWith("/signup")) return;
      document.querySelectorAll<HTMLFormElement>("form").forEach((form) => {
        form.dataset.demoLock = "1";
        /* a form marked data-demo-quiet says it itself (a one-row form the note would squeeze into: StoreLink.tsx) */
        if (!form.hasAttribute("data-demo-quiet")) form.setAttribute("data-demo-note", note);
        /* choices (a radio, a tick, a list, a slider) stay usable: they only change what the form shows, such as the
           report's CSV / PDF preview (owner, 19 Dec 2026: "in demo I was just pressing PDF and CSV"); typing and sending
           stay off, so nothing can be filled in or sent */
        form.querySelectorAll<HTMLElement>("input, textarea, button[type=submit]").forEach((el) => {
          if (el instanceof HTMLInputElement && /^(radio|checkbox|range|color)$/.test(el.type)) return;
          lockField(el);
        });
      });
      /* The settings page keeps its fields outside of form tags */
      if (window.location.pathname.startsWith("/settings")) {
        document.querySelectorAll<HTMLElement>("main input, main textarea, main select").forEach(lockField);
      }
    };

    const block = (e: Event) => {
      if ((e.target as HTMLElement).closest?.("form[data-demo-lock]")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    lock();
    const watcher = new MutationObserver(lock);
    watcher.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("submit", block, true);
    return () => {
      watcher.disconnect();
      document.removeEventListener("submit", block, true);
    };
  }, [on, lang]);
}

/* A link of the tour that opens in a new tab (target="_blank", a middle or Ctrl/Cmd/Shift click, "Open in new tab" from
   its menu) and a page's window.open carry the tour there (demoSandbox.ts carryTour): the new tab shows the tour's store,
   its website in the Misk theme, not this browser's own saved store. It works on the page itself, so it covers every
   such link without changing each page. A tab that came in this way drops the code from its address. */
function useCarryTour(on: boolean) {
  useEffect(() => {
    if (!on) return;
    dropCarryFromAddress();
    const mark = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const newTab = a.target === "_blank" || e.type === "contextmenu" || e.button === 1 || e.ctrlKey || e.metaKey || e.shiftKey;
      const href = a.getAttribute("href");
      if (!newTab || !href) return;
      const to = carryTour(href);
      if (to !== href) a.setAttribute("href", to);
    };
    const events = ["mousedown", "auxclick", "click", "contextmenu"] as const;
    events.forEach((n) => document.addEventListener(n, mark, true));
    const open = window.open;
    window.open = function (url?: string | URL, ...rest: [string?, string?]) {
      const to = typeof url === "string" ? carryTour(url) : url instanceof URL ? carryTour(url.href) : url;
      return open.call(window, to, ...rest);
    };
    return () => {
      events.forEach((n) => document.removeEventListener(n, mark, true));
      window.open = open;
    };
  }, [on]);
}

/* (its store behind the welcome guide is not the tour: no bar, and the guide's card already holds the page still) */
function useTour() {
  const { lang } = usePrefs();
  const [on, setOn] = useState(false);
  useEffect(() => setOn(demoActive() && !guideStoreOn()), []);
  return { on, lang, w: words[lang] };
}

/* The bar is near-black. It carries the .dash class (for the dashboard's font weights), and .dash sets the
   text to the page's own colour, which is near-black and wins over the bar's text-white. So the buttons (no label: owner, 20 Dec 2026) and the
   end button say white themselves. */
const create = "rounded-lg bg-brand-light px-3.5 py-1.5 text-xs font-bold text-brand-dark transition hover:bg-brand-pale";
const end = "rounded-lg border border-white/50 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10";

/* a signed-in account: check its session and bring in its store from the server (accounts.ts; once per page load) */
const useSessionCheck = () => useEffect(() => void (notMerchantPage() || syncOnOpen()), []);
/* Drawn before a page of his, so the check starts before the page's own code asks for anything. The part itself comes a
   moment later: Boot.tsx draws it once the page is running. */
function SessionCheck() {
  useSessionCheck();
  return null;
}

/* The merchant's part of every page he opens, drawn by Boot.tsx: his session's check, what no page can say itself, and the
   tour's bar on pages without a dashboard header */
function DemoBoot() {
  const staff = notMerchantPage();
  /* (the tour's data is of an older version, on a page of the website: Boot.tsx can't write it again) */
  if (!staff) installDemoIfActive();
  const { on, lang, w } = useTour();
  const path = usePathname() ?? "";
  /* Bastah's public website (home, privacy, terms, the site pages) is not part of the tour: no tour bar there and its
     forms stay usable; the tour keeps running, so going back to the dashboard carries on with it (owner, 20 Dec 2026:
     "after going into demo then going into home page the bar stays there") */
  const site = isSitePage(path);
  useFormLock(on && !staff && !site, lang);
  useCarryTour(on && !staff);
  useSessionCheck();
  /* In the store designer the bar sits higher, so it does not cover the zoom controls at the bottom of the canvas */
  const inDesigner = path.startsWith("/design");
  if (staff) return null;
  /* a signed-in store: a change the server refused for good is said, on every page (the tour saves nothing) */
  /* ...and when another tab of the account is the active one, the screen that says so (oneTab.ts), or signed out by
     another device, the one that says that. The welcome guide is here too: it stays while its pages change */
  if (!on || site) return <><SaveNotice /><WelcomeGuide /><OtherTabScreen /><OtherDeviceScreen /></>;
  return (
    <div role="status" data-undo-avoid className={`demo-pill dash fixed ${inDesigner ? "bottom-20" : "bottom-4"} start-1/2 z-[70] flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-2xl bg-brand-dark px-4 py-2.5 text-white shadow-2xl ring-1 ring-white/15 rtl:translate-x-1/2`}>
      <div className="flex gap-2">
        <button type="button" onClick={() => endDemo("/signup")} className={create}>{w.create}</button>
        <button type="button" onClick={() => endDemo()} className={end}>{w.end}</button>
      </div>
    </div>
  );
}

merchantPart(DemoBoot);

/** The tour bar under the dashboard's top bar. It hides the floating one while it is on the page. */
export function DemoStrip() {
  const { on, w } = useTour();
  useEffect(() => {
    if (!on) return;
    document.documentElement.dataset.demoStrip = "1";
    return () => {
      delete document.documentElement.dataset.demoStrip;
    };
  }, [on]);
  if (!on) return null;
  return (
    <div role="status" className="dash flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-brand-dark px-5 py-2 text-white md:px-10">
      <div className="flex gap-2">
        <button type="button" onClick={() => endDemo("/signup")} className={create}>{w.create}</button>
        <button type="button" onClick={() => endDemo()} className={end}>{w.end}</button>
      </div>
    </div>
  );
}

/* Around every page of the merchant (app/(merchant)/layout.tsx): the tour's made-up store is there before any of them
   reads its data.
   It also keeps the whole tour in the language the visitor chose. The names, products and orders of the tour are
   written in one language, so when the language changes they are written again and every page is built
   again from them. A page opened again in the same language keeps what the visitor changed: every page starts in Arabic
   until his choice is read, which is not a switch. Outside the tour this does nothing.
   The welcome guide shows the made-up store too, to someone not signed in: as it opens and closes, the pages are built
   again here. */
export function MerchantPages({ children }: { children: React.ReactNode }) {
  const { lang } = usePrefs();
  useGuide();
  const ready = usePrefsReady();
  if (typeof window !== "undefined" && !notMerchantPage()) installDemoIfActive();
  if (typeof window !== "undefined" && demoActive()) {
    const written = tourLang();
    if (ready && written && written !== lang) reseedDemo(lang);
    return <Fragment key={lang}>{children}</Fragment>;
  }
  return (
    <>
      <SessionCheck />
      {children}
    </>
  );
}
