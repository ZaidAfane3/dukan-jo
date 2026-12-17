import type { Lang } from "./content";
import { demoSeed } from "./demoData";
import { demoActive, isOwnCopy } from "./demoSandbox";
import { merchantCall, onServer } from "./merchantApi";
import { accountHeader, lostSession } from "./serverSync";
import { FREE_THEME_IDS } from "./platformDefaults";
import { refreshPublicSettings } from "./platformPublic";
import { THEME_PRICES } from "./themePrices";
import { loadSetup } from "./setup";
import { atelierConfig } from "./storefront/atelierTheme";
import { load as loadPages, type InfoPage } from "./InfoPages";
import { lammaPages } from "./storefront/lammaPages";
import { lammaConfig, lammaProducts } from "./storefront/lammaTheme";
import { madaPages } from "./storefront/madaPages";
import { madaConfig, madaProducts } from "./storefront/madaTheme";
import { categoryLook, footerColumns, withCartLook, withCategoryLook, withDrawerLook, dropNavHidden, type CategoryLook, isHisColumn, matchPage, pageIdOf, relinkPages, samplePageId, type Bi, type FooterColumn, type FooterTab, type StorefrontConfig } from "./storefront/config";
import { designFrom, loadConfig, loadDesignDraft, loadTemplate, saveConfig, saveDesignDraft, storeIsLive } from "./storefront/storage";
import type { ListingRow } from "./themeListing";
import { defaultConfig } from "./storefront/config";
import { sanitizeDesign } from "./safeDesign";
import { toStoreProduct, type StoreProduct } from "./storefront/useStoreData";
import { stripPaidLooks } from "./themeLooks";

/* The theme store: ready-made store designs a merchant can buy and use. A theme is a function that builds a
   store design (the same plain JSON the store designer edits), so once it is in use everything in it can be
   changed in the designer. What a merchant owns is kept in this browser (prototype: no payment is taken). */

const bi = (en: string, ar: string): Bi => ({ en, ar });

/* What a theme is made of: the look of a store (colors, fonts, menu, texture, sections, cards, the footer's colors and layout),
   not who the store is (logo, name, contact details, announcement bar). */
export type ThemeLook = {
  theme: StorefrontConfig["theme"];
  nav: StorefrontConfig["nav"];
  texture: StorefrontConfig["texture"];
  sections: StorefrontConfig["sections"];
  cards: StorefrontConfig["cards"];
  /* The basket's look. A look saved before it was kept has none: the store keeps its own. */
  cart?: StorefrontConfig["cart"];
  /* The product page's look. A look saved before it was kept has none: the store keeps its own. */
  productPage?: StorefrontConfig["productPage"];
  /* The category page's look (its title and short rows, never the filters). A look saved before it was kept has none: the store keeps its own. */
  categoryPage?: CategoryLook;
  /* style, columns, sizes, labels: the footer's layout. A look saved before they were kept has only the colors. */
  footer: { background: string; text: string } & Partial<Pick<Footer, "style" | "columns" | "sizes" | "labels">>;
  /* The header's switches, how the store name is drawn and the order of the side menu. A look saved before they were kept
     has none of them: the store keeps its own. */
  header?: Partial<StorefrontConfig["header"]>;
  identity?: Partial<Pick<StorefrontConfig["identity"], LookIdentity>>;
  drawer?: { items: StorefrontConfig["drawer"]["items"] };
};

/* The parts of "who the store is" that are only a look: whether the logo shows, where the name sits, its font and its color.
   The logo itself, the tab icon and the line under the name are his. */
const lookIdentity = ["showLogo", "align", "nameFont", "nameColor"] as const;
type LookIdentity = (typeof lookIdentity)[number];

/* Some switches of a design show what is his own, not a look: "Show the store logo" once he has a logo picture of his
   own, and the footer columns of his own details (isHisColumn in storefront/config.ts): the "Important links" column
   (kind "pages"), which lists his info pages (return, terms, privacy, and each page set to "Show in store footer"), and
   the about, contact details and social columns. A theme that turns them off (one drawn with the name alone, or with its
   own link columns, as Founders hides the pages and contact columns) took his logo off the store, left his policy pages
   linked from nowhere and hid how to reach him, though "Use this theme" says his logo, his pages and his contact details
   stay (testing BUILD-012, BUILD-016). So whenever a design is put on (composeDesign, adoptTheme, mergeFooter), these
   follow his own choice, when he made one with the switch in the designer (identity.showLogoByHim, the column's byHim),
   and are on when he did not; every other switch still comes from the theme.
   Only his choice is kept, never the value an earlier theme left: a store that took a theme's "off" before it had a logo
   picture (or while that theme was on) would otherwise keep his logo or his pages hidden on every theme after it. A store
   with no logo picture (the mark is a letter Bastah draws) takes the theme's choice, as the theme was drawn. */
/** Whether the store has a logo picture of its own: one put in the designer, or the one uploaded in setup that the
    designer's "auto" logo shows (storefront/parts.tsx resolveLogo) */
function hasOwnLogo(cur: StorefrontConfig): boolean {
  const logo = cur.identity?.logo;
  if (!logo) return false;
  return logo.kind === "image" ? !!logo.image : logo.kind === "auto" && !!loadSetup()?.logo;
}
/** "Show the store logo" with a design put on: with a logo picture, his own choice (shown when he never made one); without
    one, the design's (see above) */
function keptShowLogo(cur: StorefrontConfig, theirs: boolean | undefined): boolean {
  if (typeof theirs !== "boolean") return cur.identity.showLogo;
  if (!hasOwnLogo(cur)) return theirs;
  return cur.identity.showLogoByHim ? cur.identity.showLogo : true;
}

type Footer = StorefrontConfig["footer"];

export type ThemeInfo = {
  id: string;
  name: Bi;
  tagline: Bi;
  about: Bi;
  /* In JOD. 0 means free. */
  price: number;
  tags: Bi[];
  features: Bi[];
  /* A picture of the whole home page (in /public/themes). Without one, the theme is drawn live. */
  shot?: string;
  /* false: the theme is no longer offered in the theme store (a merchant who bought it keeps it, and its looks are open to everyone) */
  inStore?: false;
  /* A theme the merchant saved from his own design: it carries its look, and it can be deleted (bought ones never can) */
  look?: ThemeLook;
  custom?: boolean;
  /* For a customized copy of a bought theme: the id of that theme */
  from?: string;
  /* For a copy made with "Make a copy" in My themes: the name of the theme it was copied from */
  copyOf?: string;
  /* The made-up store a theme is previewed with, when it is not the perfume store: its products and who it is */
  sampleProducts?: (lang: Lang) => StoreProduct[];
  /* The version of the theme's sample. A private copy (/saad/<theme>) made from an older version starts again from the new one. */
  rev?: number;
  /* The sub pages the theme's buttons lead to. They are saved as the store's pages when a private copy of the theme is opened. */
  pages?: () => InfoPage[];
  demo?: { name: Bi; about: Bi; color: string; phone: string };
  build: (lang: Lang, o: { samples: boolean; storeName?: string }) => StorefrontConfig;
};

