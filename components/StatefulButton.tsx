"use client";

/* The Save button of every form that saves to the server (dashboard, store setup, settings, Diwan): it shows the save
   happening. Idle it says its own words ("Save"); while the request is on its way a turning circle and "Saving" (and it
   can't be pressed again); when the server kept it a tick and "Saved"; when it did not a cross and "Try again"; when it
   never reached the server (no connection, the line dropped: connection.ts) a weak-signal icon and "Check connection"
   (owner, 14 Dec), and pressing it again tries again. The page drives it (`state`, or useSaveState below) and it goes
   back to its own words after a moment.

   Adapted from beui's Stateful Button (https://beui.dev/components/motion/button/stateful, source
   https://github.com/starc007/ui-components components/motion/button/stateful.tsx), MIT License,
   Copyright (c) 2026 Saurabh Chauhan: licenses/beui-LICENSE.txt. Same motion as the original (springs, timings, blur,
   letter cascade); changed for Bastah: framer-motion instead of motion/react, the three icons drawn here (no icon
   library) plus the "Check connection" state, the words in Arabic and English, the button keeps each page's own classes (colours, size, corners), and
   Arabic is never cut into letters (see `units`). */

import { AnimatePresence, motion, useReducedMotion, type HTMLMotionProps, type Variants } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { connectionMisses, deviceOffline } from "./connection";
import { usePrefs } from "./Prefs";

/* "offline": not kept because the save never reached the server (no connection), not because the server said no */
export type SaveState = "idle" | "loading" | "success" | "error" | "offline";

/* beui's motion tokens (lib/ease.ts): the swap of the label and icons, and the quick exit */
const EASE_OUT = [0.16, 1, 0.3, 1] as const;
const SPRING_SWAP = { type: "spring", stiffness: 460, damping: 30, mass: 0.55 } as const;
const STAGGER = 0.025;
const BLUR = "blur(6px)";

/* how long "Saved" / "Try again" / "Check connection" stay before the button says its own words again */
export const SAVE_RESULT_MS = 3000;
/* a form that closes once saved (a dialog) shows "Saved" this long first, so the tick is seen */
export const SAVED_CLOSE_MS = 900;

const words = {
  en: { loading: "Saving", success: "Saved", error: "Try again", offline: "Check connection" },
  ar: { loading: "جارٍ الحفظ", success: "تم الحفظ", error: "حاول مجددًا", offline: "تحقّق من الاتصال" },
};

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/* Only letters that stand alone (Latin, digits, punctuation) rise one by one. Arabic letters join their neighbours: cut
   into separate boxes they would lose their joined shapes, so Arabic (or any other script) rises a word at a time, each
   word whole, on the same wave (a word starts when its first letter would have). */
const STANDALONE = /^[\u0000-ɏḀ-ỿ -⁯₠-⃏]*$/;
function units(label: string): { text: string; delay: number }[] {
  if (STANDALONE.test(label)) return Array.from(label).map((text, i) => ({ text, delay: i * STAGGER }));
  let letters = 0;
  return label
    .split(/(\s+)/)
    .filter(Boolean)
    .map((text) => {
      const u = { text, delay: letters * STAGGER };
      letters += Array.from(text).length;
      return u;
    });
}

const LETTER: Variants = {
  initial: { opacity: 0, y: "105%", filter: BLUR },
  animate: (delay: number = 0) => ({ opacity: 1, y: "0%", filter: "blur(0px)", transition: { ...SPRING_SWAP, delay } }),
  exit: (delay: number = 0) => ({ opacity: 0, y: "-105%", filter: BLUR, transition: { duration: 0.16, ease: EASE_OUT, delay: delay * 0.5 } }),
};
/* less motion asked for: a plain fade, all at once */
const LETTER_CALM: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.15 } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

/* the icon makes its own room (its width grows from 0), so the button never jumps by a whole icon in one frame */
const ICON: Variants = {
  initial: { opacity: 0, width: 0, scale: 0.7, filter: BLUR },
  animate: { opacity: 1, width: "1.5rem", scale: 1, filter: "blur(0px)", transition: SPRING_SWAP },
  exit: { opacity: 0, width: 0, scale: 0.7, filter: BLUR, transition: { duration: 0.16, ease: EASE_OUT } },
};
const ICON_CALM: Variants = {
  initial: { opacity: 0, width: "1.5rem" },
  animate: { opacity: 1, width: "1.5rem", transition: { duration: 0.15 } },
  exit: { opacity: 0, width: 0, transition: { duration: 0.15 } },
};

