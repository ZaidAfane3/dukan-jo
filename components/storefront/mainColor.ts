import type { StorefrontConfig } from "./config";

/** A theme has a main color of its own, which the store draws before the store color: when he picks a color, the theme's
    buttons, bands and boxes in that color take it too. A theme whose main color is also its text color (black) changes
    only the main color and the buttons, never its words and dark bands. */
export function withMainColor(c: StorefrontConfig, color: string): StorefrontConfig {
  const was = c.theme.primary?.toLowerCase();
  if (!was || was === color.toLowerCase()) return c;
  const same = (v: unknown) => typeof v === "string" && v.toLowerCase() === was;
  const theme = { ...c.theme, primary: color, ...(same(c.theme.accent) ? { accent: color } : {}), ...(same(c.theme.buttonColor) ? { buttonColor: color } : {}) };
  const cards = same(c.cards.addColor) ? { ...c.cards, addColor: color } : c.cards;
  if (same(c.theme.text)) return { ...c, theme, cards };
  const grounds = new Set(["bg", "background", "panelColor", "accent", "cardBg"]);
  const swap = <T,>(v: T): T => (Array.isArray(v) ? (v.map(swap) as T) : v && typeof v === "object" ? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, grounds.has(k) && same(x) ? color : swap(x)])) as T) : v);
  return { ...c, theme, cards, sections: swap(c.sections), nav: { ...c.nav, ...(same(c.nav.activeColor) ? { activeColor: color } : {}), ...(same(c.nav.cartColor) ? { cartColor: color } : {}) }, footer: { ...c.footer, ...(same(c.footer.background) ? { background: color } : {}) }, announcement: { ...c.announcement, messages: c.announcement.messages.map((m) => (same(m.color) ? { ...m, color } : m)) } };
}
