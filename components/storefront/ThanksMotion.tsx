"use client";

import { motion, useReducedMotion } from "framer-motion";

/* What moves on the thank-you page, in a file of its own: its animation library is big, so the checkout loads it (Cart.tsx
   loadThanks) and the store's other pages go without */
export { CopyGlyph } from "../CopyButton";

/* The thank-you's tick: the store's colour pops in with a soft ring going out from it, then the tick draws itself
   (still, already drawn, for a visitor who asked for less motion) */
export function SuccessMark() {
  const reduced = useReducedMotion() ?? false;
  const ease = [0.22, 1, 0.36, 1] as [number, number, number, number];
  return (
    <span aria-hidden className="relative mx-auto grid h-20 w-20 place-items-center">
      {!reduced && <motion.span className="absolute inset-2 rounded-full bg-[var(--sf-primary)]" initial={{ scale: 0.8, opacity: 0.35 }} animate={{ scale: 1.45, opacity: 0 }} transition={{ duration: 1, ease: "easeOut", delay: 0.3 }} />}
      <motion.span className="absolute inset-0 rounded-full bg-sf-primary/15" initial={reduced ? false : { scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 240, damping: 18 }} />
      <motion.span className="relative grid h-14 w-14 place-items-center rounded-full" style={{ background: "var(--sf-primary)", color: "var(--sf-on)" }} initial={reduced ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 320, damping: 17, delay: 0.08 }}>
        <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <motion.path d="m5.5 12.5 4 4L18.5 7.5" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.38, delay: 0.32, ease }} />
        </svg>
      </motion.span>
    </span>
  );
}
