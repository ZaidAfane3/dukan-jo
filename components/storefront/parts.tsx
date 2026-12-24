"use client";

import { useState } from "react";
import { focusStyle } from "../FocusPicker";
import { noPhotoHue, ProductPhoto } from "./NoPhoto";
import { pictureProps } from "../picture";
import { initialOf } from "../safe";
import { lineMost, ORDER_LIMITS, UNLIMITED_STOCK, unitPrice } from "../safeOrder";
import type { Lang } from "../content";
import type { LogoConfig, MarkKey } from "./config";
import type { StoreProduct } from "./useStoreData";
import { moneyText } from "../moneyText";

/* Small pieces shared by the storefront sections: icons, product picture, copy. */

/** The most of one product (or one size: `stock`) a basket takes: its stock, or for a product with no limit the most
    one order takes (safeOrder lineMost) */
export const basketMost = (stock: number) => lineMost(stock);
/** Said once the basket holds that most (the card, the cart and the product page): only so many are left, or for a
    product with no limit the most one order takes */
export const mostWords = (stock: number, lang: Lang) =>
  stock >= UNLIMITED_STOCK
    ? lang === "ar" ? `الحد الأقصى ${ORDER_LIMITS.unlimitedQty} قطعة في الطلب الواحد` : `Up to ${ORDER_LIMITS.unlimitedQty} per order`
    : lang === "ar" ? `المتوفر ${stock} فقط` : `Only ${stock} available`;

/** The usual heading of a group in the sidebar (he can give it his own name in the designer) */
export function drawerHeading(kind: "categories" | "pages" | "links" | "custom", lang: Lang): string {
  if (kind === "categories") return copy[lang].categories;
  if (kind === "pages") return copy[lang].pages;
  if (kind === "custom") return lang === "ar" ? "روابط" : "Links";
  return lang === "ar" ? "روابط المتجر" : "Store links";
}

export const copy = {
  en: {
    search: "Search products",
    menu: "Sidebar",
    close: "Close",
    account: "Account",
    cart: "Cart",
    all: "All",
    add: "Add to cart",
    soldOut: "Out of stock",
    soldOutTag: "Out of stock",
    added: "Added",
    sale: "Sale",
    viewAll: "View all",
    categories: "Categories",
    pages: "Important links",
    contact: "Contact us",
    follow: "Follow us",
    noProducts: "No products",
    addHere: "Add your product here",
    sample: "Sample products. Yours appear here once you add them.",
    perks: [
      { t: "Fast delivery", d: "Irbid, Amman and Salt" },
      { t: "Secure payment", d: "Cards, CliQ or cash" },
      { t: "Easy returns", d: "Within 7 days" },
    ],
    made: "Made with Bastah",
    licenses: "Store licenses",
    certificate: { commercial: "Commercial registration no.", license: "Trade license no.", other: "Registration no." },
    rights: "All rights reserved",
    like: "Save",
    /* footer: the names of the networks (for screen readers), "opens in a new tab", a link to a page that is gone (designer only) */
    networks: { instagram: "Instagram", facebook: "Facebook", x: "X", youtube: "YouTube", snapchat: "Snapchat", tiktok: "TikTok" },
    newTab: "opens in a new tab",
    missingPage: "This page no longer exists: visitors will not see this link",
  },
  ar: {
    search: "ابحث عن منتج",
    menu: "القائمة الجانبية",
    close: "إغلاق",
    account: "حسابي",
    cart: "السلة",
    all: "الكل",
    add: "أضف إلى السلة",
    soldOut: "لقد نفدت الكمية",
    soldOutTag: "نفدت الكمية",
    added: "تمت الإضافة",
    sale: "تخفيض",
    viewAll: "عرض الكل",
    categories: "التصنيفات",
    pages: "روابط مهمة",
    contact: "تواصل معنا",
    follow: "تابعنا",
    noProducts: "لا توجد منتجات",
    addHere: "أضف منتجك هنا",
    sample: "منتجات تجريبية. ستظهر منتجاتك هنا بعد إضافتها.",
    perks: [
      { t: "توصيل سريع", d: "لكل مناطق الأردن" },
      { t: "دفع آمن", d: "بطاقة أو كليك أو نقدًا" },
      { t: "إرجاع سهل", d: "خلال 7 أيام" },
    ],
    made: "صُنع بواسطة بسطة",
    licenses: "رُخَص المتجر",
    certificate: { commercial: "سجل تجاري رقم", license: "رخصة مهن رقم", other: "رقم التسجيل" },
    rights: "جميع الحقوق محفوظة",
    like: "حفظ",
    networks: { instagram: "إنستغرام", facebook: "فيسبوك", x: "إكس", youtube: "يوتيوب", snapchat: "سناب شات", tiktok: "تيك توك" },
    newTab: "يفتح في نافذة جديدة",
    missingPage: "هذه الصفحة لم تعد موجودة: لن يرى الزوار هذا الرابط",
  },
} satisfies Record<Lang, unknown>;

