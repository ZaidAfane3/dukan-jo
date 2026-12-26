"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { dkBtn } from "./dash/Button";
import { toast } from "./dash/Toast";
import { menuEntries, menuFoot } from "./dashMenu";
import { usePrefs } from "./Prefs";
import { endGuide, guideTo, type Guide } from "./welcomeGuideState";
import { GUIDE_PAGES } from "./welcomeGuidePages";
import { guideWords } from "./welcomeGuideWords";

const ALL = GUIDE_PAGES.length;
/* the sidebar shows from here (Tailwind lg); below it the menu is behind the ☰ button, and the card is a sheet */
const WIDE = 1024;

/** The welcome guide's card (welcomeGuideState.ts): it says what the open page is for, beside the page's lit row in the side
    menu (its own rows marked data-guide, DashboardBar.tsx; the last step has two, Help and Settings), or on a phone at the bottom with the ☰ button lit. Next, Back
    and Skip; Esc is Skip, and a press on the dim page does nothing, so a stray tap never loses it. */
export function WelcomeGuideCard({ guide: { step, ask } }: { guide: Guide }) {
  const { lang } = usePrefs();
  const w = guideWords[lang];
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const { key } = GUIDE_PAGES[step - 1];
  const entry = [...menuEntries(lang), ...menuFoot(lang)].find((e) => e.key === key);
  const last = step === ALL;
  /* what the menu has for this page, named on a phone, where the menu is hidden */
  const names = last ? menuFoot(lang) : (entry?.sub ?? []).filter((s) => s.href);

  /* plain moves: he can't have typed anything on a page under the card (leaveGuard.ts) */
  const to = (n: number) => guideTo(n, (href) => router.push(href));
  const skip = () => {
    endGuide("skip");
    toast({ key: "guide", title: w.closed, sub: w.closedSub, tone: "none" });
  };
  const next = () => {
    if (ask) return to(step);
    if (!last) return to(step + 1);
    endGuide("done");
    router.push(GUIDE_PAGES[0].href);
  };

  /* the next page is ready before he asks for it */
  useEffect(() => {
    if (!last) router.prefetch(GUIDE_PAGES[ask ? step - 1 : step].href);
  }, [router, step, ask, last]);

  /* The lit row is looked at on every frame: the page behind changes, its menu opens, the sidebar folds, the window turns.
     Until the row is there (the page is loading) the light stays where it was. */
  useEffect(() => {
    let frame = 0;
    let row = "";
    let was = "";
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const wide = window.innerWidth >= WIDE;
      const rows = Array.from(document.querySelectorAll<HTMLElement>(`[data-guide="${wide ? key : "menu"}"]`)).filter((x) => x.offsetWidth);
      const el = rows.at(-1);
      const place = root.current;
      if (!el || !place || !box.current) return;
      /* a short window: the row is brought into the menu's view, again when its sub-pages have opened */
      const now = `${wide} ${el.offsetHeight}`;
      if (row !== now) {
        row = now;
        if (wide) el.scrollIntoView({ block: "nearest", behavior: "instant" });
      }
      const r = el.getBoundingClientRect();
      const y = rows[0].getBoundingClientRect().top;
      const top = Math.max(16, Math.min(y, window.innerHeight - box.current.offsetHeight - 16));
      const at = [r.left, y, r.width, r.bottom - y, top].map((n) => `${Math.round(n)}px`);
      if (was === at.join()) return;
      was = at.join();
      ["--wg-x", "--wg-y", "--wg-w", "--wg-h", "--wg-top"].forEach((name, i) => place.style.setProperty(name, at[i]));
      /* it glides from one row to the next, never from nowhere to the first */
      if (!place.dataset.lit) requestAnimationFrame(() => (place.dataset.lit = "1"));
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [key]);

  /* each step is read out and its main button has the focus (the card is drawn anew: `key` below) */
  useEffect(() => main.current?.focus({ preventScroll: true }), [step, ask]);

  /* the page under it holds still, the focus stays in the card, the page's own keys (the search's) wait, and what had the focus gets it back at the end */
  const live = useRef(skip);
  live.current = skip;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    /* a screen over the whole page (another tab, another device) has its own */
    const elsewhere = (t: EventTarget | null) => t instanceof Element && !box.current?.contains(t) && !!t.closest('[aria-modal="true"]');
    const onKey = (e: KeyboardEvent) => {
      if (elsewhere(e.target)) return;
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        return live.current();
      }
      if (e.key !== "Tab") return;
      e.preventDefault();
      const all = Array.from(box.current?.querySelectorAll<HTMLElement>("button") ?? []);
      const at = all.indexOf(document.activeElement as HTMLElement);
      all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
    };
    const onFocus = (e: FocusEvent) => {
      if (!box.current?.contains(e.target as Node) && !elsewhere(e.target)) main.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocus);
      document.body.style.overflow = overflow;
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  const words = ask ? { title: w.again, text: w.againText(step, ALL, entry?.label ?? "") } : w.steps[key];
  return (
    <div ref={root} data-bastah-popup className="wg dash">
      <div aria-hidden className="wg-light" />
      <div key={`${step} ${ask}`} ref={box} role="dialog" aria-modal="true" aria-labelledby="wg-title" aria-describedby={ask ? "wg-text" : "wg-count wg-text"} className="wg-card">
        <div className="wg-body">
          <div className="wg-top">
            <span aria-hidden className="wg-icon">{entry?.icon}</span>
            {!ask && (
              <>
                <span aria-hidden>{w.count(step, ALL)}</span>
                <span id="wg-count" className="sr-only">{w.countLong(step, ALL)}</span>
              </>
            )}
          </div>
          <h2 id="wg-title">{words.title}</h2>
          <p id="wg-text">{words.text}</p>
          {!ask && (
            <div className="wg-menu">
              <p>{w.inMenu}</p>
              {names.length > 0 && (
                <ul>
                  {names.map((s) => <li key={s.label}>{s.label}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
        {!ask && (
          <div aria-hidden className="wg-dots">
            {GUIDE_PAGES.map((p, i) => <i key={p.key} className={i < step ? "on" : ""} />)}
          </div>
        )}
        <div className="wg-foot">
          <button type="button" className="wg-skip" onClick={skip}>{w.skip}</button>
          {!ask && step > 1 && <button type="button" className={dkBtn("ghost", "md", "wg-back")} onClick={() => to(step - 1)}>{w.back}</button>}
          <button ref={main} type="button" className={dkBtn("ink", "md", "wg-next")} onClick={next}>{ask ? w.goOn : last ? w.start : w.next}</button>
        </div>
      </div>
    </div>
  );
}
