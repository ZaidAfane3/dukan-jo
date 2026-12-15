/* Stores are always light (owner, 15 Dec 2026: "There shouldn't be any dark mode for stores, delete that option completely").
   Like Dukkan's own dashboard, a store page has no dark version: its page background is a light color and its text a dark one.
   The designer only takes such colors (ColorPicker `accept`), the saved design is checked with the same rule wherever it is
   read or kept (safeDesign.ts, the server's save in app/api/store), and a design saved before this rule (or by hand) is drawn
   with the light background and dark text of the starter design (StorefrontTheme).
   A picture or video behind the page is covered by at least PAGE_VEIL_MIN of the (light) page color, so a dark picture can't
   make the page dark either.
   Dark ELEMENTS on the page stay: the words ribbon, a newsletter block, a dark label on a tile, a banner's dark frosted panel,
   dark buttons, a dark footer or announcement bar. They are parts of a light page, not a dark mode.
   Plain TypeScript with no browser APIs, so the server runs the very same rule. */

import { defaultConfig, type StorefrontConfig } from "./config";

/* The darkest a page background can be: WCAG relative luminance (0 black … 1 white). #d3d6dc, the darkest of the designer's
   page swatches, is about 0.66; a mid grey (#b4b4b4) about 0.46. */
export const PAGE_BG_MIN_LUMINANCE = 0.45;
/* The lightest the page text can be. With the background above, text and page always differ by at least 3.3 : 1. */
export const PAGE_TEXT_MAX_LUMINANCE = 0.1;
/* The least of the page color laid over a picture or video behind the page (percent). 60 is the starter design's own. */
export const PAGE_VEIL_MIN = 60;

/* What a design that broke the rule is drawn with: the starter design's light page and dark text */
export const LIGHT_PAGE_BG = defaultConfig.theme.background;
export const DARK_PAGE_TEXT = defaultConfig.theme.text;

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
/** The colors of a design color: one hex color ("#abc" too), or every stop of a gradient of them. None for "" or anything else. */
function colorsOf(v: unknown): string[] {
  if (typeof v !== "string") return [];
  const t = v.trim();
  const one = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t);
  if (one) return [one[1].length === 3 ? one[1].split("").map((c) => c + c).join("") : one[1]];
  return t.startsWith("linear-gradient(") ? (t.match(/#([0-9a-f]{6})\b/gi) ?? []).map((x) => x.slice(1)) : [];
}
const lum = (h: string) => {
  const n = parseInt(h, 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};

/** Whether a page background is light enough (every stop of a gradient). "" (the theme's own) counts as light. */
export function isLightPageBg(v: unknown): boolean {
  const c = colorsOf(v);
  return c.every((h) => lum(h) >= PAGE_BG_MIN_LUMINANCE);
}
/** Whether the page text is dark enough. "" counts as dark. */
export function isDarkPageText(v: unknown): boolean {
  const c = colorsOf(v);
  return c.every((h) => lum(h) <= PAGE_TEXT_MAX_LUMINANCE);
}

/** A design made to follow the rule: a dark page background becomes the light one, light page text the dark one, and the veil
    over a page picture at least PAGE_VEIL_MIN. The same object when it already follows it (so nothing draws again). Takes any
    design-shaped object (the server checks the raw saved JSON with it); anything that is not one comes back as it is. */
export function lightPage<T>(design: T): T {
  if (!design || typeof design !== "object") return design;
  const d = design as unknown as Partial<StorefrontConfig>;
  const th = d.theme && typeof d.theme === "object" ? d.theme : undefined;
  const pb = d.pageBackground && typeof d.pageBackground === "object" ? d.pageBackground : undefined;
  const badBg = !!th && !isLightPageBg(th.background);
  const badText = !!th && !isDarkPageText(th.text);
  const lowVeil = !!pb && typeof pb.veil === "number" && pb.veil < PAGE_VEIL_MIN;
  if (!badBg && !badText && !lowVeil) return design;
  return {
    ...d,
    ...(th && (badBg || badText) ? { theme: { ...th, ...(badBg ? { background: LIGHT_PAGE_BG } : {}), ...(badText ? { text: DARK_PAGE_TEXT } : {}) } } : {}),
    ...(pb && lowVeil ? { pageBackground: { ...pb, veil: PAGE_VEIL_MIN } } : {}),
  } as unknown as T;
}