/* «مؤسسو بسطة» (id "mada"): Bastah's second free design. Like the default one it is always in My themes and can never be deleted. It is not sold,
   so it is not in the theme store; Saad's showcase with its photos is /saad/mada. */
export const MADA_THEME_ID = "mada";
export const madaTheme: ThemeInfo = {
  id: MADA_THEME_ID,
  inStore: false,
  name: bi("Bastah Founders", "مؤسسو بسطة"),
  tagline: bi("A clean, free home page for every store", "صفحة رئيسية نظيفة ومجانية لجميع المتاجر"),
  about: bi(
    "A white page with black type and a red for sales, like the big fashion stores: a tall full-width cover, round category pictures, photo cards, a sale banner and a trust row, set in Noto Kufi with square corners. Free for every store.",
    "صفحة بيضاء بخط أسود ولون أحمر للتخفيضات، مثل متاجر الأزياء الكبيرة: غلاف طويل بعرض الصفحة، وصور أقسام دائرية، وبطاقات صور، وبنر تخفيضات، وصف مزايا، بخط نوتو كوفي وحواف مربعة. مجاني لكل متجر.",
  ),
  price: 0,
  tags: [bi("Free", "مجاني"), bi("Bastah design", "تصميم بسطة")],
  features: [
    bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
    bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
    bi("A tall full-width cover with the words at the bottom corner and two buttons", "غلاف طويل بعرض الصفحة، الكلام في الزاوية السفلية مع زرّين"),
    bi("Shop by category: eight round pictures in one row", "تسوّق حسب الفئة: ثماني صور دائرية في صف واحد"),
    bi("Three photo cards for your main sections", "ثلاث بطاقات صور لأقسامك الرئيسية"),
    bi("Best sellers with category filters, and new arrivals", "الأكثر رواجاً مع فلاتر الأقسام، ووصل حديثاً"),
    bi("A sale banner, sale prices and badges in red", "بنر تخفيضات، وأسعار التخفيض والشارات بالأحمر"),
    bi("A trust row, a newsletter and a black footer", "صف مزايا، ونشرة بريدية، وفوتر أسود"),
  ],
  sampleProducts: madaProducts,
  rev: 1,
  pages: madaPages,
  demo: { name: bi("Your store", "متجرك"), about: bi("Everyday clothes at fair prices.", "ملابس يومية بأسعار معقولة."), color: "#111111", phone: "70 000 0000" },
  build: madaConfig,
};

export const themes: ThemeInfo[] = [
  madaTheme,
  {
    id: "atelier",
    name: bi("Misk", "مِسك"),
    tagline: bi("A luxury home page for any store", "صفحة رئيسية فاخرة لأي متجر"),
    about: bi(
      "A warm page with a big photo beside the title, a ribbon, collections and two large banners, set in elegant Arabic type. Change the words and the pictures and it fits any store.",
      "صفحة دافئة بصورة كبيرة بجانب العنوان، وشريط، ومجموعات وبنرين كبيرين، بخطوط عربية أنيقة. غيّر الكلمات والصور فتناسب أي متجر.",
    ),
    price: THEME_PRICES.atelier,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/atelier.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("Big photo beside the title, with price and size", "صورة كبيرة بجانب العنوان مع السعر والحجم"),
      bi("A dark ribbon for short words: categories, materials, benefits", "شريط داكن لكلمات قصيرة: أقسام، خامات، مزايا"),
      bi("Collections with a frosted-glass look", "مجموعات بشكل زجاجي"),
      bi("Big banners with expressive display fonts", "بنرات كبيرة بخطوط عرض معبّرة"),
      bi("Light titles, airy spacing and a faint star pattern", "عناوين خفيفة ومسافات واسعة ونقش نجوم خافت"),
      bi("Footer and product cards with a short notes line", "فوتر وبطاقات منتجات بسطر ملاحظات قصير"),
    ],
    build: atelierConfig,
  },
  {
    id: "lamma",
    name: bi("Lamma", "لَمّة"),
    tagline: bi("A playful, colorful home page for clothes and youth stores", "صفحة رئيسية مرحة وملوّنة للملابس ومتاجر الشباب"),
    about: bi(
      "A bright page with a bold title, a collage of photos, colored quick buttons, round-corner product cards and color banner cards, in a friendly rounded font. Change the words, the pictures and the colors and it fits any lively store.",
      "صفحة مشرقة بعنوان عريض، وكولاج من الصور، وأزرار سريعة ملوّنة، وبطاقات منتجات بحواف دائرية، وبنرات بطاقات ملوّنة، بخط مدوّر ودود. غيّر الكلمات والصور والألوان فتناسب أي متجر مرح.",
    ),
    price: THEME_PRICES.lamma,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/lamma.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A bold title with one colored word, a photo collage and a round sticker", "عنوان عريض بكلمة ملوّنة، وكولاج صور، وملصق دائري"),
      bi("A pill menu with a round basket button", "قائمة كبسولة مع زر سلة دائري"),
      bi("Colored quick buttons for your categories", "أزرار سريعة ملوّنة لأقسامك"),
      bi("Product cards with a hard shadow and a round + button", "بطاقات منتجات بظل صلب وزر + دائري"),
      bi("Color banner cards with an arch or tilted picture", "بنرات بطاقات ملوّنة بصورة قوس أو مائلة"),
      bi("A newsletter block and a simple one-line footer", "كتلة نشرة بريدية وتذييل بسيط بسطر واحد"),
    ],
    sampleProducts: lammaProducts,
    rev: 11,
    pages: lammaPages,
    demo: { name: bi("Lamma", "لَمّة"), about: bi("Comfy pieces in beautiful colors, for every place.", "قطع مريحة بألوان جميلة، لكل مكان."), color: "#2b1b47", phone: "70 000 0000" },
    build: lammaConfig,
  },
];

