"use client";

import "./products.css";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { answerLeave, leaveAsking, onLeaveChange } from "./leaveGuard";
import { useLeaveWatch } from "./leaveWatch";
import { usePrefs } from "./Prefs";
import { leaveUnasked } from "./serverSync";

/* The question of leaveGuard.ts, in the dashboard's own confirm box (the Products page's, products.css), and the watch on
   the page's exits (leaveWatch.ts). Drawn once: by DashboardBar, and by the store designer, which has no bar. */

const words = {
  en: { ask: "You have changes that are not saved. Leave without saving?", yes: "Yes", cancel: "Cancel" },
  ar: { ask: "لديك تعديلات لم تُحفظ. هل تريد الخروج دون حفظ؟", yes: "نعم", cancel: "إلغاء" },
};

/** `watch`: off while the page asks about its exits by itself (the designer's own changes: its question covers all of it) */
export function LeaveAsk({ home = "/dashboard", watch = true }: { home?: string; watch?: boolean }) {
  const ask = useSyncExternalStore(onLeaveChange, leaveAsking, () => null);

  useLeaveWatch(home, leaveUnasked, watch);

  return ask ? <AskBox key="ask" text={ask.about.find((f) => f.words)?.words} /> : null;
}

function AskBox({ text }: { text?: { en: string; ar: string } }) {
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
    <div
      className={`pp-ov ${on ? "on" : ""}`}
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return;
        /* this press only closes the question: a menu under it that closes on a press outside would ask it again */
        e.nativeEvent.stopImmediatePropagation();
        answerLeave(false);
      }}
    >
      <div ref={box} role="alertdialog" aria-modal="true" aria-labelledby="leave-ask-t" className="pp-askb">
        <p id="leave-ask-t">{text?.[lang] ?? w.ask}</p>
        <div className="pp-acts">
          <button type="button" onClick={() => answerLeave(false)} className="pp-btn pp-btn--ghost">{w.cancel}</button>
          <button ref={yes} type="button" onClick={() => answerLeave(true)} className="pp-btn pp-btn--ink">{w.yes}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