export const currency = (lang: Lang) => (lang === "ar" ? "د.أ" : "JOD");
/** One way to write an amount everywhere in the store (cards, product page, cart, checkout, the order placed, search,
    deals), the same as on the merchant's pages (components/moneyText.ts): each amount on its own, a whole one without
    decimals ("22"), one with fils with two or three ("18.50", never "18.5"; "14.475", never cut to "14.48"), whatever the
    amounts shown next to it (a sale price and its old price, the lines of a total). */
export const money = (n: number) => moneyText(n);
/** The language the prices are shown in: the page's language, or the one the merchant chose for his prices */
export const priceLang = (mode: "auto" | "ar" | "en" | undefined, lang: Lang): Lang => (mode === "ar" ? "ar" : mode === "en" ? "en" : lang);
/** An amount for prices in `lang`. The digits are the Latin ones in both languages, as on every page of Bastah (the
    merchant's pages too), so prices, counts, order numbers and quantities never mix two sets of digits; only the
    currency's word follows the language (currency()). */
export const moneyIn = (n: number, _lang: Lang) => money(n);
/** A product sold for nothing (price or sale price 0) shows this word instead of "0 JOD", in the prices' language */
export const freeWord = (lang: Lang) => (lang === "ar" ? "مجانًا" : "Free");
export const priceOf = (p: StoreProduct) => unitPrice(p) ?? 0;

const base = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

