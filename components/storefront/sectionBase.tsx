"use client";

/* What every part of a store's pages is drawn with (sections.tsx and the files beside it): the store it is drawn for (Ctx),
   links, titles, colours that read on what they sit on, and the words he can press in the designer. */

import { cloneElement, createContext, Fragment, isValidElement, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import type { FreeShown } from "./Cart";
import { heroTitleFamily, type PicEdit, type SectionConfig, type TextKey, type SectionMove, type TextStyle, type StorefrontConfig, type TitleLook } from "./config";
import { copy, icons, isGradient, onColor, priceLang } from "./parts";
import { matchCategory, type StoreData, type StoreProduct } from "./useStoreData";
import { categoryOfLink, productOfLink } from "./categoryLinks";
import type { CategoryItem } from "./categories";
import { contrast, hex, legibleOn, mix, readsOn, stopsOf } from "./footerColors";
import { useSpots } from "./spotSignal";
import { isBlank } from "../safe";
import { sectionTitleSizeOf } from "./config";
import { currencyWord } from "../moneyText";
import type { Sells } from "./promises";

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
  /* the free delivery offer as the basket stands: how much more gets it, or why it doesn't (CartPanel onFree) */
  free?: FreeShown;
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

/* A small line in an elegant Latin italic (taglines such as "The Emerald Edit") */
/* Columns of one width that never cut a word in two: when a column would be narrower than its longest word, the last ones
   go to the next line (repeat(n, minmax(0, 1fr)) broke "Availability" in the middle on a phone). */
export const EVEN_COLUMNS = "flex flex-wrap [&>*]:min-w-min [&>*]:max-w-full [&>*]:flex-1";

export const latinItalic: React.CSSProperties = { fontFamily: "var(--font-elegant-latin), var(--font-elegant-ar), Georgia, serif", fontStyle: "italic", fontWeight: 400 };
/* The thin ring of the store color around round pictures */
export const ringColor = "color-mix(in srgb, var(--sf-primary) 40%, transparent)";

/* A size set on a wide screen, made smaller for a phone (big titles shrink more than small texts) */
export const scaled = (px: number, compact: boolean) => (compact ? (px > 40 ? Math.round(px * 0.55) : Math.round(px * 0.85)) : px);

/* How a text sits and looks when the merchant set it in its editor: right, center or left (the box moves too), bold, italic */
export const tx = (st?: TextStyle): React.CSSProperties =>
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
    ? text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/٬/g, ",").replace(/٫/g, ".").replace(latinDinar, dinarAs(currencyWord("ar"))).replace(arabicDinar, dinarAs(currencyWord("ar")))
    : text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/٬/g, ",").replace(/٫/g, ".").replace(arabicDinar, dinarAs(currencyWord("en"))).replace(latinDinar, dinarAs(currencyWord("en")));
};
/* It reads in its own direction, so "23 JOD" stays in that order on an Arabic page (and "٢٣ د.أ" on an English one) */
export const WrittenPrice = ({ text, ctx }: { text: string; ctx: Ctx }) => <bdi dir={priceLang(ctx.config.theme.prices, ctx.lang) === "ar" ? "rtl" : "ltr"}>{writtenPrice(text, ctx)}</bdi>;

