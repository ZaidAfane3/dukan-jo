import { onAccountChange } from "./accountChange";
import { noteSaved, stamp } from "./notSaved";
import type { Lang } from "./content";
import { demoSeed } from "./demoData";
import { demoActive, isOwnCopy, signedInAs } from "./demoSandbox";
import { merchantCall, onServer, type Said } from "./merchantApi";
import { lostSession } from "./serverSync";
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
import { categoryLook, footerColumns, withThemeLook, type CategoryLook, isHisColumn, matchPage, pageIdOf, relinkPages, samplePageId, type Bi, type FooterColumn, type FooterTab, type StorefrontConfig } from "./storefront/config";
import { designFrom, loadConfig, loadDesignDraft, loadDesignDraftPages, loadTemplate, storeIsLive } from "./storefront/storage";
import type { Outcome } from "./store/backend";
import { designMine, designRule, type DesignOp, type ThemesValue } from "./store/design";
import { KINDS } from "./store/kinds";
import { onItsWay, ready, reload, send, versionNow } from "./store/memory";
import { kindNow } from "./store/now";
import type { ListingRow } from "./themeListing";
import { defaultConfig } from "./storefront/config";
import { toStoreProduct, type StoreProduct } from "./storefront/useStoreData";
import { stripPaidLooks } from "./themeLooks";

/* The theme store: ready-made store designs a merchant can buy and use. A theme is a function that builds a
   store design (the same plain JSON the store designer edits), so once it is in use everything in it can be
   changed in the designer. What a merchant has of them is his store's (store/design.ts `themes`; prototype: no payment is
   taken). */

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
    bi("Best sellers with category filters, and new arrivals", "الأكثر رواجًا مع فلاتر الأقسام، ووصل حديثًا"),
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
/* Bastah's default theme keeps its old id "dukkan" in saved designs and purchases; addresses show "bastah" (owner,
   18 Dec 2026: no Dukkan anywhere a merchant can see), and an old ?theme=dukkan link still opens it */
export const themeAddress = (id: string) => (id === DEFAULT_THEME_ID ? "bastah" : id);
export const themeFromAddress = (id: string | null | undefined) => (id === "bastah" ? DEFAULT_THEME_ID : id);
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

/** When the theme came into the theme store (Diwan: first made live), for the store's "Newest" sort; 0 when not known */
export const themeReleasedAt = (id: string) => {
  const at = listing?.get(id)?.releasedAt;
  const ms = at ? Date.parse(at) : NaN;
  return Number.isFinite(ms) ? ms : 0;
};