export const icons = {
  menu: <svg {...base} className="h-5 w-5"><path d="M4 7h16M4 12h16M4 17h10" /></svg>,
  search: <svg {...base} className="h-5 w-5"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>,
  user: <svg {...base} className="h-5 w-5"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>,
  bag: <svg {...base} className="h-5 w-5"><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>,
  heart: <svg {...base} className="h-5 w-5"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.600-7 10-7 10Z" /></svg>,
  plus: <svg {...base} className="h-4 w-4" strokeWidth={2.2}><path d="M12 5v14M5 12h14" /></svg>,
  check: <svg {...base} className="h-4 w-4" strokeWidth={2.4}><path d="m5 12 5 5 9-10" /></svg>,
  truck: <svg {...base} className="h-5 w-5"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a1.500 1.500 0 1 0 0-.01M17 19a1.500 1.500 0 1 0 0-.01" /></svg>,
  shield: <svg {...base} className="h-5 w-5"><path d="M12 3 5 6v5c0 4.500 3 8 7 10 4-2 7-5.500 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>,
  gift: <svg {...base} className="h-5 w-5"><rect x="4" y="9" width="16" height="11" rx="2" /><path d="M12 9v11M4 13h16M12 9c-2.500 0-4-1-4-2.500S9.500 4 12 7c2.500-3 4-1.500 4 0S14.500 9 12 9Z" /></svg>,
  clock: <svg {...base} className="h-5 w-5"><circle cx="12" cy="12" r="8.500" /><path d="M12 7.500V12l3 2" /></svg>,
  chat: <svg {...base} className="h-5 w-5"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-5 4v-4a2 2 0 0 1-1-2V6Z" /></svg>,
  whatsapp: <svg {...base} className="h-4 w-4"><path d="M12 3a9 9 0 0 0-7.800 13.500L3 21l4.700-1.200A9 9 0 1 0 12 3Z" /><path d="M9 8.500c.300 2.800 2.700 5.200 5.500 5.500l1.200-1.300-1.800-1-.9.800c-.9-.4-1.700-1.200-2.100-2.100l.8-.9-1-1.800L9 8.500Z" /></svg>,
  telegram: <svg {...base} className="h-4 w-4"><path d="M21 4 3 11l5.500 2L10 19l3-3.500L18 19l3-15Z" /><path d="M8.500 13 21 4" /></svg>,
  mail: <svg {...base} className="h-4 w-4"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>,
  pin: <svg {...base} className="h-4 w-4"><path d="M12 21s7-6.100 7-11.500A7 7 0 0 0 5 9.500C5 14.900 12 21 12 21Z" /><circle cx="12" cy="9.500" r="2.500" /></svg>,
  returns: <svg {...base} className="h-5 w-5"><path d="M4 12a8 8 0 1 0 3-6.200M4 4v5h5" /></svg>,
  phone: <svg {...base} className="h-4 w-4"><path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1Z" /></svg>,
  close: <svg {...base} className="h-5 w-5"><path d="M6 6l12 12M18 6 6 18" /></svg>,
  arrow: <svg {...base} className="h-4 w-4 rtl:rotate-180"><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  social: [
    <svg key="ig" {...base} className="h-[18px] w-[18px]"><rect x="4" y="4" width="16" height="16" rx="4.500" /><circle cx="12" cy="12" r="3.500" /><path d="M16.800 7.200v.01" /></svg>,
    <svg key="fb" {...base} className="h-[18px] w-[18px]"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8Z" /></svg>,
    <svg key="x" {...base} className="h-[18px] w-[18px]"><path d="M5 5l14 14M19 5 5 19" /></svg>,
    <svg key="yt" {...base} className="h-[18px] w-[18px]"><rect x="3" y="6" width="18" height="12" rx="3.500" /><path d="m10.500 9.500 4 2.500-4 2.500Z" /></svg>,
    <svg key="sc" {...base} className="h-[18px] w-[18px]"><path d="M12 4c-2.800 0-4.500 2-4.500 4.500V10c-.8.200-1.500.600-2.500.600.600 1 1.500 1.200 2.400 1.300-.300 1.500-1.800 2.500-3 3 1.300.800 2.700.600 3.600 1 .500.600 1.200 1.600 4 1.600s3.500-1 4-1.600c.900-.400 2.300-.200 3.600-1-1.200-.500-2.700-1.500-3-3 .900-.100 1.800-.300 2.400-1.300-1 0-1.700-.400-2.500-.600V8.500C16.500 6 14.800 4 12 4Z" /></svg>,
    <svg key="tt" {...base} className="h-[18px] w-[18px]"><path d="M14 4v10.500a3.500 3.500 0 1 1-3.500-3.500M14 4c.400 2.500 2 4 4.500 4.200" /></svg>,
  ],
};

/** The picture of a product. Without a real photo (or when it fails to load) it is the one placeholder every page uses (NoPhoto):
    a soft wash in the product's color with a bag. `priority`: the page's main picture, loaded at once (ProductPhoto).
    `sizes`: how wide its box is (components/picture.ts PIC_SIZES; a product card's when not given). */
export function ProductImage({ p, className = "", flat = false, priority = false, sizes }: { p: StoreProduct; className?: string; flat?: boolean; priority?: boolean; sizes?: string }) {
  return <ProductPhoto src={p.image} hue={p.hue ?? noPhotoHue(p.id)} flat={flat} alt={p.name} className={className} imgStyle={focusStyle(p.focus)} priority={priority} sizes={sizes} />;
}

/** The style that puts a picture where he dragged it inside its frame (nothing when he never moved it) */
/** A picture that must always fill its frame (round pictures, tiles): moving it pans across the picture and zooming only enlarges,
    so no empty corner can ever show. x and y go from -50 to 50 (the picture moved that far toward the right or the bottom). */
export function picFill(p?: { x: number; y: number; zoom: number }): React.CSSProperties | undefined {
  if (!p || (p.x === 0 && p.y === 0 && p.zoom === 1)) return undefined;
  const ox = Math.max(0, Math.min(100, 50 - p.x));
  const oy = Math.max(0, Math.min(100, 50 - p.y));
  return { objectPosition: `${ox}% ${oy}%`, transform: `scale(${Math.max(1, p.zoom)})`, transformOrigin: `${ox}% ${oy}%` };
}

export function picStyle(p?: { x: number; y: number; zoom: number }): React.CSSProperties | undefined {
  if (!p || (p.x === 0 && p.y === 0 && p.zoom === 1)) return undefined;
  return { transform: `translate(${p.x}%, ${p.y}%) scale(${p.zoom})`, transformOrigin: "50% 50%" };
}

