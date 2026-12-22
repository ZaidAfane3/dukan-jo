"use client";

import { useEffect } from "react";
import { pressDepth, PRESS_MS, releaseFrames, RELEASE_MS } from "./pressMotion";

/* The press of every button in Bastah, in one place: it shrinks by its size and springs back when let go
   (pressMotion.ts). app/globals.css ("Press feedback") has the same buttons with a plain 3% press, which is what shows
   before the scripts arrive, from the keyboard and for people who ask for less motion, and the shade while pressed.
   - a button that opens a menu or a dialog (aria-haspopup) keeps its size, so what it opens doesn't jump: only its shade
     changes
   - a merchant's store (.store-preview) keeps its theme's own buttons */
const BUTTONS = 'button, [role="button"], input[type="submit"], input[type="button"], summary, a.dk-btn, a.ob-btn, .dk-press';
const STILL = ':disabled, [aria-disabled="true"], [aria-haspopup]:not([aria-haspopup="false"]), .store-preview *, .rp-split > *';

export function PressFeel() {
  useEffect(() => {
    let letGo: (() => void) | null = null;
    const down = (e: PointerEvent) => {
      letGo?.();
      if (e.button !== 0 || !(e.target instanceof Element)) return;
      const el = e.target.closest<HTMLElement>(BUTTONS);
      if (!el || el.matches(STILL) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const depth = pressDepth(el.offsetWidth);
      const press = el.animate({ scale: ["1", String(depth)] }, { duration: PRESS_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" });
      letGo = () => {
        letGo = null;
        /* a quick tap still goes all the way in before it comes back, so it is always felt */
        press.finished.then(
          () => {
            el.animate({ scale: releaseFrames(depth).map(String) }, { duration: RELEASE_MS });
            press.cancel();
          },
          () => {},
        );
      };
    };
    const up = () => letGo?.();
    document.addEventListener("pointerdown", down, true);
    for (const t of ["pointerup", "pointercancel", "dragend"]) window.addEventListener(t, up, true);
    window.addEventListener("blur", up);
    return () => {
      up();
      document.removeEventListener("pointerdown", down, true);
      for (const t of ["pointerup", "pointercancel", "dragend"]) window.removeEventListener(t, up, true);
      window.removeEventListener("blur", up);
    };
  }, []);
  return null;
}