export const findTheme = (id: string | null | undefined): ThemeInfo | null => {
  if (id === DEFAULT_THEME_ID || id === "bastah") return defaultTheme;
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

export type OwnedTheme = { id: string; at: number; paid: number };
/* A design the merchant saved as a theme */
/* `from` is the theme (bought or free) a copy was made from. The one customized copy of a bought theme ("Customize") has no
   `copyOf`: it is never deleted, it can be reset to the original look. A copy made with "Make a copy" has `copyOf` (the name
   of the theme it was copied from, to show): it can be renamed and deleted like a design he saved, and deleting it never
   touches the theme it came from. `from` is the id of a theme he owns or a free one, so a copy of a bought theme is
   no new purchase: the server still sees the bought theme (server/shops.ts themeOf), and ownsLook still asks seen-themes.owned.
   The one exception is the copy kept when the store goes back to the free theme from a paid one it never bought
   (leaveUnboughtTheme): it keeps that theme as `from`, so it can't go on the store until he buys it (unboughtBase).
   `from` stays in what is saved whatever this page knows: a theme made in Diwan is known only once the theme store's list
   is here. Whether that theme is gone is worked out when it is asked (fromOf). */
export type CustomTheme = { id: string; name: string; at: number; look: ThemeLook; from?: string; copyOf?: string };
/* names: the names he gave to Bastah's and bought themes in My themes (his saved designs keep theirs in `custom`) */
export type ThemeState = ThemesValue;

/** How many themes of his own a merchant can keep: designs he saved and copies he made, together (their looks are all in
    one value on the server, which has little room). The one customized copy of each
    bought theme does not count. */
export const MAX_SAVED = 10;
/** A theme he made himself (a saved design or a copy): it counts toward MAX_SAVED and can be deleted */
export const isOwnMade = (c: CustomTheme) => !fromOf(c) || typeof c.copyOf === "string";
/** The theme a copy was made from; undefined for a design he saved, and for a copy of a theme removed from Bastah (said
    only once the theme store's list is known): that copy counts as a design he saved himself, so it can be deleted */
const fromOf = (c: CustomTheme): string | undefined => (c.from && (findTheme(c.from) || !catalogKnown()) ? c.from : undefined);
/** The longest theme name */
export const NAME_MAX = 40;

const NO_THEMES: ThemeState = { owned: [], custom: [], active: "", names: {} };
/** His themes as the page has them (none until they are known: store/memory.ts useKind or ready) */
export const loadThemeState = (): ThemeState => kindNow("themes") ?? NO_THEMES;

/* Looks that come with a theme: in the designer anyone can try them in the preview, but they are kept in the store only for a
   merchant who bought that theme. Saad's own copies (/saad) have everything. */
/** The theme a design is: the theme itself, or for his copy of a bought theme or a design built over one, that theme */
export function baseTheme(id: string): string {
  const c = loadThemeState().custom.find((x) => x.id === id);
  return (c && fromOf(c)) ?? id;
}
export const ownsLook = (themeId: string) => isOwnCopy() || isFreeTheme(themeId) || findTheme(themeId)?.inStore === false || loadThemeState().owned.some((o) => o.id === themeId);

/** The store design with every look of a theme he has not bought put back to the plain one (the rule is in
    components/themeLooks.ts; the server runs it again for the store's visitors, from the purchases it recorded). */
export const withoutUnboughtLooks = (c: StorefrontConfig): StorefrontConfig => stripPaidLooks(c, ownsLook);

/* ---------------- A paid theme needs a purchase (owner's decision, QA 94) ----------------
   The server holds the rule (server/themeOwnership.ts themeOwner): a store uses a paid theme only once Bastah recorded its
   purchase. A change that puts one on the store anyway is refused (store/design.ts, "theme-not-bought"), and the public
   store shows the free theme in its place. The pages ask first, with the same rule, so he is told before anything
   changes: from the server's lists (/api/themes/access) once they are here, else from what this browser knows (the theme
   store's prices and the themes he holds). Trying a paid theme in the designer's preview is always allowed. */
let access: { paid: Set<string>; bought: Set<string> } | null = null;
/* another account bought other themes */
onAccountChange(() => (access = null));

/** Asks the server which themes need a purchase and which ones this store bought. False when it could not be asked
    (signed out, the platform tour, no connection): the pages then go on what this browser knows. */
export async function refreshThemeAccess(): Promise<boolean> {
  if (!onServer()) return false;
  const who = signedInAs();
  const r = await merchantCall("/api/themes/access", "GET");
  if (signedInAs() !== who) return false;
  if (!r || r.status !== 200 || !Array.isArray(r.data.paid) || !Array.isArray(r.data.bought)) return false;
  access = { paid: new Set(r.data.paid.filter((x: unknown) => typeof x === "string")), bought: new Set(r.data.bought.filter((x: unknown) => typeof x === "string")) };
  return true;
}

/** Whether a theme is a paid one this store has not bought (so it can't be put on the store, only tried in the preview) */
export function notBought(themeId: string | null | undefined, owned: OwnedTheme[] = loadThemeState().owned): boolean {
  if (!themeId || themeId.startsWith("mine-") || isOwnCopy() || isFreeTheme(themeId)) return false;
  if (access) return access.paid.has(themeId) && !access.bought.has(themeId);
  const t = findTheme(themeId);
  if (!t) return false;
  /* for sale at a price now: live in the theme store's list at a price, or a theme of the code with no row there and a price */
  const row = listing?.get(themeId);
  const paid = row ? row.status === "live" && row.price > 0 : t.price > 0 && t.inStore !== false;
  return paid && !owned.some((o) => o.id === themeId);
}

/** The paid theme he has not bought that a theme of My themes is (or that his copy of one comes from, since using a copy or
    an edit of a theme is using it), or null when it may go on the store */
export function unboughtBase(id: string | null | undefined, s: ThemeState = loadThemeState()): string | null {
  if (!id) return null;
  const base = s.custom.find((c) => c.id === id)?.from ?? id;
  return notBought(base) ? base : null;
}

/* ---------------- changing them ----------------
   Each of these sends one op (store/design.ts): the theme and the design it is put on go together, all of it or nothing,
   and the pages show it once it is kept. */

const OFFLINE: Outcome = { result: "offline" };
/* What each of them goes by, and nothing of it still on its way: the design it is put on names its version. False: it
   can't be read now. */
async function known(): Promise<boolean> {
  await Promise.all([onItsWay("design"), onItsWay("draft"), onItsWay("themes")]);
  return ready("themes", "pages", "design", "draft", "setup");
}
const sendOp = async (op: DesignOp): Promise<Outcome> => {
  const r = await send([op], { mine: designMine(op) });
  /* a note that a theme was not put on the store is about the one before (notSaved.ts) */
  if (r.result === "ok") noteSaved(designRule.key, null, stamp());
  return r;
};
/* the design a theme is put on, by its version, and the look put on it */
const onVersion = () => versionNow(designGoesToDraft() ? "draft" : "design");
const withLook = (look: ThemeLook): StorefrontConfig => designFrom(composeDesign(designNow(), look, pagesNow()));
/* the look a theme has of its own */
const builtLook = (t: ThemeInfo, lang: Lang): ThemeLook => t.look ?? lookOf(designFrom(t.build(lang, { samples: demoActive(), storeName: loadSetup()?.name })));
const copyOf = (name: string, lang: Lang) => `${name.slice(0, NAME_MAX - 10).trim()} ${lang === "ar" ? "(نسختي)" : "(my copy)"}`;

/** On the dashboard (ThemeAccessNotice.tsx): a store whose theme in use is a paid one it did not buy (from before the
    rule) goes back to Bastah's free default theme. His work is kept: when the theme in use is the paid theme itself, his
    design as it is now is kept in My themes as his copy of it (the one a bought theme's "Customize" makes), a draft he can
    use once he buys it; a copy of his own already keeps its design. No undo is offered (it would put the unbought theme
    back). Gives the paid theme's id, or null when nothing had to change (or it could not be saved). */
export async function leaveUnboughtTheme(lang: Lang): Promise<string | null> {
  if (!onServer() || isOwnCopy()) return null;
  /* the server could not say which themes he bought (offline, or it failed): nothing changes until it can. The prices in
     the code are not the rule (Diwan may have made a theme free or taken it out of the store). */
  if (!(await refreshThemeAccess()) || !(await known())) return null;
  const s = loadThemeState();
  const base = unboughtBase(s.active, s);
  if (!base) return null;
  const lost = s.active === base && !s.custom.some((c) => c.from === base && c.copyOf === undefined);
  const copy = lost ? { id: newThemeId(), name: copyOf(findTheme(base)?.name[lang] ?? base, lang), look: lookOf(designNow()) } : undefined;
  const r = await sendOp({ op: "leave", kind: "themes", id: base, v: onVersion(), ...(copy ? { copy } : {}), config: withLook(builtLook(defaultTheme, lang)) });
  return r.result === "ok" ? base : null;
}

/** Adds the theme to the merchant's themes (prototype: no payment is taken). `method`: the way he chose to pay (one Diwan
    has on; the server checks it again). */
export async function buyTheme(t: ThemeInfo, method?: string): Promise<{ ok: true } | { ok: false; why: "method-off" | "failed" | "gone" | "other-account"; /* the answer itself (whyRefused.ts) */ said: Said } | { ok: false; why: "price-changed"; price: number }> {
  /* a signed-in account asks Bastah first (/api/themes/purchase takes the price from the theme store's list on the server and
     checks the way to pay is still open); the theme is his once the server recorded it. It sends the price the
     checkout shows, so he is never charged one he did not see, and names the account the page is for. */
  if (onServer()) {
    const r = await merchantCall("/api/themes/purchase", "POST", { themeId: t.id, method, price: t.price });
    if (!r || r.status >= 300) {
      const result = r?.data?.result;
      /* the price changed since the page got the list (staff set it in Diwan): the checkout shows the new one */
      if (result === "price-changed" && typeof r?.data?.price === "number") return { ok: false, why: "price-changed", price: r.data.price };
      /* the browser's session is now another account's (signed in from another tab): this tab stops and leaves, as a
         refused save does (serverSync.ts) */
      if (r?.status === 409 && result === "other-account") {
        lostSession();
        return { ok: false, why: "other-account", said: r };
      }
      /* "invalid": staff took the theme out of the store (Diwan) since the page got the list */
      const why = result === "method-off" ? "method-off" : result === "invalid" ? "gone" : "failed";
      /* the way to pay was switched off since the page last asked: get the current ones so the checkout shows them */
      if (why === "method-off") void refreshPublicSettings(true);
      return { ok: false, why, said: r };
    }
  }
  if (!onServer()) {
    /* a guest's and the tour's themes are in this browser only, and nobody records a purchase there */
    if (!(await ready("themes"))) return { ok: false, why: "failed", said: null };
    const s = loadThemeState();
    try {
      if (!s.owned.some((o) => o.id === t.id)) localStorage.setItem(KINDS.themes.key, KINDS.themes.write({ ...s, owned: [...s.owned, { id: t.id, at: Date.now(), paid: t.price }] }));
    } catch {
      return { ok: false, why: "failed", said: null };
    }
  }
  access?.bought.add(t.id);
  await Promise.all([reload(["themes"]), refreshThemeAccess()]);
  return { ok: true };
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

/** A store design with a look put on it. It starts from his design and only the look's parts change (storefront/config.ts
    withThemeLook, the one list of them): his logo, store name, the line under it, his menu links, contact details,
    announcement bar, page background, words and page blocks stay as they are (the list he is shown before: applyKeeps
    in themesContent.ts, keep it in step). */
export function composeDesign(cur: StorefrontConfig, look: ThemeLook, pages?: InfoPage[]): StorefrontConfig {
  const l = JSON.parse(JSON.stringify(look)) as ThemeLook;
  const list = pages ?? loadPages();
  /* the theme's links to its sample pages lead to his own pages (or his products) */
  return relinkPages(
    withThemeLook(cur, l, {
      navLinks: mergeNavLinks(cur.nav?.links, l.nav?.links ?? []),
      navGone: navGone(cur.nav?.links),
      footer: mergeFooter(cur.footer, l.footer, list),
      showLogo: (theirs) => keptShowLogo(cur, theirs),
    }),
    list,
    sampleWords,
  );
}

/** A whole theme design (as its build makes it) on his store: the same as putting its look on (composeDesign, withThemeLook),
    so everything of his stays, every part of the design not a look included. As it is a whole design, a look part it
    leaves out is the plain one (the category page's title and rows), and its footer's words fill what his leaves empty
    (see mergeFooter). */
export function adoptTheme(cur: StorefrontConfig, built: StorefrontConfig, pages?: InfoPage[]): StorefrontConfig {
  const b = JSON.parse(JSON.stringify(built)) as StorefrontConfig;
  const list = pages ?? loadPages();
  return relinkPages(
    withThemeLook(cur, { ...b, categoryPage: categoryLook(b.categoryPage) ?? {} }, {
      navLinks: mergeNavLinks(cur.nav?.links, b.nav.links),
      navGone: navGone(cur.nav?.links),
      footer: mergeFooter(cur.footer, { ...b.footer, columns: footerColumns(b.footer) }, list),
      showLogo: (theirs) => keptShowLogo(cur, theirs),
    }),
    list,
    sampleWords,
  );
}

/** Whether a design put on now (a theme used, customized or reset in My themes) goes to the draft rather than on the
    store: a store that is not live yet. Its store design is setup step 6, which the designer's Save does: the designer
    opens on the draft, and its Save puts it on the store once the store can open. */
export const designGoesToDraft = () => !storeIsLive();
/* the design a theme is put on: his draft when the design goes there (it holds what he did in the designer), else the store's */
export const designNow = (): StorefrontConfig => (designGoesToDraft() && loadDesignDraft()) || loadConfig();
/* the pages that design leads to: in his draft, with the pages he made or deleted in the designer and has not saved yet,
   so a link (or footer link) to a new page of his is not taken away; else the saved pages (composeDesign's own) */
const pagesNow = (): InfoPage[] | undefined => (designGoesToDraft() && loadDesignDraftPages()) || undefined;
/** A design he saved, or the default one, drawn on his store as it is now (My themes and its previews): over his draft
    while the store is not live, where his logo and header are */
export const onHisStore = (look: ThemeLook): StorefrontConfig => composeDesign(designNow(), look);

/** Makes the theme the store's design (the draft while the store is not live: designGoesToDraft). A paid theme he has not
    bought (or a copy of one) is refused "theme-not-bought" (the pages ask unboughtBase first, to say why). */
export async function applyTheme(t: ThemeInfo, lang: Lang): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  return sendOp({ op: "use", kind: "themes", id: t.id, v: onVersion(), config: withLook(builtLook(t, lang)) });
}

/** Keeps a design as a theme in My themes: the one given, or his design now (his draft while the store is not live), never
    with a look of a paid theme he has not bought. `id`: the same for each press of one form (newThemeId), so a Save that had
    no answer is never kept twice. Refused "limit": he has as many as he can. */
export async function saveDesignAsTheme(id: string, name: string, cfg?: StorefrontConfig): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  return sendOp({ op: "add", kind: "themes", id, name: name.trim().slice(0, NAME_MAX) || "My design", look: lookOf(designFrom(withoutUnboughtLooks(cfg ?? designNow()))) });
}

