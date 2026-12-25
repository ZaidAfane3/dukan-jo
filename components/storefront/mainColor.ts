import { themes } from "../themes";
import type { StorefrontConfig } from "./config";

/* Fills that follow the main color: a theme's buttons in every theme; its bands, boxes and lines when the main color is
   not also the color of its text. Any other color a theme writes in its main color is of words. */
const BUTTONS = new Set(["buttonColor", "addColor"]);
const FILLS = new Set(["bg", "background", "panelColor", "accent", "cardBg", "borderColor", "activeColor", "cartColor", "backgrounds.color", "messages.color"]);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const hexOf = (v: unknown) => (typeof v === "string" ? v.toLowerCase() : "");
/** Black, or a grey so dark that words in it are black words */
const blackish = (hex: string) => {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return Math.max(...rgb) <= 0x50 && Math.max(...rgb) - Math.min(...rgb) <= 0x10;
};

/* A design as its theme makes it: on a store and with the sample content (Bastah's own copies). The theme is the one named
   in theme.fx, which stays with the design wherever it goes: tried in the designer, copied, or sold from Diwan. */
let made: Map<string, StorefrontConfig[]> | null = null;
function builds(c: StorefrontConfig): StorefrontConfig[] {
  made ??= new Map();
  const t = themes.find((x) => (c.theme.fx as string[] | undefined)?.includes(x.id));
  if (!t) return [];
  if (!made.has(t.id)) made.set(t.id, [false, true].map((samples) => t.build("en", { samples })));
  return made.get(t.id)!;
}

/** A theme has a main color of its own, which the store draws before the store color: when a merchant picks a color, what
    the theme itself drew in its main color takes it too: buttons, bands, boxes, and words such as the store name and the
    prices. That is read from how the theme was made and never from the colors in use, so white, black or any color tried on
    the way changes nothing else. What the merchant colored since keeps its color, and black words stay black: a theme whose
    main color is also its text color changes only the main color and the buttons. */
export function withMainColor(c: StorefrontConfig, color: string): StorefrontConfig {
  const was = hexOf(c.theme.primary);
  if (!was || was === color.toLowerCase()) return c;
  const now = { ...c, theme: { ...c.theme, primary: color } };
  const from = builds(c);
  const main = hexOf(from[0]?.theme.primary);
  if (!main) return now;
  const ink = main === hexOf(from[0].theme.text), words = !ink && !blackish(main);
  const follows = (key: string, at: string) => BUTTONS.has(key) || (FILLS.has(key) || FILLS.has(at) ? !ink : words);
  /* `v` with what is in the main color changed, where the theme (`then`: the same part of its builds) has it in its own.
     `list`: the name of the list a row is in */
  const walk = <T,>(v: T, then: unknown[], list = ""): T => {
    if (Array.isArray(v)) {
      /* a row is found by its picture, as the merchant may have moved it; else by its place */
      return v.map((x, i) => walk(x, then.flatMap((b) => (Array.isArray(b) ? [(isObj(x) && x.image && b.find((y) => isObj(y) && y.image === x.image)) || b[i]] : [])), list)) as T;
    }
    if (!isObj(v)) return v;
    const same = then.filter(isObj);
    if (!same.length) return v;
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => {
        if (x && typeof x === "object") return [k, walk(x, same.map((b) => b[k]), Array.isArray(x) ? k : list)];
        return [k, hexOf(x) === was && follows(k, `${list}.${k}`) && same.some((b) => hexOf(b[k]) === main) ? color : x];
      }),
    ) as T;
  };
  const part = <K extends keyof StorefrontConfig>(k: K): StorefrontConfig[K] => walk(c[k], from.map((b) => b[k]));
  const { fx, text, background, ...look } = c.theme;
  return {
    ...now,
    /* the accent is a button color in every theme; the page and its text are never the main color's */
    theme: { ...walk(look, from.map((b) => b.theme)), ...(fx ? { fx } : {}), text, background, primary: color, ...(ink && hexOf(look.accent) === was && hexOf(from[0].theme.accent) === main ? { accent: color } : {}) },
    cards: part("cards"),
    /* (the links are the merchant's) */
    nav: walk(c.nav, from.map(({ nav: { activeColor, cartColor } }) => ({ activeColor, cartColor }))),
    header: part("header"),
    identity: part("identity"),
    footer: walk(c.footer, from.map((b) => ({ background: b.footer.background, text: b.footer.text }))),
    /* the bar above the header is the merchant's own, but for a message the theme itself wrote (a sample) */
    announcement: { ...c.announcement, messages: c.announcement.messages.map((m, i) => (m.text.en.trim() || m.text.ar.trim() ? walk(m, from.map((b) => b.announcement.messages[i]).filter((b) => b && b.text.en === m.text.en && b.text.ar === m.text.ar), "messages") : m)) },
    /* a block the merchant copied follows like the one it was made from */
    sections: c.sections.map((s) => ({ ...s, settings: walk(s.settings, from.flatMap((b) => b.sections.filter((x) => x.id === (s.like ?? s.id) && x.type === s.type).map((x) => x.settings))) }) as typeof s),
  };
}
