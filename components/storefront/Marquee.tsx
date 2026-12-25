"use client";

import { useLayoutEffect, useRef, useState } from "react";

/* Words that slide across in one line, over and over (the words strip and the announcement bar's ticker): two halves that
   are the same side by side, moved by one half (globals.css dk-marquee). Each half holds as many copies of the words as
   fill the strip, whatever its width, so no empty gap ever passes. */

/** How many copies of the words one half needs: `base` at least, more where the strip (`width`) is wider than that */
export const marqueeCopies = (width: number, one: number, base: number): number =>
  width > 0 && one > 0 ? Math.min(400, Math.max(base, Math.ceil(width / one))) : base;

/** `base`: the copies it starts with, and `seconds` how long those take to pass; more copies take longer, so the words keep
    their speed. `children`: one copy of the words (its number, and which half it is in). */
export function Marquee({ base, seconds, rtl, dir, className = "", style, ribbon, children }: { base: number; seconds: number; rtl: boolean; /* the direction the words are read in */ dir?: "rtl" | "ltr"; className?: string; style?: React.CSSProperties; /* marked for the themes' own rules (globals.css data-sf-ribbon) */ ribbon?: boolean; children: (copy: number, half: "a" | "b") => React.ReactNode }) {
  const strip = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLDivElement>(null);
  const [need, setNeed] = useState(base);
  const n = Math.max(base, need);
  useLayoutEffect(() => {
    const el = strip.current, half = first.current;
    if (!el || !half) return;
    const measure = () => {
      const want = marqueeCopies(el.getBoundingClientRect().width, half.getBoundingClientRect().width / Number(half.dataset.copies), 1);
      /* one copy too many stays, so a width right on the edge never flips between two counts */
      if (el.offsetWidth) setNeed((now) => (want > now || want < now - 1 ? want : now));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(half);
    return () => ro.disconnect();
  }, []);
  const half = (k: "a" | "b") => (
    <div ref={k === "a" ? first : undefined} data-copies={n} dir={dir} className="flex shrink-0 items-center" aria-hidden={k === "b"}>
      {/* a screen reader hears the words once */}
      {Array.from({ length: n }, (_, r) => <div key={r} className="flex shrink-0 items-center" aria-hidden={r > 0 || undefined}>{children(r, k)}</div>)}
    </div>
  );
  return (
    <div ref={strip} dir="ltr" data-sf-ribbon={ribbon ? "" : undefined} className={`dk-ticker overflow-hidden ${className}`} style={style}>
      <div className={`dk-marquee flex w-max ${rtl ? "dk-marquee-rev" : ""}`} style={{ "--dk-d": `${Math.round(seconds * (n / base) * 10) / 10}s` } as React.CSSProperties}>
        {half("a")}
        {half("b")}
      </div>
    </div>
  );
}