/* Bastah's own starting design: free, always in My themes, so he can go back to it whenever he wants. It is the design a new store starts with. */
export const DEFAULT_THEME_ID = "dukkan";
export const defaultTheme: ThemeInfo = {
  id: DEFAULT_THEME_ID,
  name: bi("Bastah (default)", "بسطة (الأساسي)"),
  tagline: bi("The design every new store starts with", "التصميم الذي يبدأ به كل متجر جديد"),
  about: bi("", ""),
  price: 0,
  tags: [],
  features: [],
  build: () => loadTemplate() ?? defaultConfig,
};

/* ---------------- The theme store's list, run from Diwan ---------------- */

/* Bastah's staff run the theme store from Diwan (components/themeListing.ts): which themes are in it, their order, prices and
   words, and new themes made there from a design (a "design" theme: its whole look comes from the server). The list comes
   from /api/themes/catalog (components/catalog.ts keeps it). Until it is known (the first visit, the platform tour, no
   server), the store shows the code's own list as before. */
let listing: Map<string, ListingRow> | null = null;
let designThemes: ThemeInfo[] = [];

/** A theme made in Diwan, as a theme the pages can show and use: its look is the design kept on the server */
export function designTheme(r: ListingRow): ThemeInfo {
  const none = bi("", "");
  return {
    id: r.id,
    name: r.name ?? bi(r.id, r.id),
    tagline: r.tagline ?? none,
    about: r.about ?? none,
    price: r.price,
    tags: r.tags ?? [],
    features: r.features ?? [],
    demo: r.demo ? { ...r.demo, phone: "70 000 0000" } : undefined,
    build: () => designFrom(r.design),
  };
}

/** A code theme with its listing from Diwan put over it (its words where Diwan gave some, and the price) */
export function withListing(t: ThemeInfo, l: ListingRow | undefined | null = listing?.get(t.id)): ThemeInfo {
  if (!l || l.source !== "code") return t;
  return { ...t, name: l.name ?? t.name, tagline: l.tagline ?? t.tagline, about: l.about ?? t.about, features: l.features ?? t.features, tags: l.tags ?? t.tags, price: l.price };
}

/** Whether the theme store's list from the server is known here (this browser's copy of it, or the server's answer) */
export const catalogKnown = () => listing !== null;

/** Takes the theme store's list from the server (components/catalog.ts) */
export function setCatalog(rows: ListingRow[]) {
  listing = new Map(rows.map((r) => [r.id, r]));
  designThemes = rows.filter((r) => r.source === "design" && r.design).map(designTheme);
}

/** The themes in the theme store now, in the store's order */
export function storeThemes(): ThemeInfo[] {
  if (!listing) return themes.filter((t) => t.inStore !== false);
  return Array.from(listing.values())
    .filter((l) => l.status === "live")
    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.sort - b.sort)
    .map((l) => findTheme(l.id))
    .filter((t): t is ThemeInfo => !!t);
}

/** Whether the theme store marks this theme as featured */
export const isFeatured = (id: string) => !!listing?.get(id)?.featured;

export const findTheme = (id: string | null | undefined): ThemeInfo | null => {
  if (id === DEFAULT_THEME_ID) return defaultTheme;
  const t = themes.find((x) => x.id === id) ?? designThemes.find((x) => x.id === id);
  return t ? withListing(t) : null;
};

/** The free designs every merchant has: always first in My themes, in this order, and never deleted. They are set in the
    code (components/platformDefaults.ts FREE_THEME_IDS: Bastah and Mada), no longer in Diwan. */
export function freeThemes(): ThemeInfo[] {
  return FREE_THEME_IDS.map((id) => findTheme(id)).filter((t): t is ThemeInfo => !!t);
}
export const isFreeTheme = (id: string | null | undefined) => freeThemes().some((t) => t.id === id);

/** The made-up perfumes a theme is previewed with (the same ones as the platform tour). */
export function previewProducts(lang: Lang, theme?: ThemeInfo | null): StoreProduct[] {
  if (theme?.sampleProducts) return theme.sampleProducts(lang);
  try {
    const raw = JSON.parse(demoSeed(lang).local["seen-products"]) as Record<string, unknown>[];
    return raw.filter((p) => !p.hidden).map(toStoreProduct);
  } catch {
    return [];
  }
}

/* ---------------- What the merchant owns ---------------- */

const KEY = "seen-themes";

export type OwnedTheme = { id: string; at: number; paid: number };
/* A design the merchant saved as a theme */
/* `from` is the theme (bought or free) a copy was made from. The one customized copy of a bought theme ("Customize") has no
   `copyOf`: it is never deleted, it can be reset to the original look. A copy made with "Make a copy" has `copyOf` (the name
   of the theme it was copied from, to show): it can be renamed and deleted like a design he saved, and deleting it never
   touches the theme it came from. `from` is the id of a theme he owns or a free one, so a copy of a bought theme is
   no new purchase: the server still sees the bought theme (server/shops.ts themeOf), and ownsLook still asks seen-themes.owned.
   The one exception is the draft kept when the store goes back to the free theme from a paid one it never bought
   (leaveUnboughtTheme): it keeps that theme as `from`, so it can't go on the store until he buys it (unboughtBase). */
export type CustomTheme = { id: string; name: string; at: number; look: ThemeLook; from?: string; copyOf?: string };
/* names: the names he gave to Bastah's and bought themes in My themes (his saved designs keep theirs in `custom`) */
export type ThemeState = { owned: OwnedTheme[]; custom: CustomTheme[]; active: string; names?: Record<string, string> };

/** How many themes of his own a merchant can keep: designs he saved and copies he made, together (their looks live in this
    browser and in one seen-themes value on the server, which both have little room). The one customized copy of each
    bought theme does not count. */
export const MAX_SAVED = 10;
/** A theme he made himself (a saved design or a copy): it counts toward MAX_SAVED and can be deleted */
export const isOwnMade = (c: CustomTheme) => !c.from || typeof c.copyOf === "string";
/** The longest theme name */
export const NAME_MAX = 40;

