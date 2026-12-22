"use client";

import "./products.css";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { answerLeave, leaveAsking, leaveExits, leaveFirst, leaveHeld, leaveReleased, onLeaveChange } from "./leaveGuard";
import { addLeaveStep, onLeaveStep } from "./leaveStep";
import { usePrefs } from "./Prefs";
import { leaveUnasked } from "./serverSync";

/* The question of leaveGuard.ts, in the dashboard's own confirm box (the Products page's, products.css), and the watch on
   the page's exits while a form has changes that are not saved. Drawn once, by DashboardBar. */

const words = {
  en: { ask: "You have changes that are not saved. Leave without saving?", yes: "Yes", cancel: "Cancel" },
  ar: { ask: "لديك تعديلات لم تُحفظ. هل تريد الخروج دون حفظ؟", yes: "نعم", cancel: "إلغاء" },
};

/** Nothing to ask (saved, typed back, reloaded): the extra step goes, a moment later. Not once another page is being
    opened: that page takes its place (leaveStep.ts), and a Back now would stop it from opening. */
function dropLeaveStep() {
  let drop = 0;
  const arm = () => {
    window.clearTimeout(drop);
    if (!onLeaveStep()) return;
    const exits = leaveExits();
    drop = window.setTimeout(() => {
      if (exits !== leaveExits() || leaveReleased() || leaveHeld()) return;
      if (onLeaveStep()) window.history.back();
    }, 400);
  };
  const onFollow = (e: MouseEvent) => {
    if ((e.target as Element | null)?.closest?.('a[href]:not([target="_blank"])')) window.clearTimeout(drop);
  };
  arm();
  window.addEventListener("popstate", arm);
  document.addEventListener("click", onFollow, true);
  return () => {
    window.clearTimeout(drop);
    window.removeEventListener("popstate", arm);
    document.removeEventListener("click", onFollow, true);
  };
}

export function LeaveAsk() {
  const router = useRouter();
  const held = useSyncExternalStore(onLeaveChange, leaveHeld, () => false);
  const ask = useSyncExternalStore(onLeaveChange, leaveAsking, () => null);

  useEffect(() => {
    if (!held) return dropLeaveStep();
    /* closing or reloading the tab: only the browser can ask. Not when the tab signs out or reloads itself on purpose. */
    const onUnload = (e: BeforeUnloadEvent) => {
      if (leaveReleased() || leaveUnasked()) return;
      e.preventDefault();
      e.returnValue = "";
    };
    /* a link of the app: asked first, then followed as it was pressed */
    const onClick = (e: MouseEvent) => {
      if (leaveReleased() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const to = new URL(a.href, window.location.href);
      if (to.origin !== window.location.origin || (to.pathname === window.location.pathname && to.search === window.location.search)) return;
      e.preventDefault();
      e.stopPropagation();
      leaveFirst(() => (a.isConnected ? a.click() : router.push(to.pathname + to.search + to.hash)));
    };
    const path = window.location.pathname;
    addLeaveStep();
    const onPop = () => {
      if (leaveReleased() || onLeaveStep() || window.location.pathname !== path) return;
      /* forward to the step that is already there, not a new one: Chrome's Back button skips a page that adds steps nobody
         pressed for, so a second Back would leave without the question */
      window.history.forward();
      window.setTimeout(() => leaveHeld() && !leaveReleased() && window.location.pathname === path && addLeaveStep(), 300);
      leaveFirst(() => {
        window.history.go(onLeaveStep() ? -2 : -1);
        /* nothing before this page (it was opened in its own tab): the home page instead */
        window.setTimeout(() => window.location.pathname === path && onLeaveStep() && router.push("/dashboard"), 500);
      });
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, [held, router]);

  return ask ? <AskBox key="ask" /> : null;
}

function AskBox() {
  const { lang } = usePrefs();
  const w = words[lang];
  const box = useRef<HTMLDivElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const from = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    yes.current?.focus();
    const frame = requestAnimationFrame(() => setOn(true));
    /* before the form under it hears the key: Escape closes this box alone, and Tab stays inside it */
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && e.key !== "Tab") return;
      e.stopImmediatePropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        return answerLeave(false);
      }
      const all = [...(box.current?.querySelectorAll<HTMLElement>("button") ?? [])];
      const at = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey, true);
      if (from?.isConnected) from.focus({ preventScroll: true });
    };
  }, []);
  /* at the page's root: a form may sit in a drawer or a pop-up of its own */
  return createPortal(
    <div className={`pp-ov ${on ? "on" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && answerLeave(false)}>
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby="leave-ask-t" className="pp-askb">
        <p id="leave-ask-t">{w.ask}</p>
        <div className="pp-acts">
          <button type="button" onClick={() => answerLeave(false)} className="pp-btn pp-btn--ghost">{w.cancel}</button>
          <button ref={yes} type="button" onClick={() => answerLeave(true)} className="pp-btn pp-btn--ink">{w.yes}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
