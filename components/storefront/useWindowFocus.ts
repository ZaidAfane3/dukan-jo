"use client";

import { useEffect, useRef, type RefObject } from "react";

/* what Tab can reach, in order: of radio buttons only the chosen one, as the browser does */
const REACH = "a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]";
const reachable = (box: HTMLElement) =>
  Array.from(box.querySelectorAll<HTMLElement>(REACH)).filter((e) => e.tabIndex >= 0 && e.getClientRects().length > 0 && !(e instanceof HTMLInputElement && e.type === "radio" && !e.checked && box.querySelector(`input[type="radio"][name="${CSS.escape(e.name)}"]:checked`)));

/** A window over the store (the side menu, the size chart, the pop-ups), as the basket and the picture viewer do it:
    opening takes the keyboard into it (to `first`, else the window itself), Tab stays inside, Escape closes it, and
    closing gives the keyboard back to what opened it (or to `back`, when that lost it before the window opened). `still`: in the designer only Escape works; the focus stays in his
    panels. */
export function useWindowFocus(open: boolean, box: RefObject<HTMLElement | null>, close: () => void, { first, back, still = false }: { first?: RefObject<HTMLElement | null>; back?: RefObject<HTMLElement | null>; still?: boolean } = {}) {
  const closeNow = useRef(close);
  closeNow.current = close;
  useEffect(() => {
    if (!open) return;
    const win = box.current;
    const from = document.activeElement;
    const spare = back?.current;
    if (!still) (first?.current ?? win)?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return closeNow.current();
      if (e.key !== "Tab" || still || !win) return;
      const all = reachable(win);
      const at = document.activeElement;
      const inside = !!at && win.contains(at);
      const end = e.shiftKey ? all[0] : all[all.length - 1];
      /* past either end, or from outside: the other end */
      if (inside && at !== end && !(e.shiftKey && at === win) && all.length) return;
      e.preventDefault();
      (e.shiftKey ? all[all.length - 1] : all[0])?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (still) return;
      /* (not when he is already somewhere else, such as the basket this window led to) */
      const at = document.activeElement;
      if (at && at !== document.body && !win?.contains(at)) return;
      const to = from instanceof HTMLElement && from !== document.body && from.isConnected ? from : spare;
      to?.focus({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, still]);
}
