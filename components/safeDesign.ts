/* The store design (StorefrontConfig) made safe to keep and to show.

   A saved design comes from the merchant's browser today and from the server later, and either can be edited by hand, so it is
   never trusted: every part is checked against the shape in storefront/config.ts. Wrong types are dropped (the starter design
   fills them back in), lists are cut to a sane length, numbers are kept in range, links can only be web addresses, store pages,
   sections, e-mail or phone numbers, pictures can only be uploaded picture data or the platform's own files, and colors can only
   be hex colors or a gradient of them, so no value can load something from another site or run anything.

   Plain TypeScript with no browser APIs, so the backend can run the very same rules on every design it receives. */

import { ANNOUNCE_MESSAGES_MAX, ANNOUNCE_TEXT_MAX, cartAfters, cartParts, productPageParts, cartStyles, defaultConfig, CATEGORY_TITLE, FILTER_KEYS, HERO_TITLE_MAX, HERO_TITLE_MIN, FOOTER_SIZES, productPageStyles, newBanners, newChips, newCollection, newContact, newFaq, FAQ_ROWS_MAX, newNewsletter, newVideo, newRibbon, newSlides, newTextSection, newTiles, type SectionConfig, type SectionType, type StorefrontConfig, ANNOUNCE_LEAD_MAX, BAR_LINK_MAX, BAR_LINKS_MAX, themeFx } from "./storefront/config";
import { cutText, isMediaUrl, normalizeHex, safeUrl } from "./safe";
import { NAV_MENU_CARDS_MAX, NAV_MENU_LINKS_MAX, NAV_MENU_NAME_MAX, NAV_MENU_SUB_MAX, withNavKeys } from "./storefront/config";
import { GRID_CATEGORIES_MAX, GRID_PICKS_MAX, HERO_PICKS_MAX, MAX_LICENSES, ROW_PICKS_MAX, SECTIONS_MAX } from "./storefront/config";
import { isPageAddress, PAGE_ADDRESSES_KEPT } from "./pageAddress";
import { CATEGORY_LINK_MAX, categoryLink } from "./storefront/categoryLinks";
import { MOVE_KEY } from "./storefront/moveKeys";
import { isDarkPageText, isLightPageBg, PAGE_VEIL_MIN } from "./storefront/lightPage";
import { okRichLink, RICH_BLOCKS_MAX, RICH_ITEMS_MAX, RICH_MAX, RICH_RUNS_MAX, type Align, type Line, type RichBi, type RichDoc, type Run } from "./richDoc";
import { isObj } from "./isObj";

type Spec = (v: unknown, i: number) => unknown;
type Obj = Record<string, unknown>;


/* ------------------------------ values ------------------------------ */

/** Text as typed, without control characters, invisible spaces and direction overrides (they can hide or reverse what a
    visitor reads). Line breaks, direction marks and isolates (LRM/RLM, LRI/PDI around a phone number), ZWJ/ZWNJ and emoji stay. */
export function cleanWords(v: unknown, max: number): string | undefined {
  if (typeof v === "number" && Number.isFinite(v)) v = String(v);
  if (typeof v !== "string") return undefined;
  // eslint-disable-next-line no-control-regex
  return cutText(withoutTags(v.replace(/\r\n?/g, "\n").replace(/\t/g, " ").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u2028\u2029\u202a-\u202e\ufeff]/g, "")), max);
}

/* Text shaped like an HTML tag (<script>, <img onerror=...>, </b>, <!-- -->) is taken out of the store's words. Every
   page shows them as plain text (React escapes them), so this changes nothing on screen; it keeps markup from ever being
   stored, in case a later page or email puts these words in as HTML (testing round NF-1). A "<" that does not open a
   tag ("<3", "a < b") stays. Repeated until nothing is left, so "<scr<b>ipt>" can't become "<script>". */
const TAG = /<\/?[A-Za-z!][^<>]*>/g;
export function withoutTags(s: string): string {
  for (let i = 0; i < 10 && TAG.test(s); i++) {
    TAG.lastIndex = 0;
    s = s.replace(TAG, "");
  }
  TAG.lastIndex = 0;
  return s;
}

const text = (max: number): Spec => (v) => cleanWords(v, max);
/* a text's place in the design and a fingerprint of its words ("sections[#hero].settings.title~1a2b3c4d"): names, ids, dots,
   brackets, # and ~, nothing else */
