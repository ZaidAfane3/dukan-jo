"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/* Copying and saying so (CopyButton.tsx has where it comes from), without the animation of the glyph and the words */

export type CopyState = "idle" | "copied" | "error";

/* how long "Copied" stays before the button goes back to "Copy" */
const RESET_MS = 1800;

/** Copies text. When the browser refuses the clipboard (an http address, an embedded page, an old browser) it tries the
    older way with a hidden box (Arc's lib/use-copy-feedback writeClipboard, which also works on an iPhone). Resolves to
    whether it worked, so no page ever claims a copy that didn't happen. Call it from a press. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* refused: the older way below */
  }
  try {
    const active = document.activeElement as HTMLElement | null;
    const selection = document.getSelection();
    const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i)) : [];
    const box = document.createElement("textarea");
    box.value = text;
    /* off screen but drawn (an iPhone won't select inside a hidden box), where the page is scrolled to so nothing jumps,
       and 16px so an iPhone doesn't zoom */
    box.style.cssText = `position:absolute;left:-9999px;top:${window.scrollY || document.documentElement.scrollTop}px;width:1px;height:1px;font-size:16px;border:0;padding:0;margin:0;`;
    document.body.appendChild(box);
    /* an iPhone ignores select() on a text box, so it gets a selection over an editable box for an instant (too short
       for the keyboard to open); other browsers take select() */
    box.contentEditable = "true";
    box.readOnly = false;
    const range = document.createRange();
    range.selectNodeContents(box);
    selection?.removeAllRanges();
    selection?.addRange(range);
    box.select();
    box.setSelectionRange(0, text.length);
    box.contentEditable = "false";
    box.readOnly = true;
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    box.remove();
    /* put back what was selected and focused before, so the keyboard stays on the button that was pressed */
    if (selection) {
      selection.removeAllRanges();
      ranges.forEach((r) => selection.addRange(r));
    }
    active?.focus?.({ preventScroll: true });
    return ok;
  } catch {
    return false;
  }
}

/** The copy state for a control that draws its own button: "copied" or "error" for a moment, then "idle" again.
    `key` tells which of many rows was copied (a table of coupons); `pulse` counts the copies, so copying the same
    thing twice draws the tick again. */
export function useCopyFeedback(duration = RESET_MS) {
  const [state, setState] = useState<CopyState>("idle");
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reset = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setState("idle");
    setActiveKey(null);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const copy = useCallback(
    async (value: string, key = "default") => {
      if (timer.current) clearTimeout(timer.current);
      const ok = await copyToClipboard(value);
      setActiveKey(key);
      setState(ok ? "copied" : "error");
      if (ok) setPulse((n) => n + 1);
      timer.current = setTimeout(reset, duration);
      return ok;
    },
    [duration, reset],
  );

  return { state, activeKey, pulse, copy, reset };
}

/** What a screen reader hears after a copy, said politely once (the button's own name stays "Copy ..."). */
export function CopyStatus({ state, copied, failed }: { state: CopyState; copied: string; failed: string }) {
  return (
    <span role="status" aria-live="polite" className="sr-only">
      {state === "copied" ? copied : state === "error" ? failed : ""}
    </span>
  );
}

/* The icon's two colours, as every Bastah icon (two-tone: an outline and one pale shape under it), set here so the
   glyph looks the same in every button: outline Dark / tint Lavender tint (the root tokens) */
const TWO_TONE = "[--icon-line:rgb(var(--dark))] [--icon-tint:rgb(var(--lavender-tint))]";

/** The glyph's place, the same with and without its animation */
export function GlyphFrame({ state, size, className, children }: { state: CopyState; size: number; className: string; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      data-state={state}
      style={{ width: size, height: size }}
      className={`relative grid shrink-0 place-items-center ${TWO_TONE} ${state === "error" ? "text-rose-600" : "text-[color:var(--icon-line)]"} ${className}`}
    >
      {children}
    </span>
  );
}
export const TICK = "M8 12.4l2.8 2.8L16.2 9.6";
/** What it shows in each state. `tick`: one that draws itself (CopyButton.tsx) */
export function GlyphDrawing({ state, size, tick = <path d={TICK} /> }: { state: CopyState; size: number; tick?: ReactNode }) {
  const svg = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return state === "copied" ? (
    <svg {...svg} className="block overflow-visible">
      <circle cx="12" cy="12" r="9" stroke="none" className="fill-[var(--icon-tint)]" />
      <circle cx="12" cy="12" r="9" />
      {tick}
    </svg>
  ) : state === "error" ? (
    <svg {...svg} className="block overflow-visible">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5" />
      <path d="M12 16.2h.01" />
    </svg>
  ) : (
    <svg {...svg} className="block overflow-visible">
      <rect x="9" y="9" width="12" height="12" rx="2.5" stroke="none" className="fill-[var(--icon-tint)]" />
      <rect x="9" y="9" width="12" height="12" rx="2.5" />
      <path d="M5 15c-1.1 0-2-.9-2-2V5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2" />
    </svg>
  );
}
/** The glyph with nothing moving: where its animation is not loaded (yet) */
export const StillGlyph = ({ state, size = 20, className = "" }: { state: CopyState; pulse?: number; size?: number; className?: string }) => (
  <GlyphFrame state={state} size={size} className={className}>
    <GlyphDrawing state={state} size={size} />
  </GlyphFrame>
);
