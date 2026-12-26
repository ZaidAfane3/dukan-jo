import type { SectionConfig, StorefrontConfig } from "./config";

/* A theme's CSS (globals.css [data-sf-fx~="…"]) draws some things its own way: a fixed title size, round buttons, cards
   with no frame. The designer lets the merchant choose the same things, and the choice wins. The one way to say so: the
   part of the page a choice is for (the whole store, a block, one banner) names in data-sf-own the settings whose value
   is not the one its theme came with, and a rule of the theme that draws such a setting ends with
     :where(:not([data-sf-own~="shape"], [data-sf-own~="shape"] *))
   so it is there only until the merchant chooses something else, and is back when the theme's value is picked again.
   (:where adds nothing to a rule's weight.)
   The values each theme came with are below, as the themes' builds are too big for the store's pages; ownChoices.test.ts
   checks them against the builds and says what is missing.
   A setting a saved design lacks is never a choice: it is the theme's own look. So is a value the theme used to come
   with: when a theme's value changes, the earlier one stays beside it in a list, for the stores saved with it. */

type Value = string | number | boolean | undefined;
/* the settings of one place by their name in data-sf-own; a list: any of them is the theme's (the banners of a block) */
type Ships = Record<string, Value | Value[]>;

/* a color that is the store's main color changes with it (mainColor.ts), which is no choice of its own: "main" */
export const followsMain = (v: Value, primary: string): Value => (typeof v === "string" && v[0] === "#" && v.toLowerCase() === primary.toLowerCase() ? "main" : typeof v === "string" && v[0] === "#" ? v.toLowerCase() : v);

/** The name in data-sf-own of each store-wide setting */
const STORE: Record<string, (c: StorefrontConfig) => Value> = {
  radius: (c) => c.theme.radius,
  shape: (c) => c.theme.buttonShape,
  btntext: (c) => c.theme.buttonText,
  "title-size": (c) => c.theme.sectionTitleSize,
  "title-align": (c) => c.theme.titleAlign,
  "title-style": (c) => c.theme.titleStyle,
  "title-weight": (c) => c.theme.titleWeight,
  "title-font": (c) => c.theme.headingFont,
  lines: (c) => c.theme.hairlines,
  card: (c) => c.cards.style,
  pic: (c) => c.cards.image,
  price: (c) => followsMain(c.cards.priceColor || undefined, c.theme.primary),
  "foot-title": (c) => c.footer.sizes?.title,
  "foot-text": (c) => c.footer.sizes?.text,
  "foot-name": (c) => c.footer.sizes?.name,
  btnfill: (c) => followsMain(c.theme.buttonColor || undefined, c.theme.primary),
};

export const storeChoices = (c: StorefrontConfig): Named => Object.entries(STORE).map(([k, of]) => [k, of(c)]);

/* a block's settings, by their name in data-sf-own: every text's size, color, side and weight ("size:title"), and the others by their own names */
const KINDS = { sizes: "size", colors: "color" } as const;
const PLAIN = ["columns", "phoneColumns", "arrange", "edge", "ratio", "height", "width", "fullWidth", "textPos", "border", "borderColor", "align", "size", "buttonColor", "cardBg", "background", "tint"];
const ITEM = { titleSize: "size:title", textSize: "size:text", eyebrowSize: "size:eyebrow", titleColor: "color:title", textColor: "color:text", eyebrowColor: "color:eyebrow", position: "textPos", buttonStyle: "button", accent: "color:button", panelColor: "panelColor" } as const;
type Obj = Record<string, unknown>;
type Named = [name: string, value: Value][];
const named = (styles: unknown): Named =>
  Object.entries((styles ?? {}) as Record<string, { align?: string; bold?: boolean } | undefined>).flatMap(([k, v]): Named => [[`align:${k}`, v?.align], [`bold:${k}`, v?.bold]]);