export function loadThemeState(): ThemeState {
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? (JSON.parse(raw) as Partial<ThemeState>) : {};
    /* A saved look is a design like any other: it is checked before it is shown or put on the store (see safeDesign.ts) */
    const custom = (Array.isArray(s.custom) ? s.custom : []).filter((c) => c && typeof c.id === "string" && c.look && typeof c.look === "object").map((c) => ({ ...c, name: String(c.name ?? "").slice(0, NAME_MAX), copyOf: typeof c.copyOf === "string" ? c.copyOf.slice(0, NAME_MAX) : undefined, look: { ...c.look, ...sanitizeDesign(c.look) } as ThemeLook }))
      /* a copy of a theme that no longer exists (one removed from Bastah) is kept as a design he saved himself: it can be deleted */
      .map(({ from, ...c }) => (from && findTheme(from) ? { ...c, from } : c));
    const names = Object.fromEntries(Object.entries(s.names && typeof s.names === "object" ? s.names : {}).filter(([, v]) => typeof v === "string" && v.trim()).map(([k, v]) => [k, v.trim().slice(0, 40)]));
    return { owned: Array.isArray(s.owned) ? s.owned : [], custom, active: typeof s.active === "string" ? s.active : "", names };
  } catch {
    return { owned: [], custom: [], active: "" };
  }
}

function saveThemeState(s: ThemeState): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

/* Looks that come with a theme: in the designer anyone can try them in the preview, but they are kept in the store only for a
   merchant who bought that theme. Saad's own copies (/saad) have everything. */
/** The theme a design is: the theme itself, or for his copy of a bought theme or a design built over one, that theme */
export function baseTheme(id: string): string {
  return loadThemeState().custom.find((c) => c.id === id)?.from ?? id;
}
export const ownsLook = (themeId: string) => isOwnCopy() || isFreeTheme(themeId) || findTheme(themeId)?.inStore === false || loadThemeState().owned.some((o) => o.id === themeId);

/** The store design with every look of a theme he has not bought put back to the plain one (the rule is in
    components/themeLooks.ts; the server runs it again for the store's visitors, from the purchases it recorded). */
export const withoutUnboughtLooks = (c: StorefrontConfig): StorefrontConfig => stripPaidLooks(c, ownsLook);

/* ---------------- A paid theme needs a purchase (owner's decision, QA 94) ----------------
   The server holds the rule (server/themeOwnership.ts themeOwner): a store uses a paid theme only once Bastah recorded its
   purchase. A save that puts one on the store anyway is refused (app/api/store PUT, "theme-not-bought"), and the public
   store shows the free theme in its place. The pages ask first, with the same rule, so he is told before anything
   changes: from the server's lists (/api/themes/access) once they are here, else from what this browser knows (the theme
   store's prices and the themes he holds). Trying a paid theme in the designer's preview is always allowed. */
let access: { paid: Set<string>; bought: Set<string> } | null = null;

/** Asks the server which themes need a purchase and which ones this store bought. False when it could not be asked
    (signed out, the platform tour, no connection): the pages then go on what this browser knows. */
export async function refreshThemeAccess(): Promise<boolean> {
  if (!onServer()) return false;
  const r = await merchantCall("/api/themes/access", "GET");
  if (!r || r.status !== 200 || !Array.isArray(r.data.paid) || !Array.isArray(r.data.bought)) return false;
  access = { paid: new Set(r.data.paid.filter((x: unknown) => typeof x === "string")), bought: new Set(r.data.bought.filter((x: unknown) => typeof x === "string")) };
  return true;
}

/** Whether a theme is a paid one this store has not bought (so it can't be put on the store, only tried in the preview) */
export function notBought(themeId: string | null | undefined): boolean {
  if (!themeId || themeId.startsWith("mine-") || isOwnCopy() || isFreeTheme(themeId)) return false;
  if (access) return access.paid.has(themeId) && !access.bought.has(themeId);
  const t = findTheme(themeId);
  if (!t) return false;
  /* for sale at a price now: live in the theme store's list at a price, or a theme of the code with no row there and a price */
  const row = listing?.get(themeId);
  const paid = row ? row.status === "live" && row.price > 0 : t.price > 0 && t.inStore !== false;
  return paid && !loadThemeState().owned.some((o) => o.id === themeId);
}

/** The paid theme he has not bought that a theme of My themes is (or that his copy of one comes from, since using a copy or
    an edit of a theme is using it), or null when it may go on the store */
export function unboughtBase(id: string | null | undefined, s: ThemeState = loadThemeState()): string | null {
  if (!id) return null;
  const base = s.custom.find((c) => c.id === id)?.from ?? id;
  return notBought(base) ? base : null;
}

/** The same for a saved seen-themes value (its text, as an undo would put it back): the paid theme it would put on the
    store without a purchase, or null */
export function unboughtIn(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<ThemeState>;
    if (!s || typeof s.active !== "string") return null;
    return unboughtBase(s.active, { owned: [], active: s.active, custom: Array.isArray(s.custom) ? s.custom : [] });
  } catch {
    return null;
  }
}

/** On the dashboard (ThemeAccessNotice.tsx): a store whose theme in use is a paid one it did not buy (from before the
    rule, or bought nowhere but in this browser) goes back to Bastah's free default theme, the normal way (applyTheme), so
    it is saved like any change. His work is kept: when the theme in use is the paid theme itself, his design as it is now
    is kept in My themes as his copy of it (the one a bought theme's "Customize" makes), a draft he can use once he buys
    it; a copy of his own already keeps its design. No undo is offered (it would put the unbought theme back). Gives
    the paid theme's id, or null when nothing had to change (or it could not be saved). */
export async function leaveUnboughtTheme(lang: Lang): Promise<string | null> {
  if (!onServer() || isOwnCopy()) return null;
  /* the server could not say which themes he bought (offline, or it failed): nothing changes until it can. The prices in
     the code are not the rule (Diwan may have made a theme free or taken it out of the store). */
  if (!(await refreshThemeAccess())) return null;
  const s = loadThemeState();
  const base = unboughtBase(s.active, s);
  if (!base) return null;
  if (s.active === base && !s.custom.some((c) => c.from === base && !isOwnMade(c))) {
    const t = findTheme(base);
    const name = t ? t.name[lang] : base;
    /* his design not kept as the draft (storage full): the store stays as it is rather than lose it */
    if (!saveThemeState({ ...s, custom: [...s.custom, { id: newId(), name: `${name} ${lang === "ar" ? "(نسختي)" : "(my copy)"}`.slice(0, NAME_MAX), at: Date.now(), look: lookOf(loadConfig()), from: base }] })) return null;
  }
  return applyTheme(defaultTheme, lang) ? base : null;
}

/** After the designer saved a theme being tried (/design?theme=...) as the store design: that theme is now the one in
    use, so the server holds the save to the same rule as "Use this theme" (a paid one needs a purchase). */
