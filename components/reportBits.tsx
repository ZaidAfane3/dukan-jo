"use client";

import { useEffect, useId, useRef } from "react";
import { MERCHANT_MONEY, moneyDecimals } from "./moneyText";
import { percentChange } from "./storeNumbers";

/* Small pieces the home page (Dashboard.tsx), Abandoned carts and Reports share. They live here, not in Reports.tsx, so
   the pages that only need a counting number or a refresh button don't load the whole Reports page with them. */

/** Small seeded random generator, so a given seed always gives the same numbers. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The bar or point of a chart that is pointed at, only while the chart still has it. A tap keeps its place on a phone, so
    a shorter period (a year, then this month) can come with a place past its last day: nothing is pointed at then. */
export const pointed = (at: number | null, points: number): number | null => (at !== null && at >= 0 && at < points ? at : null);

/** Decimals for a percentage: one when it has a tenth, none when it is whole (0%, 25%, never 0.0% or 25.0%) */
export const pctDecimals = (v: number) => (Number.isInteger(Math.round(v * 10) / 10) ? 0 : 1);

/* how long a number takes to count to its new value */
const COUNT_MS = 800;

/** A number that counts from the one shown to its new value, slowing down at the end. Done with the browser's own
    animation frames (no animation library to load). */
export function AnimatedNumber({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  /* the number on screen now, so a new value counts on from there */
  const shown = useRef(0);
  const show = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  useEffect(() => {
    const from = shown.current;
    let raf = 0;
    let start = 0;
    const step = (t: number) => {
      if (!start) start = t;
      const p = Math.min(1, (t - start) / COUNT_MS);
      /* ease out: fast at first, slow at the end */
      const v = from + (value - from) * (1 - Math.pow(1 - p, 3));
      shown.current = v;
      if (ref.current) ref.current.textContent = show(v);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, decimals]);
  return <span ref={ref}>{show(0)}</span>;
}

export function Money({ value, currency }: { value: number; currency: string }) {
  return (
    <span dir="ltr" className="inline-flex items-baseline gap-1.5">
      <AnimatedNumber value={value} decimals={moneyDecimals(value, MERCHANT_MONEY)} />
      <small className="text-[0.45em] font-bold opacity-70">{currency}</small>
    </span>
  );
}

/** Refresh icon: spins while the widget reloads. `title`: its tooltip when it says more than its name (the home page's
    "Updated at 14:05" after a refresh) */
export function RefreshButton({ busy, onClick, label, title }: { busy: boolean; onClick: () => void; label: string; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label={label}
      title={title ?? label}
      className="grid h-8 w-8 place-items-center rounded-full text-primary transition hover:bg-primary/10 disabled:cursor-progress"
    >
      <svg viewBox="0 0 24 24" className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12A9 9 0 0 1 18.5 5.8L21 8" />
        <path d="M21 3v5h-5M3 21v-5h5" />
      </svg>
    </button>
  );
}

/** What a figure's «?» says: its name in bold, one or two plain sentences, and where it applies how it is worked out
    (the formula's parts, with "=", "+", "−", "×", "÷" between them) */
export type HelpInfo = { title: string; desc: string; formula?: string[] };

const OPS = new Set(["=", "+", "−", "×", "÷"]);

/**
 * The "?" next to a figure on the Reports pages. Hover it, focus it with the keyboard, or tap it to see what the number
 * means and, where it applies, how it is worked out; Escape lets go. `align` "end": the card opens toward the start side
 * from the "?" (a "?" near the end of a narrow panel: the report file's column picker), so it stays inside.
 */
export function InfoTip({ info: h, align = "start" }: { info: HelpInfo; align?: "start" | "end" }) {
  const tipId = useId();
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-describedby={tipId}
        aria-label={h.title}
        onKeyDown={(e) => e.key === "Escape" && (e.currentTarget as HTMLButtonElement).blur()}
        className="grid h-5 w-5 place-items-center rounded-full bg-primary/20 text-[11px] font-bold text-primary outline-none transition hover:bg-ink hover:text-onink focus-visible:ring-2 focus-visible:ring-primary"
      >
        ?
      </button>
      <span
        id={tipId}
        role="tooltip"
        className={`pointer-events-none invisible absolute ${align === "end" ? "end-0" : "start-0"} top-full z-30 mt-2 w-72 max-w-[80vw] translate-y-1 rounded-xl border border-fg/15 bg-card p-4 text-start font-normal opacity-0 shadow-2xl transition duration-200 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100`}
      >
        <span className="block text-sm font-bold">{h.title}</span>
        <span className="mt-2 block text-sm leading-relaxed text-muted">{h.desc}</span>
        {h.formula && (
          <span className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-soft px-3 py-2 text-xs font-semibold">
            {h.formula.map((part, i) =>
              OPS.has(part) ? (
                <span key={i} aria-hidden className={part === "−" ? "text-rose-500" : part === "+" ? "text-success" : part === "×" || part === "÷" ? "text-primary" : "text-muted"}>{part}</span>
              ) : (
                <span key={i}>{part}</span>
              ),
            )}
          </span>
        )}
      </span>
    </span>
  );
}

/** Whether a change is good news, bad news or none: a rise is good, a fall bad, except on a figure where lower is better
    (`lowerIsBetter`: discounts, costs, refund or cancellation rate, orders with no courier), where a rise is
    bad and a fall good. The one rule every change badge on the Reports pages is coloured by. */
export const changeTone = (value: number, lowerIsBetter = false): "good" | "bad" | "flat" =>
  value === 0 ? "flat" : value > 0 !== lowerIsBetter ? "good" : "bad";

/** A figure's change from the period before, as the Reports page's change badges show it: a whole percent, rounded
    once, half away from zero, from the exact pair of amounts (storeNumbers.ts percentChange(now, before, 0)); null when
    there is nothing earlier (or no figure) to compare with. The one change every Change badge is fed. */
export const changeOf = (now: number | null, before: number | null): number | null =>
  now === null || before === null ? null : percentChange(now, before, 0);

/** The Reports page's change badge (components/reports.css .rp-delta): "+18%" up, "−4%" down, green when that is good
    news and red when it is bad (changeTone); `value` the whole percent from changeOf, printed as it is (never rounded a
    second time); null: nothing earlier to compare with, so no badge (a made-up % would be wrong), only `none` for
    screen readers */
export function Change({ value, none, lowerIsBetter }: { value: number | null; none: string; lowerIsBetter?: boolean }) {
  if (value === null) return <span className="rp-sr">{none}</span>;
  const r = value === 0 ? 0 : value;
  return <span className={`rp-delta ${changeTone(r, lowerIsBetter)}`}>{`${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r)}%`}</span>;
}