/** Deletes a design the merchant saved himself, or a copy he made. A bought theme, and the customized copy of one, can never be
    deleted (they can be reset). Deleting a copy never touches the theme it was copied from.
    When it is the store's design now, the store goes back to Bastah's default design in the same change, so the public
    store, the designer, My themes and Diwan's "theme in use" agree. The changes he made in the deleted one go with it.
    Deleting one not in use never touches the store design. */
export async function deleteSavedTheme(id: string, lang: Lang): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  const { custom, active } = loadThemeState();
  /* his copy of a Bastah theme is no design of his own to delete */
  if (custom.some((c) => c.id === id && !isOwnMade(c))) return { result: "refused" };
  const used = active === id;
  return sendOp({ op: "remove", kind: "themes", id, v: onVersion(), ...(used ? { config: withLook(builtLook(defaultTheme, lang)) } : {}) });
}

/** Renames a theme in My themes. An empty name gives a Bastah or bought theme its own name back (a saved design keeps its old one). */
export async function renameTheme(id: string, name: string): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  const s = loadThemeState();
  return sendOp({ op: "rename", kind: "themes", id, was: s.custom.find((c) => c.id === id)?.name ?? s.names[id] ?? "", set: name.trim().slice(0, NAME_MAX) });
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
    from: fromOf(c),
    copyOf: c.copyOf,
    build: (_lang, _o) => onHisStore(c.look),
  };
}