/* A button can lead to a page of the store ("page:5"), a part of this page, or a web address */
export const pageOf = (l: string) => {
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
export const designOpen = (link: string | undefined, ctx: Ctx) => {
  const to = pageOf(link ?? "");
  return ctx.design && to !== null ? (e: React.MouseEvent) => { if (e.ctrlKey || e.metaKey) ctx.design?.openPage?.(to); } : undefined;
};

/* A button of the hero: it leads where the merchant chose. In the designer it only selects. */
export function HeroBtn({ link, ctx, children, ...rest }: { link?: string; ctx: Ctx; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
  if (link && link.trim() && !ctx.design) return <a {...linkProps(link, ctx)} {...rest}>{children}</a>;
  const to = pageOf(link ?? "");
  return (
    <button type="button" {...rest} onClick={ctx.design ? (e) => { if (to !== null && (e.ctrlKey || e.metaKey)) ctx.design?.openPage?.(to); rest.onClick?.(e); } : undefined}>
      {children}
    </button>
  );
}
/* The space above and below a section follows the store's spacing choice (--sf-sy above, --sf-sb below) */
export const section = (compact: boolean) => (compact ? "px-4 pt-[var(--sf-syc,1.75rem)] pb-[var(--sf-sbc,1.75rem)]" : "px-8 pt-[var(--sf-sy,2.5rem)] pb-[var(--sf-sb,2.5rem)]");
/* A band that reaches the browser's edges on a wide screen (owner, 15 Dec): the store's content keeps its column
   (StorefrontTheme STORE_COLUMN, --sf-gut is the room on each side of it) and the band's colour or picture spreads into
   that room. `pad`: the band's own side padding, which then grows by the same room so its words stay in the column.
   Nothing changes where there is no room (a phone, the designer, a window narrower than the column). */
export const bleed = (pad?: string): React.CSSProperties => ({ marginInline: "calc(-1 * var(--sf-gut, 0px))", ...(pad ? { paddingInline: `calc(${pad} + var(--sf-gut, 0px))` } : {}) });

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
    while the line keeps the page's side and alignment. Never his HTML: "<b>" shows as typed.
    Never the only words of a dir="auto" line: the browser skips a <bdi> when it looks for that line's direction, finds no
    letters and makes it left-to-right, Arabic too. Such a line (a name cut with "…") holds the words themselves. */
export const Say = ({ children }: { children: React.ReactNode }) => (blank(children) ? <>{children}</> : <bdi>{children}</bdi>);

/* A name cut to one or two lines takes its own direction (dir="auto" on its element) and is written there bare, never
   through Say: the browser skips a <bdi> when it looks for the direction, so an Arabic name was read left-to-right and
   the cut took its first letters. */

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
    The part itself takes the click, the outline and the name the side panel finds it by (data-pick), with no box around it:
    the designer's page then has the same elements as the live store, so a theme's rules (a title "right inside" its block,
    a text "right after" a picture) draw it the same in both.
    In the designer an emptied text keeps its place with a faint hint in its own font and size; the store itself shows nothing. */
export function Pick({ ctx, id, field, children, block = false }: { ctx: Ctx; id: string; field?: string; children: React.ReactNode; block?: boolean }) {
  if (!ctx.design) return <>{children}</>;
  const d = ctx.design;
  /* a tag, or one of the two parts of our own that pass these on to their tag */
  let part = isValidElement(children) && (typeof children.type === "string" || children.type === HeroBtn || children.type === FitTitle) ? (children as React.ReactElement<React.HTMLAttributes<HTMLElement>>) : null;
  if (blank(children)) {
    const hint = <span data-sf-empty className="opacity-40">{(emptyHint[field ?? ""] ?? { en: "Add text", ar: "أضف نصًا" })[ctx.lang]}</span>;
    /* the hint goes inside the emptied element (a title, a button) so it takes that element's look; a bare text gets the hint alone */
    if (part) part = cloneElement(part, undefined, hint);
    else children = hint;
  }
  const own = part?.props;
  const pick = {
    role: "button",
    tabIndex: 0,
    /* the side panel's part for this text finds it here, to outline it while it is open (see spotSignal) */
    "data-pick": field,
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      /* what the part does by itself first (Ctrl+click on a button opens its page) */
      own?.onClick?.(e);
      e.preventDefault();
      e.stopPropagation();
      d.select(id, field);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        d.select(id, field);
      }
    },
  };
  const look = "cursor-pointer outline-2 outline-offset-4 outline-transparent transition hover:outline-dashed hover:outline-primary focus-visible:outline-dashed focus-visible:outline-primary";
  if (part) return cloneElement(part, { ...pick, className: `${own?.className ?? ""} ${look}` });
  return <span {...pick} className={`${look} rounded-md ${block ? "block" : "inline-block"}`}>{children}</span>;
}

/* the title look of the section being drawn, for its title, and what that title sits on (none: the page) */
export const SectionTitleLook = createContext<TitleLook | undefined>(undefined);
export const TitleOn = createContext<string | undefined>(undefined);
/** His own size, color and font for the section's title, over the theme's (`size`: the title's usual size). A color that
    vanishes on what the title sits on gives way to the theme's. `--sf-hs`: the same size for the themes' own rules
    (globals.css), so a theme that draws its titles bigger or smaller still follows his. */
