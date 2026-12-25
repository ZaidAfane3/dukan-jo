"use client";

import { useEffect, useState, type CSSProperties, type RefObject } from "react";

/* The dashboard's own colour names set to the store's, for what is drawn in a store with them: the date picker's popover
   (drawn outside the store's elements, so it can't read their variables) and the upload box (ReturnRequest.tsx): the store's colour for the picked day, its text colour for the words */
const triple = (c: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return "";
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
/* the store's colour thinned with white, as channels */
const wash = (c: string, part: number) => {
  const t = triple(c);
  return t && t.split(" ").map((x) => Math.round(255 - (255 - Number(x)) * part)).join(" ");
};
export function useStoreTone(el: RefObject<HTMLElement | null>, ready: boolean): CSSProperties | undefined {
  const [tone, setTone] = useState<CSSProperties>();
  useEffect(() => {
    if (!el.current) return;
    const s = getComputedStyle(el.current);
    const v = (k: string) => s.getPropertyValue(k).trim();
    const primary = v("--sf-primary");
    const text = v("--sf-text");
    if (!primary) return;
    setTone({
      "--dp-sel": primary,
      "--dp-on-sel": v("--sf-on") || "#fff",
      "--dp-band": `color-mix(in srgb, ${primary} 14%, white)`,
      "--dp-band-h": `color-mix(in srgb, ${primary} 24%, white)`,
      ...(triple(text) ? { "--dk-ink": triple(text) } : {}),
      ...(triple(v("--sf-primarytext") || primary) ? { "--primary": triple(v("--sf-primarytext") || primary) } : {}),
      ...(triple(primary) ? { "--lavender": triple(primary), "--lavender-wash": wash(primary, 0.1), "--lavender-wash-2": wash(primary, 0.18) } : {}),
      fontFamily: s.fontFamily,
    } as CSSProperties);
  }, [el, ready]);
  return tone;
}
