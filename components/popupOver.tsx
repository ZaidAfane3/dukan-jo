"use client";

import { useEffect, type RefObject } from "react";

/* What the pop-ups over a merchant's page share (MerchantPopup.tsx, DocumentRejected.tsx, HeardAbout.tsx) */

/** While `open` is set: the keys stay inside `box` (Tab goes round it, Esc calls `esc`), the page under it does not scroll,
    and the focus comes back after */
export function usePopupKeys(box: RefObject<HTMLElement | null>, open: unknown, esc: (e: KeyboardEvent) => void) {
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const focusables = () => Array.from(box.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input") ?? []);
    focusables()[0]?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return esc(e);
      if (e.key !== "Tab") return;
      const f = focusables();
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", key);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
}

/** The movement of a box with the class dk-pop: it rises and grows into place once */
export const PopStyle = () => (
  <style>{`@keyframes dkPop{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}.dk-pop{animation:dkPop .25s ease-out}@media (prefers-reduced-motion: reduce){.dk-pop{animation:none}}`}</style>
);