export function markThemeInUse(id: string): boolean {
  if (unboughtBase(id)) return false;
  return saveThemeState({ ...loadThemeState(), active: id });
}

/** Adds the theme to the merchant's themes (prototype: no payment is taken). `method`: the way he chose to pay (one Diwan
    has on; the server checks it again). */
export async function buyTheme(t: ThemeInfo, method?: string): Promise<{ ok: true; state: ThemeState } | { ok: false; why: "method-off" | "failed" | "gone" | "other-account" } | { ok: false; why: "price-changed"; price: number }> {
  /* a signed-in account asks Bastah first (/api/themes/purchase takes the price from the theme store's list on the server and
     checks the way to pay is still open); the theme is saved as theirs only when the server took it. It sends the price the
     checkout shows, so he is never charged one he did not see, and names the account the page is for. */
  if (onServer()) {
    const r = await merchantCall("/api/themes/purchase", "POST", { themeId: t.id, method, price: t.price }, accountHeader());
    if (!r || r.status >= 300) {
      const result = r?.data?.result;
      /* the price changed since the page got the list (staff set it in Diwan): the checkout shows the new one */
      if (result === "price-changed" && typeof r?.data?.price === "number") return { ok: false, why: "price-changed", price: r.data.price };
      /* the browser's session is now another account's (signed in from another tab): this tab stops and leaves, as a
         refused save does (serverSync.ts) */
      if (r?.status === 409 && result === "other-account") {
        lostSession();
        return { ok: false, why: "other-account" };
      }
      /* "invalid": staff took the theme out of the store (Diwan) since the page got the list */
      const why = result === "method-off" ? "method-off" : result === "invalid" ? "gone" : "failed";
      /* the way to pay was switched off since the page last asked: get the current ones so the checkout shows them */
      if (why === "method-off") void refreshPublicSettings(true);
      return { ok: false, why };
    }
  }
  access?.bought.add(t.id);
  const s = loadThemeState();
  if (!s.owned.some((o) => o.id === t.id)) s.owned = [...s.owned, { id: t.id, at: Date.now(), paid: t.price }];
  saveThemeState(s);
  return { ok: true, state: s };
}

/** The look of a store design, copied so later edits to the design never change a saved theme. */
export function lookOf(c: StorefrontConfig): ThemeLook {
  const f = c.footer;
  const identity = Object.fromEntries(lookIdentity.map((k) => [k, c.identity[k]]));
  return JSON.parse(JSON.stringify({ theme: c.theme, nav: c.nav, texture: c.texture, sections: c.sections, cards: c.cards, cart: c.cart, productPage: c.productPage, categoryPage: categoryLook(c.categoryPage), footer: { background: f.background, text: f.text, style: f.style, columns: footerColumns(f), sizes: f.sizes, labels: f.labels }, header: c.header, identity, drawer: { items: c.drawer.items } })) as ThemeLook;
}

/* ---------------- Footer links on the buyer's store ---------------- */

/* A theme's sample pages (9100 to 9399) are not in the buyer's store: a link to one goes to his own page of the same kind (see matchPage) */
let samples: Map<number, InfoPage> | null = null;
const sampleOf = (id: number) => (samples ??= new Map(themes.flatMap((t) => t.pages?.() ?? []).map((p) => [p.id, p] as const))).get(id);
/** The title of a theme's sample page, to find his page of the same kind */
const sampleWords = (id: number) => { const p = sampleOf(id); return p ? [p.title.en, p.title.ar] : []; };

/* The footer columns of their own that Bastah's themes come with, by id */
let themeCols: Map<string, FooterColumn[]> | null = null;
const sameBi = (a?: Bi, b?: Bi) => (a?.en ?? "") === (b?.en ?? "") && (a?.ar ?? "") === (b?.ar ?? "");
/** A footer column a theme put there and he never changed: its title and every link's words are the theme's (its links may have
    been pointed at his pages, or dropped). Such a column goes when another design is put on. */
function fromATheme(col: FooterColumn): boolean {
  if (!themeCols) {
    themeCols = new Map();
    for (const t of [defaultTheme, ...themes]) {
      for (const c of footerColumns(t.build("en", { samples: false }).footer)) if (c.kind === "custom") themeCols.set(c.id, [...(themeCols.get(c.id) ?? []), c]);
    }
  }
  return (themeCols.get(col.id) ?? []).some((t) => sameBi(t.title, col.title) && (col.links ?? []).every((l) => (t.links ?? []).some((x) => x.id === l.id && sameBi(x.label, l.label))));
}

type NavLink = StorefrontConfig["nav"]["links"][number];
/* The menu links Bastah's themes come with */
let themeNav: NavLink[] | null = null;
/** A header link a theme brought and he never changed: its words, where it leads and its color are a theme's, and it is no
    dropdown (a theme's link he made a dropdown of, or pointed or colored himself, is his: it stays) */
const fromThemeNav = (l: NavLink) => !l.menu && (themeNav ??= [defaultTheme, ...themes].flatMap((t) => t.build("en", { samples: false }).nav.links)).some((x) => sameBi(x, l) && (x.to ?? "") === (l.to ?? "") && (x.color ?? "") === (l.color ?? ""));
/** The menu links of a store with a new design put on: the links he wrote himself stay; links a theme brought (as it wrote them)
    go, and the new design's links fill a menu that has none of his. */
function mergeNavLinks(cur: NavLink[] | undefined, theirs: NavLink[]): NavLink[] {
  const mine = (cur ?? []).filter((l) => !fromThemeNav(l));
  return mine.length ? mine : theirs;
}
/** The places of his header links that go when a design is put on (see mergeNavLinks): the side menu forgets them (dropNavHidden) */
const navGone = (cur: NavLink[] | undefined): number[] => (cur ?? []).flatMap((l, i) => (fromThemeNav(l) ? [i] : []));

/** Fixes a footer link for the pages this store really has: links to his pages stay, a theme's sample page (or a theme link left
    empty) goes to his page of the same title or kind, a link to a page he does not have is dropped (null). */
