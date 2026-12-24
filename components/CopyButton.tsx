"use client";

/* Every copy-to-clipboard control in Bastah (dashboard, Diwan, the store link, coupons, contacts, codes) uses this file.
   Built on Arc's Copy button, the one shown on https://uiarc.dev/components/button ("Feedback and states"); source:
   https://uiarc.dev/components/copy-button (registry: https://uiarc.dev/r/copy-button.json). MIT License,
   Copyright (c) 2026 Elia Kuratli (licenses/uiarc-LICENSE.txt). Rebuilt here with framer-motion (Arc uses "motion",
   the same library under its new name), Tailwind, our two-tone icon colours and Arabic + English words. The original
   files and the licence are kept in Downloads/Dukkan-QA/animations/copy-button.

   Two sizes, as the owner asked: "icon", a small icon-only button for tight places (beside a value, in a table row, a
   menu), and "big", the icon with a word ("Copy" rolls to "Copied") where there is room. Rows that are themselves the
   button (a coupon code, a contact detail, a menu item) use the pieces instead: useCopyFeedback, CopyGlyph, CopyWords
   and CopyStatus (the copy itself is copyFeedback.tsx, for a page that must not load the animation). */

import type { ButtonHTMLAttributes } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CopyStatus, GlyphDrawing, GlyphFrame, TICK, useCopyFeedback, type CopyState } from "./copyFeedback";
import { usePrefs } from "./Prefs";

export { copyToClipboard, CopyStatus, useCopyFeedback, type CopyState } from "./copyFeedback";

/* Arc's motion presets (registry/motion-tokens.ts): exits are quicker than entries, nothing overshoots */
const ease = [0.22, 1, 0.36, 1] as [number, number, number, number];
const INSTANT = 0.1;
const STANDARD = 0.2;
const snappy = { type: "spring", visualDuration: 0.2, bounce: 0 } as const;
const none = { duration: 0 } as const;

/** The words every copy control says, in both languages. `failed` is short, for the button; `couldNot` is what a
    screen reader hears when the browser refused. */
export const copyWords = {
  en: { copy: "Copy", copied: "Copied", failed: "Not copied", couldNot: "Couldn't copy" },
  ar: { copy: "نسخ", copied: "تم النسخ", failed: "لم يُنسخ", couldNot: "تعذّر النسخ" },
};

/** The glyph of a copy control: two sheets at rest; when copied they give way to a tick drawn inside a circle, and when
    the browser refused, a short alert mark. Only the HTML layers scale, never the SVG inside (Safari scales SVG groups
    around the wrong point); the SVG only draws its tick (pathLength). No blur, so nothing looks soft mid-way. */
export function CopyGlyph({ state, pulse = 0, size = 20, className = "" }: { state: CopyState; pulse?: number; size?: number; className?: string }) {
  const reduced = useReducedMotion() ?? false;
  const layer = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, transition: none }, transition: none }
    : {
        initial: { opacity: 0, scale: 0.7 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.7, transition: { duration: INSTANT, ease } },
        transition: { ...snappy, opacity: { duration: INSTANT, ease } },
      };
  return (
    <GlyphFrame state={state} size={size} className={className}>
      <AnimatePresence initial={false}>
        <motion.span key={state === "copied" ? `copied-${pulse}` : state} className="grid place-items-center [grid-area:1/1]" {...layer}>
          <GlyphDrawing
            state={state}
            size={size}
            tick={
              <motion.path
                d={TICK}
                initial={reduced ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={reduced ? none : { duration: STANDARD, ease, delay: 0.06 }}
              />
            }
          />
        </motion.span>
      </AnimatePresence>
    </GlyphFrame>
  );
}

/** The word beside the glyph: "Copy" rolls to "Copied" (or "Not copied") as one word. It always keeps the width of its
    longest word, so the button never resizes and nothing around it moves. Hidden from screen readers: CopyStatus says it. */
