import type { CSSProperties } from "react";
import { fontFamily, headingFamily, radiusValue, type StorefrontConfig } from "./config";
import { legibleOn } from "./footerColors";
import { onColor, readableOn } from "./parts";

/* A store's colours, corners and fonts as the --sf-* variables its parts are drawn with: the store itself
   (StorefrontTheme.tsx) and the return page a paused store still opens (PausedReturns.tsx). `text` and `title`: his own
   colours, unless they vanish on his background (the same colour, or too close): then automatic ones that read. */
export function storeVars(theme: StorefrontConfig["theme"], storeColor: string): { text: string; title: string; vars: CSSProperties } {
  const primary = theme.primary || storeColor;
  const text = legibleOn(theme.text, theme.background);
  const title = legibleOn(theme.titleColor || text, theme.background, text);
  const vars = {
    "--sf-primary": primary,
    "--sf-on": onColor(primary),
    "--sf-bg": theme.background,
    "--sf-text": text,
    "--sf-title": title,
    "--sf-r": radiusValue[theme.radius],
    /* The same choice of corners, for the other shapes: big cards and blocks, the pictures inside them, and buttons and pills */
    "--sf-r2": { none: "0px", md: "16px", xl: "28px" }[theme.radius],
    "--sf-ri": { none: "0px", md: "8px", xl: "20px" }[theme.radius],
    "--sf-pill": { none: "0px", md: "12px", xl: "999px" }[theme.radius],
    /* the buttons on the big picture and the banners: his own shape, or the corners' choice */
    "--sf-btn": theme.buttonShape ? { round: "999px", soft: "10px", square: "0px" }[theme.buttonShape] : { none: "0px", md: "12px", xl: "999px" }[theme.radius],
    "--sf-accent": theme.accent || primary,
    /* The sale badges, sale prices and the basket count: his sale color, or the store color */
    "--sf-sale": theme.saleColor || primary,
    "--sf-onsale": onColor(theme.saleColor || primary),
    /* the sale and accent colors when they color words: kept readable on the page's background */
    "--sf-saletext": readableOn(theme.saleColor || primary, theme.background, text),
    "--sf-primarytext": readableOn(primary, theme.background, text),
    "--sf-accenttext": readableOn(theme.accent || primary, theme.background, text),
    "--sf-heading": headingFamily(theme),
    background: theme.background,
    color: text,
    fontFamily: fontFamily[theme.font] || undefined,
  } as CSSProperties;
  return { text, title, vars };
}