/** "Customize" on a bought theme: starts a copy of it in My themes (once) and makes it the store design, so the designer
    can open on it. The bought theme itself is never changed. */
export async function customizeTheme(t: ThemeInfo, lang: Lang): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  const mine = loadThemeState().custom.find((c) => c.from === t.id && c.copyOf === undefined);
  const look = mine?.look ?? builtLook(t, lang);
  return sendOp({ op: "customize", kind: "themes", id: t.id, v: onVersion(), copy: { id: newThemeId(), name: copyOf(t.name[lang], lang), look }, config: withLook(look) });
}

/** Puts a customized copy back to the original look of the theme it came from. If it is the store's design now, the store goes back too. */
export async function resetCopy(id: string, lang: Lang): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  const s = loadThemeState();
  const original = findTheme(s.custom.find((x) => x.id === id)?.from);
  if (!original) return { result: "refused" };
  const look = builtLook(original, lang);
  return sendOp({ op: "reset", kind: "themes", id, v: onVersion(), look, ...(s.active === id ? { config: withLook(look) } : {}) });
}

/** A new id for a theme of his own. "mine-" tells the server it is not a theme of the theme store (server/shops.ts themeOf). */
export const newThemeId = () => `mine-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6).replace(/[^a-z0-9]/g, "0")}`;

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

/** "Make a copy" in My themes: a new theme of his own (`id`: newThemeId) with the same design as `t` (a free design, a
    bought theme, its customized copy, a design he saved or another copy), named `name`. It is not put on the store and `t`
    is not changed. A copy of a bought or free theme keeps that theme as `from`, so it is no new purchase and its looks stay
    open to him (ownsLook). Refused "limit": he has as many as he can. */
export async function copyTheme(id: string, t: ThemeInfo, name: string, sourceName: string, lang: Lang): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  const src = loadThemeState().custom.find((c) => c.id === t.id);
  /* a theme of his own: its look as kept; a free or bought theme: its look as the theme builds it (as "Use" would put it on) */
  const from = src ? src.from : findTheme(t.id) ? t.id : undefined;
  return sendOp({ op: "add", kind: "themes", id, name: name.trim().slice(0, NAME_MAX) || sourceName.slice(0, NAME_MAX), look: src?.look ?? builtLook(t, lang), ...(from ? { from } : {}), copyOf: sourceName.slice(0, NAME_MAX) });
}