/** Readable text color on top of the brand color. */
/* A background the merchant chose: one color ("#ae72ff"), or a gradient from one color to another ("linear-gradient(135deg, #a, #b)") */
export const isGradient = (v?: string) => !!v && v.trim().startsWith("linear-gradient");
/** The colors of a gradient (or the one color), so text on it can be made readable */
export const fillColors = (v: string): string[] => (isGradient(v) ? v.match(/#[0-9a-f]{6}/gi) ?? [] : [v]);
export const gradientOf = (a: string, b: string) => `linear-gradient(135deg, ${a}, ${b})`;
/* A moving gradient: the two colors flow into each other slowly. It is written at -45deg, which the page's style sheet
   recognizes and animates (globals.css, "dk-flow"); a visitor who asked for less motion sees it still. */
export const flowingOf = (a: string, b: string) => `linear-gradient(-45deg, ${a}, ${b}, ${a}, ${b})`;
export const isFlowing = (v?: string) => !!v && v.trim().startsWith("linear-gradient(-45deg");

/* How light a color is (0 black … 1 white); null when it is not a six-digit hex code */
function lightness(hex: string): number | null {
  const v = (fillColors(hex)[0] ?? hex).trim().replace(/^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i, "#$1$1$2$2$3$3");
  const m = /^#?([0-9a-f]{6})$/i.exec(v);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/* White or dark text, whichever reads better on the color (mid greens and oranges get dark text). The dark is Bastah's
   Dark #1f0433 (it was espresso #1b120c, before that a teal-black); 0.0562 is its lightness + 0.05, so the two contrasts
   compared are the real ones. On the Lavender store color #ae72ff Dark reads at about 5.9:1, white at 3.2:1. */
export function onColor(hex: string): string {
  const lum = lightness(hex);
  if (lum === null) return "#ffffff";
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.0562 ? "#ffffff" : "#1f0433";
}

/** A color used for words (a sale price, a small label) that stays readable on the page: a color too close to the background
    (a bright yellow sale color on white) is mixed with the text color, the more the closer it is. */
export function readableOn(color: string, bg: string, text: string): string {
  const a = lightness(color), b = lightness(bg);
  if (a === null || b === null) return color;
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return ratio >= 4.5 ? color : `color-mix(in srgb, ${color} ${ratio >= 3 ? 55 : ratio >= 2 ? 40 : 25}%, ${text})`;
}

/** Sample logo marks the merchant can pick from. */
export const sampleMarks: Record<MarkKey, React.ReactNode> = {
  shop: <path d="M4 9 5.500 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6" />,
  bag: <g><path d="M5 8h14l-1 12H6L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></g>,
  star: <path d="m12 3 2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8L12 3Z" />,
  heart: <path d="M12 20s-7-4.400-7-10a4 4 0 0 1 7-2.600A4 4 0 0 1 19 10c0 5.600-7 10-7 10Z" />,
  leaf: <g><path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14" /><path d="M5 19c3-5 6-8 10-10" /></g>,
  bolt: <path d="M13 3 5 13h6l-1 8 8-10h-6l1-8Z" />,
};
export const markKeys = Object.keys(sampleMarks) as MarkKey[];

/* The merchant's logo picture alone in the header (LogoMark `alone`): as high as he set where that fits, else as wide as the
   room left and lower. Its shape is read from the picture once it is in; until then it is held inside a place of the full height. */
function LogoAlone({ src, size, pad, className, style }: { src: string; size: number; pad: number; className: string; style: React.CSSProperties }) {
  const [shape, setShape] = useState(0);
  const read = (el: HTMLImageElement | null) => { if (el?.complete && el.naturalWidth && el.naturalHeight) setShape(el.naturalWidth / el.naturalHeight); };
  const high = size - 2 * pad;
  /* at most 4 times as wide as it is high, as beside a name */
  const wide = Math.min(high * shape, size * 4 - 2 * pad);
  return (
    <span className={`flex min-w-0 items-center justify-center overflow-hidden ${className}`} style={{ maxWidth: `min(${size * 4}px, 100%)`, ...(shape ? {} : { height: size }), ...style }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={read} onLoad={(e) => read(e.currentTarget)} {...pictureProps(src, `${Math.min(1600, size * 8)}px`)} alt="" className="block object-contain" style={{ maxWidth: "100%", ...(shape ? { width: wide, height: "auto", aspectRatio: shape } : { width: "auto", height: high }) }} />
    </span>
  );
}

/** The store logo: the first letter of the name, a sample mark, or the merchant's own picture. */
export function LogoMark({ logo, name, className = "h-10 w-10 rounded-2xl text-lg", size, give = false, alone = false, tile = false }: { /* a picture with no store name beside it: it takes the room the header has left (never over the buttons),
   and its place gets lower with it, so the logo keeps its shape */ alone?: boolean; /* his uploaded picture sits on a
   small white tile, rounded like the store's corners (--sf-ri), so a see-through logo reads on any store colour (owner's
   decision #2, 17 Dec 2026): the store's header, side menu and footer ask for it */ tile?: boolean; /* a picture beside the store's name: it gives up width when the header is short of room (it stays its height, drawn
   smaller inside it, down to its height or 40% of the place), so the name always keeps room to show and is never pushed
   out under the buttons */ give?: boolean; logo: LogoConfig; name: string; className?: string; /* its height in px (the header's logo size): a picture keeps its own shape, as wide as it is (up to 4 times its height), so a wide logo is not shrunk into a square; a letter or a sample mark stays square */ size?: number }) {
  /* with a size, the size classes of className give way to it (its corners stay) */
  const cls = size ? className.split(" ").filter((c) => !/^(h|w|text)-/.test(c)).join(" ") : className;
  const base = `grid shrink-0 place-items-center overflow-hidden font-extrabold shadow-sm ${cls}`;
  const square: React.CSSProperties | undefined = size ? { width: size, height: size, fontSize: Math.round(size * 0.45) } : undefined;
  if (logo.kind === "image" && logo.image) {
    /* the tile keeps the logo's place the same size: the picture is drawn a little smaller inside it */
    const pad = tile ? (size ? Math.max(3, Math.round(size * 0.1)) : 4) : 0;
    const tileCls = tile ? " bg-white ring-1 ring-black/[0.06]" : "";
    const tileStyle: React.CSSProperties = tile ? { padding: pad, borderRadius: `min(var(--sf-ri, 8px), ${size ? Math.round(size * 0.3) : 12}px)` } : {};
    if (size && alone) return <LogoAlone src={logo.image} size={size} pad={pad} className={`${cls}${tileCls}`} style={tileStyle} />;
    if (size)
      return (
        /* a flex box with the picture's height given in pixels: in the grid box a picture's own width/height attributes and
           its percentage height drew it 4 times too big (a 40 px logo came out 160 × 160, over the header's buttons) */
        <span className={`flex items-center overflow-hidden ${give ? "min-w-0" : "shrink-0"} ${cls}${tileCls}`} style={{ height: size, maxWidth: size * 4, ...(give ? { minWidth: `min(${size}px, 40%)`, flexShrink: 100 } : {}), ...tileStyle }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img {...pictureProps(logo.image, `${Math.min(1600, size * 8)}px`)} alt="" className="block object-contain" style={{ height: size - 2 * pad, width: "auto", maxWidth: give ? "100%" : size * 4 - 2 * pad }} />
        </span>
      );
    return (
      /* without a tile his picture fills its place edge to edge: no line or padding around it (a dark logo got a white edge) */
      <span className={`${base}${tileCls}`} style={tileStyle}>
        {/* a stored logo is kept up to 1600 pixels wide: the small mark asks for a copy near its size (components/picture.ts) */}
        <img {...pictureProps(logo.image, "240px")} alt="" className="h-full w-full object-contain" />
      </span>
    );
  }
  if (logo.kind === "sample" && sampleMarks[logo.sample]) {
    return (
      <span className={base} style={{ ...square, background: "var(--sf-primary)", color: "var(--sf-on)" }}>
        <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {sampleMarks[logo.sample]}
        </svg>
      </span>
    );
  }
  return (
    <span className={base} style={{ ...square, background: "var(--sf-primary)", color: "var(--sf-on)" }}>
      {initialOf(name)}
    </span>
  );
}

/** The logo to show: "auto" means the picture uploaded in setup, if there is one. */
export function resolveLogo(logo: LogoConfig, setupLogo: string): LogoConfig {
  if (logo.kind !== "auto") return logo;
  return setupLogo ? { ...logo, kind: "image", image: setupLogo } : { ...logo, kind: "letter" };
}