/* The icons, in the button's own text colour (they sit on the button's colour, like its words) */
const svg = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const Spinner = () => (
  <svg {...svg} className="animate-spin">
    <path d="M21 12a9 9 0 1 1-6.22-8.56" />
  </svg>
);
const Tick = () => (
  <svg {...svg}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
const Cross = () => (
  <svg {...svg}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);

/* No connection: a Wi-Fi fan with only its smallest band left, struck through. Drawn the dashboard's two-tone way
   (components/dash/Icon.tsx: the outline at 1.5 over one pale shape, --icon-tint, Lavender tint), the outline in the
   button's text colour like the other icons: Dark on a light button, white on a dark one. */
const NoSignal = () => (
  <svg {...svg} strokeWidth={1.5}>
    <path d="M12 20 8.5 16.43a5 5 0 0 1 7 0Z" fill="var(--icon-tint)" stroke="none" />
    <path d="M8.5 16.43a5 5 0 0 1 7 0" />
    <path d="M5 12.86a10 10 0 0 1 5.17-2.69" />
    <path d="M19 12.86a10 10 0 0 0-2-1.52" />
    <path d="M2 8.82a15 15 0 0 1 4.18-2.64" />
    <path d="M22 8.82a15 15 0 0 0-11.29-3.76" />
    <path d="M12 20h.01" strokeWidth={2.5} />
    <path d="m2 2 20 20" />
  </svg>
);

function IconSlot({ children }: { children: ReactNode }) {
  const calm = useReducedMotion();
  return (
    <motion.span variants={calm ? ICON_CALM : ICON} initial="initial" animate="animate" exit="exit" className="inline-grid shrink-0 place-items-center overflow-hidden">
      {children}
    </motion.span>
  );
}

/* The words: the old ones leave upwards while the new ones rise in, and the button's width springs to the new words'
   width (measured from a hidden copy laid out the same way, so the last letter is never clipped). The drawing is the
   same with less motion asked for (only the animation changes), so the server's HTML always matches the browser's. */
function TextSlot({ value, children }: { value: string; children: ReactNode }) {
  const calm = useReducedMotion();
  const measure = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState<number>();
  const label = typeof children === "string" ? children : null;
  const parts = label === null ? null : units(label);

  /* measured again when the words change and when the page's font arrives (it changes the width) */
  useIsoLayoutEffect(() => {
    const el = measure.current;
    if (!el) return;
    /* the laid-out width (a press or a dialog's zoom does not change it), rounded up, never down: a fraction of a pixel
       short would cut the last letter */
    const keep = (px: number) => {
      const next = Math.ceil(px);
      setWidth((w) => (w === next || !next ? w : next));
    };
    keep(el.offsetWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => entry && keep(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);

  const laid = (key: string, cls: string) =>
    parts ? (
      parts.map((u, i) => (
        <span key={`${key}${i}`} className={cls}>
          {u.text}
        </span>
      ))
    ) : (
      children
    );

  return (
    /* a little room above and below inside the clip (taken back outside it), so Arabic letters that hang below the line
       (ج, ي) and marks above it are not cut */
    <motion.span
      dir="auto"
      initial={false}
      animate={{ width }}
      transition={calm ? { duration: 0 } : SPRING_SWAP}
      className="relative -my-[0.2em] inline-block overflow-hidden whitespace-nowrap py-[0.2em] align-bottom"
    >
      <span ref={measure} aria-hidden className="invisible inline-block whitespace-nowrap">
        {laid("m", "inline-block whitespace-pre")}
      </span>
      {label !== null && <span className="sr-only">{label}</span>}
      <AnimatePresence initial={false}>
        {parts ? (
          <motion.span key={value} aria-hidden initial="initial" animate="animate" exit="exit" className="absolute start-0 top-[0.2em] inline-block whitespace-pre">
            {parts.map((u, i) => (
              <motion.span
                key={i}
                custom={u.delay}
                variants={calm ? LETTER_CALM : LETTER}
                /* its own states: words that swap away and straight back come in again from where their exit stopped */
                initial="initial"
                animate="animate"
                exit="exit"
                className="inline-block whitespace-pre will-change-[opacity,filter,transform]"
              >
                {u.text}
              </motion.span>
            ))}
          </motion.span>
        ) : (
          <motion.span
            key={value}
            initial={calm ? { opacity: 0 } : { opacity: 0, y: 14, filter: BLUR }}
            animate={calm ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={calm ? { opacity: 0 } : { opacity: 0, y: -14, filter: BLUR }}
            transition={calm ? { duration: 0.15 } : SPRING_SWAP}
            className="absolute start-0 top-[0.2em] inline-block will-change-[opacity,filter,transform]"
          >
            {children}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.span>
  );
}

export type StatefulButtonProps = Omit<HTMLMotionProps<"button">, "children"> & {
  /** What the button shows. "loading" also stops it being pressed again. Default "idle". */
  state?: SaveState;
  /** Its own words, shown while idle */
  children: ReactNode;
  /** Default "Saving" / «جارٍ الحفظ» */
  loadingText?: ReactNode;
  /** Default "Saved" / «تم الحفظ» */
  successText?: ReactNode;
  /** Default "Try again" / «حاول مجددًا» */
  errorText?: ReactNode;
  /** Default "Check connection" / «تحقّق من الاتصال» (the save never reached the server) */
  offlineText?: ReactNode;
  /** An icon after the words, only while idle */
  icon?: ReactNode;
};

/** A save button that shows the save happening. Give it the page's own button classes in `className`. */
export function StatefulButton({ state = "idle", children, loadingText, successText, errorText, offlineText, icon, disabled, ...rest }: StatefulButtonProps) {
  const { lang } = usePrefs();
  const w = words[lang];
  const busy = state === "loading";
  const shown = state === "loading" ? (loadingText ?? w.loading) : state === "success" ? (successText ?? w.success) : state === "error" ? (errorText ?? w.error) : state === "offline" ? (offlineText ?? w.offline) : children;
  const key = typeof shown === "string" ? `${state}-${shown}` : state;

  return (
    /* its press is every button's (components/PressFeel.tsx) */
    /* only the colour changes on hover (the page's classes): a hover scale would blur the words */
    /* data-save-state: a failed save ("Try again", "Check connection") turns the button red, whatever its colour was
       (owner, 14 Dec 2026: red, not black; app/globals.css [data-save-state]) */
    <motion.button disabled={disabled || busy} aria-busy={busy} data-save-state={state} {...rest}>
      <span aria-live="polite" className="relative inline-flex items-center justify-center overflow-hidden align-middle">
        <AnimatePresence initial={false}>
          {state === "loading" && (
            <IconSlot key="loading">
              <Spinner />
            </IconSlot>
          )}
          {state === "success" && (
            <IconSlot key="success">
              <Tick />
            </IconSlot>
          )}
          {state === "error" && (
            <IconSlot key="error">
              <Cross />
            </IconSlot>
          )}
          {state === "offline" && (
            <IconSlot key="offline">
              <NoSignal />
            </IconSlot>
          )}
        </AnimatePresence>
        <TextSlot value={key}>{shown}</TextSlot>
        <AnimatePresence initial={false}>{state === "idle" && icon ? <IconSlot key="idle">{icon}</IconSlot> : null}</AnimatePresence>
      </span>
    </motion.button>
  );
}

/** The state of one save button, for a page that sends the save itself:
    `start()` as the request goes, `finish(ok)` when the server answered (or failed), and it goes back to idle after
    SAVE_RESULT_MS. A failure shows "Check connection" instead of "Try again" when the device is offline or a request
    could not reach the server since `start()` (connection.ts), so pages need not tell the two apart themselves. `run(job)` does both around a job that resolves true when the server kept it. `reset()` goes back to
    idle at once (a form that closed, a check that stopped the save before anything was sent). `afterSaved(fn)`: a form
    that closes once saved runs `fn` (its closing) after SAVED_CLOSE_MS, so "Saved" is seen first; never once the form
    is gone. */
export function useSaveState() {
  const [state, setState] = useState<SaveState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* connection.ts's count of requests that never reached the server, as it was when this save started */
  const missesAtStart = useRef<number | null>(null);
  /* which save the button shows: one begun before a `reset` (another item opened) or a newer save no longer ends it */
  const turn = useRef(0);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(
    () => () => {
      clear();
      if (closing.current) clearTimeout(closing.current);
    },
    [],
  );
  const start = useCallback(() => {
    clear();
    turn.current++;
    missesAtStart.current = connectionMisses();
    setState("loading");
  }, []);
  const finish = useCallback((ok: boolean) => {
    clear();
    const since = missesAtStart.current;
    missesAtStart.current = null;
    const noConnection = !ok && (deviceOffline() || (since !== null && connectionMisses() > since));
    setState(ok ? "success" : noConnection ? "offline" : "error");
    timer.current = setTimeout(() => setState("idle"), SAVE_RESULT_MS);
  }, []);
  const reset = useCallback(() => {
    clear();
    turn.current++;
    /* opened again meanwhile: the last save's closing is not this one's */
    if (closing.current) clearTimeout(closing.current);
    closing.current = null;
    setState("idle");
  }, []);
  const run = useCallback(
    async (job: () => Promise<boolean>) => {
      start();
      const mine = turn.current;
      let ok = false;
      try {
        ok = await job();
      } finally {
        if (turn.current === mine) finish(ok);
      }
      return ok;
    },
    [start, finish],
  );
  const afterSaved = useCallback((fn: () => void) => {
    if (closing.current) clearTimeout(closing.current);
    closing.current = setTimeout(fn, SAVED_CLOSE_MS);
  }, []);
  return { state, start, finish, reset, run, afterSaved };
}