const textPlace: Spec = (v) => (typeof v === "string" && /^[\w#.\[\]:~-]{1,300}$/.test(v) ? v : undefined);

const E = () => ({ en: "", ar: "" });
/** A text in both languages. A plain string counts for both; anything else that is there becomes empty words. */
const bi = (max = 300): Spec => (v) => {
  if (v === undefined) return undefined;
  if (typeof v === "string") {
    const s = cleanWords(v, max) ?? "";
    return { en: s, ar: s };
  }
  if (!isObj(v)) return E();
  return { en: cleanWords(v.en, max) ?? "", ar: cleanWords(v.ar, max) ?? "" };
};
const para = bi(4000);

const bool: Spec = (v) => (typeof v === "boolean" ? v : undefined);

const oneOf = (...list: readonly (string | number)[]): Spec => (v) => (list.includes(v as string | number) ? v : undefined);

const num = (min: number, max: number, int = false): Spec => (v) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) return undefined;
  const c = Math.min(max, Math.max(min, n));
  return int ? Math.round(c) : c;
};
const size = num(8, 200); /* the designer's own steppers go up to 200 px */
const seconds = num(1, 60, true);
const productId = num(-1e12, 1e12, true);

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const GRADIENT = /^linear-gradient\(\s*-?\d{1,3}deg(?:\s*,\s*#[0-9a-f]{6}){2,4}\s*\)$/i;
/** A color: "#aabbcc" ("#abc" is written out in full, as the store draws only full codes), a gradient of such colors
    (see gradientOf/flowingOf), or "" for the theme's own. Nothing else, so a color can never carry other CSS such as url(...). */
export function safeDesignColor(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  if (HEX.test(t)) return t.length === 4 ? normalizeHex(t) ?? undefined : t;
  return t === "" || GRADIENT.test(t) ? t : undefined;
}
const color: Spec = safeDesignColor;
/* Stores are always light (storefront/lightPage.ts): a dark page background or light page text is dropped, and the starter
   design's light page and dark text take its place (storage.ts merge) */
const pageBg: Spec = (v) => { const c = safeDesignColor(v); return c !== undefined && isLightPageBg(c) ? c : undefined; };
const pageText: Spec = (v) => { const c = safeDesignColor(v); return c !== undefined && isDarkPageText(c) ? c : undefined; };

const DATA_PIC = /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i;
const OWN_FILE = /^\/(?!\/)[^\s"'`\\<>()]*$/;
/** A picture: picture data uploaded in the designer (never SVG: designer/image.ts turns every upload into PNG, JPEG, GIF or WebP), or a file of the platform itself ("/demo/..."). An address on another site,
    javascript:, data: of other kinds and anything that could break out of a CSS url() become "". */
export function safePicture(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  if (t === "") return "";
  if (t.length > 16_000_000) return "";
  return DATA_PIC.test(t) || (OWN_FILE.test(t) && !t.includes("..")) ? t : "";
}
const pic: Spec = safePicture;

/** Where a button or a menu item leads (see resolveLink and linkProps): a page of the store ("page:5"), a part of the page (its id),
    a web address, an e-mail, a phone number, or a mailto:/tel:/sms:/whatsapp: link. Anything else (javascript:, data:, an address
    with a user name and password, a protocol-relative "//site") becomes "", or the full https address for "//site". */
export function safeDesignLink(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  /* Browsers ignore tabs and line breaks inside a link ("java\tscript:"), so they go before anything is checked */
  const t = (cleanWords(v.replace(/[\t\n\r]/g, ""), 500) ?? "").trim();
  if (!t) return "";
  if (/^page:\d{1,12}$/.test(t)) return t;
  /* a product of the store ("product:12", storefront/categoryLinks.ts) */
  if (/^product:\d{1,12}$/i.test(t)) return t.toLowerCase();
  /* a category of the store ("cat:Women", storefront/categoryLinks.ts): its name as he wrote it, quotes too ("Women's":
     category names keep them, records.ts cleanCategory), as the store matches it against its categories. It is only ever
     text React escapes or an address built with URLSearchParams, never raw HTML or CSS; < > (which no category name
     has) still make it "" */
  if (/^cat:/i.test(t)) {
    const name = t.slice(4).trim().slice(0, CATEGORY_LINK_MAX);
    return name && !/[<>]/.test(name) ? categoryLink(name) : "";
  }
  if (/^[\w-]{1,60}$/.test(t)) return t;
  if (/^(?:mailto|tel|sms|whatsapp):[^\s<>"'`]+$/i.test(t)) return t;
  if (/^[^\s@:/]+@[^\s@:/]+\.[^\s@:/]+$/.test(t)) return t;
  if (/^\+?[\d\s\-().]{7,24}$/.test(t)) return t;
  if (/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^https?:/i.test(t) && !/^[a-z0-9.-]+:\d+(\/|$)/i.test(t)) return "";
  const u = safeUrl(t);
  if (!u) return "";
  return t.startsWith("//") ? u : t;
}
const link: Spec = safeDesignLink;

/** A social account: a handle ("@name" or "name") or a link to the profile. */
const social: Spec = (v) => {
  if (typeof v !== "string") return undefined;
  const t = (cleanWords(v, 200) ?? "").trim();
  return /^@?[\w.-]{1,60}$/.test(t) ? t : safeDesignLink(t);
};

/** An id used as an anchor (#id) and as a key: letters, digits, _ and -. */
const ID = /^[\w-]{1,80}$/;
const id: Spec = (v) => (typeof v === "string" && ID.test(v) ? v : undefined);
/** A list item's own name (tiles, chips): kept when it has one, made when it has none, so the designer can follow it when the list is reordered */
const itemKey: Spec = (v) => id(v, 0) ?? `k${Math.random().toString(36).slice(2, 10)}`;

/* ------------------------------ shapes ------------------------------ */

/* An announcement message. Older stores were given the instruction "Write a short message for your visitors here" as the
   message itself when they turned the bar on; it was never theirs, so it is read as no message. */
const oldAnnouncement = new Set(["Write a short message for your visitors here", "اكتب هنا رسالة قصيرة لزوّار متجرك"]);
const messageText: Spec = (v, i) => {
  const b = bi(ANNOUNCE_TEXT_MAX)(v, i) as { en: string; ar: string } | undefined;
  return b && { en: oldAnnouncement.has(b.en.trim()) ? "" : b.en, ar: oldAnnouncement.has(b.ar.trim()) ? "" : b.ar };
};

/** An object with only the keys of its shape, each checked. `base` fills what is missing or wrong (for the parts the store must have). */
function obj(shape: Record<string, Spec>, base?: () => Obj): Spec {
  return (v) => {
    if (!isObj(v)) return undefined;
    const out: Obj = base ? base() : {};
    for (const k of Object.keys(shape)) {
      const x = shape[k](v[k], 0);
      if (x !== undefined) out[k] = x;
    }
    return out;
  };
}

/** A list cut to `max`, with the items that are not of the right kind left out. */
const list = (item: Spec, max: number): Spec => (v) => {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, max).map((x, i) => item(x, i)).filter((x) => x !== undefined);
};

/** Where a picture sits in its frame. All three numbers or nothing. */
const pos: Spec = (v) => {
  if (!isObj(v)) return undefined;
  const x = num(-100, 100)(v.x, 0), y = num(-100, 100)(v.y, 0), zoom = num(0.5, 3)(v.zoom, 0);
  return x === undefined || y === undefined || zoom === undefined ? undefined : { x, y, zoom };
};
const textStyle = obj({ align: oneOf("right", "center", "left"), bold: bool, italic: bool });

const themeFonts = ["readex", "plex", "elegant", "cairo", "tajawal", "baloo", "messiri", "almarai", "kufi", "fraunces", "instrument", "inter", "newsreader", "mono", "prompt", "work", "geist", "harmattan", "oswald", "rubik", "archivo", "vazir", "epilogue"] as const;
const heroFont = oneOf("", ...themeFonts, "ruqaa", "lemonada", "amiri");
const displayFont = oneOf("default", "ruqaa", "lemonada", "amiri");

/** A link of the menu or the footer. One without an id gets one from its place in the list. */
const tab: Spec = (v, i) => {
  if (!isObj(v)) return undefined;
  const t = obj({ id, label: bi(), link, visible: bool, by: id })(v, i) as Obj;
  return { id: t.id ?? `link-${i}`, label: t.label ?? E(), link: t.link ?? "", visible: t.visible ?? true, ...(t.by ? { by: t.by } : {}) };
};

const column: Spec = (v, i) => {
  if (!isObj(v)) return undefined;
  const c = obj({ id, kind: oneOf("about", "pages", "contact", "social", "licenses", "custom"), visible: bool, title: bi(), links: list(tab, 30), byHim: bool, by: id })(v, i) as Obj;
  if (!c.kind) return undefined;
  return { ...c, id: c.id ?? `col-${i}`, visible: c.visible ?? true };
};

/* The settings of each kind of section. Kept complete by the type below: a setting added to SectionConfig must be added here. */
type SettingsOf<T extends SectionType> = Extract<SectionConfig, { type: T }>["settings"];
type Shapes = { [T in SectionType]: { [K in keyof Required<SettingsOf<T>>]: Spec } };

const heroBg = obj({ kind: oneOf("color", "image", "video"), color, image: pic, video: text(300), pos, title: bi(), subtitle: para, button: bi(), link, textPos: oneOf("center", "bottom-start", "bottom-center", "middle") }, () => ({ kind: "color", color: "", image: "" }));
const sizesOf = (...keys: string[]) => obj(Object.fromEntries(keys.map((k) => [k, size])));
const colorsOf = (...keys: string[]) => obj(Object.fromEntries(keys.map((k) => [k, color])));
const stylesOf = (...keys: string[]) => obj(Object.fromEntries(keys.map((k) => [k, textStyle])));

const shapes: Shapes = {
  hero: {
    title: bi(), subtitle: para, button: bi(), backgrounds: list(heroBg, 12), autoplay: bool, seconds, showCards: bool,
    layout: oneOf("banner", "split", "pop", "orbit"), photo: pic, photoSide: oneOf("start", "end"), photo2: pic, link, link2: link,
    photoPos: pos, photo2Pos: pos, sticker: bi(), accentWord: bi(), popColors: colorsOf("accent", "blob", "sticker"), eyebrow: bi(),
    price: text(60), size: bi(), button2: bi(), panelColor: color, fullWidth: bool, textPos: oneOf("center", "bottom-start", "bottom-center", "middle"),
    height: oneOf("normal", "tall"), shade: bool, orbs: bool, box: obj({ width: num(320, 1600, true), height: num(160, 1000, true), unlinked: bool }), titleFont: heroFont, cardIds: list(productId, HERO_PICKS_MAX),
    cardLook: obj({ arrange: oneOf("fan", "row", "single"), frame: oneOf("card", "bare"), shape: oneOf("portrait", "square", "round"), showName: bool }),
    styles: stylesOf("title", "subtitle", "eyebrow"),
    colors: colorsOf("title", "subtitle", "eyebrow", "price", "detail", "button"),
    /* the title between HERO_TITLE_MIN and HERO_TITLE_MAX (an older save may have 8 to 200) */
    sizes: obj({ title: num(HERO_TITLE_MIN, HERO_TITLE_MAX), subtitle: size, eyebrow: size, price: size, detail: size, button: size }),
  },
  perks: { items: list(obj({ title: bi(), desc: para, icon: oneOf("truck", "shield", "returns", "gift", "clock", "chat", "image"), image: pic }, () => ({ icon: "truck", title: E(), desc: E() })), 12), align: oneOf("start", "left", "center", "right"), cardBg: color, border: oneOf("none", "thin", "thick"), borderColor: color },
  featured: { title: bi(), count: num(0, 48, true), productIds: list(productId, ROW_PICKS_MAX), source: oneOf("pinned", "picked"), columns: oneOf(2, 3, 4, 5, 6), phoneColumns: oneOf(1, 2, 3), arrange: oneOf("slide", "rows"), edge: bool },
  discounts: { title: bi(), count: num(0, 48, true), columns: oneOf(2, 3, 4, 5, 6), phoneColumns: oneOf(1, 2, 3), arrange: oneOf("slide", "rows"), edge: bool },
  tiles: { title: bi(), items: list(obj({ key: itemKey, image: pic, label: bi(), link, chip: oneOf("light", "dark"), pos, text: para, button: bi(), big: bool }, () => ({ image: "", label: E(), link: "" })), 24), columns: oneOf(3, 4, 5, 6, 8), style: oneOf("classic", "editorial", "circles", "logos", "accordion", "journal", "showcase"), link, nameLook: oneOf("shade", "label", "under"), auto: bool, catPics: list(obj({ name: text(CATEGORY_LINK_MAX), image: pic }, () => ({ name: "", image: "" })), 24) },
  banners: {
    items: list(obj({
      image: pic, title: bi(), text: para, button: bi(), link, eyebrow: bi(), font: displayFont, titleColor: color, panel: oneOf("light", "dark", "none"),
      position: oneOf("top-start", "top-end", "bottom-start", "bottom-end", "center"), buttonStyle: oneOf("filled", "outline"), accent: color, textFont: displayFont,
      titleSize: size, textSize: size, eyebrowColor: color, textColor: color, panelColor: color, variant: oneOf("photo", "card"), bg: color, shape: oneOf("arch", "tilt"),
      pos, eyebrowSize: size, images: list(pic, 4), imagesPos: (v) => (Array.isArray(v) ? v.slice(0, 4).map((x) => pos(x, 0) ?? null) : undefined),
      styles: stylesOf("title", "text", "eyebrow"),
    }, () => ({ image: "", title: E(), text: E(), button: E(), link: "" })), 12),
    height: oneOf("normal", "tall"),
  },
  ribbon: { items: list((v) => bi()(v ?? "", 0), 40), background: color, color, motion: oneOf("move", "still"), speed: oneOf("slow", "normal", "fast"), size: num(12, 120, true) },
  chips: { items: list(obj({ key: itemKey, label: bi(), color, link }, () => ({ label: E(), color: "", link: "" })), 24), align: oneOf("start", "center", "end"), tilt: bool, size: oneOf("sm", "md", "lg") },
  newsletter: {
    title: bi(), accentWord: bi(), text: para, button: bi(), placeholder: bi(), thanks: para, background: color, accent: color, buttonColor: color,
    after: oneOf("message", "link", "popup"), link, inFooter: bool, welcome: bool,
    popup: obj({ title: bi(), text: para, button: bi(), background: color, accent: color, image: pic, imagePos: pos, textFont: heroFont }, () => ({ title: E(), text: E(), button: E(), background: "", accent: "" })),
  },
  contact: { title: bi(), text: para, button: bi(), thanks: para, phone: bool },
  faq: { title: bi(), items: list(obj({ q: bi(200), a: para }, () => ({ q: E(), a: E() })), FAQ_ROWS_MAX), firstOpen: bool },
  /* the link as he typed it (a link the store can't play shows nothing: storefront/video.ts) */
  video: { title: bi(), text: para, link: text(300), quiet: bool, ratio: oneOf("wide", "standard", "tall") },
  slides: { slides: list(obj({ key: itemKey, image: pic, link, pos, title: bi(), text: para, button: bi() }, () => ({ image: "", link: "" })), 20), autoplay: bool, seconds, ratio: oneOf("wide", "standard") },
  collection: { title: bi(), productIds: list(productId, ROW_PICKS_MAX), source: oneOf("pinned", "picked"), count: num(0, 48, true), columns: oneOf(2, 3, 4, 5, 6), phoneColumns: oneOf(1, 2, 3), arrange: oneOf("slide", "rows"), edge: bool, link, background: color, color, photo: pic, photoTitle: bi(), photoText: para, photoButton: bi(), photoLink: link, photoSide: oneOf("start", "end") },
  reviews: { title: bi(), items: list(obj({ name: text(80), text: text(1500), stars: oneOf(1, 2, 3, 4, 5) }, () => ({ name: "", text: "", stars: 5 })), 50), source: oneOf("ratings", "typed"), look: oneOf("quote") },
  text: {
    title: bi(), body: para, align: oneOf("start", "center"), tint: bool, style: oneOf("plain", "statement"), eyebrow: bi(), button: bi(), link, trust: list((v) => bi()(v ?? "", 0), 8),
    sizes: sizesOf("title", "body", "eyebrow", "button"), colors: colorsOf("title", "body", "eyebrow", "button"), styles: stylesOf("title", "body", "eyebrow"),
    image: pic, imagePos: pos, imageSide: oneOf("start", "end"), width: oneOf("narrow", "full"),
  },
  products: { title: bi(), columns: oneOf(2, 3, 4, 5, 6), phoneColumns: oneOf(1, 2, 3), arrange: oneOf("slide", "rows", "lists"), edge: bool, showFilters: bool, limit: num(0, 500, true), source: oneOf("all", "categories", "picked"), categories: list(text(60), GRID_CATEGORIES_MAX), productIds: list(productId, GRID_PICKS_MAX),
    tabName: bi(), tabs: list(obj({ key: itemKey, label: bi(), source: oneOf("all", "categories", "picked"), categories: list(text(60), GRID_CATEGORIES_MAX), productIds: list(productId, GRID_PICKS_MAX) }, () => ({ label: E() })), 6) },
};

/* A section of each kind as the designer adds it: what a saved section is missing comes from here */
const starters: Record<SectionType, (id: string) => SectionConfig | undefined> = {
  hero: () => defaultConfig.sections.find((s) => s.type === "hero"),
  perks: () => defaultConfig.sections.find((s) => s.type === "perks"),
  featured: () => defaultConfig.sections.find((s) => s.type === "featured"),
  discounts: () => defaultConfig.sections.find((s) => s.type === "discounts"),
  products: () => defaultConfig.sections.find((s) => s.type === "products"),
  reviews: () => defaultConfig.sections.find((s) => s.type === "reviews"),
  text: newTextSection,
  collection: newCollection,
  slides: newSlides,
  tiles: newTiles,
  banners: newBanners,
  ribbon: newRibbon,
  chips: newChips,
  newsletter: newNewsletter,
  contact: newContact,
  faq: newFaq,
  video: newVideo,
};

/** Where he slid a section's words and pictures: at most 60, each a known kind of piece and a share of the width */
/* flat (the main cover): its pieces only slide sideways, so an up or down move saved before that is dropped */
function sanitizeMoves(v: unknown, flat = false): Record<string, number | { x: number; y: number }> | undefined {
  if (!isObj(v)) return undefined;
  const out: Record<string, number | { x: number; y: number }> = {};
  const fin = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
  for (const [k, n] of Object.entries(v).slice(0, 60)) {
    if (!MOVE_KEY.test(k)) continue;
    /* a bare number: only sideways (saved before he could move up and down) */
    if (fin(n)) out[k] = Math.round(Math.max(-100, Math.min(100, n)) * 10) / 10;
    else if (isObj(n) && (fin(n.x) || fin(n.y))) {
      const x = fin(n.x) ? Math.round(Math.max(-100, Math.min(100, n.x)) * 10) / 10 : 0;
      const y = fin(n.y) && !flat ? Math.round(Math.max(-600, Math.min(600, n.y))) : 0;
      if (x || y) out[k] = { x, y };
    }
  }
  return Object.keys(out).length ? out : undefined;
}

/** The pictures he edited inside their frames: at most 60, each moved, stretched and turned within sane bounds */
function sanitizePics(v: unknown): Record<string, { x: number; y: number; sx: number; sy: number; r: number }> | undefined {
  if (!isObj(v)) return undefined;
  const n = (x: unknown, lo: number, hi: number, d: number) => (typeof x === "number" && Number.isFinite(x) ? Math.round(Math.max(lo, Math.min(hi, x)) * 1000) / 1000 : d);
  const out: Record<string, { x: number; y: number; sx: number; sy: number; r: number }> = {};
  for (const [k, p] of Object.entries(v).slice(0, 60)) {
    if (!/^img[:@]/.test(k) || !MOVE_KEY.test(k) || !isObj(p)) continue;
    out[k] = { x: n(p.x, -500, 500, 0), y: n(p.y, -500, 500, 0), sx: n(p.sx, 0.05, 10, 1), sy: n(p.sy, 0.05, 10, 1), r: n(p.r, -360, 360, 0) };
  }
  return Object.keys(out).length ? out : undefined;
}

/** One section, or undefined when it is not a section of a known kind. Settings it is missing come from a new section of its kind. */
export function sanitizeSection(v: unknown, i = 0): SectionConfig | undefined {
  if (!isObj(v) || typeof v.type !== "string" || !Object.prototype.hasOwnProperty.call(shapes, v.type)) return undefined;
  const type = v.type as SectionType;
  const sid = (id(v.id, i) as string | undefined) ?? `${type}-${i}`;
  const raw = isObj(v.settings) ? v.settings : {};
  /* An old hero had one background color */
  const legacy = type === "hero" && typeof raw.background === "string" && !Array.isArray(raw.backgrounds) ? { backgrounds: [{ kind: "color", color: safeDesignColor(raw.background) ?? "", image: "" }] } : {};
  const clean = obj(shapes[type] as Record<string, Spec>)({ ...raw, ...legacy }, i) as Obj;
  const start = (JSON.parse(JSON.stringify(starters[type](sid)?.settings ?? {})) as Obj);
  /* A list the starter fills with samples stays empty when the saved one was emptied on purpose */
  const moves = sanitizeMoves(v.moves, type === "hero");
  const look = isObj(v.titleLook) ? (obj({ size: num(12, 120, true), color, font: heroFont, align: oneOf("start", "center"), eyebrow: bi(), sub: bi() })(v.titleLook, i) as Obj) : undefined;
  const titleLook = look && Object.values(look).some((x) => x !== undefined && x !== "") ? look : undefined;
  const pics = sanitizePics(v.pics);
  const subFont = heroFont(v.subFont, i);
  const bg = safeDesignColor(v.bg);
  /* «يظهر على»: only on a phone or only on a computer; anything else is both */
  const showOn = v.showOn === "phone" || v.showOn === "computer" ? v.showOn : undefined;
  const like = typeof v.like === "string" && /^[\w-]{1,60}$/.test(v.like) ? v.like : undefined;
  return { id: sid, type, visible: v.visible !== false, ...(like ? { like } : {}), settings: { ...start, ...clean }, ...(showOn ? { showOn } : {}), ...(bg ? { bg } : {}), ...(moves ? { moves } : {}), ...(titleLook ? { titleLook } : {}), ...(pics ? { pics } : {}), ...(subFont ? { subFont } : {}) } as SectionConfig;
}

/** The sections of a page: known kinds only, at most 60, each id once. */
function sanitizeSections(v: unknown): SectionConfig[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const seen = new Set<string>();
  const out: SectionConfig[] = [];
  v.slice(0, SECTIONS_MAX).forEach((x, i) => {
    const s = sanitizeSection(x, i);
    if (!s) return;
    let sid = s.id;
    for (let k = 2; seen.has(sid); k++) sid = `${s.id}-${k}`;
    seen.add(sid);
    out.push({ ...s, id: sid });
  });
  return out;
}

/** A header link's dropdown (config.ts NavMenu): all the categories, or up to NAV_MENU_LINKS_MAX links he picked. None
    (or of no known kind): the link is a plain one, as every link was before dropdowns. */
const navMenu: Spec = (v) => {
  if (!isObj(v)) return undefined;
  const kind = oneOf("categories", "links")(v.kind, 0);
  if (!kind) return undefined;
  const sub = (x: unknown, i: number) => {
    if (!isObj(x)) return undefined;
    const t = obj({ id, label: bi(NAV_MENU_NAME_MAX), link })(x, i) as Obj;
    return { id: t.id ?? `m${i}`, label: t.label ?? E(), link: t.link ?? "" };
  };
  /* a link of the dropdown: its own picture, and the links under it when it is a heading (one level only) */
  const links = list((x, i) => {
    const t = sub(x, i);
    if (!t || !isObj(x)) return undefined;
    const image = pic(x.image, 0);
    const kids = list(sub, NAV_MENU_SUB_MAX)(x.links, 0) as unknown[] | undefined;
    return { ...t, ...(image ? { image } : {}), ...(kids && kids.length ? { links: kids } : {}) };
  }, NAV_MENU_LINKS_MAX)(v.links, 0);
  const hide = (list(text(CATEGORY_LINK_MAX), 200)(v.hide, 0) as string[] | undefined)?.filter((x) => typeof x === "string" && x.trim());
  /* a big picture card: kept before its picture is added too, so the words and link he typed first are not lost on Save
     (the store shows only the cards with a picture: StorefrontTheme megaOf) */
  const cards = list((x, i) => {
    if (!isObj(x)) return undefined;
    const t = obj({ id, image: pic, label: bi(NAV_MENU_NAME_MAX), link })(x, i) as Obj;
    return { id: t.id ?? `c${i}`, image: t.image ?? "", label: t.label ?? E(), link: t.link ?? "" };
  }, NAV_MENU_CARDS_MAX)(v.cards, 0);
  const look = oneOf("panel", "list")(v.look, 0);
  return { kind, ...(look ? { look } : {}), ...(typeof v.pictures === "boolean" ? { pictures: v.pictures } : {}), ...(typeof v.counts === "boolean" ? { counts: v.counts } : {}), ...(links !== undefined ? { links } : {}), ...(hide && (hide as unknown[]).length ? { hide } : {}), ...(cards && (cards as unknown[]).length ? { cards } : {}) };
};

/** The header's links (config.ts NavLink). Each keeps its own name (`key`): the designer finds its texts by it (its "Needs
    English" tag follows the link when links move or one goes, designer/translations.ts); a link of a design saved before
    links had one is given one by its place (withNavKeys). */
const navLinks: Spec = (v) => {
  const out = list((x, i) => (isObj(x) ? { ...(id(x.key, i) !== undefined ? { key: id(x.key, i) } : {}), en: cleanWords(x.en, 120) ?? "", ar: cleanWords(x.ar, 120) ?? "", ...(link(x.to, 0) !== undefined ? { to: link(x.to, 0) } : {}), ...(color(x.color, 0) !== undefined ? { color: color(x.color, 0) } : {}), ...(navMenu(x.menu, 0) !== undefined ? { menu: navMenu(x.menu, 0) } : {}), ...(x.was && link(x.was, 0) !== undefined ? { was: link(x.was, 0) } : {}), ...(id(x.by, 0) !== undefined ? { by: id(x.by, 0) } : {}) } : undefined), 20)(v, 0) as Obj[] | undefined;
  return out && withNavKeys(out);
};

type Top = { [K in keyof Required<StorefrontConfig>]: Spec };
const top: Top = {
  drawer: obj({ items: list(obj({ kind: oneOf("categories", "pages", "links", "custom"), visible: bool, title: bi(40), hidden: list(text(120), 200), byHim: bool }), 8), custom: list(tab, 30) }),
  theme: obj({
    primary: color, background: pageBg, text: pageText, titleColor: color, radius: oneOf("none", "md", "xl"), font: oneOf(...themeFonts), headingFont: heroFont,
    accent: color, titleStyle: oneOf("bold", "light", "pop", "ornament"), titleSlant: oneOf("none", "last", "all"), buttonShape: oneOf("round", "soft", "slight", "square", "auto"), buttonText: oneOf("spaced", "plain"), titleWeight: oneOf("regular", "medium", "bold"), reveal: bool, fx: list(oneOf(...themeFx), themeFx.length), buttonColor: (v) => (typeof v === "string" && HEX.test(v) ? safeDesignColor(v) : undefined), hairlines: bool, prices: oneOf("auto", "ar", "en"), sectionTitleSize: size,
    titleAlign: oneOf("start", "center"), spacing: oneOf("normal", "airy"), saleColor: color,
  }),
  nav: obj({
    style: oneOf("button", "links", "pill"),
    links: navLinks, by: id, made: id,
    activeColor: color, cartColor: color, place: oneOf("below", "start"), cartLook: oneOf("icon", "text"), searchLook: oneOf("bar", "icon"), searchSize: oneOf("small", "medium", "large"), searchPlace: oneOf("middle", "cart"), suggest: bool, cartTotal: bool, showSaved: bool,
  }),
  texture: obj({ pattern: (v) => (v === true ? "stars" : v === false ? "none" : oneOf("none", "stars", "dots", "lines", "diamonds", "waves")(v, 0)), watermark: bi(80), area: oneOf("all", "below", "top"), strength: oneOf("light", "medium", "strong"), fade: bool }),
  header: obj({ showMenu: bool, showSearch: bool, showUser: bool, showCart: bool, showLanguage: bool, storeLanguage: oneOf("ar", "en", "both"), sticky: bool, background: color, text: color, overCover: bool, phoneBar: bool }),
  identity: obj({
    showLogo: bool, showLogoByHim: bool, align: oneOf("start", "center", "end"), logo: obj({ kind: oneOf("auto", "letter", "sample", "image"), sample: oneOf("shop", "bag", "star", "heart", "leaf", "bolt"), image: pic }),
    favicon: pic, showName: bool, nameFont: heroFont, nameColor: color, nameSize: num(12, 72, true), logoSize: num(24, 120, true), tagline: bi(160), taglineFont: heroFont, taglineColor: color,
  }),
  sections: sanitizeSections,
  pageBackground: obj({ kind: oneOf("none", "image", "video"), was: oneOf("image", "video"), media: (v) => (typeof v === "string" && (/^[\w:.-]{0,120}$/.test(v) || isMediaUrl(v)) ? v : undefined), name: text(160), size: num(0, 1e10, true), /* never under PAGE_VEIL_MIN, so a dark picture can't make the page dark */ veil: num(PAGE_VEIL_MIN, 90), pos }),
  announcement: obj({
    show: bool, motion: oneOf("fade", "ticker"), seconds, speed: oneOf("slow", "normal", "fast"),
    messages: list(obj({ text: messageText, link, color, textColor: color, lead: bi(ANNOUNCE_LEAD_MAX) }, () => ({ text: E(), link: "", color: "#1f0433", textColor: "" })), ANNOUNCE_MESSAGES_MAX),
    arrows: bool, social: bool, links: list(obj({ text: bi(BAR_LINK_MAX), link }, () => ({ text: E(), link: "" })), BAR_LINKS_MAX),
    /* a bar saved by an older version had one message with its own link and color (see mergeAnnouncement) */
    text: messageText, link, color,
  }),
  cards: obj({
    showName: bool, showCategory: bool, showPrice: bool, showOldPrice: bool, showBadge: bool, showStock: bool, showHeart: bool, showAdd: bool, openPage: bool, showNotes: bool, showShort: bool, hoverImage: bool, showBrand: bool, showColours: bool,
    image: oneOf("portrait", "square", "wide"), style: oneOf("shadow", "outline", "flat", "pop"), info: oneOf("stack", "row", "center"), add: oneOf("wide", "plus", "hover"), priceColor: color, addColor: color,
  }),
  cart: obj({ style: oneOf(...cartStyles), full: bool, page: bool, off: list(oneOf(...cartParts), 5), after: oneOf(...cartAfters), terms: bool, termsText: bi(200), termsPage: num(1, Number.MAX_SAFE_INTEGER, true) }),
  productPage: obj({ style: oneOf(...productPageStyles), off: list(oneOf(...productPageParts), 6), buyNow: bool, buyNowText: bi(40), few: num(0, 50, true) }),
  texts: obj({ search: bi(80), viewAll: bi(80), allFilter: bi(80), noProducts: bi(200), back: bi(80), catEmpty: bi(200), searchNone: bi(200), notFound: bi(120), notFoundText: bi(300), doneTitle: bi(120), doneText: bi(300), addToCart: bi(40), checkout: bi(40) }),
  pageBlocks: obj({ product: sanitizeSections, category: sanitizeSections, search: sanitizeSections }),
  /* the designer's "Needs English" tags: places of texts, as designer/translations.ts storeTexts names them */
  needsLang: obj({ en: list(textPlace, 600), ar: list(textPlace, 600) }),
  /* shoppers' filters and sorting on the category page (storefront/filters.ts) */
  categoryPage: obj({ filters: bool, sort: bool, show: list(oneOf(...FILTER_KEYS), FILTER_KEYS.length), titleSize: num(CATEGORY_TITLE.min, CATEGORY_TITLE.max, true), titleAlign: oneOf("start", "center"), rows: oneOf("center", "start") }),
  footer: obj({
    showLogo: bool, showLinks: bool, showContact: bool, showSocial: bool, backToTop: bool, showPays: bool, showLanguage: bool, tabs: list(tab, 30), columns: list(column, 12), by: id,
    /* an older save may have bigger sizes: they come down to FOOTER_SIZES */
    sizes: obj({ title: num(...FOOTER_SIZES.title), text: num(...FOOTER_SIZES.text), name: num(...FOOTER_SIZES.name) }),
    labels: obj({ pages: bi(80), contact: bi(80), follow: bi(80), licenses: bi(80) }, () => ({ pages: E(), contact: E(), follow: E(), licenses: E() })),
    style: oneOf("full", "simple"), background: color, text: color, about: para, email: text(160), address: bi(400), whatsapp: text(120), telegram: text(120),
    certificate: obj({ kind: oneOf("commercial", "license", "other"), number: text(80), url: link, logo: pic, label: text(120) }),
    /* his other licenses (up to MAX_LICENSES with the first), each checked like the first */
    moreCertificates: list(obj({ kind: oneOf("commercial", "license", "other"), number: text(80), url: link, logo: pic, label: text(120) }), MAX_LICENSES - 1),
    social: obj({ instagram: social, facebook: social, x: social, youtube: social, snapchat: social, tiktok: social }),
  }),
};

/** A design (whole, or the parts a theme look keeps) with only valid parts. What is dropped is filled from the starter design
    when the design is loaded (storage.ts merge). Never throws. */
export function sanitizeDesign(v: unknown): Partial<StorefrontConfig> {
  if (!isObj(v)) return {};
  const out: Obj = {};
  for (const k of Object.keys(top) as (keyof Top)[]) {
    const x = top[k](v[k], 0);
    if (x !== undefined) out[k] = x;
  }
  /* An empty list of sections means "not set": the starter's sections are used */
  if (Array.isArray(out.sections) && !out.sections.length && !(Array.isArray(v.sections) && !v.sections.length)) delete out.sections;
  return out as Partial<StorefrontConfig>;
}

/* ------------------------------ pages ------------------------------ */

/** The store's own pages (InfoPages): each with a number id, its words and its sections checked. Entries that are not pages go.
    The full-page editor (since 13 Dec 2026) adds, all optional, so a page saved before reads as it did:
    - rich: the formatted text per language (cleanRich below); `content` keeps the same text without formatting
    - legal: which of Bastah's policies it is (returns, terms, privacy), for one made from an empty policy row
    - auto: «استخدم السياسة التلقائية»: the policy's text follows Diwan's template (platformSettings.ts pagesForShow)
    - pol: a policy of his own (listed under «السياسات», not «الصفحات»)
    - was: the readable addresses it had before (pageAddress.ts keptOldAddresses), so old links still open it */
export function sanitizePages(v: unknown): unknown[] | undefined {
  if (!Array.isArray(v)) return undefined;
  /* a readable address (pageAddress.ts) is kept by the first page that has it: one page per address in a store */
  const addresses = new Set<string>();
  /* an old address is kept only while no page has it as its own, and by the first page that had it */
  const own = new Set(v.slice(0, 200).flatMap((p) => (isObj(p) && isPageAddress(p.address) ? [p.address] : [])));
  const olds = new Set<string>();
  return v.slice(0, 200).flatMap((p) => {
    if (!isObj(p)) return [];
    const pid = num(-1e12, 1e12, true)(p.id, 0);
    if (pid === undefined) return [];
    const sections = sanitizeSections(p.sections);
    const rich = cleanRichBi(p.rich);
    const legal = oneOf("returns", "terms", "privacy")(p.legal, 0);
    const address = isPageAddress(p.address) && !addresses.has(p.address) ? p.address : "";
    if (address) addresses.add(address);
    const was: string[] = [];
    for (const a of Array.isArray(p.was) ? p.was.slice(0, PAGE_ADDRESSES_KEPT * 2) : []) {
      if (was.length >= PAGE_ADDRESSES_KEPT || !isPageAddress(a) || own.has(a) || olds.has(a)) continue;
      olds.add(a);
      was.push(a);
    }
    return [{
      id: pid,
      type: oneOf(0, 1, 2)(p.type, 0) ?? 0,
      published: p.published !== false,
      footer: p.footer === true,
      title: bi(200)(p.title ?? "", 0),
      content: bi(20000)(p.content ?? "", 0),
      created: num(0, 1e14, true)(p.created, 0) ?? 0,
      ...(sections ? { sections } : {}),
      ...(rich ? { rich } : {}),
      ...(legal ? { legal } : {}),
      ...(p.auto === true ? { auto: true } : {}),
      ...(p.pol === true ? { pol: true } : {}),
      ...(address ? { address } : {}),
      ...(was.length ? { was } : {}),
    }];
  });
}

/* ------------------------------ formatted text ------------------------------ */

const ALIGN = oneOf("left", "center", "right");

/* A run of words with its marks: the words cleaned like every other word of the store (no control characters, nothing
   shaped like an HTML tag), a link only to a web address, an email or a phone number (richDoc.ts RICH_LINK) */
function cleanRun(v: unknown, room: { left: number }): Run | null {
  if (!isObj(v) || room.left <= 0) return null;
  const t = cleanWords(v.t, Math.min(room.left, RICH_MAX + 2000));
  if (!t) return null;
  room.left -= t.length;
  const out: Run = { t };
  if (v.b === true) out.b = true;
  if (v.i === true) out.i = true;
  if (v.u === true) out.u = true;
  if (okRichLink(v.href)) out.href = v.href.trim();
  return out;
}

function cleanLineOf(v: unknown, room: { left: number }): Line | null {
  if (!isObj(v) || !Array.isArray(v.r)) return null;
  const r = v.r.slice(0, RICH_RUNS_MAX).map((x) => cleanRun(x, room)).filter((x): x is Run => !!x);
  const a = ALIGN(v.a, 0) as Align | undefined;
  return { ...(a ? { a } : {}), r };
}

/** A page's formatted text with only what the editor can make: paragraphs, two heading sizes and lists, holding runs of
    words that are bold, italic, underlined or a safe link, with an alignment. Anything else (an unknown block, a field
    of the wrong type, a script-like link) is dropped, and the words are cut at a little over RICH_MAX letters in all.
    Undefined when it is not a document at all. Never throws. */
export function cleanRich(v: unknown): RichDoc | undefined {
  if (!Array.isArray(v)) return undefined;
  const room = { left: RICH_MAX + 2000 };
  const out: RichDoc = [];
  for (const b of v.slice(0, RICH_BLOCKS_MAX)) {
    if (!isObj(b)) continue;
    if (b.k === "ul" || b.k === "ol") {
      if (!Array.isArray(b.li)) continue;
      const li = b.li.slice(0, RICH_ITEMS_MAX).map((x) => cleanLineOf(x, room)).filter((x): x is Line => !!x);
      if (li.length) out.push({ k: b.k, li });
    } else if (b.k === "p" || b.k === "h2" || b.k === "h3") {
      const line = cleanLineOf(b, room);
      if (line) out.push({ k: b.k, ...(line.a ? { a: line.a } : {}), r: line.r });
    }
  }
  return out;
}

/** The formatted text in both languages (a language with none is left out), or undefined when there is none */
export function cleanRichBi(v: unknown): RichBi | undefined {
  if (!isObj(v)) return undefined;
  const en = cleanRich(v.en);
  const ar = cleanRich(v.ar);
  if (!en && !ar) return undefined;
  return { ...(en ? { en } : {}), ...(ar ? { ar } : {}) };
}