/** What a block says about itself: its title (which is also the store's setting) and its own settings */
export function blockChoices(s: SectionConfig): Named {
  const o = s.settings as Obj;
  return [
    ["title-size", s.titleLook?.size], ["title-align", s.titleLook?.align], ["title-font", s.titleLook?.font], ["bg", s.bg],
    ...Object.entries(KINDS).flatMap(([k, name]): Named => Object.entries((o[k] ?? {}) as Record<string, Value>).map(([part, v]) => [`${name}:${part}`, v])),
    ...named(o.styles),
    ...PLAIN.map((k): [string, Value] => [k === "borderColor" ? "border" : k, o[k] as Value]),
  ];
}
/** What one banner of a block says about itself */
export function itemChoices(item: object): Named {
  const o = item as Obj;
  return [...Object.entries(ITEM).map(([k, name]): [string, Value] => [name, o[k] as Value]), ...named(o.styles)];
}

/* what the designer shows as picked when the theme says nothing: picking it is no other choice */
const USUAL: Record<string, Value> = { shape: "auto", btntext: "plain", "title-align": "start", "title-style": "bold", "title-weight": "bold", lines: false };
const differs = (v: Value, ship: Value | Value[]): boolean => {
  if (v === undefined || v === null || v === "") return false;
  const ships = Array.isArray(ship) ? ship : [ship];
  return !ships.includes(v) && !(v === false && ships[0] === undefined);
};
const names = (list: string[]) => [...new Set(list)].join(" ") || undefined;
const themeOf = (theme: StorefrontConfig["theme"]) => theme.fx?.map((x) => SHIPS[x]).find(Boolean);

/** What the design's theme came with for a store-wide setting its CSS draws */
export const cameWith = (theme: StorefrontConfig["theme"], name: string): Value => {
  const v = themeOf(theme)?.store[name];
  return Array.isArray(v) ? v[0] : v;
};
/** data-sf-own of the whole store (undefined: it is all as the theme came, or the design has no theme's CSS) */
export function storeOwn(c: StorefrontConfig): string | undefined {
  const ships = themeOf(c.theme)?.store;
  if (!ships) return undefined;
  return names(storeChoices(c).flatMap(([k, v]) => (k in ships && differs(v, ships[k] ?? USUAL[k]) ? [k] : [])));
}
/** data-sf-own of a block, and of each of its banners */
export function blockOwn(theme: StorefrontConfig["theme"], s: SectionConfig): { block?: string; items?: (string | undefined)[] } {
  const all = themeOf(theme);
  if (!all) return {};
  /* a copy the merchant made has the look of the block it was copied from */
  const ships = all.blocks[s.like ?? s.id] ?? {};
  const own = (list: Named) => names(list.flatMap(([k, v]) => (all.gives.includes(k) && differs(followsMain(v, theme.primary), ships[k]) ? [k] : [])));
  const items = s.type === "banners" ? s.settings.items?.map((b) => own(itemChoices(b))) : undefined;
  return { block: own(blockChoices(s)), ...(items?.some(Boolean) ? { items } : {}) };
}

/* What each theme came with, for the settings its CSS draws (by the theme's name in theme.fx). `gives`: what its CSS gives
   way for in a block; `blocks`: what came in them, by the block's id. Made from the builds; ownChoices.test.ts fails when one is missing or old. */
