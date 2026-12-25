/* What the store draws where he chose nothing: the "Auto" colors and the usual sizes the designer's boxes show for a block.
   Worked out as storefront/sections.tsx and storeVars.ts do it, so a box never shows a color or a size the store does not
   have (autoLook.test.tsx draws the store and compares). */

import type { Banner, SectionConfig, StorefrontConfig } from "../storefront/config";
import { bannerInk, bannerSurface, contrast, hex, legibleOn, mix, stopsOf } from "../storefront/footerColors";
import { onColor } from "../storefront/parts";
import { videoOf } from "../storefront/video";

type Theme = StorefrontConfig["theme"];
type HeroSettings = Extract<SectionConfig, { type: "hero" }>["settings"];

export type BlockLook = {
  /* the page's background, and what the block itself sits on (its own Section background's first color, or the page's) */
  page: string;
  ground: string;
  primary: string;
  /* the words, titles and accent on that ground; `accent` is the plain one, `accentOnPage` the one that reads on the page */
  text: string;
  title: string;
  accent: string;
  accentOnPage: string;
  /* the page's text as he chose it: a box with a color of its own (a panel, a sticker, a card) works its words out from it */
  rawText: string;
  /* the buttons on pictures: his own color, "" for the usual white */
  button: string;
};

/** `band`: the block's own Section background (none: the page's) */
export function blockLook(theme: Theme, storeColor: string, band?: string): BlockLook {
  const primary = theme.primary || storeColor || "#ae72ff";
  const rawText = theme.text || "#1c1a17";
  const on = band && stopsOf(band).length ? band : theme.background;
  const text = legibleOn(rawText, on);
  const accent = theme.accent || primary;
  return {
    page: theme.background,
    ground: on === theme.background ? on : stopsOf(on)[0],
    primary,
    text,
    title: legibleOn(theme.titleColor || rawText, on, text),
    accent,
    accentOnPage: legibleOn(accent, theme.background, legibleOn(rawText, theme.background)),
    rawText,
    button: hex(theme.buttonColor),
  };
}

export type HeroPart = "title" | "subtitle" | "eyebrow" | "price" | "detail" | "button";

/** The usual size of each text of the cover, by its layout */
export function heroSizes(s: Pick<HeroSettings, "layout" | "fullWidth" | "height" | "box">): Record<HeroPart, number> {
  const rest = { price: 26, detail: 13 };
  if (s.layout === "orbit") return { ...rest, title: 80, subtitle: 18, eyebrow: 22, price: 20, button: 15 };
  if (s.layout === "pop") return { ...rest, title: 80, subtitle: 20, eyebrow: 34, button: 16 };
  if (s.layout === "split") return { ...rest, title: s.fullWidth ? 100 : 48, subtitle: s.fullWidth ? 24 : 15, eyebrow: 34, button: 15 };
  /* a height of his own is no longer the tall cover */
  const tall = s.height === "tall" && !s.box?.height;
  return { ...rest, title: tall ? 56 : 36, subtitle: tall ? 17 : 15, eyebrow: 13, button: 14 };
}

const pictured = (b?: HeroSettings["backgrounds"][number]) => (b?.kind === "image" && !!b.image) || (b?.kind === "video" && !!videoOf(b.video));

/** The color of each text of the cover while he has chosen none */
export function heroAuto(s: HeroSettings, look: BlockLook, key: HeroPart): string {
  if (s.layout === "pop") return key === "title" ? look.title : key === "button" ? look.ground : key === "eyebrow" ? legibleOn(look.rawText, s.popColors?.sticker || "#ffe36e") : look.text;
  if (s.layout === "orbit") {
    const gold = s.popColors?.accent || look.primary;
    if (key === "title") return look.title;
    if (key === "eyebrow") return look.accentOnPage;
    if (key === "button") return legibleOn(look.page, gold, onColor(gold));
    return key === "subtitle" && hex(look.text) && hex(look.ground) ? mix(hex(look.text), hex(look.ground), 0.8) : look.text;
  }
  const first = s.backgrounds?.[0];
  if (s.layout === "split") {
    const panel = s.panelColor || (!first || first.kind === "color" ? first?.color || look.primary : look.primary);
    const light = onColor(panel) !== "#ffffff";
    /* the panel's words: the page's text color where it reads on the panel, else the page text's rule (surfaceInk) */
    const text = legibleOn(look.rawText, panel);
    if (key === "button") return light ? onColor(look.primary) : look.button ? onColor(look.button) : "#3c1c54";
    return key === "eyebrow" && light ? legibleOn(look.accent, panel, text) : text;
  }
  /* the white cover button's own words: the Royal purple the store gives them; his button color has its own */
  if (key === "button") return look.button ? onColor(look.button) : "#3c1c54";
  return pictured(first) ? "#ffffff" : onColor(first?.color || look.primary);
}

/** The color of a promo banner's texts, and of its button, while he has chosen none */
export function bannerAuto(b: Banner, look: BlockLook, storeColor: string, key: "words" | "eyebrow" | "button"): string {
  const surface = bannerSurface(b, look.primary, storeColor);
  if (b.variant === "card") return stopsOf(surface).length ? legibleOn(look.rawText, surface) : look.text;
  if (b.panel === "light" || b.panel === "dark") {
    if (key === "words") return bannerInk(b, look.primary, storeColor);
    if (key === "eyebrow") {
      /* the small line takes the banner's button color where it reads on the panel, else the panel's words color */
      if (b.accent) return legibleOn(b.accent, surface, bannerInk(b, look.primary, storeColor));
      return legibleOn(look.accent, surface, legibleOn(look.rawText, surface));
    }
    /* an outline button is drawn in words' color, so in the accent as it reads on the panel */
    return b.buttonStyle === "outline" ? legibleOn(look.accent, surface, legibleOn(look.rawText, surface)) : look.accent;
  }
  return key === "button" ? look.button || "#ffffff" : bannerInk(b, look.primary, storeColor);
}

/** Which of a banner's button settings the store uses: a color card has one shape of button; with no text background the
    button is the store's own (white, or his button color) unless the words sit in the middle, and there an outline needs a
    color of its own. "" when it does something, else what is missing. */
export function bannerButtonIdle(b: Banner): { color: "" | "place"; style: "" | "card" | "place" | "color" } {
  if (b.variant === "card") return { color: "", style: "card" };
  if (b.panel === "light" || b.panel === "dark") return { color: "", style: "" };
  if (b.position !== "center") return { color: "place", style: "place" };
  return { color: "", style: b.accent ? "" : "color" };
}

/** The line under the store's name, in the header: the accent, kept readable on a header with a background of its own
    (readableOn in parts.tsx, as a plain color) */
export function taglineAuto(accent: string, headBg: string, headInk: string): string {
  const [a, bg, ink] = [hex(accent), hex(headBg), hex(headInk)];
  if (!a || !bg || !ink) return accent;
  const ratio = contrast(a, bg);
  return ratio >= 4.5 ? a : mix(a, ink, ratio >= 3 ? 0.55 : ratio >= 2 ? 0.4 : 0.25);
}
