"use client";

import "./products.css";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { answerLeave, leaveAsking, onLeaveChange } from "./leaveGuard";
import { useLeaveWatch } from "./leaveWatch";
import { usePrefs } from "./Prefs";
import { leaveUnasked } from "./serverSync";

/* The question of leaveGuard.ts, in the dashboard's own confirm box (the Products page's, products.css), and the watch on
   the page's exits (leaveWatch.ts). Drawn once, by DashboardBar. */

const words = {
  en: { ask: "You have changes that are not saved. Leave without saving?", yes: "Yes", cancel: "Cancel" },
  ar: { ask: "لديك تعديلات لم تُحفظ. هل تريد الخروج دون حفظ؟", yes: "نعم", cancel: "إلغاء" },
};

export function LeaveAsk() {
  const ask = useSyncExternalStore(onLeaveChange, leaveAsking, () => null);

  useLeaveWatch("/dashboard", leaveUnasked);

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