export function CopyWords({ state, idle, copied, failed, className = "" }: { state: CopyState; idle: string; copied: string; failed: string; className?: string }) {
  const reduced = useReducedMotion() ?? false;
  const text = state === "copied" ? copied : state === "error" ? failed : idle;
  const roll = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, transition: none }, transition: none }
    : {
        initial: { opacity: 0, y: 3 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -3, transition: { duration: INSTANT, ease } },
        transition: { duration: STANDARD, ease, delay: 0.04 },
      };
  return (
    <span aria-hidden="true" className={`inline-grid min-w-0 items-center justify-items-center whitespace-nowrap ${className}`}>
      {[idle, copied, failed].map((w, i) => (
        <span key={i} className="invisible whitespace-nowrap py-0.5 [grid-area:1/1]">{w}</span>
      ))}
      <AnimatePresence initial={false}>
        <motion.span key={text} className="block whitespace-nowrap py-0.5 [grid-area:1/1]" {...roll}>
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/* The two looks. Big: the dashboard's outlined button (border, no fill, the Lavender wash on hover). Icon: a small square
   that only shows the glyph, with a larger invisible touch area on phones so it is easy to tap. */
const FRAME = {
  big: "h-11 rounded-xl border border-fg/20 px-5 text-sm font-semibold text-fg hover:bg-soft",
  icon: "h-9 w-9 rounded-lg text-fg hover:bg-fg/[0.06] [@media(pointer:coarse)]:after:absolute [@media(pointer:coarse)]:after:-inset-1 [@media(pointer:coarse)]:after:content-['']",
};

export type CopyButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "value" | "onClick" | "children"> & {
  /** the text put on the clipboard */
  value: string;
  /** "icon": the small icon-only button for tight places; "big": the icon with its word, where there is room */
  size?: "icon" | "big";
  /** the idle word, and the button's name for screen readers ("Copy" when none) */
  label?: string;
  /** said and shown after a copy ("Copied" when none) */
  copiedLabel?: string;
  /** shown when the browser refused ("Not copied" when none) */
  failedLabel?: string;
  /** replaces the look (border, height, colours) to fit a row of buttons that already has its own; the layout, the
      glyph and the words stay */
  frame?: string;
  /** false when the page says the result itself (a status line under the button), so it isn't said twice */
  announce?: boolean;
  onCopied?: () => void;
  onFailed?: () => void;
};

/** A copy button: the small icon one or the big one with a word. Press it (or Enter / Space) to copy `value`; the glyph
    turns into a tick and the word rolls to "Copied" for a moment, then back. */
export function CopyButton({
  value, size = "big", label, copiedLabel, failedLabel, frame, announce = true, onCopied, onFailed, className = "", title, ...rest
}: CopyButtonProps) {
  const { lang } = usePrefs();
  const w = copyWords[lang];
  const { state, pulse, copy } = useCopyFeedback();
  const name = label ?? w.copy;
  const done = copiedLabel ?? w.copied;
  const press = async () => {
    if (rest.disabled) return;
    if (await copy(value)) onCopied?.();
    else onFailed?.();
  };
  return (
    <>
      <button
        type="button"
        {...rest}
        onClick={() => void press()}
        aria-label={name}
        /* the icon-only one has no words on it, so pointing at it says what it does */
        title={title ?? (size === "icon" ? name : undefined)}
        data-copy-state={state}
        className={`relative inline-flex max-w-full shrink-0 select-none items-center justify-center gap-2 transition [touch-action:manipulation] [-webkit-tap-highlight-color:transparent] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50 ${frame ?? FRAME[size]} ${className}`}
      >
        <CopyGlyph state={state} pulse={pulse} size={size === "icon" ? 18 : 20} />
        {size === "big" && <CopyWords state={state} idle={name} copied={done} failed={failedLabel ?? w.failed} />}
      </button>
      {announce && <CopyStatus state={state} copied={done} failed={w.couldNot} />}
    </>
  );
}