function pageLinker(pages: InfoPage[]) {
  const live = pages.filter((p) => p.published && !samplePageId(p.id));
  const has = new Set(pages.map((p) => p.id));
  return (x: FooterTab): FooterTab | null => {
    const id = pageIdOf(x.link);
    if (id !== null && !samplePageId(id)) return has.has(id) ? x : null;
    if (id === null && x.link.trim()) return x;
    const m = matchPage([...(id !== null ? sampleWords(id) : []), x.label.en, x.label.ar], live);
    /* No shipping page: the returns policy is the closest (and it is named as his page is) */
    if (m) return { ...x, link: `page:${m.page.id}`, label: m.near ? { ...m.page.title } : x.label };
    /* An empty link the theme left for him to fill stays; a sample page he does not have goes */
    return id === null ? x : null;
  };
}

const fixLinks = (list: FooterTab[] | undefined, fix: (x: FooterTab) => FooterTab | null) => (list ?? []).map(fix).filter((x): x is FooterTab => !!x);

/** His footer with the footer of a theme (or of a saved look) put on it. The layout (colors, style, columns, sizes, titles) comes from
    the theme; his own details (contact, socials, about, address, licenses, his links) stay. The theme's words only fill what he left
    empty, never the social accounts. No link is kept to a page the store does not have. */
export function mergeFooter(cur: Footer, look: ThemeLook["footer"] & Partial<Footer>, pages: InfoPage[] = loadPages()): Footer {
  const fix = pageLinker(pages);
  const fill = (k: "email" | "whatsapp" | "telegram") => (cur[k]?.trim() ? cur[k] : look[k]?.trim() || "");
  const fillBi = (mine: Bi, theirs?: Bi): Bi => ({ en: mine?.en?.trim() ? mine.en : theirs?.en ?? "", ar: mine?.ar?.trim() ? mine.ar : theirs?.ar ?? "" });
  const f: Footer = { ...cur, background: look.background, text: look.text, tabs: fixLinks(cur.tabs, fix), email: fill("email"), whatsapp: fill("whatsapp"), telegram: fill("telegram"), about: fillBi(cur.about, look.about), address: fillBi(cur.address, look.address) };
  /* A look saved before the layout was kept has only the colors: his layout stays */
  if (!look.columns) return f;
  f.style = look.style ?? cur.style;
  f.sizes = look.sizes;
  f.labels = look.labels ?? cur.labels;
  /* The columns of his own details (about, info pages, contact, social: isHisColumn) follow his own switch, and are on when he
     never used it: "Use this theme" says they stay, so a theme drawn without them (Founders hides the contact and pages
     columns, as it has link columns of its own) must not take them off his store (see hasOwnLogo above). The theme still
     places them; only whether they show is his. */
  const mineNow = footerColumns(cur);
  const theirs = footerColumns({ columns: look.columns }).flatMap((col): FooterColumn[] => {
    if (isHisColumn(col.kind)) {
      const now = mineNow.find((c) => c.kind === col.kind);
      const byHim = !!now?.byHim;
      return [{ id: col.id, kind: col.kind, visible: !byHim || now?.visible !== false, ...(byHim ? { byHim: true } : {}) }];
    }
    if (col.kind !== "custom") return [{ id: col.id, kind: col.kind, visible: col.visible !== false }];
    const links = fixLinks(col.links, fix);
    /* a column whose every link led to a missing page goes with them */
    return links.length || !col.links?.length ? [{ ...col, visible: col.visible !== false, links }] : [];
  });
  /* His own columns that the theme does not have stay at the end, with the links that still lead somewhere. A column another
     theme brought, as that theme wrote it, is not his: it goes with that theme. */
  const ids = new Set(look.columns.map((c) => c.id));
  const mine = footerColumns(cur)
    .filter((col) => col.kind === "custom" && !ids.has(col.id) && !fromATheme(col))
    .map((col) => ({ ...col, links: fixLinks(col.links, fix) }))
    .filter((col) => col.links.length);
  f.columns = [...theirs, ...mine];
  return f;
}

/** The side menu with the order and switches of a look (see withDrawerLook). His own links in it stay. */
function mergeDrawer(cur: StorefrontConfig["drawer"], look?: ThemeLook["drawer"]): StorefrontConfig["drawer"] {
  /* a look saved by hand or by an older version can hold anything: only the menu's known parts, each once, are taken */
  const known = ["categories", "pages", "links", "custom"];
  const items = Array.isArray(look?.items) ? look.items.filter((x) => x && known.includes(x.kind)) : [];
  const theirs = items.filter((x, i, all) => all.findIndex((y) => y.kind === x.kind) === i);
  if (!theirs.length) return cur;
  return { ...cur, items: withDrawerLook(cur.items, theirs) };
}

/** His identity with the look of a theme's store name (see lookIdentity). A look that has the name's look but no font or color
    of its own draws the name in the theme's usual font and color, so his are taken off. */
function mergeIdentity(design: StorefrontConfig, look?: ThemeLook["identity"]): StorefrontConfig["identity"] {
  const cur = design.identity;
  if (!look || typeof look !== "object") return cur;
  const { nameFont: _f, nameColor: _c, ...rest } = cur;
  void _f;
  void _c;
  return {
    ...rest,
    /* his logo picture shows unless he hid it himself (see hasOwnLogo) */
    showLogo: keptShowLogo(design, look.showLogo),
    align: look.align === "start" || look.align === "center" || look.align === "end" ? look.align : cur.align,
    ...(typeof look.nameFont === "string" && look.nameFont ? { nameFont: look.nameFont } : {}),
    ...(typeof look.nameColor === "string" && look.nameColor ? { nameColor: look.nameColor } : {}),
  };
}

/** A store design with a look put on it. His logo, store name, the line under it, his menu links, contact details and announcement
    bar stay as they are (the list he is shown before: applyKeeps in themesContent.ts, keep it in step). The header's switches come from the look, except the language button, which is his choice (it needs
    his words in both languages). */
