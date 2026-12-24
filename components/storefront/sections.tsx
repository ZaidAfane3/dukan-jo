"use client";

import { colourName, orderPays, storeDelivery, toFils, UNLIMITED_STOCK, visitorEmail } from "../safeOrder";
import { ANY_PHONE_MAX, anyPhone } from "../phone";
import { timeoutSignal } from "../timeoutSignal";
import type { FreeDelivery } from "../freeDeliveryStore";
import { cloneElement, createContext, Fragment, isValidElement, memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Lang } from "../content";
import { freeMissText, suggestFor, type FreeMiss } from "./Cart";
import { basketKey, basketParts, lineStock } from "./basketKeys";
import type { StoreColour } from "./useStoreData";
import { coverUnderHeader, displayFamily, drawnAt, drawnWhere, heroTitleFamily, shopTarget, moveXY, type Bi, type Tile, type CategoryPageConfig, type HeroBg, type HeroFont, type ProductRows, type PicEdit, type ProductPagePart, type ProductPageStyle, type SectionConfig, type TextKey, type SectionMove, type SectionMoves, type TextStyle, type StorefrontConfig, type TitleLook } from "./config";
import { basketMost, copy, currency, fillColors, freeWord, icons, isGradient, moneyIn, mostWords, onColor, picFill, picStyle, priceLang, priceOf, ProductImage } from "./parts";
import { WARM_HUE } from "./NoPhoto";
import { categoriesOf, matchCategory, type StoreData, type StoreProduct } from "./useStoreData";
import { categoryLink, categoryOfLink, productOfLink } from "./categoryLinks";
import { inCategory, menuCategories, nestCategories } from "./categories";
import { chosenProducts, type CategoryItem } from "./categories";
import { videoEmbed, videoOf } from "./video";
import { sizeOrder } from "../sizeOrder";
import { searchCopy } from "./search";
import { ShopTools } from "./ShopFilters";
import { categoryPageOf } from "./filters";
import { bannerInk, bannerSurface, cardGround, dimOn, hex, inkOn, legibleOn, mix, readsOn, stopsOf } from "./footerColors";
import { onShowSlide } from "./slideSignal";
import { PhotoViewer, viewerWords, zoomMark } from "./PhotoViewer";
import { useSpots } from "./spotSignal";
import { initialOf, isBlank } from "../safe";
import { inLang as cityIn, KNOWN_CITIES } from "../safeOrder";
import { showsRatings } from "./config";
import { cardSizes, gridSizes, pictureProps, PIC_SIZES } from "../picture";
import { shipCityLists, storePays, type StorePay } from "../platformPublic";
import type { PublicSettings } from "../diwan/platformSettings";

/* Set only inside the store designer: clicking a part of the store selects it for editing. */
export type Design = { selected: string | null; select: (id: string, field?: string) => void; /* clicking a product's picture opens its picture editor */ selectProduct?: (p: StoreProduct) => void; /* sliding a section's words or a picture sideways (null: back to its place) */ moveBit?: (sectionId: string, key: string, at: SectionMove | null) => void; /* a picture moved, stretched or turned inside its frame (null: as it was) */ editPic?: (sectionId: string, key: string, at: PicEdit | null) => void; /* dragging a colored button in the page moves it to another place in its row */ reorderChips?: (sectionId: string, from: number, to: number) => void; /* a button that leads to a page of the store shows that page in the preview (null: back to the home page) */ openPage?: (id: number | null) => void; /* a product whose page must open (the cart's suggestion in sizes or colours, added with no choice yet): the preview shows its page, as the live store does */ openProduct?: (id: number) => void; /* the preview with sample products (only offered while the store has none; never saved) */ sampleProducts?: (on: boolean) => void };

export type Ctx = {
  lang: Lang;
  compact: boolean;
  /* Only what the sections use, so that a change elsewhere (the name, the footer, another section) does not draw every section again */
  data: Pick<StoreData, "products" | "categories" | "catList" | "color" | "isDemo" | "ratings">;
  config: Pick<StorefrontConfig, "theme" | "texts" | "cards">;
  /* the products part of the page (see shopTarget): where a hero button he never set leads */
  shop?: string;
  design?: Design;
  owner?: boolean;
  /* the public store (app/[slug]): a visitor's browser, where nothing is kept for the merchant (orders and newsletter
     sign-ups go to Bastah's server) */
  visitor?: boolean;
  /* the public store: its newsletter block sends a visitor's email to Bastah's server for the merchant (its link name,
     and the info page or product page the block was on) */
  signupTo?: { slug: string; page: number | null; product: boolean };
  interactive: boolean;
  /* The basket: how many of each product, and a way to change it */
  /* the basket: by product id, or "id|size" for a product in sizes, "id~colour" for one in colours (see basketKey) */
  qty: Record<string, number>;
  /* the coupon's discount in the cart: free delivery counts the products after it */
  off?: number;
  /* why the cart charges delivery although the order may reach the free delivery amount (CartPanel onFreeMiss) */
  freeMiss?: FreeMiss;
  /* a product in sizes is added with its size, one in colours with its colour (its id); without it its page opens to choose it */
  setQty: (p: StoreProduct, n: number, size?: string, colour?: string) => void;
  /* «اشترِ الآن» / "Buy it now": checks out this product alone (its size, colour and how many), the basket left as it is;
     not in the designer */
  buyNow?: (p: StoreProduct, n: number, size?: string, colour?: string) => void;
  /* Opens a page of the store (an info page the merchant wrote) in place of the home page */
  openPage?: (id: number) => void;
  /* Shows a part of the home page (from a page of the store, it goes back home first) */
  showSection?: (id: string) => void;
  /* Opens the page of a product */
  openProduct?: (id: number) => void;
  /* Opens the page of a category of the store (its products only); not in the designer */
  openCategory?: (name: string) => void;
  /* Where the store has addresses of its own (the public store, the merchant's preview): the address of a product and
     of a category, so their links are real links (a new tab, a shared or crawled link opens them) */
  hrefs?: { product: (id: number) => string | undefined; category: (name: string) => string | undefined; /* a page of the store's own address (?page=), so its link opens in a new tab or is copied (pages test #9) */ page?: (id: number) => string | undefined };
  /* what the store really offers now, for the promises its parts make (sellsOf) */
  sells: Sells;
};

/** What the store really offers now, for the promises its pages make (the perks, the cover line, the ribbon, the free
    delivery offer): the ways to pay its checkout takes (his choice among what Bastah has on: safeOrder orderPays) and
    whether it delivers to a door (safeOrder storeDelivery), worked out as the checkout does (Cart.tsx) */
/* `returns`: the store's return policy customers can open in this language (its page id), null when it has none (pages
   test 18 Dec 2026: a store with its return policy hidden still promised «إرجاع سهل»); left out, not known (kept) */
export type Sells = { pays: StorePay[]; delivers: boolean; returns?: number | null };
export function sellsOf(platform: Pick<PublicSettings, "payment_methods" | "dukkan_ship">, d: Pick<StoreData, "shipMode" | "ownFee" | "ownCities" | "pays"> & { pages?: StoreData["pages"] }): Sells {
  return {
    pays: orderPays(storePays(platform), d.pays),
    delivers: storeDelivery(d.shipMode, { price: platform.dukkan_ship.price, cities: shipCityLists(platform) }, { fee: typeof d.ownFee === "number" ? d.ownFee : undefined, cities: d.ownCities }) !== null,
    returns: d.pages?.find((pg) => pg.legal === "returns")?.id ?? null,
  };
}

/* A small line in an elegant Latin italic (taglines such as "The Emerald Edit") */
const latinItalic: React.CSSProperties = { fontFamily: "var(--font-elegant-latin), var(--font-elegant-ar), Georgia, serif", fontStyle: "italic", fontWeight: 400 };
/* The thin ring of the store color around round pictures */
const ringColor = "color-mix(in srgb, var(--sf-primary) 40%, transparent)";

/* A size set on a wide screen, made smaller for a phone (big titles shrink more than small texts) */
const scaled = (px: number, compact: boolean) => (compact ? (px > 40 ? Math.round(px * 0.55) : Math.round(px * 0.85)) : px);

/* How a text sits and looks when the merchant set it in its editor: right, center or left (the box moves too), bold, italic */
const tx = (st?: TextStyle): React.CSSProperties =>
  st
    ? {
        ...(st.align ? { textAlign: st.align, marginLeft: st.align === "left" ? 0 : "auto", marginRight: st.align === "right" ? 0 : "auto" } : {}),
        ...(st.bold === undefined ? {} : { fontWeight: st.bold ? 800 : 400 }),
        ...(st.italic ? { fontStyle: "italic" } : {}),
      }
    : {};

/* A link a visitor may follow: "shop.com" becomes "https://shop.com" */
const linkHref = (l: string) => (/^https?:\/\//i.test(l.trim()) ? l.trim() : `https://${l.trim()}`);

/* Where a link the merchant wrote leads outside this page, the way the store's menu and footer read it (resolveLink):
   mailto:, tel:, sms: and whatsapp: stay as written (in the same tab), a bare email becomes mailto: and a phone number
   ("+962 79 …", "079…") tel:, and a web address gets https:// when it has none (in a new tab). "never" for any other
   kind of link (javascript:, data:, …), which leads nowhere; null when it is the name of a part of this page. */
function outsideLink(raw: string): { href: string; blank: boolean } | "never" | null {
  const l = (raw ?? "").trim();
  if (/^(?:mailto|tel|sms|whatsapp):[^\s<>"'`]+$/i.test(l)) return { href: l, blank: false };
  if (/^[^\s@:/]+@[^\s@:/]+\.[^\s@:/]+$/.test(l)) return { href: `mailto:${l}`, blank: false };
  if (/^\+?[\d\s\-().]+$/.test(l) && l.replace(/\D/g, "").length >= 7) return { href: `tel:${l.startsWith("+") ? "+" : ""}${l.replace(/\D/g, "")}`, blank: false };
  if (/^[a-z][a-z0-9+.-]*:/i.test(l) && !/^https?:/i.test(l) && !/^[a-z0-9.-]+:\d+(\/|$)/i.test(l)) return "never";
  if (/^https?:\/\//i.test(l) || l.includes(".")) return /\s/.test(l) ? "never" : { href: linkHref(l), blank: true };
  return null;
}

/* The ways a merchant writes the dinar: in Latin letters (JOD, JD, dinars, Jordanian dinar) and in Arabic (د.أ, دينار, دنانير, دينار أردني, دينارًا).
   Both check their neighbours by hand (\b knows no Arabic letters, and "23JOD" has no word edge); the letter before is kept, with a space after a digit. */
const latinDinar = /(^|[^A-Za-z])(?:Jordanian\s+)?(?:JOD|JD|dinars?)(?![A-Za-z])/gi;
const arabicDinar = /(^|[^ء-ي])(?:(?:دينار|دنانير)(?:ًا|ا)?(?:\s+أردني(?:ة|ًا|ا)?)?|د\s?\.\s?[أا])(?![ء-ي])/g;

/* A price the merchant wrote himself ("290 JOD", "٢٩٠ د.أ", "٢٣ دينار"): its digits are the Latin ones like every other number
   of the store, and its currency follows the store's price setting like every other price. Every way of writing the dinar,
   in either language, becomes the store's own: د.أ on Arabic prices, JOD on English ones. */
const dinarAs = (cur: string) => (_: string, before: string) => `${before}${/[0-9٠-٩]/.test(before) ? " " : ""}${cur}`;
const writtenPrice = (text: string, ctx: Ctx) => {
  const ar = priceLang(ctx.config.theme.prices, ctx.lang) === "ar";
  return ar
    ? text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/٬/g, ",").replace(/٫/g, ".").replace(latinDinar, dinarAs(currency("ar"))).replace(arabicDinar, dinarAs(currency("ar")))
    : text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/٬/g, ",").replace(/٫/g, ".").replace(arabicDinar, dinarAs(currency("en"))).replace(latinDinar, dinarAs(currency("en")));
};
/* It reads in its own direction, so "23 JOD" stays in that order on an Arabic page (and "٢٣ د.أ" on an English one) */
const WrittenPrice = ({ text, ctx }: { text: string; ctx: Ctx }) => <bdi dir={priceLang(ctx.config.theme.prices, ctx.lang) === "ar" ? "rtl" : "ltr"}>{writtenPrice(text, ctx)}</bdi>;

/* How light a hex color is (0 black … 1 white); below about 0.18 white text reads better on it than dark text */
const luminance = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 1;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/* A button can lead to a page of the store ("page:5"), a part of this page, or a web address */
const pageOf = (l: string) => {
  const m = /^page:(\d+)$/.exec((l ?? "").trim());
  return m ? Number(m[1]) : null;
};
/** A link the merchant wrote that leads to a part of the page, with words that name one of the store's categories (in
    either language: "Women" to the products), leads to that category's own page instead (the menu's rule,
    StorefrontTheme linkCategory). Null for any other link, in the designer, and where no category page opens. */
export function linkCategory(labels: (string | undefined)[] | undefined, link: string | undefined, ctx: Ctx): string | null {
  const l = (link ?? "").trim();
  /* a link to a category he picked ("cat:Women", categoryLinks.ts): that category, while the store still has it */
  const named = categoryOfLink(l);
  if (named !== null) return ctx.design || !ctx.openCategory ? null : matchCategory(named, ctx.data.categories, ctx.data.catList);
  if (ctx.design || !ctx.openCategory) return null;
  return nameOpensCategory(labels, l, ctx.data.categories, ctx.data.catList);
}
/** The rule above for a link to a part of the page (or a product) whose words name one of `categories`: that category, which
    the live store opens instead. The designer says it beside the link, so its setting never says one thing while the store
    does another (designer notes: tiles set to "Product grid" opened the category page). `list`: his categories list, so
    words naming a category in its other language count too, as in the header (matchCategory). */
export function nameOpensCategory(labels: (string | undefined)[] | undefined, link: string | undefined, categories: string[], list: CategoryItem[] | undefined): string | null {
  const l = (link ?? "").trim();
  if (!labels || !l || categoryOfLink(l) !== null || pageOf(l) !== null || outsideLink(l) !== null) return null;
  for (const x of labels) {
    const c = matchCategory(x, categories, list);
    if (c) return c;
  }
  return null;
}
/** A click on a real link that the store opens in place: a plain click opens it here; Ctrl/Cmd/Shift or another button
    leaves it to the browser (a new tab or window), as any link */
export const inPlace = (e: React.MouseEvent, open: () => void, real = true) => {
  if (real && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button > 0)) return;
  e.preventDefault();
  open();
};
/* `labels`: the link's words, in both languages, so a link that names a category leads to it (linkCategory) */
export function linkProps(l: string, ctx: Ctx, labels?: (string | undefined)[]) {
  const cat = linkCategory(labels, l, ctx);
  if (cat) {
    const href = ctx.hrefs?.category(cat);
    return { href: href ?? "#", onClick: (e: React.MouseEvent) => inPlace(e, () => ctx.openCategory?.(cat), !!href) };
  }
  /* a category the store no longer has (renamed or removed): all the products instead */
  if (categoryOfLink(l) !== null) {
    const shop = ctx.shop;
    return { href: shop ? `#${shop}` : "#", onClick: (e: React.MouseEvent) => { e.preventDefault(); if (shop) ctx.showSection?.(shop); } };
  }
  /* a product of the store ("product:12"): its own page (a real address where the store has one); one he deleted or
     hid since: all the products instead, like a category that is gone */
  const pid = productOfLink(l);
  if (pid !== null) {
    if (ctx.data.products.some((p) => p.id === pid)) {
      const href = ctx.hrefs?.product(pid);
      return { href: href ?? "#", onClick: (e: React.MouseEvent) => inPlace(e, () => ctx.openProduct?.(pid), !!href) };
    }
    const shop = ctx.shop;
    return { href: shop ? `#${shop}` : "#", onClick: (e: React.MouseEvent) => { e.preventDefault(); if (shop) ctx.showSection?.(shop); } };
  }
  const id = pageOf(l);
  if (id !== null) {
    /* its own address where the store has one (a new tab or a copied link opens it); a click opens it in place */
    const href = ctx.hrefs?.page?.(id);
    return { href: href ?? "#", onClick: (e: React.MouseEvent) => inPlace(e, () => ctx.openPage?.(id), !!href) };
  }
  /* An email, a phone number or a web address opens it; the name of a part of this page scrolls there */
  const out = outsideLink(l);
  if (out === "never") return { href: "#", onClick: (e: React.MouseEvent) => e.preventDefault() };
  if (out) return out.blank ? { href: out.href, target: "_blank", rel: "noreferrer" } : { href: out.href };
  return { href: `#${l.trim()}`, onClick: (e: React.MouseEvent) => { e.preventDefault(); ctx.showSection?.(l.trim()); } };
}

/* In the designer a button that leads to a page of the store opens that page with Ctrl+click (a plain click selects it) */
const designOpen = (link: string | undefined, ctx: Ctx) => {
  const to = pageOf(link ?? "");
  return ctx.design && to !== null ? (e: React.MouseEvent) => { if (e.ctrlKey || e.metaKey) ctx.design?.openPage?.(to); } : undefined;
};

/* A button of the hero: it leads where the merchant chose. In the designer it only selects. */
function HeroBtn({ link, ctx, children, ...rest }: { link?: string; ctx: Ctx; children: React.ReactNode; style?: React.CSSProperties; className?: string }) {
  if (link && link.trim() && !ctx.design) return <a {...linkProps(link, ctx)} {...rest}>{children}</a>;
  const to = pageOf(link ?? "");
  return (
    <button type="button" {...rest} onClick={ctx.design && to !== null ? (e) => { if (e.ctrlKey || e.metaKey) ctx.design?.openPage?.(to); } : undefined}>
      {children}
    </button>
  );
}

const card = "rounded-[var(--sf-r)] bg-white ring-1 ring-black/[0.06]";

/** Products the store picks by itself (the cover's cards, the featured row with none chosen, the deals): the ones that
    can be bought now (in stock and priced) first, sold-out or unpriced ones only after them, each in the store's order.
    Hidden products are never in the store's list. A pick the merchant made himself is kept as he made it. */
const buyableFirst = (list: StoreProduct[]): StoreProduct[] => {
  const ok = (p: StoreProduct) => p.quantity > 0 && p.price !== null;
  return [...list.filter(ok), ...list.filter((p) => !ok(p))];
};
/** The store's own pick for a picture stack of `max` pictures (the cover's cards, in every layout): only the products that
    can be bought now while there are at least `enough` of them, so a sold-out product never stands on the cover beside
    buyable ones; too few buyable ones are topped up with the others, buyable first. */
const buyablePick = (list: StoreProduct[], max: number, enough: number): StoreProduct[] => {
  const all = buyableFirst(list);
  const can = all.filter((p) => p.quantity > 0 && p.price !== null);
  return (can.length >= Math.min(enough, list.length) ? can : all).slice(0, max);
};
/* The space above and below a section follows the store's spacing choice (--sf-sy above, --sf-sb below) */
const section = (compact: boolean) => (compact ? "px-4 pt-[var(--sf-syc,1.75rem)] pb-[var(--sf-sbc,1.75rem)]" : "px-8 pt-[var(--sf-sy,2.5rem)] pb-[var(--sf-sb,2.5rem)]");
/* A band that reaches the browser's edges on a wide screen (owner, 15 Dec): the store's content keeps its column
   (StorefrontTheme STORE_COLUMN, --sf-gut is the room on each side of it) and the band's colour or picture spreads into
   that room. `pad`: the band's own side padding, which then grows by the same room so its words stay in the column.
   Nothing changes where there is no room (a phone, the designer, a window narrower than the column). */
const bleed = (pad?: string): React.CSSProperties => ({ marginInline: "calc(-1 * var(--sf-gut, 0px))", ...(pad ? { paddingInline: `calc(${pad} + var(--sf-gut, 0px))` } : {}) });

/* Whether a part shows nothing at all: no words (spaces do not count) and no picture or icon. A component counts by the children it is given. */
const media = new Set(["img", "svg", "video", "picture", "canvas", "iframe", "input", "textarea", "select"]);
const blank = (n: React.ReactNode): boolean => {
  if (n === null || n === undefined || typeof n === "boolean") return true;
  /* spaces, zero-width and direction marks alone are no text either */
  if (typeof n === "string") return isBlank(n);
  if (typeof n === "number" || typeof n === "bigint") return false;
  if (Array.isArray(n)) return n.every(blank);
  if (!isValidElement(n)) return false;
  const props = n.props as { children?: React.ReactNode; dangerouslySetInnerHTML?: unknown };
  if (typeof n.type === "string" && media.has(n.type)) return false;
  if (props.dangerouslySetInnerHTML) return false;
  if (typeof n.type !== "string" && n.type !== Fragment && !("children" in props)) return false;
  return blank(props.children);
};
/* The faint words an emptied text shows in the designer, so there is still something to click to write it again */
const emptyHint: Record<string, { en: string; ar: string }> = {
  title: { en: "Add a title", ar: "أضف عنوانًا" },
  subtitle: { en: "Add a short line", ar: "أضف سطرًا قصيرًا" },
  eyebrow: { en: "Add a small line", ar: "أضف سطرًا صغيرًا" },
  button: { en: "Add the button words", ar: "أضف نص الزر" },
  button2: { en: "Add the button words", ar: "أضف نص الزر" },
  body: { en: "Add some text", ar: "أضف نصًا" },
  text: { en: "Add some text", ar: "أضف نصًا" },
};

/** Words the merchant wrote, in their own direction: "خصم 20%" in an English store (or "Sale!" in an Arabic one) reads as written,
    while the line keeps the page's side and alignment. Never his HTML: "<b>" shows as typed. */
export const Say = ({ children }: { children: React.ReactNode }) => (blank(children) ? <>{children}</> : <bdi>{children}</bdi>);

/** A text he writes in both languages, as every block shows it: the visitor's language only. An empty one (only spaces
    count as empty) shows nothing, never the other language's words: a title he cleared is gone, and an Arabic store never
    shows the English sample words (owner, 17 Dec 2026). Drawn through Say, whose <bdi> keeps Arabic right-to-left inside an
    English page and the other way. */
/** The words on a fill: white or dark as onColor picks; a theme with the ownInk touch uses its own text color for the dark */
export const inkOnFill = (theme: StorefrontConfig["theme"], fill: string): string => {
  if (theme.fx?.includes("whiteInk") && readsOn("#ffffff", fill)) return "#ffffff";
  const on = onColor(fill);
  return on !== "#ffffff" && theme.fx?.includes("ownInk") ? hex(theme.text) || on : on;
};
/** The store's own button color (theme.buttonColor, «لون الأزرار» / "Button color") for the big picture's and the banners'
    buttons that are white otherwise: its fill and words that read on it; null while he has none */
export const ownButton = (ctx: Ctx): { background: string; color: string } | null => {
  const h = hex(ctx.config.theme.buttonColor);
  return h ? { background: h, color: inkOnFill(ctx.config.theme, h) } : null;
};
export const inLang = (b: Partial<Record<Lang, string>> | undefined, lang: Lang): string => (b?.[lang]?.trim() ? b[lang] ?? "" : "");

/** In the designer, a part of the store that can be clicked to edit it. Elsewhere it is just its children.
    In the designer an emptied text keeps its place with a faint hint in its own font and size; the store itself shows nothing. */
export function Pick({ ctx, id, field, children, block = false, className = "" }: { ctx: Ctx; id: string; field?: string; children: React.ReactNode; block?: boolean; /* its place in a row (order-last), which the store has on the part itself */ className?: string }) {
  if (!ctx.design) return <>{children}</>;
  const d = ctx.design;
  if (blank(children)) {
    const hint = <span data-sf-empty className="opacity-40">{(emptyHint[field ?? ""] ?? { en: "Add text", ar: "أضف نصًا" })[ctx.lang]}</span>;
    /* the hint goes inside the emptied element (a title, a button) so it takes that element's look; a bare text gets the hint alone */
    children = isValidElement(children) && children.type !== Fragment ? cloneElement(children as React.ReactElement<{ children?: React.ReactNode }>, undefined, hint) : hint;
  }
  return (
    <span
      role="button"
      tabIndex={0}
      /* the side panel's part for this text finds it here, to outline it while it is open (see spotSignal) */
      data-pick={field}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        d.select(id, field);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          d.select(id, field);
        }
      }}
      className={`cursor-pointer rounded-md outline-2 outline-offset-4 outline-transparent transition hover:outline-dashed hover:outline-primary focus-visible:outline-dashed focus-visible:outline-primary ${block ? "block" : "inline-block"} ${className}`}
    >
      {children}
    </span>
  );
}

/* the title look of the section being drawn, for its Heading */
const SectionTitleLook = createContext<TitleLook | undefined>(undefined);

function Heading({ title, ctx, more: moreOn, right, link: own, moreHole, onMore }: { title: string; ctx: Ctx; more?: boolean; right?: React.ReactNode; /* where "view all" leads */ link?: string; /* a section with no products yet: its "view all" shows in the designer while the merchant edits that wording, to see where it goes */ moreHole?: boolean; /* "view all" with no link: it shows every product of the section in place (Featured, Deals) */ onMore?: () => void }) {
  const c = copy[ctx.lang];
  const spots = useSpots();
  /* "view all" always leads somewhere on the store: where he set, else every product of the store (designer notes: it
     showed as plain words that did nothing); a store with no products part has no "view all" to give */
  const link = own?.trim() || (onMore ? undefined : moreOn ? ctx.shop || undefined : undefined);
  const more = !ctx.config.theme.fx?.includes("noViewAll") && (moreOn && (!!ctx.design || !!link || !!onMore)) || (!!moreHole && !!ctx.design && spots.some((x) => x.key === "viewall"));
  /* his own size, color and font for this section's title, over the theme's (a color that vanishes on the page: the theme's) */
  const look = useContext(SectionTitleLook);
  /* --sf-hs: the same size for the themes' own rules (globals.css), so a theme that draws its titles bigger or smaller still follows his */
  const lookStyle = (size: number): React.CSSProperties => {
    const px = scaled(look?.size ?? size, ctx.compact);
    return { fontFamily: look?.font ? heroTitleFamily(look.font) : "var(--sf-heading)", fontSize: px, ...({ "--sf-hs": `${px}px` } as React.CSSProperties), ...(look?.color && readsOn(look.color, ctx.config.theme.background) ? { color: look.color } : {}) };
  };
  const viewAll = ctx.config.texts.viewAll[ctx.lang] || c.viewAll;
  const light = ctx.config.theme.titleStyle === "light";
  const pop = ctx.config.theme.titleStyle === "pop";
  /* A title of only spaces: the store shows no heading, the designer a faint hint in its place (something to click) */
  const empty = isBlank(title);
  if (empty && !ctx.design && !more && !right) return null;
  /* his slanted words: the last word of the title (the one word of a one-word title), or the whole title (the h2's own class) */
  const slant = ctx.config.theme.titleSlant ?? "none";
  const lastAt = title.trimEnd().search(/\S+$/);
  const words = empty ? ctx.design ? <span data-sf-empty className="opacity-40">{emptyHint.title[ctx.lang]}</span> : null : slant === "last" && lastAt >= 0 ? <bdi>{title.slice(0, lastAt)}<span className="italic">{title.trimEnd().slice(lastAt)}</span></bdi> : <Say>{title}</Say>;
  const slantAll = slant === "all" ? "italic" : "";
  /* The ornament style: three small diamonds above a centered title; with "view all" the title sits at the start and the link at the end */
  if (ctx.config.theme.titleStyle === "ornament") {
    const h2 = <h2 className={`font-semibold leading-tight text-[var(--sf-title)] [overflow-wrap:anywhere] ${slantAll}`} style={lookStyle(ctx.config.theme.sectionTitleSize ?? 44)}>{words}</h2>;
    if (more) {
      const cls = "inline-flex min-h-[44px] items-center text-sm underline underline-offset-[6px] transition hover:opacity-70";
      return (
        <div className="mb-8 flex items-end justify-between gap-4">
          {h2}
          {link && !ctx.design ? <a {...linkProps(link, ctx)} className={cls}>{viewAll}</a> : onMore && !ctx.design ? <button type="button" onClick={onMore} className={cls}>{viewAll}</button> : <span data-spot="viewall" className={cls} onClick={designOpen(link, ctx)}>{viewAll}</span>}
          {right}
        </div>
      );
    }
    return (
      <div className="mb-10 text-center">
        <p aria-hidden className="mb-4 text-[15px] tracking-[0.6em] text-[var(--sf-primarytext,var(--sf-primary))]">◆ ◆ ◆</p>
        {h2}
        {right && <div className="mt-4 flex justify-center">{right}</div>}
      </div>
    );
  }
  const center = (look?.align ?? ctx.config.theme.titleAlign) === "center";
  const above = inLang(look?.eyebrow, ctx.lang).trim(), under = inLang(look?.sub, ctx.lang).trim();
  return (
    <>
    {above && <p className={`mb-1.5 text-sm text-[var(--sf-primarytext,var(--sf-primary))] ${center ? "text-center" : ""}`}><Say>{above}</Say></p>}
    <div data-sf-head="" className={center ? "mb-5 flex flex-col items-center gap-2 text-center" : "mb-5 flex items-end justify-between gap-4"}>
      <h2
        className={`tracking-tight text-[var(--sf-title)] [overflow-wrap:anywhere] ${slantAll} ${light ? "font-light leading-tight" : pop ? "font-extrabold leading-tight" : "font-extrabold"}`}
        style={lookStyle(ctx.config.theme.sectionTitleSize ?? (light ? 34 : pop ? 44 : 24))}
      >
        {words}
      </h2>
      {more &&
        (() => {
          /* "view all": a real link on the store when he set where it leads; in the designer a click selects (Ctrl+click opens a page) */
          const cls = pop ? "border-b-[3px] pb-0.5 text-sm font-bold text-[var(--sf-text)]" : light ? "border-b border-current pb-0.5 text-sm text-[var(--sf-text)]" : "inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--sf-title)]";
          const style: React.CSSProperties | undefined = pop ? { borderColor: "var(--sf-accent)" } : undefined;
          const inner = pop || light ? viewAll : <>{viewAll}{icons.arrow}</>;
          return link?.trim() && !ctx.design ? (
            <a {...linkProps(link, ctx)} className={`${cls} transition hover:opacity-70`} style={style}>{inner}</a>
          ) : onMore && !ctx.design ? (
            <button type="button" onClick={onMore} className={`${cls} transition hover:opacity-70`} style={style}>{inner}</button>
          ) : (
            <span data-spot="viewall" className={cls} style={style} onClick={designOpen(link, ctx)}>{inner}</span>
          );
        })()}
      {right}
    </div>
    {under && <p className={`-mt-3 mb-6 text-base text-sf-text/75 ${center ? "text-center" : ""}`}><Say>{under}</Say></p>}
    </>
  );
}

/* ---------------- Product card ---------------- */

/* His own color for words on a background of a block (decision #23): on a gradient it is kept as he chose it, whatever its
   stops (the designer warns when it is hard to read on part of it, ColorChip); on one color only where it reads there */
const ownKept = (c: string, on: string) => isGradient(on) || readsOn(c, on);
/* The page text where it reads on `on` (the card or the page), else a soft dark or light */
const inkFor = (ctx: Pick<Ctx, "config">, on: string) => legibleOn(ctx.config.theme.text || "#1c1a17", on);
/* The store's title color, and an accent (his accent, or the store color, or `color`), on `on` with the same rule */
const titleFor = (ctx: Pick<Ctx, "config">, on: string) => legibleOn(ctx.config.theme.titleColor || ctx.config.theme.text || "#1c1a17", on, inkFor(ctx, on));
const accentFor = (ctx: Pick<Ctx, "config" | "data">, on: string, color?: string) =>
  legibleOn(color || ctx.config.theme.accent || ctx.config.theme.primary || ctx.data.color || "#ae72ff", on, inkFor(ctx, on));

/** The words of a box that has a background of its own (a white card, a cover panel, a sticker, a color card, a chip):
    the page's text, title and accent colors worked out again for that background with the page text's rule (legibleOn),
    set as the box's own --sf-text / --sf-title / --sf-accenttext / --sf-primarytext / --sf-saletext, so everything inside
    that writes in the store's colors reads there (light words of a dark page never land on a white card). A background
    that is not a plain color or gradient (a picture) changes nothing. */
export const surfaceInk = (ctx: Pick<Ctx, "config" | "data">, bg: string | undefined): React.CSSProperties => {
  if (!bg || !stopsOf(bg).length) return {};
  const t = ctx.config.theme;
  const text = inkFor(ctx, bg);
  const primary = t.primary || ctx.data.color || "#ae72ff";
  return {
    color: text,
    ["--sf-text" as string]: text,
    ["--sf-title" as string]: titleFor(ctx, bg),
    ["--sf-accenttext" as string]: accentFor(ctx, bg),
    ["--sf-primarytext" as string]: legibleOn(primary, bg, text),
    ["--sf-saletext" as string]: legibleOn(t.saleColor || primary, bg, text),
  };
};

/* His price color (product grid options), with the page text's rule: kept wherever it reads 3:1 on what it sits on
   (`on`), otherwise the text color that reads there, so a white price on a white card never vanishes. The designer's
   preview draws the same, so he sees what customers see. */
const priceInk = (ctx: Ctx, on: string): React.CSSProperties =>
  ctx.config.cards.priceColor ? { color: legibleOn(ctx.config.cards.priceColor, on, inkFor(ctx, on)) } : {};

/* An icon (or initials) in the store color on a soft tint of it (`pct`% of the store color over white): the store color
   where it reads 3:1 on that tint, otherwise the text color that reads there, with the page text's rule. A store color as
   pale as the page (or white) no longer leaves an icon that vanishes. */
const onTint = (ctx: Ctx, pct: number): React.CSSProperties => {
  const p = hex(ctx.config.theme.primary || ctx.data.color);
  if (!p) return { background: `color-mix(in srgb, var(--sf-primary) ${pct}%, white)`, color: "var(--sf-primary)" };
  const bg = mix(p, "#ffffff", pct / 100);
  return { background: bg, color: legibleOn(p, bg, inkFor(ctx, bg)) };
};

/* What a product card sits on when it has no background of its own (flat cards): the page, or the tinted box of the
   Deals block */
const CardBehind = createContext<string | undefined>(undefined);

/* A discounted price shows in his discount color, when he picked one: on what it sits on (`on`), darkened toward the text
   just as far as it still reads 4.5:1 */
const saleTint = (ctx: Ctx, p: StoreProduct, on: string): React.CSSProperties | undefined =>
  p.sale !== null && ctx.config.theme.saleColor ? { color: inkOn(ctx.config.theme.saleColor, on, inkFor(ctx, on)) } : undefined;

/* The price before the discount, struck through: quieter than the price but easy to read. Its size (px) follows the price beside it,
   never under 13; its color is the text (never the discount color), dimmed only as far as it still reads 4.5:1 on `on`;
   its digits, cents and currency are written like the price's. */
function OldPrice({ p, ctx, size, on }: { p: StoreProduct; ctx: Ctx; size: number; on: string }) {
  if (p.price === null || p.sale === null) return null;
  const pl = priceLang(ctx.config.theme.prices, ctx.lang);
  const px = Math.max(13, Math.round(size));
  return (
    <s
      dir="ltr"
      data-old-price
      className="whitespace-nowrap font-medium tabular-nums"
      style={{ fontSize: px, color: dimOn(inkFor(ctx, on), on, 70), textDecorationThickness: px >= 20 ? 2 : 1.5, textDecorationColor: "color-mix(in srgb, currentColor 70%, transparent)" }}
    >
      {moneyIn(p.price, pl)} <span style={{ fontSize: "0.8em" }}>{currency(pl)}</span>
    </s>
  );
}

/** The colours of a product on its card: a small round dot of each (the merchant's own colours, a thin line so white
    shows), five at most and then "+N". Each dot is a button named for its colour (pressing one with its own pictures
    shows its first picture on the card); a colour that ran out is crossed. The card's other presses keep their job. */
function ColourDots({ p, ctx, on, onPick, centered, max = 5 }: { p: StoreProduct; ctx: Ctx; on: string | null; onPick: (id: string | null) => void; centered: boolean; /* fewer beside the round "+" button, which sits at the card's corner */ max?: number }) {
  const list = p.colours ?? [];
  const shown = list.slice(0, max);
  const more = list.length - shown.length;
  const soldOut = copy[ctx.lang].soldOut;
  return (
    <div data-colour-dots="" role="group" aria-label={ctx.lang === "ar" ? "الألوان" : "Colours"} className={`mt-1.5 flex flex-nowrap items-center ${centered ? "justify-center" : ""}`}>
      {shown.map((x) => {
        const name = colourName(x, ctx.lang);
        const gone = !p.unlimited && x.quantity <= 0;
        const picked = on === x.id;
        return (
          <button
            key={x.id}
            type="button"
            aria-pressed={picked}
            aria-label={gone ? `${name} (${soldOut})` : name}
            title={name}
            onClick={(e) => {
              e.stopPropagation();
              if (ctx.design) return;
              onPick(picked ? null : x.id);
            }}
            className="relative grid h-6 w-6 shrink-0 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)]"
          >
            <span aria-hidden className={`block h-3.5 w-3.5 rounded-full ring-1 ring-inset ring-black/20 ${picked ? "outline outline-2 outline-offset-2 outline-[var(--sf-text)]" : ""} ${gone ? "opacity-45" : ""}`} style={{ background: x.hex }} />
            {gone && <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[1.5px] w-4 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-[var(--sf-text)]" />}
          </button>
        );
      })}
      {more > 0 && <span dir="ltr" className="shrink-0 text-[11px] font-semibold text-sf-text/70">+{more}</span>}
    </div>
  );
}

/** `cols`: how many cards its row holds, so its picture is fetched in the size the card is drawn (picture.ts cardSizes) */
function ProductCard({ p, ctx, cols = 4 }: { p: StoreProduct; ctx: Ctx; cols?: number }) {
  const c = copy[ctx.lang];
  const inBasket = ctx.qty[p.id] ?? 0;
  /* a product in colours: a dot of each under its name (five at most, then "+N"); pressing a dot that has its own
     pictures shows that colour's first picture on the card */
  const [dot, setDot] = useState<string | null>(null);
  const dotColour = dot ? p.colours?.find((x) => x.id === dot) : undefined;
  const cardP: StoreProduct = dotColour?.images?.length ? { ...p, image: dotColour.images[0], focus: undefined } : p;
  const off = p.sale !== null && p.price ? Math.round((1 - p.sale / p.price) * 100) : 0;
  const out = p.quantity <= 0;
  const k = ctx.config.cards;
  /* the product's own address, where the store has addresses (sample products have none) */
  const href = !ctx.design && ctx.openProduct && p.id > 0 ? ctx.hrefs?.product(p.id) : undefined;
  const ratio = { portrait: "aspect-[4/5]", square: "aspect-square", wide: "aspect-[4/3]" }[k.image ?? "portrait"];
  const look = {
    shadow: `${card} p-2.5 hover:shadow-[0_18px_40px_-18px_rgba(31,4,51,0.25)]`,
    outline: "rounded-[var(--sf-r)] bg-white p-2.5 ring-1 ring-black/15",
    flat: "rounded-[var(--sf-r)] bg-transparent p-0",
    pop: "rounded-[var(--sf-r2)] border-2 border-[var(--sf-text)] bg-white p-3 shadow-[5px_5px_0_var(--sf-text)]",
  }[k.style ?? "shadow"];
  const pop = k.style === "pop";
  /* what the card's words sit on: white, or what is behind the card when it has no background (the page, or a tinted box) */
  const behind = useContext(CardBehind);
  const cardOn = cardGround(k, behind ?? ctx.config.theme.background);
  /* the add-to-cart button (or the + button) shows unless he turned it off; the product page keeps its own */
  const withAdd = k.showAdd ?? true;
  const plus = withAdd && k.add === "plus";
  const low = k.showStock && p.quantity > 0 && p.quantity <= 5;
  /* the basket holds all it can take of it: + stops, and the card says why */
  const most = basketMost(p.quantity);
  const atMost = inBasket > 0 && !out && inBasket >= most;
  const row = (k.info ?? "stack") === "row";
  /* centered: the name, the material line and the price under the picture, in the middle, the name and price in the titles font */
  const centered = k.info === "center";
  const second = k.hoverImage && !ctx.compact && !dotColour && p.images && p.images.length > 1 ? p.images[1] : "";
  /* his choice: the wide button sits on the picture and shows under the mouse, or when the keyboard reaches it */
  /* (ghosn: on a phone its button stands under the price, as nothing is over a picture without a mouse) */
  const over = k.add === "hover" && !(ctx.compact && ctx.config.theme.fx?.includes("ghosn"));
  /* the words of the add button: also on it as data-word, for a theme that writes them in its own way (globals.css attr(data-word)) */
  const addWord = out ? (ctx.openProduct && !plus ? backWords[ctx.lang].button : c.soldOut) : !plus && p.colours?.length ? (ctx.lang === "ar" ? "اختر اللون" : "Choose a colour") : !plus && p.sizes?.length ? (ctx.lang === "ar" ? "اختر المقاس" : "Choose a size") : ownWords(ctx, "addToCart") || c.add;
  const wideAdd = withAdd && !plus && (inBasket > 0 && !out ? (
          <div dir="ltr" data-sf-step="" className="mt-3 flex h-11 w-full items-center justify-between overflow-hidden rounded-[min(var(--sf-r),12px)] border-2 border-[var(--sf-text)] bg-white text-[var(--sf-text)]" style={surfaceInk(ctx, "#ffffff")}>
            <button
              type="button"
              onClick={() => (ctx.interactive || ctx.design) && ctx.setQty(p, inBasket - 1)}
              aria-label={`${ctx.lang === "ar" ? "إنقاص" : "Remove one"}: ${p.name}`}
              className="grid h-full w-12 place-items-center text-xl font-bold transition hover:bg-black/[0.07] active:scale-95"
            >
              −
            </button>
            <span aria-live="polite" className="text-sm font-extrabold tabular-nums">{inBasket}</span>
            <button
              type="button"
              disabled={inBasket >= most}
              onClick={() => (ctx.interactive || ctx.design) && ctx.setQty(p, inBasket + 1)}
              aria-label={`${ctx.lang === "ar" ? "زيادة" : "Add one more"}: ${p.name}`}
              className="grid h-full w-12 place-items-center text-xl font-bold transition hover:bg-black/[0.07] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              +
            </button>
          </div>
        ) : (
          /* sold out: where the store's product pages open, the button leads to the product's page and its "Remind me when it's back" */
          <button
            type="button"
            disabled={out ? !ctx.openProduct : p.price === null}
            onClick={() => (out ? ctx.openProduct?.(p.id) : (ctx.interactive || ctx.design) && ctx.setQty(p, 1))}
            aria-label={out ? (ctx.openProduct ? `${backWords[ctx.lang].button}: ${p.name}` : c.soldOut) : `${(ownWords(ctx, "addToCart") || c.add)}: ${p.name}`}
            data-sf-add=""
            data-word={addWord}
            className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-[min(var(--sf-r),12px)] border text-sm font-bold transition ${
              out && !ctx.openProduct
                ? "cursor-not-allowed border-black/10 bg-black/[0.05] text-sf-text/40"
                : out
                  ? "border-black/15 text-sf-text/80 hover:border-[var(--sf-text)] active:scale-[0.98]"
                  : "border-sf-primary/50 text-[var(--sf-primarytext,var(--sf-primary))] hover:bg-[var(--sf-primary)] hover:text-[var(--sf-on)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            }`}
          >
            {!out && icons.bag}{addWord}
          </button>
        ));

  return (
    <article
      onClick={(e) => {
        if (ctx.design) { e.stopPropagation(); ctx.design.select("cards"); return; }
        /* the buttons of the card (add, +, -, heart) keep their own job */
        if (!ctx.openProduct || (e.target as HTMLElement).closest("button")) return;
        /* the name and the picture are real links to the product's address: Ctrl/Cmd/Shift+click opens it in a new tab */
        const a = (e.target as HTMLElement).closest("a");
        if (a) return inPlace(e, () => ctx.openProduct?.(p.id), !!href);
        ctx.openProduct(p.id);
      }}
      className={`group relative overflow-hidden transition duration-300 hover:-translate-y-1 ${look} ${ctx.design || ctx.openProduct ? "cursor-pointer" : ""}`}
      /* its words in colors that read on the card (white), or on what is behind a flat card */
      style={surfaceInk(ctx, cardOn)}
    >
      <div
        className="relative overflow-hidden"
        style={{ borderRadius: pop ? "var(--sf-ri)" : k.style === "flat" ? "var(--sf-r)" : "calc(var(--sf-r) - 8px)" }}
        onClick={(e) => {
          /* In the designer, the picture itself opens the editor for which part of it stays visible */
          if (ctx.design?.selectProduct && p.image) {
            e.stopPropagation();
            ctx.design.selectProduct(p);
          }
        }}
      >
        {href ? (
          /* the same address as the name's link, once for the screen reader (the name), so it is skipped here */
          <a href={href} tabIndex={k.showName ? -1 : undefined} aria-hidden={k.showName ? true : undefined} aria-label={k.showName ? undefined : p.name} className="block">
            {/* the picture never grows under the mouse (owner, 15 Dec): the card only lifts a little */}
            <ProductImage p={cardP} flat={pop} className={`${ratio} w-full`} sizes={cardSizes(cols)} />
          </a>
        ) : (
          <ProductImage p={cardP} flat={pop} className={`${ratio} w-full`} sizes={cardSizes(cols)} />
        )}
        {/* his choice: the second picture while the mouse is over the card (a computer only; a colour dot he pressed keeps its own) */}
        {second && (
          <span aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
            <ProductImage p={{ ...p, image: second, focus: undefined }} flat={pop} className="h-full w-full" sizes={cardSizes(cols)} />
          </span>
        )}
        {k.showBadge &&
          (p.badge ? (
            <span data-sf-badge="" className="absolute start-2.5 top-2.5 rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-[#1c1a17] shadow-sm">{p.badge}</span>
          ) : (
            off > 0 && (
              <span data-sf-badge="sale" className="absolute start-2.5 top-2.5 rounded-full bg-[var(--sf-sale)] px-2.5 py-1 text-[11px] font-extrabold text-[var(--sf-onsale)] shadow">
                -{off}%
              </span>
            )
          ))}
        {over && wideAdd && (
          <div data-sf-over="" className={`absolute inset-x-3 bottom-3 z-10 [&>*]:!mt-0 [&>button]:border-[#1c1a17] [&>button]:bg-white [&>button]:text-[#1c1a17] ${ctx.compact || inBasket > 0 ? "" : "transition duration-200 [@media(hover:hover)]:translate-y-1.5 [@media(hover:hover)]:opacity-0 group-focus-within:!translate-y-0 group-focus-within:!opacity-100 group-hover:!translate-y-0 group-hover:!opacity-100"}`}>
            {wideAdd}
          </div>
        )}
        {/* no stock left: said on the picture, so it shows even when the add button is off */}
        {out && (
          <span className="absolute end-2.5 top-2.5 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">{c.soldOutTag}</span>
        )}
      </div>

      <div className={`relative px-1.5 pb-1.5 ${centered ? "pt-4 text-center" : "pt-3"}`}>
       <div className={`${row ? "flex items-start justify-between gap-3" : ""} ${plus ? (inBasket > 0 && !out ? "pe-[6.75rem]" : "pe-11") : ""}`}>
        <div className="min-w-0">
        {k.showBrand && p.brand?.trim() && <p className="line-clamp-1 text-[11px] font-bold uppercase tracking-wide text-sf-text/75"><bdi>{p.brand}</bdi></p>}
        {p.category && k.showCategory && <p className="text-xs text-sf-text/75">{p.category}</p>}
        {k.showName && (centered ? (
          <h3 dir="auto" className="line-clamp-1 font-semibold" style={{ fontFamily: "var(--sf-heading)", fontSize: ctx.compact ? 18 : 22 }}>{href ? <a href={href}><Say>{p.name}</Say></a> : <Say>{p.name}</Say>}</h3>
        ) : (
          <h3 dir="auto" className={`mt-0.5 text-sm font-bold ltr:text-left rtl:text-right ${plus && inBasket > 0 ? "line-clamp-2" : "line-clamp-1"}`}>{href ? <a href={href}><Say>{p.name}</Say></a> : <Say>{p.name}</Say>}</h3>
        ))}
        {!!p.colours?.length && (k.showColours ?? true) && <ColourDots p={p} ctx={ctx} on={dot} onPick={setDot} centered={centered} max={plus ? 3 : 5} />}
        {/* the short line ("cotton · soft · light") shows on the product page, under "Features", and here only when he turned on «سطر قصير» / "Short line" */}
        {k.showShort && p.notes?.trim() && <p dir="auto" className={`mt-0.5 line-clamp-1 text-xs text-sf-text/75 ${centered ? "" : "ltr:text-left rtl:text-right"}`}><Say>{p.notes}</Say></p>}
        {atMost ? <p role="status" className="mt-0.5 text-xs font-semibold text-amber-600">{mostWords(p.quantity, ctx.lang)}</p> : low && <p className="mt-0.5 text-xs font-semibold text-amber-600">{ctx.lang === "ar" ? `بقي ${p.quantity} فقط` : `Only ${p.quantity} left`}</p>}
        </div>
        {k.showPrice && (
          <p dir="ltr" className={`${row ? "mt-0.5 max-w-[60%] shrink-0 justify-end" : centered ? "mt-2 justify-center" : `${pop ? "mt-1 w-fit" : plus ? "mt-3 w-fit" : "mt-3"} rtl:justify-end`} flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-start`} style={{ ...priceInk(ctx, cardOn), ...(centered ? { fontFamily: "var(--sf-heading)" } : {}) }}>
            {p.price === null ? (
              <span className="text-sm text-sf-text/55">{ctx.lang === "ar" ? "بدون سعر" : "No price"}</span>
            ) : (
              <>
                {/* the price and its currency stay together; the old price goes beside them, or under them when the card is narrow */}
                <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                  {priceOf(p) === 0 ? (
                    <span className={centered ? "text-xl font-bold" : "text-base font-extrabold"} style={saleTint(ctx, p, cardOn)}>{freeWord(priceLang(ctx.config.theme.prices, ctx.lang))}</span>
                  ) : (
                    <>
                      <span className={centered ? "text-xl font-bold" : "text-base font-extrabold"} style={saleTint(ctx, p, cardOn)}>{moneyIn(priceOf(p), priceLang(ctx.config.theme.prices, ctx.lang))}</span>
                      <span className="text-[11px] font-semibold text-sf-text/70">{currency(priceLang(ctx.config.theme.prices, ctx.lang))}</span>
                    </>
                  )}
                </span>
                {k.showOldPrice && <OldPrice p={p} ctx={ctx} size={centered ? 16 : 14} on={cardOn} />}
              </>
            )}
          </p>
        )}
       </div>

        {/* Add to cart. Once the product is in the basket the button turns into  -  1  +  (both always round, whatever the store's corners: the option is "round +") */}
        {plus && (
          inBasket > 0 && !out ? (
            <div className="absolute bottom-2 end-1.5">
              <div dir="ltr" className="flex h-9 items-center overflow-hidden rounded-full border-2 border-[var(--sf-text)] bg-white text-sm font-extrabold text-[var(--sf-text)]" style={surfaceInk(ctx, "#ffffff")}>
              <button type="button" onClick={() => (ctx.interactive || ctx.design) && ctx.setQty(p, inBasket - 1)} aria-label={`${ctx.lang === "ar" ? "إنقاص" : "Remove one"}: ${p.name}`} className="grid h-full w-8 place-items-center transition hover:bg-black/10">&minus;</button>
              <span aria-live="polite" className="min-w-[1.25rem] text-center tabular-nums">{inBasket}</span>
              <button type="button" disabled={inBasket >= most} onClick={() => (ctx.interactive || ctx.design) && ctx.setQty(p, inBasket + 1)} aria-label={`${ctx.lang === "ar" ? "زيادة" : "Add one more"}: ${p.name}`} className="grid h-full w-8 place-items-center transition hover:bg-black/10 disabled:opacity-40">+</button>
            </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={out || p.price === null}
              onClick={() => (ctx.interactive || ctx.design) && ctx.setQty(p, 1)}
              data-word={addWord}
              aria-label={out ? c.soldOut : `${(ownWords(ctx, "addToCart") || c.add)}: ${p.name}`}
              className="absolute bottom-2 end-1.5 grid h-9 w-9 place-items-center rounded-full border-2 border-[var(--sf-text)] text-xl font-extrabold leading-none text-[var(--sf-text)] transition hover:scale-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              /* a dark button color gets a white + so it stays visible (mid tones keep the dark +, which reads better on them).
                 With no color chosen it is Bastah's Dark (so with a white +): the old mint default made every design look
                 like Lamma, and Lamma keeps its mint because its theme sets addColor itself. */
              style={{ background: k.addColor || "#1f0433", ...(luminance(k.addColor || "#1f0433") < 0.18 ? { color: "#ffffff" } : {}) }}
            >
              +
            </button>
          )
        )}
        {!over && wideAdd}
      </div>
    </article>
  );
}

/* ---------------- Product page ---------------- */

/* The words of the product page */
const pageWords = {
  en: {
    home: "Store", crumbs: "You are here", save: "You save", left: (n: number) => `Only ${n} left`, inStock: "In stock", always: "Always available", noPrice: "Price on request",
    qty: "Quantity", size: "Size", sizeChart: "Size chart", pickSize: "Choose a size first", colour: "Colour", pickColour: "Choose a colour first", buyNow: "Buy it now", less: "Remove one", more: "Add one more", inCart: (n: number) => `In your cart: ${n}`, total: "Total", about: "About this product", details: "Details",
    category: "Category", brand: "Brand", availability: "Availability", notes: "Description",
    freeFrom: "Free delivery on orders above", freeLeft: "Add", freeLeftEnd: "more for free delivery", freeHere: "Your order gets free delivery", ask: "Ask about this product", askText: (n: string) => `Hello, I have a question about: ${n}`, more2: "Read more", less2: "Show less",
    pickup: "Pick it up yourself", pickupD: "Collect your order from the store", picture: (i: number, n: number) => `Picture ${i} of ${n}`, prev: "Previous picture", next: "Next picture", also: "You may also like",
  },
  ar: {
    home: "المتجر", crumbs: "أنت هنا", save: "توفّر", left: (n: number) => `بقي ${n} فقط`, inStock: "متوفر", always: "متوفر دائمًا", noPrice: "السعر عند الطلب",
    qty: "الكمية", size: "المقاس", sizeChart: "جدول المقاسات", pickSize: "اختر المقاس أولًا", colour: "اللون", pickColour: "اختر اللون أولًا", buyNow: "اشترِ الآن", less: "إنقاص", more: "زيادة", inCart: (n: number) => `في سلتك: ${n}`, total: "المجموع", about: "عن المنتج", details: "التفاصيل",
    category: "التصنيف", brand: "العلامة", availability: "التوفر", notes: "الوصف",
    freeFrom: "توصيل مجاني للطلبات فوق", freeLeft: "أضف", freeLeftEnd: "بعد للحصول على توصيل مجاني", freeHere: "طلبك يحصل على توصيل مجاني", ask: "اسأل عن هذا المنتج", askText: (n: string) => `مرحبًا، عندي سؤال عن: ${n}`, more2: "اقرأ المزيد", less2: "عرض أقل",
    pickup: "استلمه بنفسك", pickupD: "استلم طلبك من المتجر", picture: (i: number, n: number) => `الصورة ${i} من ${n}`, prev: "الصورة السابقة", next: "الصورة التالية", also: "قد يعجبك أيضًا",
  },
};

/* The class names of each look of the product page (see ProductPageStyle in config.ts). Every look uses the store's own colors,
   fonts and corners through its variables, so it works with any colors the merchant picks. */
type PageSkin = {
  grid: string;
  /* around the main picture, and its shape */
  frame: string;
  ratio: string;
  thumb: string;
  thumbOn: string;
  /* the info column, the category line and the name */
  info: string;
  eyebrow: string;
  title: string;
  /* the price line, the size of the old price beside it (px), the sale label, the "you save" line */
  price: string;
  old: number;
  off: string;
  save: string;
  /* the quantity stepper and the add button */
  stepper: string;
  step: string;
  buy: string;
  added: string;
  /* «اشترِ الآن» / "Buy it now": an outlined button under the add button */
  now: string;
  /* the perks and details */
  panel: string;
  chip: string;
};
const tint = (v: string, pct: number) => `color-mix(in srgb, var(${v}) ${pct}%, transparent)`;
const pageSkins: Record<ProductPageStyle, PageSkin> = {
  classic: {
    grid: "md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] gap-10 lg:gap-14",
    frame: "overflow-hidden rounded-[var(--sf-r2)] ring-1 ring-sf-text/10",
    ratio: "aspect-[4/5]",
    thumb: "overflow-hidden rounded-[var(--sf-ri)] ring-1 ring-sf-text/10 opacity-70 hover:opacity-100",
    thumbOn: "!opacity-100 ring-2 !ring-[var(--sf-primary)]",
    info: "",
    eyebrow: "inline-flex items-center rounded-[var(--sf-pill)] bg-sf-primary/10 px-3 py-1 text-xs font-bold",
    title: "mt-3 font-extrabold leading-tight tracking-tight",
    price: "text-[34px] font-extrabold leading-none",
    old: 22,
    off: "rounded-[var(--sf-pill)] bg-[var(--sf-sale)] px-2.5 py-1 text-xs font-extrabold text-[var(--sf-onsale)]",
    save: "text-sm font-semibold",
    stepper: "h-12 rounded-[var(--sf-pill)] ring-1 ring-sf-text/20",
    step: "w-11 rounded-[var(--sf-pill)] text-xl hover:bg-sf-text/[0.07]",
    buy: "h-12 rounded-[var(--sf-pill)] bg-[var(--sf-primary)] px-6 text-[15px] font-bold text-[var(--sf-on)] shadow-[0_12px_28px_-14px_var(--sf-primary)] hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-14px_var(--sf-primary)]",
    added: "h-12 rounded-[var(--sf-pill)] bg-sf-primary/10 px-5 text-sm font-bold",
    now: "h-12 rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] px-6 text-[15px] font-bold hover:bg-sf-text/[0.06]",
    panel: "rounded-[var(--sf-r2)] bg-sf-text/[0.035] p-5 ring-1 ring-sf-text/[0.07]",
    chip: "rounded-[var(--sf-pill)] bg-sf-text/[0.06] px-3 py-1 text-sm font-semibold",
  },
  editorial: {
    grid: "md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-10 lg:gap-16",
    frame: "overflow-hidden rounded-[var(--sf-ri)]",
    ratio: "aspect-[4/5]",
    thumb: "overflow-hidden rounded-[var(--sf-ri)] opacity-55 hover:opacity-100",
    thumbOn: "!opacity-100 outline outline-1 outline-offset-2 outline-[var(--sf-text)]",
    info: "",
    eyebrow: "text-[11px] font-semibold uppercase tracking-[0.28em] text-sf-text/70 rtl:tracking-normal rtl:text-xs",
    title: "mt-3 font-semibold leading-snug ltr:uppercase ltr:tracking-[0.06em] rtl:tracking-normal",
    price: "text-xl font-semibold",
    old: 16,
    off: "text-sm font-bold text-[var(--sf-saletext,var(--sf-sale))]",
    save: "text-xs font-semibold uppercase tracking-[0.18em] text-sf-text/70 rtl:tracking-normal",
    stepper: "h-14 rounded-[var(--sf-ri)] border border-[var(--sf-text)]",
    step: "w-12 text-lg hover:bg-sf-text/[0.06]",
    buy: "h-14 rounded-[var(--sf-ri)] bg-[var(--sf-primary)] px-6 text-xs font-bold uppercase tracking-[0.24em] text-[var(--sf-on)] hover:opacity-85 rtl:tracking-normal",
    added: "h-14 rounded-[var(--sf-ri)] border border-sf-text/25 px-5 text-xs font-bold uppercase tracking-[0.18em] rtl:tracking-normal",
    now: "h-14 rounded-[var(--sf-ri)] border border-[var(--sf-text)] px-6 text-xs font-bold uppercase tracking-[0.24em] hover:bg-sf-text/[0.06] rtl:tracking-normal",
    panel: "border-t border-sf-text/15",
    chip: "border border-sf-text/25 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] rounded-[var(--sf-ri)] rtl:tracking-normal rtl:text-xs",
  },
  luxe: {
    grid: "md:grid-cols-2 gap-12 lg:gap-20",
    frame: "overflow-hidden rounded-[var(--sf-ri)]",
    ratio: "aspect-[4/5]",
    thumb: "overflow-hidden rounded-[var(--sf-ri)] opacity-60 hover:opacity-100",
    thumbOn: "!opacity-100 ring-1 ring-[var(--sf-accent)] ring-offset-2 ring-offset-[var(--sf-bg)]",
    info: "text-center",
    eyebrow: "text-[17px] text-[var(--sf-accenttext,var(--sf-accent))]",
    title: "mt-2 font-light leading-[1.15]",
    price: "text-[28px] font-light",
    old: 19,
    off: "rounded-[var(--sf-pill)] border border-[var(--sf-sale)] px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.12em] text-[var(--sf-saletext,var(--sf-sale))] rtl:tracking-normal rtl:text-xs",
    save: "text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--sf-accenttext,var(--sf-accent))] rtl:tracking-normal rtl:text-xs",
    stepper: "h-[52px] rounded-[var(--sf-pill)] border border-sf-text/25",
    step: "w-11 rounded-[var(--sf-pill)] text-lg font-light hover:bg-sf-text/[0.05]",
    buy: "h-[52px] rounded-[var(--sf-pill)] bg-[var(--sf-primary)] px-8 text-[13px] font-semibold uppercase tracking-[0.22em] text-[var(--sf-on)] hover:opacity-90 rtl:tracking-normal",
    added: "h-[52px] rounded-[var(--sf-pill)] border border-[var(--sf-accent)] px-6 text-[13px] font-semibold tracking-[0.08em] rtl:tracking-normal",
    now: "h-[52px] rounded-[var(--sf-pill)] border border-[var(--sf-text)] px-8 text-[13px] font-semibold uppercase tracking-[0.22em] hover:bg-sf-text/[0.06] rtl:tracking-normal",
    panel: "rounded-[var(--sf-ri)] border p-1.5",
    chip: "rounded-[var(--sf-pill)] border px-4 py-1.5 text-sm",
  },
  pop: {
    grid: "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-10 lg:gap-14",
    frame: "overflow-hidden rounded-[var(--sf-r2)] border-2 border-[var(--sf-text)] shadow-[6px_6px_0_var(--sf-text)]",
    ratio: "aspect-square",
    thumb: "overflow-hidden rounded-[var(--sf-ri)] border-2 border-[var(--sf-text)] hover:-translate-y-0.5",
    thumbOn: "shadow-[3px_3px_0_var(--sf-text)] -translate-y-0.5",
    info: "",
    eyebrow: "inline-flex items-center rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] px-3 py-0.5 text-xs font-extrabold",
    title: "mt-3 font-extrabold leading-[1.05]",
    price: "text-[30px] font-extrabold leading-none",
    old: 20,
    off: "rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] bg-[var(--sf-sale)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--sf-onsale)] -rotate-3",
    save: "text-sm font-bold",
    stepper: "h-14 rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] bg-[var(--sf-bg)] shadow-[3px_3px_0_var(--sf-text)]",
    step: "w-12 rounded-[var(--sf-pill)] text-2xl font-extrabold hover:bg-sf-text/10",
    buy: "h-14 rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] bg-[var(--sf-primary)] px-6 text-base font-extrabold text-[var(--sf-on)] shadow-[4px_4px_0_var(--sf-text)] hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--sf-text)] active:translate-y-0.5 active:shadow-[1px_1px_0_var(--sf-text)]",
    added: "h-14 rounded-[var(--sf-pill)] border-2 border-dashed border-[var(--sf-text)] px-5 text-sm font-extrabold",
    now: "h-14 rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] bg-[var(--sf-bg)] px-6 text-base font-extrabold shadow-[4px_4px_0_var(--sf-text)] hover:-translate-y-0.5 hover:shadow-[6px_6px_0_var(--sf-text)]",
    panel: "rounded-[var(--sf-r2)] border-2 border-[var(--sf-text)] p-4",
    chip: "rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] px-3 py-1 text-sm font-bold",
  },
};

/* The notes line ("rose · musk · incense", or one note on each line) as separate notes; null when it is a sentence */
function notesList(notes?: string): string[] | null {
  const parts = (notes ?? "").split(/\s*[·•|]\s*|\n+/).map((s) => s.trim()).filter(Boolean);
  return parts.length >= 2 && parts.length <= 8 && parts.every((s) => s.length <= 28) ? parts : null;
}

/* An arrow that points the same way in both languages (the gallery's arrows sit at the left and the right whatever the language) */
const chevron = (d: string) => <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

/* The pictures of a product: the big one, arrows and small pictures to switch when there are several. The picture stays
   still under the mouse (owner, 15 Dec); a click on it opens the pictures full screen to look closer (PhotoViewer). */
function Gallery({ p, ctx, look }: { p: StoreProduct; ctx: Ctx; look: ProductPageStyle }) {
  const s = pageSkins[look];
  const w = pageWords[ctx.lang];
  const pics = p.images ?? (p.image ? [p.image] : []);
  const [at, setAt] = useState(0);
  /* the full-screen pictures, open on this picture (not in the designer, where a click picks what to edit) */
  const [viewer, setViewer] = useState<number | null>(null);
  useEffect(() => {
    setAt(0);
    setViewer(null);
  }, [p.id]);
  const i = Math.min(at, Math.max(0, pics.length - 1));
  /* the point the merchant chose to keep visible belongs to the main picture only */
  const pic = (n: number): StoreProduct => (pics.length ? { ...p, image: pics[n], focus: pics[n] === p.image ? p.focus : undefined } : p);
  const many = pics.length > 1;
  const go = (d: number) => setAt((i + d + pics.length) % pics.length);
  const arrow = `absolute top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center bg-[var(--sf-bg)] text-[var(--sf-text)] shadow-md transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)] ${look === "pop" ? "rounded-full border-2 border-[var(--sf-text)] shadow-[2px_2px_0_var(--sf-text)]" : look === "editorial" ? "rounded-[var(--sf-ri)]" : "rounded-full"}`;
  /* the editorial look puts the small pictures in a column beside the big one on a wide screen */
  const side = look === "editorial" && !ctx.compact && many;
  const thumbs = many && (
    <div role="group" aria-label={w.picture(i + 1, pics.length)} className={side ? "flex w-16 shrink-0 flex-col gap-2.5" : `mt-3 flex gap-2.5 overflow-x-auto pb-1 ${look === "luxe" ? "justify-center" : ""}`}>
      {pics.map((src, n) => (
        <button key={src + n} type="button" onClick={() => setAt(n)} aria-label={w.picture(n + 1, pics.length)} aria-pressed={n === i} className={`shrink-0 transition ${side ? "w-16" : "w-16 sm:w-[72px]"} ${s.thumb} ${n === i ? s.thumbOn : ""}`}>
          <ProductImage p={{ ...pic(n), name: "" }} flat={look === "pop"} className={s.ratio} sizes={PIC_SIZES.small} />
        </button>
      ))}
    </div>
  );
  const main = (
    <div className={`relative ${s.frame}`}>
      {/* the picture the page is about: fetched at once, ahead of the small ones (ProductPhoto priority); its box keeps
          the look's aspect ratio, so nothing moves when it arrives. With a real photo it is a button that opens it full screen. */}
      {pics.length && !ctx.design ? (
        <button type="button" onClick={() => setViewer(i)} aria-label={`${viewerWords[ctx.lang].open}: ${w.picture(i + 1, pics.length)}`} aria-haspopup="dialog" className="group/open relative block w-full cursor-zoom-in overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--sf-text)]">
          <ProductImage p={pic(i)} flat={look === "pop"} className={`${s.ratio} w-full`} priority sizes={PIC_SIZES.zoom} />
          <span aria-hidden className="absolute end-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-[var(--sf-bg)] text-[var(--sf-text)] opacity-90 shadow-md transition-opacity group-hover/open:opacity-100">{zoomMark}</span>
        </button>
      ) : (
        <ProductImage p={pic(i)} flat={look === "pop"} className={`${s.ratio} w-full`} priority sizes={PIC_SIZES.zoom} />
      )}
      {many && (
        <>
          <button type="button" onClick={() => go(ctx.lang === "ar" ? 1 : -1)} aria-label={ctx.lang === "ar" ? w.next : w.prev} className={`${arrow} left-3`}>{chevron("M15 6l-6 6 6 6")}</button>
          <button type="button" onClick={() => go(ctx.lang === "ar" ? -1 : 1)} aria-label={ctx.lang === "ar" ? w.prev : w.next} className={`${arrow} right-3`}>{chevron("M9 6l6 6-6 6")}</button>
          <span dir="ltr" className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">{i + 1} / {pics.length}</span>
        </>
      )}
    </div>
  );
  /* closed, the page shows the picture he was looking at last */
  const full = viewer !== null && <PhotoViewer pics={pics} start={viewer} name={p.name} lang={ctx.lang} onClose={(n) => { setAt(n); setViewer(null); }} />;
  return side ? <div className="flex items-start gap-3">{thumbs}<div className="min-w-0 flex-1">{main}</div>{full}</div> : <div>{main}{thumbs}{full}</div>;
}

/* ---------------- "Remind me when it's back": a sold-out product, or a sold-out size of it ----------------
   On the public store the email goes to Bastah's server for the merchant (POST /api/public/store/<link>/back-in-stock,
   server/storeSignups.ts), counted for the merchant in Marketing > Customer notifications (he never sees the address). Once it is
   back he presses "Tell them it's back" there and Bastah emails the visitor once. Nothing is
   kept in his browser. In the merchant's preview, the designer and the tour it answers as on the store and keeps
   nothing. */

const backWords = {
  en: {
    button: "Remind me when it's back",
    label: "Your email",
    send: "Send",
    sending: "Sending…",
    thanks: "Thanks! The store will let you know when it's back.",
    bad: "Enter a valid email, like name@example.com",
    error: "We couldn't save your email. Check your connection and try again.",
    slow: "Too many tries. Wait a few minutes and try again.",
    closed: "This store isn't taking requests right now.",
    back: "Good news: it's available again. Reload the page to order it.",
    preview: "This is a preview, so the email was not saved. Emails left on your live store are counted in Marketing > Customer notifications.",
  },
  ar: {
    button: "ذكّرني عند توفّره",
    label: "بريدك الإلكتروني",
    send: "إرسال",
    sending: "جارٍ الإرسال…",
    thanks: "شكرًا! سيخبرك المتجر عند توفّره.",
    bad: "اكتب بريدًا إلكترونيًا صحيحًا، مثل name@example.com",
    error: "تعذّر حفظ بريدك. تأكّد من اتصالك وحاول مرة أخرى.",
    slow: "محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
    closed: "هذا المتجر لا يستقبل الطلبات حاليًا.",
    back: "خبر جيد: المنتج متوفّر من جديد. حدّث الصفحة لتطلبه.",
    preview: "هذه معاينة، لذلك لم يُحفظ البريد. الإيميلات التي يتركها الزوّار في متجرك المنشور تُحسب في التسويق > إشعارات العملاء.",
  },
};

function BackInStock({ p, size, colour = null, ctx, buttonClass }: { p: StoreProduct; size: string | null; /* a colour's id (a product in colours) */ colour?: string | null; ctx: Ctx; buttonClass: string }) {
  const w = backWords[ctx.lang];
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [bad, setBad] = useState(false);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState<"" | "error" | "slow" | "closed" | "back" | "preview">("");
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) field.current?.focus();
  }, [open]);
  if (done)
    return (
      <div role="status" className="w-full text-sm font-semibold">
        <p className="inline-flex items-center gap-2">{icons.check}{w.thanks}</p>
        {note === "preview" && <p className="mt-1 text-xs font-normal opacity-70">{w.preview}</p>}
      </div>
    );
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-w-[12rem] flex-1 items-center justify-center gap-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] ${buttonClass}`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
        {w.button}
      </button>
    );
  const id = `back-${p.id}`;
  return (
    <form
      noValidate
      className="w-full"
      onSubmit={(e) => {
        e.preventDefault();
        if (sending) return;
        const clean = visitorEmail(email);
        setBad(!clean);
        setNote("");
        if (!clean) return;
        const to = ctx.signupTo;
        /* the merchant's preview, the designer or the tour: answered as on the store, nothing kept anywhere */
        if (!to) {
          setNote("preview");
          setDone(true);
          return;
        }
        setSending(true);
        void fetch(`/api/public/store/${encodeURIComponent(to.slug)}/back-in-stock`, {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          signal: timeoutSignal(SIGNUP_TIMEOUT),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: clean, lang: ctx.lang, product: p.id, ...(size ? { size } : {}), ...(colour ? { colour } : {}) }),
        })
          .then(async (r) => {
            const j = (await r.json().catch(() => null)) as { result?: string } | null;
            if (r.ok && j?.result === "ok") return setDone(true);
            if (r.status === 400 && j?.result === "invalid") return setBad(true);
            setNote(r.status === 429 ? "slow" : j?.result === "in-stock" ? "back" : r.status === 409 || r.status === 404 ? "closed" : "error");
          })
          .catch(() => setNote("error"))
          .finally(() => setSending(false));
      }}
    >
      <label htmlFor={id} className="mb-2 block text-sm font-bold">{w.label}</label>
      <div className="flex flex-wrap gap-2">
        <input
          ref={field}
          id={id}
          type="email"
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setBad(false);
            setNote("");
          }}
          maxLength={120}
          aria-invalid={bad}
          placeholder="name@example.com"
          className="h-12 min-w-[12rem] flex-1 border-2 border-black/15 bg-white px-4 text-sm text-[#1c1a17] outline-none transition placeholder:text-[#1c1a17]/45 focus:border-[var(--sf-text)]"
          style={{ borderRadius: "min(var(--sf-r), 12px)" }}
        />
        <button type="submit" disabled={sending} aria-busy={sending} className={`inline-flex shrink-0 items-center justify-center gap-2 transition disabled:cursor-wait disabled:opacity-70 ${buttonClass}`}>
          {sending ? w.sending : w.send}
        </button>
      </div>
      {bad && <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">{w.bad}</p>}
      {note && <p role="alert" className="mt-2 text-xs font-semibold">{w[note]}</p>}
    </form>
  );
}

/** The page of one product: its pictures, name, price, stock and the way to buy it, then what the merchant wrote about it and other products.
    It has four looks (classic, editorial, luxe, pop); a theme picks one and the merchant can switch it in the designer. */
/* «مشاركة» / "Share" (product page; the merchant can switch it off in the designer): the phone's own share sheet where
   there is one, otherwise the page's address is copied and it says so for a moment. Not in the designer (nothing to share). */
function ShareButton({ name, ctx, className = "" }: { name: string; ctx: Ctx; className?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const ar = ctx.lang === "ar";
  const share = async () => {
    if (ctx.design || !ctx.interactive) return;
    const url = window.location.href;
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title: name, url }); } catch { /* he closed the sheet */ }
      return;
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); } catch { /* no clipboard: nothing to say */ }
  };
  return (
    <button type="button" onClick={share} className={`inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold underline-offset-4 transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)] ${className}`}>
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6" /></svg>
      <span aria-live="polite">{copied ? (ar ? "تم نسخ الرابط" : "Link copied") : ar ? "مشاركة" : "Share"}</span>
    </button>
  );
}

export function ProductPage({ p, ctx, onBack, look = "classic", fd, pickup = false, sections, ask, buyNow, hide = [], few }: {
  p: StoreProduct; ctx: Ctx; onBack: () => void; look?: ProductPageStyle; fd?: FreeDelivery; pickup?: boolean;
  /* «بقي N فقط» / "Only N left" at this many or fewer (productPage.few; none: 5; 0: never) */
  few?: number;
  /* the parts of the page the merchant switched off in the designer */
  hide?: ProductPagePart[];
  /* the store's sections: the promises of its perks section (delivery, returns...) show on the page too, in the merchant's own words */
  sections?: SectionConfig[];
  /* the store's WhatsApp chat: a button asks about this product there */
  ask?: string;
  /* the «اشترِ الآن» / "Buy it now" button is on (productPage.buyNow), with his own words for it (empty: the store's) */
  buyNow?: Bi;
}) {
  const c = copy[ctx.lang];
  const w = pageWords[ctx.lang];
  const s = pageSkins[look] ?? pageSkins.classic;
  const luxe = look === "luxe", pop = look === "pop", editorial = look === "editorial";
  const pl = priceLang(ctx.config.theme.prices, ctx.lang);
  /* clothing and shoes: the customer picks a size, and the stock and the basket are that size's */
  const sized = !!p.sizes?.length;
  const [size, setSize] = useState<string | null>(null);
  /* a product in colours: the customer picks a colour (the first one that has stock is chosen when the page opens), and
     the pictures, the stock, the sold-out sizes and the basket are that colour's */
  const coloured = !!p.colours?.length;
  const firstColour = (x: StoreProduct) => (x.colours?.find((c) => x.unlimited || c.quantity > 0) ?? x.colours?.[0])?.id ?? null;
  const [colour, setColour] = useState<string | null>(() => firstColour(p));
  const chosen = coloured ? p.colours?.find((c) => c.id === colour) : undefined;
  /* the size chart, opened over the page */
  const [chartOpen, setChartOpen] = useState(false);
  const sizeLeft = chosen ? (!sized || size ? lineStock(p, size, chosen.id) : chosen.quantity) : sized && size ? p.sizes?.find((z) => z.name === size)?.quantity ?? 0 : p.quantity;
  const out = chosen || (sized && size) ? sizeLeft <= 0 : p.quantity <= 0;
  const unlimited = !sized && (!!p.unlimited || p.quantity >= UNLIMITED_STOCK);
  /* «بقي N فقط» / "Only N left": at his number or fewer (productPage.few; none: 5; 0: never), from the stock he keeps */
  const fewAt = few ?? 5;
  const low = !out && !unlimited && fewAt > 0 && sizeLeft <= fewAt;
  /* a colour that has none left (of the size chosen): its swatch is crossed out */
  const colourGone = (c: StoreColour) => (sized ? (size ? (c.sizes?.[size] ?? 0) : c.quantity) <= 0 : !unlimited && c.quantity <= 0);
  const inBasket = (sized && !size) || (coloured && !chosen) ? 0 : ctx.qty[basketKey(p.id, size, chosen?.id)] ?? 0;
  /* how many to add: chosen before adding; once it is in the basket the same buttons change the basket */
  const [pick, setPick] = useState(1);
  const [more, setMore] = useState(false);
  /* a product that is not delivered to an address (a code, a service: safeOrder productShips) promises no delivery */
  const perkLine = perkLineWith(p.noShip ? { ...ctx.sells, delivers: false } : ctx.sells);
  useEffect(() => { setPick(1); setMore(false); setSize(null); setColour(firstColour(p)); }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setPick(1), [size, colour]);
  const count = inBasket > 0 ? inBasket : pick;
  /* the stepper stops at what the basket takes: the stock (of that size), or with no limit one order's most (999) */
  const most = basketMost(sizeLeft);
  const setCount = (n: number) => (inBasket > 0 ? ctx.setQty(p, n, size ?? undefined, chosen?.id) : setPick(Math.max(1, Math.min(Math.max(1, most), n))));
  /* a product in sizes waits for its size before it can be added, one in colours for its colour */
  const needColour = coloured && !chosen;
  const needSize = (sized && !size) || needColour;
  const now = priceOf(p);
  const off = p.sale !== null && p.price ? Math.round((1 - p.sale / p.price) * 100) : 0;
  const saved = p.sale !== null && p.price ? p.price - p.sale : 0;
  const amount = (n: number) => <bdi dir="ltr">{moneyIn(n, pl)} {currency(pl)}</bdi>;
  /* suggestions: the same category first, then featured products, then the rest */
  const others = suggestFor(ctx.data.products, [p], 4);

  /* the pictures shown: the colour chosen's own when it has some (the gallery starts again on its first), else the product's */
  const own = chosen?.images?.length ? chosen.images : null;
  const shownP: StoreProduct = own ? { ...p, image: own[0], images: own, focus: undefined } : p;
  const galleryKey = own ? `c-${chosen?.id}` : "all";
  const notes = notesList(p.notes);
  const lead = notes ? "" : p.notes ?? "";
  const about = p.description ?? "";
  const long = about.length > 360 || about.split("\n").length > 6;
  /* the free delivery offer follows what is already in the basket */
  /* (kept to the fils, as the cart and the server test it) */
  const basket = toFils(Object.entries(ctx.qty).reduce((t, [key, n]) => {
    const x = ctx.data.products.find((y) => String(y.id) === basketParts(key).id);
    return t + (x ? n * priceOf(x) : 0);
  }, 0) - (ctx.off ?? 0));
  /* open: a page the promise opens (a returns promise: the store's return policy) */
  const perks: { icon: React.ReactNode; t: React.ReactNode; d?: React.ReactNode; bar?: number; open?: number }[] = [];
  /* free delivery is only promised by a store that delivers to a door, on a product it delivers */
  if (fd?.on && ctx.sells.delivers && !p.noShip) {
    perks.push(
      basket >= fd.min
        ? ctx.freeMiss ? { icon: icons.truck, t: freeMissText(ctx.freeMiss, ctx.lang) } : { icon: icons.truck, t: w.freeHere, bar: 1 }
        : basket > 0
          ? { icon: icons.truck, t: <>{w.freeLeft} {amount(fd.min - basket)} {w.freeLeftEnd}</>, d: <>{w.freeFrom} {amount(fd.min)}</>, bar: basket / fd.min }
          : { icon: icons.truck, t: <>{w.freeFrom} {amount(fd.min)}</> },
    );
  }
  if (pickup && !p.noShip) perks.push({ icon: icons.pin, t: w.pickup, d: w.pickupD });
  const promises = sections?.find((x): x is Extract<SectionConfig, { type: "perks" }> => x.type === "perks" && x.visible)?.settings.items ?? [];
  const perkIcon = { truck: icons.truck, shield: icons.shield, returns: icons.returns, gift: icons.gift, clock: icons.clock, chat: icons.chat };
  for (const x of promises.slice(0, 4)) {
    const t = inLang(x.title, ctx.lang);
    if (isBlank(t)) continue;
    /* the payment and delivery promises follow what the store offers (see perkLineWith) */
    const d = perkLine(x, ctx.lang);
    if (d === null) continue;
    const open = promisesReturns(x) && typeof ctx.sells.returns === "number" && ctx.openPage ? ctx.sells.returns : undefined;
    // eslint-disable-next-line @next/next/no-img-element
    perks.push({ icon: x.icon === "image" && x.image ? <img src={x.image} alt="" className="h-5 w-5 object-contain" /> : perkIcon[x.icon as keyof typeof perkIcon] ?? icons.truck, t, d: d || undefined, ...(open !== undefined ? { open } : {}) });
  }
  /* only a WhatsApp chat gets the product's name written in the message */
  const askHref = ask ? (/wa\.me\//i.test(ask) ? `${ask}${ask.includes("?") ? "&" : "?"}text=${encodeURIComponent(w.askText(p.name))}` : ask) : "";
  const details = [
    p.brand ? [w.brand, p.brand] : null,
    p.category ? [w.category, categoriesOf(p).join(ctx.lang === "ar" ? "، " : ", ")] : null,
    [w.availability, out ? c.soldOut : low ? w.left(sizeLeft) : unlimited ? w.always : w.inStock],
  ].filter(Boolean) as [string, string][];
  /* a long name gets a smaller title, so it never fills the whole column */
  const titleSize = Math.round({ classic: [28, 40], editorial: [24, 32], luxe: [32, 50], pop: [32, 48] }[look][ctx.compact ? 0 : 1] * (p.name.length > 60 ? 0.62 : p.name.length > 32 ? 0.78 : 1));
  const chipTints = ["--sf-primary", "--sf-accent", "--sf-sale"];

  const eyebrow = (p.category || p.brand || p.badge) && (
    <div className={`flex flex-wrap items-center gap-2 ${luxe ? "justify-center" : ""}`}>
      {(p.brand || p.category) && (
        <span className={s.eyebrow} style={luxe ? latinItalic : pop ? { background: tint("--sf-accent", 22) } : undefined}>
          {[p.brand, p.category].filter(Boolean).join(editorial ? " / " : " · ")}
        </span>
      )}
      {p.badge && (
        <span className={pop ? "rotate-2 rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] bg-[var(--sf-primary)] px-3 py-0.5 text-xs font-extrabold text-[var(--sf-on)] shadow-[2px_2px_0_var(--sf-text)]" : editorial ? "border border-[var(--sf-text)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] rtl:tracking-normal rtl:text-xs" : luxe ? "text-[11px] font-semibold uppercase tracking-[0.24em] text-sf-text/70 rtl:tracking-normal rtl:text-xs" : "rounded-[var(--sf-pill)] bg-[var(--sf-primary)] px-3 py-1 text-xs font-bold text-[var(--sf-on)]"}>
          {luxe && (p.brand || p.category) ? <span aria-hidden className="me-2 text-[var(--sf-accenttext,var(--sf-accent))]">·</span> : null}{p.badge}
        </span>
      )}
    </div>
  );

  /* what the price sits on: the page, or in the pop look its pill of the accent color (20% over the page) */
  const pageBg = hex(ctx.config.theme.background);
  const accentHex = hex(ctx.config.theme.accent || ctx.config.theme.primary || ctx.data.color);
  const priceOn = pop && pageBg && accentHex ? mix(accentHex, pageBg, 0.2) : ctx.config.theme.background;
  const price = p.price === null ? (
    <p className="text-base font-semibold text-sf-text/72">{w.noPrice}</p>
  ) : (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${luxe ? "justify-center" : ""}`}>
      <span
        dir="ltr"
        className={`inline-flex items-baseline gap-1.5 ${pop ? "rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] px-4 py-2 shadow-[3px_3px_0_var(--sf-text)]" : ""}`}
        style={{ ...priceInk(ctx, priceOn), ...(pop ? { background: tint("--sf-accent", 20) } : {}) }}
      >
        <span className={s.price} style={{ ...saleTint(ctx, p, ctx.config.theme.background), ...(luxe ? { fontFamily: "var(--sf-heading)" } : {}) }}>{now === 0 ? freeWord(pl) : moneyIn(now, pl)}</span>
        {now !== 0 && <span className={`text-sm font-semibold ${pop ? "text-[var(--sf-text)]" : "opacity-70"}`}>{currency(pl)}</span>}
      </span>
      <OldPrice p={p} ctx={ctx} size={s.old} on={ctx.config.theme.background} />
      {off > 0 && <span dir="ltr" className={s.off}>-{off}%</span>}
    </div>
  );

  const stock = (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm font-semibold ${luxe ? "justify-center" : ""} ${editorial ? "text-xs uppercase tracking-[0.16em] rtl:tracking-normal" : ""}`}>
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className={`h-2 w-2 rounded-full ${out ? "bg-rose-500" : low ? "bg-amber-500" : "bg-emerald-500"} ${!out && !low ? "shadow-[0_0_0_4px_rgba(16,185,129,0.18)]" : ""}`} />
        {out ? c.soldOut : low ? w.left(sizeLeft) : unlimited ? w.always : w.inStock}
      </span>
      {/* a few left: five small bars, as many filled as there are pieces */}
      {low && (
        <span aria-hidden className="inline-flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => <span key={n} className={`h-1.5 w-4 rounded-full ${n <= sizeLeft ? "bg-amber-500" : "bg-sf-text/15"}`} />)}
        </span>
      )}
    </div>
  );

  const step = `grid h-full place-items-center leading-none transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)] ${s.step}`;
  /* theme.fx buyPair, buyStack, buyRow (globals.css): how the count and the two buttons stand */
  const buyShape = ctx.config.theme.fx?.some((x) => x === "buyPair" || x === "buyStack" || x === "buyRow");
  const buy = (
    <div data-sf-buyrow="" className={`flex flex-wrap items-stretch gap-3 ${luxe ? "justify-center" : ""}`}>
      {/* what the count comes to: hidden unless a theme shows it (globals.css) */}
      {!out && p.price !== null && now > 0 && <p data-sf-buytotal="" className="hidden"><span>{ctx.lang === "ar" ? "السعر" : "Price"}</span><span dir="auto">{amount(now * count)}</span></p>}
      {!out && p.price !== null && (
        <div dir="ltr" role="group" data-sf-pageqty="" aria-label={w.qty} className={`inline-flex shrink-0 items-center ${s.stepper}`}>
          <button type="button" className={step} disabled={inBasket === 0 && pick <= 1} onClick={() => setCount(count - 1)} aria-label={`${w.less}: ${p.name}`}>−</button>
          <span aria-live="polite" className="min-w-[2.5rem] text-center text-base font-extrabold tabular-nums">{count}</span>
          <button type="button" className={step} disabled={count >= most} onClick={() => setCount(count + 1)} aria-label={`${w.more}: ${p.name}`}>+</button>
        </div>
      )}
      {!out && p.price !== null && !needSize && count >= most && <p role="status" className="w-full text-xs font-semibold text-amber-600">{mostWords(sizeLeft, ctx.lang)}</p>}
      {out ? (
        /* sold out (or the size chosen is): the visitor can leave an email to hear when it is back */
        <BackInStock key={`${p.id}|${size ?? ""}|${chosen?.id ?? ""}`} p={p} size={size} colour={chosen?.id ?? null} ctx={ctx} buttonClass={s.buy} />
      ) : inBasket > 0 ? (
        <p role="status" data-sf-pagein="" className={`flex min-w-[12rem] flex-1 flex-wrap items-center justify-center gap-x-2 text-center ${s.added}`}>
          <span className="inline-flex items-center gap-1.5">{icons.check}{w.inCart(inBasket)}</span>
          <span className="opacity-70">– {w.total} {amount(now * inBasket)}</span>
        </p>
      ) : (
        <button
          type="button"
          data-sf-pageadd=""
          disabled={out || p.price === null || needSize}
          onClick={() => ctx.setQty(p, pick, size ?? undefined, chosen?.id)}
          className={`inline-flex min-w-[12rem] flex-1 items-center justify-center gap-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${s.buy}`}
        >
          {icons.bag}
          {out ? c.soldOut : needColour ? w.pickColour : needSize ? w.pickSize : (ownWords(ctx, "addToCart") || c.add)}
          {!out && !needSize && p.price !== null && (pick > 1 || ctx.config.theme.fx?.includes("wahj")) && <span className="opacity-80">– {amount(now * pick)}</span>}
        </button>
      )}
      {/* «اشترِ الآن» / "Buy it now": straight to the checkout with this product alone (as many as chosen, or as in the
          basket), the basket kept as it is. In the designer it shows but does nothing. */}
      {buyNow && !out && p.price !== null && (
        <button
          type="button"
          data-sf-buynow=""
          disabled={needSize}
          onClick={() => ctx.buyNow?.(p, count, size ?? undefined, chosen?.id)}
          className={`inline-flex w-full items-center justify-center gap-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] disabled:cursor-not-allowed disabled:border-dashed disabled:opacity-35 ${s.now}`}
        >
          {buyShape && <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><path d="M4 8.5h15a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.500 18V8l12-3.500v4M20.500 12H16a2 2 0 0 0 0 4h4.500" /></svg>}
          {inLang(buyNow, ctx.lang) || w.buyNow}
        </button>
      )}
    </div>
  );

  /* the sizes, each a button; a size that ran out is crossed out: chosen, it offers "Remind me when it's back" */
  const sizePicker = sized && (
    <div className={luxe ? "text-center" : ""}>
      <div className={`mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 ${luxe ? "justify-center" : "justify-between"}`}>
        <p className={editorial || luxe ? "text-[11px] font-semibold uppercase tracking-[0.24em] text-sf-text/70 rtl:tracking-normal rtl:text-xs" : "text-sm font-bold"}>
          {w.size}{size ? <span className="font-normal opacity-70"> – <bdi>{size}</bdi></span> : null}
        </p>
        {p.sizeChart && (
          <button type="button" onClick={() => setChartOpen(true)} className="inline-flex items-center gap-1.5 text-sm font-semibold underline underline-offset-4 transition hover:opacity-70">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4" /></svg>
            {w.sizeChart}
          </button>
        )}
      </div>
      {/* the sizes read small to big from the left (XS → XL, 38 → 46), in Arabic too (owner, 16 Dec 2026: they showed XL → XS).
          The dashboard's list keeps them smallest first too (sizeOrder, owner 17 Dec 2026), and an older product saved
          biggest first is put in that order here; a size with no measure («صغير»، "One size") stays where the merchant
          put it. In Arabic the row still starts at the right edge */}
      <div role="radiogroup" aria-label={w.size} dir="ltr" className={`flex flex-wrap gap-2 ${luxe ? "justify-center" : "rtl:justify-end"}`}>
        {sizeOrder(p.sizes ?? [], true).map((j) => (p.sizes ?? [])[j]).map((z) => {
          /* with a colour chosen, a size is sold out when that colour has none of it */
          const gone = (chosen ? chosen.sizes?.[z.name] ?? 0 : z.quantity) <= 0;
          const on = size === z.name;
          return (
            <button
              key={z.name}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setSize(z.name)}
              title={gone ? c.soldOut : undefined}
              className={`min-h-[44px] min-w-[3rem] border-2 px-3 text-sm font-bold transition ${gone ? (on ? "line-through" : "line-through opacity-40") : ""} ${on ? "border-[var(--sf-text)] bg-[var(--sf-text)] text-[var(--sf-bg)]" : "border-black/15 hover:border-[var(--sf-text)]"}`}
              style={{ borderRadius: pop ? "var(--sf-pill)" : "min(var(--sf-r), 12px)" }}
            >
              <bdi>{z.name}</bdi>
              {gone && <span className="sr-only"> ({c.soldOut})</span>}
            </button>
          );
        })}
      </div>
      {chartOpen && p.sizeChart && (
        /* the chart over the page: a press outside it, its close button or Escape closes it */
        <div role="dialog" aria-modal="true" aria-label={w.sizeChart} onClick={() => setChartOpen(false)} onKeyDown={(e) => e.key === "Escape" && setChartOpen(false)} className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4">
          <div onClick={(e) => e.stopPropagation()} className="relative max-h-full w-full max-w-3xl overflow-auto rounded-2xl bg-white p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between gap-4 px-1">
              <p className="text-sm font-bold text-[#1c1a17]">{w.sizeChart}</p>
              <button type="button" autoFocus onClick={() => setChartOpen(false)} aria-label={c.close} className="grid h-9 w-9 place-items-center rounded-full text-[#1c1a17] transition hover:bg-black/[0.06]">{icons.close}</button>
            </div>
            {/* a box of a set shape (the chart fits inside it), so the dialog does not jump when the picture arrives */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.sizeChart} alt={w.sizeChart} width={1200} height={900} decoding="async" className="mx-auto aspect-[4/3] h-auto max-h-[75vh] w-full rounded-lg object-contain" />
          </div>
        </div>
      )}
    </div>
  );

  /* the colours, round swatches (the merchant's own colours); the one chosen is ringed and named above them. A colour that
     ran out (of the size chosen) is crossed out: chosen, it offers "Remind me when it's back". Arrow keys move between
     them, as in any group of radio buttons. */
  const colourList = p.colours ?? [];
  const colourPicker = coloured && (
    <div className={luxe ? "text-center" : ""}>
      <p className={`mb-2 ${editorial || luxe ? "text-[11px] font-semibold uppercase tracking-[0.24em] text-sf-text/70 rtl:tracking-normal rtl:text-xs" : "text-sm font-bold"}`}>
        {w.colour}{chosen ? <span className="font-normal opacity-70 normal-case tracking-normal"> – <bdi>{colourName(chosen, ctx.lang)}</bdi></span> : null}
      </p>
      <div
        role="radiogroup"
        aria-label={w.colour}
        className={`flex flex-wrap gap-1.5 ${luxe ? "justify-center" : ""}`}
        onKeyDown={(e) => {
          const step = e.key === "ArrowDown" || e.key === (ctx.lang === "ar" ? "ArrowLeft" : "ArrowRight") ? 1 : e.key === "ArrowUp" || e.key === (ctx.lang === "ar" ? "ArrowRight" : "ArrowLeft") ? -1 : 0;
          if (!step) return;
          e.preventDefault();
          const at = Math.max(0, colourList.findIndex((c) => c.id === colour));
          const next = colourList[(at + step + colourList.length) % colourList.length];
          setColour(next.id);
          (e.currentTarget.querySelector(`[data-colour="${next.id}"]`) as HTMLElement | null)?.focus();
        }}
      >
        {colourList.map((x) => {
          const on = x.id === colour;
          const gone = colourGone(x);
          const name = colourName(x, ctx.lang);
          return (
            <button
              key={x.id}
              type="button"
              role="radio"
              data-colour={x.id}
              aria-checked={on}
              tabIndex={on || (!chosen && x === colourList[0]) ? 0 : -1}
              aria-label={gone ? `${name} (${c.soldOut})` : name}
              title={gone ? `${name} – ${c.soldOut}` : name}
              onClick={() => setColour(x.id)}
              className={`relative grid h-11 w-11 place-items-center rounded-full border-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] ${on ? "border-[var(--sf-text)]" : "border-transparent hover:border-sf-text/30"}`}
            >
              {/* the merchant's own colour, with a thin line so white and very light colours still show */}
              <span aria-hidden className={`h-8 w-8 rounded-full ring-1 ring-inset ring-black/15 ${gone && !on ? "opacity-45" : ""}`} style={{ background: x.hex }} />
              {gone && <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[2px] w-9 -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-[var(--sf-text)]" />}
            </button>
          );
        })}
      </div>
    </div>
  );

  const notesChips = notes && (
    <div className={luxe ? "text-center" : ""}>
      <p className={`mb-2 ${editorial || luxe ? "text-[11px] font-semibold uppercase tracking-[0.24em] text-sf-text/70 rtl:tracking-normal rtl:text-xs" : "text-sm font-bold"}`}>{w.notes}</p>
      <ul className={`flex flex-wrap gap-2 ${luxe ? "justify-center" : ""}`}>
        {notes.map((n, i) => (
          <li key={n + i} className={s.chip} style={luxe ? { borderColor: tint("--sf-accent", 45) } : pop ? { background: tint(chipTints[i % 3], 22) } : undefined}>{n}</li>
        ))}
      </ul>
    </div>
  );

  /* three promises sit side by side, each with its icon above; two or four make two columns */
  const perkCols = ctx.compact ? 1 : perks.length === 3 || perks.length > 4 ? 3 : perks.length > 1 ? 2 : 1;
  const perkList = perks.length > 0 && (
    <ul className={`grid ${editorial ? "gap-x-6 gap-y-4" : "gap-3"}`} style={{ gridTemplateColumns: `repeat(${perkCols}, minmax(0, 1fr))` }}>
      {perks.map((x, i) => (
        <li key={i} className={`flex gap-3 ${perkCols === 3 ? `flex-col ${luxe ? "items-center text-center" : "items-start text-start"}` : "items-start text-start"} ${pop ? "rounded-[var(--sf-r2)] border-2 border-[var(--sf-text)] p-3" : luxe || editorial ? "" : "rounded-[var(--sf-r2)] bg-sf-text/[0.035] p-3.5 ring-1 ring-sf-text/[0.07]"}`}>
          <span
            aria-hidden
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${pop ? "border-2 border-[var(--sf-text)]" : ""} ${luxe ? "text-[var(--sf-accenttext,var(--sf-accent))]" : ""}`}
            style={pop ? { background: tint(chipTints[i % 3], 25) } : luxe ? { boxShadow: `inset 0 0 0 1px ${tint("--sf-accent", 45)}` } : { background: tint("--sf-primary", 12) }}
          >
            {x.icon}
          </span>
          <span className="min-w-0 flex-1 text-sm leading-snug">
            {x.open !== undefined ? (
              <button type="button" onClick={() => ctx.openPage?.(x.open as number)} className="block text-start font-bold underline decoration-sf-text/30 underline-offset-4 hover:decoration-sf-text"><Say>{x.t}</Say></button>
            ) : (
              <span className="block font-bold"><Say>{x.t}</Say></span>
            )}
            {x.d && <span className="mt-0.5 block text-[13px] text-sf-text/72"><Say>{x.d}</Say></span>}
            {x.bar !== undefined && (
              <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-sf-text/10">
                <span className="block h-full rounded-full bg-[var(--sf-primary)] transition-[width] duration-500" style={{ width: `${Math.round(Math.min(1, x.bar) * 100)}%` }} />
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );

  const aboutText = about && (
    <div>
      <p dir="auto" className={`whitespace-pre-line ${luxe ? "text-center" : "ltr:text-left rtl:text-right"} text-[15px] text-sf-text/80 [overflow-wrap:anywhere] ${luxe ? "leading-8" : "leading-relaxed"} ${long && !more ? "line-clamp-6" : ""}`}>{about}</p>
      {long && (
        <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="mt-2 text-sm font-bold underline underline-offset-4 hover:opacity-70">
          {more ? w.less2 : w.more2}
        </button>
      )}
    </div>
  );

  const detailRows = (
    <dl className={luxe ? "grid gap-4 text-center" : "divide-y divide-sf-text/10 text-sm"} style={luxe ? { gridTemplateColumns: `repeat(${details.length}, minmax(0, 1fr))` } : undefined}>
      {details.map(([k, v]) => (
        <div key={k} className={luxe ? "min-w-0" : "flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0"}>
          <dt className={luxe ? "text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--sf-accenttext,var(--sf-accent))] rtl:tracking-normal rtl:text-xs" : "shrink-0 text-sf-text/70"}>{k}</dt>
          <dd className={`min-w-0 font-semibold [overflow-wrap:anywhere] ${luxe ? "mt-1 text-sm" : "text-end"}`}>{v}</dd>
        </div>
      ))}
    </dl>
  );

  /* The editorial look folds the longer parts into rows with a thin line between them; the others show them as blocks */
  const fold = (title: string, body: React.ReactNode, open = false) => (
    <details open={open} className="group border-b border-sf-text/15">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-xs font-bold uppercase tracking-[0.22em] [&::-webkit-details-marker]:hidden rtl:tracking-normal">
        {title}
        <span aria-hidden className="text-lg font-light leading-none transition group-open:rotate-45">+</span>
      </summary>
      <div className="pb-5">{body}</div>
    </details>
  );

  return (
    <section className={ctx.compact ? "px-4 pb-10 pt-5" : "px-8 pb-16 pt-8"}>
      <div className="mx-auto max-w-6xl">
        <nav aria-label={w.crumbs} className={`flex min-w-0 items-center gap-2 text-sm ${luxe ? "justify-center" : ""} ${editorial ? "text-[11px] uppercase tracking-[0.2em] rtl:tracking-normal rtl:text-xs" : ""}`}>
          <button
            type="button"
            onClick={onBack}
            className={`inline-flex shrink-0 items-center gap-1.5 font-bold [text-transform:inherit] transition hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] ${pop ? "rounded-[var(--sf-pill)] border-2 border-[var(--sf-text)] px-3 py-1" : ""}`}
          >
            <span className="rotate-180">{icons.arrow}</span>
            {w.home}
          </button>
          {p.category && (
            <>
              <span aria-hidden className="text-sf-text/35">/</span>
              {/* the category leads to its own page (the address the product's breadcrumb gives search engines: jsonLd.tsx) */}
              {ctx.openCategory && !ctx.design ? (
                <a href={ctx.hrefs?.category(p.category) ?? "#"} onClick={(e) => inPlace(e, () => ctx.openCategory?.(p.category), !!ctx.hrefs?.category(p.category))} dir="auto" className="max-w-[40%] shrink-0 truncate text-sf-text/70 transition hover:opacity-70 ltr:text-left rtl:text-right"><Say>{p.category}</Say></a>
              ) : (
                <span dir="auto" className="max-w-[40%] shrink-0 truncate text-sf-text/70 ltr:text-left rtl:text-right"><Say>{p.category}</Say></span>
              )}
            </>
          )}
          <span aria-hidden className="text-sf-text/35">/</span>
          <span aria-current="page" dir="auto" className="min-w-0 truncate text-sf-text/70 ltr:text-left rtl:text-right"><Say>{p.name}</Say></span>
        </nav>

        <div className={`mt-5 grid items-start ${ctx.compact ? "gap-7" : s.grid}`}>
          {luxe ? (
            <div className="rounded-[var(--sf-r2)] border p-2.5 sm:p-3" style={{ borderColor: tint("--sf-accent", 40) }}>
              <Gallery key={galleryKey} p={shownP} ctx={ctx} look={look} />
            </div>
          ) : (
            <Gallery key={galleryKey} p={shownP} ctx={ctx} look={look} />
          )}

          <div className={`min-w-0 ${ctx.compact ? "" : "md:sticky md:top-[calc(var(--sf-head,0px)+1.5rem)]"} ${s.info}`}>
            {eyebrow}
            <h1 className={`${s.title} text-[var(--sf-title)] [overflow-wrap:anywhere]`} style={{ fontFamily: "var(--sf-heading)", fontSize: titleSize }}>
              <Say>{p.name}</Say>
            </h1>
            {lead && <p className={`mt-2 text-sf-text/72 ${luxe ? "text-[15px]" : "text-base"} [overflow-wrap:anywhere]`} style={luxe ? latinItalic : undefined}><Say>{lead}</Say></p>}
            {luxe && (
              <div aria-hidden className="mt-5 flex items-center justify-center gap-3 text-[var(--sf-accenttext,var(--sf-accent))]">
                <span className="h-px w-12 bg-current opacity-50" />
                <span className="text-xs">✦</span>
                <span className="h-px w-12 bg-current opacity-50" />
              </div>
            )}

            <div className={`mt-5 space-y-2 ${editorial ? "border-y border-sf-text/15 py-5" : ""}`}>
              {price}
              {saved > 0 && <p className={s.save} style={pop || look === "classic" ? { color: "var(--sf-saletext, var(--sf-sale))" } : undefined}>{w.save} {amount(saved)}</p>}
            </div>

            <div className="mt-4">{stock}</div>
            {notesChips && <div className="mt-6">{notesChips}</div>}
            {colourPicker && <div className="mt-6">{colourPicker}</div>}
            {sizePicker && <div className={colourPicker ? "mt-5" : "mt-6"}>{sizePicker}</div>}
            <div className="mt-6">{buy}</div>
            {((askHref && !hide.includes("ask")) || !hide.includes("share")) && (
              <div className={`mt-3 flex flex-wrap items-center gap-x-6 ${luxe ? "justify-center" : ""}`}>
                {askHref && !hide.includes("ask") && (
                  <a href={askHref} target="_blank" rel="noreferrer" className={`inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold underline-offset-4 transition hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-text)] ${editorial ? "text-xs uppercase tracking-[0.18em] rtl:tracking-normal" : ""}`}>
                    {icons.whatsapp}
                    {w.ask}
                    <span className="sr-only">({copy[ctx.lang].newTab})</span>
                  </a>
                )}
                {!hide.includes("share") && <ShareButton name={p.name} ctx={ctx} className={editorial ? "text-xs uppercase tracking-[0.18em] rtl:tracking-normal" : ""} />}
              </div>
            )}
            {perkList && !hide.includes("perks") && <div className={editorial ? "mt-6 border-t border-sf-text/15 pt-6" : "mt-6"}>{perkList}</div>}

            {editorial ? (
              <div className="mt-8 border-t border-sf-text/15">
                {aboutText && fold(w.about, aboutText, true)}
                {fold(w.details, detailRows, !aboutText)}
              </div>
            ) : luxe ? (
              <>
                {aboutText && <div className="mx-auto mt-8 max-w-md">{aboutText}</div>}
                <div className={`mt-8 ${s.panel}`} style={{ borderColor: tint("--sf-accent", 45) }}>
                  <div className="rounded-[var(--sf-ri)] border px-5 py-5" style={{ borderColor: tint("--sf-accent", 25) }}>{detailRows}</div>
                </div>
              </>
            ) : (
              <>
                {aboutText && (
                  <div className="mt-8">
                    <h2 className={`mb-2 ${pop ? "text-lg font-extrabold" : "text-base font-bold"}`} style={{ fontFamily: "var(--sf-heading)" }}>{w.about}</h2>
                    {aboutText}
                  </div>
                )}
                <div className={`mt-6 ${s.panel}`}>{detailRows}</div>
              </>
            )}
          </div>
        </div>

        {others.length > 0 && !hide.includes("also") && (
          <div className={`${ctx.compact ? "mt-12" : "mt-20"} ${editorial ? "border-t border-sf-text/15 pt-10" : ""}`}>
            <Heading title={w.also} ctx={ctx} />
            <Grid items={others} ctx={ctx} columns={4} />
          </div>
        )}
      </div>
    </section>
  );
}

/* The row of products that slides: where it is, how to move it, and its two arrows (they can sit in the section's title line) */
function useRail(count: number, cols: number, ctx: Ctx, /* a page count ("1/3") instead of the dots */ counter = false) {
  const rail = useRef<HTMLDivElement>(null);
  const animating = useRef<number | null>(null);
  const [edge, setEdge] = useState({ start: true, end: false, page: 0 });
  const rtl = ctx.lang === "ar";

  /* Where the row is: at its first products, at its last ones, or in between (the arrows follow) */
  const measure = () => {
    const el = rail.current;
    if (!el) return;
    const at = Math.abs(el.scrollLeft);
    setEdge({ start: at < 4, end: at + el.clientWidth >= el.scrollWidth - 4, page: Math.round(at / Math.max(1, el.clientWidth)) });
  };
  useEffect(() => {
    measure();
    const el = rail.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [count, cols]);

  /* One row's width at a time, with an eased glide of its own (the browser's snapping would jerk it) */
  const slide = (dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    if (animating.current) cancelAnimationFrame(animating.current);
    const from = el.scrollLeft;
    const max = el.scrollWidth - el.clientWidth;
    const to = Math.max(rtl ? -max : 0, Math.min(rtl ? 0 : max, from + dir * (rtl ? -1 : 1) * el.clientWidth));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.scrollLeft = to;
      return;
    }
    const t0 = performance.now();
    el.style.scrollSnapType = "none";
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 520);
      const ease = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      el.scrollLeft = from + (to - from) * ease;
      if (k < 1) animating.current = requestAnimationFrame(step);
      else {
        animating.current = null;
        el.style.scrollSnapType = "";
      }
    };
    animating.current = requestAnimationFrame(step);
  };

  const arrow = "grid h-10 w-10 place-items-center rounded-full border-2 border-[var(--sf-text)] bg-[var(--sf-bg)] text-[var(--sf-text)] shadow-sm transition hover:scale-105 disabled:cursor-default disabled:opacity-35 disabled:hover:scale-100";
  const arrows = (
    <div className="flex shrink-0 items-center gap-2">
      <button type="button" disabled={edge.start} onClick={() => slide(-1)} aria-label={rtl ? "السابق" : "Previous"} className={arrow}>
        <span className="rotate-180">{icons.arrow}</span>
      </button>
      {/* One dot for each row of products, so a change in the number of products shown can be seen: more products, more dots */}
      {counter ? (
        <span dir="ltr" className="min-w-[2.5rem] text-center text-sm font-bold tabular-nums text-[var(--sf-text)]" aria-hidden>{Math.min(edge.page + 1, Math.max(1, Math.ceil(count / cols)))}/{Math.max(1, Math.ceil(count / cols))}</span>
      ) : (
      <span className="flex items-center gap-1.5" aria-hidden>
        {Array.from({ length: Math.max(1, Math.ceil(count / cols)) }, (_, i) => (
          <span key={i} className="h-2 rounded-full transition-all duration-300" style={{ width: i === edge.page ? 18 : 8, background: "var(--sf-text)", opacity: i === edge.page ? 1 : 0.25 }} />
        ))}
      </span>
      )}
      <button type="button" disabled={edge.end} onClick={() => slide(1)} aria-label={rtl ? "التالي" : "Next"} className={arrow}>
        <span>{icons.arrow}</span>
      </button>
    </div>
  );
  return { rail, measure, arrows, slide, edge };
}

/** A grid of product cards in rows of `cols`: fewer products than one row holds (one or two deals, a search with one
    result) keep the cards' usual width and sit together in the middle of the row, so it never looks half empty */
const cardRows = (count: number, cols: number, gap: number): { className: string; style: React.CSSProperties } => {
  const few = count > 0 && count < cols;
  return {
    className: `grid ${few ? "mx-auto" : ""}`,
    style: {
      gap,
      gridTemplateColumns: `repeat(${few ? count : cols}, minmax(0, 1fr))`,
      ...(few ? { maxWidth: `calc((100% - ${(cols - 1) * gap}px) / ${cols} * ${count} + ${(count - 1) * gap}px)` } : {}),
    },
  };
};

/** How many cards a row of a product block holds: his number for a computer (none: the block's own) and for a phone (none: 2) */
const rowCols = (ctx: Pick<Ctx, "compact">, look: ProductRows | undefined, columns: number) => (ctx.compact ? look?.phoneColumns ?? 2 : look?.columns ?? columns);

/* Products in one row of `columns`; more than fit slide sideways (or, when he chose rows, in as many rows as they need). The arrows are in the section's title line (the end of it: the left in
   Arabic) when the section gives its own `rail`, otherwise they sit just above the row. */
function Grid({ items, ctx, columns, rail, look }: { items: StoreProduct[]; ctx: Ctx; columns: number; rail?: ReturnType<typeof useRail>; /* his choice of products per row (computer and phone) and of one sliding row or many rows */ look?: ProductRows }) {
  const cols = rowCols(ctx, look, columns);
  const gap = ctx.compact ? 12 : 20;
  const own = useRail(items.length, cols, ctx, !!look?.edge);
  const r = rail ?? own;
  /* «حتى حافة الصفحة»: the row reaches past the section's side room to the page's edge (where the row goes on), the cards
     keeping their width in the column, so the next one peeks in */
  const out = look?.edge ? `calc(${ctx.compact ? "1rem" : "2rem"} + var(--sf-gut, 0px))` : "";

  if (items.length <= cols || look?.arrange === "rows") {
    /* fewer products than the row holds (one or two deals): centered like every short row (cardRows) */
    return (
      <div {...cardRows(items.length, cols, gap)}>
        {items.map((p) => (
          <ProductCard key={p.id} p={p} ctx={ctx} cols={cols} />
        ))}
      </div>
    );
  }
  /* Majlis and Khatwa: square arrows on the pictures at the row's two edges (their CSS hides the ones above the row) */
  const sideArrows = !!ctx.config.theme.fx?.some((x) => x === "majlis" || x === "khatwa");
  return (
    <div data-sf-siderail={sideArrows ? "" : undefined} style={sideArrows ? ({ "--sf-railcols": cols, "--sf-railgap": `${gap}px` } as React.CSSProperties) : undefined}>
      {sideArrows && ([-1, 1] as const).map((dir) => (
        <button key={dir} type="button" data-sf-sidearrow={dir === -1 ? "back" : "on"} disabled={dir === -1 ? r.edge.start : r.edge.end} onClick={(e) => { e.stopPropagation(); r.slide(dir); }} aria-label={dir === -1 ? (ctx.lang === "ar" ? "السابق" : "Previous") : ctx.lang === "ar" ? "التالي" : "Next"}>
          <span className={dir === -1 ? "rotate-180" : ""}>{icons.arrow}</span>
        </button>
      ))}
      {!rail && <div data-sf-railtop={sideArrows ? "" : undefined} className="mb-3 flex justify-end">{own.arrows}</div>}
      <div ref={r.rail} onScroll={r.measure} className="flex snap-x snap-mandatory overflow-x-auto pb-3 pe-2 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ gap, ...(out ? { marginInlineEnd: `calc(-1 * ${out})`, paddingInlineEnd: out } : {}) }}>
        {items.map((p) => (
          <div key={p.id} className="shrink-0 snap-start" style={{ width: out ? `calc((100% - ${out} - ${(cols - 1) * gap}px) / ${cols})` : `calc((100% - ${(cols - 1) * gap}px) / ${cols})` }}>
            <ProductCard p={p} ctx={ctx} cols={cols} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* An empty product section, seen only by the merchant in the designer: it says what is missing, so the section never looks like it is gone.
   With `add`, a button opens the products page (in a new tab, so unsaved design changes are not lost). */
function DesignEmpty({ ctx, hint, add, quote }: { ctx: Ctx; hint: string; add?: boolean; /* a quote mark instead of the bag (for reviews) */ quote?: boolean }) {
  return (
    <div className="grid place-items-center rounded-[var(--sf-r)] border-2 border-dashed px-6 py-12 text-center" style={{ borderColor: "color-mix(in srgb, var(--sf-primary) 35%, transparent)" }}>
      <span className="grid h-20 w-20 place-items-center rounded-full" style={onTint(ctx, 9)}>
        {quote ? (
          <svg aria-hidden viewBox="0 0 32 32" className="h-9 w-9 fill-current">
            <path d="M10 8C6 9.500 4 13 4 17v7h9v-9H8c0-3 1.500-5 4-6L10 8Zm14 0c-4 1.500-6 5-6 9v7h9v-9h-5c0-3 1.500-5 4-6L24 8Z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 8h14l-1 12H6L5 8Z" />
            <path d="M9 8V6a3 3 0 0 1 6 0v2" />
          </svg>
        )}
      </span>
      <p className="mt-4 max-w-sm text-sm font-semibold text-sf-text/70">{hint}</p>
      {add && (
        <a
          href="/products"
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="mt-5 inline-flex items-center gap-2 rounded-[var(--sf-btn)] bg-[var(--sf-primary)] px-6 py-3 text-sm font-extrabold text-[var(--sf-on)] shadow-md transition hover:-translate-y-0.5"
        >
          {icons.plus}
          {copy[ctx.lang].addHere}
        </a>
      )}
      {!quote && <SampleButton ctx={ctx} />}
    </div>
  );
}

/** In the designer, while the store has no products: see the products blocks filled with sample products (a preview only) */
function SampleButton({ ctx }: { ctx: Ctx }) {
  const on = ctx.design?.sampleProducts;
  if (!on || ctx.data.products.length) return null;
  return (
    <button type="button" data-sample-on onClick={(e) => { e.stopPropagation(); on(true); }} className="mt-3 inline-flex items-center gap-1.5 rounded-full border-2 border-[color-mix(in_srgb,var(--sf-primary)_45%,transparent)] px-5 py-2 text-xs font-bold text-[var(--sf-primarytext,var(--sf-primary))] transition hover:bg-[color-mix(in_srgb,var(--sf-primary)_8%,transparent)]">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
      {ctx.lang === "ar" ? "معاينة بمنتجات تجريبية" : "Preview with sample products"}
    </button>
  );
}

/* A previous or next button of the hero's backgrounds. Previous sits at the start of the reading direction, next at the end. */
function HeroArrow({ dir, ctx, go }: { dir: 1 | -1; ctx: Ctx; go: (dir: 1 | -1) => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        go(dir);
      }}
      aria-label={dir === -1 ? (ctx.lang === "ar" ? "السابق" : "Previous") : ctx.lang === "ar" ? "التالي" : "Next"}
      className="grid h-9 w-9 place-items-center rounded-full bg-white/85 text-fg shadow-md backdrop-blur transition hover:scale-105 hover:bg-white"
    >
      <span className={dir === -1 ? "rotate-180" : ""}>{icons.arrow}</span>
    </button>
  );
}

/* ---------------- Sections ---------------- */

/* measured before the page is painted in the browser (the server has nothing to measure) */
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** A hero title that fits its box. The size he chose (or the theme's) is the most it gets; it is made smaller only when a word
    would not fit on one line (a word is never cut in two) or the title would take more than `lines` lines. It never goes below
    a third of that size: a word still too wide then breaks, and a very long title takes more lines. Measured again when the
    box changes width, the words change or the fonts arrive. */
function FitTitle({ size, lines, className = "", style, children }: { size: number; lines: number; className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const [fit, setFit] = useState({ size, wrap: false });
  useBeforePaint(() => {
    const el = ref.current;
    if (!el) return;
    let width = -1;
    const measure = () => {
      if (!el.isConnected || !el.clientWidth) return;
      width = el.clientWidth;
      const was = { size: el.style.fontSize, wrap: el.style.overflowWrap };
      el.style.overflowWrap = "normal";
      const wide = () => el.scrollWidth > el.clientWidth + 1;
      const tall = (px: number) => {
        const lh = parseFloat(getComputedStyle(el).lineHeight);
        return el.scrollHeight > (Number.isFinite(lh) ? lh : px * 1.2) * lines + 2;
      };
      /* the biggest whole size from `min` to `size` that passes the test (the test gets easier as the size goes down) */
      const largest = (ok: () => boolean, min: number) => {
        const at = (px: number) => { el.style.fontSize = `${px}px`; return ok(); };
        if (at(size)) return size;
        if (!at(min)) return null;
        let lo = min, hi = size;
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if (at(mid)) lo = mid;
          else hi = mid;
        }
        return lo;
      };
      const min = Math.min(size, Math.max(14, Math.round(size / 3)));
      let px = largest(() => !wide() && !tall(parseFloat(el.style.fontSize)), min) ?? largest(() => !wide(), min);
      const wrap = px === null;
      if (px === null) px = min;
      el.style.fontSize = was.size;
      el.style.overflowWrap = was.wrap;
      setFit((f) => (f.size === px && f.wrap === wrap ? f : { size: px as number, wrap }));
    };
    measure();
    const ro = new ResizeObserver(() => { if (el.clientWidth !== width) measure(); });
    ro.observe(el);
    const mo = new MutationObserver(measure);
    mo.observe(el, { childList: true, characterData: true, subtree: true });
    let live = true;
    document.fonts?.ready.then(() => { if (live) measure(); });
    return () => { live = false; ro.disconnect(); mo.disconnect(); };
  }, [size, lines, style?.fontFamily, style?.lineHeight]);
  return (
    <h1 ref={ref} className={className} style={{ ...style, fontSize: fit.size, overflowWrap: fit.wrap ? "anywhere" : "normal" }}>
      <Say>{children}</Say>
    </h1>
  );
}

function Hero({ id, s: given, ctx }: { id: string; s: Extract<SectionConfig, { type: "hero" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  /* the page's first block: an edge-to-edge cover here gets extra room at its top under a see-through header (--sf-over) */
  const firstBlock = useContext(FirstSection);
  /* the default cover line without its delivery promise, for a store that does not deliver (heroLine) */
  const delivers = ctx.sells.delivers;
  const s = useMemo(() => {
    const subtitle = heroLine(given.subtitle, delivers);
    return subtitle === given.subtitle ? given : { ...given, subtitle };
  }, [given, delivers]);
  /* the products he picked for the cards, in his order. Never picked: the first ones. Picked and then all taken off: no cards
     (the designer shows a dashed place for them) */
  const chosen = Array.isArray(s.cardIds);
  const picked = (s.cardIds ?? []).map((pid) => ctx.data.products.find((p) => p.id === pid)).filter((p): p is StoreProduct => !!p);
  /* one big picture needs one buyable product; a fan or a row needs two to look like a stack */
  const enough = (s.cardLook?.arrange ?? "fan") === "single" ? 1 : 2;
  const real = chosen ? picked.slice(0, 3) : buyablePick(ctx.data.products, 3, enough);
  /* With no products yet, empty cards keep the banner from looking bare: three shades of the store's own colour (NoPhoto.tsx
     StoreToneContext; the hues only pick the shade). The one big picture is not drawn empty on the store: it is a bare card
     floating on the cover; the designer still shows its place */
  const tiles: StoreProduct[] = real.length || chosen || (enough === 1 && !ctx.design) ? real : ([WARM_HUE.orange, WARM_HUE.peach, WARM_HUE.cream] as number[]).map((hue, i) => ({ id: -i - 1, name: "", category: "", price: null, sale: null, featured: false, quantity: 0, hue }));
  const primary = ctx.config.theme.primary || ctx.data.color;
  const bgs = s.backgrounds?.length ? s.backgrounds : [{ kind: "color" as const, color: "", image: "" }];
  const [shown, setShown] = useState(0);
  const [paused, setPaused] = useState(false);
  const idx = shown % bgs.length;
  const seconds = Math.max(2, s.seconds || 5);
  const run = (s.autoplay ?? true) && bgs.length > 1;
  /* Pictures with words of their own: the words' place keeps the height of the tallest words shown so far, so the cover
     doesn't get shorter and taller again from one picture to the next (designer notes); it starts again when the words,
     their sizes, the language or the screen change */
  const wordsBox = useRef<HTMLDivElement>(null);
  const steadySig = JSON.stringify([ctx.lang, ctx.compact, s.title, s.subtitle, s.button, s.eyebrow, s.sizes, s.height, s.textPos, bgs.map((b) => [b.title, b.subtitle, b.button, b.textPos])]);
  const tallest = useRef({ sig: "", h: 0 });
  if (tallest.current.sig !== steadySig) tallest.current = { sig: steadySig, h: 0 };
  const [, grew] = useState(0);
  useBeforePaint(() => {
    const el = wordsBox.current;
    if (!el || bgs.length < 2) return;
    const h = el.offsetHeight;
    if (h > tallest.current.h + 1) {
      tallest.current.h = h;
      grew((n) => n + 1);
    }
  });
  /* The size of a text of the hero: the one he set with + and -, or the theme's own */
  const sz = (key: "title" | "subtitle" | "eyebrow" | "price" | "detail" | "button", def: number) => scaled(s.sizes?.[key] ?? def, ctx.compact);
  /* His own color for one text, where it reads on what that text sits on (`on`: a color, a gradient, or "" for a picture);
     one that vanishes there (the same color as the cover, or too close) gives way to the automatic color */
  const colorOn = (key: keyof NonNullable<typeof s.colors>, on: string) => {
    const c = s.colors?.[key];
    return c && ownKept(c, on) ? c : undefined;
  };
  const pageBg = ctx.config.theme.background;
  /* the page's text color as the store draws it (an automatic one where his vanishes on the background) */
  const pageInk = legibleOn(ctx.config.theme.text, pageBg);
  /* the most lines the title takes before it is made smaller (see FitTitle) */
  const titleLines = ctx.compact ? 5 : 4;
  /* A button's words: in this language, else the other one, like every text of the store (a cover written only in Arabic
     keeps its button in English). Empty in both (or only spaces): no button, never an empty pill; the designer keeps a
     faint place to click for the main one. */
  const btnText = (b?: { en: string; ar: string }) => inLang(b, ctx.lang).trim();
  /* A button shows only with somewhere to go, like a header link: the main one leads to the products when he never chose
     (a cleared choice too); the second one needs its own, or it is hidden, to customers and in the preview alike (the
     designer says so on the button's settings). */
  const link1 = s.link?.trim() || ctx.shop || "";
  const button1 = link1 ? btnText(s.button) : "";
  const button2 = s.link2?.trim() ? btnText(s.button2) : "";

  /* The backgrounds change by themselves, one after the other, in the order the merchant set. */
  useEffect(() => {
    if (!run || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (!document.hidden) setShown((v) => v + 1);
    }, seconds * 1000);
    return () => clearInterval(t);
    /* `shown` is here so that using the arrows or dots starts a fresh countdown */
  }, [run, paused, seconds, bgs.length, shown]);

  const go = (dir: 1 | -1) => setShown((v) => (v % bgs.length + dir + bgs.length) % bgs.length);

  /* in the designer: the slide he is changing shows, and stays a while before the others slide on again */
  const editing = !!ctx.design;
  useEffect(() => {
    if (!editing) return;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const off = onShowSlide(id, (i) => {
      setShown(i);
      setPaused(true);
      clearTimeout(rest);
      rest = setTimeout(() => setPaused(false), 8000);
    });
    return () => { off(); clearTimeout(rest); };
  }, [editing, id]);

  /* The pop layout: a sticker chip, a heavy title with one colored word, two chunky buttons, and a collage (a blob, an arch photo,
     a tilted photo and a round sticker). Without photos the collage shows flat colored shapes. */
  if (s.layout === "pop") {
    const l = ctx.lang;
    const pick = (b?: { en: string; ar: string }) => inLang(b, l);
    const ink = "var(--sf-text)";
    const pc = s.popColors ?? {};
    const accentC = pc.accent || "#f2457f";
    const blobC = pc.blob || "#c9b6ff";
    const stickerC = pc.sticker || "#ffe36e";
    const eyebrow = pick(s.eyebrow);
    const sticker = pick(s.sticker);
    const accentWords = pick(s.accentWord).split(/\s+/).filter(Boolean);
    const words = inLang(s.title, l).split(/\s+/).filter(Boolean);
    const open = (field: string) => (ctx.design ? (e: React.MouseEvent) => { e.stopPropagation(); ctx.design!.select(id, field); } : undefined);
    const btn = "inline-flex items-center border-2 px-8 py-3.5 font-bold transition hover:-translate-y-0.5";
    return (
      <section className={ctx.compact ? "px-4 pt-6" : "px-8 pt-10"}>
        <div className={`grid items-center gap-8 ${ctx.compact ? "" : "md:grid-cols-2"}`}>
          <div className={`flex flex-col gap-5 ${ctx.compact ? "items-center text-center" : "items-start"}`}>
            {eyebrow && (
              <Pick ctx={ctx} id={id} field="eyebrow">
                <span className="inline-block rounded-full border-2 px-3.5 py-1 text-xs font-bold" style={{ background: stickerC, borderColor: ink, color: colorOn("eyebrow", stickerC) || inkFor(ctx, stickerC) }}><Say>{eyebrow}</Say></span>
              </Pick>
            )}
            <Pick ctx={ctx} id={id} field="title" block>
              <FitTitle size={sz("title", 80)} lines={titleLines} className="font-extrabold tracking-[-0.01em]" style={{ fontFamily: s.titleFont ? heroTitleFamily(s.titleFont) : "var(--sf-heading)", lineHeight: 1.02, color: colorOn("title", pageBg) || "var(--sf-title)" , ...tx(s.styles?.title) }}>
                {/* The words wrap like a sentence, so a short title takes two lines instead of one word per line */}
                {words.map((w, i) => (
                  <Fragment key={i}>
                    {i > 0 && " "}
                    <span style={accentWords.includes(w) && readsOn(accentC, pageBg) ? { color: accentC } : undefined}>{w}</span>
                  </Fragment>
                ))}
              </FitTitle>
            </Pick>
            <Pick ctx={ctx} id={id} field="subtitle" block>
              <p data-sub className="max-w-md whitespace-pre-line font-medium leading-[1.7]" style={{ fontSize: sz("subtitle", 20), color: colorOn("subtitle", pageBg) , ...tx(s.styles?.subtitle) }}><Say>{inLang(s.subtitle, l)}</Say></p>
            </Pick>
            <div className={`flex flex-wrap items-center gap-3 ${ctx.compact ? "justify-center" : ""}`}>
              <Pick ctx={ctx} id={id} field="button">
                {button1 && <HeroBtn ctx={ctx} link={link1} style={{ fontSize: sz("button", 16), background: ink, borderColor: ink, color: colorOn("button", pageInk) || "var(--sf-bg)", boxShadow: `4px 4px 0 ${accentC}`, borderRadius: "var(--sf-btn)" }} className={btn}><Say>{button1}</Say></HeroBtn>}
              </Pick>
              {button2 && (
                <Pick ctx={ctx} id={id} field="button2">
                  <HeroBtn ctx={ctx} link={s.link2} style={{ fontSize: sz("button", 16), background: "#ffffff", borderColor: ink, color: inkFor(ctx, "#ffffff"), borderRadius: "var(--sf-btn)" }} className={btn}><Say>{button2}</Say></HeroBtn>
                </Pick>
              )}
            </div>
          </div>

          <div dir="ltr" className="relative mx-auto aspect-[1.05/1] w-full max-w-[34rem]">
            <span aria-hidden className="absolute inset-[5%] border-2" style={{ background: blobC, borderColor: ink, borderRadius: "58% 42% 55% 45% / 50% 55% 45% 50%" }} />
            <div onClick={open("photo")} className={`absolute right-[7%] top-[9%] w-[47%] overflow-hidden border-2 bg-[#ece4dc] ${ctx.design ? "cursor-pointer" : ""}`} style={{ aspectRatio: "3/4", borderColor: ink, borderRadius: "999px 999px var(--sf-ri) var(--sf-ri)" }}>
              {s.photo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...imgLoad} {...pictureProps(s.photo, PIC_SIZES.card)} alt="" className="h-full w-full object-cover" style={picStyle(s.photoPos)} />
              )}
            </div>
            <div onClick={open("photo2")} className={`absolute bottom-[8%] left-[6%] w-[38%] overflow-hidden border-2 ${ctx.design ? "cursor-pointer" : ""}`} style={{ aspectRatio: "3/4", background: "#bfe36a", borderColor: ink, borderRadius: "var(--sf-ri)", transform: "rotate(-7deg)" }}>
              {s.photo2 && (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...imgLoad} {...pictureProps(s.photo2, PIC_SIZES.card)} alt="" className="h-full w-full object-cover" style={picStyle(s.photo2Pos)} />
              )}
            </div>
            {sticker && (
              <div onClick={open("sticker")} className={`absolute left-[3%] top-[3%] grid w-[21%] place-items-center rounded-full border-2 text-center font-extrabold leading-tight ${ctx.design ? "cursor-pointer" : ""}`} style={{ aspectRatio: "1", background: stickerC, borderColor: ink, color: inkFor(ctx, stickerC), transform: "rotate(-10deg)", whiteSpace: "pre-line", fontSize: ctx.compact ? 12 : 18 }}>
                <Say>{sticker}</Say>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  /* The orbit layout: a small Latin line, a title whose marked words are in the accent color, two square buttons, and a round photo
     in three thin rings with a small price tag over its edge */
  if (s.layout === "orbit") {
    const l = ctx.lang;
    const pick = (b?: { en: string; ar: string }) => inLang(b, l);
    const pc = s.popColors ?? {};
    const gold = pc.accent || "var(--sf-primary)";
    /* the accent as a color, and as words on the page: kept where it reads there, else the page text's rule picks one */
    const goldHex = pc.accent || primary;
    const goldInk = legibleOn(goldHex, pageBg, pageInk);
    /* the price tag's color and its words (the page's background color, where that reads on the tag) */
    const tagBg = pc.sticker || "#f2eee6";
    const tagInk = legibleOn(pageBg, tagBg, inkFor(ctx, tagBg));
    const kicker = pick(s.eyebrow);
    const label = pick(s.size);
    const accentWords = pick(s.accentWord).split(/\s+/).filter(Boolean);
    const lines = inLang(s.title, l).split("\n");
    const open = (field: string) => (ctx.design ? (e: React.MouseEvent) => { e.stopPropagation(); ctx.design!.select(id, field); } : undefined);
    /* square, as this look draws them, until he picks a shape for the buttons */
    const btn = `inline-flex min-h-[44px] items-center px-9 py-4 text-[15px] font-bold transition hover:opacity-90 ${ctx.config.theme.buttonShape ? "rounded-[var(--sf-btn)]" : ""}`;
    return (
      <section className={ctx.compact ? "px-4 pt-10" : "px-8 pt-[72px]"}>
        <div className={`grid items-center ${ctx.compact ? "gap-14" : "gap-[72px] md:grid-cols-2"}`}>
          <div className={`flex flex-col gap-6 ${ctx.compact ? "items-center text-center" : "items-start"}`}>
            {kicker && (
              <Pick ctx={ctx} id={id} field="eyebrow">
                <p dir="auto" style={{ ...latinItalic, fontSize: sz("eyebrow", 22), color: colorOn("eyebrow", pageBg) || accentFor(ctx, pageBg) , ...tx(s.styles?.eyebrow) }}>{kicker}</p>
              </Pick>
            )}
            <Pick ctx={ctx} id={id} field="title" block>
              <FitTitle size={sz("title", 80)} lines={titleLines} className="font-semibold" style={{ fontFamily: s.titleFont ? heroTitleFamily(s.titleFont) : "var(--sf-heading)", lineHeight: 1.15, color: colorOn("title", pageBg) || "var(--sf-title)" , ...tx(s.styles?.title) }}>
                {lines.map((line, i) => (
                  <span key={i} className="block">
                    {line.split(/\s+/).filter(Boolean).map((w, j) => (
                      <Fragment key={j}>
                        {j > 0 && " "}
                        <span style={accentWords.includes(w) && readsOn(goldHex, pageBg) ? { color: gold } : undefined}>{w}</span>
                      </Fragment>
                    ))}
                  </span>
                ))}
              </FitTitle>
            </Pick>
            <Pick ctx={ctx} id={id} field="subtitle" block>
              <p data-sub className="max-w-[420px] whitespace-pre-line font-light" style={{ fontSize: sz("subtitle", 18), lineHeight: 2, color: colorOn("subtitle", pageBg) || "color-mix(in srgb, var(--sf-text) 80%, var(--sf-bg))" , ...tx(s.styles?.subtitle) }}><Say>{inLang(s.subtitle, l)}</Say></p>
            </Pick>
            <div className={`flex flex-wrap items-center gap-4 ${ctx.compact ? "justify-center" : ""}`}>
              <Pick ctx={ctx} id={id} field="button">
                {button1 && <HeroBtn ctx={ctx} link={link1} className={btn} style={{ fontSize: sz("button", 15), background: gold, color: colorOn("button", goldHex) || legibleOn(pageBg, goldHex, onColor(goldHex)) }}><Say>{button1}</Say></HeroBtn>}
              </Pick>
              {button2 && (
                <Pick ctx={ctx} id={id} field="button2">
                  <HeroBtn ctx={ctx} link={s.link2} className={btn} style={{ fontSize: sz("button", 15), border: `1px solid ${gold}`, color: goldInk }}><Say>{button2}</Say></HeroBtn>
                </Pick>
              )}
            </div>
          </div>

          <div className="relative mx-auto w-full" style={{ maxWidth: ctx.compact ? 300 : 520, padding: ctx.compact ? 26 : 40 }}>
            <div className="relative aspect-square w-full">
              <span aria-hidden className="pointer-events-none absolute rounded-full" style={{ inset: ctx.compact ? -26 : -40, border: "1px dashed color-mix(in srgb, var(--sf-primary) 20%, transparent)" }} />
              <span aria-hidden className="pointer-events-none absolute rounded-full" style={{ inset: -16, border: `1px solid ${ringColor}` }} />
              <div onClick={open("photo")} className={`absolute inset-0 overflow-hidden rounded-full ${ctx.design ? "cursor-pointer" : ""}`} style={{ outline: `1px solid ${ringColor}`, outlineOffset: 8, background: "color-mix(in srgb, var(--sf-text) 6%, var(--sf-bg))" }}>
                {s.photo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img {...imgLoad} {...pictureProps(s.photo, PIC_SIZES.half)} alt={label || pick(s.title)} className="h-full w-full object-cover" style={picFill(s.photoPos)} />
                )}
              </div>
              {(label || s.price) && (
                <div onClick={open("price")} className={`absolute bottom-[4%] start-[-6%] px-5 py-3.5 ${ctx.design ? "cursor-pointer" : ""}`} style={{ background: tagBg, color: tagInk }}>
                  {label && <p className="text-xs" style={{ color: dimOn(tagInk, tagBg, 60) }}><Say>{label}</Say></p>}
                  {s.price && <p className="font-bold" style={{ fontFamily: "var(--sf-heading)", fontSize: sz("price", 20) }}><WrittenPrice text={s.price} ctx={ctx} /></p>}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* The split layout: a big photo on one side and the text on the other. The text panel has its own color (or the first
     background color), and can hold an eyebrow, a price with its size, and a second button. */
  if (s.layout === "split") {
    const l = ctx.lang;
    const pick = (b?: { en: string; ar: string }) => inLang(b, l);
    const panel = s.panelColor || (bgs[0].kind === "color" ? bgs[0].color || primary : primary);
    const light = onColor(panel) !== "#ffffff";
    /* his own button color: on a dark panel, and in a theme from the store on a light one too, where it can be told from the panel */
    const own = ownButton(ctx);
    const picked = own && (!light || (ctx.config.theme.fx?.length && readsOn(own.background, panel))) ? own : null;
    const photoFirst = (s.photoSide ?? "start") === "start";
    /* no photo of its own: the first cover picture he uploaded (a cover switched to this layout before the designer
       carried it over) */
    const firstPic = bgs.find((b) => b.kind === "image" && b.image);
    const photo = s.photo || firstPic?.image || "";
    const photoPos = s.photo ? s.photoPos : firstPic?.pos;
    const full = !!s.fullWidth;
    const eyebrow = pick(s.eyebrow);
    const size = pick(s.size);
    const head = { fontFamily: "var(--sf-heading)" };
    /* the white button's words are Bastah's Royal purple (the designer shows the same color as "Automatic", panels.tsx autoColor) */
    const solid = light ? "bg-[var(--sf-primary)] text-[var(--sf-on)]" : "bg-white text-royal";
    return (
      <section className={full ? "" : ctx.compact ? "px-4 pt-4" : "px-8 pt-6"}>
        <div
          className={`grid overflow-hidden ${full ? "" : "rounded-[var(--sf-r)]"} ${ctx.compact ? "" : photoFirst ? "md:grid-cols-[1.15fr_1fr]" : "md:grid-cols-[1fr_1.15fr]"}`}
          /* the words take the page's colors where they read on the panel, else the page text's rule picks them (a light
             panel on a dark page gets dark words) */
          style={{ background: panel, color: light ? "var(--sf-text)" : "#ffffff", ...surfaceInk(ctx, panel), ...(full && !ctx.compact ? bleed() : {}) }}
        >
          <div className={`relative overflow-hidden ${ctx.compact ? "aspect-[4/3]" : full ? "min-h-[720px]" : "min-h-[26rem]"} ${photoFirst ? "" : "md:order-2"}`}>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img {...imgLoad} {...pictureProps(photo, PIC_SIZES.half)} alt="" className="absolute inset-0 h-full w-full object-cover" style={picFill(photoPos)} />
            ) : (
              <span className="absolute inset-0 grid place-items-center bg-black/10 px-6 text-center text-sm font-semibold opacity-80">
                {ctx.design ? (l === "ar" ? "أضف صورة الغلاف من القائمة الجانبية" : "Add the cover photo from the side panel") : ""}
              </span>
            )}
          </div>
          {/* reaching the page edges, the words still end at the content's column (the photo goes to the edge) */}
          <div className={`flex flex-col justify-center ${ctx.compact ? "items-center gap-4 px-6 py-10 text-center" : full ? "gap-7 px-16 py-20" : "gap-5 px-12 py-12"}`} style={full && !ctx.compact ? { [photoFirst ? "paddingInlineEnd" : "paddingInlineStart"]: "calc(4rem + var(--sf-gut, 0px))" } : undefined}>
            {eyebrow && (
              <Pick ctx={ctx} id={id} field="eyebrow" block>
                <p className="font-bold leading-[1.2]" style={{ ...head, fontSize: sz("eyebrow", 34), color: colorOn("eyebrow", panel) || (light ? "var(--sf-accenttext, var(--sf-accent))" : "currentColor") , ...tx(s.styles?.eyebrow) }}><Say>{eyebrow}</Say></p>
              </Pick>
            )}
            <Pick ctx={ctx} id={id} field="title" block>
              <FitTitle size={sz("title", full ? 100 : 48)} lines={titleLines} className="whitespace-pre-line font-bold leading-none tracking-[-0.01em]" style={{ ...head, fontFamily: heroTitleFamily(s.titleFont), color: colorOn("title", panel) , ...tx(s.styles?.title) }}><Say>{pick(s.title)}</Say></FitTitle>
            </Pick>
            <Pick ctx={ctx} id={id} field="subtitle" block>
              <p data-sub className="max-w-[460px] whitespace-pre-line font-medium leading-[1.7] opacity-85" style={{ fontSize: sz("subtitle", full ? 24 : 15), color: colorOn("subtitle", panel) , ...tx(s.styles?.subtitle) }}><Say>{pick(s.subtitle)}</Say></p>
            </Pick>
            {(s.price || size) && (
              <p className="flex items-baseline gap-2.5">
                {s.price && <span className="font-bold" style={{ ...head, fontSize: sz("price", 26), color: colorOn("price", panel) }}><WrittenPrice text={s.price} ctx={ctx} /></span>}
                {size && <span className="opacity-60" style={{ fontSize: sz("detail", 13), color: colorOn("detail", panel) }}><Say>{size}</Say></span>}
              </p>
            )}
            <div className={`flex flex-wrap items-center gap-3 ${ctx.compact ? "justify-center" : ""}`}>
              <Pick ctx={ctx} id={id} field="button">
                {button1 && <HeroBtn ctx={ctx} link={link1} style={{ fontSize: sz("button", 15), borderRadius: "var(--sf-btn)", ...(picked ? { background: picked.background, color: colorOn("button", picked.background) || picked.color } : { color: colorOn("button", light ? primary : "#ffffff") }) }} className={`inline-flex items-center gap-2 px-9 py-4 font-semibold shadow-md transition hover:-translate-y-0.5 ${picked ? "" : solid}`}>
                  <Say>{button1}</Say>
                </HeroBtn>}
              </Pick>
              {button2 && (
                <Pick ctx={ctx} id={id} field="button2">
                  <HeroBtn ctx={ctx} link={s.link2} style={{ fontSize: sz("button", 15), color: colorOn("button", panel), borderRadius: "var(--sf-btn)" }} className="inline-flex items-center gap-2 border border-current px-[30px] py-[15px] font-medium transition hover:-translate-y-0.5">
                    <Say>{button2}</Say>
                  </HeroBtn>
                </Pick>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  const current = bgs[idx];
  /* a picture or a video that plays has its own dark fade: the words are white on it */
  const pictured = (b: HeroBg) => (b.kind === "image" && !!b.image) || (b.kind === "video" && !!videoOf(b.video));
  const heroOn = pictured(current) ? "#ffffff" : onColor(current.color || primary);
  /* what the words sit on now: the picture's color ("" for a picture or video, which has its own dark fade) */
  const slideBg = pictured(current) ? "" : current.color || primary;
  /* the words of the picture that shows now, or the cover's main words where it has none */
  /* in the visitor's language (the picture's own, then the cover's); none: no words, never the other language's */
  const own = (b: { en: string; ar: string } | undefined, main: { en: string; ar: string }) => inLang(b, ctx.lang) || inLang(main, ctx.lang);
  const slideLink = current.link?.trim() || link1;
  const words = { title: own(current.title, s.title), subtitle: own(current.subtitle, s.subtitle), button: slideLink ? (own(current.button, s.button) || "").trim() : "", link: slideLink };
  const changes = bgs.some((b) => inLang(b.title, ctx.lang).trim() || inLang(b.subtitle, ctx.lang).trim() || inLang(b.button, ctx.lang).trim());
  const slideColor = (c: string) => c || primary;
  /* where the words sit (the middle by default, or at the bottom), how tall the cover is, and whether it reaches the page edges */
  /* a picture can put the words in a spot of its own (none: the cover's spot) */
  const pos = current.textPos ?? s.textPos ?? "center";
  /* «تظليل الصور» / "Darken the pictures": off, a picture or video shows as it is, with no dark fade over it (the words keep
     the colors he gave them; white by default) */
  const shade = s.shade ?? true;
  /* "middle" (a theme's covers): in the exact middle, both ways */
  const low = pos !== "center" && pos !== "middle";
  const mid = pos === "bottom-center" || pos === "middle";
  /* a cover of normal height is only as tall as its words, so words "at the bottom" get some room to sink into (see min-h below) */
  /* the size he gave the cover in px; on a phone it keeps 70% of its height */
  const boxW = !s.fullWidth ? s.box?.width : undefined;
  const boxH = s.box?.height ? Math.round(s.box.height * (ctx.compact ? 0.7 : 1)) : undefined;
  const tall = s.height === "tall" && !boxH;
  const full = !!s.fullWidth;
  const l = ctx.lang;
  /* the small line above the title (empty: none); letter-spaced, but only lightly for Arabic so its letters stay joined */
  const eyebrow = inLang(s.eyebrow, l).trim();
  return (
    <section className={full ? "" : ctx.compact ? "px-4 pt-4" : "px-8 pt-6"}>
      <div
        className={`relative isolate flex flex-col overflow-hidden transition-colors duration-700 ${full ? "" : "rounded-[var(--sf-r)]"} ${low ? "justify-end" : "justify-center"} ${tall ? (ctx.compact ? "min-h-[520px]" : "min-h-[720px]") : low && !boxH ? (ctx.compact ? "min-h-[420px]" : "min-h-[580px]") : ""} ${ctx.compact ? "px-6 py-9" : tall || full ? "px-14 py-14" : "px-10 py-11"} ${bgs.length > 1 ? "pb-16" : ""}`}
        style={{ color: heroOn, ...(boxW ? { maxWidth: boxW, marginInline: "auto" } : {}), ...(boxH ? { minHeight: boxH } : {}), ...(full && !ctx.compact ? bleed("3.5rem") : {}), /* the see-through header sits over the cover's top (StorefrontTheme sets --sf-over to its height, decision #15): the words move down by as much, so nothing hides under it */ ...(full && firstBlock ? { paddingTop: `calc(${ctx.compact ? "2.25rem" : "3.5rem"} + var(--sf-over, 0px))` } : {}) }}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {/* The backgrounds, stacked: the current one is visible and the others fade in and out. Only the first is fetched
            with the section (first in line when it is the page's top); the others are not seen until later. */}
        {bgs.map((b, i) => (
          <span
            key={i}
            aria-hidden
            className={`absolute inset-0 -z-20 overflow-hidden transition-opacity duration-700 ${pictured(b) || b.color ? "" : "sf-hero-drift"}`}
            style={{
              opacity: i === idx ? 1 : 0,
              ...(b.kind === "video" ? { containerType: "size" } : {}),
              /* no color and no picture: the store color drifting slowly into Lavender and the pale Lavender tint and
                 back (globals.css sf-hero-drift; still for a visitor who asked for less motion) */
              background: pictured(b) ? (b.kind === "video" ? "#000" : undefined) : b.color ? b.color : `linear-gradient(120deg, ${slideColor(b.color)}, color-mix(in srgb, ${slideColor(b.color)} 72%, #ae72ff) 35%, color-mix(in srgb, ${slideColor(b.color)} 62%, #dcc6ff) 65%, ${slideColor(b.color)})`,
            }}
          >
            {b.kind === "video" && pictured(b) && (
              <>
                {/* the video fills the cover like a picture (cut at the sides or top and bottom), muted, on a loop, and takes
                    no clicks or keys: it is a background */}
                <iframe
                  src={videoEmbed(videoOf(b.video)!, true)}
                  title=""
                  tabIndex={-1}
                  loading={i === 0 ? "eager" : "lazy"}
                  allow="autoplay; encrypted-media"
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-0"
                  style={{ width: "max(100cqw, 177.78cqh)", height: "max(100cqh, 56.25cqw)" }}
                />
                {/* a moving picture changes under the words, so its fade is deeper than a still picture's */}
                {shade && <span className="absolute inset-0" style={{ background: low ? "linear-gradient(to top, rgb(0 0 0 / 0.75), rgb(0 0 0 / 0.4) 45%, rgb(0 0 0 / 0.2))" : "linear-gradient(to top, rgb(0 0 0 / 0.62), rgb(0 0 0 / 0.38))" }} />}
              </>
            )}
            {b.kind === "image" && b.image && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...(i === 0 ? imgLoad : LATER_IMG)} {...pictureProps(b.image, PIC_SIZES.full)} alt="" className="h-full w-full object-cover" style={picFill(b.pos)} />
                {/* a dark fade keeps the words readable; it is deepest on the side where the words sit */}
                {shade && <span className="absolute inset-0" style={{ background: low ? "linear-gradient(to top, rgb(0 0 0 / 0.65), rgb(0 0 0 / 0.25) 45%, rgb(0 0 0 / 0.05))" : "linear-gradient(to top, rgb(0 0 0 / 0.5), rgb(0 0 0 / 0.2))" }} />}
              </>
            )}
          </span>
        ))}
        {/* the two soft circles belong to the usual cover; a tall, edge-to-edge or bottom-text cover stays clean */}
        {/* «دوائر خفيفة» / "Soft circles": he can take them off (default on) */}
        {!tall && !full && !low && (s.orbs ?? true) && (
          <>
            <span aria-hidden className="sf-orb-a absolute -end-16 -top-20 -z-10 h-72 w-72 rounded-full bg-white/10" />
            <span aria-hidden className="sf-orb-b absolute -bottom-24 start-1/3 -z-10 h-64 w-64 rounded-full bg-white/10" />
          </>
        )}

        <div ref={wordsBox} className={`flex justify-between gap-8 ${low && !((ctx.compact || mid) && ctx.config.theme.fx?.includes("evenWords")) ? "items-end" : "items-center"} ${ctx.compact || mid ? "flex-col text-center" : ""}`} style={changes && tallest.current.h ? { minHeight: tallest.current.h } : undefined}>
          {/* when the pictures have words of their own, the words fade in again with each picture */}
          <div key={changes ? idx : "same"} className={`${ctx.compact ? "" : mid ? "mx-auto max-w-2xl" : tall || full ? "max-w-xl" : "max-w-md"} ${changes ? "animate-[fadeIn_0.6s_ease]" : ""}`}>
            {eyebrow && <Pick ctx={ctx} id={id} field="eyebrow" block><p className={`mb-3 font-bold opacity-90 ${/[؀-ۿ]/.test(eyebrow) ? "tracking-[0.04em]" : "uppercase tracking-[0.18em]"}`} style={{ fontSize: sz("eyebrow", 13), color: colorOn("eyebrow", slideBg) , ...tx(s.styles?.eyebrow) }}><Say>{eyebrow}</Say></p></Pick>}
            <Pick ctx={ctx} id={id} field="title" block><FitTitle size={sz("title", tall ? 56 : 36)} lines={titleLines} className="whitespace-pre-line font-extrabold leading-[1.1] tracking-tight" style={{ fontFamily: s.titleFont ? heroTitleFamily(s.titleFont) : "var(--sf-heading)", color: colorOn("title", slideBg) , ...tx(s.styles?.title) }}>{ctx.config.theme.fx?.includes("accentCover") && inLang(s.accentWord, ctx.lang).trim() && words.title.includes(inLang(s.accentWord, ctx.lang).trim()) ? <bdi>{words.title.split(inLang(s.accentWord, ctx.lang).trim())[0]}<span style={{ color: "var(--sf-accent)" }}>{inLang(s.accentWord, ctx.lang).trim()}</span>{words.title.split(inLang(s.accentWord, ctx.lang).trim()).slice(1).join(inLang(s.accentWord, ctx.lang).trim())}</bdi> : <Say>{words.title}</Say>}</FitTitle></Pick>
            <Pick ctx={ctx} id={id} field="subtitle" block><p data-sub className="mt-4 whitespace-pre-line leading-relaxed opacity-85" style={{ fontSize: sz("subtitle", tall ? 17 : 15), color: colorOn("subtitle", slideBg) , ...tx(s.styles?.subtitle) }}><Say>{words.subtitle}</Say></p></Pick>
            <div className={`mt-7 flex flex-wrap items-center gap-3 ${ctx.compact || mid ? "justify-center" : ""}`}>
              <Pick ctx={ctx} id={id} field="button">{words.button && <HeroBtn ctx={ctx} link={words.link} style={{ fontSize: sz("button", 14), borderRadius: "var(--sf-btn)", ...(ownButton(ctx) ? { background: ownButton(ctx)!.background, color: colorOn("button", ownButton(ctx)!.background) || ownButton(ctx)!.color } : { color: colorOn("button", "#ffffff") }) }} className={`inline-flex items-center gap-2 px-6 py-3 font-extrabold shadow-lg transition hover:-translate-y-0.5 ${ownButton(ctx) ? "" : "bg-white text-royal"}`}>
                <Say>{words.button}</Say>
                {icons.arrow}
              </HeroBtn>}</Pick>
              {/* a second button, outlined, next to the main one */}
              {button2 && (
                <Pick ctx={ctx} id={id} field="button2">
                  <HeroBtn ctx={ctx} link={s.link2} style={{ fontSize: sz("button", 14), color: colorOn("button", slideBg), borderRadius: "var(--sf-btn)" }} className="inline-flex items-center gap-2 border-2 border-current px-6 py-[10px] font-extrabold transition hover:-translate-y-0.5 hover:bg-white/10">
                    <Say>{button2}</Say>
                  </HeroBtn>
                </Pick>
              )}
            </div>
          </div>

          {/* the product cards stay beside the words, except when the words sit in the bottom middle */}
          {/* the cards beside the words move together, as one picture he can slide sideways */}
          {/* he took off every product he had picked: no cards in the store; in the designer, a dashed place that opens the pick */}
          {!ctx.compact && !mid && (s.showCards ?? true) && tiles.length === 0 && ctx.design && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                ctx.design!.select(id, "cards");
              }}
              className="grid h-56 w-72 shrink-0 place-items-center rounded-2xl border-2 border-dashed px-6 text-center text-sm font-semibold opacity-80 transition hover:opacity-100"
              style={{ borderColor: "color-mix(in srgb, currentColor 45%, transparent)" }}
            >
              {ctx.lang === "ar" ? "اختر منتجات للبطاقات" : "Pick products for the cards"}
            </button>
          )}
          {!ctx.compact && !mid && (s.showCards ?? true) && tiles.length > 0 && <div data-move className="shrink-0">{(() => {
            /* how the merchant styled these cards: fanned, in a row or one big picture; framed or not; the picture shape; the name under it */
            const look = s.cardLook ?? {};
            const arrange = look.arrange ?? "fan";
            /* the white frame around each card was taken out: the pictures stand on their own */
            const bare = true;
            const round = look.shape === "round";
            const named = look.showName ?? true;
            const pic = `${look.shape === "square" || round ? "aspect-square" : "aspect-[4/5]"} w-full ${round ? "rounded-full" : bare ? "rounded-2xl" : "rounded-xl"} ${bare ? "shadow-2xl" : ""}`;
            const shown = arrange === "single" ? tiles.slice(0, 1) : tiles;
            /* fanned cards overlap, so only the front one carries a name, on a dark pill when unframed since it sits over the card behind */
            const one = (p: StoreProduct, withName = named, pill = false) => (
              <>
                <ProductImage p={p} className={pic} />
                {withName && (p.name ? <p dir="auto" className={`mt-2 line-clamp-1 px-1 text-[11px] font-bold ${bare ? "text-center" : "text-fg ltr:text-left rtl:text-right"}`}>{pill ? <span className="rounded-full bg-black/55 px-2 py-0.5 text-white"><Say>{p.name}</Say></span> : <Say>{p.name}</Say>}</p> : <span className={`mt-2 block h-2 w-16 rounded-full ${bare ? "mx-auto bg-white/30" : "bg-black/10"}`} />)}
              </>
            );
            const frame = bare ? "" : "rounded-2xl bg-white p-2 shadow-2xl";
            if (arrange === "fan")
              return (
                <div className="relative h-56 w-72 shrink-0" style={{ perspective: 900 }}>
                  {shown.map((p, i) => (
                    <div
                      key={p.id}
                      data-move-item
                      className={`absolute w-36 ${frame}`}
                      style={{ insetInlineStart: `${i * 52}px`, top: `${i === 1 ? 0 : 36}px`, transform: `rotateY(${(i - 1) * -10}deg) rotate(${(i - 1) * 4}deg)`, zIndex: i === 1 ? 2 : 1 }}
                    >
                      {one(p, named && i === Math.min(1, shown.length - 1), bare)}
                    </div>
                  ))}
                </div>
              );
            return (
              <div className="flex shrink-0 items-end gap-3">
                {shown.map((p) => (
                  <div key={p.id} data-move-item className={`${arrange === "single" ? "w-56" : "w-28"} ${frame}`}>
                    {one(p)}
                  </div>
                ))}
              </div>
            );
          })()}</div>}
        </div>

        {/* Previous and next sit at the bottom on both sides of the dots, below the words, so they never cover them.
            A visitor never has to wait for the next background. */}
        {bgs.length > 1 && (
          <div className="absolute inset-x-0 bottom-3 z-10 flex items-center justify-center gap-3">
            <HeroArrow dir={-1} ctx={ctx} go={go} />
            <div className="flex items-center gap-1.5">
              {bgs.map((b, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${i + 1} / ${bgs.length}`}
                  aria-current={i === idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShown(i);
                  }}
                  className={`h-2 rounded-full bg-current transition-all ${i === idx ? "w-6 opacity-90" : "w-2 opacity-40"}`}
                >
                  {/* Majlis: each mark is a small copy of its picture */}
                  {b.kind === "image" && b.image && ctx.config.theme.fx?.includes("majlis") && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img data-sf-heromark="" {...pictureProps(b.image, PIC_SIZES.small)} alt="" />
                  )}
                </button>
              ))}
            </div>
            <HeroArrow dir={1} ctx={ctx} go={go} />
          </div>
        )}
      </div>
    </section>
  );
}

/* The payment line the themes start a perk with ("Cards, CliQ or cash"...) promises ways to pay, so it is written from
   the ways the checkout offers now (his choice among the ways Bastah has on in Diwan: sellsOf), the same live list. With
   none on, the perk is not shown. A line the merchant wrote himself stays his own words. A perk promising delivery (the
   truck, or a title about delivery) is not shown by a store that does not deliver to a door. */
const STOCK_PAY_LINES = new Set(["cards, cliq or cash", "بطاقة أو كليك أو نقدًا", "or cash on delivery", "أو عند الاستلام"]);
/* words that promise home delivery (the ribbon's "Fast delivery", a perk's "Free shipping") */
const DELIVERY_WORDS = /توصيل|يوصل|نوصل|شحن مجاني|deliver|shipping/i;
/* words that promise returns or exchanges (the perk's «إرجاع سهل» / "Easy returns", a ribbon's "Returns within 14 days"):
   only a store with a return policy its customers can open makes them (Sells.returns) */
export const RETURN_WORDS = /إرجاع|ارجاع|استرجاع|استرداد|استبدال|\breturns?\b|\bexchanges?\b|\brefunds?\b/i;
/** Whether a perk promises returns: its returns icon, or words about returns in its title */
const promisesReturns = (p: { icon?: string; title?: Partial<Record<Lang, string>> }) => p.icon === "returns" || RETURN_WORDS.test(`${p.title?.en ?? ""} ${p.title?.ar ?? ""}`);
const payNames = { en: { card: "cards", cliq: "CliQ", cash: "cash" }, ar: { card: "بطاقة", cliq: "كليك", cash: "نقدًا" } };
const payOnly = { en: { card: "By card", cliq: "By CliQ", cash: "Cash on delivery" }, ar: { card: "بالبطاقة", cliq: "عبر كليك", cash: "الدفع عند الاستلام" } };
function payLine(pays: StorePay[], lang: Lang): string {
  /* cards first, then CliQ, then cash, as the line always read */
  const on = (["card", "cliq", "cash"] as const).filter((p) => pays.includes(p));
  if (on.length === 1) return payOnly[lang][on[0]];
  const names = on.map((p) => payNames[lang][p]);
  const line = lang === "ar" ? names.join(" أو ") : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
  return line.charAt(0).toUpperCase() + line.slice(1);
}
type PerkItem = { icon?: string; title?: Partial<Record<Lang, string>>; desc: Partial<Record<Lang, string>> };
/** A perk's line as shown in `lang`: the live payment line in place of a stock one; null hides the perk (no way to pay,
    a delivery promise from a store that does not deliver, or a returns promise from a store with no return policy its
    customers can open) */
const perkLineWith = (sells: Sells) => (p: PerkItem, lang: Lang): string | null => {
  if (!sells.delivers && (p.icon === "truck" || DELIVERY_WORDS.test(`${p.title?.en ?? ""} ${p.title?.ar ?? ""}`))) return null;
  if (sells.returns === null && promisesReturns(p)) return null;
  const shown = inLang(p.desc, lang);
  if (!STOCK_PAY_LINES.has(shown.trim().toLowerCase())) return shown;
  return sells.pays.length ? payLine(sells.pays, lang) : null;
};
/** Why customers don't see this perk in `lang` (perkLineWith): "delivery" when it promises delivery from a store that does
    not deliver to a door, "pay" when it promises ways to pay and none is on, "returns" when it promises returns and the
    store has no return policy customers can open, null when they see it. The designer's perk
    card says it, since the preview leaves it out like the live store (designer notes: a perk missing on the live store) */
export function perkHiddenBy(p: PerkItem, lang: Lang, sells: Sells): "delivery" | "pay" | "returns" | null {
  if (perkLineWith(sells)(p, lang) !== null) return null;
  if (sells.returns === null && promisesReturns(p) && (sells.delivers || !(p.icon === "truck" || DELIVERY_WORDS.test(`${p.title?.en ?? ""} ${p.title?.ar ?? ""}`)))) return "returns";
  return !sells.delivers && (p.icon === "truck" || DELIVERY_WORDS.test(`${p.title?.en ?? ""} ${p.title?.ar ?? ""}`)) ? "delivery" : "pay";
}
/** The ribbon's words in `lang`: one promising delivery is left out by a store that does not deliver */
const ribbonWords = (items: Partial<Record<Lang, string>>[], lang: Lang, sells: Sells): string[] => {
  return items.filter((x) => (sells.delivers || !DELIVERY_WORDS.test(`${x.en ?? ""} ${x.ar ?? ""}`)) && (sells.returns !== null || !RETURN_WORDS.test(`${x.en ?? ""} ${x.ar ?? ""}`))).map((x) => inLang(x, lang)).filter(Boolean);
};
/* The cover line the default design starts with promises delivery across Jordan; a store that does not deliver shows it
   without that promise (a line the merchant wrote himself stays his own words) */
const STOCK_HERO_LINES: Record<string, string> = {
  "Fresh picks, fair prices and quick delivery across Jordan.": "Fresh picks and fair prices.",
  "منتجات مختارة بعناية وأسعار عادلة وتوصيل سريع في كل أنحاء الأردن.": "منتجات مختارة بعناية وأسعار عادلة.",
};
const heroLine = (b: { en: string; ar: string }, delivers: boolean) =>
  delivers || !(STOCK_HERO_LINES[b.en?.trim() ?? ""] || STOCK_HERO_LINES[b.ar?.trim() ?? ""])
    ? b
    : { en: STOCK_HERO_LINES[b.en?.trim() ?? ""] ?? b.en, ar: STOCK_HERO_LINES[b.ar?.trim() ?? ""] ?? b.ar };

function Perks({ s, ctx }: { s: Extract<SectionConfig, { type: "perks" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const perkLine = perkLineWith(ctx.sells);
  const items = (s.items ?? []).flatMap((p) => {
    const d = perkLine(p, ctx.lang);
    return d === null ? [] : [{ ...p, desc: { en: d, ar: d } }];
  });
  if (!items.length) return null;
  const ic = { truck: icons.truck, shield: icons.shield, returns: icons.returns, gift: icons.gift, clock: icons.clock, chat: icons.chat };
  /* his background (the words turn white on a dark one) and border; the box shadow takes the place of the faint ring */
  const bw = s.border === "none" ? 0 : s.border === "thick" ? 2 : s.border === "thin" ? 1 : undefined;
  /* the words of a perk: the page's colors worked out again for its card (his color, or white), as page text is */
  const perkBg = s.cardBg || "#ffffff";
  const perkInk = stopsOf(perkBg).length ? inkFor(ctx, perkBg) : onColor(fillColors(perkBg)[0] ?? perkBg);
  const box: React.CSSProperties = {
    background: s.cardBg || undefined,
    ...surfaceInk(ctx, perkBg),
    color: perkInk,
    /* a border he picked shows: a soft shade of the store color until he gives it a color */
    boxShadow: bw !== undefined || s.borderColor ? `0 0 0 ${bw ?? 1}px ${s.borderColor || (s.border ? "color-mix(in srgb, var(--sf-primary) 40%, transparent)" : "rgba(0,0,0,0.06)")}` : undefined,
  };
  /* left and right as he sees them: in Arabic the words begin on the right, so the sides swap. On the far side the icon
     sits at that edge and the words line up toward it. */
  const rtl = ctx.lang === "ar";
  const end = (s.align === "right" && !rtl) || (s.align === "left" && rtl);
  const lay = s.align === "center" ? "flex-col justify-center text-center gap-2.5 py-5" : end ? "flex-row-reverse text-end gap-3.5 py-4" : "gap-3.5 py-4";
  return (
    <section className={ctx.compact ? "px-4 pt-4" : "px-8 pt-6"}>
      <div className={`grid gap-3 ${ctx.compact ? "" : ""}`} style={ctx.compact ? undefined : { gridTemplateColumns: `repeat(${Math.min(items.length, 4)}, minmax(0, 1fr))` }}>
        {items.map((p, i) => {
          const inner = (
            <>
              <span data-sf-perkicon="" className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-2xl" style={onTint(ctx, 11)}>
                {p.icon === "image" && p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img {...imgLoad} {...pictureProps(p.image, PIC_SIZES.small)} alt="" className="h-full w-full object-cover" />
                ) : (
                  ic[p.icon as keyof typeof ic] ?? icons.truck
                )}
              </span>
              <span className="min-w-0">
                <span data-sf-perktitle="" className="block text-sm font-bold">{inLang(p.title, ctx.lang)}</span>
                {/* quieter than the title, but never under 4.5:1 on the card */}
                <span data-sf-perktext="" className="block text-xs" style={{ color: dimOn(perkInk, perkBg, 65) }}>{inLang(p.desc, ctx.lang)}</span>
              </span>
            </>
          );
          /* a returns promise opens the store's return policy (pages test 18 Dec 2026) */
          const policy = promisesReturns(p) && typeof ctx.sells.returns === "number" && ctx.openPage ? ctx.sells.returns : null;
          return policy !== null ? (
            <button key={i} type="button" onClick={() => ctx.openPage?.(policy)} className={`flex w-full items-center ${lay} ${s.align === "center" || end ? "" : "text-start"} ${card} px-5 transition-opacity hover:opacity-90`} style={box}>
              {inner}
            </button>
          ) : (
            <div key={i} className={`flex items-center ${lay} ${card} px-5`} style={box}>
              {inner}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** A product collection the merchant built: the products he picked, with his name for it, up to the count he set. */
function Collection({ s, ctx }: { s: Extract<SectionConfig, { type: "collection" }>["settings"]; ctx: Ctx }) {
  const items = collectionItems(s, ctx.data);
  if (!items.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} moreHole />
        <DesignEmpty ctx={ctx} hint={s.source === "pinned" ? (ctx.lang === "ar" ? "ثبّت منتجاتك من صفحة المنتجات لتظهر هنا" : "Pin products on the Products page to show them here") : ctx.lang === "ar" ? "اختر منتجات هذا القسم من إعداداته" : "Pick products for this section in its settings"} />
      </section>
    );
  }
  if (s.photo) return <BesidePhoto s={s} ctx={ctx} items={items} photo={s.photo} />;
  if (!s.background && ctx.config.theme.fx?.includes("masar")) return <HeadRow title={inLang(s.title, ctx.lang)} look={s} columns={s.columns} ctx={ctx} items={items} more link={s.link || undefined} />;
  const inner = (
    <>
      <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} more link={s.link || undefined} />
      <Grid items={items} ctx={ctx} columns={s.columns} look={s} />
    </>
  );
  /* A band of its own color across the whole width: its text, titles and buttons take the band's text color */
  if (s.background) {
    /* his words color where it reads on the band, else the page text's rule picks one */
    const ink = s.color && isGradient(s.background) ? s.color : legibleOn(s.color || onColor(s.background), s.background, onColor(s.background));
    return (
      <section className={ctx.compact ? "my-10 px-4 py-12" : "my-16 px-8 py-24"} style={{ ...(ctx.compact ? {} : bleed("2rem")), background: s.background, color: ink, ["--sf-text" as string]: ink, ["--sf-title" as string]: ink, ["--sf-primary" as string]: ink, ["--sf-on" as string]: s.background }}>
        {inner}
      </section>
    );
  }
  return <section className={section(ctx.compact)}>{inner}</section>;
}

/** Picked products with the row's arrows in the title line, beside "view all" (Masar) */
function HeadRow({ title, look, columns, ctx, items, more, link, onMore }: { title: string; look: ProductRows; columns: number; ctx: Ctx; items: StoreProduct[]; more: boolean; link?: string; onMore?: () => void }) {
  const cols = rowCols(ctx, look, columns);
  const rail = useRail(items.length, cols, ctx, !!look.edge);
  return (
    <section className={section(ctx.compact)}>
      <Heading title={title} ctx={ctx} more={more} link={link} onMore={onMore} right={items.length > cols && look.arrange !== "rows" ? rail.arrows : null} />
      <Grid items={items} ctx={ctx} columns={columns} look={look} rail={rail} />
    </section>
  );
}

/** Picked products beside a picture on half the width, edge to edge, its words and button at the bottom (collection.photo):
    the first card lies a little over the picture. On a phone the picture comes first. */
function BesidePhoto({ s, ctx, items, photo }: { s: Extract<SectionConfig, { type: "collection" }>["settings"]; ctx: Ctx; items: StoreProduct[]; photo: string }) {
  const imgLoad = useImgLoad();
  const button = inLang(s.photoButton, ctx.lang).trim();
  const cls = "mt-4 inline-flex min-h-[44px] w-fit items-center gap-2 bg-[var(--sf-primary)] px-6 text-sm font-bold text-[var(--sf-on)]";
  const title = inLang(s.title, ctx.lang), after = s.photoSide === "end" && !ctx.compact;
  /* Mawja: the row's prices and buttons take the color of its title */
  const mawja = !!ctx.config.theme.fx?.includes("mawja"), tint = useContext(SectionTitleLook)?.color;
  const own = mawja && tint && readsOn(tint, ctx.config.theme.background) ? ({ "--sf-primary": tint, "--sf-primarytext": tint, "--sf-on": inkOnFill(ctx.config.theme, tint) } as React.CSSProperties) : {};
  return (
    <section data-sf-band="" data-sf-tint={mawja && tint ? "" : undefined} style={{ ...bleed(), background: s.background || undefined, ...(s.background ? surfaceInk(ctx, s.background) : {}), ...own }}>
      <div className={ctx.compact ? "" : "grid grid-cols-2 items-stretch"}>
        <div className={`group relative isolate overflow-hidden ${after ? "order-2" : ""} ${ctx.compact ? "h-[380px]" : "min-h-[560px]"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img data-sf-pic="" {...imgLoad} {...pictureProps(photo, PIC_SIZES.half)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
          <div className={`flex h-full flex-col justify-end bg-gradient-to-t from-black/70 via-black/20 to-transparent text-white ${ctx.compact ? "p-6" : after ? "p-12 ps-20" : "p-12 pe-20"}`}>
            {inLang(s.photoTitle, ctx.lang).trim() && <h2 className="font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: ctx.compact ? 26 : 34 }}><Say>{inLang(s.photoTitle, ctx.lang)}</Say></h2>}
            {inLang(s.photoText, ctx.lang).trim() && <p className="mt-2 max-w-md text-base leading-relaxed opacity-90"><Say>{inLang(s.photoText, ctx.lang)}</Say></p>}
            {button && (s.photoLink && !ctx.design ? <a {...linkProps(s.photoLink, ctx)} data-sf-button="" className={cls} style={{ borderRadius: "var(--sf-btn)" }}><Say>{button}</Say>{icons.arrow}</a> : <span data-sf-button="" className={cls} style={{ borderRadius: "var(--sf-btn)" }} onClick={designOpen(s.photoLink, ctx)}><Say>{button}</Say>{icons.arrow}</span>)}
          </div>
        </div>
        <div data-sf-beside={ctx.compact ? undefined : after ? "end" : "start"} className={`relative z-10 min-w-0 self-center ${ctx.compact ? "px-4 pb-8 pt-5" : after ? "-me-10 py-10" : "-ms-10 py-10"}`} style={ctx.compact ? undefined : { [after ? "paddingInlineStart" : "paddingInlineEnd"]: "calc(2rem + var(--sf-gut, 0px))" }}>
          {title.trim() && <div className={ctx.compact ? "" : after ? "pe-14" : "ps-14"}><Heading title={title} ctx={ctx} more={mawja} link={s.link || undefined} /></div>}
          <Grid items={items} ctx={ctx} columns={s.columns} look={s} />
        </div>
      </div>
    </section>
  );
}

/** Pictures side by side, one open with its words and button, the others narrow with the name written upward; the one under
    the mouse (or pressed) opens. On a phone they lie one under the other. */
function AccordionTiles({ list, title, ctx }: { list: Tile[]; title: string; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const [open, setOpen] = useState(0);
  const at = Math.min(open, list.length - 1);
  return (
    <section className={section(ctx.compact)}>
      {title && <Heading title={title} ctx={ctx} />}
      <div className={`flex ${ctx.compact ? "h-[560px] flex-col gap-2" : "h-[590px] gap-0 overflow-hidden rounded-[12px]"}`}>
        {list.map((x, n) => {
          const on = n === at;
          const label = inLang(x.label, ctx.lang), line = inLang(x.text, ctx.lang).trim(), button = x.link?.trim() ? inLang(x.button, ctx.lang).trim() : "";
          const cls = "mt-4 inline-flex min-h-[44px] w-fit items-center gap-2 bg-[var(--sf-primary)] px-6 text-sm font-bold text-[var(--sf-on)]";
          return (
            <div key={n} onMouseEnter={() => !ctx.compact && setOpen(n)} className={`relative isolate min-h-0 min-w-0 basis-0 overflow-hidden transition-[flex-grow] duration-500 motion-reduce:transition-none ${ctx.compact ? "rounded-[12px]" : ""}`} style={{ flexGrow: on ? 4.2 : 1 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...imgLoad} {...pictureProps(x.image, PIC_SIZES.half)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" style={picFill(x.pos)} />
              <span aria-hidden className={`absolute inset-0 -z-10 ${on ? "bg-gradient-to-t from-black/70 via-black/15 to-black/30" : "bg-black/45"}`} />
              {on ? (
                <div className="flex h-full flex-col justify-end p-7 text-white">
                  <h3 className="font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: ctx.compact ? 22 : 30 }}><Say>{label}</Say></h3>
                  {line && <p className="mt-2 max-w-md text-sm leading-relaxed opacity-90"><Say>{line}</Say></p>}
                  {button && (ctx.design ? <span className={cls} style={{ borderRadius: "var(--sf-btn)" }} onClick={designOpen(x.link, ctx)}><Say>{button}</Say></span> : <a {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} data-sf-button="" className={cls} style={{ borderRadius: "var(--sf-btn)" }}><Say>{button}</Say></a>)}
                </div>
              ) : (
                <button type="button" aria-label={label} onClick={(e) => { e.stopPropagation(); setOpen(n); }} onFocus={() => setOpen(n)} className={`flex h-full w-full text-white ${ctx.compact ? "items-center px-6 text-start" : "items-start justify-center pt-8"}`}>
                  <span className="truncate text-lg font-bold" style={ctx.compact ? undefined : { writingMode: "vertical-rl", rotate: "180deg", maxHeight: "80%" }}><Say>{label}</Say></span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** One big picture with its words on it beside a list of the others (a store's articles): each with its small line, its name
    and a thin rule. */
function JournalTiles({ list, title, ctx }: { list: Tile[]; title: string; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const [first, ...rest] = list;
  const words = (x: Tile) => ({ label: inLang(x.label, ctx.lang), line: inLang(x.text, ctx.lang).trim(), button: x.link?.trim() ? inLang(x.button, ctx.lang).trim() : "" });
  const w = words(first);
  const big = (
    <div className={`group relative isolate flex flex-col justify-end overflow-hidden rounded-[12px] p-7 text-white ${ctx.compact ? "h-[380px]" : "h-[520px]"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img data-sf-pic="" {...imgLoad} {...pictureProps(first.image, PIC_SIZES.half)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" style={picFill(first.pos)} />
      <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
      <h3 className="font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: ctx.compact ? 22 : 30 }}><Say>{w.label}</Say></h3>
      {w.line && <p className="mt-2 max-w-lg text-sm leading-relaxed opacity-90"><Say>{w.line}</Say></p>}
      {w.button && <span data-sf-button="" className="mt-4 inline-flex min-h-[44px] w-fit items-center bg-[var(--sf-primary)] px-6 text-sm font-bold text-[var(--sf-on)]" style={{ borderRadius: "var(--sf-btn)" }}><Say>{w.button}</Say></span>}
    </div>
  );
  const go = (x: Tile, body: React.ReactNode, key?: number) => (x.link && !ctx.design ? <a key={key} {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} className="block transition hover:opacity-85">{body}</a> : <div key={key} onClick={designOpen(x.link, ctx)}>{body}</div>);
  return (
    <section className={section(ctx.compact)}>
      {title && <Heading title={title} ctx={ctx} />}
      <div className={ctx.compact || !rest.length ? "grid gap-6" : "grid grid-cols-[3fr_2fr] items-center gap-10"}>
        {go(first, big)}
        {rest.length > 0 && (
          <div>
            {rest.map((x, n) => { const t = words(x); return go(x, (
              <div className={`border-b py-5 ${n === 0 ? "border-[var(--sf-primary)]" : "border-sf-text/15"}`}>
                {t.line && <p className="text-sm text-sf-text/70"><Say>{t.line}</Say></p>}
                <h3 className="mt-1 text-xl font-bold leading-snug"><Say>{t.label}</Say></h3>
              </div>
            ), n); })}
          </div>
        )}
      </div>
    </section>
  );
}

/** Animated pictures: his own pictures or GIFs, one at a time, with arrows, dots and optional links. */
/* ---------------- Picture tiles ---------------- */

/** The store's categories as picture tiles (settings.auto): each main category that has a product with a photo, with its first
    such photo (one no tile before it shows, where there is one: a product can be in several categories), up to eight. One category alone is no choice: nothing then. */
export function categoryTiles(data: Pick<StoreData, "categories" | "products" | "catList">, own?: { name: string; image: string }[]): Tile[] {
  const used = new Set<string>();
  const list = nestCategories(menuCategories(data.categories), data.catList ?? []).flatMap((g): Tile[] => {
    const pics = data.products.flatMap((p) => (p.image && categoriesOf(p).some((c) => c === g.name || g.subs.includes(c)) ? [p.image] : []));
    /* the picture he chose for this category in the designer comes first (settings.catPics) */
    const pic = own?.find((x) => x.name === g.name && x.image)?.image ?? pics.find((x) => !used.has(x)) ?? pics[0];
    if (pic) used.add(pic);
    return pic ? [{ image: pic, label: { en: g.name, ar: g.name }, link: categoryLink(g.name) }] : [];
  });
  return list.length > 1 ? list.slice(0, 8) : [];
}
/** The tiles of a block: his own, or with settings.auto and none of his the store's categories. The block and the check that
    leaves an empty one out (emptyForCustomers) both read them here. */
const tilesOf = (s: Extract<SectionConfig, { type: "tiles" }>["settings"], data: Pick<StoreData, "categories" | "products" | "catList">): Tile[] => (s.auto && !s.items?.length ? categoryTiles(data, s.catPics) : s.items ?? []);

/* how many products the category of a tile has (theme.fx tileCount); a tile that leads elsewhere, or an empty category, says nothing */
function tileCount(x: Tile, ctx: Ctx): React.ReactNode {
  if (!ctx.config.theme.fx?.includes("tileCount")) return null;
  const cat = linkCategory([x.label?.en, x.label?.ar], x.link, ctx);
  const n = cat === null ? 0 : ctx.data.products.filter((p) => inCategory(p, cat)).length;
  if (!n) return null;
  const words = ctx.lang === "en" ? `${n} ${n === 1 ? "product" : "products"}` : n === 1 ? "منتج واحد" : n === 2 ? "منتجان" : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? "منتجات" : "منتجًا"}`;
  return <span data-sf-count="">{words}</span>;
}

/* a few of the store's own product pictures, small and round, for a big line of words or a words strip (theme.fx wordPics);
   none with fewer than two pictures */
function wordPics(ctx: Ctx): React.ReactNode[] {
  if (!ctx.config.theme.fx?.includes("wordPics")) return [];
  const all = [...new Set(ctx.data.products.map((p) => p.image).filter((x): x is string => !!x))];
  if (all.length < 2) return [];
  const take = all.length < 4 ? all : [0, 1, 2].map((i) => all[Math.floor((i * all.length) / 3)]);
  /* eslint-disable-next-line @next/next/no-img-element */
  return take.map((src) => <img key={src} data-sf-wordpic="" {...pictureProps(src, PIC_SIZES.small)} alt="" loading="lazy" />);
}

/** A big line with those pictures between its words, evenly spread; plain words when there are none */
function PicWords({ text, ctx }: { text: string; ctx: Ctx }) {
  const pics = wordPics(ctx);
  const words = text.trim().split(/\s+/);
  if (!pics.length || words.length < pics.length + 1) return <Say>{text}</Say>;
  const cuts = pics.map((_, i) => Math.max(i + 1, Math.round(((i + 1) * words.length) / (pics.length + 0.5))));
  return (
    <bdi>
      {words.map((w, i) => (
        <Fragment key={i}>
          {w}{" "}
          {cuts.includes(i + 1) && <>{pics[cuts.indexOf(i + 1)]}{" "}</>}
        </Fragment>
      ))}
    </bdi>
  );
}

function Tiles({ s, ctx }: { s: Extract<SectionConfig, { type: "tiles" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const rail = useRef<HTMLDivElement>(null);
  const titleAt = useContext(SectionTitleLook)?.align;
  /* a tile that leads to a category or a product the store no longer has is left out for customers (tileGone; the
     designer still shows it, and its link picker marks it) */
  const list = tilesOf(s, ctx.data).filter((x) => x.image && (ctx.design || !tileGone(x.link, ctx.data)));
  const title = inLang(s.title, ctx.lang);
  const editorial = s.style === "editorial";
  if (!list.length) {
    /* Only the merchant, in the designer, sees where the pictures will go */
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <div className="grid aspect-[4/1] place-items-center rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
          {ctx.lang === "ar" ? "مربعات الصور: أضف صورك من القائمة الجانبية" : "Picture tiles: add your pictures from the side panel"}
        </div>
      </section>
    );
  }
  if (s.style === "accordion") return <AccordionTiles list={list.slice(0, 4)} title={title} ctx={ctx} />;
  if (s.style === "journal") return <JournalTiles list={list.slice(0, 5)} title={title} ctx={ctx} />;
  /* On a phone the row keeps 2 to 4 pictures (more columns on the computer, more on the phone) so each stays easy to tap */
  const want = s.columns || 4;
  const cols = Math.min(ctx.compact ? (want >= 8 ? 4 : want >= 5 ? 3 : 2) : want, list.length);
  /* many pictures in a row: tighter gaps and a smaller name */
  const dense = ctx.compact ? cols >= 3 : cols >= 6;
  /* the store's own categories (settings.auto), fewer than the row holds: they keep a normal size on a computer, where two of
     them would each take half the page; in the middle under a centered title or none, else at the title's side */
  const room = Math.min(want, 4);
  const few: React.CSSProperties | undefined = s.auto && !s.items?.length && !ctx.compact && cols < room ? { width: `${(cols / room) * 100}%`, ...(!title.trim() || titleAt === "center" ? { marginInline: "auto" } : {}) } : undefined;
  /* «شعارات» / "Logos": a row of brand or partner logos, each shown whole (never cut), all the same height, in the middle;
     the name is only the logo's description for screen readers */
  if (s.style === "logos") {
    return (
      <section className={section(ctx.compact)}>
        {title && <Heading title={title} ctx={ctx} />}
        <ul className={`flex flex-wrap items-center justify-center ${ctx.compact ? "gap-x-8 gap-y-6" : "gap-x-14 gap-y-8"}`}>
          {list.map((x, n) => {
            const label = inLang(x.label, ctx.lang);
            /* eslint-disable-next-line @next/next/no-img-element */
            const img = <img {...imgLoad} {...pictureProps(x.image, PIC_SIZES.small)} alt={label} className={`w-auto max-w-[180px] object-contain ${ctx.compact ? "h-10" : dense ? "h-12" : "h-16"}`} />;
            return (
              <li key={n}>
                {x.link && !ctx.design ? <a {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} className="block transition hover:opacity-75">{img}</a> : <div onClick={designOpen(x.link, ctx)}>{img}</div>}
              </li>
            );
          })}
        </ul>
      </section>
    );
  }
  /* Circles: round pictures, each in a thin ring of the store color, with the name under it */
  if (s.style === "circles") {
    return (
      <section className={section(ctx.compact)}>
        {title && <Heading title={title} ctx={ctx} />}
        <div className={`grid ${dense ? "gap-x-3 gap-y-6" : ctx.compact ? "gap-x-6 gap-y-8" : "gap-8"}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, ...few }}>
          {list.map((x, n) => {
            const label = inLang(x.label, ctx.lang);
            const body = (
              <div className={`group flex flex-col items-center ${dense ? "px-1" : "px-3"}`}>
                <div className="aspect-square w-full overflow-hidden rounded-full" style={{ outline: `1px solid ${ringColor}`, outlineOffset: dense ? 4 : 8 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img data-sf-pic="" {...imgLoad} {...pictureProps(x.image, gridSizes(cols))} alt={label} className="h-full w-full object-cover" style={picFill(x.pos)} />
                </div>
                {label && <span className={`${dense ? "mt-3" : "mt-5"} text-center`} style={{ fontFamily: "var(--sf-heading)", fontSize: dense ? (ctx.compact ? 13 : 16) : ctx.compact ? 18 : 22 }}><Say>{label}</Say>{tileCount(x, ctx)}</span>}
                {/* its own short text and button under the name (empty: none; a button needs a link) */}
                {inLang(x.text, ctx.lang).trim() && <span className={`mt-1 text-center leading-snug text-sf-text/75 ${dense ? "line-clamp-2 text-[11px]" : "line-clamp-3 text-sm"}`}><Say>{inLang(x.text, ctx.lang).trim()}</Say></span>}
                {x.link?.trim() && inLang(x.button, ctx.lang).trim() && <span className={`mt-2 inline-flex items-center gap-1 font-bold text-[var(--sf-primarytext,var(--sf-primary))] ${dense ? "text-[11px]" : "text-sm"}`}><Say>{inLang(x.button, ctx.lang).trim()}</Say>{icons.arrow}</span>}
              </div>
            );
            return x.link && !ctx.design ? <a key={n} {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} className="block">{body}</a> : <div key={n} onClick={designOpen(x.link, ctx)}>{body}</div>;
          })}
        </div>
      </section>
    );
  }
  /* «شكل الاسم» / "Name look" (classic tiles): on a dark fade over the picture (default), on a small white label, or under the picture */
  const look = editorial ? "shade" : s.nameLook ?? "shade";
  /* a big tile takes two columns and two rows (only when the row has room for it) */
  const bigOk = cols >= 3 || (ctx.compact && cols >= 2);
  /* Masar: the store's categories at three in a row are wide rows, each picture with its words beside it */
  const wideRows = !!s.auto && want === 3 && look === "under" && !ctx.compact && !!ctx.config.theme.fx?.includes("masar");
  const slides =((look === "label" && !!ctx.config.theme.fx?.includes("hadiya")) || (!editorial && !!ctx.config.theme.fx?.includes("tileRail"))) && list.length > (ctx.compact ? 2 : 4);
  return (
    <section className={`relative isolate ${section(ctx.compact)}`}>
      {/* Majlis and Masar: "view all" beside the title of the store's own categories */}
      {title && <Heading title={title} ctx={ctx} more={editorial || (!!s.auto && !!ctx.config.theme.fx?.some((x) => x === "majlis" || x === "masar" || x === "mawja"))} link={s.link || undefined} />}
      {/* a theme's category cards that slide (Hadiya): one row with an arrow at each side, a little of the next card in view */}
      {slides && ([-1, 1] as const).map((dir) => (
        <button key={dir} type="button" data-sf-tilearrow={dir === -1 ? "back" : "on"} onClick={() => rail.current?.scrollBy({ left: dir * (ctx.lang === "ar" ? -1 : 1) * rail.current.clientWidth * 0.6, behavior: "smooth" })} aria-label={dir === -1 ? (ctx.lang === "ar" ? "السابق" : "Previous") : ctx.lang === "ar" ? "التالي" : "Next"}>
          <span className={dir === -1 ? "rotate-180" : ""}>{icons.arrow}</span>
        </button>
      ))}
      <div ref={rail} data-sf-tilerail={slides ? "" : undefined} data-sf-widerows={wideRows ? "" : undefined} className={`grid ${dense ? "gap-3" : editorial ? "gap-5" : "gap-4"}`} style={slides ? undefined : { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoFlow: "row dense", ...few }}>
        {list.map((x, n) => {
          const label = inLang(x.label, ctx.lang);
          /* its own short text and button (empty: none; a button needs a link) */
          const line = inLang(x.text, ctx.lang).trim();
          const button = x.link?.trim() ? inLang(x.button, ctx.lang).trim() : "";
          const big = !!x.big && bigOk;
          const dark = x.chip === "dark";
          const btn = button ? (
            <span className={`mt-2 inline-flex items-center gap-1.5 bg-white px-3.5 py-1.5 font-extrabold text-black ${dense && !big ? "text-[11px]" : "text-xs"}`} style={{ borderRadius: "var(--sf-pill)" }}><Say>{button}</Say>{icons.arrow}</span>
          ) : null;
          /* off the picture the button is words with an arrow: on the small white label in the label's dark ink, underlined (the
             white pill above vanished on it), under the picture in the store color as the page shows it */
          const textBtn = (onLabel: boolean) => button ? <span className={`mt-1.5 inline-flex items-center gap-1 ${onLabel ? "font-extrabold underline underline-offset-2" : "text-[var(--sf-primarytext,var(--sf-primary))]"} ${dense && !big ? "text-[11px]" : "text-xs"}`}><Say>{button}</Say>{icons.arrow}</span> : null;
          /* a big tile keeps the same shape, twice as big (the two rows beside it fill its height) */
          const leaf = look === "under" && !!ctx.config.theme.fx?.includes("leafTiles");
          const frame = leaf ? "sf-leaf group relative aspect-square overflow-hidden" : `group relative overflow-hidden bg-black/5 ${editorial ? `rounded-[4px] ${ctx.compact ? (big ? "h-[420px]" : "h-[200px]") : big ? "h-[540px]" : "h-[260px]"}` : "aspect-[4/5] rounded-[var(--sf-r)]"}`;
          const words = (onPic: boolean) => (
            <>
              <span className={`line-clamp-2 break-words ${big && !dense ? "text-lg" : ""}`}><Say>{label}</Say></span>
              {line && <span className={`mt-1 block font-normal leading-snug ${onPic ? "opacity-90" : "text-sf-text/75"} ${dense && !big ? "line-clamp-2 text-[11px]" : "line-clamp-3 text-xs"}`}><Say>{line}</Say></span>}
              {tileCount(x, ctx)}
              {onPic && btn}
            </>
          );
          const pic = (
            <div className={frame}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img data-sf-pic="" {...imgLoad} {...pictureProps(x.image, gridSizes(cols, big || wideRows ? 2 : 1))} alt={label} className="h-full w-full object-cover" style={picFill(x.pos)} />
              {(label || line || btn) && look !== "under" &&
                (editorial ? (
                  <span
                    /* a long name keeps to two lines, so it never covers the picture (designer notes: 8 per row, 40 letters) */
                    className={`absolute start-3 top-3 max-w-[calc(100%-1.5rem)] rounded-[10px] px-3.5 py-1.5 backdrop-blur-[6px] ${dark ? "bg-[rgba(18,14,11,.55)] text-white" : "bg-[rgba(255,250,246,.7)] text-[#1c1a17]"}`}
                    style={{ fontFamily: "var(--sf-heading)" }}
                  >
                    {label && <span className={`line-clamp-2 break-words font-light ${dense ? "text-sm" : ctx.compact ? "text-lg" : "text-[22px]"}`}><Say>{label}</Say></span>}
                    {line && <span className={`mt-0.5 block leading-snug ${dense ? "line-clamp-2 text-[11px]" : "line-clamp-3 text-xs"}`}><Say>{line}</Say></span>}
                    {btn}
                  </span>
                ) : look === "label" ? (
                  /* a small white label at the bottom of the picture */
                  <span data-sf-label="" className={`absolute bottom-3 start-3 max-w-[calc(100%-1.5rem)] rounded-[10px] bg-white text-black shadow-sm ${dense ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm"} font-bold`}>
                    {words(false)}
                    {textBtn(true)}
                  </span>
                ) : (
                  <span data-sf-shade="" className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent font-bold text-white ${dense ? "px-2 pb-2 pt-8 text-xs" : "px-4 pb-3 pt-10 text-sm"}`}>{words(true)}</span>
                ))}
            </div>
          );
          /* the name under the picture: no fade over it */
          const body = look === "under" && (label || line || button) ? (
            <div>
              {pic}
              <div className={leaf ? `mt-3 text-center ${dense ? "text-sm" : "text-xl"}` : `${dense ? "mt-2 text-xs" : "mt-3 text-sm"} font-bold`}>
                {words(false)}
                {textBtn(false)}
              </div>
            </div>
          ) : pic;
          const span: React.CSSProperties | undefined = big ? { gridColumn: "span 2", gridRow: "span 2" } : undefined;
          return x.link && !ctx.design ? (
            <a key={n} {...linkProps(x.link, ctx, [x.label?.en, x.label?.ar])} className="block" style={span}>
              {body}
            </a>
          ) : (
            <div key={n} style={span} onClick={designOpen(x.link, ctx)}>{body}</div>
          );
        })}
      </div>
    </section>
  );
}

/* ---------------- Promo banners: text and a button laid over a picture ---------------- */

/* A banner title's size: the size he chose, made smaller only when the banner is too narrow for it (two or three side by
   side, or a phone), so words are never cut at the edge or broken in the middle. `share` is how much of the banner's width
   one big letter may take (cqi: the banner is a size container); a long title gets a little smaller still, so its lines stay
   inside the banner's height too (60 letters at the full size rose over the banner's top). */
const fitTitle = (px: number, share: number, title = "") => `min(${px}px, ${+(share * Math.min(1, Math.sqrt(24 / Math.max(1, title.length)))).toFixed(2)}cqi)`;
const titleWrap: React.CSSProperties = { overflowWrap: "normal", wordBreak: "normal", hyphens: "manual" };

/** Whether a promo banner shows anything in this language: a picture, or words (its button only with somewhere to go).
    One with neither (its words written in the other language only) is left out for customers, and a block with none
    that shows is empty for them (emptyForCustomers uses this too, so the header drops its link to the block).
    `shop`: where a button with no link of his leads (ctx.shop: the products part drawn now, shopTarget), "" for none. */
function bannerShows(b: Settings<"banners">["items"][number], lang: Lang, shop: string): boolean {
  const said = (x?: Partial<Record<Lang, string>>) => !!inLang(x, lang).trim();
  /* a button with no link of his leads to all the products (Banners), so its words show it only when there are some to
     lead to: with none, Banners leaves the button out, and words on a button that is not drawn show nothing */
  return !!b.image || !!b.images?.some(Boolean) || said(b.title) || said(b.text) || said(b.eyebrow) || (said(b.button) && !!(b.link?.trim() || shop));
}

function Banners({ s, ctx }: { s: Extract<SectionConfig, { type: "banners" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  /* the designer keeps every banner, so he can click one to fill it in */
  const list = (s.items ?? []).filter((b) => ctx.design || bannerShows(b, ctx.lang, ctx.shop ?? ""));
  if (!list.length) {
    if (!ctx.design) return null;
    return (
      <section data-sf-banners="" className={section(ctx.compact)}>
        <div className="grid aspect-[3/1] place-items-center rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
          {ctx.lang === "ar" ? "بنرات ترويجية: أضف بنرًا من القائمة الجانبية" : "Promo banners: add a banner from the side panel"}
        </div>
      </section>
    );
  }
  /* Color cards sit two by two (an odd last one takes the whole row); photo banners sit up to three in a row */
  const cardMode = list.every((b) => b.variant === "card");
  const cols = ctx.compact ? 1 : cardMode ? 2 : Math.min(list.length, 3);
  /* how wide a banner's photo is on a computer (one, two or three in a row); a phone's are the screen's width */
  const wide = cardMode ? 2 : Math.min(list.length, 3);
  const bannerSizes = wide === 1 ? PIC_SIZES.full : wide === 2 ? PIC_SIZES.half : "(min-width: 768px) 400px, 100vw";
  const ratio = list.length === 1 ? "aspect-[21/9]" : list.length === 2 ? "aspect-[4/3]" : "aspect-[4/5]";
  const tall = s.height === "tall";
  const primary = ctx.config.theme.primary || ctx.data.color;
  /* where the text panel of a photo banner sits: a corner, or the middle ("center" puts it in the middle, text centered) */
  const corner = { "top-start": "top-6 start-6", "top-end": "top-6 end-6", "bottom-start": "bottom-6 start-6", "bottom-end": "bottom-6 end-6", center: "inset-x-0 top-1/2 mx-auto w-fit -translate-y-1/2 text-center" };
  return (
    <section data-sf-banners="" className={section(ctx.compact)}>
      <div className="grid gap-5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {list.map((b, n) => {
          const pickText = (v?: { en: string; ar: string }) => inLang(v, ctx.lang);
          const title = pickText(b.title);
          const text = pickText(b.text);
          /* a button he gave no link leads to all the products, as the cover's does (decision #39); only a store with no
             products part has nowhere for it, and leaves it out (the designer says so on the banner) */
          const link = b.link?.trim() || ctx.shop || "";
          /* its words pick a category only for a link he chose (linkCategory), never for the products it falls back to */
          const named = b.link?.trim() ? [b.title?.en, b.title?.ar] : undefined;
          const button = link ? pickText(b.button) : "";
          const eyebrow = pickText(b.eyebrow);
          const go = link && !ctx.design;
          const dgo = ctx.design && pageOf(link) !== null ? (e: React.MouseEvent) => { if (e.ctrlKey || e.metaKey) ctx.design?.openPage?.(pageOf(link)!); } : undefined;
          const rich = b.panel === "light" || b.panel === "dark";
          const accent = b.accent || "var(--sf-accent)";
          const sizeClass = tall ? (ctx.compact ? "h-[420px]" : "h-[600px]") : ctx.compact ? "aspect-[4/3]" : ratio;
          const photo = b.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img data-sf-pic="" {...imgLoad} {...pictureProps(b.image, bannerSizes)} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" style={picStyle(b.pos)} />
          );
          const shell = `relative isolate overflow-hidden rounded-[var(--sf-r)] [container-type:inline-size] ${sizeClass}`;
          /* no picture (or he removed his): the default Bastah look, in the store's own color, whatever theme is on */
          const plain = ctx.data.color || "#ae72ff";
          /* it fades into the Lavender tint #dcc6ff (it was the pale orange #fbd9bf, before that mint); bannerSurface in footerColors.ts mirrors this */
          const bg = { background: b.image ? "#000" : `linear-gradient(135deg, ${plain}, color-mix(in srgb, ${plain} 60%, #dcc6ff))` };
          /* his own colors for the words, where they read on what the words sit on; one that vanishes there gives way to the usual color */
          const surface = bannerSurface(b, primary, ctx.data.color);
          /* the banner's own words color (the panel's, or white), where it reads there; else the page text's rule picks one */
          const words = bannerInk(b, primary, ctx.data.color);
          /* the store's accent as words on a frosted panel: kept where it reads on what the panel really shows, else the page text's rule */
          const accentWords = b.accent || !rich ? accent : accentFor(ctx, surface);
          const ownC = (c?: string) => (c && ownKept(c, surface) ? c : undefined);
          /* a filled button keeps white words unless they vanish on his button color */
          const onBtn = (c?: string) => (c && !readsOn("#ffffff", c) ? inkOnFill(ctx.config.theme, c) : "#ffffff");

          if (b.variant === "card") {
            /* A card of one color: the small line, the title and a dark button, with the picture in an arch or tilted. Its
               words (and lines) are the page's text color where that reads on the card, else the page text's rule picks
               one: the light words of a dark page never land on a pastel card. */
            const cardBg = b.bg || primary;
            const ink = stopsOf(cardBg).length ? inkFor(ctx, cardBg) : "var(--sf-text)";
            const dark = b.accent || ink;
            const shape = b.shape ?? "arch";
            const arrow = ctx.lang === "ar" ? "\u2190" : "\u2192";
            const pillStyle = { background: dark, color: b.accent ? onBtn(b.accent) : hex(ink) ? onColor(ink) : "#ffffff" };
            const pill = "mt-5 inline-flex w-fit items-center rounded-full px-5 py-2 text-sm font-bold transition hover:-translate-y-0.5";
            return (
              <div key={n} className={`relative flex items-center justify-between gap-4 overflow-hidden [container-type:inline-size] ${ctx.compact ? "min-h-[220px] p-5" : "min-h-[300px] p-8"}`} style={{ background: cardBg, color: ink, ...surfaceInk(ctx, cardBg), border: `2px solid ${ink}`, borderRadius: "var(--sf-r2)", gridColumn: cardMode && !ctx.compact && list.length % 2 === 1 && n === list.length - 1 ? "1 / -1" : undefined }}>
                {(() => {
                  const pics = [b.image, ...(b.images ?? [])].filter((x, k) => (k === 0 ? true : !!x));
                  /* Three or more pictures on a wide screen: some at the left end, the text in the middle, the rest at the right end */
                  const spread = pics.length >= 3 && !ctx.compact;
                  const many = pics.length > 1;
                  const tilts = [-6, 5, -4, 6];
                  const textBlock = (
                    <div className={`min-w-0 ${spread ? "text-center" : ""}`}>
                      {eyebrow && (
                        <p className={`flex items-center gap-2 font-extrabold ${spread ? "justify-center" : ""}`} style={{ color: ownC(b.eyebrowColor) || ink, fontSize: scaled(b.eyebrowSize ?? 24, ctx.compact), fontFamily: b.textFont && b.textFont !== "default" ? displayFamily[b.textFont] : undefined , ...tx(b.styles?.eyebrow) }}>
                          <Say>{eyebrow}</Say>
                        </p>
                      )}
                      {title && <h3 className="mt-1 font-extrabold leading-none" style={{ fontFamily: b.font && b.font !== "default" ? displayFamily[b.font] : "var(--sf-heading)", color: ownC(b.titleColor) || ink, fontSize: fitTitle(scaled(b.titleSize ?? 64, ctx.compact), 9, title), ...titleWrap, ...tx(b.styles?.title) }}><Say>{title}</Say></h3>}
                      {text && <p className="mt-2 leading-relaxed" style={{ color: ownC(b.textColor) || ink, fontSize: b.textSize ?? 15, fontFamily: b.textFont && b.textFont !== "default" ? displayFamily[b.textFont] : undefined , ...tx(b.styles?.text) }}><Say>{text}</Say></p>}
                      {button &&
                        (go ? (
                          <a {...linkProps(link, ctx, named)} className={pill} style={pillStyle}><Say>{button}</Say> {arrow}</a>
                        ) : (
                          <span className={pill} style={pillStyle} onClick={dgo}><Say>{button}</Say> {arrow}</span>
                        ))}
                    </div>
                  );
                  /* A group of pictures: they overlap a little and each one is tilted its own way (the first one keeps the card's shape) */
                  const group = (items: string[], from: number) => (
                    <div className="flex shrink-0 items-center" style={{ width: many ? undefined : ctx.compact ? "36%" : "min(38%, 14rem)" }}>
                      {items.map((src, j) => {
                        const k = from + j;
                        return (
                          <div
                            key={k}
                            className="shrink-0 overflow-hidden"
                            style={{
                              width: many ? (ctx.compact ? "5.5rem" : "11rem") : "100%",
                              aspectRatio: "3/4",
                              border: `2px solid ${ink}`,
                              borderRadius: k === 0 && shape === "arch" ? "999px 999px var(--sf-ri) var(--sf-ri)" : "var(--sf-ri)",
                              transform: k === 0 ? (shape === "tilt" || many ? `rotate(${tilts[0]}deg)` : undefined) : `rotate(${tilts[k % tilts.length]}deg)`,
                              marginInlineStart: j === 0 ? 0 : ctx.compact ? "-1.25rem" : "-2.25rem",
                              zIndex: k + 1,
                              background: src ? "#000" : "rgba(255,255,255,0.55)",
                            }}
                          >
                            {src && (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img {...imgLoad} {...pictureProps(src, PIC_SIZES.card)} alt="" className="h-full w-full object-cover" style={k === 0 ? picStyle(b.pos) : picFill(b.imagesPos?.[k - 1])} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                  if (spread) {
                    const left = Math.ceil(pics.length / 2);
                    return (
                      <div dir="ltr" className="flex w-full items-center justify-between gap-6">
                        {group(pics.slice(0, left), 0)}
                        <div dir={ctx.lang === "ar" ? "rtl" : "ltr"}>{textBlock}</div>
                        {group(pics.slice(left), left)}
                      </div>
                    );
                  }
                  return (
                    <>
                      {textBlock}
                      {group(pics, 0)}
                    </>
                  );
                })()}
              </div>
            );
          }

          if (rich) {
            /* The text sits on a frosted panel in a corner, so the product in the picture is never covered */
            const dark = b.panel === "dark";
            const family = displayFamily[b.font ?? "default"];
            const small = displayFamily[b.textFont ?? "default"];
            const customPanel = !!b.panelColor && /^#[0-9a-f]{6}$/i.test(b.panelColor);
            const panelStyle = { ...(customPanel ? { background: `color-mix(in srgb, ${b.panelColor} var(--sf-panelmix, 72%), transparent)` } : {}), color: words };
            const btn = `mt-5 inline-flex w-fit items-center rounded-[var(--sf-btn)] px-6 py-2.5 text-sm font-semibold transition hover:-translate-y-0.5 ${b.buttonStyle === "outline" ? "border" : "text-white"}`;
            /* an outline button in his color where it reads on the panel (else the panel's words color); a filled one keeps readable words */
            const accentHex = hex(b.accent) || hex(ctx.config.theme.accent || primary);
            const btnStyle = b.buttonStyle === "outline" ? (b.accent && !ownC(b.accent) ? { color: "inherit", borderColor: "currentColor" } : { color: accentWords, borderColor: accentWords }) : { background: accent, color: b.accent ? onBtn(b.accent) : accentHex ? onColor(accentHex) : "#ffffff" };
            return (
              <div key={n} className={shell} style={bg}>
                {photo}
                <div
                  data-sf-textpanel=""
                  className={`absolute max-w-[min(80%,24rem)] rounded-[22px] px-8 py-7 backdrop-blur-[8px] ${corner[b.position ?? "top-start"]} ${customPanel ? "" : dark ? "bg-[rgba(18,14,11,.55)]" : "bg-[rgba(255,245,248,.72)]"}`}
                  style={panelStyle}
                >
                  {eyebrow && <p className="text-xs tracking-wide" style={{ fontFamily: small, color: ownC(b.eyebrowColor) || (b.accent && !ownC(b.accent) ? "inherit" : accentWords), fontSize: b.textSize ? Math.round(b.textSize * 0.8) : b.textFont && b.textFont !== "default" ? 20 : undefined , ...tx(b.styles?.eyebrow) }}><Say>{eyebrow}</Say></p>}
                  {title && (
                    <h3 className="mt-1 leading-tight" style={{ fontFamily: family, fontWeight: 700, color: ownC(b.titleColor) || "inherit", fontSize: fitTitle(scaled(b.titleSize ?? 84, ctx.compact), 10, title), ...titleWrap, ...tx(b.styles?.title) }}>
                      <Say>{title}</Say>
                    </h3>
                  )}
                  {text && <p className="mt-2 leading-relaxed" style={{ fontFamily: small, color: ownC(b.textColor), fontSize: b.textSize ?? (b.textFont && b.textFont !== "default" ? 20 : 15) , ...tx(b.styles?.text) }}><Say>{text}</Say></p>}
                  {button &&
                    (go ? (
                      <a {...linkProps(link, ctx, named)} className={btn} style={btnStyle}>
                        <Say>{button}</Say>
                      </a>
                    ) : (
                      <span className={btn} style={btnStyle} onClick={dgo}>
                        <Say>{button}</Say>
                      </span>
                    ))}
                </div>
              </div>
            );
          }

          /* "center": the words sit in the middle of the picture, on an even dark fade, with the small line above the title and
             the button in the banner's own color (white when none is set); its corners follow the store's corner setting */
          const middle = b.position === "center";
          const own = middle && !!b.accent;
          /* a white button takes the store's own button color when he set one (ownButton); every corner follows the buttons' shape */
          const ob = own ? null : ownButton(ctx);
          const plainBtn = `mt-4 inline-flex w-fit items-center gap-2 px-5 py-2.5 text-sm font-extrabold shadow-lg ${own && b.buttonStyle === "outline" ? "border-2" : own || ob ? "" : "bg-white text-royal"}`;
          const plainBtnStyle: React.CSSProperties | undefined = !own ? { borderRadius: "var(--sf-btn)", ...(ob ?? {}) } : b.buttonStyle === "outline" ? (ownC(b.accent) ? { borderRadius: "var(--sf-btn)", borderColor: b.accent, color: b.accent } : { borderRadius: "var(--sf-btn)", borderColor: "currentColor" }) : { borderRadius: "var(--sf-btn)", background: b.accent, color: inkOnFill(ctx.config.theme, b.accent!) };
          return (
            <div key={n} className={shell} style={bg}>
              {photo}
              <span aria-hidden className={`absolute inset-0 -z-10 ${middle ? "bg-black/40" : "bg-gradient-to-t from-black/65 via-black/15 to-transparent"}`} />
              <div data-sf-mid={middle ? "" : undefined} className={`flex h-full flex-col p-6 ${middle ? "items-center justify-center text-center" : "justify-end"}`} style={{ color: words }}>
                {/* the small line above the title, in every text place (it showed only in the middle before) */}
                {eyebrow && <p className={`mb-2 font-bold drop-shadow ${/[؀-ۿ]/.test(eyebrow) ? "" : "uppercase tracking-[0.18em]"}`} style={{ color: ownC(b.eyebrowColor) || "inherit", fontSize: b.eyebrowSize ? scaled(b.eyebrowSize, ctx.compact) : 13, fontFamily: b.textFont && b.textFont !== "default" ? displayFamily[b.textFont] : undefined, ...tx(b.styles?.eyebrow) }}><Say>{eyebrow}</Say></p>}
                {title && <h3 className="font-extrabold leading-tight drop-shadow" style={{ fontFamily: displayFamily[b.font ?? "default"], color: ownC(b.titleColor) || "inherit", fontSize: fitTitle(scaled(b.titleSize ?? 84, ctx.compact), 13, title), ...titleWrap, ...tx(b.styles?.title) }}><Say>{title}</Say></h3>}
                {/* his text color, size, font and look as the panel sets them (they were left out here: the box said one color, the
                    banner showed white) */}
                {text && <p className={`mt-1.5 max-w-[85%] leading-relaxed ${b.textSize ? "" : "text-sm"} ${ownC(b.textColor) ? "" : "opacity-90"} ${middle ? "drop-shadow" : ""}`} style={{ color: ownC(b.textColor), fontSize: b.textSize, fontFamily: b.textFont && b.textFont !== "default" ? displayFamily[b.textFont] : undefined, ...tx(b.styles?.text) }}><Say>{text}</Say></p>}
                {button &&
                  (go ? (
                    <a {...linkProps(link, ctx, named)} className={`${plainBtn} transition hover:-translate-y-0.5`} style={plainBtnStyle}>
                      <Say>{button}</Say>
                      {icons.arrow}
                    </a>
                  ) : (
                    <span className={plainBtn} style={plainBtnStyle} onClick={dgo}>
                      <Say>{button}</Say>
                      {icons.arrow}
                    </span>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Slides({ s, ctx }: { s: Extract<SectionConfig, { type: "slides" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const list = (s.slides ?? []).filter((x) => x.image);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const idx = list.length ? i % list.length : 0;
  const seconds = Math.max(2, s.seconds || 5);
  const run = (s.autoplay ?? true) && list.length > 1;
  useEffect(() => {
    if (!run || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => {
      if (!document.hidden) setI((v) => v + 1);
    }, seconds * 1000);
    return () => clearInterval(t);
  }, [run, paused, seconds, list.length, i]);
  const go = (dir: 1 | -1) => setI((v) => (v % list.length + dir + list.length) % list.length);

  if (!list.length) {
    /* Only the merchant, in the designer, sees where the pictures will go */
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <div className="grid aspect-[3/1] place-items-center rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
          {ctx.lang === "ar" ? "صور متحركة: أضف صورك أو ملفات GIF من القائمة الجانبية" : "Animated pictures: add your pictures or GIFs from the side panel"}
        </div>
      </section>
    );
  }

  /* a picture's own words (title, a line, a button), in the visitor's language only; a button needs somewhere to lead */
  const wordsOf = (x: (typeof list)[number]) => {
    const title = inLang(x.title, ctx.lang).trim();
    const text = inLang(x.text, ctx.lang).trim();
    const button = x.link?.trim() ? inLang(x.button, ctx.lang).trim() : "";
    return title || text || button ? { title, text, button } : null;
  };
  const worded = list.some((x) => wordsOf(x));
  /* on a phone a wide strip has no room for words: it grows taller when a picture has some */
  const ratio = ctx.compact ? (worded ? "aspect-[4/3]" : "aspect-[16/9]") : s.ratio === "standard" ? "aspect-[2/1]" : "aspect-[3/1]";
  const arrow = "absolute top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-fg shadow-md backdrop-blur transition hover:scale-105 hover:bg-white";
  return (
    <section className={section(ctx.compact)}>
      <div className={`relative isolate overflow-hidden rounded-[var(--sf-r)] bg-black/5 ${ratio}`} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
        {list.map((x, n) => {
          const img = (
            // eslint-disable-next-line @next/next/no-img-element
            <img {...imgLoad} {...pictureProps(x.image, PIC_SIZES.full)} alt="" className="h-full w-full object-cover" style={picFill(x.pos)} />
          );
          const w = wordsOf(x);
          /* with a button, the button leads (the picture itself is not a second link) */
          const whole = x.link && !ctx.design && !w?.button;
          return (
            <div key={n} className="absolute inset-0 transition-opacity duration-700" style={{ opacity: n === idx ? 1 : 0, pointerEvents: n === idx ? undefined : "none" }} aria-hidden={n !== idx}>
              {whole ? (
                <a {...linkProps(x.link, ctx)} className="block h-full w-full" tabIndex={n === idx ? 0 : -1}>
                  {img}
                </a>
              ) : (
                img
              )}
              {w && (
                <>
                  {/* a soft dark fade under the words so they read on any picture */}
                  <span aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
                  <div data-sf-slidewords="" className={`pointer-events-none absolute inset-x-0 bottom-0 text-white ${ctx.compact ? "px-5 pb-9" : "max-w-xl px-14 pb-12"}`}>
                    {w.title && <h3 dir="auto" className={`font-extrabold leading-tight ${ctx.compact ? "text-xl" : "text-3xl"}`} style={{ fontFamily: "var(--sf-heading)" }}><Say>{w.title}</Say></h3>}
                    {w.text && <p dir="auto" className={`mt-2 leading-relaxed opacity-90 ${ctx.compact ? "text-sm" : "text-base"}`}><Say>{w.text}</Say></p>}
                    {w.button && (
                      x.link && !ctx.design ? (
                        <a {...linkProps(x.link, ctx)} tabIndex={n === idx ? 0 : -1} className="pointer-events-auto mt-4 inline-flex min-h-[44px] items-center gap-2 bg-white px-6 py-2.5 text-sm font-extrabold text-black transition hover:-translate-y-0.5" style={{ borderRadius: "var(--sf-pill)" }}><Say>{w.button}</Say>{icons.arrow}</a>
                      ) : (
                        <span className="pointer-events-auto mt-4 inline-flex min-h-[44px] items-center gap-2 bg-white px-6 py-2.5 text-sm font-extrabold text-black" style={{ borderRadius: "var(--sf-pill)" }} onClick={designOpen(x.link, ctx)}><Say>{w.button}</Say>{icons.arrow}</span>
                      )
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
        {list.length > 1 && (
          <>
            {([-1, 1] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  go(dir);
                }}
                aria-label={dir === -1 ? (ctx.lang === "ar" ? "السابق" : "Previous") : ctx.lang === "ar" ? "التالي" : "Next"}
                data-sf-slidearrow=""
                className={`${arrow} ${dir === -1 ? "start-3" : "end-3"}`}
              >
                <span className={dir === -1 ? "rotate-180" : ""}>{icons.arrow}</span>
              </button>
            ))}
            <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center gap-1.5">
              {list.map((_, n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n + 1} / ${list.length}`}
                  aria-current={n === idx}
                  onClick={(e) => {
                    e.stopPropagation();
                    setI(n);
                  }}
                  className={`h-2 rounded-full bg-white shadow transition-all ${n === idx ? "w-6 opacity-95" : "w-2 opacity-60"}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

/* Example reviews, shown only while styling the store in the designer or the demo store. Never saved. One set per language, so the page never mixes them. */
const exampleReviews: Record<Lang, { name: string; text: string; stars: 1 | 2 | 3 | 4 | 5 }[]> = {
  ar: [
    { name: "خالد ع.", text: "توصيل سريع والجودة تمامًا كما في الوصف.", stars: 5 },
    { name: "ندى ح.", text: "تجربة شراء سهلة، والمنتج وصل مغلّفًا بعناية.", stars: 5 },
    { name: "عمر س.", text: "أسعار جيدة وخدمة لطيفة. سأطلب مرة أخرى.", stars: 4 },
  ],
  en: [
    { name: "Khaled A.", text: "Fast delivery and the quality is exactly as described.", stars: 5 },
    { name: "Nada H.", text: "An easy order, and the product arrived carefully wrapped.", stars: 5 },
    { name: "Omar S.", text: "Good prices and friendly service. I will order again.", stars: 4 },
  ],
};

/** One review at a time in the middle: a big pale quote mark, the words, and round initials to change it (reviews.look). */
function QuoteReviews({ shown, title, ctx }: { shown: { name: string; text: string; stars: number; city?: string }[]; title: string; ctx: Ctx }) {
  const [i, setI] = useState(0);
  const at = Math.min(i, shown.length - 1), r = shown[at];
  return (
    <section className={section(ctx.compact)}>
      {title.trim() && <Heading title={title} ctx={ctx} />}
      <figure className="mx-auto flex max-w-3xl flex-col items-center text-center">
        <svg aria-hidden viewBox="0 0 32 32" className="h-20 w-20 fill-current opacity-15" style={{ color: "var(--sf-primarytext, var(--sf-primary))" }}>
          <path d="M10 8C6 9.500 4 13 4 17v7h9v-9H8c0-3 1.500-5 4-6L10 8Zm14 0c-4 1.500-6 5-6 9v7h9v-9h-5c0-3 1.500-5 4-6L24 8Z" />
        </svg>
        <blockquote aria-live="polite" className="mt-4 leading-relaxed" style={{ fontSize: ctx.compact ? 19 : 24 }}><Say>{r.text}</Say></blockquote>
        <p className="mt-4 text-[18px] tracking-[0.2em]" role="img" aria-label={`${r.stars} / 5`} style={{ color: "#f5b301" }}>{"★".repeat(r.stars)}<span aria-hidden style={{ color: "#e5e7eb" }}>{"★".repeat(5 - r.stars)}</span></p>
        <figcaption className="mt-2 text-base font-bold"><Say>{r.name}</Say>{r.city && <span className="ms-2 font-normal opacity-65"><Say>{r.city}</Say></span>}</figcaption>
      </figure>
      {shown.length > 1 && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {shown.slice(0, 7).map((x, n) => (
            <button key={n} type="button" aria-label={x.name} aria-current={n === at} onClick={(e) => { e.stopPropagation(); setI(n); }} className={`grid h-12 w-12 place-items-center rounded-full text-base font-extrabold transition ${n === at ? "scale-125 ring-2 ring-[var(--sf-primary)]" : "opacity-60 hover:opacity-100"}`} style={onTint(ctx, 14)}>
              {initialOf(x.name) || "?"}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function Reviews({ s, ctx }: { s: Extract<SectionConfig, { type: "reviews" }>["settings"]; ctx: Ctx }) {
  /* his customers' real ratings (the ones they allowed on the store: first name and city only; the store's data, the same
     ones its empty check reads: emptyForCustomers), or the reviews he typed */
  const ratings = ctx.data.ratings ?? [];
  const real = showsRatings(s);
  const items: { name: string; text: string; stars: 1 | 2 | 3 | 4 | 5; city?: string }[] = real
    ? ratings.map((r) => ({ name: r.name, text: r.text, stars: r.stars, city: r.city ? cityIn(r.city, KNOWN_CITIES, ctx.lang) : "" }))
    : (s.items ?? []).filter((r) => r.text.trim());
  const shown: typeof items = items.length ? items : ctx.data.isDemo ? exampleReviews[ctx.lang] : [];
  const rail = useRef<HTMLDivElement>(null);
  if (!shown.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} />
        <DesignEmpty
          ctx={ctx}
          quote
          hint={real
            ? ctx.lang === "ar" ? "لا تقييمات لعرضها بعد. تظهر هنا حين يقيّم عملاؤك طلبًا وصلهم ويسمحون بعرض تقييمهم" : "No ratings to show yet. They show here once your customers rate a delivered order and allow it"
            : ctx.lang === "ar" ? "أضف آراء عملائك من إعدادات هذا القسم" : "Add your customers' reviews in this section's settings"}
        />
      </section>
    );
  }
  if (s.look === "quote") return <QuoteReviews shown={shown} title={inLang(s.title, ctx.lang)} ctx={ctx} />;
  const slide = (dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    /* In right-to-left pages scrolling goes the other way */
    el.scrollBy({ left: dir * (ctx.lang === "ar" ? -1 : 1) * el.clientWidth * 0.8, behavior: "smooth" });
  };
  /* a white button: its arrow is dark, whatever the page's text color */
  const arrow = "grid h-10 w-10 place-items-center rounded-full bg-white text-fg shadow-md ring-1 ring-black/[0.06] transition hover:scale-105";
  return (
    <section className={section(ctx.compact)}>
      <Heading
        title={inLang(s.title, ctx.lang)}
        ctx={ctx}
        right={shown.length > (ctx.compact || ctx.config.theme.fx?.includes("hattaf") /* one review at a time */ ? 1 : 3) && (
          <div className="flex gap-2">
            <button type="button" onClick={() => slide(-1)} aria-label={ctx.lang === "ar" ? "السابق" : "Previous"} className={arrow}>
              <span className="rotate-180">{icons.arrow}</span>
            </button>
            <button type="button" onClick={() => slide(1)} aria-label={ctx.lang === "ar" ? "التالي" : "Next"} className={arrow}>
              <span>{icons.arrow}</span>
            </button>
          </div>
        )}
      />
      <div ref={rail} className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {shown.map((r, i) => (
          <figure key={i} dir={/[؀-ۿ]/.test(r.text) ? "rtl" : "ltr"} className={`relative shrink-0 snap-start ${card} p-6 ${ctx.compact ? "w-[85%]" : "w-[calc((100%-2rem)/3)]"}`} style={surfaceInk(ctx, "#ffffff")}>
            <svg aria-hidden viewBox="0 0 32 32" className="h-9 w-9 fill-current opacity-30" style={{ color: "var(--sf-primarytext, var(--sf-primary))" }}>
              <path d="M10 8C6 9.500 4 13 4 17v7h9v-9H8c0-3 1.500-5 4-6L10 8Zm14 0c-4 1.500-6 5-6 9v7h9v-9h-5c0-3 1.500-5 4-6L24 8Z" />
            </svg>
            <blockquote className="mt-3 text-sm leading-relaxed text-sf-text/80"><Say>{r.text}</Say></blockquote>
            <div className="mt-4 flex gap-0.5" aria-label={`${r.stars} / 5`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <svg key={n} viewBox="0 0 24 24" className="h-4 w-4" fill={n <= r.stars ? "#f5b301" : "#e5e7eb"} aria-hidden>
                  <path d="m12 3 2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8L12 3Z" />
                </svg>
              ))}
            </div>
            <figcaption className="mt-3 flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-full text-sm font-extrabold" style={onTint(ctx, 14)}>
                {initialOf(r.name) || "?"}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold"><Say>{r.name}</Say></span>
                {r.city && <span className="block text-xs opacity-65"><Say>{r.city}</Say></span>}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/** A free-text block: a title and a few paragraphs the merchant writes himself. */
function TextBlock({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "text" }>["settings"]; ctx: Ctx }) {
  const title = inLang(s.title, ctx.lang);
  const body = inLang(s.body, ctx.lang);
  /* with no words at all the store skips it; the designer keeps both places, each with its faint hint, so it can still be clicked */
  const empty = !title?.trim() && !body?.trim();
  if (empty && !s.image?.trim() && !ctx.design) return null;
  const center = s.align === "center";
  /* a size or color the merchant chose for one part (otherwise the look's own) */
  const sz = (k: "title" | "body" | "eyebrow" | "button", def: number) => (s.sizes?.[k] ? scaled(s.sizes[k]!, ctx.compact) : def);
  const col = (k: "title" | "body" | "eyebrow" | "button") => s.colors?.[k] || undefined;
  /* The statement: a small Latin line, a big title, a line of text, a button and a row of short promises, all in the middle */
  if (s.style === "statement") {
    const pick = (b?: { en: string; ar: string }) => inLang(b, ctx.lang);
    const eyebrow = pick(s.eyebrow);
    /* words with nowhere to go: no button (customers and the preview alike; the designer says so on the button) */
    const button = s.link?.trim() ? pick(s.button) : "";
    const trust = (s.trust ?? []).map(pick).filter(Boolean);
    /* square, as this look draws them, until he picks a shape for the buttons */
    const btn = `inline-flex min-h-[44px] items-center px-9 py-4 text-[15px] font-bold transition hover:opacity-90 ${ctx.config.theme.buttonShape ? "rounded-[var(--sf-btn)]" : ""}`;
    const btnStyle = { background: "var(--sf-primary)", color: col("button") || "var(--sf-on)", fontSize: s.sizes?.button || undefined };
    return (
      <section className={ctx.compact ? "px-4 pt-16" : "px-8 pt-28"}>
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-[22px] text-center">
          {eyebrow && <Pick ctx={ctx} id={id} field="eyebrow"><p dir="auto" style={{ ...latinItalic, fontSize: sz("eyebrow", 22), color: col("eyebrow") || "var(--sf-accent)" , ...tx(s.styles?.eyebrow) }}><Say>{eyebrow}</Say></p></Pick>}
          {(title || empty) && <Pick ctx={ctx} id={id} field="title" block><h2 data-sf-big="" className="font-semibold leading-tight text-[var(--sf-title)]" style={{ fontFamily: "var(--sf-heading)", fontSize: sz("title", ctx.compact ? 34 : 56), color: col("title") , ...tx(s.styles?.title) }}><PicWords text={title ?? ""} ctx={ctx} /></h2></Pick>}
          {(body || empty) && <Pick ctx={ctx} id={id} field="body" block><p data-sub className="mx-auto max-w-[560px] text-lg font-light leading-[2] text-sf-text/80" style={{ fontSize: s.sizes?.body || undefined, color: col("body") , ...tx(s.styles?.body) }}><Say>{body}</Say></p></Pick>}
          {button && (
            <Pick ctx={ctx} id={id} field="button">
              {s.link?.trim() && !ctx.design ? <a {...linkProps(s.link, ctx)} className={btn} style={btnStyle}><Say>{button}</Say></a> : <span className={btn} style={btnStyle} onClick={designOpen(s.link, ctx)}><Say>{button}</Say></span>}
            </Pick>
          )}
          {trust.length > 0 && (
            <Pick ctx={ctx} id={id} field="trust">
              <ul className={`mt-2 flex flex-wrap items-center justify-center text-sm ${ctx.compact ? "gap-x-4 gap-y-2" : "gap-x-12 gap-y-3"}`} style={{ color: "var(--sf-accenttext, var(--sf-accent))" }}>
                {trust.map((x, i) => (
                  <Fragment key={i}>
                    {i > 0 && <li aria-hidden className="text-[10px] text-[var(--sf-primarytext,var(--sf-primary))]">◆</li>}
                    <li><Say>{x}</Say></li>
                  </Fragment>
                ))}
              </ul>
            </Pick>
          )}
        </div>
      </section>
    );
  }
  /* each text is aligned by its own buttons; a block saved with the old block-wide "center" keeps it for texts with none of their own */
  const own = (k: "title" | "body"): TextStyle => ({ ...s.styles?.[k], align: s.styles?.[k]?.align ?? (center ? "center" : undefined) });
  const aligns = [own("title").align, own("body").align];
  /* the column of text sits where its texts point: in the middle, at the far side, or (as usual) at the start */
  const rtl = ctx.lang === "ar";
  const far = rtl ? "left" : "right";
  /* «عرض النص» "Full": across the whole block; else (as before) a narrow column of about 42rem */
  const narrow = s.width === "full" ? "" : "max-w-2xl";
  const box = aligns.includes("center") ? `mx-auto ${narrow}` : aligns.includes(far) ? `ms-auto ${narrow}` : narrow;
  /* «صورة بجانب النص»: a picture on one side and the words with their button on the other; on a phone the picture sits on top */
  const pic = s.image?.trim() ? s.image : "";
  /* Majlis, Masar and Layan: the small line above the title (the designer has its field for them) */
  const storyFx = !!ctx.config.theme.fx?.some((x) => x === "majlis" || x === "masar" || x === "layan");
  const ownEyebrow = storyFx ? inLang(s.eyebrow, ctx.lang).trim() : "";
  /* the button shows only when it has words and somewhere to lead (the designer says so on the button) */
  const button = s.link?.trim() ? inLang(s.button, ctx.lang).trim() : "";
  const btn = "mt-6 inline-flex min-h-[44px] items-center gap-2 px-7 py-3 text-[15px] font-bold transition hover:opacity-90";
  const btnStyle = { background: "var(--sf-primary)", color: col("button") || "var(--sf-on)", fontSize: s.sizes?.button || undefined, borderRadius: ctx.config.theme.buttonShape === "slight" ? "var(--sf-btn)" : "var(--sf-pill)" };
  return (
    <section className={section(ctx.compact)}>
      <div
        className={`rounded-[var(--sf-r)] ${s.tint ? "px-6 py-9 sm:px-12" : ""} ${pic ? `grid items-center ${ctx.compact ? "gap-6" : "grid-cols-2 gap-12"}` : ""}`}
        style={s.tint ? { background: "color-mix(in srgb, var(--sf-primary) 8%, var(--sf-bg))" } : undefined}
      >
        {pic && (
          /* the picture's side is on the place itself too: in the designer that is what stands in the row (Pick) */
          <Pick ctx={ctx} id={id} field="image" block className={!ctx.compact && s.imageSide === "end" ? "order-last" : ""}>
            <div className={`relative aspect-[4/3] overflow-hidden rounded-[var(--sf-r)] ${!ctx.compact && s.imageSide === "end" ? "order-last" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img {...pictureProps(pic, PIC_SIZES.half)} alt="" loading="lazy" className="h-full w-full object-cover" style={picFill(s.imagePos)} />
            </div>
          </Pick>
        )}
        <div data-sf-storywords={storyFx ? "" : undefined} className={pic ? "" : box}>
          {ownEyebrow && <Pick ctx={ctx} id={id} field="eyebrow" block><p data-sf-eyebrow="" className="mb-2" style={{ fontSize: sz("eyebrow", 16), color: col("eyebrow"), ...tx(s.styles?.eyebrow) }}><Say>{ownEyebrow}</Say></p></Pick>}
          {(title || empty) && (
            <Pick ctx={ctx} id={id} field="title" block>
              <h2 className={`font-extrabold tracking-tight text-[var(--sf-title)] ${ctx.compact ? "text-xl" : "text-2xl"}`} style={{ fontSize: s.sizes?.title ? sz("title", 24) : undefined, /* a size he chose keeps lines apart by that size (the class's fixed line height let a big title run over the text under it) */ lineHeight: s.sizes?.title ? 1.2 : undefined, color: col("title") , ...tx(own("title")) }}>{aligns.includes("center") && !pic && !body && (title ?? "").trim().split(/\s+/).length > 5 ? <PicWords text={title ?? ""} ctx={ctx} /> : <Say>{title}</Say>}</h2>
            </Pick>
          )}
          {(body || empty) && (
            <Pick ctx={ctx} id={id} field="body" block>
              <div data-sub className={`${title ? "mt-3" : ""} space-y-3 text-[15px] leading-relaxed text-sf-text/75`} style={{ fontSize: s.sizes?.body || undefined, color: col("body") , ...tx(own("body")) }}>
                {body.split("\n").filter((l) => l.trim()).map((l, i) => (
                  /* Anaqa: what he writes after a tick stands beside a round tick sign */
                  <p key={i}>{l.trim().startsWith("✓") && ctx.config.theme.fx?.includes("anaqa") ? l.split("✓").filter((x) => x.trim()).map((x, n) => <span key={n} data-sf-tick="">{x.trim()}</span>) : l}</p>
                ))}
              </div>
            </Pick>
          )}
          {/* Wishah: a wide search bar under the words, which opens the store's own search in the header */}
          {id === "model" && ctx.config.theme.fx?.includes("wishah") && (
            <button type="button" data-sf-modelsearch="" onClick={() => { if (ctx.design) return; const bar = document.querySelector<HTMLInputElement>('header[data-spot="header"] input[role="combobox"]'); if (bar) bar.focus(); else document.querySelector<HTMLElement>('header[data-spot="header"] [data-search-zone] button')?.click(); }}>
              <span>{ctx.config.texts.search?.[ctx.lang]?.trim() || (ctx.lang === "ar" ? "ابحث في المتجر" : "Search the store")}</span>
              <span aria-hidden>{icons.search}</span>
            </button>
          )}
          {button && (
            <div style={{ textAlign: own("body").align ?? undefined }}>
              <Pick ctx={ctx} id={id} field="button">
                {!ctx.design ? <a data-sf-button="" {...linkProps(s.link!, ctx)} className={btn} style={btnStyle}><Say>{button}</Say></a> : <span data-sf-button="" className={btn} style={btnStyle} onClick={designOpen(s.link, ctx)}><Say>{button}</Say></span>}
              </Pick>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Featured({ s, ctx }: { s: Extract<SectionConfig, { type: "featured" }>["settings"]; ctx: Ctx }) {
  /* "view all": every product of the section, not only the count he set (it goes once they all show) */
  const [all, setAll] = useState(false);
  const items = featuredItems(s, ctx.data, all);
  const more = all ? false : featuredItems(s, ctx.data, true).length > items.length;
  if (!items.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} moreHole />
        <DesignEmpty ctx={ctx} add hint={s.source === "pinned" ? (ctx.lang === "ar" ? "ثبّت منتجاتك من صفحة المنتجات لتظهر هنا" : "Pin products on the Products page to show them here") : s.source === "picked" ? (ctx.lang === "ar" ? "اختر منتجات هذا القسم من إعداداته" : "Pick products for this section in its settings") : ctx.lang === "ar" ? "اختر منتجات هذا القسم من إعداداته، أو ثبّت منتجاتك من صفحة المنتجات" : "Pick products in this section's settings, or pin products on the Products page"} />
      </section>
    );
  }
  if (ctx.config.theme.fx?.includes("masar")) return <HeadRow title={inLang(s.title, ctx.lang)} look={s} columns={4} ctx={ctx} items={items} more={more || !!ctx.design} onMore={() => setAll(true)} />;
  return (
    <section className={section(ctx.compact)}>
      <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} more={more || !!ctx.design} onMore={() => setAll(true)} />
      <Grid items={items} ctx={ctx} columns={4} look={s} />
    </section>
  );
}

/* the Deals block's box: the store color, 8% over the page (as its style draws it) */
const dealsBox = (ctx: Ctx): string | undefined => {
  const bg = hex(ctx.config.theme.background), primary = hex(ctx.config.theme.primary || ctx.data.color);
  return bg && primary ? mix(primary, bg, 0.08) : undefined;
};

function Discounts({ s, ctx }: { s: Extract<SectionConfig, { type: "discounts" }>["settings"]; ctx: Ctx }) {
  /* "view all": every discounted product, not only the count he set (it goes once they all show) */
  const [all, setAll] = useState(false);
  const items = discountItems(s, ctx.data, all);
  const more = all ? false : discountItems(s, ctx.data, true).length > items.length;
  if (!items.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} moreHole />
        <DesignEmpty ctx={ctx} add hint={ctx.lang === "ar" ? "المنتجات التي لها سعر مخفّض تظهر هنا" : "Products with a discounted price show here"} />
      </section>
    );
  }
  return (
    <section className={section(ctx.compact)}>
      <div data-sf-offers="" className="rounded-[var(--sf-r)] p-5" style={{ background: "color-mix(in srgb, var(--sf-primary) 8%, var(--sf-bg))" }}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} more={more || !!ctx.design} onMore={() => setAll(true)} />
        <CardBehind.Provider value={dealsBox(ctx)}>
          <Grid items={items} ctx={ctx} columns={4} look={s} />
        </CardBehind.Provider>
      </div>
    </section>
  );
}

/** A small product row: picture, name and price, the whole of it leading to the product */
function MiniRow({ p, ctx }: { p: StoreProduct; ctx: Ctx }) {
  const pl = priceLang(ctx.config.theme.prices, ctx.lang);
  const href = !ctx.design && ctx.openProduct && p.id > 0 ? ctx.hrefs?.product(p.id) : undefined;
  const body = (
    <>
      <span className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-[8px]"><ProductImage p={p} className="h-full w-full" sizes="72px" /></span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-base font-semibold leading-snug">{p.name}</span>
        {priceOf(p) > 0 && <span className="mt-1 flex items-baseline gap-2"><bdi dir="ltr" className="font-bold tabular-nums text-[var(--sf-primarytext,var(--sf-primary))]">{moneyIn(priceOf(p), pl)} {currency(pl)}</bdi><OldPrice p={p} ctx={ctx} size={13} on="#ffffff" /></span>}
      </span>
    </>
  );
  const cls = "flex w-full items-center gap-4 rounded-[10px] bg-white p-3 text-start shadow-sm transition hover:shadow-md";
  return href ? <a href={href} onClick={(e) => inPlace(e, () => ctx.openProduct?.(p.id), true)} className={cls} style={surfaceInk(ctx, "#ffffff")}>{body}</a> : <button type="button" onClick={() => !ctx.design && ctx.openProduct?.(p.id)} className={cls} style={surfaceInk(ctx, "#ffffff")}>{body}</button>;
}

/** One of the lists set side by side (products.arrange "lists"): its name, two arrows and three small rows at a time */
function MiniList({ label, items, ctx }: { label: string; items: StoreProduct[]; ctx: Ctx }) {
  const [page, setPage] = useState(0);
  const pages = Math.ceil(items.length / 3), at = Math.min(page, pages - 1);
  const arrow = "grid h-10 w-10 place-items-center rounded-full border border-[var(--sf-primary)] text-[var(--sf-primarytext,var(--sf-primary))] transition disabled:opacity-35";
  return (
    <div className="min-w-0">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-[var(--sf-title)]"><Say>{label}</Say></h3>
        {pages > 1 && (
          <div className="flex gap-2">
            <button type="button" disabled={at === 0} onClick={(e) => { e.stopPropagation(); setPage(at - 1); }} aria-label={ctx.lang === "ar" ? "السابق" : "Previous"} className={arrow}><span className="rotate-180">{icons.arrow}</span></button>
            <button type="button" disabled={at >= pages - 1} onClick={(e) => { e.stopPropagation(); setPage(at + 1); }} aria-label={ctx.lang === "ar" ? "التالي" : "Next"} className={arrow}><span>{icons.arrow}</span></button>
          </div>
        )}
      </div>
      <div className="grid gap-3">{items.slice(at * 3, at * 3 + 3).map((p) => <MiniRow key={p.id} p={p} ctx={ctx} />)}</div>
    </div>
  );
}

function Products({ s, ctx }: { s: Extract<SectionConfig, { type: "products" }>["settings"]; ctx: Ctx }) {
  const c = copy[ctx.lang];
  /* the row of category buttons above the grid was taken out (showFilters is still kept in saved designs, unused) */
  /* Which products it holds: the ones he picked (in his order), the ones in his chosen categories, or all.
     A choice that matches nothing (a category emptied, every picked product deleted) shows all his products:
     this grid is where the store's links lead, so it never goes empty. A search shows its own results in place of the
     home page (SearchResults), so this grid never changes with it. */
  /* «تبويبات» / "Tabs": more lists of the same block, each with its own name and products; the visitor switches between them.
     Only the lists named in the visitor's language become tabs, and only when there are two or more (one alone: no tab row) */
  const [tabAt, setTabAt] = useState(0);
  const lists = [{ label: s.tabName, source: s.source, categories: s.categories, productIds: s.productIds }, ...(s.tabs ?? [])];
  const named = lists.filter((x) => inLang(x.label, ctx.lang).trim());
  const tabbed = named.length >= 2;
  const cur = tabbed ? named[Math.min(tabAt, named.length - 1)] : lists[0];
  const cats = (cur.categories ?? []).filter((x) => x.trim());
  /* the one rule (categories.ts chosenProducts) the categories window's delete warning reads too */
  const chosen = chosenProducts(cur, ctx.data.products, ctx.data.catList);
  /* "categories" with none left (his categories window deleted the last one, which it warned of first, or none picked
     yet) is still his choice: the designer says customers see all the products, never silently */
  const narrowed = cur.source === "picked" || cur.source === "categories";
  const all = chosen?.length ? chosen : ctx.data.products;
  /* He chose how many products the section holds; they sit in one row that slides when there are more than fit */
  /* Masar and Hattaf: "view all" beside the title shows every product of the list in place */
  const [open, setOpen] = useState(false);
  const canOpen = !!s.limit && all.length > s.limit && !!ctx.config.theme.fx?.some((x) => x === "masar" || x === "hattaf" || x === "mawja" || x === "bayti" || x === "souq" || x === "zayy");
  const items =s.limit && !(canOpen && open) ? all.slice(0, s.limit) : all;
  const cols = rowCols(ctx, s, s.columns);
  const railCtl = useRail(items.length, cols, ctx, !!s.edge);
  /* in the designer only: why the grid shows something else than his choice */
  const note = !ctx.design || !narrowed || !ctx.data.products.length ? "" : ctx.data.isDemo
    ? (ctx.lang === "ar" ? "تظهر منتجات تجريبية الآن، واختيارك للمنتجات ينطبق على منتجاتك الحقيقية." : "Sample products are showing now. Your choice of products applies to your real products.")
    : cur.source === "categories" && !cats.length
      ? (ctx.lang === "ar" ? "لا تصنيف مختار هنا، فيرى العملاء كل منتجاتك. اختر تصنيفًا من إعدادات هذا القسم." : "No category is chosen here, so customers see all your products. Choose one in this section's settings.")
    : !chosen?.length
      ? (ctx.lang === "ar" ? "لا يطابق اختيارك أي منتج، فيرى العملاء كل منتجاتك. غيّر الاختيار من إعدادات هذا القسم." : "Your choice matches no product, so customers see all your products. Change it in this section's settings.")
      : "";

  /* its named lists side by side; a list with no products of its own shows the store's products, as a tab does */
  if (s.arrange === "lists" && tabbed && ctx.data.products.length)
    return (
      <section className={section(ctx.compact)}>
        <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} />
        <div className={ctx.compact ? "grid gap-10" : "grid gap-8"} style={ctx.compact ? undefined : { gridTemplateColumns: `repeat(${Math.min(named.length, 3)}, minmax(0, 1fr))` }}>
          {named.slice(0, 3).map((x, n) => {
            const mine = chosenProducts(x, ctx.data.products, ctx.data.catList);
            return <MiniList key={n} label={inLang(x.label, ctx.lang)} items={(mine?.length ? mine : ctx.data.products).slice(0, s.limit || 9)} ctx={ctx} />;
          })}
        </div>
      </section>
    );

  return (
    <section className={section(ctx.compact)}>
      <Heading title={inLang(s.title, ctx.lang)} ctx={ctx} more={canOpen && (!open || !!ctx.design)} onMore={canOpen ? () => setOpen(true) : undefined} right={items.length > cols && s.arrange !== "rows" ? railCtl.arrows : null} />
      {tabbed && (
        <div role="tablist" data-sf-tabs="" className={`-mt-1 mb-5 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${ctx.compact ? "" : "flex-wrap"}`}>
          {named.map((x, n) => {
            const on = n === Math.min(tabAt, named.length - 1);
            return (
              <button
                key={n}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={(e) => {
                  e.stopPropagation();
                  setTabAt(n);
                }}
                className="min-h-[40px] shrink-0 whitespace-nowrap border-2 px-5 text-sm font-bold transition"
                style={{ borderRadius: "var(--sf-pill)", borderColor: on ? "var(--sf-primary)" : "color-mix(in srgb, var(--sf-text) 18%, transparent)", background: on ? "var(--sf-primary)" : "transparent", color: on ? "var(--sf-on)" : "var(--sf-text)" }}
              >
                <Say>{inLang(x.label, ctx.lang)}</Say>
              </button>
            );
          })}
        </div>
      )}
      {note && (
        <p className="mb-4 rounded-xl border-2 border-dashed px-4 py-3 text-center text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]" style={{ borderColor: "color-mix(in srgb, var(--sf-primary) 35%, transparent)" }}>
          {note}
        </p>
      )}

      {items.length ? (
        <Grid items={items} ctx={ctx} columns={s.columns} rail={railCtl} look={s} />
      ) : (
        <div className="grid place-items-center py-16 text-center">
          <span className="grid h-24 w-24 place-items-center rounded-full" style={onTint(ctx, 9)}>
            <svg viewBox="0 0 24 24" className="h-10 w-10" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 8h14l-1 12H6L5 8Z" />
              <path d="M9 8V6a3 3 0 0 1 6 0v2" />
            </svg>
          </span>
          {ctx.owner ? (
            /* In the designer the dashboard opens in a new tab, so unsaved design changes are not lost */
            <a
              href="/products"
              target={ctx.design ? "_blank" : undefined}
              rel="noreferrer"
              onClick={(e) => ctx.design && e.stopPropagation()}
              className="mt-5 inline-flex items-center gap-2 rounded-[var(--sf-btn)] bg-[var(--sf-primary)] px-6 py-3 text-sm font-extrabold text-[var(--sf-on)] shadow-md transition hover:-translate-y-0.5"
            >
              {icons.plus}
              {c.addHere}
            </a>
          ) : (
            <p className="mt-4 text-sm font-semibold text-sf-text/60">{ctx.config.texts.noProducts[ctx.lang] || c.noProducts}</p>
          )}
          <SampleButton ctx={ctx} />
        </div>
      )}
    </section>
  );
}

/** The merchant's own words for a small place of the store, in the language shown ("" when he wrote none: the store's own
    wording is used, never his words in the other language) */
export const ownWords = (ctx: Ctx, k: TextKey) => ctx.config.texts[k]?.[ctx.lang]?.trim() ?? "";

/* ---------------- Search results: in place of the home page while the customer searches ---------------- */

/** What a search found, at the top of the store in place of its home page: a title with the search, how many products,
    every product found in a grid, and a way to clear it (the home page comes back as it was). */
export function SearchResults({ query, items, ctx, onClear, tools, perRow }: { query: string; items: StoreProduct[]; ctx: Ctx; onClear: () => void; tools?: CategoryPageConfig; perRow?: PerRow }) {
  const t = searchCopy[ctx.lang];
  const q = query.trim();
  /* nothing found: the merchant's own words (the designer's search page), else the store's */
  const none = ownWords(ctx, "searchNone") || t.none(q);
  const clearBtn = "inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-primary)]";
  return (
    <section data-search-results aria-label={t.results(q)} className={section(ctx.compact)}>
      <Heading title={t.results(q)} ctx={ctx} />
      <div className="-mt-2 mb-5 flex flex-wrap items-center justify-between gap-3">
        {/* read out as he types: how many he found, or that nothing matches */}
        {/* with results, the count is the filters' line below («2 من 9» while they narrow them) */}
        {items.length ? <span /> : <p role="status" className="sr-only">{none}</p>}
        {items.length > 0 && (
          <button type="button" onClick={onClear} className={`${clearBtn} ring-1 ring-black/[0.12] hover:ring-black/30`}>
            {icons.close}
            {t.clear}
          </button>
        )}
      </div>
      {items.length ? (
        /* the same filters and sorting as a category page (ShopFilters.tsx); one or two results sit in the middle of the
           row, like every short row of cards */
        <ShopTools key={ctx.lang} items={items} lang={ctx.lang} compact={ctx.compact} pageCat={null} cfg={tools} keepAs={ctx.design ? undefined : `q:${ctx.lang}:${q}`} perRow={perRow} catOrder={ctx.data.categories} priceLanguage={priceLang(ctx.config.theme.prices, ctx.lang)}>
          {(shown, n) => (
            <div {...shopRows(categoryPageOf(tools).rows, shown.length, n, ctx.compact ? 12 : 20)}>
              {shown.map((p) => (
                <ProductCard key={p.id} p={p} ctx={ctx} cols={n} />
              ))}
            </div>
          )}
        </ShopTools>
      ) : (
        <div className="grid place-items-center py-14 text-center">
          <span className="grid h-24 w-24 place-items-center rounded-full" style={onTint(ctx, 9)}>
            <span className="scale-[1.8]">{icons.search}</span>
          </span>
          <p aria-hidden className="mt-5 max-w-md text-base font-bold [overflow-wrap:anywhere]">{none}</p>
          <button type="button" onClick={onClear} className={`${clearBtn} mt-5 bg-[var(--sf-primary)] px-6 text-[var(--sf-on)] shadow-md hover:-translate-y-0.5`}>
            {t.clear}
          </button>
        </div>
      )}
    </section>
  );
}

/** The products a row of the category pages and the search results holds: the store's product grid's «عدد المنتجات في
    الصف» (the block "products", else the first product block on the home page), on a computer and on a phone */
export type PerRow = { columns: number; phone: number };
export function gridPerRow(sections: SectionConfig[]): PerRow | undefined {
  const all = sections.filter((s): s is Extract<SectionConfig, { type: "products" }> => s.type === "products" && s.visible);
  const grid = all.find((s) => s.id === "products") ?? all[0];
  if (!grid) return undefined;
  const c = Number(grid.settings.columns);
  const p = Number(grid.settings.phoneColumns);
  return { columns: c >= 2 && c <= 6 ? c : 4, phone: p >= 1 && p <= 3 ? p : 2 };
}

/* The products of a category page or of the search: a short row in the middle (cardRows), or from the start when the
   merchant chose so (Category page in the designer) */
const shopRows = (rows: "center" | "start", count: number, cols: number, gap: number) =>
  rows === "start" ? { className: "grid", style: { gap, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } as React.CSSProperties } : cardRows(count, cols, gap);

/** A category of the store on its own page (its address: ?category=<name>): the way back to the store, the category's
    name as the heading, how many products it has, and its products (every product in it, in the store's order), with
    the shopper's filters and sorting the merchant turned on (ShopFilters.tsx; `tools`: the design's categoryPage). */
export function CategoryPage({ name, items, ctx, onBack, tools, perRow }: { name: string; items: StoreProduct[]; ctx: Ctx; onBack: () => void; tools?: CategoryPageConfig; perRow?: PerRow }) {
  const cp = categoryPageOf(tools);
  return (
    <section data-category-page aria-label={name} className={section(ctx.compact)}>
      <button type="button" onClick={onBack} className="mb-6 inline-flex min-h-[44px] items-center gap-2 text-sm font-bold text-[var(--sf-accenttext,var(--sf-accent))] hover:underline">
        <span className="rotate-180">{icons.arrow}</span>
        {ownWords(ctx, "back") || (ctx.lang === "ar" ? "العودة إلى المتجر" : "Back to the store")}
      </button>
      {/* the page's own title: the one heading of the first level on it */}
      {/* its size and place as he set them (Category page in the designer), else the theme's; smaller on a phone */}
      {/* a big size never splits a word on a narrow screen: it shrinks to the store's width first (the store is a size
          container, so 100cqw is its width), and only a word too long even then breaks */}
      <h1 className={`mb-2 font-extrabold leading-tight text-[var(--sf-title)] [overflow-wrap:break-word] ${cp.titleSize ? "" : ctx.compact ? "text-3xl" : "text-5xl"} ${cp.titleAlign === "center" ? "text-center" : ""}`} style={{ fontFamily: "var(--sf-heading)", ...(cp.titleSize ? { fontSize: `min(${scaled(cp.titleSize, ctx.compact)}px, 12cqw)` } : {}) }}>
        <bdi>{name}</bdi>
      </h1>
      {items.length ? (
        /* a new category (or language) starts with nothing picked */
        <ShopTools key={`${name}|${ctx.lang}`} items={items} lang={ctx.lang} compact={ctx.compact} pageCat={name} cfg={tools} keepAs={ctx.design ? undefined : `cat:${ctx.lang}:${name}`} perRow={perRow} catOrder={ctx.data.categories} priceLanguage={priceLang(ctx.config.theme.prices, ctx.lang)}>
          {(shown, cols) => (
            <div {...shopRows(cp.rows, shown.length, cols, ctx.compact ? 12 : 20)}>
              {shown.map((p) => (
                <ProductCard key={p.id} p={p} ctx={ctx} cols={cols} />
              ))}
            </div>
          )}
        </ShopTools>
      ) : (
        <p className="mb-6 text-sm font-semibold text-sf-text/65">{ownWords(ctx, "catEmpty") || (ctx.lang === "ar" ? "لا توجد منتجات في هذا التصنيف حاليًا." : "There are no products in this category right now.")}</p>
      )}
    </section>
  );
}

/* ---------------- Notes ribbon: a dark strip of short words ---------------- */

/* The words strip: the words slide across in one line, over and over (stopping while the mouse is over it), the way the add
   list promises; or they stand still, wrapping onto more lines if needed. Its size is his (big words for a bold band). */
const RIBBON_SIZE = 18;
function Ribbon({ s, ctx }: { s: Extract<SectionConfig, { type: "ribbon" }>["settings"]; ctx: Ctx }) {
  const words = ribbonWords(s.items ?? [], ctx.lang, ctx.sells);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setStill(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  if (!words.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <div className="grid h-16 place-items-center rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
          {ctx.lang === "ar" ? "شريط الكلمات: أضف كلمات من القائمة الجانبية" : "Words strip: add words from the side panel"}
        </div>
      </section>
    );
  }
  const own = s.size ?? RIBBON_SIZE;
  /* a phone shows big words a little smaller, like the other big titles */
  const size = ctx.compact ? (own > 24 ? Math.round(own * 0.6) : Math.max(13, own - 3)) : own;
  const pad = ctx.compact ? "px-4 py-3" : size > 40 ? "px-8 py-7" : "px-8 py-5";
  const moving = s.motion !== "still" && !still;
  /* his words color where it reads on the band (or on the page, with no band color), else the page text's rule picks one */
  const color = s.color && isGradient(s.background) ? s.color : legibleOn(s.color || (s.background ? onColor(fillColors(s.background)[0] ?? s.background) : ctx.config.theme.text || "#1c1a17"), s.background || ctx.config.theme.background, inkFor(ctx, s.background || ctx.config.theme.background));
  const look: React.CSSProperties = { fontFamily: "var(--sf-heading)", fontSize: size, lineHeight: 1.25 };
  /* Majlis, and a white strip with theme.fx wordPics: a word that is the name of a category has the photo of one of its products beside it */
  const catPics = ctx.config.theme.fx?.includes("majlis") || (ctx.config.theme.fx?.includes("wordPics") && (!s.background || /^#fff(fff)?$/i.test(s.background))) ? new Map(categoryTiles(ctx.data).map((t) => [(t.label?.[ctx.lang] ?? "").trim(), t.image])) : undefined;
  if (moving) {
    const chars = words.reduce((n, w) => n + w.length + 3, 0);
    const pace = { slow: 1.6, normal: 1, fast: 0.6 }[s.speed ?? "normal"];
    /* enough copies to fill a wide screen (a letter is about 0.4 of its size wide, less in Arabic than in English: too few
       copies left a part of the strip empty); each half is the same, so sliding by half starts over without a jump. Big words
       take longer, so they pass at the same pace as small ones */
    const reps = Math.min(40, Math.max(2, Math.ceil(60 / Math.max(1, chars)), Math.ceil((ctx.compact ? 900 : 2600) / Math.max(1, chars * size * 0.4))));
    const half = (k: string) => (
      /* each half reads in the store's direction (word 1 then word 2 from the right in Arabic); the halves sit side by side */
      <div key={k} dir={ctx.lang === "ar" ? "rtl" : "ltr"} className="flex shrink-0 items-center" aria-hidden={k !== "a"}>
        {Array.from({ length: reps }, (_, r) => words.map((w, i) => (
          <span key={`${r}-${i}`} className="flex items-center whitespace-nowrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {catPics?.has(w.trim()) && <img data-sf-ribbonpic="" {...pictureProps(catPics.get(w.trim())!, PIC_SIZES.small)} alt="" />}
            <span className="px-[0.75em]"><Say>{w}</Say></span>
            <span aria-hidden className="opacity-50">✦</span>
          </span>
        )))}
      </div>
    );
    return (
      <section style={{ ...bleed(), background: s.background, color }}>
        <div dir="ltr" data-sf-ribbon={catPics || ctx.config.theme.fx?.includes("khatwa") ? "" : undefined} className={`dk-ticker overflow-hidden tracking-[0.06em] ${ctx.compact ? "py-3" : size > 40 ? "py-7" : "py-5"}`} style={look}>
          <div className={`dk-marquee flex w-max ${ctx.lang === "ar" ? "dk-marquee-rev" : ""}`} style={{ "--dk-d": `${Math.round(Math.max(14, chars * reps * 0.45 * Math.max(1, size / RIBBON_SIZE)) * pace)}s` } as React.CSSProperties}>
            {half("a")}
            {half("b")}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section style={{ ...bleed(), background: s.background, color }}>
      <div data-sf-ribbon={catPics || ctx.config.theme.fx?.includes("khatwa") ? "" : undefined} className={`flex flex-wrap items-center justify-center gap-x-6 gap-y-2 tracking-[0.06em] ${pad}`} style={look}>
        {words.map((w, i) => (
          <Fragment key={i}>
            {i > 0 && <span aria-hidden className="opacity-50">✦</span>}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <span>{catPics?.has(w.trim()) && <img data-sf-ribbonpic="" {...pictureProps(catPics.get(w.trim())!, PIC_SIZES.small)} alt="" />}<Say>{w}</Say></span>
          </Fragment>
        ))}
      </div>
    </section>
  );
}

/* ---------------- Chips: colored quick links, each a little tilted ---------------- */

function Chips({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "chips" }>["settings"]; ctx: Ctx }) {
  /* The button being pulled (only in the designer): it follows the mouse, and the others make room as it passes over them */
  const refs = useRef<(HTMLAnchorElement | null)[]>([]);
  const grab = useRef<{ cur: number; x: number; y: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);
  const [dragI, setDragI] = useState<number | null>(null);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const canDrag = !!ctx.design?.reorderChips;
  /* a chip shows with words and somewhere to go (customers and the preview alike; the designer says so on the chip); `at`
     is its place in his list, so dragging one in the preview moves the right one */
  const items = (s.items ?? []).map((x, at) => ({ ...x, at })).filter((x) => inLang(x.label, ctx.lang).trim() && x.link?.trim());
  if (!items.length) {
    if (!ctx.design) return null;
    return (
      <section className={section(ctx.compact)}>
        <div className="grid h-16 place-items-center rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
          {ctx.lang === "ar" ? "أزرار ملوّنة: أضف أزرارًا من القائمة الجانبية" : "Colored buttons: add buttons from the side panel"}
        </div>
      </section>
    );
  }
  const tilt = s.tilt === false ? [0] : [-2, 1.5, -1, 2, -1.5, 1];
  const align = { start: "justify-start", center: "justify-center", end: "justify-end" }[s.align ?? "center"];
  const size = {
    sm: ctx.compact ? "px-4 py-1.5 text-xs" : "px-5 py-2 text-sm",
    md: ctx.compact ? "px-5 py-2 text-sm" : "px-7 py-3 text-base",
    lg: ctx.compact ? "px-6 py-2.5 text-base" : "px-9 py-4 text-xl",
  }[s.size ?? "md"];
  /* A chip leads where he chose by the rules of every other link of the store (linkProps: a category, a product, a page,
     a part of the page or an address, and what is gone leads to all the products). No labels: its words never pick a
     category for it (decision #21: the chosen link always wins). In the designer a click only selects it (Ctrl/Cmd+click
     opens a page it leads to), and a click that ends a drag goes nowhere. */
  const lead = (link: string) => {
    const lp = ctx.design ? { href: "#" } : linkProps(link, ctx);
    return {
      ...lp,
      onClick: (e: React.MouseEvent) => {
        if (justDragged.current) { e.preventDefault(); justDragged.current = false; return; }
        if (ctx.design) {
          e.preventDefault();
          const to = pageOf(link);
          if (to !== null && (e.ctrlKey || e.metaKey)) ctx.design.openPage?.(to);
          return;
        }
        if ("onClick" in lp) lp.onClick?.(e);
      },
    };
  };
  return (
    <section className={section(ctx.compact)}>
      <div className={`flex flex-wrap items-center gap-3 ${align}`}>
        {items.map((x, i) => (
          <a
            key={i}
            {...lead(x.link)}
            ref={(el) => { refs.current[i] = el; }}
            onDragStart={(e) => e.preventDefault()}
            /* dragged to another place in its row, never moved freely (that left it lying on top of another button) */
            data-reorder=""
            onPointerDown={(e) => {
              if (!canDrag || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              grab.current = { cur: i, x: e.clientX, y: e.clientY, moved: false };
            }}
            onPointerMove={(e) => {
              const g = grab.current;
              const el = g && refs.current[g.cur];
              if (!g || !el) return;
              const dx = e.clientX - g.x;
              const dy = e.clientY - g.y;
              if (!g.moved && Math.hypot(dx, dy) < 5) return;
              g.moved = true;
              /* the store may be shown smaller than it is: the move is in the store's own pixels */
              const scale = el.getBoundingClientRect().width / el.offsetWidth || 1;
              setDragI(g.cur);
              setOff({ x: dx / scale, y: dy / scale });
              const over = refs.current.findIndex((r, j) => {
                if (j === g.cur || !r) return false;
                const b = r.getBoundingClientRect();
                return e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom;
              });
              if (over >= 0) {
                ctx.design?.reorderChips?.(id, items[g.cur].at, items[over].at);
                g.cur = over;
                g.x = e.clientX;
                g.y = e.clientY;
                setDragI(over);
                setOff({ x: 0, y: 0 });
              }
            }}
            onPointerUp={() => {
              if (grab.current?.moved) justDragged.current = true;
              grab.current = null;
              setDragI(null);
              setOff({ x: 0, y: 0 });
            }}
            onPointerCancel={() => {
              grab.current = null;
              setDragI(null);
              setOff({ x: 0, y: 0 });
            }}
            className={`border-2 border-[var(--sf-text)] font-bold text-[var(--sf-text)] ${dragI === i ? "" : "transition hover:-translate-y-0.5"} ${size} ${canDrag ? "touch-none select-none cursor-grab active:cursor-grabbing" : ""}`}
            /* the chip's words (and border) in the page text color where it reads on the chip's color, else the rule picks one */
            style={{ borderRadius: "var(--sf-pill)", background: x.color, ...surfaceInk(ctx, x.color || ctx.config.theme.background), ...(stopsOf(x.color || ctx.config.theme.background).length ? { borderColor: inkFor(ctx, x.color || ctx.config.theme.background) } : {}), transform: dragI === i ? `translate(${off.x}px, ${off.y}px) rotate(${tilt[i % tilt.length]}deg) scale(1.06)` : `rotate(${tilt[i % tilt.length]}deg)`, zIndex: dragI === i ? 30 : undefined, boxShadow: dragI === i ? "0 10px 24px rgba(0,0,0,0.25)" : undefined, position: dragI === i ? "relative" : undefined }}
          >
            <Say>{inLang(x.label, ctx.lang)}</Say>
          </a>
        ))}
      </div>
    </section>
  );
}

/* ---------------- Newsletter: a dark block with an email field ----------------
   On the public store the email goes to Bastah's server for the merchant (POST /api/public/store/<link>/newsletter,
   server/storeSignups.ts), counted for the merchant in Marketing > Customer notifications (never the address). Nothing is ever kept in the visitor's
   own browser. In the merchant's preview and the tour the block answers as it would, and keeps nothing. */

/* how long a sign-up may take before the visitor is told it did not go through */
const SIGNUP_TIMEOUT = 15_000;

const signupWords = {
  en: {
    sending: "Sending…",
    /* the button and the box when he emptied their words: Bastah's own, in the visitor's language */
    button: "Subscribe",
    placeholder: "Your email",
    /* the thank-you after signing up, when he emptied its words */
    thanks: "Thanks! You're signed up.",
    error: "We couldn't sign you up. Check your connection and try again.",
    slow: "Too many tries. Wait a few minutes and try again.",
    closed: "This store isn't taking sign-ups right now.",
    already: "You're already signed up.",
    preview: "This is a preview, so the email was not saved. Emails left on your live store are counted in Marketing > Customer notifications.",
  },
  ar: {
    sending: "جارٍ الإرسال…",
    button: "اشترك",
    placeholder: "بريدك الإلكتروني",
    thanks: "شكرًا! تم اشتراكك.",
    error: "تعذّر تسجيل اشتراكك. تأكّد من اتصالك وحاول مرة أخرى.",
    slow: "محاولات كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
    closed: "هذا المتجر لا يستقبل اشتراكات حاليًا.",
    already: "أنت مشترك بالفعل.",
    preview: "هذه معاينة، لذلك لم يُحفظ البريد. الإيميلات التي يتركها الزوّار في متجرك المنشور تُحسب في التسويق > إشعارات العملاء.",
  },
};

function Newsletter({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "newsletter" }>["settings"]; ctx: Ctx }) {
  const imgLoad = useImgLoad();
  const [email, setEmail] = useState("");
  const [bad, setBad] = useState(false);
  const [done, setDone] = useState(false);
  /* on its way to the server (the public store) */
  const [sending, setSending] = useState(false);
  /* a line under the field: why it did not go through, that the address is already on the list (or had stopped the
     store's emails: only the unsubscribe page brings them back), or (the preview) that nothing was kept */
  const [note, setNote] = useState<"" | "error" | "slow" | "closed" | "already" | "preview">("");
  /* The pop-up after subscribing (when the merchant chose it): in the designer pressing the button shows it, to see and adjust it */
  const [pop, setPop] = useState(false);
  /* while one of the pop-up's settings is open in the designer, the pop-up shows, so he sees what he changes */
  const spots = useSpots();
  const popEdited = !!ctx.design && s.after === "popup" && spots.some((x) => x.key === `sec:${id}:popup`);
  const l = ctx.lang;
  const pick = (b?: { en: string; ar: string }) => inLang(b, l);
  const pp = s.popup;
  const popTitle = pick(pp?.title) || (l === "ar" ? "شكرًا لانضمامك!" : "You are in!");
  const popText = pick(pp?.text) || pick(s.thanks);
  const popButton = pick(pp?.button) || (l === "ar" ? "تمام" : "Great");
  const title = pick(s.title);
  const accent = pick(s.accentWord).trim();
  /* The accent word is shown in the accent color wherever it appears in the title */
  const at = accent ? title.indexOf(accent) : -1;
  /* its words: white or dark for his band color; with no band color they sit on the page, in the page's text color */
  const nlBg = s.background || ctx.config.theme.background;
  /* inside the footer with no band color: the footer's own words and store color (it sets them readable on its background) */
  const inFooter = useContext(InFooter);
  const bare = inFooter && !s.background;
  const on = s.background ? (onColor(fillColors(s.background)[0] ?? s.background) === "#ffffff" ? "#ffffff" : "#1c1a17") : bare ? "var(--sf-text)" : inkFor(ctx, nlBg);
  /* his accent where it reads on the band (or the page), else the words' color */
  const accentInk = s.accent ? (bare ? "var(--sf-primary)" : ownKept(s.accent, nlBg) ? s.accent : legibleOn(s.accent, nlBg, on)) : undefined;
  /* the text on a button: white on a dark button color, dark otherwise (and when the color is not one we can read) */
  const textOn = (fill?: string) => (fill && /#[0-9a-f]{6}/i.test(fill) && onColor(fill) === "#ffffff" ? "#ffffff" : "#1c1a17");
  return (
    <section className={`relative ${inFooter ? (ctx.compact ? "px-4 pt-8" : "px-8 pt-10") : section(ctx.compact)}`}>
      <div className={`flex gap-6 ${ctx.compact ? `flex-col ${bare ? "py-2" : "p-6"}` : `items-center justify-between ${bare ? "py-2" : "px-10 py-8"}`}`} style={{ background: s.background, color: on, borderRadius: "var(--sf-r2)" }}>
        <div className="min-w-0">
          <Pick ctx={ctx} id={id} field="title" block>
            <h2 className="font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: scaled(36, ctx.compact) }}>
              <Say>
                {at >= 0 ? (
                  <>
                    {title.slice(0, at)}
                    <span style={{ color: accentInk }}>{accent}</span>
                    {title.slice(at + accent.length)}
                  </>
                ) : (
                  title
                )}
              </Say>
            </h2>
          </Pick>
          <Pick ctx={ctx} id={id} field="text" block>
            <p data-sub className="mt-2 text-sm opacity-80"><Say>{pick(s.text)}</Say></p>
          </Pick>
        </div>
        {done ? (
          <div className="min-w-0">
            <p className="font-bold" style={{ color: accentInk }}><Say>{pick(s.thanks) || signupWords[l].thanks}</Say></p>
            {note === "preview" && <p role="status" className="mt-1 max-w-md text-xs opacity-80">{signupWords[l].preview}</p>}
          </div>
        ) : (
          <form
            noValidate
            className="flex w-full max-w-md flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (ctx.design) {
                if (s.after === "popup") setPop(true);
                return;
              }
              if (!ctx.interactive || sending) return;
              const clean = visitorEmail(email);
              setBad(!clean);
              setNote("");
              if (!clean) return;
              /* signed up: the thank-you the merchant chose */
              const finish = () => {
                if (s.after === "popup") {
                  setPop(true);
                  setEmail("");
                  return;
                }
                setDone(true);
                /* "Go to...": after the thank-you, the visitor is taken where the merchant chose (a store page, a part of the page or a web address) */
                if (s.after === "link" && s.link?.trim()) {
                  const lp = linkProps(s.link, ctx);
                  if (lp.onClick) lp.onClick({ preventDefault() {} } as React.MouseEvent<HTMLAnchorElement>);
                  else if ("target" in lp) window.open(lp.href, "_blank", "noreferrer");
                  /* an email or a phone number opens the visitor's mail or phone app, in this tab */
                  else if (lp.href) window.location.href = lp.href;
                }
              };
              const to = ctx.signupTo;
              /* the merchant's preview or the tour: answered as on the store, nothing kept anywhere */
              if (!to) {
                setNote("preview");
                finish();
                return;
              }
              setSending(true);
              void fetch(`/api/public/store/${encodeURIComponent(to.slug)}/newsletter`, {
                method: "POST",
                credentials: "same-origin",
                cache: "no-store",
                signal: timeoutSignal(SIGNUP_TIMEOUT),
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: clean, lang: l, ...(to.page !== null ? { page: to.page } : {}), ...(to.product ? { product: true } : {}) }),
              })
                .then(async (r) => {
                  const j = (await r.json().catch(() => null)) as { result?: string } | null;
                  if (r.ok && j?.result === "ok") return finish();
                  if (r.ok && j?.result === "already") return setNote("already");
                  if (r.status === 400 && j?.result === "invalid") return setBad(true);
                  setNote(r.status === 429 ? "slow" : r.status === 409 || r.status === 404 ? "closed" : "error");
                })
                .catch(() => setNote("error"))
                .finally(() => setSending(false));
            }}
          >
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setBad(false);
                if (note !== "preview") setNote("");
              }}
              maxLength={120}
              aria-invalid={bad}
              placeholder={pick(s.placeholder) || signupWords[l].placeholder}
              aria-label={pick(s.placeholder) || signupWords[l].placeholder}
              className="h-12 min-w-0 flex-1 rounded-full bg-white px-5 text-sm text-[#1c1a17] outline-none placeholder:text-[#1c1a17]/50"
            />
            {/* the button text is dark or white, whichever reads on his button color (a gradient is judged by its first color) */}
            <button type="submit" disabled={sending} aria-busy={sending} className={`h-12 shrink-0 ${ctx.config.theme.buttonShape === "slight" ? "rounded-[var(--sf-btn)]" : "rounded-full"} px-6 text-sm font-extrabold transition hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-70 disabled:hover:translate-y-0`} data-sf-button="" style={{ background: s.buttonColor, color: textOn(s.buttonColor) }}>
              {sending ? signupWords[l].sending : <Say>{pick(s.button) || signupWords[l].button}</Say>}
            </button>
            {bad && <p role="alert" className="w-full text-xs font-semibold">{l === "ar" ? "اكتب بريدًا إلكترونيًا صحيحًا، مثل name@example.com" : "Enter a valid email, like name@example.com"}</p>}
            {note && note !== "preview" && note !== "already" && <p role="alert" className="w-full text-xs font-semibold">{signupWords[l][note]}</p>}
            {note === "already" && <p role="status" className="w-full text-xs font-semibold">{signupWords[l].already}</p>}
            {note === "preview" && <p role="status" className="w-full text-xs opacity-80">{signupWords[l].preview}</p>}
          </form>
        )}
      </div>
      {(pop || popEdited) && (
        /* A real pop-up on the store; in the designer it sits over the block itself, so it is seen where it is edited */
        <div className={`${ctx.design ? "absolute" : "fixed"} inset-0 z-50 grid place-items-center bg-black/55 p-4`} role="dialog" aria-modal="true" aria-label={popTitle} onClick={(e) => { e.stopPropagation(); setPop(false); }}>
          <div className="relative w-full max-w-md overflow-hidden text-center" onClick={(e) => e.stopPropagation()} style={{ background: pp?.background || "#ffffff", color: onColor(pp?.background || "#ffffff") === "#ffffff" ? "#ffffff" : "#1c1a17", border: "2px solid var(--sf-text)", borderRadius: "var(--sf-r2)", boxShadow: "6px 6px 0 var(--sf-text)" }}>
            <button type="button" onClick={() => setPop(false)} aria-label={copy[l].close} className="absolute end-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/80 text-[#1c1a17] transition hover:scale-105">
              {icons.close}
            </button>
            {pp?.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <div className="h-44 w-full overflow-hidden"><img {...imgLoad} {...pictureProps(pp.image, PIC_SIZES.half)} alt="" className="h-full w-full object-cover" style={picFill(pp.imagePos)} /></div>
            )}
            <div className="px-8 pb-8 pt-9">
              <h3 className="text-3xl font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)" }}>{popTitle}</h3>
              <p className="mt-3 text-base leading-relaxed opacity-85" style={{ fontFamily: pp?.textFont ? heroTitleFamily(pp.textFont) : undefined }}>{popText}</p>
              <button type="button" onClick={() => setPop(false)} className="mt-6 h-12 rounded-full px-8 text-sm font-extrabold transition hover:-translate-y-0.5" style={{ background: pp?.accent || s.buttonColor, color: textOn(pp?.accent || s.buttonColor), border: "2px solid var(--sf-text)" }}>
                {popButton}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- Rows that open and close: questions and answers, a product's details ----------------
   «صفوف تُفتح وتُغلق» / "Rows that open and close". Each row is a heading the shopper presses to open its text (a real
   <details>, so it works with the keyboard and screen readers). Only the visitor's language: a row shows when its heading
   and its text are both written in it. In the designer a row he has not finished shows faded with a note. */
const faqWords = {
  en: { row: "Write a heading and its text in this element's settings", hidden: "Customers don't see this row until it has a heading and a text" },
  ar: { row: "اكتب عنوانًا ونصه في إعدادات هذا العنصر", hidden: "لا يرى العملاء هذا الصف حتى يكون له عنوان ونص" },
};

function FaqBlock({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "faq" }>["settings"]; ctx: Ctx }) {
  const l = ctx.lang;
  const title = inLang(s.title, l);
  const rows = (s.items ?? []).map((r) => ({ q: inLang(r.q, l), a: inLang(r.a, l) }));
  const shown = ctx.design ? rows : rows.filter((r) => r.q && r.a);
  if (!shown.length) return null;
  return (
    <section className={section(ctx.compact)}>
      <div className="mx-auto max-w-3xl">
        {title && (
          <Pick ctx={ctx} id={id} field="title" block>
            <h2 className="mb-4 text-center font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: scaled(30, ctx.compact) }}><Say>{title}</Say></h2>
          </Pick>
        )}
        <div data-sf-faq="" className="border-t border-sf-text/15">
          {shown.map((r, i) => {
            const done = !!(r.q && r.a);
            return (
              <details key={i} open={(s.firstOpen && i === 0) || undefined} className={`group border-b border-sf-text/15 ${done ? "" : "opacity-50"}`}>
                <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 py-3 text-start font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] [&::-webkit-details-marker]:hidden">
                  <span><Say>{r.q || faqWords[l].row}</Say></span>
                  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 transition-transform group-open:rotate-45 motion-reduce:transition-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
                </summary>
                <div className="whitespace-pre-line pb-4 text-sm leading-relaxed opacity-80">
                  <Say>{r.a || faqWords[l].row}</Say>
                  {!done && ctx.design && <p className="mt-2 text-xs font-semibold">{faqWords[l].hidden}</p>}
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------------- Video: a YouTube or Vimeo video from its link ----------------
   «فيديو» / "Video" (storefront/video.ts). It plays by itself, muted and on a loop (quiet), or when the visitor presses
   play. A link the store can't play shows nothing to customers; the designer shows an empty frame that says so. In the
   designer the player does not take the clicks, so the block can still be picked. */
const videoWords = {
  en: { none: "Paste a YouTube or Vimeo link in this element's settings", title: "Video" },
  ar: { none: "الصق رابط فيديو من يوتيوب أو فيميو في إعدادات هذا العنصر", title: "فيديو" },
};

function VideoBlock({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "video" }>["settings"]; ctx: Ctx }) {
  const l = ctx.lang;
  const v = videoOf(s.link);
  /* his words in the page's language only (empty: none) */
  const title = inLang(s.title, l).trim();
  const text = inLang(s.text, l).trim();
  if (!v && !ctx.design) return null;
  const ratio = s.ratio === "tall" ? "9 / 16" : s.ratio === "standard" ? "4 / 3" : "16 / 9";
  return (
    <section className={section(ctx.compact)}>
      {(title || (ctx.design && !text)) && (
        <Pick ctx={ctx} id={id} field="title" block>
          <h2 className="mb-2 text-center font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: scaled(30, ctx.compact) }}><Say>{title}</Say></h2>
        </Pick>
      )}
      {text && (
        <Pick ctx={ctx} id={id} field="text" block>
          <p data-sub className="mx-auto mb-4 max-w-2xl whitespace-pre-line text-center text-sm opacity-75"><Say>{text}</Say></p>
        </Pick>
      )}
      <div className={`relative mx-auto w-full overflow-hidden rounded-[var(--sf-r2)] bg-sf-text/[0.06] ${s.ratio === "tall" ? "max-w-sm" : ""}`} style={{ aspectRatio: ratio }}>
        {v ? (
          <iframe
            key={`${v.site}:${v.id}:${s.quiet ? 1 : 0}`}
            src={videoEmbed(v, !!s.quiet)}
            title={title || videoWords[l].title}
            loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className={`absolute inset-0 h-full w-full border-0 ${ctx.design ? "pointer-events-none" : ""}`}
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm font-semibold opacity-60">
            <span className="inline-flex flex-col items-center gap-2">
              <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m10 9 5 3-5 3z" /></svg>
              {videoWords[l].none}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------------- Contact form: name, email or phone, and a message ----------------
   «نموذج تواصل» / "Contact form". On the public store the message goes to Bastah's server for the merchant (POST
   /api/public/store/<link>/contact, server/storeContact.ts): it lands in his bell and his email. A hidden field and the
   time taken to fill it keep simple scripts out; the server limits how many come from one visitor and to one store.
   In the merchant's preview and the tour it answers as it would and sends nothing. */

/* the most a message may be (characters); the server keeps the same */
export const CONTACT_MESSAGE_MAX = 1500;

const contactWords = {
  en: {
    title: "Contact us", text: "", button: "Send", thanks: "We got your email! We'll be in touch soon.",
    name: "Your name", email: "Email", phone: "Phone (optional)", message: "Your message",
    needName: "Write your name.", needEmail: "Write your email, so the store can reply.", badEmail: "Enter a valid email, like name@example.com",
    badPhone: "Enter a valid phone number.", needMessage: "Write your message.", sending: "Sending…",
    error: "Your message couldn't be sent. Check your connection and try again.", slow: "Too many messages. Wait a few minutes and try again.",
    closed: "This store isn't taking messages right now.", preview: "Preview only: on your live store, this message would come to your notifications and your email.",
    another: "Send another message",
  },
  ar: {
    title: "تواصل معنا", text: "", button: "إرسال", thanks: "وصلنا ايميلك بنتواصل معك قريبا!",
    name: "اسمك", email: "البريد الإلكتروني", phone: "الهاتف (اختياري)", message: "رسالتك",
    needName: "اكتب اسمك.", needEmail: "اكتب بريدك ليرد عليك المتجر.", badEmail: "اكتب بريدًا إلكترونيًا صحيحًا، مثل name@example.com",
    badPhone: "اكتب رقم هاتف صحيحًا.", needMessage: "اكتب رسالتك.", sending: "جارٍ الإرسال…",
    error: "تعذّر إرسال رسالتك. تأكّد من اتصالك وحاول مرة أخرى.", slow: "رسائل كثيرة. انتظر بضع دقائق ثم حاول مرة أخرى.",
    closed: "هذا المتجر لا يستقبل رسائل حاليًا.", preview: "معاينة فقط: في متجرك المنشور تصلك هذه الرسالة في الإشعارات وعلى بريدك.",
    another: "أرسل رسالة أخرى",
  },
};

function Contact({ id, s, ctx }: { id: string; s: Extract<SectionConfig, { type: "contact" }>["settings"]; ctx: Ctx }) {
  const l = ctx.lang;
  const w = contactWords[l];
  /* his words in the page's language; empty: the store's own (never the other language's) */
  const own = (b: Bi | undefined, def: string) => inLang(b, l) || def;
  const askPhone = s.phone !== false;
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  /* a field no person sees or fills: a script that fills every field is answered as if sent, and nothing goes */
  const [trap, setTrap] = useState("");
  const opened = useRef(0);
  useEffect(() => { opened.current = Date.now(); }, []);
  const [errs, setErrs] = useState<Partial<Record<"name" | "way" | "email" | "phone" | "message", string>>>({});
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<"" | "error" | "slow" | "closed" | "preview">("");
  const [done, setDone] = useState(false);
  const field = "w-full rounded-[min(var(--sf-r),12px)] border border-sf-text/25 bg-[var(--sf-bg)] px-4 text-sm text-[var(--sf-text)] outline-none transition placeholder:text-sf-text/45 focus:border-[var(--sf-text)] focus:ring-2 focus:ring-sf-text/15";
  const label = "mb-1.5 block text-sm font-semibold";
  const set = (k: keyof typeof form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrs((e) => ({ ...e, [k]: undefined, ...(k === "email" || k === "phone" ? { way: undefined } : {}) }));
    if (note !== "preview") setNote("");
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    /* the designer's preview answers as the store does (its checks, then the thank-you with "preview only"): nothing is sent,
       it has no store address to send to (signupTo) */
    if ((!ctx.design && !ctx.interactive) || sending) return;
    const email = form.email.trim() ? visitorEmail(form.email) : "";
    /* read, checked and sent the one way the server reads it (components/phone.ts anyPhone): Arabic digits «٠٧٩…» as Latin
       ones and a pasted number's invisible direction marks dropped, as at checkout; null: not a phone number */
    const phone = askPhone ? anyPhone(form.phone) : "";
    const bad: typeof errs = {};
    if (!form.name.trim()) bad.name = w.needName;
    /* the email is always asked (the store replies by email); the phone is optional (owner, 17 Dec 2026) */
    if (!form.email.trim()) bad.email = w.needEmail;
    else if (!email) bad.email = w.badEmail;
    if (phone === null) bad.phone = w.badPhone;
    if (!form.message.trim()) bad.message = w.needMessage;
    setErrs(bad);
    setNote("");
    if (Object.keys(bad).length) return;
    const to = ctx.signupTo;
    const finish = () => { setDone(true); setForm({ name: "", email: "", phone: "", message: "" }); };
    if (!to) {
      setNote("preview");
      finish();
      return;
    }
    setSending(true);
    void fetch(`/api/public/store/${encodeURIComponent(to.slug)}/contact`, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      signal: timeoutSignal(SIGNUP_TIMEOUT),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: form.name.trim(), email, phone: phone ?? "", message: form.message.trim(), lang: l, website: trap, took: Date.now() - opened.current, ...(to.page !== null ? { page: to.page } : {}) }),
    })
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as { result?: string; fields?: string[] } | null;
        if (r.ok && j?.result === "ok") return finish();
        if (r.status === 400 && j?.result === "invalid") {
          const f = j.fields ?? [];
          return setErrs({ ...(f.includes("name") ? { name: w.needName } : {}), ...(f.includes("email") ? { email: w.badEmail } : {}), ...(f.includes("phone") ? { phone: w.badPhone } : {}), ...(f.includes("way") ? { email: w.needEmail } : {}), ...(f.includes("message") ? { message: w.needMessage } : {}) });
        }
        setNote(r.status === 429 ? "slow" : r.status === 409 || r.status === 404 ? "closed" : "error");
      })
      .catch(() => setNote("error"))
      .finally(() => setSending(false));
  };
  const title = own(s.title, w.title);
  const text = own(s.text, w.text);
  const err = (m?: string) => (m ? <p role="alert" className="mt-1 text-xs font-semibold text-rose-600">{m}</p> : null);
  return (
    <section className={section(ctx.compact)}>
      <div className="mx-auto max-w-2xl">
        <Pick ctx={ctx} id={id} field="title" block>
          <h2 className="text-center font-extrabold leading-tight" style={{ fontFamily: "var(--sf-heading)", fontSize: scaled(32, ctx.compact) }}><Say>{title}</Say></h2>
        </Pick>
        {(text || ctx.design) && (
          <Pick ctx={ctx} id={id} field="text" block>
            <p data-sub className="mx-auto mt-2 max-w-xl whitespace-pre-line text-center text-sm opacity-75"><Say>{text}</Say></p>
          </Pick>
        )}
        {done ? (
          <div role="status" className="mt-6 rounded-[var(--sf-r2)] bg-sf-text/[0.04] p-6 text-center ring-1 ring-sf-text/10">
            <p className="font-bold"><Say>{own(s.thanks, w.thanks)}</Say></p>
            {note === "preview" && <p className="mt-1 text-xs opacity-75">{w.preview}</p>}
            <button type="button" onClick={() => { setDone(false); setNote(""); opened.current = Date.now(); }} className="mt-4 text-sm font-semibold underline underline-offset-4 hover:opacity-70">{w.another}</button>
          </div>
        ) : (
          <form noValidate onSubmit={submit} className="mt-6 grid gap-4">
            {/* the trap: out of sight and out of the tab order; people never fill it */}
            <div aria-hidden className="sr-only">
              <label>Website<input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} name="website" /></label>
            </div>
            <div>
              <label className={label} htmlFor={`${id}-name`}>{w.name}</label>
              <input id={`${id}-name`} value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={80} autoComplete="name" aria-invalid={!!errs.name} className={`${field} h-12`} />
              {err(errs.name)}
            </div>
            <div className={`grid gap-4 ${askPhone && !ctx.compact ? "grid-cols-2" : ""}`}>
              <div>
                <label className={label} htmlFor={`${id}-email`}>{w.email}</label>
                <input id={`${id}-email`} type="email" dir="ltr" value={form.email} onChange={(e) => set("email", e.target.value)} maxLength={120} autoComplete="email" aria-invalid={!!errs.email || !!errs.way} className={`${field} h-12 rtl:text-right`} />
                {err(errs.email)}
              </div>
              {askPhone && (
                <div>
                  <label className={label} htmlFor={`${id}-phone`}>{w.phone}</label>
                  <input id={`${id}-phone`} type="tel" dir="ltr" value={form.phone} onChange={(e) => set("phone", e.target.value)} maxLength={ANY_PHONE_MAX * 2} autoComplete="tel" aria-invalid={!!errs.phone || !!errs.way} className={`${field} h-12 rtl:text-right`} />
                  {err(errs.phone)}
                </div>
              )}
            </div>
            {err(errs.way)}
            <div>
              <label className={label} htmlFor={`${id}-message`}>{w.message}</label>
              <textarea id={`${id}-message`} value={form.message} onChange={(e) => set("message", e.target.value)} maxLength={CONTACT_MESSAGE_MAX} rows={5} aria-invalid={!!errs.message} className={`${field} resize-y py-3`} />
              {err(errs.message)}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={sending} aria-busy={sending} className="inline-flex h-12 min-w-[9rem] items-center justify-center rounded-[var(--sf-pill)] bg-[var(--sf-primary)] px-8 text-sm font-bold text-[var(--sf-on)] transition hover:opacity-90 disabled:cursor-wait disabled:opacity-70">
                {sending ? w.sending : <Say>{own(s.button, w.button)}</Say>}
              </button>
              {note && note !== "preview" && <p role="alert" className="text-xs font-semibold text-rose-600">{w[note]}</p>}
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

/** A whole section: a purple outline and its name appear on hover, and a click selects it. */
function Selectable({ id, name, ctx, children }: { id: string; name: string; ctx: Ctx; children: React.ReactNode }) {
  if (!ctx.design) return <>{children}</>;
  const d = ctx.design;
  const on = d.selected === id;
  return (
    <SelFrame on={on} onSelect={() => d.select(id)} name={name}>
      {children}
    </SelFrame>
  );
}

/* the room between the outline and the edge of what it marks, so the edge of his banner still shows */
const SEL_GAP = 10;

/** The purple outline hugs what is seen of the section: its card when the section is only padding around one (the hero
    banner), or the whole band when the section paints its own background. */
function SelFrame({ on, onSelect, name, children }: { on: boolean; onSelect: () => void; name: string; children: React.ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number; radius?: string; rtl: boolean } | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const sec = el.querySelector(":scope > section") as HTMLElement | null;
      if (!sec) return setBox(null);
      const cs = getComputedStyle(sec);
      const painted = cs.backgroundImage !== "none" || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor);
      const px = (v: string) => parseFloat(v) || 0;
      const [t, r, b, l] = painted ? [0, 0, 0, 0] : [px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom), px(cs.paddingLeft)];
      const card = !painted && sec.children.length === 1 ? getComputedStyle(sec.children[0]).borderTopLeftRadius : "";
      /* offsets, not screen sizes: the preview may be shown smaller than it is. a little room around what is seen, but never past the
         store's sides, which cut off what goes past them (above and below it is drawn over the next section) */
      const W = el.offsetWidth;
      const x0 = Math.max(4, sec.offsetLeft + l - SEL_GAP), x1 = Math.min(W - 4, sec.offsetLeft + sec.offsetWidth - r + SEL_GAP);
      const y0 = sec.offsetTop + t - SEL_GAP, y1 = sec.offsetTop + sec.offsetHeight - b + SEL_GAP;
      if (x1 - x0 < 20 || y1 - y0 < 20) return setBox(null);
      const roomy = x0 === sec.offsetLeft + l - SEL_GAP;
      setBox({ top: y0, left: x0, width: x1 - x0, height: y1 - y0, radius: roomy && px(card) ? `calc(${card} + ${SEL_GAP}px)` : undefined, rtl: getComputedStyle(el).direction === "rtl" });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const sec = el.querySelector(":scope > section");
    if (sec) ro.observe(sec);
    return () => ro.disconnect();
  }, []);
  const ringAt: React.CSSProperties | undefined = box ? { top: box.top, left: box.left, width: box.width, height: box.height, borderRadius: box.radius } : undefined;
  const tagAt: React.CSSProperties | undefined = box ? (box.rtl ? { top: box.top, right: (wrap.current?.offsetWidth ?? 0) - box.left - box.width + 8 } : { top: box.top, left: box.left + 8 }) : undefined;
  return (
    <div ref={wrap} className="group/sel relative cursor-pointer" onClick={onSelect}>
      {children}
      {/* the "you are editing this" frame (Purple text) and name tag (Lavender, Dark words) are Bastah's purple (they were orange,
          before that teal); only the owner sees them, in the designer, and the header, footer, picked words and move/resize handles use the same purple */}
      <span aria-hidden style={ringAt} className={`pointer-events-none absolute z-10 ${box ? "" : "inset-1"} rounded-[var(--sf-r)] ring-2 ring-primary transition ${on ? "opacity-100" : "opacity-0 group-hover/sel:opacity-100"}`} />
      <span aria-hidden style={tagAt} className={`pointer-events-none absolute ${box ? "" : "start-3 top-0"} z-20 -translate-y-1/2 rounded-md bg-ink px-2.5 py-1 text-[11px] font-bold text-onink shadow transition ${on ? "opacity-100" : "opacity-0 group-hover/sel:opacity-100"}`}>{name}</span>
    </div>
  );
}

/* ---------------- What a part holds ---------------- */
/* Shared by each part and by emptyForCustomers, so "it shows nothing" is worked out one way only */
export type PartData = Pick<StoreData, "products" | "categories" | "catList" | "isDemo" | "ratings">;
/** Whether a picture tile leads to a category or a product the store no longer has (renamed, deleted or hidden): customers
    don't see such a tile, like the header's links to one */
function tileGone(l: string | undefined, data: Pick<StoreData, "products" | "categories" | "catList">): boolean {
  const named = categoryOfLink(l);
  if (named !== null) return !matchCategory(named, data.categories, data.catList);
  const pid = productOfLink(l);
  return pid !== null && !data.products.some((p) => p.id === pid);
}
type Settings<T extends SectionConfig["type"]> = Extract<SectionConfig, { type: T }>["settings"];
/** An older "Hand-picked products" block (now shown as Featured products, decision #38): the ones he picked, in his order;
    while styling with sample products, an empty one shows some samples. Set to "pinned", the products pinned on the
    Products page instead, like Featured products. */
function collectionItems(s: Settings<"collection">, data: PartData): StoreProduct[] {
  if (s.source === "pinned") return pinnedItems(data).slice(0, s.count);
  const picked = (s.productIds ?? []).map((id) => data.products.find((p) => p.id === id)).filter((p): p is StoreProduct => !!p);
  return (picked.length ? picked : data.isDemo ? data.products : []).slice(0, s.count);
}
/** Featured products: the ones he picked for it, in his order; none picked: the ones marked featured, those that can be
    bought now first. None of either: nothing (customers don't see the block; the designer says to pick or mark some),
    never every product under "Featured"; only the sample products of a preview fill it. `all`: every one, not only the
    count he set (its "view all"). */
function featuredItems(s: Settings<"featured">, data: PartData, all = false): StoreProduct[] {
  const picked = (s.productIds ?? []).map((id) => data.products.find((p) => p.id === id)).filter((p): p is StoreProduct => !!p);
  /* «أي المنتجات» (decision #38): only the pinned ones, or only his picks (none picked: nothing, samples while styling) */
  const list = s.source === "pinned" ? pinnedItems(data) : s.source === "picked" ? (picked.length ? picked : data.isDemo ? data.products : []) : picked.length ? picked : pinnedItems(data);
  return all ? list : list.slice(0, s.count);
}
/** The products pinned on the Products page («تثبيت المنتج» / "Feature this product"), those that can be bought now first;
    none: nothing (only the sample products of a preview fill it) */
function pinnedItems(data: PartData): StoreProduct[] {
  const featured = data.products.filter((p) => p.featured);
  return buyableFirst(featured.length ? featured : data.isDemo ? data.products : []);
}
/** Deals: the products with a discounted price, those that can be bought now first (`all`: every one, its "view all") */
function discountItems(s: Settings<"discounts">, data: PartData, all = false): StoreProduct[] {
  const list = buyableFirst(data.products.filter((p) => p.sale !== null));
  return all ? list : list.slice(0, s.count);
}

/** Whether a part of the home page shows nothing to customers: hidden, or with nothing in it (no products to show, no
    reviews, no pictures, no words...), where the designer draws a dashed place instead. The same conditions each part
    checks before drawing itself; the header leaves out a link to such a part (in the designer's preview too, which
    cannot tell it from what it draws) and the designer's link list says why. `sells`: what the store offers (sellsOf: a
    perk about paying shows only with a way to pay on, one about delivery only when it delivers). */
export function emptyForCustomers(sec: SectionConfig, data: PartData, lang: Lang, sells: Sells, /* where a button with no link leads (shopTarget, ctx.shop): "" for nowhere */ shop: string): boolean {
  if (!sec.visible) return true;
  const said = (x?: Partial<Record<Lang, string>>) => !!inLang(x, lang).trim();
  switch (sec.type) {
    case "perks": {
      const line = perkLineWith(sells);
      return !(sec.settings.items ?? []).some((p) => line(p, lang) !== null);
    }
    case "featured":
      return featuredItems(sec.settings, data).length === 0;
    case "discounts":
      return discountItems(sec.settings, data).length === 0;
    case "collection":
      return collectionItems(sec.settings, data).length === 0;
    case "slides":
      return !(sec.settings.slides ?? []).some((x) => x.image);
    case "tiles":
      return !tilesOf(sec.settings, data).some((x) => x.image && !tileGone(x.link, data));
    case "banners":
      return !(sec.settings.items ?? []).some((b) => bannerShows(b, lang, shop));
    case "reviews":
      /* real ratings: empty when the store has none to show (undefined: his own ones not known yet, not empty) */
      if (showsRatings(sec.settings)) return !data.isDemo && data.ratings !== undefined && data.ratings.length === 0;
      return !data.isDemo && !(sec.settings.items ?? []).some((r) => r.text.trim());
    case "text":
      return !said(sec.settings.title) && !said(sec.settings.body) && !sec.settings.image?.trim();
    case "ribbon":
      return ribbonWords(sec.settings.items ?? [], lang, sells).length === 0;
    case "chips":
      return !(sec.settings.items ?? []).some((x) => said(x.label) && !!x.link?.trim());
    case "faq":
      return !(sec.settings.items ?? []).some((r) => said(r.q) && said(r.a));
    case "video":
      /* no link yet, or one that is not a video it can play (VideoBlock) */
      return !videoOf(sec.settings.link);
    default:
      /* the cover, the product grid and the newsletter always show */
      return false;
  }
}

const sectionNames = {
  en: { hero: "Main cover", perks: "Store perks", featured: "Featured products", discounts: "Deals", products: "Product grid", text: "Free text", reviews: "Customer reviews", collection: "Featured products", slides: "Animated pictures", tiles: "Picture tiles", banners: "Promo banners", ribbon: "Words strip", chips: "Colored buttons", newsletter: "Newsletter", contact: "Contact form", video: "Video", faq: "Rows that open and close" },
  ar: { hero: "الغلاف الرئيسي", perks: "مزايا المتجر", featured: "منتجات مميزة", discounts: "التخفيضات", products: "شبكة المنتجات", text: "نص حر", reviews: "آراء العملاء", collection: "منتجات مميزة", slides: "صور متحركة", tiles: "مربعات الصور", banners: "بنرات ترويجية", ribbon: "شريط الكلمات", chips: "أزرار ملوّنة", newsletter: "النشرة البريدية", contact: "نموذج تواصل", video: "فيديو", faq: "صفوف تُفتح وتُغلق" },
};

/** Whether customers miss a link to this block, before the store measures what it drew: it is switched off or has nothing
    in it (emptyForCustomers), or it is drawn only as the welcome pop-up (nothing on the page to scroll to: config.ts
    drawnWhere, which only a block of the home page can be: `home`; a page's own sign-up is drawn in its place there). A
    sign-up inside the footer is drawn there, so a link to it leads there. The store (StorefrontTheme hiddenPart, with the
    screen size and what it measured) and the designer's link notes (panels.tsx LinkTargets, for the home page's blocks or
    a page's) both ask this, then the one rule for the link itself (categoryLinks.ts partLinkShows). */
export function partUnseen(sec: SectionConfig, data: PartData, lang: Lang, sells: Sells, shop: string, home: boolean): boolean {
  return drawnWhere(sec, home) === "popup" || emptyForCustomers(sec, data, lang, sells, shop);
}

/** Where Shop now (a button with no link) leads on the store laid out at this size (`compact`; left out: the designer's
    panels, a link written into the design, config.ts shopTarget): never a block customers see empty with these products
    and ratings. The ONE way the store (StorefrontTheme pageShop), its preview in the designer and the designer's panels
    (HomeShopNow) work it out, from the same data (PartData, ratings included). */
export function shopAt(cfg: StorefrontConfig, data: PartData, lang: Lang, sells: Sells, compact?: boolean): string {
  return shopTarget(cfg, compact, (x) => emptyForCustomers(x, data, lang, sells, ""));
}
/** Whether customers see a block of the home page as showing nothing in this language on the store laid out at this size
    (emptyForCustomers with the store's data, ratings included, and the Shop now target of that size, shopAt): the ONE
    emptiness the store's first block (config.ts firstDrawn) and the designer's checks of it share */
export function partEmptyAt(cfg: StorefrontConfig, data: PartData, lang: Lang, sells: Sells, compact: boolean): (s: SectionConfig) => boolean {
  const shop = shopAt(cfg, data, lang, sells, compact);
  return (s) => emptyForCustomers(s, data, lang, sells, shop);
}
/** Whether the store puts the see-through header over its cover (config.ts coverUnderHeader) in any language it shows
    (`langs`: an Arabic-only store's Arabic, else both) at either screen size, each with its own empty blocks (partEmptyAt):
    the designer offers the switch then, so a block empty in one language only never hides it while the store uses it */
export function coverFirstAnywhere(cfg: StorefrontConfig, data: PartData, langs: Lang[], sells: Sells): boolean {
  return langs.some((l) => [false, true].some((c) => coverUnderHeader(cfg, c, partEmptyAt(cfg, data, l, sells, c))));
}

/* the label over a block with nothing in it yet, in the designer only (renderSection) */
const emptyTag = { en: "Empty – not shown in your store", ar: "فارغ – لا يظهر في متجرك" };
/** «يظهر على» / "Show on": the marker of a block shown on one screen size only (the designer's preview and its block list) */
export const showOnWords = { en: { phone: "Phone only", computer: "Computer only" }, ar: { phone: "على الجوال فقط", computer: "على الكمبيوتر فقط" } };
/** Whether a block is drawn here: on, and at this screen size (config.ts drawnAt, the one rule every reader of blocks
    uses: the store as it lays itself out, ctx.compact; the designer draws every block that is on, marked) */
const shownHere = (s: SectionConfig, ctx: Ctx) => drawnAt(s, ctx.compact, !!ctx.design);

/** One section of the page. first: it is the first section shown, so its pictures load first (fetchPriority high) and
    pictures of the later sections wait until they come near the screen (StorefrontTheme.tsx passes it) */
export function renderSection(s: SectionConfig, ctx: Ctx, first = false, /* the home page's sections: a sign-up he put inside the footer is drawn there (footerSignups), not here */ home = false) {
  if (!shownHere(s, ctx)) return null;
  /* where it is drawn (config.ts drawnWhere): a sign-up he put inside the footer is drawn there (footerSignups), not in its
     place, in the designer too; a welcome pop-up (welcomeSignup) is not drawn in its place on the store, and the designer
     shows it there, saying so (after the page's first block: config.ts homeOrder). A page's own sign-up is in its place. */
  const where = drawnWhere(s, home);
  if (where === "footer" || (where === "popup" && !ctx.design)) return null;
  /* a block with nothing in it yet (emptyForCustomers): the store leaves it out; the designer draws it with a label that
     says so (decision #30) */
  const empty = emptyForCustomers(s, ctx.data, ctx.lang, ctx.sells, ctx.shop ?? "");
  if (empty && !ctx.design) return null;
  /* a store with no products yet: only its main products block says so (two of them said "No products" twice) */
  if (home && !ctx.design && s.type === "products" && !ctx.data.products.length && ctx.shop && s.id !== ctx.shop) return null;
  /* a block shown only on a phone or only on a computer: the designer marks it (decision #64) */
  const showOn = ctx.design && s.showOn ? showOnWords[ctx.lang][s.showOn] : "";
  if (empty || showOn || where === "popup") {
    return (
      <div key={s.id}>
        {(empty || showOn) && (
          <div className="mx-4 mt-3 flex flex-wrap gap-1.5">
            {empty && <p className="w-fit rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">{emptyTag[ctx.lang]}</p>}
            {showOn && <p className="w-fit rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold text-onink">{showOn}</p>}
          </div>
        )}
        {where === "popup" && (
          <p className="mx-4 mt-4 rounded-lg border border-dashed border-sf-text/30 px-3 py-2 text-center text-xs font-semibold opacity-80">
            {ctx.lang === "ar" ? "يراه العملاء نافذةً منبثقة بعد ثوانٍ من أول زيارة، لا في هذا المكان" : "Customers see this as a pop-up a few seconds into their first visit, not here"}
          </p>
        )}
        <SectionView s={s} ctx={ctx} first={first} />
      </div>
    );
  }
  return <SectionView key={s.id} s={s} ctx={ctx} first={first} />;
}

/** «نافذة ترحيب» / "Welcome pop-up": the first home page sign-up he set to pop up (newsletter.welcome), drawn inside the
    store's pop-up box (StorefrontTheme decides when: once per browser, a few seconds into the first visit) */
export function welcomeSignup(sections: SectionConfig[], ctx: Ctx): React.ReactNode {
  const s = sections.find((x) => shownHere(x, ctx) && drawnWhere(x, true) === "popup");
  /* the pop-up is as narrow as a phone: a theme can ask for the phone's layout in it */
  return s ? <SectionView key={s.id} s={s} ctx={ctx.config.theme.fx?.includes("popStack") ? { ...ctx, compact: true } : ctx} first={false} /> : null;
}

/* whether the block is drawn inside the footer (a sign-up he put there): it takes the footer's colors */
const InFooter = createContext(false);
/** The sign-ups he put inside the footer (Newsletter «داخل تذييل الصفحة»), drawn at the top of the footer on every page */
export function footerSignups(sections: SectionConfig[], ctx: Ctx): React.ReactNode {
  const list = sections.filter((s) => shownHere(s, ctx) && drawnWhere(s, true) === "footer");
  if (!list.length) return null;
  return <InFooter.Provider value={true}>{list.map((s) => <SectionView key={s.id} s={s} ctx={ctx} first={false} />)}</InFooter.Provider>;
}

/* whether the section being drawn is the first one shown on the page (renderSection) */
const FirstSection = createContext(false);
const FIRST_IMG = { fetchPriority: "high" } as const;
const LATER_IMG = { loading: "lazy", decoding: "async" } as const;
/** How a section's pictures load: the first section's at once and first, a later section's only near the screen */
function useImgLoad() {
  return useContext(FirstSection) ? FIRST_IMG : LATER_IMG;
}

/* One section. It draws again only when its own settings or what all sections share (ctx) change, not when another section is edited. */
const SectionView = memo(function SectionView({ s, ctx, first }: { s: SectionConfig; ctx: Ctx; first: boolean }) {
  const inner = (() => {
    switch (s.type) {
      case "hero":
        return <Hero id={s.id} s={s.settings} ctx={ctx} />;
      case "perks":
        return <Perks s={s.settings} ctx={ctx} />;
      case "featured":
        return <Featured s={s.settings} ctx={ctx} />;
      case "discounts":
        return <Discounts s={s.settings} ctx={ctx} />;
      case "products":
        return <Products s={s.settings} ctx={ctx} />;
      case "slides":
        return <Slides s={s.settings} ctx={ctx} />;
      case "tiles":
        return <Tiles s={s.settings} ctx={ctx} />;
      case "banners":
        return <Banners s={s.settings} ctx={ctx} />;
      case "ribbon":
        return <Ribbon s={s.settings} ctx={ctx} />;
      case "chips":
        return <Chips id={s.id} s={s.settings} ctx={ctx} />;
      case "newsletter":
        return <Newsletter id={s.id} s={s.settings} ctx={ctx} />;
      case "contact":
        return <Contact id={s.id} s={s.settings} ctx={ctx} />;
      case "video":
        return <VideoBlock id={s.id} s={s.settings} ctx={ctx} />;
      case "faq":
        return <FaqBlock id={s.id} s={s.settings} ctx={ctx} />;
      case "collection":
        return <Collection s={s.settings} ctx={ctx} />;
      case "reviews":
        return <Reviews s={s.settings} ctx={ctx} />;
      case "text":
        return <TextBlock id={s.id} s={s.settings} ctx={ctx} />;
    }
  })();
  return (
    <Movers id={s.id} moves={s.type === "chips" ? rowMoves(s.moves) : s.moves} pics={s.pics} subFont={s.subFont} like={s.like} design={ctx.design} lang={ctx.lang} flat={s.type === "hero"}>
      <Selectable id={s.id} name={sectionNames[ctx.lang][s.type]} ctx={ctx}>
        <FirstSection.Provider value={first}>
          <SectionTitleLook.Provider value={s.titleLook}>
            {s.bg && stopsOf(s.bg).length ? (
              /* his background for the whole block (Section background), reaching the browser's edges like the other bands; the
                 words inside take colors that read on it, and flat cards sit on it */
              <section data-band style={{ ...bleed("0px"), background: s.bg, ...surfaceInk(ctx, s.bg), ["--sf-bg" as string]: stopsOf(s.bg)[0] }}>
                <CardBehind.Provider value={s.bg}>{inner}</CardBehind.Provider>
              </section>
            ) : inner}
          </SectionTitleLook.Provider>
        </FirstSection.Provider>
      </Selectable>
    </Movers>
  );
});

/** The colored buttons keep to their row: a free move saved for one of them before (it left that button on top of another,
    also on the live store) is left out, so the row lines up again. */
function rowMoves(moves?: SectionMoves): SectionMoves | undefined {
  if (!moves) return moves;
  const kept = Object.fromEntries(Object.entries(moves).filter(([k]) => !k.startsWith("btn:"))) as SectionMoves;
  return Object.keys(kept).length ? kept : undefined;
}

/* What can be moved, by kind: a picture made of several pieces that moves as one (marked data-move, like the hero's
   cards), one card of such a group (data-move-item, once he has gone into the group), titles, lines of text, pictures
   and buttons */
const MOVE_KINDS: [string, string][] = [["box", "[data-move]"], ["card", "[data-move-item]"], ["h", "h1,h2,h3,h4"], ["p", "p"], ["img", "img"], ["btn", "a,button"]];
const MOVE_ALL = MOVE_KINDS.map(([, q]) => q).join(",");

/** A piece's name in the section ("p:1": its second line of text), and what moves with it: the frame or box it sits alone
    in, so a picture does not just slide inside its frame */
function moveKey(root: HTMLElement, el: HTMLElement): string | null {
  for (const [kind, q] of MOVE_KINDS) {
    if (!el.matches(q)) continue;
    const i = Array.from(root.querySelectorAll(q)).indexOf(el);
    return i < 0 ? null : `${kind}:${i}`;
  }
  return null;
}
function moveTarget(root: HTMLElement, key: string): HTMLElement | null {
  const [kind, n] = key.split(":");
  const q = MOVE_KINDS.find(([k]) => k === kind)?.[1];
  let el = q ? (root.querySelectorAll(q)[Number(n)] as HTMLElement | undefined) ?? null : null;
  /* the piece moves with the wrapper it sits alone in (a picture's frame, the box that is clicked to edit a title), so
     nothing of it, like that box's dashed edge, stays behind */
  if (el) while (el.parentElement && el.parentElement !== root && el.parentElement.children.length === 1 && el.parentElement.tagName !== "SECTION") el = el.parentElement;
  return el;
}

/** A section whose words and pictures he can move anywhere in the designer (sideways, up and down), like a text box in Word:
    the box moves, and the alignment he chose still lines the words up inside it (the box shows as a dashed line under the
    mouse). While dragging, purple lines show when its edges or middle line up with the section's, and it snaps to them
    (hold Alt to move freely). The store shows them where he left them. Double-click one to put it back.
    A group of product cards goes one level at a time, like Figma: a drag moves the whole group; a double-click goes into it
    (a dashed line around it), where a drag moves the one card (its frame); a double-click on a card's picture then edits
    the picture inside its frame. Escape, or a press outside the group, comes back out.
    flat (the main cover): its pieces only slide sideways, so they always sit at the height the cover's layout gives them;
    an up or down move saved before that is left out. */
function Movers({ id, like, moves, pics, subFont, design, lang, flat, children }: { id: string; /* a copied block: the block it was copied from, whose look in the theme it has */ like?: string; moves?: SectionMoves; pics?: Record<string, PicEdit>; subFont?: HeroFont; design?: Design; lang: Lang; flat?: boolean; children: React.ReactNode }) {
  const flatRef = useRef(flat);
  flatRef.current = flat;
  const root = useRef<HTMLDivElement>(null);
  const live = useRef(moves);
  live.current = moves;
  const livePics = useRef(pics);
  livePics.current = pics;
  /* the picture being edited inside its frame (double-click), by its place in the section */
  const [editing, setEditing] = useState<string | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;
  /* the group of cards he went into (double-click), by its key ("box:0"): a drag there moves one card, not the group */
  const [inside, setInside] = useState<string | null>(null);
  const insideRef = useRef(inside);
  insideRef.current = inside;
  useEffect(() => {
    const el = root.current;
    if (!inside || !el) return;
    const group = el.querySelectorAll<HTMLElement>("[data-move]")[Number(inside.split(":")[1])];
    if (!group) return setInside(null);
    group.dataset.inside = "";
    /* a press anywhere outside the group (not while its picture is being edited), or Escape, comes back out */
    const off = (ev: PointerEvent) => { if (!editingRef.current && !group.contains(ev.target as Node)) setInside(null); };
    const esc = (ev: KeyboardEvent) => { if (ev.key === "Escape" && !editingRef.current) setInside(null); };
    window.addEventListener("pointerdown", off, true);
    window.addEventListener("keydown", esc);
    return () => {
      delete group.dataset.inside;
      window.removeEventListener("pointerdown", off, true);
      window.removeEventListener("keydown", esc);
    };
  }, [inside]);
  /* put every moved piece where he left it (again after the section draws, its size changes or its pieces change) */
  const place = () => {
    const el = root.current;
    if (!el) return;
    const w = el.offsetWidth;
    el.querySelectorAll<HTMLElement>("[data-mv], [data-pe]").forEach((x) => { x.style.translate = ""; x.style.rotate = ""; x.style.scale = ""; delete x.dataset.mv; delete x.dataset.mvpx; delete x.dataset.mvpy; delete x.dataset.pe; });
    for (const [k, m] of Object.entries(live.current ?? {})) {
      const t = moveTarget(el, k);
      if (!t) continue;
      const { x } = moveXY(m);
      const y = flatRef.current ? 0 : moveXY(m).y;
      t.dataset.mv = k;
      t.dataset.mvpx = String((x / 100) * w);
      t.dataset.mvpy = String(y);
      t.style.translate = `${(x / 100) * w}px ${y}px`;
    }
    /* a picture edited inside its frame: its own move, stretch and turn, on top of a slide of the same picture */
    const imgs = el.querySelectorAll<HTMLElement>("img");
    for (const [k, v] of Object.entries(livePics.current ?? {})) {
      const img = imgs[Number(k.split(":")[1])];
      if (img) { img.dataset.pe = k; picOn(img, v); }
    }
  };
  useEffect(place);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(() => place());
    ro.observe(el);
    const mo = new MutationObserver((list) => { if (list.some((m) => m.type === "childList")) place(); });
    mo.observe(el, { childList: true, subtree: true });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, []);
  const save = design?.moveBit;
  const lastPress = useRef<{ key: string; at: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    const el = root.current;
    /* while a picture is edited inside its frame, the picture editor has the mouse */
    if (!save || !el || e.button !== 0 || editingRef.current) return;
    const target = e.target as HTMLElement;
    const now = Date.now();
    /* a second press on the same thing right after the first (the preview draws again between the two presses, so the
       browser's own double-click does not reach it) */
    const again = (k: string | null) => !!k && !!lastPress.current && lastPress.current.key === k && now - lastPress.current.at < 400;
    /* the group of cards the press is in, and whether he already went into it */
    const group = target.closest<HTMLElement>("[data-move]");
    const groupKey = group && el.contains(group) ? moveKey(el, group) : null;
    const isIn = !!groupKey && insideRef.current === groupKey;
    const img = target.closest("img") as HTMLElement | null;
    const imgKey = img && el.contains(img) ? `img:${Array.from(el.querySelectorAll<HTMLElement>("img")).indexOf(img)}` : null;
    /* a double-click on a group goes into it: from now on a drag there moves one card */
    if (groupKey && !isIn && again(groupKey)) {
      lastPress.current = null;
      e.preventDefault();
      e.stopPropagation();
      setInside(groupKey);
      return;
    }
    /* a double-click on a picture (one on its own, or a card's once inside its group) goes into it, like Figma: the frame
       stays and the picture inside can be moved, stretched and turned */
    if (imgKey && design?.editPic && (!groupKey || isIn) && again(imgKey)) {
      lastPress.current = null;
      e.preventDefault();
      e.stopPropagation();
      setEditing(imgKey);
      return;
    }
    const hit = (isIn ? target.closest("[data-move-item]") : group ?? target.closest(MOVE_ALL)) as HTMLElement | null;
    /* the colored buttons of a row are dragged to another place in their row instead */
    if (!hit || !el.contains(hit) || hit.closest("[draggable=true], [data-reorder]")) return;
    const key = moveKey(el, hit);
    const t = key && moveTarget(el, key);
    if (!key || !t) return;
    /* a double-click on any other piece (a card's name inside its group too) puts it back */
    if (again(key)) {
      lastPress.current = null;
      if (live.current?.[key] !== undefined) save(id, key, null);
      return;
    }
    /* what a second press would be on: the group (to go into it), a picture (to edit it), or the piece (to put it back) */
    lastPress.current = { key: groupKey && !isIn ? groupKey : imgKey ?? key, at: now };
    if (img) e.preventDefault();
    const w = el.offsetWidth;
    /* the preview may be shown smaller than it is */
    const scale = el.getBoundingClientRect().width / w || 1;
    const start = flat ? { x: moveXY(live.current?.[key]).x, y: 0 } : moveXY(live.current?.[key]);
    /* it stays inside what holds it: the card it sits in (one that cuts off what spills out), or the section */
    let box: HTMLElement = el;
    for (let a = t.parentElement; a && a !== el; a = a.parentElement) if (getComputedStyle(a).overflow !== "visible") { box = a; break; }
    const outer = box.getBoundingClientRect();
    /* words: what counts is the words themselves, not the whole width of their line */
    const range = document.createRange();
    const words = t.matches("h1,h2,h3,h4,p") ? t : /^(h|p):/.test(key) ? t.querySelector<HTMLElement>("h1,h2,h3,h4,p") : null;
    if (words) range.selectNodeContents(words);
    const r = words ? range.getBoundingClientRect() : t.getBoundingClientRect();
    const minDx = outer.left - r.left, maxDx = outer.right - r.right;
    const minDy = outer.top - r.top, maxDy = outer.bottom - r.bottom;
    const keepIn = (d: number, lo: number, hi: number) => Math.max(Math.min(d, Math.max(0, hi)), Math.min(0, lo));
    const x0 = e.clientX, y0 = e.clientY;
    let at = start, moved = false;
    /* while dragging, a dashed box keeps the place it started from, to see how far it went; it goes when he lets go */
    const was = t.getBoundingClientRect();
    let ghost: HTMLDivElement | null = null;
    /* the guides, like Figma's: a purple line where its left, middle or right (top, middle or bottom) lines up with the
       box's, and how far it moved next to it; they go when he lets go */
    const lines = [document.createElement("div"), document.createElement("div")];
    const tag = document.createElement("div");
    const SNAP = 6;
    const snapTo = (d: number, lo: number, size: number, from: number, to: number) => {
      const marks = [from, (from + to) / 2, to];
      let best: { d: number; at: number } | null = null;
      for (const g of marks) for (const p of [lo + d, lo + d + size / 2, lo + d + size]) {
        const off = g - p;
        if (Math.abs(off) <= SNAP && (!best || Math.abs(off) < Math.abs(best.d - d))) best = { d: d + off, at: g };
      }
      return best;
    };
    const move = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < 4 && Math.abs(ev.clientY - y0) < 4) return;
      let dx = keepIn(ev.clientX - x0, minDx, maxDx);
      /* the main cover: sideways only */
      let dy = flat ? 0 : keepIn(ev.clientY - y0, minDy, maxDy);
      if (!moved) {
        ghost = document.createElement("div");
        Object.assign(ghost.style, { position: "fixed", left: `${was.left}px`, top: `${was.top}px`, width: `${was.width}px`, height: `${was.height}px`, border: "1px dashed rgb(var(--primary) / 0.8)", borderRadius: getComputedStyle(t).borderRadius || "6px", pointerEvents: "none", zIndex: "60" });
        document.body.appendChild(ghost);
        for (const l of lines) { Object.assign(l.style, { position: "fixed", background: "rgb(var(--primary))", pointerEvents: "none", zIndex: "61", display: "none" }); document.body.appendChild(l); }
        Object.assign(tag.style, { position: "fixed", padding: "2px 6px", borderRadius: "4px", background: "rgb(var(--ink))", color: "rgb(var(--on-ink))", font: "600 11px/16px ui-sans-serif, system-ui, sans-serif", whiteSpace: "nowrap", direction: "ltr", pointerEvents: "none", zIndex: "62" });
        tag.dataset.moveTag = "";
        document.body.appendChild(tag);
      }
      moved = true;
      /* snap to the box's edges and middle when close, unless he holds Alt */
      const sx = ev.altKey ? null : snapTo(dx, r.left, r.width, outer.left, outer.right);
      const sy = ev.altKey || flat ? null : snapTo(dy, r.top, r.height, outer.top, outer.bottom);
      if (sx) dx = keepIn(sx.d, minDx, maxDx);
      if (sy) dy = keepIn(sy.d, minDy, maxDy);
      Object.assign(lines[0].style, sx ? { display: "block", left: `${sx.at - 0.5}px`, top: `${outer.top}px`, width: "1px", height: `${outer.height}px` } : { display: "none" });
      Object.assign(lines[1].style, sy ? { display: "block", left: `${outer.left}px`, top: `${sy.at - 0.5}px`, width: `${outer.width}px`, height: "1px" } : { display: "none" });
      lines[0].dataset.guide = sx ? "x" : "";
      lines[1].dataset.guide = sy ? "y" : "";
      at = { x: Math.round((start.x + ((dx / scale) / w) * 100) * 10) / 10, y: Math.round(start.y + dy / scale) };
      const px = Math.round((at.x / 100) * w);
      t.style.translate = `${(at.x / 100) * w}px ${at.y}px`;
      t.style.outline = "2px dashed rgb(var(--primary))";
      t.style.outlineOffset = "4px";
      /* how far it is from where it belongs, in the section's own pixels */
      tag.textContent = flat ? `x ${String(px).replace("-", "−")} px` : `x ${String(px).replace("-", "−")} · y ${String(at.y).replace("-", "−")} px`;
      const top = r.top + dy - 28;
      Object.assign(tag.style, { left: `${r.left + dx}px`, top: `${top < 4 ? r.bottom + dy + 10 : top}px` });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      ghost?.remove();
      for (const l of lines) l.remove();
      tag.remove();
      t.style.outline = "";
      t.style.outlineOffset = "";
      if (!moved) return;
      /* the drag is not also a click on what is under it (when he lets go off the piece there is no such click, so the
         next real click, on Save for one, is not swallowed either) */
      const swallow = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 100);
      save(id, key, at.x === 0 && at.y === 0 ? null : at);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const editImg = editing ? (root.current?.querySelectorAll<HTMLElement>("img")[Number(editing.split(":")[1])] ?? null) : null;
  return (
    <div ref={root} data-sf={like ?? id} data-sf-copy={like ? id : undefined} data-subfont={subFont || undefined} style={subFont ? ({ "--sub-font": heroTitleFamily(subFont) } as React.CSSProperties) : undefined} onPointerDownCapture={save ? down : undefined} data-flat={save && flat ? "" : undefined} className={save ? "sf-movers" : undefined}>
      {children}
      {editing && editImg && design?.editPic && createPortal(
        <PicEditor
          img={editImg}
          lang={lang}
          value={pics?.[editing] ?? { x: 0, y: 0, sx: 1, sy: 1, r: 0 }}
          onSave={(v) => design.editPic?.(id, editing, v)}
          onClose={() => setEditing(null)}
        />,
        document.body,
      )}
    </div>
  );
}

/* a picture's own move, stretch and turn (a move of the same picture, data-mvpx and data-mvpy, stays under it) */
function picOn(img: HTMLElement, v: PicEdit) {
  const mv = Number(img.dataset.mvpx || 0), mvy = Number(img.dataset.mvpy || 0);
  img.style.translate = `calc(${mv}px + ${v.x}%) calc(${mvy}px + ${v.y}%)`;
  img.style.rotate = `${v.r}deg`;
  img.style.scale = `${v.sx} ${v.sy}`;
}

const picCopy = {
  en: { done: "Done", reset: "Reset", turn: "Turn (drag sideways, or type the degrees)", hint: "Drag to move, the corners and sides to stretch, the round handle to turn" },
  ar: { done: "تم", reset: "إعادة", turn: "التدوير (اسحب يمينًا ويسارًا أو اكتب الدرجات)", hint: "اسحب للتحريك، والزوايا والجوانب للتمديد، والمقبض الدائري للتدوير" },
};

/** Editing a picture inside its frame, like Figma: the frame stays (dashed), the picture gets a box with handles. Drag
    inside to move it, a corner to stretch both ways, a side to stretch one way, the round handle above to turn it. The whole
    picture shows faded where the frame cuts it off, and moves with it. A small bar at the top right turns it (drag its icon
    sideways, or type the degrees), puts it back, or ends. Esc or a click outside ends too. */
function PicEditor({ img, lang, value, onSave, onClose }: { img: HTMLElement; lang: Lang; value: PicEdit; onSave: (v: PicEdit | null) => void; onClose: () => void }) {
  const c = picCopy[lang];
  const [v, setV] = useState(value);
  const vRef = useRef(v);
  vRef.current = v;
  const [, redraw] = useState(0);
  useEffect(() => setV(value), [value]);
  /* follow the picture every frame while it is edited: the page may scroll or change size, and the picture may still be
     playing its entrance (the cards pop in when the banner is clicked) */
  useEffect(() => {
    let raf = 0;
    const tick = () => { redraw((n) => n + 1); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  /* where the picture sits before its own move, stretch and turn (measured with them taken off for a moment) */
  const keep = [img.style.translate, img.style.rotate, img.style.scale];
  img.style.translate = img.dataset.mvpx ? `${img.dataset.mvpx}px ${img.dataset.mvpy || 0}px` : "";
  img.style.rotate = "";
  img.style.scale = "";
  const box = img.getBoundingClientRect();
  [img.style.translate, img.style.rotate, img.style.scale] = keep;
  /* the frame: the nearest box that cuts the picture off, or what holds it */
  let frameEl: HTMLElement | null = img.parentElement;
  for (let a = img.parentElement; a; a = a.parentElement) if (getComputedStyle(a).overflow !== "visible") { frameEl = a; break; }
  const frame = (frameEl ?? img).getBoundingClientRect();
  /* the preview may be shown smaller than it is */
  const k = img.offsetWidth ? box.width / img.offsetWidth : 1;
  /* kept at once (not only on the next draw), so letting go saves the very last position */
  const show = (n: PicEdit) => { vRef.current = n; setV(n); picOn(img, n); };
  const drag = (e: React.PointerEvent, how: "move" | "rotate" | { ax: -1 | 0 | 1; ay: -1 | 0 | 1 }) => {
    e.preventDefault();
    e.stopPropagation();
    const start = vRef.current;
    const x0 = e.clientX, y0 = e.clientY;
    const cx = box.left + box.width / 2 + (start.x / 100) * box.width, cy = box.top + box.height / 2 + (start.y / 100) * box.height;
    const a0 = Math.atan2(y0 - cy, x0 - cx);
    const rad = (start.r * Math.PI) / 180;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (how === "move") return show({ ...start, x: Math.round((start.x + (dx / box.width) * 100) * 10) / 10, y: Math.round((start.y + (dy / box.height) * 100) * 10) / 10 });
      if (how === "rotate") {
        let r = start.r + ((Math.atan2(ev.clientY - cy, ev.clientX - cx) - a0) * 180) / Math.PI;
        if (ev.shiftKey) r = Math.round(r / 15) * 15;
        const n = { ...start, r: Math.round(((r + 540) % 360) - 180) };
        setDeg(String(n.r));
        return show(n);
      }
      /* the pull along the picture's own sides (it may be turned); it grows on both sides, from its middle */
      const lx = dx * Math.cos(rad) + dy * Math.sin(rad), ly = -dx * Math.sin(rad) + dy * Math.cos(rad);
      const clampS = (n: number) => Math.round(Math.max(0.05, Math.min(10, n)) * 1000) / 1000;
      show({ ...start, sx: how.ax ? clampS(start.sx + (2 * how.ax * lx) / box.width) : start.sx, sy: how.ay ? clampS(start.sy + (2 * how.ay * ly) / box.height) : start.sy });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      onSave(vRef.current);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  /* the degrees as typed in the small box (it may be half typed, like "-") */
  const [deg, setDeg] = useState(String(value.r));
  const norm = (r: number) => Math.round(((r % 360) + 540) % 360) - 180;
  /* typing: the box keeps what he typed until he leaves it; dragging: the box follows */
  const setTurn = (r: number, save = true, typed = false) => { const n = { ...vRef.current, r: norm(r) }; show(n); if (!typed) setDeg(String(n.r)); if (save) onSave(n); };
  const scrub = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX, r0 = vRef.current.r;
    const move = (ev: PointerEvent) => { let r = r0 + (ev.clientX - x0); if (ev.shiftKey) r = Math.round(r / 15) * 15; setTurn(r, false); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); onSave(vRef.current); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const handle = (ax: -1 | 0 | 1, ay: -1 | 0 | 1) => (
    <span
      key={`${ax}${ay}`}
      onPointerDown={(e) => drag(e, { ax, ay })}
      className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-primary bg-white"
      style={{ left: `${50 + ax * 50}%`, top: `${50 + ay * 50}%`, cursor: ax && ay ? (ax === ay ? "nwse-resize" : "nesw-resize") : ax ? "ew-resize" : "ns-resize" }}
    />
  );
  return (
    <div className="fixed inset-0 z-[70]" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {/* the frame stays where it is */}
      <div className="pointer-events-none fixed border border-dashed border-primary/70" style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }} />
      {/* the picture: its box moves, stretches and turns with it */}
      <div
        onPointerDown={(e) => drag(e, "move")}
        className="fixed cursor-move border border-primary shadow-[0_0_0_1px_rgba(255,255,255,0.6)]"
        style={{ left: box.left, top: box.top, width: box.width, height: box.height, translate: `${v.x}% ${v.y}%`, rotate: `${v.r}deg`, scale: `${v.sx} ${v.sy}`, transformOrigin: "50% 50%" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={(img as HTMLImageElement).currentSrc || (img as HTMLImageElement).src} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none opacity-35" style={{ objectFit: (getComputedStyle(img).objectFit as React.CSSProperties["objectFit"]) || "cover" }} />
        {handle(-1, -1)}{handle(0, -1)}{handle(1, -1)}{handle(-1, 0)}{handle(1, 0)}{handle(-1, 1)}{handle(0, 1)}{handle(1, 1)}
        {/* the turning handle, above the top side */}
        <span className="absolute left-1/2 top-0 h-5 w-px -translate-y-full bg-primary" />
        <span onPointerDown={(e) => drag(e, "rotate")} title={c.hint} className="absolute left-1/2 top-0 h-3.5 w-3.5 -translate-x-1/2 -translate-y-[calc(100%+1.25rem)] cursor-grab rounded-full border border-primary bg-white" />
      </div>
      {/* its size, under the picture */}
      <span className="pointer-events-none fixed rounded bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-onink" style={{ left: box.left + box.width / 2, top: box.bottom + 8, translate: "-50% 0" }} dir="ltr">
        {Math.round((box.width / k) * v.sx)} × {Math.round((box.height / k) * v.sy)}{v.r ? ` · ${v.r}°` : ""}
      </span>
      {/* the small bar at the top right of the frame */}
      <div className="fixed flex items-center gap-1 rounded-xl bg-[#1e1e1e] p-1 text-white shadow-2xl" style={{ left: frame.right, top: frame.top - 8, translate: "-100% -100%" }}>
        {/* the turn, like Figma: drag the icon sideways to turn it a degree at a time (Shift: 15° steps), or type the degrees */}
        <span className="flex h-8 items-center rounded-lg bg-white/10 ps-0.5 pe-2">
          <span onPointerDown={scrub} title={c.turn} aria-hidden className="grid h-7 w-7 cursor-ew-resize touch-none place-items-center rounded-md hover:bg-white/15">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></svg>
          </span>
          <input
            type="number"
            dir="ltr"
            min={-180}
            max={180}
            value={deg}
            onChange={(e) => { setDeg(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() !== "" && Number.isFinite(n)) setTurn(n, false, true); }}
            onBlur={() => { setDeg(String(vRef.current.r)); onSave(vRef.current); }}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            aria-label={c.turn}
            className="w-11 bg-transparent text-end text-xs font-semibold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
          <span className="text-xs text-white/70">°</span>
        </span>
        <button type="button" onClick={() => { const n = { x: 0, y: 0, sx: 1, sy: 1, r: 0 }; show(n); setDeg("0"); onSave(null); }} className="h-8 rounded-lg px-2.5 text-xs font-semibold hover:bg-white/15">{c.reset}</button>
        <button type="button" onClick={onClose} className="h-8 rounded-lg bg-ink px-3 text-xs font-bold text-onink hover:bg-deep">{c.done}</button>
      </div>
    </div>
  );
}