export function useTitleLook(ctx: Ctx): (size: number) => React.CSSProperties {
  const look = useContext(SectionTitleLook);
  const on = useContext(TitleOn) ?? ctx.config.theme.background;
  return (size) => ({ fontFamily: look?.font ? heroTitleFamily(look.font) : "var(--sf-heading)", fontSize: scaled(look?.size ?? size, ctx.compact), ...({ "--sf-hs": `${scaled(look?.size ?? size, ctx.compact)}px` } as React.CSSProperties), ...(look?.color && ownKept(look.color, on) ? { color: look.color } : {}) });
}

export function Heading({ title, ctx, more: moreOn, right, link: own, moreHole, onMore }: { title: string; ctx: Ctx; more?: boolean; right?: React.ReactNode; /* where "view all" leads */ link?: string; /* a section with no products yet: its "view all" shows in the designer while the merchant edits that wording, to see where it goes */ moreHole?: boolean; /* "view all" with no link: it shows every product of the section in place (Featured, Deals) */ onMore?: () => void }) {
  const c = copy[ctx.lang];
  const spots = useSpots();
  /* "view all" always leads somewhere on the store: where he set, else every product of the store (designer notes: it
     showed as plain words that did nothing); a store with no products part has no "view all" to give */
  const link = own?.trim() || (onMore ? undefined : moreOn ? ctx.shop || undefined : undefined);
  const more = !ctx.config.theme.fx?.includes("noViewAll") && (moreOn && (!!ctx.design || !!link || !!onMore)) || (!!moreHole && !!ctx.design && spots.some((x) => x.key === "viewall"));
  const lookStyle = useTitleLook(ctx);
  const look = useContext(SectionTitleLook);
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
    const h2 = <h2 className={`font-semibold leading-tight text-[var(--sf-title)] [overflow-wrap:anywhere] ${slantAll}`} style={lookStyle(sectionTitleSizeOf(ctx.config.theme))}>{words}</h2>;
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
        style={lookStyle(sectionTitleSizeOf(ctx.config.theme))}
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

/** The small line above the title and the line under it (titleLook, as Heading draws them), for a block that draws its own
    title in the middle: questions, contact and video */
export function TitleLine({ at, ctx }: { at: "eyebrow" | "sub"; ctx: Ctx }) {
  const words = inLang(useContext(SectionTitleLook)?.[at], ctx.lang).trim();
  if (!words) return null;
  return <p data-sf-titleline={at} className={`text-center ${at === "eyebrow" ? "mb-1.5 text-sm text-[var(--sf-primarytext,var(--sf-primary))]" : "mb-6 mt-2 text-base text-sf-text/75"}`}><Say>{words}</Say></p>;
}

/* His own color for words on a background of a block (decision #23): on a gradient it is kept as he chose it, whatever its
   stops (the designer warns when it is hard to read on part of it, ColorChip); on one color only where it reads there */
export const ownKept = (c: string, on: string) => isGradient(on) || readsOn(c, on);
/* The page text where it reads on `on` (the card or the page), else a soft dark or light */
export const inkFor = (ctx: Pick<Ctx, "config">, on: string) => legibleOn(ctx.config.theme.text || "#1c1a17", on);
/* The store's title color, and an accent (his accent, or the store color, or `color`), on `on` with the same rule */
const titleFor = (ctx: Pick<Ctx, "config">, on: string) => legibleOn(ctx.config.theme.titleColor || ctx.config.theme.text || "#1c1a17", on, inkFor(ctx, on));
export const accentFor = (ctx: Pick<Ctx, "config" | "data">, on: string, color?: string) =>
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

/** The same for a background the merchant gives a block (or its band, or its boxes), where a theme's own CSS writes in the
    store's raw colors too: its words' colors (--sf-word, --sf-accword) and its page color (--sf-bg) are worked out for that
    background with everything else, at 4.5:1. `own`: the merchant picked it (useOwn); a design with no theme's CSS, and a
    background the theme came with, keep surfaceInk. */
export const groundInk = (ctx: Pick<Ctx, "config" | "data">, bg: string, own: boolean): React.CSSProperties => {
  const t = ctx.config.theme, stops = stopsOf(bg);
  if (!own || !stops.length) return surfaceInk(ctx, bg);
  const text = legibleOn(t.text || "#1c1a17", bg, undefined, 4.5);
  const primary = legibleOn(t.primary || ctx.data.color || "#ae72ff", bg, text, 4.5);
  const accent = legibleOn(t.accent || t.primary || ctx.data.color || "#ae72ff", bg, text, 4.5);
  return {
    color: text,
    ["--sf-text" as string]: text,
    ["--sf-title" as string]: legibleOn(t.titleColor || t.text || "#1c1a17", bg, text, 4.5),
    ["--sf-accenttext" as string]: accent,
    ["--sf-primarytext" as string]: primary,
    ["--sf-saletext" as string]: legibleOn(t.saleColor || t.primary || ctx.data.color || "#ae72ff", bg, text, 4.5),
    ["--sf-word" as string]: primary,
    ["--sf-accword" as string]: accent,
    ["--sf-bg" as string]: stops[0],
  };
};

/** What the merchant chose himself in this block, by its names in ownChoices.ts (none in a design with no theme's CSS) */
export const BlockOwn = createContext<string | undefined>(undefined);

export const useOwn = (...names: string[]): boolean => {
  const own = useContext(BlockOwn)?.split(" ");
  return !!own && names.some((n) => own.includes(n));
};

/** data-sf-ground: the theme's own shades are worked out again on a background the merchant picked (globals.css). "tight":
    even the best words only just read on it (a middle color), so none of them can be paler than the others. */
export const groundMark = (ctx: Pick<Ctx, "config">, bg: string, own: boolean): "" | "tight" | undefined => {
  if (!own) return undefined;
  const ink = legibleOn(ctx.config.theme.text || "#1c1a17", bg, undefined, 4.5);
  return stopsOf(bg).every((s) => contrast(mix(ink, s, 0.65), s) >= 4.5) ? "" : "tight";
};

/* His price color (product grid options), with the page text's rule: kept wherever it reads 3:1 on what it sits on
   (`on`), otherwise the text color that reads there, so a white price on a white card never vanishes. The designer's
   preview draws the same, so he sees what customers see. */
export const priceInk = (ctx: Ctx, on: string): React.CSSProperties =>
  ctx.config.cards.priceColor ? { color: legibleOn(ctx.config.cards.priceColor, on, inkFor(ctx, on)) } : {};

/* measured before the page is painted in the browser (the server has nothing to measure) */
export const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** A hero title that fits its box. The size he chose (or the theme's) is the most it gets; it is made smaller only when a word
    would not fit on one line (a word is never cut in two) or the title would take more than `lines` lines. It never goes below
    a third of that size: a word still too wide then breaks, and a very long title takes more lines. Measured again when the
    box changes width, the words change or the fonts arrive. */
export function FitTitle({ size, lines, style, children, ...rest }: { size: number; lines: number; children: React.ReactNode } & React.HTMLAttributes<HTMLElement>) {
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
    <h1 ref={ref} {...rest} style={{ ...style, fontSize: fit.size, overflowWrap: fit.wrap ? "anywhere" : "normal" }}>
      <Say>{children}</Say>
    </h1>
  );
}

/** The merchant's own words for a small place of the store, in the language shown ("" when he wrote none: the store's own
    wording is used, never his words in the other language) */
export const ownWords = (ctx: Ctx, k: TextKey) => ctx.config.texts[k]?.[ctx.lang]?.trim() ?? "";

/* how long a sign-up may take before the visitor is told it did not go through */
export const SIGNUP_TIMEOUT = 15_000;

/** Whether a picture tile leads to a category or a product the store no longer has (renamed, deleted or hidden): customers
    don't see such a tile, like the header's links to one */
export function tileGone(l: string | undefined, data: Pick<StoreData, "products" | "categories" | "catList">): boolean {
  const named = categoryOfLink(l);
  if (named !== null) return !matchCategory(named, data.categories, data.catList);
  const pid = productOfLink(l);
  return pid !== null && !data.products.some((p) => p.id === pid);
}
export type Settings<T extends SectionConfig["type"]> = Extract<SectionConfig, { type: T }>["settings"];

/* whether the block is drawn inside the footer (a sign-up he put there): it takes the footer's colors */
export const InFooter = createContext(false);

/* whether the section being drawn is the first one shown on the page (renderSection) */
export const FirstSection = createContext(false);

/* the banners' own choices, each by its place in the block (ownChoices.ts) */
export const ItemsOwn = createContext<(string | undefined)[] | undefined>(undefined);
const FIRST_IMG = { fetchPriority: "high" } as const;
export const LATER_IMG = { loading: "lazy", decoding: "async" } as const;
/** How a section's pictures load: the first section's at once and first, a later section's only near the screen */
export function useImgLoad() {
  return useContext(FirstSection) ? FIRST_IMG : LATER_IMG;
}