export function composeDesign(cur: StorefrontConfig, look: ThemeLook, pages?: InfoPage[]): StorefrontConfig {
  const l = JSON.parse(JSON.stringify(look)) as ThemeLook;
  const list = pages ?? loadPages();
  /* only the switches the look really has (true or false) are taken */
  const lookHeader = l.header && typeof l.header === "object" ? (l.header as Record<string, unknown>) : null;
  const theirs = lookHeader ? Object.fromEntries(Object.entries(lookHeader).filter(([k, v]) => k in cur.header && typeof v === "boolean")) : {};
  const header: StorefrontConfig["header"] = { ...cur.header, ...theirs, showLanguage: cur.header.showLanguage };
  /* the header's own background and text colors are the look's too (as when a whole theme is put on: adoptTheme); a look
     with none has the plain header */
  if (lookHeader) {
    for (const k of ["background", "text"] as const) {
      const v = lookHeader[k];
      if (typeof v === "string" && v) header[k] = v;
      else delete header[k];
    }
  }
  /* the theme's links to its sample pages lead to his own pages (or his products) */
  return relinkPages({ ...cur, theme: l.theme, nav: { ...l.nav, links: mergeNavLinks(cur.nav?.links, l.nav?.links ?? []) }, texture: l.texture, sections: l.sections, cards: l.cards, /* a theme brings its basket look; his terms tick box, its words and page, the parts he switched off and what "Add to cart" does stay his */ cart: withCartLook(cur.cart, l.cart), /* a theme brings its product page look; his "Buy it now" button and its words stay his */ productPage: l.productPage ? { ...cur.productPage, style: l.productPage.style } : cur.productPage, categoryPage: withCategoryLook(cur.categoryPage, l.categoryPage), header, identity: mergeIdentity(cur, l.identity), drawer: mergeDrawer(dropNavHidden(cur.drawer, navGone(cur.nav?.links)), l.drawer), footer: mergeFooter(cur.footer, l.footer, list) }, list, sampleWords);
}

/** A whole theme design (as its build makes it) on his store: all of the theme, but who the store is stays his: the logo, the tab
    icon, his English (the language button), the announcement bar, the page background, his words, his menu links and his footer details (see mergeFooter). */
export function adoptTheme(cur: StorefrontConfig, built: StorefrontConfig, pages?: InfoPage[]): StorefrontConfig {
  const b = JSON.parse(JSON.stringify(built)) as StorefrontConfig;
  const list = pages ?? loadPages();
  return relinkPages({
    ...b,
    nav: { ...b.nav, links: mergeNavLinks(cur.nav?.links, b.nav.links) },
    /* the theme's look of the store name (lookIdentity); the rest is his, as when a look is put on: his logo and its size,
       tab icon, the name's size, the line under it, and whether he chose "Show the store logo" himself (a theme made in
       Diwan may carry one) */
    identity: mergeIdentity(cur, b.identity),
    /* his store's English (the language button: components/storeEnglish.ts) is his, never the theme's */
    header: { ...b.header, showLanguage: cur.header?.showLanguage ?? false },
    announcement: cur.announcement,
    pageBackground: cur.pageBackground,
    texts: cur.texts,
    /* his blocks on the product, category and search pages stay his (a theme build has none) */
    ...(cur.pageBlocks ? { pageBlocks: cur.pageBlocks } : {}),
    /* the theme's product page look; his "Buy it now" button and its words stay his */
    productPage: { ...cur.productPage, style: b.productPage?.style ?? cur.productPage?.style ?? "classic" },
    /* the theme's basket look; his basket settings (terms tick box, parts switched off, after "Add to cart") stay his */
    cart: withCartLook(cur.cart, b.cart),
    /* the theme's category title and rows (none: the plain ones); his filters and sorting stay his (config.ts CategoryLook) */
    categoryPage: withCategoryLook(cur.categoryPage, categoryLook(b.categoryPage) ?? {}),
    /* the theme's side menu order; his headings, left-out items and switches stay his */
    drawer: { ...b.drawer, items: withDrawerLook(dropNavHidden(cur.drawer, navGone(cur.nav?.links)).items, b.drawer.items), custom: cur.drawer.custom },
    footer: mergeFooter(cur.footer, { ...b.footer, columns: footerColumns(b.footer) }, list),
  }, list, sampleWords);
}

/** Whether a design put on now (a theme used, customized or reset in My themes) goes to the designer's draft rather than
    on the store: a signed-in store that is not live yet. Its store design is setup step 6, which the designer's Save
    does (the server opens a store only with every setup step done: app/api/store PUT "not-ready"). Sent as the store's
    design before that, the server refused it and the page said "Not saved" next to "the theme is now your store design",
    though it was kept as the draft (testing BUILD-008). So it goes to the draft from the start: the designer opens on
    it, and its Save puts it on the store once the store can open. In the tour nothing is sent: the store design is kept.
    The same with no account ("continue without an account", components/guest.ts): written straight onto the store, a
    theme made his store count as published (storage.ts storeIsLive) before any setup step was done, so the account
    menu said it was live (owner, 16 Dec 2026). */
export const designGoesToDraft = () => !demoActive() && !storeIsLive();
/* the design a theme is put on: his draft when the design goes there (it holds what he did in the designer), else the store's */
const designNow = (): StorefrontConfig => (designGoesToDraft() && loadDesignDraft()) || loadConfig();
const putDesign = (c: StorefrontConfig): boolean => (designGoesToDraft() ? saveDesignDraft(c) : saveConfig(c));

/** Makes the theme the store's design (the designer's draft while the store is not live: designGoesToDraft). A paid theme
    he has not bought (or a copy of one) is not put on: false, nothing changes (the pages ask unboughtBase first, to say why). */
export function applyTheme(t: ThemeInfo, lang: Lang): boolean {
  if (unboughtBase(t.id)) return false;
  const look = t.look ?? lookOf(t.build(lang, { samples: demoActive(), storeName: loadSetup()?.name }));
  if (!putDesign(composeDesign(designNow(), look))) return false;
  return saveThemeState({ ...loadThemeState(), active: t.id });
}

/** Keeps a design as a theme in My themes. `full` means the browser had no room (usually too many pictures). */
export function saveDesignAsTheme(name: string, cfg: StorefrontConfig = loadConfig()): "ok" | "full" | "limit" {
  const s = loadThemeState();
  /* The customized copies of bought themes do not count: only designs he saved himself and copies he made */
  if (s.custom.filter(isOwnMade).length >= MAX_SAVED) return "limit";
  const id = newId();
  const next: ThemeState = { ...s, custom: [...s.custom, { id, name: name.trim().slice(0, 40) || "My design", at: Date.now(), look: lookOf(cfg) }], active: s.active };
  return saveThemeState(next) ? "ok" : "full";
}

/** Deletes a design the merchant saved himself, or a copy he made. A bought theme, and the customized copy of one, can never be
    deleted (they can be reset). Deleting a copy never touches the theme it was copied from.
    When it is the store's design now, the store first really switches to Bastah's default design, the same way "Use this
    theme" puts it on (applyTheme: the store design and seen-themes.active both change), so the public store, the designer,
    My themes and Diwan's "theme in use" agree. The changes he made in the deleted one go with it. If the switch cannot be
    saved, nothing is deleted ("failed"). Deleting one not in use never touches the store design. */