const SHIPS: Record<string, { store: Ships; gives: string[]; blocks: Record<string, Ships> }> = {
  riwaq: {
    store: { "title-align": "center", "title-weight": "regular", "title-font": "fraunces" },
    gives: ["background", "bg", "buttonColor", "cardBg", "columns", "title-align", "title-font"],
    blocks: {
      products: { columns: 3 },
      picks: { columns: 3 },
      collections: { columns: 4 },
      newsletter: { buttonColor: "main", background: "#e6e2d9" },
    },
  },
  wahj: {
    store: { radius: "none", "title-weight": "medium", card: "flat" },
    gives: ["background", "bg", "cardBg", "columns", "edge", "height", "textPos"],
    blocks: {
      hero: { height: "tall", textPos: "center" },
      types: { bg: "#5a5645", columns: 4 },
      clock: { background: "#fbf8ef" },
      products: { bg: "#efe5cb", columns: 4, edge: true },
      pair: { bg: "#dccb9f", height: "tall", textPos: ["top-start", "bottom-end"] },
      evening: { bg: "#5a5645", columns: 4 },
      late: { bg: "#1c1f19", height: "normal", textPos: "center" },
      wide: { bg: "#fbf8ef", height: "tall", textPos: "center" },
      fits: { bg: "#ffffff", columns: 4 },
      names: { bg: "#ffffff", columns: 4 },
      reviews: { bg: "#1c1f19" },
    },
  },
  nabd: {
    store: { radius: "md", card: "outline" },
    gives: ["background", "bg", "cardBg", "columns"],
    blocks: {
      categories: { columns: 4 },
      products: { columns: 4 },
      deals: { columns: 4 },
      day: { columns: 4 },
      beat: { background: "#121212" },
      "choice-1": { columns: 3 },
      "choice-2": { columns: 3 },
      guides: { columns: 3 },
      picks: { columns: 4 },
      newsletter: { background: "#eef4fb" },
    },
  },
  bareeq: {
    store: { radius: "md", shape: "soft", btntext: undefined, "title-weight": "regular", "title-font": "vazir", lines: false, "foot-title": 18, "foot-text": undefined, "foot-name": 40 },
    gives: ["background", "bg", "cardBg", "color:button", "columns", "edge", "phoneColumns", "ratio", "size:text", "size:title", "title-font"],
    blocks: {
      "bar-1": { background: "main" },
      slides: { ratio: "wide" },
      welcome: { bg: "#fbded3", "size:title": 30 },
      products: { columns: 2, phoneColumns: 1 },
      types: { columns: 6 },
      picks: { columns: 3, phoneColumns: 1 },
      perks: { bg: "#fdcfd2", columns: 4 },
      "wide-1": { "size:title": 44, "size:text": 24 },
      deals: { columns: 3, phoneColumns: 1 },
      "bar-2": { background: "#474747" },
      gift: { bg: "#f1f1f1", "size:title": 36 },
      lips: { columns: 2, phoneColumns: 1 },
      special: { bg: "#ffffff", "size:title": 36 },
      face: { columns: 3, phoneColumns: 1 },
      numbers: { columns: 3 },
      sale: { bg: "#fcd1c9", "size:title": 36 },
      news: { bg: "#ff6c84", columns: 3 },
      brushes: { columns: 3, phoneColumns: 1 },
      reasons: { bg: "#cff7ee", "size:title": 30 },
      eyes: { columns: 3, phoneColumns: 1 },
      nails: { columns: 2, phoneColumns: 1 },
      gifts: { columns: 2, phoneColumns: 1 },
      "bar-3": { background: "#f5d332" },
      makers: { bg: "#ffffff", columns: 4 },
      pay: { bg: "#ffffff", "size:title": 28 },
      "wide-2": { "size:title": 44, "size:text": 24, "color:button": "#f6cf3e" },
    },
  },
  mawja: {
    store: { radius: "md", shape: "soft", "title-style": "bold", "title-weight": undefined, "title-font": "baloo", card: "outline", pic: "square", price: "#1d1f1f" },
    gives: ["align", "background", "bg", "cardBg", "columns", "height", "price", "size:text", "size:title", "textPos", "title-font"],
    blocks: {
      hero: { "size:title": 48, height: "normal", textPos: "middle" },
      line: { background: "linear-gradient(90deg, #cab691, #80673c)" },
      types: { columns: 8 },
      wide: { height: "normal", "size:title": 36, "size:text": 16, textPos: "center" },
      products: { columns: 6 },
      solo: { bg: "#f3f4f6", columns: 2 },
      deal: { height: "normal", "size:title": 40, "size:text": 16, textPos: "bottom-start" },
      picks: { columns: 4 },
      pair: { height: "normal", "size:title": 30, "size:text": 16, textPos: "bottom-end" },
      story: { bg: "#f3f4f6", "size:title": 36, align: "start" },
      black: { bg: "#000000", height: "tall", textPos: "center" },
      perks: { bg: "#f3f4f6", align: "center", cardBg: "#ffffff" },
      fan: { bg: "#f6f6f6", columns: 5 },
      counts: { bg: "#f5fffd", "size:title": 30, align: "start" },
      numbers: { bg: "#f5fffd", columns: 4 },
      steps: { columns: 6 },
      "wide-2": { height: "normal", "size:title": 36, "size:text": 16, textPos: "center" },
      "side-1": { columns: 5 },
      "side-2": { columns: 5 },
      "side-3": { columns: 5 },
      deals: { columns: 5 },
      blue: { columns: 6, background: "#dcebfb" },
      points: { bg: "#000000", columns: 4 },
      trio: { height: "normal", "size:title": 30, "size:text": 16, textPos: "top-start" },
      articles: { columns: 4 },
      makers: { columns: 5 },
    },
  },
  raqmi: {
    store: { radius: "md", shape: "slight", btntext: undefined, "title-weight": undefined, card: "outline" },
    gives: ["background", "bg", "cardBg", "color:button", "columns"],
    blocks: {
      shelves: { columns: 4 },
      hero: { "color:button": "#ead8b1" },
      products: { columns: 6 },
      perks: { cardBg: "#3f2823" },
      beside: { columns: 3 },
      types: { columns: 4 },
      posters: { columns: 3 },
      numbers: { bg: "#3f2823" },
      squares: { columns: 3 },
      latest: { columns: 6 },
      longer: { columns: 6 },
    },
  },
  safra: {
    store: { radius: "md", shape: undefined, "title-weight": "medium", card: "shadow" },
    gives: ["background", "bg", "cardBg", "color:button", "columns", "height", "size:title"],
    blocks: {
      hero: { "size:title": 44, "color:button": "#013b2c" },
      latest: { columns: 3 },
      places: { columns: 3 },
      season: { "size:title": 30, "color:button": "#013b2c" },
      products: { columns: 3 },
      night: { bg: "#ecf2f2", "size:title": 30 },
      contact: { bg: "#ecf2f2" },
      parts: { "size:title": 26 },
      stays: { columns: 3 },
      moods: { height: "normal", "size:title": 30 },
      hours: { bg: "#ecf2f2", "size:title": 30 },
      "hours-boxes": { bg: "#ecf2f2", cardBg: "#4b6d63" },
      "hours-line": { bg: "#ecf2f2" },
      special: { bg: "#7ac1b3", "size:title": 30 },
      letter: { "size:title": 30 },
      services: { bg: "#4b6d63", "size:title": 30 },
      "services-1": { bg: "#4b6d63", cardBg: "#ffffff" },
      "services-2": { bg: "#4b6d63", cardBg: "#ffffff" },
      "services-line": { bg: "#4b6d63" },
      dates: { bg: "#f3f4f6", "size:title": 30 },
      "dates-boxes": { bg: "#f3f4f6", cardBg: "#ffffff" },
      "dates-line": { bg: "#f3f4f6" },
      why: { bg: "#314f45", "size:title": 30 },
    },
  },
  ghosn: {
    store: { radius: "md", shape: "round", "title-size": 35, "title-align": "start", "title-style": "bold", "title-weight": undefined, card: "shadow", btnfill: "main" },
    gives: ["align", "background", "bg", "cardBg", "columns", "edge", "size:title", "title-align", "title-size"],
    blocks: {
      cover: { "size:title": 52 },
      why: { align: "center" },
      categories: { "title-size": 30, "title-align": "center", columns: 6 },
      products: { "title-align": "center", bg: "#f6f6f5", columns: 4 },
      picks: { columns: 3, background: "#f7f9f8" },
      focus: { "size:title": 40, align: "start" },
      all: { columns: 4 },
      deals: { "title-align": "center", bg: "#f6f6f5", columns: 4 },
      journal: { bg: "#f7f9f8", columns: 4 },
      "social-photos": { columns: 4 },
      newsletter: { background: "#f6f6f5" },
      "cover-phone": { "size:title": 52 },
      lists: { bg: "#f6f6f5", columns: 4 },
    },
  },
  jawhar: {
    store: { radius: "none", shape: "round", btntext: undefined, "title-align": "center", "title-weight": "regular" },
    gives: ["background", "bg", "bold:title", "button", "cardBg", "columns", "panelColor", "size", "textPos", "title-align"],
    blocks: {
      line: { size: 14, background: "#d79d9e" },
      hero: { textPos: "middle" },
      types: { "title-align": "start", columns: [4, 3] },
      perks: { cardBg: "#f7f5ef" },
      products: { columns: 4 },
      black: { textPos: "bottom-start", button: "outline", panelColor: "#0d0d0e" },
      picks: { columns: 4 },
      day: { textPos: ["center", "middle"] },
      offers: { columns: 4 },
      reviews: { "title-align": "start" },
      words: { size: "lg" },
      looks: { columns: 4 },
      colors: { columns: 4 },
      makers: { "title-align": "start", columns: 5 },
      white: { columns: 4 },
      numbers: { cardBg: "#f7f5ef" },
      classics: { columns: 4 },
      kinds: { columns: 4 },
      mine: { columns: 4 },
      past: { bg: "#f3f4f6", textPos: "center", button: "outline" },
      latest: { "title-align": "start", columns: 4 },
    },
  },
  nada: {
    store: { radius: "md", shape: "round", "title-weight": "medium" },
    gives: ["align", "background", "bg", "cardBg", "columns", "edge", "size:button", "size:title"],
    blocks: {
      hero: { "size:title": 48 },
      products: { columns: 4, edge: true },
      lines: { "size:title": 40, align: "center" },
      "story-1": { bg: "linear-gradient(180deg, #ffffff, #fff7ec)", "size:title": 24, align: "start" },
      "story-2": { bg: "linear-gradient(180deg, #fff7ec, #ffeee6)", "size:title": 24, align: "start" },
      "story-3": { bg: "linear-gradient(180deg, #ffeee6, #ffffff)", "size:title": 24, align: "start" },
      "kind-words": { background: "#ffffff" },
      kinds: { bg: "linear-gradient(323deg, #fff5c3, #bbdcff)", columns: 6 },
      "banners-title": { "size:title": 40, align: "center" },
      banners: { "size:title": 32 },
      offers: { columns: 4 },
      "offer-words": { background: "#ffd2f9" },
      sale: { bg: "#dcf3ff", "size:title": 24, align: "start" },
      reviews: { bg: "linear-gradient(307deg, #eae3ff, #eae3ff, #ffd1d7, #ffd1d7)" },
      picks: { columns: 2 },
      quote: { bg: "#f9f3bb", "size:title": 32, align: "center" },
      "perks-title": { "size:title": 40, align: "center" },
      perks: { align: "start" },
      community: { "size:title": 40, align: "start" },
      "set-words": { background: "#ffd2f9" },
      sets: { bg: "linear-gradient(141deg, #fbfecb, #ffd1d7)", columns: 4 },
      questions: { bg: "#f2f2f2" },
      read: { columns: 4 },
    },
  },
  lamsa: {
    store: { radius: "none", shape: "square", "title-weight": undefined },
    gives: ["align", "background", "bg", "buttonColor", "cardBg", "columns"],
    blocks: {
      band: { bg: "#ede3e1", align: "center" },
      products: { columns: 4 },
      perks: { align: "start", cardBg: "#ffffff" },
      newsletter: { buttonColor: "main" },
    },
  },
  atyab: {
    store: { radius: "md", shape: "slight", btntext: undefined, "title-size": 36, "title-align": "center", "title-style": "bold", "title-weight": undefined, pic: "portrait" },
    gives: ["background", "bg", "cardBg", "color:button", "columns", "size:button", "title-align", "title-size"],
    blocks: {
      ribbon: { background: "main" },
      categories: { columns: 8 },
      products: { columns: 4 },
      mosaic: { columns: 4 },
      offers: { columns: 4 },
      night: { columns: 2 },
      perks: { cardBg: "#ffffff" },
      nature: { columns: 4 },
      "band-cards": { bg: "#0e0f0f", columns: 4 },
      oils: { columns: 2 },
      gifts: { columns: 2 },
    },
  },
  bayti: {
    store: { radius: "none", shape: "slight", btntext: undefined, "title-style": "bold", "title-weight": undefined, "title-font": "vazir", btnfill: undefined },
    gives: ["background", "bg", "border", "cardBg", "columns", "title-font"],
    blocks: {
      types: { columns: 8 },
      products: { columns: 5 },
      perks: { border: ["thin", "#f0f0f0"], cardBg: "#ffffff" },
      band: { bg: "#f5f5f5" },
      room: { columns: [2, 3] },
      offers: { columns: 5 },
      "bar-1": { background: "main" },
      ways: { columns: 4 },
      quick: { border: "none" },
      row: { bg: "#f5f5f5", columns: 5 },
      best: { columns: 5 },
      spaces: { columns: 3 },
      rooms: { columns: 5 },
      sets: { columns: 4 },
      ring: { columns: 8 },
      "bar-2": { background: "#78877e" },
      "half-1": { columns: 2 },
      "half-2": { columns: 2 },
      journal: { columns: 3 },
      latest: { columns: 4 },
    },
  },
  hadiya: {
    store: { radius: "none", shape: "slight" },
    gives: ["background", "bg", "cardBg", "color:button", "columns", "size:title", "tint"],
    blocks: {
      line: { background: "main" },
      types: { columns: 5 },
      products: { columns: 4 },
      loved: { bg: "#fbf4f2", columns: 4 },
      occasions: { columns: 6 },
      tabs: { columns: 4 },
      why: { "size:title": 40 },
      reasons: { cardBg: "#ffffff" },
      ask: { "size:title": 24 },
      "offer-wrapped": { bg: "#fbf4f2" },
      team: { columns: 4 },
      "offer-clay": { bg: "#fbf4f2" },
      only: { columns: 4 },
    },
  },
  souq: {
    store: { radius: "md", shape: "soft", btntext: undefined, "title-size": 30, "title-style": "bold", "title-weight": undefined, card: "outline", pic: "portrait", price: undefined },
    gives: ["background", "bg", "border", "cardBg", "columns", "price", "textPos", "title-size"],
    blocks: {
      hero: { textPos: "center" },
      line: { background: "#222222" },
      categories: { columns: [5, 6] },
      products: { columns: 4 },
      banners: { textPos: "top-start" },
      deals: { "title-size": 40, bg: "#f8f8f8", columns: 4 },
      picks: { columns: 3, background: "#fdf4e3" },
      pair: { textPos: "bottom-start" },
      features: { bg: "#f8f8f8" },
      perks: { bg: "#f8f8f8", border: "none", cardBg: "#f8f8f8" },
      reviews: { bg: "#222222" },
      help: { bg: "#fdf4e3" },
      newsletter: { background: "#f8f8f8" },
      "hero-phone": { textPos: "bottom-start" },
      "banners-phone": { textPos: "bottom-start" },
      shoes: { textPos: "center" },
      "shoes-phone": { textPos: "bottom-start" },
      stripes: { textPos: "center" },
      "stripes-phone": { textPos: "bottom-start" },
      mosaic: { columns: 4 },
      more: { columns: 4 },
      rail: { textPos: "bottom-center" },
      kids: { columns: 3, background: "#f8f8f8" },
      play: { textPos: "center" },
      "play-phone": { textPos: "bottom-start" },
      special: { columns: 6 },
      articles: { columns: 4 },
      beach: { textPos: "center" },
      "beach-phone": { textPos: "bottom-start" },
      row: { columns: 6 },
      outfit: { bg: "#fdf4e3" },
    },
  },
  anaqa: {
    store: { radius: "none", shape: "round", btntext: undefined, "title-weight": "medium", "foot-title": 20, "foot-name": 34 },
    gives: ["background", "bg", "cardBg", "columns", "size:title"],
    blocks: {
      hero: { "size:title": 24 },
      types: { columns: 3 },
      products: { columns: 3 },
      season: { "size:title": 36 },
      exclusive: { columns: 3 },
      set: { bg: "#f8f8f8", "size:title": 30 },
      winter: { "size:title": 30 },
      selected: { columns: 3 },
      gallery: { columns: 3 },
      why: { "size:title": 34 },
      more: { columns: 3 },
      offers: { bg: "#fafafa", columns: 3 },
      single: { bg: "#f8f8f8", "size:title": 30 },
    },
  },
  haqiba: {
    store: { radius: "none", shape: "square", btntext: undefined, "title-weight": "regular" },
    gives: ["background", "bg", "bold:title", "button", "cardBg", "columns", "ratio"],
    blocks: {
      products: { columns: 4 },
      kinds: { columns: 3 },
      picks: { columns: 4 },
      perks: { cardBg: "#efefef" },
      best: { columns: 4 },
      types: { columns: 4 },
      sets: { ratio: "standard" },
      latest: { columns: 4 },
    },
  },
  raneen: {
    store: { radius: "md", shape: "round", btntext: undefined, "title-size": 32, "title-style": "bold", "title-weight": undefined },
    gives: ["align", "background", "bg", "cardBg", "columns", "edge", "height", "ratio", "size", "size:title", "textPos", "title-size"],
    blocks: {
      types: { bg: "#efefef", columns: [4, 6] },
      hero: { bg: "#efefef", "size:title": 56, textPos: "center" },
      sides: { bg: "#efefef", height: "normal", "size:title": 24, textPos: "bottom-start" },
      perks: { bg: "#efefef", align: "start" },
      words: { "size:title": 40, align: "center" },
      best: { columns: 5 },
      flash: { size: 24, background: "#ffc573" },
      collections: { columns: 4 },
      products: { columns: [5, 3] },
      slides: { ratio: "standard" },
      again: { columns: 6 },
      deals: { columns: 5 },
      story: { "size:title": 40, align: "start" },
      promo: { "size:title": 28, textPos: "bottom-center" },
      chips: { align: "center", size: "sm" },
      why: { bg: "#efefef", "size:title": 40, align: "start" },
      reasons: { bg: "#efefef", align: "center", cardBg: "#ffffff" },
      newsletter: { background: "#a5502f" },
      new: { columns: 5 },
      band: { bg: "#5a8db3", "size:title": 40, align: "start" },
      match: { "size:title": 40, align: "start" },
      brands: { columns: 4 },
    },
  },
  wishah: {
    store: { radius: "md", shape: "round", btntext: undefined, "title-align": "center", "title-weight": undefined, btnfill: "main" },
    gives: ["align", "background", "bg", "cardBg", "columns", "title-align"],
    blocks: {
      welcome: { background: "#806f68" },
      kinds: { columns: 4 },
      season: { columns: 4 },
      winter: { columns: 4, "title-align": "start" },
      products: { bg: "#f7f6f5", columns: 4 },
      model: { bg: "#9f947a", align: "center" },
      fabrics: { columns: 6 },
      perks: { bg: "#242424", align: "start", cardBg: "#242424" },
      scarves: { columns: 4 },
      deals: { "title-align": "start", columns: 4 },
      story: { align: "start" },
    },
  },
  zayy: {
    store: { radius: "md", shape: "soft", "title-weight": undefined },
    gives: ["background", "bg", "border", "buttonColor", "cardBg", "columns"],
    blocks: {
      "bar-1": { background: "main" },
      types: { columns: 6 },
      beside: { columns: 4 },
      products: { columns: 5 },
      mosaic: { columns: 4 },
      "bar-2": { background: "main" },
      "bar-3": { background: "main" },
      bags: { columns: 4 },
      season: { bg: "#f8f7f4" },
      steps: { columns: 5 },
      wall: { columns: 4 },
      basics: { columns: 4 },
      story: { bg: "#f8f7f4" },
      perks: { border: ["thin", "main"], cardBg: "#f8f7f4" },
      newsletter: { buttonColor: "#f8f7f4" },
      tall: { columns: 4 },
      journal: { columns: 3 },
    },
  },
  farha: {
    store: { radius: "md", shape: "square", btntext: undefined, "title-weight": undefined, card: "shadow" },
    gives: ["background", "bg", "cardBg", "color:button", "columns", "edge", "phoneColumns"],
    blocks: {
      hero: { "color:button": "#004956" },
      kinds: { columns: 5 },
      latest: { columns: 2, phoneColumns: 1 },
      band: { bg: "#e2b84c" },
      products: { columns: 4, phoneColumns: 2 },
      picks: { columns: 4, phoneColumns: 2 },
      deals: { columns: 4, phoneColumns: 2 },
      brands: { columns: 6 },
      reviews: { bg: "linear-gradient(90deg, #fbe6ba, #60d8f5, #fbe6ba)" },
      trousers: { columns: 4, phoneColumns: 2 },
      toys: { columns: 4, phoneColumns: 2 },
    },
  },
  layan: {
    store: { radius: "md", shape: undefined, btntext: undefined, "title-style": "bold", "title-weight": undefined, pic: "portrait" },
    gives: ["background", "bg", "button", "buttonColor", "cardBg", "color:button", "columns"],
    blocks: {
      line: { background: "#000000" },
      new: { columns: 4 },
      products: { columns: 5 },
      looks: { columns: 5 },
      best: { columns: 4 },
      band: { button: "outline", "color:button": "#ffffff" },
      wall: { columns: 4 },
      types: { columns: 5 },
      offer: { button: "outline", "color:button": "#ffffff" },
      "side-1": { columns: 4 },
      "side-2": { columns: 4 },
      arrived: { columns: 5 },
      numbers: { columns: 4 },
      week: { columns: 2 },
      two: { button: "outline", "color:button": "#ffffff" },
      reasons: { cardBg: "#ffffff" },
      newsletter: { buttonColor: "main" },
    },
  },
  hattaf: {
    store: { radius: "none", shape: "square", btntext: undefined, "title-size": 44, "title-align": "start", "title-style": "bold", "title-weight": undefined, "title-font": "oswald", btnfill: "#1f1f1f" },
    gives: ["background", "bg", "cardBg", "columns", "edge", "height", "phoneColumns", "textPos", "title-align", "title-font", "title-size"],
    blocks: {
      deals: { columns: 3, phoneColumns: 1 },
      teams: { columns: 4 },
      types: { columns: 3 },
      offer: { height: "tall", textPos: "bottom-start" },
      products: { columns: 3, phoneColumns: 2 },
      panels: { height: "normal", textPos: "center" },
      best: { columns: 3, phoneColumns: 1 },
      reviews: { bg: "#5a6d7c" },
      journal: { columns: 4 },
      moments: { columns: 4 },
    },
  },
  khatwa: {
    store: { radius: "none", shape: "square", btntext: undefined, "title-align": "start", "title-weight": "regular", "foot-title": 24, "foot-name": 30, btnfill: undefined },
    gives: ["background", "bg", "cardBg", "columns", "size", "size:title", "title-align"],
    blocks: {
      hero: { "size:title": 36 },
      categories: { "title-align": "center", columns: 4 },
      line: { size: 47, background: "main" },
      products: { columns: 4 },
      feature: { columns: [4, 2] },
      story: { "size:title": 28 },
      reviews: { "title-align": "center" },
      occasion: { columns: 4 },
      collections: { "title-align": "center", columns: 4 },
      types: { columns: 4 },
      blog: { "title-align": "center", columns: 3 },
      band: { bg: "#f3f4ed", "size:title": 24 },
      welcome: { background: "#ffffff" },
    },
  },
  majlis: {
    store: { radius: "none", shape: "square", btntext: undefined, "title-align": "start", "title-weight": "regular", price: undefined },
    gives: ["background", "bg", "bold:title", "button", "cardBg", "columns", "price", "title-align"],
    blocks: {
      rooms: { columns: 6 },
      picks: { columns: 4 },
      story: { bg: "#f9f9f9" },
      products: { columns: 4 },
      newsletter: { background: "#2a211b" },
      names: { background: "#f9f9f9" },
      looks: { columns: 3 },
      pair: { button: "filled" },
      words: { background: "#ffffff" },
      cards: { button: "outline" },
      perks: { bg: "#f9f9f9" },
      journal: { columns: 4 },
      gallery: { bg: "#f9f9f9", columns: 6 },
    },
  },
  masar: {
    store: { radius: "none", shape: "slight", btntext: "spaced", "title-style": "light", "title-weight": "regular", "title-font": "newsreader", lines: true, "foot-title": 12, "foot-name": 40 },
    gives: ["background", "bg", "button", "cardBg", "columns", "title-font"],
    blocks: {
      products: { columns: 4 },
      campaign: { button: "filled" },
      collections: { columns: 3 },
      limited: { columns: 3 },
      bestsellers: { columns: 4 },
      trending: { columns: 3 },
      season: { button: "filled" },
      stories: { columns: 4 },
    },
  },
};
