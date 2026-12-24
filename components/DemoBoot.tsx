"use client";

import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { syncOnOpen } from "./accounts";
import { isStaffPage } from "./diwan/nav";
import { isSitePage, isStoreAddress } from "./safe";
import { carryTour, demoActive, dropCarryFromAddress, endDemo, installAccounts, installDemoIfActive, reseedDemo, tourLang } from "./demoSandbox";
import { usePrefs, usePrefsReady } from "./Prefs";
import { OtherDeviceScreen } from "./OtherDeviceScreen";
import { OtherTabScreen } from "./OtherTabScreen";
import { SaveNotice } from "./SaveNotice";
import { WelcomeGuide } from "./WelcomeGuide";

const words = {
  en: { create: "Create your own store", end: "End the tour" },
  ar: { create: "أنشئ متجرك الخاص", end: "إنهاء التجربة" },
};

/* Switches the browser's storage to the tour's made-up copy (see demoSandbox.ts) before any page
   reads its data, and shows a small bar while the tour is running. It sits first in the layout. */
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

function useTour() {
  const { lang } = usePrefs();
  const [on, setOn] = useState(false);
  useEffect(() => setOn(demoActive()), []);
  return { on, lang, w: words[lang] };
}

/* The bar is near-black. It carries the .dash class (for the dashboard's font weights), and .dash sets the
   text to the page's own colour, which is near-black and wins over the bar's text-white. So the buttons (no label: owner, 20 Dec 2026) and the
   end button say white themselves. */
const create = "rounded-lg bg-brand-light px-3.5 py-1.5 text-xs font-bold text-brand-dark transition hover:bg-brand-pale";
const end = "rounded-lg border border-white/50 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10";

/* Switches the browser's storage to the tour's made-up copy (see demoSandbox.ts) before any page
   reads its data. It sits first in the layout. On pages without a dashboard header it also shows
   a small floating bar. */
/* Diwan and the starter template designer are staff pages, and a store at its address (app/[slug]) belongs to its
   visitors: none of them has the tour, the signed-in merchant's storage, or the session check that could send a visitor
   to sign up or to the suspended page while they only look at someone else's store */
const notMerchantPage = () => isStaffPage(window.location.pathname, window.location.search) || isStoreAddress(window.location.pathname);

export function DemoBoot() {
  const staff = typeof window !== "undefined" && notMerchantPage();
  if (typeof window !== "undefined" && !staff) {
    installDemoIfActive();
    /* each account's own store (not while the tour runs) */
    installAccounts();
  }
  const { on, lang, w } = useTour();
  const path = usePathname() ?? "";
  /* Bastah's public website (home, privacy, terms, the site pages) is not part of the tour: no tour bar there and its
     forms stay usable; the tour keeps running, so going back to the dashboard carries on with it (owner, 20 Dec 2026:
     "after going into demo then going into home page the bar stays there") */
  const site = isSitePage(path);
  useFormLock(on && !staff && !site, lang);
  useCarryTour(on && !staff);
  /* a signed-in account: check its session and bring in its store from the server (accounts.ts) */
  useEffect(() => void (notMerchantPage() || syncOnOpen()), []);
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

/* Keeps the whole tour in the language the visitor chose. The names, products and orders of the tour are
   written in one language, so when the language changes they are written again and every page is built
   again from them. A page opened again in the same language keeps what the visitor changed: every page starts in Arabic
   until his choice is read, which is not a switch. Outside the tour this does nothing. */
export function DemoRemount({ children }: { children: React.ReactNode }) {
  const { lang } = usePrefs();
  const ready = usePrefsReady();
  if (typeof window !== "undefined" && demoActive()) {
    const written = tourLang();
    if (ready && written && written !== lang) reseedDemo(lang);
    return <Fragment key={lang}>{children}</Fragment>;
  }
  return <>{children}</>;
}