export function deleteSavedTheme(id: string, lang: Lang): "ok" | "failed" {
  const s = loadThemeState();
  const gone = s.custom.find((c) => c.id === id && isOwnMade(c));
  if (!gone) return "failed";
  if (s.active === id && !applyTheme(defaultTheme, lang)) return "failed";
  /* read again: applyTheme just changed `active` */
  const now = loadThemeState();
  return saveThemeState({ ...now, custom: now.custom.filter((c) => c.id !== id) }) ? "ok" : "failed";
}

/** Renames a theme in My themes. An empty name gives a Bastah or bought theme its own name back (a saved design keeps its old one). */
export function renameTheme(id: string, name: string): ThemeState {
  const s = loadThemeState();
  const v = name.trim().slice(0, NAME_MAX);
  const mine = s.custom.some((c) => c.id === id);
  const names = { ...s.names };
  if (!mine) {
    if (v) names[id] = v;
    else delete names[id];
  }
  const next: ThemeState = { ...s, names, custom: mine && v ? s.custom.map((c) => (c.id === id ? { ...c, name: v } : c)) : s.custom };
  saveThemeState(next);
  return next;
}

/** A saved design, shaped like a theme of the store so the same cards and previews can show it. */
export function savedThemeInfo(c: CustomTheme): ThemeInfo {
  return {
    id: c.id,
    name: bi(c.name, c.name),
    tagline: bi("Saved from your store", "محفوظ من متجرك"),
    about: bi("", ""),
    price: 0,
    tags: [],
    features: [],
    look: c.look,
    custom: true,
    from: c.from,
    copyOf: c.copyOf,
    build: (_lang, _o) => composeDesign(loadConfig(), c.look),
  };
}

/** "Customize" on a bought theme: starts a copy of it in My themes (once), makes it the store design, and returns so the
    designer can open on it. The bought theme itself is never changed. */
export function customizeTheme(t: ThemeInfo, lang: Lang): "ok" | "full" | "not-bought" {
  /* his copy goes on the store: a copy of a paid theme he has not bought can't */
  if (unboughtBase(t.id)) return "not-bought";
  const s = loadThemeState();
  const mine = s.custom.find((c) => c.from === t.id && !isOwnMade(c));
  const look = mine ? mine.look : lookOf(t.build(lang, { samples: demoActive(), storeName: loadSetup()?.name }));
  const id = mine ? mine.id : newId();
  const custom = mine ? s.custom : [...s.custom, { id, name: `${t.name[lang]} ${lang === "ar" ? "(نسختي)" : "(my copy)"}`, at: Date.now(), look, from: t.id }];
  if (!putDesign(composeDesign(designNow(), look))) return "full";
  return saveThemeState({ ...s, custom, active: id }) ? "ok" : "full";
}

/** Puts a customized copy back to the original look of the theme it came from. If it is the store's design now, the store goes back too. */
export function resetCopy(id: string, lang: Lang): "ok" | "full" {
  const s = loadThemeState();
  const c = s.custom.find((x) => x.id === id);
  const original = findTheme(c?.from);
  if (!c || !original) return "full";
  const look = lookOf(original.build(lang, { samples: demoActive(), storeName: loadSetup()?.name }));
  if (s.active === id && !putDesign(composeDesign(designNow(), look))) return "full";
  return saveThemeState({ ...s, custom: s.custom.map((x) => (x.id === id ? { ...x, look } : x)) }) ? "ok" : "full";
}

/* A new id for a theme of his own. "mine-" tells the server it is not a theme of the theme store (server/shops.ts themeOf). */
const newId = () => `mine-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The name of a copy: "<name> (copy)", or "(copy 2)", "(copy 3)"... when that name is taken. A copy of a copy is numbered
    from the first one's name ("Lamma (copy)" gives "Lamma (copy 2)"), not "Lamma (copy) (copy)". */
export function copyName(name: string, word: string, taken: string[]): string {
  const base = name.replace(/\s*\((?:copy|نسخة)(?:\s+\d+)?\)\s*$/, "").trim() || name.trim();
  const used = new Set(taken.map((x) => x.trim().toLowerCase()));
  for (let n = 1; ; n++) {
    const end = ` (${word}${n > 1 ? ` ${n}` : ""})`;
    const v = `${base.slice(0, NAME_MAX - end.length).trim()}${end}`;
    if (!used.has(v.toLowerCase())) return v;
  }
}

/** "Make a copy" in My themes: a new theme of his own with the same design as `t` (a free design, a bought theme, its customized
    copy, a design he saved or another copy), named `name`. It is not put on the store and `t` is not changed. A copy of a bought
    or free theme keeps that theme as `from`, so it is no new purchase and its looks stay open to him (ownsLook). */
export function copyTheme(t: ThemeInfo, name: string, sourceName: string, lang: Lang): { ok: true; id: string } | { ok: false; why: "limit" | "full" } {
  const s = loadThemeState();
  if (s.custom.filter(isOwnMade).length >= MAX_SAVED) return { ok: false, why: "limit" };
  const src = s.custom.find((c) => c.id === t.id);
  /* a theme of his own: its look as kept; a free or bought theme: its look as the theme builds it (as "Use" would put it on) */
  const look = src ? (JSON.parse(JSON.stringify(src.look)) as ThemeLook) : lookOf(t.build(lang, { samples: demoActive(), storeName: loadSetup()?.name }));
  const from = src ? src.from : findTheme(t.id) ? t.id : undefined;
  const id = newId();
  const copy: CustomTheme = { id, name: name.trim().slice(0, NAME_MAX) || sourceName, at: Date.now(), look, ...(from ? { from } : {}), copyOf: sourceName.slice(0, NAME_MAX) };
  return saveThemeState({ ...s, custom: [...s.custom, copy] }) ? { ok: true, id } : { ok: false, why: "full" };
}

/** After the designer saves the store design: when the theme in use is one of his own (a copy, his customized copy of a bought
    theme or a design he saved), it keeps the new look, so it is the same design when he comes back to it. Free and bought
    themes are never changed (their look comes from Bastah). */
export function keepActiveLook(c: StorefrontConfig): void {
  const s = loadThemeState();
  if (!s.custom.some((x) => x.id === s.active)) return;
  saveThemeState({ ...s, custom: s.custom.map((x) => (x.id === s.active ? { ...x, look: lookOf(c) } : x)) });
}
