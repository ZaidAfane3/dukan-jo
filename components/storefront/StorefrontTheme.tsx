"use client";

import { KeyArrow, StoreMissingArt } from "../StoreMissingArt";
import dynamic from "next/dynamic";
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePrefs } from "../Prefs";
import { blockSel, cartAfterOf, coverUnderHeader, defaultConfig, drawerShows, drawnAt, drawnWhere, firstDrawn, footerColumns, homeOrder, FREE_DELIVERY_AMOUNT, HAS_SAVED_LIST, heroTitleFamily, hideDeadPageLinks, pageIdOf, radiusValue, samplePageId, type LogoConfig, type NavMenu, type StorefrontConfig } from "./config";
import { copy, currency, icons, ProductImage, LogoMark, moneyIn, onColor, picFill, priceLang, priceOf, readableOn, resolveLogo, drawerHeading, freeWord } from "./parts";
import { patterns } from "./patterns";
import { basketKey, basketParts, lineStock } from "./basketKeys";
import { CategoryPage, emptyForCustomers, footerSignups, partEmptyAt, shopAt, partUnseen, gridPerRow, welcomeSignup, inLang, linkProps, ProductPage, renderSection, RETURN_WORDS, SearchResults, sellsOf, surfaceInk, type Ctx, type Design, inkOnFill } from "./sections";
import { usePublicSettings } from "../platformPublic";
import { LEGAL_PAGES } from "../diwan/platformSettings";
import { categoryLink, categoryOfLink, isPhoneLink, partLinkShows, productLink, productOfLink, withoutMegaMenu } from "./categoryLinks";
import { DrawerDropdown, MegaMenu, type MegaCard, type MegaItem } from "./MegaMenu";
import { SEARCH_MAX, searchCopy, searchIndex, searchProducts } from "./search";
import { useMediaUrl } from "./mediaStore";
import { StoreToneContext } from "./NoPhoto";
import { loadFreeDelivery, type FreeDelivery } from "../freeDeliveryStore";
import { fontFamily, headingFamily, pageWords } from "./config";
import { sidedBlocks } from "./sidedPictures";
import { storeLinkLang } from "./pageLanguage";
import { categoriesOf, inCategory, matchCategory, pageShows, sampleProducts, storeDataReady, useStoreData, type StoreData, type StoreProduct } from "./useStoreData";
import { isOther, menuCategories, nestCategories, sameCategory, type CategoryItem } from "./categories";
import { cartQty, ORDER_LIMITS, productId, toFils, type Payment } from "../safeOrder";
import { PaymentMethodIcon } from "../PaymentMethodIcon";
import { CartPanel, freeMissText, type FreeMiss, type LostLine, type StorePolicyLink } from "./Cart";
import { footerColors, footerDim, footerNameSize, hex, legibleOn, readsOn } from "./footerColors";
import { lightPage } from "./lightPage";
import { jordanNumber, shownMobile } from "../phone";
import { latin } from "../digits";
import { hasArabic } from "../safe";
import { useSpots } from "./spotSignal";
import { AccountButton, AccountButtonLook, AccountView, accountTabOf, type AccountTab } from "./ShopperAccount";
/* the report form loads after the page, only in the browser: a visitor sees the store first (the cart stays: the
   sections use it too) */
const ReportStore = dynamic(() => import("./ReportStore").then((m) => m.ReportStore), { ssr: false });
import { useVisitorStore } from "./visitorStore";
import { useShownRatings } from "./ratings";
import { sendVisit } from "../storeVisits";
import { usePageTitle } from "../pageTitle";
import { basketStorageKey, readBasket, withRestored, writeBasket } from "./visitorBasket";
import { keepCartLink } from "./visitorCart";
import { RichBody } from "../richText";
import { pageIdOfParam, pageParam } from "../pageAddress";

/* The store fills the whole browser (owner, 15 Dec): its page colour, header, footer and bands reach the edges, while its
   content keeps this comfortable column in the middle, the width the designer draws it at. The header and the footer
   pad themselves to it (COLUMN_PAD, the room on each side of the column); the pages sit in it (<main>); a band that
   reaches the edges spreads into that room with --sf-gut (sections.tsx bleed). */
const STORE_COLUMN = 1180;
/* the width of a theme's header column (theme.fx sideMenu) */
const SIDE_W = 320;
const COLUMN_PAD = `max(0px, calc((100% - ${STORE_COLUMN}px) / 2))`;

/* The public store gives each product, each page and each category of the store its own address: /<store>?p=<product
   id>, ?page=<page id> (or the page's readable address, pageAddress.ts: ?page=about, the number working too) or
   ?category=<category name>, and a search on the home page /<store>?q=<words>. A reload or a
   shared link opens it again, and the browser's Back closes it. On the public store, and on the merchant's own preview
   of it (app/store, `addressed`); never in the designer, whose page menu chooses what it shows. A product opened from a
   category keeps the category (its Back goes back to it), but the address names the product only. */
type View = { product: number | null; page: number | null; cat?: string | null; q?: string };
/** What the server read in the address of the public store (app/[slug]/page.tsx), for the first drawing */
export type FirstView = { product: number | null; page: number | null; cat: string | null; /* the address names a product or a page customers can't open: the store's "not found" */ lost?: boolean };
/* the category's part of the address (the server reads the same: app/[slug]/page.tsx, components/jsonLd.tsx) */
const CATEGORY_PARAM = "category";
/** The address of a view of the public store, worked out the same on the server and in the browser (no window): its
    links' href */
/* a page in the address: its readable address when it has one (`pages`: the store's pages), else its number */
type Paged = readonly { id: number; address?: string }[];
const pagePart = (id: number, pages: Paged) => encodeURIComponent(pageParam(pages.find((p) => p.id === id) ?? { id }));
/* `lang`: the language the view is shown in, kept in the address (?lang=) where a link without it would open in another
   one (pageLanguage.ts storeLinkLang) */
function storeAddress(slug: string, v: View, pages: Paged = [], lang?: "ar" | "en"): string {
  const q = v.product !== null ? `?p=${v.product}` : v.page !== null ? `?page=${pagePart(v.page, pages)}` : v.cat ? `?${CATEGORY_PARAM}=${encodeURIComponent(v.cat)}` : "";
  return `/${encodeURIComponent(slug)}${q}${lang ? `${q ? "&" : "?"}lang=${lang}` : ""}`;
}

/* `pages`: the store's pages, to find one by its readable address (an address naming none of them: NaN, "not found") */
function viewInAddress(pages: Paged = []): View & { q: string; cat: string } {
  try {
    const q = new URLSearchParams(window.location.search);
    const pg = q.get("page");
    return { product: productId(q.get("p")), page: pg ? productId(pg) ?? pageIdOfParam(pg, pages) ?? NaN : null, cat: (q.get(CATEGORY_PARAM) ?? "").slice(0, 120).trim(), q: (q.get("q") ?? "").slice(0, SEARCH_MAX).trim() };
  } catch {
    return { product: null, page: null, cat: "", q: "" };
  }
}
/* the home page's address with his account page open (?account=<tab>) */
function accountAddress(tab: string): string {
  const base = addressOf({ product: null, page: null });
  return `${base}${base.includes("?") ? "&" : "?"}account=${tab}`;
}
function addressOf(v: View, pages: Paged = []): string {
  const u = new URL(window.location.href);
  u.searchParams.delete("p");
  u.searchParams.delete("page");
  u.searchParams.delete(CATEGORY_PARAM);
  u.searchParams.delete("q");
  /* the shopper's account pages (?account=<tab>, ShopperAccount.tsx) give way to whatever opens */
  u.searchParams.delete("account");
  u.hash = "";
  if (v.product !== null) u.searchParams.set("p", String(v.product));
  else if (v.page !== null) u.searchParams.set("page", pageParam(pages.find((p) => p.id === v.page) ?? { id: v.page }));
  else if (v.cat) u.searchParams.set(CATEGORY_PARAM, v.cat);
  else if (v.q?.trim()) u.searchParams.set("q", v.q.trim());
  return u.pathname + u.search;
}

/* In the designer: the open settings point at a part of the store that is empty or hidden. It gets a dashed place with what
   will show there, so he sees where his change goes (customers never see it). Bastah's orange edge on the pale orange
   tint, with espresso words (about 14:1 on the tint), like the designer's editing frame (it was teal). */
function SpotHole({ spot, text, className = "" }: { spot: string; text: string; className?: string }) {
  return (
    <span data-spot={spot} className={`inline-flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-lavender-tint px-3 py-1.5 text-xs font-bold text-fg ${className}`}>
      {text}
    </span>
  );
}
/* the words of those places */
/* The store name's line height, in step with its size: a fixed line (text-xl's 28px) under a big name cut off its top, the
   box clipping what did not fit, and the small line under the name rode up over it. Room for Arabic letters' marks too. */
const NAME_LINE = 1.35;

const holeWords = {
  en: { links: "Your links will show here", tagline: "Your short line will show here", bar: "The announcement bar is off: it will show here when you turn it on", column: "This column is hidden: it will show here when you show it", license: "Your license will show here", about: "Your store description will show here" },
  ar: { links: "ستظهر روابطك هنا", tagline: "سيظهر سطرك القصير هنا", bar: "الشريط الإعلاني مخفي، وسيظهر هنا عند تفعيله", column: "هذا العمود مخفي، وسيظهر هنا عند إظهاره", license: "ستظهر رخصتك هنا", about: "سيظهر وصف متجرك هنا" },
};

type Props = {
  config?: StorefrontConfig;
  /* "auto" follows the width of its own box, so the designer's phone preview works on a big screen */
  device?: "auto" | "desktop" | "mobile";
  /* false turns off search, add to cart and filters, for static previews */
  interactive?: boolean;
  /* Values the designer is editing right now, shown before they are saved */
  store?: { name?: string; description?: string; color?: string; phone?: string };
  /* Only the designer passes this: clicks on parts of the store become "edit this" */
  design?: Design;
  /* Designer only: show sample products while the store has none, so cards can be styled */
  sample?: boolean;
  /* The merchant is looking at his own store: an empty store offers a way to add the first product */
  owner?: boolean;
  /* Show these products instead of the saved ones (theme previews) */
  products?: StoreProduct[];
  /* The sample pages of a theme being previewed, opened by its links as a store's own pages are (only a theme that asks for
     it: themes.ts opensPages; none: the pages of this browser's store, as always) */
  samplePages?: StoreData["pages"];
  /* Designer only: the page of the store to show in place of the home page */
  showPage?: number | null;
  /* Designer only: show the page of the first product (the "product page" of the page menu) */
  showProduct?: boolean;
  /* In the designer, with showProduct: the product whose page is shown (none, or one the store no longer has: the newest) */
  showProductId?: number | null;
  /* In the designer: the store with its cart open, so the cart design can be seen (closing it goes back to the home page) */
  showCart?: boolean;
  /* In the designer: the store with its sidebar open, while its settings are being edited, so every change shows live */
  showMenu?: boolean;
  /* In the designer: one of the store's other pages, as customers see it (the page menu): a category page (the first
     category), the results of a search (for the first product's name), a search that found nothing, or the page a
     customer sees when a link leads nowhere */
  showView?: DesignView | null;
  /* In the designer, with showCart: the step of the checkout shown (the basket, the customer's details, the thank-you) */
  cartStep?: "cart" | "details" | "done";
  onCartClose?: () => void;
  onCartOpen?: () => void;
  /* The merchant's own preview of his store (app/store): the address follows the product, page or category open, as on
     the public store (the public store always does) */
  addressed?: boolean;
  /* The public store: what the address opens, as the server read it, and the width to draw first (a phone's, when the
     server saw one), so the page's first HTML is the store as the visitor will see it */
  firstView?: FirstView;
  firstWidth?: number;
  /* The public store: the language the server drew it in (the visitor's language cookie), kept for the browser's first
     drawing so it matches; then the page's own language (Prefs) takes over */
  firstLang?: "en" | "ar";
  /* The store is in one language only, Arabic or English (its «لغة المتجر» / "Store language" while Diwan's switch is on:
     components/storeEnglish.ts): drawn in it whatever the page's language, with no language button. The public store (the
     server says), the merchant's own preview of it (app/store), and the designer while its boxes write that language. */
  onlyLang?: "ar" | "en";
  /* The store's loading screen: the store itself, drawn from its design by this very code (its page colour, header, bands,
     sections in their order and layout, the product or page the address opens), with every word, picture and icon shown as
     a quiet block in the store's own colours (globals.css [data-sf-skeleton]). Nothing in it can be used, and it does
     nothing a visitor's page does (no address changes, basket, visits or language choice). */
  skeleton?: boolean;
};

/** The store's other pages the designer can show (see showView) */
export type DesignView = "category" | "search" | "searchNone" | "notFound";

export function StorefrontTheme({ config: given = defaultConfig, device = "auto", interactive = true, store, design, sample = false, owner = false, products, samplePages, showPage = null, showProduct = false, showProductId = null, showCart = false, showMenu = false, showView = null, cartStep, onCartClose, onCartOpen, addressed = false, firstView, firstWidth, firstLang, onlyLang, skeleton = false }: Props) {
  /* stores are always light (lightPage.ts): a design saved with a dark page or light text is drawn with the light page and dark text */
  /* Diwan's mega menu switch off: dropdowns and links to categories are drawn as plain links (categoryLinks.ts; the public
     store gets its design that way from the server already) */
  const platform = usePublicSettings();
  const megaOn = platform.mega_menu.on;
  const shaped = useMemo(() => (megaOn ? lightPage(given) : withoutMegaMenu(lightPage(given))), [given, megaOn]);
  const prefs = usePrefs();
  const { setLang } = prefs;
  /* before the first paint, so a browser whose own choice differs never shows the server's language */
  const [awake, setAwake] = useState(false);
  useLayoutEffect(() => setAwake(true), []);
  const lang = onlyLang ?? (firstLang && !awake ? firstLang : prefs.lang);
  const c = copy[lang];
  const stored = useStoreData(lang, sample);
  const saved = useMemo(() => (samplePages ? { ...stored, pages: samplePages, hiddenPages: undefined } : stored), [stored, samplePages]);
  /* For customers (never in the designer, whose panels mark such a link in red), nothing leads to a page they can't open:
     one he deleted or hid, or with nothing in this language (config.ts hideDeadPageLinks: the link or button is not
     shown, rather than leading to the products or the home page). A theme's sample page (its own preview) is left to
     openPage as before. */
  const openIds = saved.pages.map((p) => p.id).join(",");
  const forCustomers = !design;
  const pageOpens = useMemo(() => {
    const ids = new Set(openIds ? openIds.split(",").map(Number) : []);
    return (id: number) => ids.has(id) || samplePageId(id);
  }, [openIds]);
  const linked = useMemo(() => (forCustomers ? hideDeadPageLinks(shaped, pageOpens) : shaped), [shaped, forCustomers, pageOpens]);
  /* a theme's pictures that come in two (the thing on the side the words leave free): the one of the visitor's language */
  const config = useMemo(() => {
    const sections = sidedBlocks(linked.sections, lang);
    return sections === linked.sections ? linked : { ...linked, sections };
  }, [linked, lang]);
  /* the public store (app/[slug]): the store as Bastah's server sent it, for a visitor (see visitorStore.ts) */
  const visitor = useVisitorStore();
  /* Kept the same object while nothing in it changes, so the parts of the store that use it do not draw again on every key in the designer */
  const sName = store?.name, sDescription = store?.description, sColor = store?.color, sPhone = store?.phone;
  /* how wide the store is drawn, and whether it is laid out for a phone: which blocks are drawn (config.ts drawnAt) */
  const [width, setWidth] = useState(firstWidth ?? 1100);
  const compact = device === "mobile" || (device === "auto" && width < 720);
  const designing = !!design;
  /* the store's customers' ratings its reviews block shows (ratings.ts: the ones the server sent the public store, his own
     in his preview and the designer): asked once here, so the block and every check of what is empty read the same ones */
  const ratings = useShownRatings();
  /* the products drawn here (the designer's own list while he edits, else the store's), and those ratings */
  const storeGoods = useMemo(() => (products ? { products, categories: Array.from(new Set(products.flatMap(categoriesOf).filter(Boolean))), isDemo: false, ratings } : { products: saved.products, categories: saved.categories, isDemo: saved.isDemo, ratings }), [products, saved, ratings]);
  const storeSells = useMemo(() => sellsOf(platform, saved), [platform, saved]);
  /* where a button with no link leads: a products block customers see with something in it at this size, in the designer's
     preview too (sections.tsx shopAt, the designer's panels' rule; a word, so the store data below is not worked out
     again on every key) */
  const pageShop = shopAt(config, { ...saved, ...storeGoods }, lang, storeSells, compact);
  const data = useMemo(() => {
    const goods = storeGoods;
    /* a page whose only content is blocks shows only when one of them shows customers something in this language, by the
       parts' own check (emptyForCustomers, with the products drawn here): the same rule as the page list's (pageShows),
       so no link leads to a blank page; the designer still shows him the page, marked */
    /* a block shown only on the other screen size (drawnAt) shows nothing here either */
    const sells = storeSells;
    const shows = (pg: StoreData["pages"][number]) => pageShows(pg, (s) => drawnAt(s, compact, designing) && !emptyForCustomers(s, goods, lang, sells, pageShop));
    const blank = saved.pages.filter((pg) => !shows(pg));
    return {
      ...saved,
      ...(products ? goods : {}),
      ratings,
      /* a theme's preview store (it is no real store): its cart shows a delivery fee, not "delivery is not set up" */
      ...(samplePages && !saved.shipMode && !saved.pickup ? { shipMode: "own" as const, ownFee: 2 } : {}),
      ...(blank.length ? { pages: saved.pages.filter(shows), hiddenPages: [...(saved.hiddenPages ?? []), ...blank.map((pg) => ({ ...pg, blank: true as const }))] } : {}),
      name: sName?.trim() || saved.name,
      description: sDescription ?? saved.description,
      color: sColor || saved.color,
      phone: sPhone !== undefined ? (sPhone ? `+962 ${shownMobile(sPhone)}` : "") : saved.phone,
      /* the designer (it passes the store) shows only the design's own WhatsApp, which it fills from setup when it opens */
      whatsapp: sPhone !== undefined ? "" : saved.whatsapp,
    };
  }, [saved, storeGoods, storeSells, products, ratings, sName, sDescription, sColor, sPhone, lang, pageShop, compact, designing, samplePages]);

  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  /* «اقتراحات أثناء الكتابة» (decision #25, the designer's Search switch, on unless he turned it off): the words whose full
     results show. While he types, up to 5 products drop under the box instead (suggestList), and Enter or "See all
     results" shows them all (showResults). Off: the results follow the box as he types, as before. */
  const [resultsQ, setResultsState] = useState("");
  /* the same words, read by the handlers: one handler can clear them (endSearch) and then read them (closePage) before the
     store draws again, when the state would still hold the old words (the address kept ?q= after leaving the results) */
  const resultsNow = useRef("");
  const setResultsQ = (q: string) => {
    resultsNow.current = q;
    setResultsState(q);
  };
  /* the search box the list drops under (the one with the cursor), the option chosen with the arrow keys (-1: none), and
     whether he closed the list (Escape, a pick) until he types again */
  const [suggestIn, setSuggestIn] = useState<string | null>(null);
  const [suggestAt, setSuggestAt] = useState(-1);
  const [suggestShut, setSuggestShut] = useState(false);
  const suggestId = useId();
  /* the newest search, for the timers and the browser's events below */
  const queryNow = useRef("");
  /* where he was on the home page when he started searching from it: clearing the search takes him back there */
  const homeY = useRef<number | null>(null);
  /* where to scroll once the page is drawn: to the results (smoothly), to the top of the store, or back to a place */
  const scrollNext = useRef<"results" | "top" | number | null>(null);
  const searchTimers = useRef<{ leave?: ReturnType<typeof setTimeout>; url?: ReturnType<typeof setTimeout> }>({});
  const [menu, setMenu] = useState(false);
  /* the designer opens the sidebar while its settings are open, and closes it when he leaves them, or turns its button off
     (customers then have no way to open it) */
  const menuButton = config.header.showMenu;
  useEffect(() => {
    if (design) setMenu(showMenu && menuButton);
  }, [design, showMenu, menuButton]);
  /* Escape closes the open sidebar, as it does the cart and the search (not in the designer, which opens it itself) */
  useEffect(() => {
    if (!menu || design) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [menu, design]);
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => setReduceMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  /* What is in the basket: how many of each product (by product id) */
  const [fd, setFd] = useState<FreeDelivery>({ on: false, min: 25 });
  useEffect(() => setFd(visitor ? visitor.freeDelivery : loadFreeDelivery()), [visitor]);
  /* by product id, or "id|size" for clothing and shoes (one entry per size) */
  const [qty, setQtyMap] = useState<Record<string, number>>({});
  const qtyNow = useRef(qty);
  qtyNow.current = qty;
  /* an add refused because the basket already holds as many different products as one order can (ORDER_LIMITS.lines):
     said for a few seconds (when), instead of the checkout answering "products changed" again and again */
  const [basketFull, setBasketFull] = useState(0);
  useEffect(() => {
    if (!basketFull) return;
    const t = setTimeout(() => setBasketFull(0), 5000);
    return () => clearTimeout(t);
  }, [basketFull]);
  /* The public store only: the address follows the product or page open, and the basket is kept in the visitor's
     browser for this store (visitorBasket.ts). Both are taken back once the store's products are in (`settled`); until
     then the basket's count and total are not shown, so a kept basket never flashes as empty. */
  const routed = (!!visitor || addressed) && !design && !skeleton;
  /* the address names its language (?lang=, a shared link): read once the page is in the browser (the server's drawing
     and the browser's first one agree without it), for the language the store's links keep (storeLinkLang) */
  const [addressNamesLang, setAddressNamesLang] = useState(false);
  useEffect(() => {
    try {
      setAddressNamesLang(new URLSearchParams(window.location.search).has("lang"));
    } catch {
      /* no address to read */
    }
  }, []);
  const linkLang = storeLinkLang(lang, onlyLang, addressNamesLang);
  const basketStore = routed && visitor ? basketStorageKey(visitor.setup.slug) : "";
  const [settled, setSettled] = useState(!routed);
  /* the lines the kept basket lost when the page opened again (see readBasket), told in the cart */
  const [basketLost, setBasketLost] = useState<LostLine[]>([]);
  const noticeSeen = useCallback(() => setBasketLost([]), []);

  /* The store's width is measured before it is first shown, not only when the observer below first answers: that came a
     frame later, so a phone first showed the computer's layout (its tall cover and wide header) and then jumped to the
     phone's, which moved the whole page (layout shift 0.25 on a phone). */
  /* measured: the width is the store's own, not the first guess, so which blocks show at this size (drawnAt) is known;
     the public store reads its address only then (the settle below), so a page whose blocks are all for the size the
     guess was wrong about is not taken for "page not found" */
  const [measured, setMeasured] = useState(false);
  useLayoutEffect(() => {
    /* its layout width, like the observer's (a scaled preview in the designer is not measured smaller) */
    const w = root.current?.clientWidth;
    if (w) setWidth(w);
    setMeasured(true);
  }, []);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { /* (0 while it is not laid out yet: no width at all) */ if (el.clientWidth) setWidth(el.clientWidth); } /* with the room of a theme's header column (sideMenu), or that column would come and go */);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const logo = resolveLogo(config.identity.logo, data.logo);
  const bg = config.pageBackground;
  const bgUrl = useMediaUrl(bg.kind === "none" ? "" : bg.media);
  const centered = config.identity.align === "center";
  /* the logo and name at the other side (the left in Arabic, the right in English): the header's rows are drawn mirrored */
  const nameEnd = config.identity.align === "end";
  const primary = config.theme.primary || data.color;

  const setQty = useCallback((p: StoreProduct, n: number, size?: string, colour?: string) => {
    /* a product in sizes needs its size first, and one in colours its colour: an add without it (a card's button) opens
       its page to choose it */
    if ((p.sizes?.length && !size) || (p.colours?.length && !colour)) {
      if (n > 0) {
        /* from the cart (its "You may also like"): the cart closes, so the page that opens is in sight */
        setCartOpen(false);
        latest.current.openProduct(p.id);
      }
      return;
    }
    const key = basketKey(p.id, size, p.colours?.length ? colour : undefined);
    /* a new product (or size) once the basket holds as many as one order takes: not added, and he is told why */
    const full = (m: Record<string, number>) => n > 0 && !m[key] && Object.keys(m).length >= ORDER_LIMITS.lines;
    if (full(qtyNow.current)) {
      setBasketFull(Date.now());
      return;
    }
    setQtyMap((m) => {
      if (full(m)) return m;
      const next = { ...m };
      /* Never more than the store has (of that size), and a quantity of 0 takes it out of the basket */
      const v = cartQty(n, lineStock(p, size, colour));
      if (v === 0) delete next[key];
      else next[key] = v;
      return next;
    });
  }, []);
  /* The designer's cart: a suggestion in sizes or colours added with no choice yet opens its page, as on the live store
     (setQty opens it there; in the designer the preview's page is the designer's, so it is asked to show it) */
  const designCartQty = useCallback((p: StoreProduct, n: number, size?: string, colour?: string) => {
    if (n > 0 && ((p.sizes?.length && !size) || (p.colours?.length && !colour))) return latest.current.design?.openProduct?.(p.id);
    setQty(p, n, size, colour);
  }, [setQty]);
  /* The basket panel: the cart button opens it (not in the designer, where a click edits the header) */
  const [cartOpen, setCartOpen] = useState(false);
  /* the cart as a page under the header (config cart.page), and where it opens */
  const cartPage = !!config.cart?.page && !!config.cart.full && config.cart.style === "luxe";
  const [cartStart, setCartStart] = useState<"cart" | "details">("cart");
  /* cartFoot with a cart page: the products first in a side panel, its "View cart" and its checkout open the page */
  const sideCart = cartPage && !!config.theme.fx?.includes("cartFoot");
  const [cartWide, setCartWide] = useState(false);
  useEffect(() => {
    if (!cartOpen) setCartWide(false);
  }, [cartOpen]);
  const addToast = !!config.theme.fx?.includes("addToast");
  /* «اشترِ الآن» / "Buy it now" (product page, productPage.buyNow): the one product (its size and colour) and how many,
     checked out on its own in the same panel; the basket is not touched. null: the panel is the basket. */
  const [quick, setQuick] = useState<Record<string, number> | null>(null);
  /* the cart drawn as its page now (the designer always shows the page) */
  const cartAsPage = cartPage && (!!design || !sideCart || cartWide || !!quick);
  const buyNow = useCallback((p: StoreProduct, n: number, size?: string, colour?: string) => {
    if ((p.sizes?.length && !size) || (p.colours?.length && !colour) || n <= 0) return;
    const v = cartQty(n, lineStock(p, size, colour));
    if (v <= 0) return;
    setQuick({ [basketKey(p.id, size, p.colours?.length ? colour : undefined)]: v });
    setCartOpen(true);
  }, []);
  /* the quantity changed in its checkout (the server cut it to the stock): only a line it holds, and only while it is
     open. A closed "Buy it now" is gone for good: nothing (a late answer) brings it back or adds to another one */
  const setQuickQty = useCallback((p: StoreProduct, n: number, size?: string, colour?: string) => {
    const key = basketKey(p.id, size, p.colours?.length ? colour : undefined);
    setQuick((m) => {
      if (!m || !(key in m)) return m;
      const next = { ...m };
      const v = cartQty(n, lineStock(p, size, colour));
      if (v <= 0) delete next[key];
      else next[key] = v;
      return next;
    });
  }, []);
  /* «بعد "أضف إلى السلة"» / "After 'Add to cart'" (designer: cart page, cart.after): a shopper's add from a product card
     or a product page (not the cart's own buttons) opens the cart, shows a small "Added to your cart" box with "View
     cart" (the default), or only changes the button. Only a real add counts: a new product (or size) going into the
     basket, not one that needs its size first, one the basket has no room for, or one sold out. */
  /* «أوافق على الشروط» / "I agree to the terms" in the checkout (cart.terms): his words in the visitor's language only
     ("": the store's own), and the page it names when visitors can see it (the cart closes and the page opens) */
  const termsPage = config.cart?.termsPage;
  const cartTerms = config.cart?.terms
    ? { text: inLang(config.cart.termsText, lang), onOpen: termsPage && data.pages.some((pg) => pg.id === termsPage) ? () => { setCartOpen(false); setQuick(null); openPageS(termsPage); } : undefined }
    : undefined;
  /* «نافذة ترحيب» / "Welcome pop-up" (a home page sign-up with newsletter.welcome): a few seconds into a shopper's first
     visit to this store in this browser, once; not in the designer (it shows the block in its place, saying so) */
  const welcomeOn = config.sections.some((x) => drawnAt(x, compact) && drawnWhere(x, true) === "popup");
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const welcomeKey = `bastah-welcome:${visitor?.setup.slug ?? "own"}`;
  /* only over the home page, and never over what he is doing (the cart, "Buy it now", the menu): it waits until the
     home page is open and nothing else is (set further down, once what is open is known) */
  const welcomeFree = useRef(false);
  useEffect(() => {
    if (design || !interactive || !welcomeOn) return;
    try { if (localStorage.getItem(welcomeKey)) return; } catch { return; }
    let t = setTimeout(function look() {
      if (!welcomeFree.current) return void (t = setTimeout(look, 1000));
      setWelcomeOpen(true);
      try { localStorage.setItem(welcomeKey, "1"); } catch { /* private browsing: it may show again */ }
    }, 4000);
    return () => clearTimeout(t);
  }, [design, interactive, welcomeOn, welcomeKey]);
  useEffect(() => {
    if (!welcomeOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setWelcomeOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [welcomeOpen]);
  const [addedBox, setAddedBox] = useState<{ p: StoreProduct; n: number; at: number; size?: string; colour?: string } | null>(null);
  useEffect(() => {
    if (!addedBox) return;
    const t = setTimeout(() => setAddedBox(null), 5000);
    return () => clearTimeout(t);
  }, [addedBox]);
  const afterAdd = cartAfterOf(config);
  /* what the small box says of the product just added: the colour chosen, its price and the one before its sale */
  const addedShade = addedBox?.colour ? addedBox.p.colours?.find((x) => x.id === addedBox.colour) : undefined;
  const addedColour = addedShade ? (lang === "ar" ? addedShade.ar || addedShade.en : addedShade.en || addedShade.ar) : "";
  const addedWas = addedBox && addedBox.p.sale !== null && addedBox.p.price !== null && addedBox.p.price > priceOf(addedBox.p) ? addedBox.p.price : null;
  const boxMoney = (n: number) => { const l = priceLang(config.theme.prices, lang); return n === 0 ? freeWord(l) : `${moneyIn(n, l)} ${currency(l)}`; };
  const addQty = useCallback((p: StoreProduct, n: number, size?: string, colour?: string) => {
    const needs = (p.sizes?.length && !size) || (p.colours?.length && !colour);
    const key = basketKey(p.id, size, p.colours?.length ? colour : undefined);
    const was = qtyNow.current[key] ?? 0;
    const fits = was > 0 || Object.keys(qtyNow.current).length < ORDER_LIMITS.lines;
    setQty(p, n, size, colour);
    if (design || !interactive || needs || was > 0 || n <= 0 || !fits || cartQty(n, lineStock(p, size, colour)) <= 0) return;
    if (afterAdd === "open") {
      setQuick(null);
      setCartOpen(true);
    } else if (afterAdd === "box") setAddedBox({ p, n: cartQty(n, lineStock(p, size, colour)), at: Date.now(), size, colour });
  }, [setQty, design, interactive, afterAdd]);
  const openCart = (e?: React.MouseEvent) => {
    /* in the designer the cart button shows the cart page of the designer (instead of picking the header) */
    if (design) {
      if (onCartOpen) {
        e?.stopPropagation();
        onCartOpen();
      }
      return;
    }
    if (interactive) setCartOpen(true);
  };
  /* in the designer the cart is drawn inside the preview: where he is looking (not at the top of the page), and it stays in
     view while he scrolls. Measured against the box the preview scrolls in; the preview may be shown smaller than it is. */
  const [cartAt, setCartAt] = useState<{ top: number; height: number; left: number; width: number } | null>(null);
  useEffect(() => {
    const el = root.current;
    if (!design || !showCart || !el) return setCartAt(null);
    let box: HTMLElement | null = el.parentElement;
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    const place = () => {
      const r = el.getBoundingClientRect();
      const k = r.width / el.offsetWidth || 1;
      const view = box ? box.getBoundingClientRect() : { top: 0, height: window.innerHeight, left: 0, width: window.innerWidth };
      /* the whole height he can see, but never taller than the page itself */
      const height = Math.min(el.offsetHeight, Math.max(320, view.height / k));
      const top = Math.max(0, Math.min(el.offsetHeight - height, (view.top - r.top) / k));
      /* and the width he can see: the store shown bigger than its box (at 100%) scrolls sideways, and the cart stays in
         view. What is seen sideways is the part every box around the store that cuts what overflows leaves visible. */
      let from = 0;
      let to = window.innerWidth;
      for (let a = el.parentElement; a; a = a.parentElement) {
        if (getComputedStyle(a).overflowX === "visible") continue;
        const b = a.getBoundingClientRect();
        from = Math.max(from, b.left);
        to = Math.min(to, b.right);
      }
      const width = Math.min(el.offsetWidth, Math.max(320, (to - from) / k));
      const left = Math.max(0, Math.min(el.offsetWidth - width, (from - r.left) / k));
      setCartAt({ top, height, left, width });
    };
    place();
    /* any scroll around it (up and down, or sideways), caught on its way down */
    const on: EventTarget = window;
    on.addEventListener("scroll", place, { passive: true, capture: true });
    window.addEventListener("resize", place);
    /* the preview made bigger or smaller (its zoom sizes the boxes around the store): measured again */
    const sized = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    for (let a = el.parentElement; sized && a && a !== box; a = a.parentElement) sized.observe(a);
    return () => { on.removeEventListener("scroll", place, { capture: true }); window.removeEventListener("resize", place); sized?.disconnect(); };
  }, [design, showCart]);
  const linesOf = (m: Record<string, number>) => Object.entries(m).flatMap(([key, n]) => {
    /* "id~colour|size" (basketKeys.ts): split at the first bar only, so a size whose name has a bar ("S|M") stays whole
       (visitorBasket.ts reads it the same way) */
    const { id, size, colour } = basketParts(key);
    const p = data.products.find((x) => String(x.id) === id);
    return p && n > 0 ? [{ p, qty: n, ...(size ? { size } : {}), ...(colour ? { colour } : {}) }] : [];
  });
  const cartLines = linesOf(qty);
  /* every entry of the basket (each size of a product counts on its own) */
  const cartSum = cartLines.reduce((k, l) => ({ count: k.count + l.qty, total: k.total + l.qty * priceOf(l.p) }), { count: 0, total: 0 });
  /* the total kept to the fils, as the cart and the server work it out (the free delivery offer is tested on it) */
  const cart = { count: cartSum.count, total: toFils(cartSum.total) };
  /* A page of the store (an info page) shown in place of the home page */
  const [ownPage, setPageId] = useState<number | null>(firstView?.page ?? null);
  /* In the designer the page shown is chosen by the designer (its page menu, or a button that leads to a page) */
  const pageId = design ? showPage : ownPage;
  /* The page of a product: pressing a product card opens it (in the designer it is the first product, from the page menu) */
  const [ownProduct, setOwnProduct] = useState<number | null>(firstView?.product ?? null);
  /* The address named a product or a page the store doesn't have (any more, or hidden from customers): the store's own
     "page not found" shows in its look, with the way back to the store (never the home page as if nothing happened) */
  const [lost, setLost] = useState(!!firstView?.lost);
  /* A category of the store: its products only, with its name as the heading (in the designer: none) */
  const [ownCat, setOwnCat] = useState<string | null>(firstView?.cat ?? null);
  /* the newest, for the browser's events and for closing a product opened from a category */
  const catNow = useRef(ownCat);
  const putCat = (c: string | null) => {
    catNow.current = c;
    setOwnCat(c);
  };
  const productId = design ? (showProduct ? ((products ?? data.products).some((p) => p.id === showProductId) ? showProductId : (products ?? data.products)[0]?.id ?? null) : null) : ownProduct;
  /* The shopper's account (components/storefront/ShopperAccount.tsx: one account across Bastah stores), shown in place of
     the store's content at ?account=<tab>: the public store only. Anything else that opens (a product, a page, a
     category, the home page) closes it. */
  const [acct, setAcct] = useState<AccountTab | null>(null);
  const acctNow = useRef(acct);
  acctNow.current = acct;
  /* opened or closed: known at once to what runs before the next draw (the address a search writes, markQuery) */
  const putAcct = (tab: AccountTab | null) => {
    acctNow.current = tab;
    setAcct(tab);
  };
  /* the public store: a new address for what opens (Back comes back here, to where he was on the page) */
  const moveTo = (v: View) => {
    putAcct(null);
    setLost(false);
    if (!routed) return;
    try {
      const url = addressOf(v, data.pages);
      if (url === window.location.pathname + window.location.search) return;
      window.history.replaceState({ ...window.history.state, sfY: window.scrollY }, "", window.location.href);
      window.history.pushState({ sfY: 0 }, "", url);
    } catch {
      /* the address stays as it is; the store still works */
    }
  };
  const openPage = (id: number) => {
    if (design) return design.openPage?.(id);
    /* a link to a page visitors cannot see (a draft, a deleted page, a theme's sample page left in a page's own blocks,
       which relinkPages does not reach) never puts ?page=N in the address over the home page, nor counts a page visit:
       like relinkPages, it leads to the products instead (nowhere when the store shows none) */
    if (!data.pages.some((p) => p.id === id)) {
      const shop = pageShop;
      if (shop) showSection(shop);
      return;
    }
    /* a page of the store is not part of the search: the box empties (Back still comes back to the results) */
    if (queryNow.current) endSearch(false);
    setOwnProduct(null);
    putCat(null);
    setPageId(id);
    moveTo({ product: null, page: id });
    root.current?.scrollIntoView({ block: "start" });
  };
  const openProduct = (id: number) => {
    if (design) return;
    setPageId(null);
    setOwnProduct(id);
    moveTo({ product: id, page: null });
    root.current?.scrollIntoView({ block: "start" });
  };
  const closePage = () => {
    setOwnProduct(null);
    if (design) design.openPage?.(null);
    else {
      setPageId(null);
      /* a product opened from a category goes back to the category; else back to the results when the box still holds
         a search (a product opened from them), else the home page */
      const cat = productId !== null ? catNow.current : null;
      if (cat) return moveTo({ product: null, page: null, cat });
      putCat(null);
      moveTo({ product: null, page: null, q: suggestOn ? resultsNow.current : queryNow.current });
    }
  };
  /* A category of the store: its own address, its products only. Not in the designer (its preview shows the home page). */
  const openCategory = (name: string) => {
    if (design) return;
    const cat = matchCategory(name, data.categories, data.catList);
    if (!cat) return;
    /* the search box empties (Back still comes back to the results) */
    if (queryNow.current) endSearch(false);
    setOwnProduct(null);
    setPageId(null);
    putCat(cat);
    moveTo({ product: null, page: null, cat });
    root.current?.scrollIntoView({ block: "start" });
  };
  /* The shopper's account pages (the header's account icon and its menu): their own address, ?account=<tab>, so Back
     and a reload come back to them */
  const openAccount = (tab: AccountTab) => {
    if (!routed || !visitor) return;
    if (queryNow.current) endSearch(false);
    setMenu(false);
    setOwnProduct(null);
    setPageId(null);
    putCat(null);
    putAcct(tab);
    try {
      const url = accountAddress(tab);
      if (url !== window.location.pathname + window.location.search) {
        window.history.replaceState({ ...window.history.state, sfY: window.scrollY }, "", window.location.href);
        window.history.pushState({ sfY: 0 }, "", url);
      }
    } catch {
      /* the address stays as it is; the account still opens */
    }
    root.current?.scrollIntoView({ block: "start" });
  };
  const closeAccount = () => {
    moveTo({ product: null, page: null });
    root.current?.scrollIntoView({ block: "start" });
  };
  /* the address of a product or a category, for its links (a new tab or a shared link opens it): only where the address
     follows the store. The public store's is worked out without the browser (the server draws the links too); the
     preview's keeps the rest of its own address (?theme=…). */
  const addressFor = (v: View): string | undefined => {
    if (!routed) return undefined;
    if (visitor) return storeAddress(visitor.setup.slug, v, data.pages, linkLang);
    try {
      return addressOf(v, data.pages);
    } catch {
      return undefined;
    }
  };
  const categoryHref = (name: string) => addressFor({ product: null, page: null, cat: name });
  /* the store's published policies in the visitor's language, for the checkout's links by the order button and the
     thank-you's return policy (pages test 18 Dec 2026): each at its own address, opened in a new tab so the checkout
     stays as it is; where the store has no addresses of its own (the designer) the cart closes and the page opens */
  const cartPolicies: StorePolicyLink[] = LEGAL_PAGES.flatMap((k) => {
    const pg = data.pages.find((x) => x.legal === k);
    if (!pg || !pg.title.trim()) return [];
    const href = addressFor({ product: null, page: pg.id });
    return [{ key: k, title: pg.title, ...(href ? { href } : { onOpen: () => { setCartOpen(false); setQuick(null); openPageS(pg.id); } }) }];
  });
  /* a page of the store's own address (?page=<its address or number>), for its links: only a page customers can open
     (one that is gone has no link at all: hideDeadPageLinks) */
  const pageHref = (id: number) => (data.pages.some((p) => p.id === id) ? addressFor({ product: null, page: id }) : undefined);
  /* A menu link that names one of the store's categories (its words, in either language) and leads to a part of the
     home page ("Women" to the products) leads to that category's own page instead. Links to a page of the store or a
     web address, and links that name no category, stay as they are. Not in the designer. */
  const linkCategory = (labels: (string | undefined)[], to?: string): string | null => {
    /* a link to a category he picked ("cat:Women"): that category while the store has it (else all the products: goTo) */
    const named = categoryOfLink(to);
    if (named !== null) return design ? null : matchCategory(named, data.categories, data.catList);
    if (design || !to || resolveLink(to)?.kind !== "section") return null;
    for (const l of labels) {
      const c = matchCategory(l, data.categories, data.catList);
      if (c) return c;
    }
    return null;
  };
  /* The public store, once its products are in: the kept basket (checked against them) and the product or page of the
     address. One the store does not have (any more) shows the store, and the address becomes the store's own. Before
     the first paint, so neither the empty basket nor the home page flashes first. */
  useLayoutEffect(() => {
    if (settled || !measured || !storeDataReady(saved)) return;
    const kept = readBasket(basketStore, data.products);
    setQtyMap(kept.qty);
    /* what the kept basket lost since he was last here (sold out, gone, fewer left): the cart names it */
    setBasketLost(kept.lost);
    const v = viewInAddress(data.pages);
    const product = v.product !== null && data.products.some((p) => p.id === v.product) ? v.product : null;
    const page = product === null && v.page !== null && data.pages.some((p) => p.id === v.page) ? v.page : null;
    /* a category the store has, in the store's own spelling */
    const cat = product === null && page === null ? matchCategory(v.cat, data.categories, data.catList) : null;
    /* a search in the address (only on the home page) is typed back into the box and its results shown */
    const q = product === null && page === null && !cat ? v.q : "";
    setOwnProduct(product);
    setPageId(page);
    putCat(cat);
    const gone = (v.product !== null && product === null) || (v.page !== null && page === null);
    setLost(gone);
    if (q) {
      queryNow.current = q;
      setQuery(q);
      setResultsQ(q);
    }
    /* an address that leads nowhere keeps its ?p= / ?page=: the store's "page not found" belongs to it, and the page's
       first (streamed-in) look and the full store that replaces it both read it the same way (rewriting it to the home
       address here made the second one show the home page instead) */
    if (!gone && (product !== v.product || page !== v.page || (cat ?? "") !== v.cat || q !== v.q)) {
      try {
        window.history.replaceState(window.history.state, "", addressOf({ product, page, cat, q }, data.pages));
      } catch {
        /* the address stays as it is */
      }
    }
    /* the shopper's account (?account=<tab>) on the store's home address */
    if (visitor && product === null && page === null && !cat && !q) putAcct(accountTabOf(new URLSearchParams(window.location.search).get("account")));
    setSettled(true);
  }, [settled, measured, saved, basketStore, data.products, data.pages, data.categories]); // eslint-disable-line react-hooks/exhaustive-deps
  /* the basket is kept on every change (an order placed empties it, so it is removed) */
  useEffect(() => {
    if (settled && basketStore) writeBasket(basketStore, qty);
  }, [settled, basketStore, qty]);
  /* the newest store data, for the browser's events below */
  const dataNow = useRef(data);
  dataNow.current = data;
  /* another tab of the same store changed the basket: this one follows it */
  useEffect(() => {
    if (!settled || !basketStore) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === basketStore) setQtyMap(readBasket(basketStore, dataNow.current.products).qty);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [settled, basketStore]);
  /* A reminder's link (?cart=<id>-<signature>, emailed by the store: server/storeCarts.ts): once the kept basket is in,
     the cart he left is added back to it (visitorBasket.ts withRestored) and the cart opens. The link leaves the
     address at once, so a reload or a shared address doesn't bring it back again. Asked once per page. */
  const [cartLink] = useState(() => {
    try {
      return typeof window === "undefined" ? "" : (new URLSearchParams(window.location.search).get("cart") ?? "").slice(0, 80);
    } catch {
      return "";
    }
  });
  const cartLinkUsed = useRef(false);
  useEffect(() => {
    if (!settled || !routed || !visitor || !cartLink || cartLinkUsed.current) return;
    cartLinkUsed.current = true;
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete("cart");
      window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
    } catch {
      /* the address stays as it is */
    }
    void fetch(`/api/public/store/${encodeURIComponent(visitor.setup.slug)}/cart`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restore: cartLink }),
    })
      .then((r) => (r.ok ? (r.json() as Promise<{ result?: string; lines?: unknown }>) : null))
      .then((j) => {
        if (j?.result !== "ok") return;
        /* the link goes with this basket's saves: the server lets it take that reminded cart over (one cart per address) */
        keepCartLink(visitor.setup.slug, cartLink);
        const got = withRestored(qtyNow.current, j.lines, dataNow.current.products);
        if (!got.back) return;
        setQtyMap(got.qty);
        setCartOpen(true);
      })
      .catch(() => {
        /* offline or the link is too old: the store opens as usual */
      });
  }, [settled, routed, visitor, cartLink]);
  /* Back and Forward: the product or page of that address, at the place on the page he left it */
  const [popAt, setPopAt] = useState<{ y: number | null } | null>(null);
  useEffect(() => {
    if (!routed) return;
    const onPop = (e: PopStateEvent) => {
      const d = dataNow.current;
      const v = viewInAddress(d.pages);
      const product = v.product !== null && d.products.some((p) => p.id === v.product) ? v.product : null;
      const page = product === null && v.page !== null && d.pages.some((p) => p.id === v.page) ? v.page : null;
      const cat = product === null && page === null ? matchCategory(v.cat, d.categories, d.catList) : null;
      setOwnProduct(product);
      setPageId(page);
      setLost((v.product !== null && product === null) || (v.page !== null && page === null));
      /* Back from a product to its category: the category address. Back from a product to the home page: none. A
         product's own address keeps the category it was opened from, if any (its Back button goes there). */
      if (product === null) {
        catNow.current = cat;
        setOwnCat(cat);
      }
      /* the search box follows the address too: the search of a results address, empty elsewhere */
      clearTimeout(searchTimers.current.leave);
      clearTimeout(searchTimers.current.url);
      const q = product === null && page === null && !cat ? v.q : "";
      putAcct(product === null && page === null && !cat && !q ? accountTabOf(new URLSearchParams(window.location.search).get("account")) : null);
      queryNow.current = q;
      homeY.current = null;
      setQuery(q);
      setResultsQ(q);
      const y = (e.state as { sfY?: unknown } | null)?.sfY;
      setPopAt({ y: typeof y === "number" ? y : null });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [routed]);
  useLayoutEffect(() => {
    if (!popAt) return;
    if (popAt.y !== null) window.scrollTo(0, popAt.y);
    else root.current?.scrollIntoView({ block: "start" });
  }, [popAt]);
  /* The page open is no longer one of the store's in this language (the language button pressed on a page with nothing
     to show in the other one): the store's "page not found", as a reload of the same address shows, never the home page
     under the page's address; back on the page once it is one again. An address that opened on "page not found" (a
     page written in the other language only: useStoreData) opens the page once the language button makes it one. */
  useEffect(() => {
    if (design || !settled) return;
    if (ownPage !== null) {
      setLost(!data.pages.some((p) => p.id === ownPage));
      return;
    }
    if (!lost || !routed || ownProduct !== null) return;
    const v = viewInAddress(data.pages);
    if (v.product === null && v.page !== null && data.pages.some((p) => p.id === v.page)) {
      setPageId(v.page);
      setLost(false);
    }
  }, [design, settled, ownPage, data.pages, lost, routed, ownProduct]);
  /* (in the designer, a page he turned off is still shown while he edits it, marked as hidden) */
  const shownPage = pageId !== null ? data.pages.find((p) => p.id === pageId) ?? (design ? data.hiddenPages?.find((p) => p.id === pageId) : undefined) : undefined;
  const shownHidden = !!design && pageId !== null && !data.pages.some((p) => p.id === pageId) && !!shownPage;
  /* The public store only (never the merchant's preview, the designer or the tour): each page a visitor opens is counted
     for the merchant's visitor numbers (components/storeVisits.ts). Sent once per page: the same page drawn again is not
     a new one, and closing the cart is not either. */
  const visitSlug = visitor && !design && !skeleton ? visitor.setup.slug : "";
  const counted = useRef("");
  useEffect(() => {
    /* counted once the address's product or page is open (a link to a product counts the product, not the home page) */
    if (!visitSlug || !settled) return;
    /* a category is part of the home page's visit (no visit of its own: storeVisits.ts counts home, product, page, cart) */
    const key = ownProduct !== null ? `product:${ownProduct}` : ownPage !== null ? `page:${ownPage}` : "home";
    if (counted.current === key) return;
    counted.current = key;
    sendVisit(visitSlug, ownProduct !== null ? "product" : ownPage !== null ? "page" : "home", ownProduct);
  }, [visitSlug, settled, ownPage, ownProduct]);
  useEffect(() => {
    if (!visitSlug || !cartOpen) return;
    counted.current = "cart";
    sendVisit(visitSlug, "cart");
  }, [visitSlug, cartOpen]);
  /* the designer's product page with no products in the store: a sample product, so the page can still be designed */
  const sampleProduct = useMemo(() => (design && showProduct && !(products ?? data.products).length ? sampleProducts(lang)[0] : undefined), [design, showProduct, products, data.products, lang]);
  const shownProduct = (productId !== null ? data.products.find((x) => x.id === productId) : undefined) ?? sampleProduct;
  /* the category open (never in the designer), in the store's own spelling, and its products */
  /* the designer's category page: the store's first category (none yet: a sample name, and the words for a category with no products) */
  const designCat = design && showView === "category" ? data.categories[0] ?? (lang === "ar" ? "تصنيف" : "A category") : null;
  const shownCat = design ? designCat : ownCat ? matchCategory(ownCat, data.categories, data.catList) : null;
  const catItems = useMemo(() => (shownCat ? data.products.filter((p) => inCategory(p, shownCat)) : []), [shownCat, data.products]);

  /* The search. While the box holds words, the home page gives way to one block of results at the top of the store
     (search.ts: name, categories and the merchant's words about the product; hidden products are never in the store's
     list, so never found). Clearing it (the box's ×, Escape, an empty box or "Clear search") brings the home page back
     as it was: its sections stay drawn underneath, only hidden, and the page goes back to where he was. */
  const index = useMemo(() => searchIndex(data.products), [data.products]);
  /* the merchant's own thank-you words (the designer's thank-you page), in the language shown */
  const doneWords = useMemo(() => ({ title: config.texts.doneTitle?.[lang]?.trim() ?? "", text: config.texts.doneText?.[lang]?.trim() ?? "" }), [config.texts, lang]);
  /* the designer's search pages: a search for the first product's first word, or for words nothing matches */
  const designQ = !design ? "" : showView === "search" ? (data.products[0] ?? sampleProducts(lang)[0])?.name.trim().split(/\s+/)[0] || (lang === "ar" ? "قميص" : "shirt") : showView === "searchNone" ? (lang === "ar" ? "كلمات لا تطابق أي منتج" : "words that match nothing") : "";
  const suggestOn = config.nav.suggest !== false;
  const searchQ = interactive ? (suggestOn ? resultsQ : query).trim() : designQ;
  /* the products the list under the box offers for what is typed (the full results are `found`) */
  const typedFound = useMemo(() => (suggestOn && interactive && query.trim() ? searchProducts(index, query) : []), [suggestOn, interactive, index, query]);
  const suggestShown = suggestOn && interactive && suggestIn !== null && !suggestShut && !!query.trim() && query.trim() !== resultsQ.trim();
  /* (the designer's search results in a store with no products yet: sample products, so the page can still be designed) */
  const found = useMemo(() => (!searchQ || (design && showView === "searchNone") ? [] : design && showView === "search" && !data.products.length ? sampleProducts(lang).slice(0, 4) : searchProducts(index, searchQ)), [index, searchQ, design, showView, data.products.length, lang]);
  /* the store's "page not found": an address that leads nowhere on the public store, or the designer's page menu */
  const notFoundShown = design ? showView === "notFound" : lost && !searchQ;
  welcomeFree.current = productId === null && pageId === null && !ownCat && !acct && !notFoundShown && !searchQ && !cartOpen && !quick && !menu;
  /* what is open now, for the timers below */
  const viewNow = useRef({ product: productId, page: pageId, cat: design ? null : ownCat });
  viewNow.current = { product: productId, page: pageId, cat: design ? null : ownCat };
  /* a product, a page or a category is open (not the home page) */
  const awayNow = () => viewNow.current.product !== null || viewNow.current.page !== null || !!viewNow.current.cat;
  /* the public store's address follows the search on the home page, a moment after the last key (one entry: Back
     does not step through every letter). A search that starts there (typed, or a category of the sidebar) is a new
     entry, so Back comes back to the home page as it was instead of leaving the store; the letters after it change
     that entry only. */
  const searchPush = useRef(false);
  const markQuery = (q: string, now: boolean) => {
    if (!routed) return;
    clearTimeout(searchTimers.current.url);
    const put = () => {
      try {
        /* only while the home page is open (a product opened meanwhile has its own address) */
        const v = viewInAddress(dataNow.current.pages);
        if (v.product !== null || v.page !== null || v.cat) return;
        /* the whole address the home page shows now: his account page while it is still open (a suggestion picked on it),
           else the search (or none), with no ?account once the account page closed. Left as it is when it already says
           that, so its place in Back stays */
        const tab = acctNow.current;
        const url = tab && !q.trim() ? accountAddress(tab) : addressOf({ product: null, page: null, q });
        if (url === window.location.pathname + window.location.search) return;
        if (searchPush.current && q) {
          searchPush.current = false;
          /* Back comes back to where he was on the home page */
          window.history.replaceState({ ...window.history.state, sfY: homeY.current ?? window.scrollY }, "", window.location.href);
          window.history.pushState({ sfY: 0 }, "", url);
        } else window.history.replaceState(window.history.state, "", url);
      } catch {
        /* the address stays as it is; the search still works */
      }
    };
    if (now) put();
    else searchTimers.current.url = setTimeout(put, 300);
  };
  /* A search typed on a product, a page or a category of the store: that page closes and the results show on the home page, as a
     new address (Back comes back to the product). Not in the designer, whose page menu chooses what it shows. */
  const leaveToResults = () => {
    clearTimeout(searchTimers.current.leave);
    const q = queryNow.current.trim();
    if (!q || design || !awayNow()) return;
    homeY.current = null;
    scrollNext.current = "top";
    setOwnProduct(null);
    setPageId(null);
    putCat(null);
    moveTo({ product: null, page: null, q });
  };
  const typeQuery = (value: string) => {
    if (!interactive) return;
    const v = value.slice(0, SEARCH_MAX);
    const was = queryNow.current.trim();
    const now = v.trim();
    queryNow.current = v;
    setQuery(v);
    /* with suggestions: typing only fills the list under the box; an emptied box takes the results away (as below) */
    if (suggestOn) {
      setSuggestShut(false);
      setSuggestAt(-1);
      if (!now && resultsNow.current) {
        setResultsQ("");
        if (design || awayNow()) return;
        searchPush.current = false;
        scrollNext.current = homeY.current ?? "top";
        homeY.current = null;
        markQuery("", true);
      }
      return;
    }
    /* a search leaves his account pages (as every other way out does, moveTo): the results show in their place */
    putAcct(null);
    if (design) return;
    if (awayNow()) {
      /* on a product or a page: the results open after a short pause in typing (or at once with Enter) */
      clearTimeout(searchTimers.current.leave);
      if (now) searchTimers.current.leave = setTimeout(leaveToResults, 450);
      return;
    }
    if (!was && now) {
      /* a search starts on the home page: kept where he was, and the results come into view */
      homeY.current = window.scrollY;
      scrollNext.current = "results";
      searchPush.current = true;
    } else if (was && !now) {
      searchPush.current = false;
      scrollNext.current = homeY.current ?? "top";
      homeY.current = null;
    }
    markQuery(now, !now);
  };
  /* the search is over without going back anywhere (a page of the store or a part of the home page was chosen) */
  /* `address`: the home page's address loses its search too; otherwise it keeps it (written now if it was still
     waiting), so Back from the page he opens comes back to these results */
  const endSearch = (address: boolean) => {
    clearTimeout(searchTimers.current.leave);
    /* (with suggestions, the words whose results show, never words only typed) */
    markQuery(address ? "" : (suggestOn ? resultsNow.current : queryNow.current).trim(), true);
    queryNow.current = "";
    homeY.current = null;
    setQuery("");
    setResultsQ("");
  };
  /* with suggestions: Enter or "See all results" shows every product found, on the home page (from a product, a page or a
     category it opens there, as a new address Back comes back from) */
  const showResults = () => {
    const q = queryNow.current.trim();
    if (!q) return;
    setSuggestShut(true);
    putAcct(null);
    if (design) return setResultsQ(q);
    if (awayNow()) {
      setResultsQ(q);
      return leaveToResults();
    }
    if (q === resultsNow.current.trim()) return root.current?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
    if (!resultsNow.current.trim()) {
      homeY.current = window.scrollY;
      searchPush.current = true;
    }
    scrollNext.current = "results";
    setResultsQ(q);
    markQuery(q, true);
  };
  /* a product picked from the list: the box empties and its page opens, as a new address (like every other way out of
     the search, the address under it keeps its results or his account page, so Back comes back to them) */
  const pickSuggest = (id: number) => {
    setSuggestShut(true);
    endSearch(false);
    if (compact) (document.activeElement as HTMLElement | null)?.blur?.();
    openProduct(id);
  };
  useEffect(() => () => {
    clearTimeout(searchTimers.current.leave);
    clearTimeout(searchTimers.current.url);
  }, []);
  /* after the drawing: to the results, to the top of the store, or back to his place on the home page */
  useLayoutEffect(() => {
    const go = scrollNext.current;
    if (go === null) return;
    scrollNext.current = null;
    if (typeof go === "number") window.scrollTo(0, go);
    else root.current?.scrollIntoView({ block: "start", behavior: go === "results" && !reduceMotion ? "smooth" : "auto" });
  });
  /* the keys of every search box: Escape clears it (a second one closes a search that opened from its icon), Enter shows
     the results (on a product page at once) */
  const searchKeys = (e: React.KeyboardEvent<HTMLInputElement>) => {
    /* the list under the box: the arrows go through its products and "See all results" (Enter opens the one chosen), and
       Escape closes it first */
    const options = suggestShown && typedFound.length ? Math.min(typedFound.length, 5) + 1 : 0;
    if (options && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setSuggestAt((a) => (e.key === "ArrowDown" ? (a + 1) % options : a <= 0 ? options - 1 : a - 1));
      return;
    }
    if (options && e.key === "Enter" && suggestAt >= 0 && suggestAt < options) {
      e.preventDefault();
      if (suggestAt < options - 1) pickSuggest(typedFound[suggestAt].id);
      else {
        showResults();
        if (compact) e.currentTarget.blur();
      }
      return;
    }
    if (suggestShown && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setSuggestShut(true);
      return;
    }
    if (suggestOn && e.key === "Enter" && query.trim()) {
      e.preventDefault();
      showResults();
      if (compact) e.currentTarget.blur();
      return;
    }
    if (e.key === "Escape" && query) {
      e.preventDefault();
      e.stopPropagation();
      typeQuery("");
    } else if (e.key === "Enter" && query.trim() && !design) {
      e.preventDefault();
      if (awayNow()) leaveToResults();
      else root.current?.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
      /* on a phone the keyboard goes away, so the results can be seen */
      if (compact) e.currentTarget.blur();
    }
  };
  /* the × in a search box: clears it and keeps the cursor in the box */
  const clearX = (className: string) =>
    query && interactive ? (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const field = e.currentTarget.parentElement?.querySelector("input");
          typeQuery("");
          field?.focus({ preventScroll: true });
        }}
        aria-label={searchCopy[lang].clear}
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sf-text/60 transition hover:bg-black/[0.06] hover:text-sf-text [&>svg]:h-4 [&>svg]:w-4 ${className}`}
      >
        {icons.close}
      </button>
    ) : null;
  /* the results' own "Clear search": the cursor goes back to the search box when one is showing */
  const clearFromResults = () => {
    typeQuery("");
    root.current?.querySelector<HTMLInputElement>("header input")?.focus({ preventScroll: true });
  };
  /* What the sections are given. It stays the same object while nothing they use changes, so editing one section draws only that
     section again: the sections see only the look (theme, texts, cards) and the products, never the list of sections or the footer,
     and the actions below are stable and always call the newest version. */
  const latest = useRef({ openPage, openProduct, openCategory, showSection: (_: string) => {}, design });
  latest.current = { ...latest.current, openPage, openProduct, openCategory, design };
  const openPageS = useCallback((id: number) => latest.current.openPage(id), []);
  const openProductS = useCallback((id: number) => latest.current.openProduct(id), []);
  const openCategoryS = useCallback((name: string) => latest.current.openCategory(name), []);
  /* the addresses of products and categories, for their links (the same while the store's address is the same) */
  const addressSlug = routed ? (visitor ? visitor.setup.slug : "/") : "";
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pagesKey = data.pages.map((p) => `${p.id}:${p.address ?? ""}`).join(",");
  const hrefs = useMemo(() => (addressSlug ? { product: (id: number) => addressFor({ product: id, page: null }), category: categoryHref, page: pageHref } : null), [addressSlug, pagesKey, linkLang]);
  const showSectionS = useCallback((id: string) => {
    if (!latest.current.design) latest.current.showSection(id);
  }, []);
  const look = useMemo(() => ({ theme: config.theme, texts: config.texts, cards: config.cards }), [config.theme, config.texts, config.cards]);
  const goods = useMemo(() => ({ products: data.products, categories: data.categories, catList: data.catList, color: data.color, isDemo: data.isDemo, ratings: data.ratings }), [data.products, data.categories, data.catList, data.color, data.isDemo, data.ratings]);
  const shop = pageShop;
  /* what the store offers now (the ways to pay and home delivery, as its checkout works them out): the promises of its
     parts follow it (sellsOf) */
  const sellsNow = sellsOf(platform, data);
  const sellsKey = `${sellsNow.pays.join()}|${sellsNow.delivers}|${sellsNow.returns}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sells = useMemo(() => sellsNow, [sellsKey]);
  /* the public store only: where its newsletter block sends a visitor's email (POST /api/public/store/<link>/newsletter),
     and on which of its pages he signed up */
  const signSlug = visitor && !design && !skeleton ? visitor.setup.slug : "";
  const signPage = ownProduct !== null ? null : ownPage;
  const signProduct = ownProduct !== null;
  const signupTo = useMemo(() => (signSlug ? { slug: signSlug, page: signPage, product: signProduct } : undefined), [signSlug, signPage, signProduct]);
  /* the coupon's discount in the cart (CartPanel onDiscount): the free-delivery bar and the product page count the
     products after it, as the cart and the server do */
  const [cartOff, setCartOff] = useState(0);
  /* and why a delivered order doesn't get free delivery although it reaches the amount (CartPanel onFreeMiss): the bar
     and the product page then say why, never "free" while delivery is charged */
  const [freeMiss, setFreeMiss] = useState<FreeMiss>("");
  const ctx: Ctx = useMemo(
    () => ({ lang, compact, data: goods, config: look, shop, design, owner, visitor: !!visitor, signupTo, interactive, qty, off: cartOff, freeMiss, setQty: addQty, buyNow: design ? undefined : buyNow, openPage: openPageS, openProduct: openProductS, openCategory: design ? undefined : openCategoryS, hrefs: hrefs ?? undefined, showSection: showSectionS, sells }),
    [lang, compact, goods, look, shop, design, owner, visitor, signupTo, interactive, qty, cartOff, freeMiss, addQty, buyNow, openPageS, openProductS, openCategoryS, hrefs, showSectionS, sells],
  );

  /* his text and title colors, unless they vanish on his background (the same color, or too close): then automatic ones that read */
  const pageText = legibleOn(config.theme.text, config.theme.background);
  const pageTitle = legibleOn(config.theme.titleColor || pageText, config.theme.background, pageText);
  /* the header's own colors («ألوان رأس الصفحة»): its bar, and its words and links, which stay readable on it (an automatic
     color takes the place of one that does not read). Set on the header as its --sf-* colors, so everything inside it (the
     links, the name, a dropdown under a link) follows; none set: the page's, as before */
  const headBg = hex(config.header.background);
  const headGround = headBg || config.theme.background;
  const headInk = legibleOn(hex(config.header.text) || pageText, headGround, pageText);
  const headOwn = !!headBg || !!hex(config.header.text);
  const headVars = (headOwn ? { "--sf-bg": headGround, "--sf-text": headInk, "--sf-title": headInk, "--sf-primarytext": readableOn(primary, headGround, headInk), "--sf-accenttext": readableOn(config.theme.accent || primary, headGround, headInk), color: headInk } : {}) as React.CSSProperties;
  const vars = {
    "--sf-primary": primary,
    "--sf-on": inkOnFill(config.theme, primary),
    /* whiteInk: the words of the cart's buttons, which stay the most readable ones on the store's colour */
    ...(config.theme.fx?.includes("whiteInk") ? { "--sf-btnon": inkOnFill({ ...config.theme, fx: config.theme.fx.filter((x) => x !== "whiteInk") }, primary) } : {}),
    "--sf-bg": config.theme.background,
    "--sf-text": pageText,
    "--sf-title": pageTitle,
    "--sf-r": radiusValue[config.theme.radius],
    /* The same choice of corners, for the other shapes: big cards and blocks, the pictures inside them, and buttons and pills */
    "--sf-r2": { none: "0px", md: "16px", xl: "28px" }[config.theme.radius],
    "--sf-ri": { none: "0px", md: "8px", xl: "20px" }[config.theme.radius],
    "--sf-pill": { none: "0px", md: "12px", xl: "999px" }[config.theme.radius],
    /* the buttons on the big picture and the banners: his own shape, or the corners' choice */
    /* corners6: 6px, until he picks round, soft or square himself */
    "--sf-btn": config.theme.fx?.includes("corners6") && (config.theme.buttonShape ?? "slight") === "slight" ? "6px" : config.theme.buttonShape ? { round: "999px", soft: "10px", slight: "3px", square: "0px" }[config.theme.buttonShape] : { none: "0px", md: "12px", xl: "999px" }[config.theme.radius],
    "--sf-accent": config.theme.accent || primary,
    /* The sale badges, sale prices and the basket count: his sale color, or the store color */
    "--sf-sale": config.theme.saleColor || primary,
    "--sf-onsale": inkOnFill(config.theme, config.theme.saleColor || primary),
    /* raqmi: its wide buttons in the middle of the page take the button color too */
    ...(config.theme.fx?.includes("raqmi") && config.theme.buttonColor ? { "--rq-fill": config.theme.buttonColor, "--rq-onfill": inkOnFill(config.theme, config.theme.buttonColor) } : {}),
    /* the sale and accent colors when they color words: kept readable on the page's background */
    "--sf-saletext": readableOn(config.theme.saleColor || primary, config.theme.background, pageText),
    "--sf-primarytext": readableOn(primary, config.theme.background, pageText),
    "--sf-accenttext": readableOn(config.theme.accent || primary, config.theme.background, pageText),
    "--sf-heading": headingFamily(config.theme),
    "--sf-sy": config.theme.spacing === "airy" ? "96px" : "40px",
    "--sf-syc": config.theme.spacing === "airy" ? "56px" : "28px",
    "--sf-sb": config.theme.spacing === "airy" ? "16px" : "40px",
    "--sf-sbc": config.theme.spacing === "airy" ? "8px" : "28px",
    /* the room on each side of the content's column on a wide screen (0 on a phone, in the designer): worked out by the
       browser from the store's own width (the root is a size container, so 100cqw is its width), so the page's first HTML,
       before its code runs, and the loading screen already reach the edges like the store will */
    containerType: "inline-size",
    "--sf-gut": `max(0px, calc((100cqw - ${STORE_COLUMN}px) / 2))`,
    background: config.theme.background,
    color: pageText,
    fontFamily: fontFamily[config.theme.font] || undefined,
  } as React.CSSProperties;

  /* the search bar and the basket are always there, and the header always stays in view while scrolling (no longer
     switches in the designer; older saved designs that turned them off get them back) */
  /* the language button: never in a store in one language; while Diwan's store_english is on, a design that chose its
     language shows it for both only (storeEnglish.ts), whatever its old switch says */
  const chosenLang = platform.store_english.on && config.header.storeLanguage ? config.header.storeLanguage : null;
  const h = { ...config.header, showSearch: true, showCart: true, sticky: true, ...(onlyLang ? { showLanguage: false } : chosenLang ? { showLanguage: chosenLang === "both" } : {}) };
  /* The language button (header.showLanguage, off unless he turns it on; with Diwan's store_english switch on it is the
     store's language, components/storeEnglish.ts, and a store in one language never shows it): it switches the store between Arabic and
     English for this visitor, and on the public store it is remembered for this store, so he finds it in his language
     when he comes back. A text he wrote in one language only shows in that language only (sections.tsx inLang). In
     the designer it shows where it goes, and a click picks the header as anywhere else. */
  /* the footer's own language button (footer.showLanguage): never in a store in one language, like the header's */
  const footLang = !!config.footer.showLanguage && !onlyLang;
  const langStore = routed && visitor ? `bastah-store-lang:${visitor.setup.slug.trim().toLowerCase()}` : "";
  const switchLang = (e: React.MouseEvent) => {
    if (design) return;
    e.stopPropagation();
    const to = lang === "ar" ? "en" : "ar";
    setLang(to);
    /* an address that names a language (?lang=, a shared link) names the new one, so the address and the page agree (a
       reload or a copied link opens what he sees) */
    try {
      const u = new URL(window.location.href);
      if (u.searchParams.has("lang")) {
        u.searchParams.set("lang", to);
        window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
      }
    } catch {
      /* the address stays as it is */
    }
    if (langStore) {
      try {
        localStorage.setItem(langStore, to);
      } catch {
        /* storage turned off: the choice holds until the page is left */
      }
    }
  };
  const langPicked = useRef(false);
  useEffect(() => {
    if (!langStore || !(h.showLanguage || footLang) || langPicked.current) return;
    langPicked.current = true;
    try {
      /* a link that names its language (?lang=ar or ?lang=en, a shared link: Prefs shows it in it) wins for this visit
         over the language he picked here before (pages test, 18 Dec 2026); his pick stays kept for his next visit */
      const asked = new URLSearchParams(window.location.search).get("lang");
      if (asked === "ar" || asked === "en") return;
      const kept = localStorage.getItem(langStore);
      if ((kept === "ar" || kept === "en") && kept !== lang) setLang(kept);
    } catch {
      /* storage turned off: the visitor's own language */
    }
  }, [langStore, h.showLanguage, footLang]); // eslint-disable-line react-hooks/exhaustive-deps
  const langLabel = lang === "ar" ? "Switch to English" : "التبديل إلى العربية";
  const langButton = (className: string, style?: React.CSSProperties) =>
    h.showLanguage ? (
      <button type="button" onClick={switchLang} aria-label={langLabel} title={langLabel} lang={lang === "ar" ? "en" : "ar"} className={`${className} text-sm font-bold`} style={style}>
        {lang === "ar" ? "EN" : "ع"}
      </button>
    ) : null;
  /* The shopper's account icon (ShopperAccount.tsx): the public store only, drawn like the header's other buttons; a text
     header (`word`) writes «حسابي» instead. A theme's preview that opens its sample pages shows its look, as the designer does */
  const accountButton = (className: string, style?: React.CSSProperties, word = false) =>
    routed && visitor ? <AccountButton lang={lang} className={className} style={style} word={word} onOpen={openAccount} onSignOut={() => acctNow.current && closeAccount()} /> : design || samplePages ? <AccountButtonLook lang={lang} className={className} style={style} word={word} /> : null;
  const tagline = inLang(config.identity.tagline, lang);
  /* the name shows beside the logo unless he switched it off; with no logo the name always shows */
  const nameShown = config.identity.showName !== false || !config.identity.showLogo;
  /* the designer with no store name yet: an empty, dashed place for it (never a made-up name that looks saved) */
  const namePlace = design && store && !store.name?.trim() ? (
    <span className="truncate rounded-md border-2 border-dashed border-rose-400 px-2.5 py-0.5 text-sm font-bold text-rose-500">{lang === "ar" ? "اكتب اسم متجرك" : "Write your store name"}</span>
  ) : null;
  /* the logo's height in the header (his size, a little smaller on a phone; none: 40) */
  /* (on a phone a big logo beside the name is held to 48 px, so the name keeps room to show its start: b2 test #1) */
  const logoPx = config.identity.logoSize ? (compact ? Math.min(Math.round(config.identity.logoSize * 0.75), nameShown ? 48 : 90) : config.identity.logoSize) : 40;
  const nameSizeOwn = config.identity.nameSize ? (compact ? Math.round(config.identity.nameSize * 0.75) : config.identity.nameSize) : undefined;
  /* «رأس شفاف فوق الغلاف» / "See-through over the cover" (header.overCover, owner's decision #15): on the home page, over an
     edge-to-edge cover that is its first block (coverUnderHeader), the header has no bar of its own and white words with a
     soft shadow; it turns solid once the shopper scrolls (or opens a dropdown, whose panel takes the header's colors). The
     cover gets the header's height as extra room at its top (--sf-over, sections.tsx Hero), so nothing hides under it. The
     designer draws the page from its top, so it shows the see-through look. */
  /* the home page's first block as the store draws it (config.ts firstDrawn: at this size, in its place, not empty), in the
     designer too, which draws its stand-ins (the welcome pop-up, an empty block, one of the other screen size) after it
     (homeOrder): its pictures load first, the see-through header sits over it and it gets the room under it */
  /* (the store's one emptiness: sections.tsx partEmptyAt, with the sections' own data, ratings included, and this size's Shop now) */
  const emptyHere = partEmptyAt(config, ctx.data, lang, ctx.sells, compact);
  const firstShown = firstDrawn(config.sections, compact, emptyHere)?.id;
  const overCover = !!config.header.overCover && coverUnderHeader(config, compact, emptyHere) && !(acct && routed && visitor) && !shownProduct && !shownPage && !notFoundShown && !shownCat && !searchQ;
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!overCover || design) return;
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [overCover, design]);
  /* the header's height, kept as it changes: the cover's room under a see-through header (--sf-over), and --sf-head on the
     store's root, which every part that stays in view while the page scrolls (a product page's details, the filters beside
     the products, the account menu) keeps under, since the header always stays at the top too (h.sticky) */
  /* (its layout height, like the width above: the designer shows the store zoomed in or out, and a measure of what is
     drawn on the screen would give the cover too little or too much room, and not change with the zoom) */
  const [headH, setHeadH] = useState(0);
  const headSeen = useRef<ResizeObserver | null>(null);
  const headNode = useRef<HTMLElement | null>(null);
  const headEl = useCallback((el: HTMLElement | null) => {
    headSeen.current?.disconnect();
    headSeen.current = null;
    headNode.current = el;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => setHeadH(Math.round(entry?.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight)));
    ro.observe(el);
    headSeen.current = ro;
  }, []);
  /* a theme's header that leaves while he scrolls down and comes back on the way up (theme.fx hideHeader) */
  const hidesHead = !design && !!config.theme.fx?.includes("hideHeader");
  useEffect(() => {
    if (!hidesHead) return;
    let last = window.scrollY;
    const on = () => {
      const y = window.scrollY, el = headNode.current;
      if (el && Math.abs(y - last) > 6) { el.toggleAttribute("data-sf-away", y > last && y > 160 && !el.contains(document.activeElement)); last = y; }
    };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [hidesHead]);
  /* where the header ends on the screen now (--sf-headend on the store's root): what opens under it over the page (the
     "Added to cart" box, a dropdown's room) sits there, below a bar above the header at the page's top too, and at the
     screen's top once the header has scrolled away. Kept as the page scrolls or changes size, on the root itself so the
     store is not drawn again on every scroll. (The parts that stay in view while scrolling keep --sf-head: the header
     alone stays at the top.) The designer's zoomed preview keeps --sf-head. */
  useEffect(() => {
    const box = root.current;
    if (design || !box || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const put = () => {
      frame = 0;
      const el = headNode.current;
      box.style.setProperty("--sf-headend", el ? `${Math.max(0, Math.round(el.getBoundingClientRect().bottom))}px` : "0px");
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(put); };
    put();
    /* (any scroll: the store may be inside a box of its own that scrolls) */
    window.addEventListener("scroll", soon, { passive: true, capture: true });
    window.addEventListener("resize", soon);
    const ro = new ResizeObserver(soon);
    ro.observe(box);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", soon, { capture: true });
      window.removeEventListener("resize", soon);
      ro.disconnect();
      box.style.removeProperty("--sf-headend");
    };
  }, [design, headH]);
  /* see-through right now (an open dropdown is checked where the header is drawn): his name and small line take the white */
  const glassTop = overCover && !(cartAsPage && cartOpen) && (!!design || !scrolled);
  /* the name's and the small line's own colors, on the header (the page's background): one that vanishes there gives way to the theme's */
  const nameColor = glassTop ? undefined : (config.identity.nameColor && readsOn(config.identity.nameColor, headGround) && config.identity.nameColor) || undefined;
  const taglineColor = glassTop ? "inherit" : (config.identity.taglineColor && readsOn(config.identity.taglineColor, headGround) && config.identity.taglineColor) || (headBg ? "var(--sf-accenttext)" : "var(--sf-accent)");
  /* in the pill header the name sits on a pill of the text color: his name color there too, where it reads on that pill */
  const pillNameColor = (config.identity.nameColor && readsOn(config.identity.nameColor, pageText) && config.identity.nameColor) || "var(--sf-bg)";
  /* a link's own color, where it reads on what the link sits on (the page, or a white pill); otherwise the usual color */
  const linkColor = (c: string | undefined, on: string) => (c && readsOn(c, on) ? c : undefined);
  const drawerLinkOn = config.theme.titleStyle === "pop" ? "#ffffff" : config.theme.background;
  /* the parts of the store the designer's open settings point at (see spotSignal): an empty one gets a dashed place */
  const spots = useSpots();
  const spotted = (key: string) => !!design && spots.some((s) => s.key === key);
  const taglineHole = !tagline && spotted("identity:tagline");
  /* The logo and name lead to the store's home page: its own address on the public store (a new tab opens it as any
     link does), the home page in place everywhere else. In the designer a click edits them. */
  /* in the language he reads, as every other link (a new tab or a copied link keeps it: storeLinkLang) */
  const homeHref = routed && visitor ? storeAddress(visitor.setup.slug, { product: null, page: null }, data.pages, linkLang) : "#";
  const goHome = () => {
    setMenu(false);
    if (queryNow.current.trim()) endSearch(true);
    setOwnProduct(null);
    setPageId(null);
    putCat(null);
    moveTo({ product: null, page: null });
    root.current?.scrollIntoView({ block: "start" });
  };
  const brandClick = (e: React.MouseEvent) => {
    if (design) {
      e.preventDefault();
      e.stopPropagation();
      design.select("identity");
      return;
    }
    if (homeHref !== "#" && (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0)) return;
    e.preventDefault();
    goHome();
  };
  const brand = (
    <a href={homeHref} data-spot="identity" onClick={brandClick} className={`flex min-w-0 items-center ${compact ? "gap-2" : "gap-2.5"} ${design ? "rounded-md outline-2 outline-offset-4 outline-transparent transition hover:outline-dashed hover:outline-primary" : ""}`}>
      {config.identity.showLogo && <LogoMark logo={logo} name={data.name} size={logoPx} give={nameShown} alone={!nameShown} tile />}
      {(nameShown || tagline || taglineHole) && (
        /* beside a wide logo the logo gives way first (LogoMark give), so the name keeps its room; when the row is shorter
           still the name ends with "…" in its own place (a fixed least width pushed it out under the buttons, cut with no "…") */
        <span className={`flex min-w-0 flex-col ${centered ? "items-center" : nameEnd ? "items-end" : ""}`}>
          {/* his own size wins (a little smaller on a phone); without one, the theme's */}
          {!nameShown ? null : namePlace ?? (config.identity.nameFont ? (
            <span dir="auto" data-sf-bigname={compact && data.name.trim().length > 7 ? "long" : ""} /* a size he set wins over a theme's own */ data-sf-ownsize={config.identity.nameSize ? "" : undefined} className={`max-w-full truncate font-bold ${centered ? "" : nameEnd ? "ltr:text-right rtl:text-left" : "ltr:text-left rtl:text-right"}`} style={{ fontFamily: heroTitleFamily(config.identity.nameFont), color: nameColor, fontSize: nameSizeOwn ?? (compact ? 30 : 40), lineHeight: NAME_LINE }} title={data.name}>{data.name}</span>
          ) : (
            /* on a phone a name with no room on one line goes on to a second (whole words), and only then ends with "…"
               (pages test, 18 Dec 2026: «متجر الحافة» showed as «متجر...» at 360–390px beside the language button) */
            <span dir="auto" className={`max-w-full font-extrabold tracking-tight ${compact ? "line-clamp-2 break-words text-base leading-tight" : "truncate text-xl"} ${centered ? "" : nameEnd ? "ltr:text-right rtl:text-left" : "ltr:text-left rtl:text-right"}`} style={{ color: nameColor, fontSize: nameSizeOwn, lineHeight: nameSizeOwn ? NAME_LINE : undefined }} title={data.name}>{data.name}</span>
          ))}
          {/* the small line under the name ("FINE JEWELRY"), in an elegant italic; Arabic is never slanted or spaced out (it breaks the joined letters).
              On a phone it is smaller and not spaced out: the row has little room, and it was cut */}
          {taglineHole && <SpotHole spot="identity:tagline" text={holeWords[lang].tagline} className="mt-1" />}
          {tagline && (
            <span data-spot="identity:tagline" dir="auto" title={tagline} className={`mt-1 max-w-full truncate ${centered ? "" : nameEnd ? "ltr:text-right rtl:text-left" : "ltr:text-left rtl:text-right"} ${compact ? "text-xs" : "text-sm"} ${compact || config.identity.taglineFont || hasArabic(tagline) ? "" : "tracking-[0.2em]"}`} style={{ fontFamily: config.identity.taglineFont ? heroTitleFamily(config.identity.taglineFont) : "var(--font-elegant-latin), Georgia, serif", fontStyle: config.identity.taglineFont || hasArabic(tagline) ? undefined : "italic", color: taglineColor }}>{tagline}</span>
          )}
        </span>
      )}
    </a>
  );

  /* the search bar opened from its icon (declared before the buttons that use it) */
  const [searchOpen, setSearchOpen] = useState(false);
  /* a little smaller on a phone, so the row keeps room for the store name beside five buttons (the language button
     too: pages test, 18 Dec 2026, «متجر الحافة» was cut to «متجر...» at 390px) */
  const iconBtn = `grid ${compact ? "h-9 w-9" : "h-10 w-10"} shrink-0 place-items-center rounded-full bg-white ring-1 ring-black/[0.08] transition hover:ring-black/25`;
  /* the white buttons and boxes of the header and the menu: their icons and words in the page's colors worked out again
     for white (the page text's rule), so the light text of a dark page never sits on white */
  const onWhite = surfaceInk(ctx, "#ffffff");
  const rowCart = !!config.theme.fx?.includes("hadiya");
  /* the search as an icon beside the basket (it opens its field right beside it), or as a full bar: his choice, and with
     none an icon when the name is in the middle. On a phone there is no room for a bar in the row: always the icon */
  const searchIcon = compact || (config.nav.searchLook ?? (centered ? "icon" : "bar")) === "icon";
  /* the field opened from a search icon: focused at once; Escape or a press anywhere else closes it */
  const searchField = useRef<HTMLInputElement>(null);
  /* in the designer, while his search settings are open, the search field stays open so he sees what he changes (it closes when
     he leaves them); it does not take the cursor or close on a press in the settings */
  const searchSpotted = spotted("search");
  useEffect(() => {
    /* only a search behind an icon has a field to open (an always-open box is already there) */
    const zone = searchSpotted ? root.current?.querySelector("header [data-search-zone]") : null;
    if (!zone) return setSearchOpen(false);
    setSearchOpen(true);
    /* measured once the preview has settled (right after a screen opens it can still be moving into place) */
    const t = setTimeout(() => measureAt(zone), 80);
    return () => clearTimeout(t);
  }, [searchSpotted, config.nav.searchLook, config.nav.style, config.nav.searchSize, config.identity.align, compact]);
  useEffect(() => {
    if (!searchOpen || searchSpotted) return;
    searchField.current?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => { if (!(e.target as Element | null)?.closest?.("[data-search-zone]")) setSearchOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setSearchOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [searchOpen, searchSpotted]);
  /* where the pressed search button sits in the header (its half of the row, and the room from it to the far side), so the
     field opens toward the middle and never past the edge, whichever side the name and buttons are on */
  const [searchAt, setSearchAt] = useState<{ right: boolean; room: number }>({ right: true, room: 288 });
  const measureSearch = (e: React.PointerEvent<HTMLElement>) => measureAt(e.currentTarget);
  function measureAt(el: Element) {
    const row = el.closest("header, [data-sf-side]")?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!row || !row.width) return;
    const right = r.left + r.width / 2 > row.left + row.width / 2;
    setSearchAt({ right, room: Math.round(right ? r.right - row.left - 16 : row.right - r.left - 16) });
  };
  /* A search button with its field right beside it, in the header row (never on a row of its own): on a wide screen it
     opens toward the middle of the row, on a phone just under the button */
  /* «اقتراحات أثناء الكتابة» (decision #25): what each search box gets (`key`: which box it is) to own the list under it */
  const suggestProps = (key: string) =>
    suggestOn && interactive
      ? {
          role: "combobox" as const,
          "aria-autocomplete": "list" as const,
          "aria-expanded": suggestShown && suggestIn === key,
          "aria-controls": `${suggestId}-${key}`,
          "aria-activedescendant": suggestShown && suggestIn === key && suggestAt >= 0 ? `${suggestId}-${key}-${suggestAt}` : undefined,
          onFocus: () => setSuggestIn(key),
          onBlur: () => setSuggestIn((k) => (k === key ? null : k)),
        }
      : {};
  /* The list under the box with the cursor: up to 5 products found (picture, name, price; a press opens it) and "See all
     results", or that nothing matches. A press inside never takes the cursor out of the box. Right to left in Arabic. */
  const suggestList = (key: string) => {
    if (!suggestShown || suggestIn !== key) return null;
    const w = searchCopy[lang];
    const list = typedFound.slice(0, 5);
    const pl = priceLang(config.theme.prices, lang);
    const opt = (i: number) => `${suggestId}-${key}-${i}`;
    const row = (on: boolean) => `flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-start text-sm transition ${on ? "bg-black/[0.07]" : "hover:bg-black/[0.04]"}`;
    return (
      <div
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
        className="absolute start-0 top-full z-40 mt-2 w-full min-w-[16rem] overflow-hidden rounded-[min(var(--sf-r2,16px),16px)] bg-white py-1 shadow-xl ring-1 ring-black/[0.12]"
        style={onWhite}
      >
        {list.length ? (
          <div id={`${suggestId}-${key}`} role="listbox" aria-label={w.suggest}>
            {list.map((p, i) => (
              <div key={p.id} id={opt(i)} role="option" aria-selected={suggestAt === i} onClick={() => pickSuggest(p.id)} className={row(suggestAt === i)}>
                <ProductImage p={p} className="h-10 w-10 shrink-0 overflow-hidden rounded-md" sizes="40px" />
                <bdi className="min-w-0 flex-1 truncate font-semibold">{p.name}</bdi>
                {p.price !== null && <span dir="ltr" className="shrink-0 text-xs font-bold opacity-75">{priceOf(p) === 0 ? freeWord(pl) : `${moneyIn(priceOf(p), pl)} ${currency(pl)}`}</span>}
              </div>
            ))}
            <div
              id={opt(list.length)}
              role="option"
              aria-selected={suggestAt === list.length}
              onClick={() => {
                showResults();
                if (compact) (document.activeElement as HTMLElement | null)?.blur?.();
              }}
              className={`${row(suggestAt === list.length)} border-t border-black/[0.08] font-bold text-[var(--sf-primarytext,var(--sf-primary))]`}
            >
              {w.all(typedFound.length)}
            </div>
          </div>
        ) : (
          <p id={`${suggestId}-${key}`} role="status" className="px-4 py-3 text-sm opacity-70">{/* his own "nothing found" words, as the results page says them (sections.tsx SearchResults) */}{config.texts.searchNone?.[lang]?.trim() || w.none(query.trim())}</p>
        )}
      </div>
    );
  };
  /* the field a search icon opens: as wide as he chose (small, medium, large), never past the row */
  const popWidth = { small: 200, medium: 288, large: 420 }[config.nav.searchSize ?? "medium"];
  const searchPop = (trigger: React.ReactNode) => (
    <span data-search-zone onPointerDownCapture={measureSearch} onFocusCapture={(e) => measureAt(e.currentTarget)} className="relative inline-flex shrink-0">
      {trigger}
      {searchOpen && h.showSearch && (
        <span className={`absolute z-30 ${compact || sideMenu ? `top-full mt-2 ${searchAt.right ? "right-0" : "left-0"}` : `top-1/2 -translate-y-1/2 ${searchAt.right ? "right-full mr-2" : "left-full ml-2"}`}`} style={{ width: Math.max(160, Math.min(compact || sideMenu ? 256 : popWidth, searchAt.room)) }}>
          <input
            {...suggestProps("pop")}
            ref={searchField}
            value={query}
            onChange={(e) => typeQuery(e.target.value)}
            onKeyDown={searchKeys}
            onClick={(e) => e.stopPropagation()}
            maxLength={SEARCH_MAX}
            enterKeyHint="search"
            placeholder={config.texts.search[lang] || c.search}
            aria-label={config.texts.search[lang] || c.search}
            className="h-10 w-full rounded-[var(--sf-pill)] bg-white ps-4 pe-10 text-sm leading-[2] text-[#1c1a17] shadow-lg outline-none ring-1 ring-black/[0.12] transition placeholder:text-black/50 focus:ring-2 focus:ring-[var(--sf-primary)]"
          />
          {clearX("absolute end-1.5 top-1/2 -translate-y-1/2 !text-black/60")}
          {suggestList("pop")}
        </span>
      )}
    </span>
  );

  const search = h.showSearch && (
    <label className="relative block min-w-[11rem] flex-1" style={onWhite}>
      <span className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-sf-text/45">{icons.search}</span>
      <input
        {...suggestProps("bar")}
        value={query}
        onChange={(e) => typeQuery(e.target.value)}
        onKeyDown={searchKeys}
        maxLength={SEARCH_MAX}
        enterKeyHint="search"
        placeholder={config.texts.search[lang] || c.search}
        aria-label={config.texts.search[lang] || c.search}
        className="h-11 w-full rounded-[var(--sf-pill)] bg-white ps-12 pe-10 text-sm leading-[2] outline-none ring-1 ring-black/[0.08] transition placeholder:text-sf-text/70 focus:ring-2 focus:ring-[var(--sf-primary)]"
      />
      {clearX("absolute end-2 top-1/2 -translate-y-1/2")}
      {suggestList("bar")}
    </label>
  );

  /* the header as a column beside the page (theme.fx sideMenu), where the page keeps a computer's width beside it */
  const sideMenu = !compact && width >= 1024 && !!config.theme.fx?.includes("sideMenu");
  /* a theme whose links would take rows of their own on a phone: one row there, with the menu button (theme.fx phoneMenu) */
  const phoneMenu = compact && !!config.theme.fx?.includes("phoneMenu");
  const menuBtn = (h.showMenu || phoneMenu) && (
    <button type="button" onClick={(e) => { /* only opens the menu: in the designer it must not also pick the header and leave the settings he is in */ e.stopPropagation(); setMenu(true); }} aria-label={c.menu} data-spot="menu" className={iconBtn} style={onWhite}>
      {icons.menu}
    </button>
  );


  /* the full search bar's width and place (beside the basket, or in the middle of the header) */
  const searchSize = config.nav.searchSize ?? "medium";
  const searchByCart = config.nav.searchPlace === "cart";
  const searchWidth = { small: "max-w-xs", medium: "max-w-xl", large: "max-w-3xl" }[searchSize];
  const searchWidthMid = { small: "w-44", medium: "w-64", large: "w-80" }[searchSize];
  const actions = (
    <div className={`flex shrink-0 items-center ${compact ? "gap-1.5" : "gap-2"} ${nameEnd ? "flex-row-reverse" : ""}`}>
              {langButton(iconBtn, onWhite)}
              {searchIcon && searchPop(
                <button type="button" onClick={(e) => { e.stopPropagation(); setSearchOpen((v) => !v); }} aria-label={config.texts.search[lang] || c.search} aria-expanded={searchOpen} className={iconBtn} style={onWhite}>
                  {icons.search}
                </button>
              )}
              {accountButton(iconBtn, onWhite)}
              {h.showCart && (
                <button type="button" onClick={openCart} aria-label={`${c.cart}: ${cart.count}`} className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-white text-sm font-bold ring-1 ring-black/[0.08] transition hover:ring-black/25 ${compact ? "h-9 px-2.5" : "h-10 px-3"}`} style={onWhite}>
                  <span className="relative">
                    {icons.bag}
                    {cart.count > 0 && (
                      <span className="absolute -end-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-extrabold" style={{ background: "var(--sf-sale)", color: "var(--sf-onsale)" }}>
                        {cart.count}
                      </span>
                    )}
                  </span>
                  {!compact && config.nav.cartTotal !== false && (
                    <span dir="ltr" className={settled ? undefined : "invisible"}>
                      {moneyIn(cart.total, priceLang(config.theme.prices, lang))} <small className="font-semibold opacity-60">{currency(priceLang(config.theme.prices, lang))}</small>
                    </span>
                  )}
                </button>
              )}
              </div>
  );

  /* The parts of the home page that show nothing to customers (an empty part draws no element), found after each drawing of the
     home page, and only then: measured inside the home page's own blocks (data-sf-home), so while anything else is shown in
     its place (a page, a product, a category, his account, "page not found", whatever is added later) nothing is measured
     and the last home measurement stays (measuring then would find every part missing and take every link to a part away
     from the header, the side menu and the footer) */
  const [emptyParts, setEmptyParts] = useState<string[]>([]);
  useEffect(() => {
    const home = design ? null : root.current?.querySelector("[data-sf-home]");
    if (!home) return;
    /* each block where it is drawn (config.ts drawnWhere): a sign-up he put inside the footer in the footer (footerSignups),
       which is drawn with the home page, so "empty" means customers see nothing of it wherever it is (round 10: a footer
       sign-up measured in the home blocks was always "empty", and every link to it was taken away) */
    const foot = root.current?.querySelector('[data-sf="footer"]');
    const empty = config.sections.filter((s) => !(drawnWhere(s, true) === "footer" ? foot : home)?.querySelector(blockSel(s.id))?.childElementCount).map((s) => s.id);
    setEmptyParts((was) => (was.join() === empty.join() ? was : empty));
  });

  /* The header with a row of links: logo | links | plain icons (account, saved, search, basket) */
  /* Customers only get links that have words and somewhere to go, and never one to a part of the page they do not see
     (hidden, or with nothing in it yet: no reviews, no products picked). The designer's preview draws the header the same
     way, so a link customers never see does not take the header's room there (nor push the store name out); the designer's
     link list says on such a link what it is missing. The preview draws an empty part as a dashed place, so there it asks
     whether the part would show anything to customers (emptyForCustomers, the same conditions the parts check). */
  /* every navigation style has links: in the header row (links, pill) or in a bar under it (sidebar button) */
  /* The live store asks the same question from its first drawing too, before the home page has been measured: a link to an
     empty part never shows for a moment and then goes (the bar jumping) */
  /* a part not drawn at this screen size (shown only on the other: drawnAt) is one they do not see either */
  /* (and one drawn only as the welcome pop-up, which has no place on the page to scroll to: sections.tsx partUnseen, the
     designer's link notes ask it too) */
  const hiddenPart = (to: string) => config.sections.some((s) => s.id === to && (!drawnAt(s, compact, designing) || partUnseen(s, data, lang, sells, shop, true))) || (!design && emptyParts.includes(to));
  /* The header, the side menu (its own links too) and the footer all keep or drop a link to a block by this one rule
     (categoryLinks.ts partLinkShows): gone when customers don't see the block, unless its words name a category (it
     opens that category's page). The designer's notes beside those links ask the same rule (panels.tsx useLinkUnseen). */
  const partShows = (link: string | undefined, labels: (string | undefined)[]) => partLinkShows(link, labels, hiddenPart, data.categories, data.catList);
  /* A dropdown's links (categoryLinks.ts, MegaMenu.tsx): every category of the store (its first product's picture and how many
     products it holds), or the links he picked; and its "View all": where he set it, else all the products */
  /* a link to a category or a product the store no longer has (renamed, deleted or hidden): the menus leave it out (a
     button elsewhere leads to all the products instead: linkProps) */
  const linkGone = (l?: string) => linkGoneIn(l, data, config.sections);
  const catPick = (name: string) => {
    const list = data.products.filter((p) => inCategory(p, name));
    return { pic: list.find((p) => p.image) ?? list[0], count: list.length };
  };
  const megaOf = (m: NavMenu, to?: string): { items: MegaItem[]; viewAll: MegaItem | null; cards: MegaCard[] } => {
    const words = (b: { en: string; ar: string }) => inLang(b, lang).trim();
    /* one link he picked: its words and where it goes (one to a category or product the store no longer has is left out:
       menu test #5; the designer marks it), with the picture of its category or product, or his own */
    const one = (x: { id: string; label: { en: string; ar: string }; link: string; image?: string }): MegaItem | null => {
      const title = words(x.label);
      /* nor one to a block customers don't see whose words name no category (the one rule: partShows) */
      if (!title || !x.link.trim() || linkGone(x.link) || !partShows(x.link, [x.label.en, x.label.ar])) return null;
      const named = categoryOfLink(x.link);
      const cat = named !== null ? matchCategory(named, data.categories, data.catList) : null;
      const pid = productOfLink(x.link);
      const prod = pid !== null ? data.products.find((p) => p.id === pid) : undefined;
      return { key: x.id, title, link: linkProps(x.link, ctx, [x.label.en, x.label.ar]), ...(cat ? catPick(cat) : prod ? { pic: prod } : {}), ...(x.image ? { image: x.image } : {}) };
    };
    const items: MegaItem[] =
      m.kind === "categories"
        ? /* never the "Other" group (products with no category: owner, 17 Dec 2026); the grid filters still offer it */
          /* each sub-category under its main category (his categories list: decision #18), as a column's heading and its links */
          nestCategories(menuCategories(data.categories).filter((name) => !(m.hide ?? []).some((h) => matchCategory(h, [name], data.catList))), data.catList ?? []).map((g) => {
            const item = (name: string): MegaItem => ({ key: `c:${name}`, title: name, link: linkProps(categoryLink(name), ctx), ...catPick(name) });
            return g.subs.length ? { ...item(g.name), children: g.subs.map(item) } : item(g.name);
          })
        : (m.links ?? []).flatMap((x) => {
            /* a heading: the links under it (it shows while one of them does), itself a link when it has one */
            const kids = (x.links ?? []).map(one).filter((k): k is MegaItem => !!k);
            if (x.links?.length) {
              const title = words(x.label);
              if (!title || !kids.length) return [];
              const self = x.link.trim() && !linkGone(x.link) ? one(x) : null;
              return [self ? { ...self, children: kids } : { key: x.id, title, link: {}, plain: true, children: kids, ...(x.image ? { image: x.image } : {}) }];
            }
            const it = one(x);
            return it ? [it] : [];
          });
    const cards: MegaCard[] = (m.cards ?? []).filter((k) => k.image && !linkGone(k.link) && partShows(k.link, [k.label.en, k.label.ar])).map((k) => ({ key: k.id, title: words(k.label), image: k.image, link: k.link.trim() ? linkProps(k.link, ctx, [k.label.en, k.label.ar]) : {} }));
    /* its "View all" follows the one rule too (partShows; its words are the store's "View all", which name no category):
       where he set it, while customers see that; else a dropdown of categories leads to all the products, and one of his
       links has none (round 10: a "View all" to a hidden or empty block did nothing). The designer says so by its "View
       all" picker (panels.tsx NavigationForm, viewAllUnseen). */
    const own = ((x) => (x && partShows(x, []) ? x : ""))(to?.trim() || "");
    const where = own || (m.kind === "categories" ? shop : "");
    const viewAll = where ? { key: "all", title: own ? config.texts.viewAll[lang]?.trim() || c.viewAll : lang === "ar" ? "كل المنتجات" : "All products", link: linkProps(where, ctx) } : null;
    return { items, viewAll, cards };
  };
  /* whether a link of the side menu leads somewhere (see the side menu below) */
  const sideLinkGoes = (raw: string, labels: (string | undefined)[]) => {
    const l = (raw ?? "").trim();
    if (!l) return false;
    const to = resolveLink(l, { pages: data.pages.map((p) => p.id), sections: [...config.sections.map((x) => x.id), "footer"] });
    if (!to) return false;
    if (design || to.kind === "url") return true;
    return to.kind !== "dead" && partShows(l, labels);
  };
  /* A store page shows once in the side menu (owner's decisions #46, #70): «من نحن» as a header link and as one of the
     store's pages was listed twice. The first group (in his order) that shows it keeps it, like the footer's columns. Done
     when the menu is drawn, so stores saved before this are right too. A link that opens a category or a dropdown is never
     taken for its page. */
  const sidePageOf = (raw: string) => {
    const to = resolveLink(raw, { pages: data.pages.map((p) => p.id) });
    return to?.kind === "page" ? to.id : undefined;
  };
  const sideListed = new Set<number>();
  const sideFirstTime = (r: { page?: number; sub?: unknown }) => {
    if (r.page === undefined || r.sub) return true;
    if (sideListed.has(r.page)) return false;
    sideListed.add(r.page);
    return true;
  };
  /* A header link that would repeat what the side menu lists already: the dropdown of all the categories while the menu has its
     own list of them (one with pictures of his stays), and a link to a part of the page with the same words as a store page listed there
     («تواصل معنا»). Turning that list off brings the link back, so nothing is ever missing from the menu. */
  const sideGroup = (kind: "categories" | "pages") => config.drawer.items.find((x) => x.kind === kind && drawerShows(x));
  const sideTwice = (l: { name: string; to?: string; cat?: string | null; menu?: NavMenu }) => {
    if (l.menu) {
      const group = sideGroup("categories");
      return l.menu.kind === "categories" && !l.menu.cards?.length && !!group && menuCategories(data.categories).some((name) => !(group.hidden ?? []).some((h) => sameCategory(h, name, data.catList)));
    }
    const group = !l.cat && resolveLink(l.to ?? "", { sections: [...config.sections.map((s) => s.id), "footer"] })?.kind === "section" ? sideGroup("pages") : undefined;
    return !!group && data.links.some((p) => p.title.trim() === l.name && !(group.hidden ?? []).includes(String(p.id)));
  };
  const navOwn = config.nav.links
    .map((l, at) => ({ at, name: inLang(l, lang).trim(), to: l.to?.trim() || undefined, color: l.color as string | undefined, hole: false, cat: l.menu ? null : linkCategory([l.en, l.ar], l.to), menu: l.menu as NavMenu | undefined }))
    /* a link to a category stays while its part of the page is hidden: it leads to the category's own page. A dropdown
       shows while it has something in it. */
    .filter((l) => !!l.name && (l.menu ? ((x) => x.items.length > 0 || x.cards.length > 0)(megaOf(l.menu, l.to)) : !!l.to && !linkGone(l.to) && partShows(l.to, [config.nav.links[l.at].en, config.nav.links[l.at].ar])));
  /* in the designer, his navigation settings open with no links yet: the header is drawn as it will be, with one link that
     says where his links will show */
  const navLinks = navOwn.length || !spotted("nav") ? navOwn : [{ at: -1, name: holeWords[lang].links, to: undefined, color: undefined, hole: true, cat: null, menu: undefined }];
  /* the dropdown open (by its place in his list of links), one at a time */
  const [megaAt, setMegaAt] = useState<number | null>(null);
  const megaClose = useCallback(() => setMegaAt(null), []);
  /* A dropdown in the header row, its button drawn like the links beside it (their class and colour) */
  const megaFor = (l: (typeof navLinks)[number], cls: string, style?: React.CSSProperties) => {
    const m = l.menu as NavMenu;
    const { items, viewAll, cards } = megaOf(m, l.to);
    return (
      <MegaMenu
        key={`m${l.at}`}
        title={l.name ?? ""}
        items={items}
        cards={cards}
        viewAll={viewAll}
        open={megaAt === l.at}
        onOpen={() => setMegaAt(l.at)}
        onClose={megaClose}
        compact={compact}
        lang={lang}
        triggerClass={cls}
        triggerStyle={style}
        pad={COLUMN_PAD}
        pictures={m.kind === "categories" ? m.pictures !== false : !!m.pictures}
        counts={m.kind === "categories" && !!m.counts}
        pop={config.theme.titleStyle === "pop"}
        small={m.look === "list"}
      />
    );
  };
  /* with his navigation settings open, the search gives the links their place back (an open search hides the pill of links) */
  const navSpotted = spotted("nav");
  useEffect(() => {
    if (navSpotted) setSearchOpen(false);
  }, [navSpotted]);
  /* A link takes the visitor to its part of the page, smoothly, or to its category's own page */
  const goTo = (e: React.MouseEvent, to?: string, cat?: string | null) => {
    /* a product ("product:12"): its page (or all the products once it is gone), by the rules of every button (a real
       address: Ctrl/Cmd+click opens it in a new tab) */
    if (!cat && to && productOfLink(to) !== null) return linkProps(to, ctx).onClick?.(e);
    if (cat) {
      /* a category's link is a real address: Ctrl/Cmd/Shift+click opens it in a new tab or window, as any link */
      if (routed && (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0)) return;
      e.preventDefault();
      return openCategory(cat);
    }
    /* a page's link is a real address too (navA): Ctrl/Cmd/Shift+click opens it in a new tab or window */
    if (to && pageIdOf(to) !== null && routed && (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0)) return;
    e.preventDefault();
    if (!to) return;
    /* a page of the store, a part of this page, or an address (a web address opens in a new tab; mail and phone in place) */
    const r = resolveLink(to);
    if (!r || r.kind === "dead") return;
    if (r.kind === "page") return openPage(r.id);
    if (r.kind === "section") return showSection(r.id);
    /* a category the store no longer has (renamed or removed): all the products */
    if (r.kind === "cat") return shop ? showSection(shop) : undefined;
    if (r.kind === "product") return;
    if (design) return;
    if (r.blank) window.open(r.href, "_blank", "noreferrer");
    else window.location.href = r.href;
  };
  /* a menu link's address and click: its category's address, else its part of the page */
  const navA = (l: { to?: string; cat?: string | null }) => (l.to && productOfLink(l.to) !== null && !l.cat ? { href: linkProps(l.to, ctx).href, onClick: (e: React.MouseEvent) => goTo(e, l.to, l.cat) } : {
    /* a page of the store: its own address (pages test #9) */
    href: (l.cat && categoryHref(l.cat)) || (!l.cat && l.to && pageIdOf(l.to) !== null ? pageHref(pageIdOf(l.to)!) : undefined) || (l.to ? `#${categoryOfLink(l.to) !== null ? shop : l.to}` : "#"),
    onClick: (e: React.MouseEvent) => goTo(e, l.to, l.cat),
  });
  /* From a page of the store back to the home page, then to its part */
  const showSection = (to: string) => {
    const find = () => root.current?.querySelector(blockSel(to));
    /* a button to a block customers do not see (hidden, deleted, or empty: no sale now) leads to the products, never nowhere */
    const seen = (el?: Element | null) => (el && (design || el.childElementCount) ? el : null);
    const scroll = () => (seen(find()) ?? (shop ? root.current?.querySelector(blockSel(shop)) : null))?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    /* the shopper's account open: the home page first, then its part */
    if (acctNow.current) {
      moveTo({ product: null, page: null });
      setTimeout(scroll, 60);
      return;
    }
    /* a block of the open page itself (a page button that leads further down the same page, or the footer): the page
       stays open and scrolls to it. Only a block the page does not have takes him back to the home page. */
    if (pageId !== null && productId === null && find()) return scroll();
    /* a part of the home page: a search showing gives way to the home page first */
    const searching = !!queryNow.current.trim();
    if (searching) endSearch(pageId === null && productId === null);
    if (pageId !== null || productId !== null || catNow.current) {
      /* a category open (or a product opened from one) gives way to the home page too */
      catNow.current = null;
      closePage();
      setTimeout(scroll, 60);
    } else if (searching) setTimeout(scroll, 60);
    else scroll();
  };
  latest.current.showSection = showSection;
  /* The header rows in three columns. The buttons' columns keep their full width, so a long store name gives way (it ends
     with "…") instead of pushing the basket out or wrapping its price: the name in the middle, or the name at the start. */
  const nameMid = "grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)]";
  const nameSide = "grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)]";
  const nameSideEnd = "grid-cols-[minmax(max-content,1fr)_auto_minmax(0,1fr)]";
  /* the chosen navigation style decides the header, with or without links in it: adding the first link only adds a link,
     it does not change how the whole header looks */
  const pillHeader = config.nav.style === "pill";
  const linksHeader = config.nav.style === "links";
  /* the pill of links, or the search in its place while it is open (nothing at all with no links and no search) */
  /* an always-open search bar is already there: opening the search never adds a second box over the links (in the designer
     the search settings keep the search open: designer notes, two boxes and no links in the preview) */
  const pillMiddle = searchOpen && h.showSearch && !(!compact && config.nav.style !== "button" && config.nav.searchLook === "bar") ? "search" : navLinks.length ? "links" : null;
  /* The link lit in the chosen color is the one for where the shopper is: the category or the page open, or the product's
     own link; on the home page none, until he presses a link to one of its parts (it then stays lit while he is on the
     home page). In the designer the same; only with his header settings open and no link for the page shown, the first
     link is lit, so he sees the color he picks. */
  const [navPicked, setNavPicked] = useState<number | null>(null);
  const onHome = pageId === null && productId === null && !(design ? null : ownCat) && !acct;
  /* leaving the home page forgets the part he went to */
  useEffect(() => {
    if (!onHome) setNavPicked(null);
  }, [onHome]);
  const navHere = navLinks.findIndex((l) => {
    if (l.menu || l.hole) return false;
    const cat = design ? null : ownCat;
    if (cat) return !!l.cat && l.cat.trim().toLowerCase() === cat.trim().toLowerCase();
    if (l.cat || !l.to) return false;
    const r = resolveLink(l.to);
    if (pageId !== null) return r?.kind === "page" && r.id === pageId;
    if (productId !== null) return r?.kind === "product" && String(r.id) === String(productId);
    return false;
  });
  const navOn = navHere >= 0 ? navHere : onHome && navPicked !== null ? navPicked : design && navSpotted ? 0 : -1;
  /* The pill header: the name in a dark pill, the links in a white pill (the chosen one colored), and a round basket button */
  const pillBrand = (
    <a href={homeHref} data-spot="identity" onClick={brandClick} className="inline-flex min-w-0 max-w-full items-center gap-2.5 px-5 py-2 text-xl font-extrabold" style={{ background: "var(--sf-text)", color: pillNameColor, fontFamily: "var(--sf-heading)", borderRadius: "var(--sf-r2)" }}>
      {config.identity.showLogo && <LogoMark logo={logo} name={data.name} size={logoPx} give tile />}
      {namePlace ?? <span dir="auto" className="min-w-0 truncate ltr:text-left rtl:text-right" style={{ fontSize: nameSizeOwn }} title={data.name}>{data.name}</span>}
    </a>
  );
  /* With the search open, the pill of links turns into the search field in the same place, and the links are hidden until it closes */
  const pillSearch = (
    <label data-search-zone onClick={(e) => e.stopPropagation()} className={`relative flex h-[46px] w-full min-w-[16rem] ${{ small: "max-w-xs", medium: "max-w-md", large: "max-w-xl" }[config.nav.searchSize ?? "medium"]} items-center gap-2 border-2 border-[var(--sf-text)] bg-white px-4`} style={{ borderRadius: "var(--sf-pill)" }}>
      <span className="shrink-0 text-sf-text/60">{icons.search}</span>
      <input
        {...suggestProps("pill")}
        autoFocus={!design}
        value={query}
        onChange={(e) => typeQuery(e.target.value)}
        onKeyDown={searchKeys}
        maxLength={SEARCH_MAX}
        enterKeyHint="search"
        placeholder={config.texts.search[lang] || c.search}
        aria-label={config.texts.search[lang] || c.search}
        className="h-full min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none placeholder:text-sf-text/50"
      />
      <button type="button" onClick={() => { setSearchOpen(false); if (query) typeQuery(""); }} aria-label={c.close} className="grid h-7 w-7 shrink-0 place-items-center rounded-full transition hover:bg-black/[0.06]">
        {icons.close}
      </button>
      {suggestList("pill")}
    </label>
  );
  const pillNav = (
    <nav aria-label={c.pages} className="flex items-center gap-1 border-2 border-[var(--sf-text)] bg-white p-1 text-sm font-bold" style={{ ...onWhite, borderRadius: "var(--sf-pill)" }}>
      {navLinks.map((l, i) => l.menu ? megaFor(l, "whitespace-nowrap px-4 py-1.5 transition duration-200 hover:bg-black/[0.07]", { borderRadius: "var(--sf-pill)", ...(linkColor(l.color, "#ffffff") ? { color: l.color } : {}) }) : (
        <a
          key={i}
          href={navA(l).href}
          onClick={(e) => { goTo(e, l.to, l.cat); setNavPicked(!l.cat && l.to && resolveLink(l.to)?.kind === "section" ? i : null); }}
          className="whitespace-nowrap px-4 py-1.5 transition duration-200 hover:-translate-y-0.5 hover:scale-105 hover:bg-black/[0.07] active:scale-95"
          style={{ borderRadius: "var(--sf-pill)", ...(linkColor(l.color, "#ffffff") ? { color: l.color } : {}), ...(i === navOn ? { background: config.nav.activeColor || "#ff8fb1", color: onColor(config.nav.activeColor || "#ff8fb1") } : {}) }}
        >
          {l.hole ? <SpotHole spot="nav" text={l.name ?? ""} /> : <bdi>{l.name}</bdi>}
        </a>
      ))}
    </nav>
  );
  /* the row under the pill header (phones, and the name in the middle): only the links slide sideways; the search is never
     put in that sliding box, whose edge would cut off its list of suggestions hanging below it */
  const pillUnder = pillMiddle === "search" ? (
    <div className="mt-3 flex justify-center">{pillSearch}</div>
  ) : pillMiddle === "links" ? (
    <div className="mt-3 flex justify-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{pillNav}</div>
  ) : null;
  /* The other buttons of the header follow their switches in the pill header too: menu, search, account, language */
  const pillIcon = "relative grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-[var(--sf-text)] bg-white transition hover:-translate-y-0.5";
  const pillMenu = h.showMenu && (
    <button type="button" onClick={(e) => { e.stopPropagation(); setMenu(true); }} aria-label={c.menu} data-spot="menu" className={pillIcon} style={onWhite}>
      {icons.menu}
    </button>
  );
  /* the links and pill headers: the search box open all the time when he asks for it (an icon otherwise); on a phone always the icon */
  const searchAlways = !compact && config.nav.style !== "button" && config.nav.searchLook === "bar";
  /* the pill header's always-open search: a white pill with a thick line, like its buttons */
  const pillBar = (
    <label className={`relative flex h-11 shrink-0 items-center gap-2 border-2 border-[var(--sf-text)] bg-white px-4 ${searchWidthMid}`} style={{ ...onWhite, borderRadius: "var(--sf-pill)" }}>
      <span className="shrink-0 text-sf-text/60">{icons.search}</span>
      <input {...suggestProps("pillbar")} value={query} onChange={(e) => typeQuery(e.target.value)} onKeyDown={searchKeys} maxLength={SEARCH_MAX} enterKeyHint="search" placeholder={config.texts.search[lang] || c.search} aria-label={config.texts.search[lang] || c.search} className="h-full min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none placeholder:text-sf-text/50" />
      {clearX("-me-2")}
      {suggestList("pillbar")}
    </label>
  );
  const pillExtras = (
    <>
      {langButton(pillIcon, onWhite)}
      {h.showSearch && searchAlways && pillBar}
      {h.showSearch && !searchAlways && (
        <button type="button" data-search-zone onClick={(e) => { e.stopPropagation(); setSearchOpen((v) => !v); }} aria-label={config.texts.search[lang] || c.search} aria-expanded={searchOpen} className={`${pillIcon} ${searchOpen ? "!bg-[var(--sf-text)] !text-[var(--sf-bg)]" : ""}`} style={searchOpen ? undefined : onWhite}>
          {icons.search}
        </button>
      )}
      {accountButton(pillIcon, onWhite)}
    </>
  );
  /* The round basket button of the Lamma-style header: the merchant's color, or Bastah's Lavender with a Dark bag when he
     picked none (it used to be Lamma's mint in every theme; Lamma keeps its mint because its theme sets cartColor itself) */
  const pillCartBg = config.nav.cartColor || "#ae72ff";
  const pillCart = h.showCart && (
    <button type="button" onClick={openCart} aria-label={`${c.cart}: ${cart.count}`} className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-[var(--sf-text)]" style={{ background: pillCartBg, ...surfaceInk(ctx, pillCartBg), ...(config.nav.cartColor ? {} : { color: "#1f0433" }) }}>
      {icons.bag}
      {cart.count > 0 && <span className="absolute -start-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-[var(--sf-text)] px-1 text-[10px] font-extrabold text-[var(--sf-text)]" style={config.theme.saleColor ? { background: "var(--sf-sale)", color: "var(--sf-onsale)" } : { background: "#ff8fb1", ...surfaceInk(ctx, "#ff8fb1") }}>{cart.count}</span>}
    </button>
  );
  const plain = "relative grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--sf-text)] transition hover:bg-black/[0.05]";
  /* (as icons in a theme's one-row phone header: the words would push the name and the basket off the screen) */
  const textCart = config.nav.cartLook === "text" && !phoneMenu;
  /* the Latin digits in both languages, like every number of the store (see moneyIn) */
  const digits = (n: number) => String(n);
  const wordBtn = "inline-flex min-h-[44px] items-center whitespace-nowrap text-sm font-light tracking-[0.04em] transition hover:opacity-70";
  /* the buttons' side of the row: the end, or the start when the name sits at the end (mirrored, the search nearest the middle) */
  const plainRow = nameEnd ? "flex-row-reverse justify-end" : "justify-end";
  const plainActions = textCart ? (
    <div className={`flex items-center gap-3 ${plainRow}`}>
      {h.showLanguage && (
        <>
          <button type="button" onClick={switchLang} lang={lang === "ar" ? "en" : "ar"} className={wordBtn}>{lang === "ar" ? "English" : "العربية"}</button>
          <span aria-hidden className="opacity-50">·</span>
        </>
      )}
      {h.showSearch && searchAlways && <div className={`shrink-0 ${searchWidthMid}`}>{search}</div>}
      {h.showSearch && !searchAlways && (
        <>
          {searchPop(<button type="button" onClick={(e) => { e.stopPropagation(); setSearchOpen((v) => !v); }} aria-expanded={searchOpen} className={wordBtn}>{config.texts.search[lang] || c.search}</button>)}
          <span aria-hidden className="opacity-50">·</span>
        </>
      )}
      {((routed && visitor) || samplePages) && (
        <>
          {accountButton(wordBtn, undefined, true)}
          <span aria-hidden className="opacity-50">·</span>
        </>
      )}
      {/* the saved (wishlist) button: only once a saved list exists (HAS_SAVED_LIST in config.ts) */}
      {HAS_SAVED_LIST && config.nav.showSaved !== false && (
        <>
          <button type="button" className={wordBtn}>{lang === "ar" ? "المفضلة" : "Saved"}</button>
          <span aria-hidden className="opacity-50">·</span>
        </>
      )}
      {h.showCart && <button type="button" onClick={openCart} aria-label={`${c.cart}: ${cart.count}`} className={wordBtn}>{c.cart} <span className={`ms-1 ${settled ? "" : "invisible"}`} style={config.theme.saleColor ? { color: "var(--sf-sale)" } : undefined}>({digits(cart.count)})</span></button>}
    </div>
  ) : (
    <div className={`flex items-center ${plainRow}`}>
      {langButton(plain)}
      {h.showSearch && searchAlways && <div className={`me-1 shrink-0 ${searchWidthMid}`}>{search}</div>}
      {h.showSearch && !searchAlways && searchPop(
        <button type="button" onClick={(e) => { e.stopPropagation(); setSearchOpen((v) => !v); }} aria-label={config.texts.search[lang] || c.search} aria-expanded={searchOpen} className={plain}>
          {icons.search}
        </button>
      )}
      {accountButton(plain)}
      {HAS_SAVED_LIST && config.nav.showSaved !== false && <button type="button" aria-label={c.like} className={plain}>{icons.heart}</button>}
      {h.showCart && (
        <button type="button" onClick={openCart} aria-label={`${c.cart}: ${cart.count}`} className={plain}>
          {icons.bag}
          {cart.count > 0 && (
            <span className="absolute end-1 top-1 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-[#1c1a17] px-1 text-[10px] font-bold text-white" style={config.theme.saleColor ? { background: "var(--sf-sale)", color: "var(--sf-onsale)" } : undefined}>{cart.count}</span>
          )}
        </button>
      )}
    </div>
  );
  /* the see-through header (glassTop), solid while one of its dropdowns is open: the dropdown's panel takes its colors */
  const glass = glassTop && megaAt === null;

  return (
    <StoreToneContext.Provider value={true}>
    {/* a very long word with no spaces breaks onto the next line instead of running out of its column (designer notes) */}
    {/* overflow-clip, not overflow-hidden: it cuts what spills out the same way, but is no scroll box of its own, so the
        header, the page background picture and Back to top can stay in view while the page scrolls (decision #22) */}
    <div ref={root} data-sf-btntext={config.theme.buttonText} data-sf-btns={config.theme.buttonShape === "slight" ? "slight" : undefined} data-sf-titles={config.theme.titleWeight} data-sf-fx={config.theme.fx?.length ? config.theme.fx.join(" ") : undefined} data-sf-cart={config.cart?.full && config.cart.style === "luxe" && (!cartPage || cartAsPage) ? "full" : undefined} data-sf-cartpage={cartAsPage ? "" : undefined} onClickCapture={cartAsPage && cartOpen ? (e) => { /* a link of the header or of the phone bar leaves the cart page */ const b = (e.target as HTMLElement).closest?.("header a, header button, [data-sf-side] a, [data-sf-side] button, [data-sf-bottombar] a, [data-sf-bottombar] button"); if (b && !b.hasAttribute("aria-expanded") && !b.closest("[data-sf-cartbox]") && !(b.getAttribute("aria-label") ?? "").startsWith(c.cart)) { setCartOpen(false); setQuick(null); } } : undefined} data-sf-reveal={config.theme.reveal && !design ? "" : undefined} dir={lang === "ar" ? "rtl" : "ltr"} className="store-preview relative isolate overflow-clip text-[var(--sf-text)] [overflow-wrap:break-word]" style={{ ...vars, "--sf-head": `${headH}px`, ...(sideMenu ? { paddingInlineStart: SIDE_W, "--sf-sidew": `${SIDE_W}px` } : {}) } as React.CSSProperties} {...(skeleton ? { "data-sf-skeleton": "", inert: true, "aria-busy": true } : {})}>
      {/* the public store's tab says what is open: the product or the page, then the store (the home page: the store) */}
      {routed && visitor && settled && <StoreTabTitle title={[shownProduct?.name ?? (pageId !== null ? shownPage?.title : shownCat ?? ""), data.name].map((x) => x?.trim()).filter(Boolean).join(" · ") || data.name} />}
      {/* The page background: behind the banners, products and everything else. The picture is the size of the screen and
          stays behind the page while it scrolls (owner's decision #22: sized to the whole page's height it was blown up and
          only a slice of it showed). In the designer, where the whole page is drawn at once, it fills the first screen. */}
      {bgUrl && (
        <div aria-hidden data-sf-backdrop className="pointer-events-none absolute inset-0 -z-10">
          {/* (marked as the backdrop too: the loading look leaves its picture's box alone, globals.css) */}
          <div data-sf-backdrop className="sticky top-0 h-screen w-full overflow-hidden">
            {bg.kind === "video" ? (
              <video src={bgUrl} autoPlay={!reduceMotion} muted loop playsInline preload="auto" className="h-full w-full object-cover" style={picFill(bg.pos)} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={bgUrl} alt="" className="h-full w-full object-cover" style={picFill(bg.pos)} />
            )}
          </div>
          <div className="absolute inset-0" style={{ background: config.theme.background, opacity: bg.veil / 100 }} />
        </div>
      )}
      {config.texture.pattern !== "none" && patterns[config.texture.pattern] && (
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 -z-10 ${{ all: "bottom-0 top-0", below: "bottom-0 top-[40rem]", top: "top-0 h-[48rem]" }[config.texture.area ?? "below"]}`}
          style={{
            opacity: { light: 0.09, medium: 0.16, strong: 0.26 }[config.texture.strength ?? "light"],
            ...((config.texture.fade ?? true) ? { WebkitMaskImage: "linear-gradient(to bottom, #000, transparent)", maskImage: "linear-gradient(to bottom, #000, transparent)" } : {}),
          }}
        >
          <div className="h-full w-full" style={{ background: "var(--sf-accent)", WebkitMaskImage: `url("${patterns[config.texture.pattern].url}")`, maskImage: `url("${patterns[config.texture.pattern].url}")`, WebkitMaskSize: `${patterns[config.texture.pattern].w}px ${patterns[config.texture.pattern].h}px`, maskSize: `${patterns[config.texture.pattern].w}px ${patterns[config.texture.pattern].h}px` }} />
        </div>
      )}
      {data.isDemo && design && <p className="px-4 py-2 text-center text-xs font-medium" style={{ background: "color-mix(in srgb, var(--sf-primary) 10%, white)" }}>{c.sample}</p>}

      <AnnouncementBar config={config} lang={lang} design={design} reduceMotion={reduceMotion} offer={sells.delivers ? freeDeliveryText(fd, lang, toFils(cart.total - cartOff), priceLang(config.theme.prices, lang), freeMiss) : ""} freeAmount={sells.delivers && fd.on ? freeDeliveryAmount(fd, priceLang(config.theme.prices, lang)) : ""} basketEmpty={toFils(cart.total - cartOff) <= 0} offerColor={primary} linkFor={(l, labels) => linkProps(l, ctx, labels)} linkShows={partShows} noReturns={sells.returns === null} spotted={spotted("announcement")} />

      {/* see-through over the cover (glassTop above): no bar, no line, white words with a soft shadow (the white buttons and
          the search box keep their own words, with no shadow); it takes no room, so the cover runs up under it */}
      <header ref={headEl} onClick={() => design?.select("header")} className={`group/sel z-20 ${sideMenu ? "hidden" : ""} ${glass ? "border-b border-transparent [&_.bg-white]:[text-shadow:none]" : pillHeader ? "" : config.theme.hairlines ? "border-b border-[color-mix(in_srgb,var(--sf-primary)_60%,transparent)] backdrop-blur-xl" : "border-b border-black/[0.06] backdrop-blur-xl"} ${overCover ? "transition-[background-color,color] duration-300" : ""} ${h.sticky ? "sticky top-0" : "relative"} ${design ? "cursor-pointer" : ""}`} data-spot="header" data-sf-glass={glass ? "" : undefined} style={{ ...(config.theme.fx?.includes("nada") ? ({ "--sf-namelen": Math.max(4, data.name.trim().length) } as React.CSSProperties) : {}), ...headVars, background: headBg || (pillHeader ? "color-mix(in srgb, var(--sf-bg) 94%, transparent)" : "color-mix(in srgb, var(--sf-bg) 86%, transparent)"), paddingInline: COLUMN_PAD, ...(overCover ? { marginBottom: -headH } : {}), ...(glass ? ({ background: "transparent", "--sf-text": "#ffffff", "--sf-title": "#ffffff", "--sf-primarytext": "#ffffff", "--sf-accenttext": "#ffffff", color: "#ffffff", textShadow: "0 1px 3px rgba(0,0,0,.45)" } as React.CSSProperties) : {}) }}>
        {pillHeader ? (
          centered ? (
            /* The name in the middle: menu | name | buttons, and the links under it */
            <div className={compact ? "px-4 py-3" : "px-8 py-4"}>
              <div className={`grid ${nameMid} items-center gap-2`}>
                <div className="flex items-center justify-start gap-2">{pillMenu}</div>
                <div className="min-w-0">{pillBrand}</div>
                <div className="flex items-center justify-end gap-2">{pillExtras}{pillCart}</div>
              </div>
              {pillUnder}
            </div>
          ) : compact ? (
            <div className="px-4 py-3">
              <div className={`flex items-center justify-between gap-3 ${nameEnd ? "flex-row-reverse" : ""}`}>
                <div className={`flex min-w-0 items-center gap-2 ${nameEnd ? "flex-row-reverse" : ""}`}>{pillMenu}{pillBrand}</div>
                <div className={`flex shrink-0 items-center gap-2 ${nameEnd ? "flex-row-reverse" : ""}`}>{pillExtras}{pillCart}</div>
              </div>
              {pillUnder}
            </div>
          ) : nameEnd ? (
            /* mirrored: buttons | links | name, the menu button at the outer edge */
            <div className={`grid ${nameSideEnd} items-center gap-6 px-8 py-4`}>
              <div className="flex flex-row-reverse items-center justify-end gap-2">{pillExtras}{pillCart}</div>
              {pillMiddle === "search" ? pillSearch : pillMiddle === "links" ? pillNav : <span />}
              <div className="flex min-w-0 flex-row-reverse items-center justify-start gap-2">{pillMenu}{pillBrand}</div>
            </div>
          ) : (
            <div className={`grid ${nameSide} items-center gap-6 px-8 py-4`}>
              <div className="flex min-w-0 items-center justify-start gap-2">{pillMenu}{pillBrand}</div>
              {pillMiddle === "search" ? pillSearch : pillMiddle === "links" ? pillNav : <span />}
              <div className="flex items-center justify-end gap-2">{pillExtras}{pillCart}</div>
            </div>
          )
        ) : linksHeader ? (
          centered && !compact && config.nav.place === "start" ? (
            <div className={`grid ${nameMid} items-center gap-6 px-8 py-7`}>
              <nav aria-label={c.pages} className="flex items-center justify-start gap-7 text-[14px] font-light tracking-[0.04em]">
                {menuBtn}
                {navLinks.map((l, i) => l.menu ? megaFor(l, "inline-flex min-h-[44px] items-center text-[var(--sf-text)] transition duration-200 hover:text-[var(--sf-primarytext,var(--sf-primary))]", linkColor(l.color, headGround) ? { color: l.color } : undefined) : (
                  <a key={i} {...navA(l)} className="inline-flex min-h-[44px] items-center text-[var(--sf-text)] transition duration-200 hover:text-[var(--sf-primarytext,var(--sf-primary))]" style={linkColor(l.color, headGround) ? { color: l.color } : undefined}>{l.hole ? <SpotHole spot="nav" text={l.name ?? ""} /> : <bdi>{l.name}</bdi>}</a>
                ))}
              </nav>
              <div className="min-w-0">{brand}</div>
              {plainActions}
            </div>
          ) : centered && !compact ? (
            <div className="px-8 py-3">
              <div className={`grid ${nameMid} items-center gap-3`}>
                <div className="flex items-center justify-start">{menuBtn}</div>
                <div className="min-w-0">{brand}</div>
                <div className="flex items-center justify-end">{plainActions}</div>
              </div>
              <nav aria-label={c.pages} className="mt-2 flex items-center justify-center gap-9 text-[14px]">
                {navLinks.map((l, i) => l.menu ? megaFor(l, "text-[var(--sf-text)] transition duration-200 hover:text-[var(--sf-primarytext,var(--sf-primary))]", linkColor(l.color, headGround) ? { color: l.color } : undefined) : (
                  <a key={i} {...navA(l)} className="inline-block text-[var(--sf-text)] transition duration-200 hover:-translate-y-0.5 hover:text-[var(--sf-primarytext,var(--sf-primary))]" style={linkColor(l.color, headGround) ? { color: l.color } : undefined}>{l.hole ? <SpotHole spot="nav" text={l.name ?? ""} /> : <bdi>{l.name}</bdi>}</a>
                ))}
              </nav>
            </div>
          ) : compact && config.nav.place === "start" && !phoneMenu ? (
            /* on a phone: the name on top, the links and the basket under it */
            <div className="px-4 py-4">
              <div className="flex justify-center">{brand}</div>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[13px] font-light">
                {menuBtn}
                {navLinks.map((l, i) => l.menu ? megaFor(l, "inline-flex min-h-[44px] items-center", linkColor(l.color, headGround) ? { color: l.color } : undefined) : (
                  <a key={i} {...navA(l)} className="inline-flex min-h-[44px] items-center" style={linkColor(l.color, headGround) ? { color: l.color } : undefined}>{l.hole ? <SpotHole spot="nav" text={l.name ?? ""} /> : <bdi>{l.name}</bdi>}</a>
                ))}
                {plainActions}
              </div>
            </div>
          ) : compact ? (
            /* on a phone the name stays in the middle; the menu button and the other buttons swap sides when the name is set
               to the end */
            <div className={`grid ${nameMid} items-center gap-3 px-4 py-3`}>
              <div className="flex items-center justify-start">{nameEnd ? plainActions : menuBtn}</div>
              <div className="min-w-0">{brand}</div>
              <div className="flex items-center justify-end">{nameEnd ? menuBtn : plainActions}</div>
            </div>
          ) : (
            /* name | links | buttons, or mirrored when the name sits at the end (the menu button at the outer edge) */
            <div className={`grid ${nameEnd ? nameSideEnd : nameSide} items-center gap-6 px-8 py-3`}>
              {nameEnd && plainActions}
              {!nameEnd && <div className="flex min-w-0 items-center justify-start gap-3">{menuBtn}{brand}</div>}
              <nav aria-label={c.pages} className="flex items-center gap-9 text-[14px]">
                {navLinks.map((l, i) => l.menu ? megaFor(l, "text-[var(--sf-text)] transition duration-200 hover:text-[var(--sf-primarytext,var(--sf-primary))]", linkColor(l.color, headGround) ? { color: l.color } : undefined) : (
                  <a key={i} {...navA(l)} className="inline-block text-[var(--sf-text)] transition duration-200 hover:-translate-y-0.5 hover:text-[var(--sf-primarytext,var(--sf-primary))]" style={linkColor(l.color, headGround) ? { color: l.color } : undefined}>{l.hole ? <SpotHole spot="nav" text={l.name ?? ""} /> : <bdi>{l.name}</bdi>}</a>
                ))}
              </nav>
              {!nameEnd && plainActions}
              {nameEnd && <div className="flex min-w-0 flex-row-reverse items-center justify-start gap-3">{menuBtn}{brand}</div>}
            </div>
          )
        ) : centered ? (
          /* Name in the middle: menu (and the full search bar, when he chose it) | name | search icon and cart, all in one row */
          <div className={`grid ${nameMid} items-center gap-3 ${compact ? "px-4 py-3" : "px-8 py-4"}`}>
            <div className="flex min-w-0 items-center justify-start gap-3">
              {menuBtn}
              {!searchIcon && !searchByCart && <div className={`min-w-0 ${searchWidthMid}`}>{search}</div>}
            </div>
            <div className="min-w-0">{brand}</div>
            <div className="flex items-center justify-end gap-3">
              {!searchIcon && searchByCart && <div className={`min-w-0 ${searchWidthMid}`}>{search}</div>}
              {actions}
            </div>
          </div>
        ) : (
          /* the name takes its room first: the search bar gives way (down to a usable width) before the name is cut, and a
             name cut at last ends with "…"; the basket never wraps. With the name at the end the row is mirrored (the menu
             button at the outer edge, the buttons at the start) */
          <div className={`flex items-center ${nameEnd ? "flex-row-reverse" : ""} ${compact ? "gap-2 px-3 py-3" : "gap-3 px-8 py-4"}`}>
            {menuBtn}
            <div className={`min-w-0 ${compact ? "flex-1" : "max-w-[60%] shrink"}`}>{brand}</div>

            {!compact && !searchIcon && !searchByCart && <div className={`mx-auto w-full min-w-[10rem] shrink-[40] ${searchWidth}`}>{search}</div>}
            {!compact && (searchIcon || searchByCart) && <div className="flex-1" />}
            {!compact && !searchIcon && searchByCart && <div className={`w-full min-w-[10rem] shrink-[40] ${searchWidth}`}>{search}</div>}

            {actions}
          </div>
        )}
        {/* with the sidebar button, his links sit in a bar of their own under the header, above the first section
            (like "Men, Women, Kids"); on a phone the bar slides sideways */}
        {config.nav.style === "button" && !phoneMenu && navLinks.length > 0 && (
          <nav aria-label={c.pages} className={`flex items-center gap-7 overflow-x-auto whitespace-nowrap border-t text-[14px] font-semibold [scrollbar-width:none] ${compact ? "px-4 py-2" : "px-8 py-2.5"} ${centered && !compact ? "justify-center" : ""}`} data-sf-linkrow="" style={{ borderTopColor: "color-mix(in srgb, var(--sf-text) 10%, transparent)", ...(rowCart ? onWhite : {}) }}>
            {navLinks.map((l, i) => l.menu ? megaFor(l, "inline-flex min-h-[36px] shrink-0 items-center text-[var(--sf-text)] transition duration-200 hover:text-[var(--sf-primarytext,var(--sf-primary))]", linkColor(l.color, headGround) ? { color: l.color } : undefined) : (
              <a key={i} {...navA(l)} className="inline-flex min-h-[36px] shrink-0 items-center text-[var(--sf-text)] transition duration-200 hover:text-[var(--sf-primarytext,var(--sf-primary))]" style={linkColor(l.color, headGround) ? { color: l.color } : undefined}>{l.hole ? <SpotHole spot="nav" text={l.name ?? ""} /> : <bdi>{l.name}</bdi>}</a>
            ))}
            {/* Hadiya: the basket with its word closes the row of links */}
            {rowCart && config.header.showCart && !compact && (
              <button type="button" onClick={openCart} aria-label={`${c.cart}: ${cart.count}`} data-sf-rowcart="" className="ms-auto inline-flex min-h-[36px] shrink-0 items-center gap-5"><span>{lang === "ar" ? "سلة التسوق" : "Shopping basket"}</span><span className="relative">{icons.bag}<b dir="ltr">{digits(cart.count)}</b></span></button>
            )}
          </nav>
        )}
        {design && <span aria-hidden className={`pointer-events-none absolute inset-1 rounded-xl ring-2 ring-primary transition ${design.selected === "header" ? "opacity-100" : "opacity-0 group-hover/sel:opacity-100"}`} />}
      </header>
      {/* a theme's header as a column at the start side (theme.fx sideMenu, a computer only): the name, the buttons and the links
          one under the other, staying in view beside the page; the header above is not shown then */}
      {sideMenu && (
        <aside data-sf-side="" onClick={() => design?.select("header")} className="absolute inset-y-0 start-0 z-30 border-e border-sf-text/10 bg-[var(--sf-bg)]" style={{ width: SIDE_W }}>
          <div className={`flex flex-col px-8 pb-5 pt-10 ${design ? "min-h-[720px]" : "sticky top-0 h-dvh"}`}>
            <div className="flex justify-center">{brand}</div>
            <div className="mt-8 flex items-center justify-center gap-2">
              {accountButton(plain)}
              {h.showCart && (
                <button type="button" onClick={openCart} aria-label={`${c.cart}: ${cart.count}`} className={plain}>
                  {icons.bag}
                  <span className={`absolute end-0.5 top-1 text-[11px] font-bold tabular-nums ${settled ? "" : "invisible"}`}>{cart.count}</span>
                </button>
              )}
              {h.showSearch && searchPop(<button type="button" onClick={(e) => { e.stopPropagation(); setSearchOpen((v) => !v); }} aria-label={config.texts.search[lang] || c.search} aria-expanded={searchOpen} className={plain}>{icons.search}</button>)}
              {langButton(plain)}
            </div>
            <nav aria-label={c.pages} className="mt-6 min-h-0 flex-1 overflow-y-auto text-[18px] [scrollbar-width:thin]">
              {navLinks.map((l, i) => {
                const tint = linkColor(l.color, headGround) ? { color: l.color } : undefined;
                if (!l.menu) return <a key={i} {...navA(l)} className="flex min-h-[48px] items-center px-4 transition hover:opacity-60" style={tint}>{l.hole ? <SpotHole spot="nav" text={l.name ?? ""} /> : <bdi>{l.name}</bdi>}</a>;
                const { items, viewAll } = megaOf(l.menu as NavMenu, l.to);
                return (
                  <details key={i} className="group/side">
                    <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between px-4 transition hover:opacity-60 [&::-webkit-details-marker]:hidden" style={tint}>
                      <bdi>{l.name}</bdi>
                      <span aria-hidden className="text-xl font-light transition group-open/side:rotate-45">+</span>
                    </summary>
                    <div className="pb-2 ps-8">
                      {[...items.flatMap((x) => [x, ...(x.children ?? [])]), ...(viewAll ? [viewAll] : [])].map((x) => <a key={x.key} {...x.link} className="flex min-h-[36px] items-center text-[18px] transition hover:opacity-60"><bdi>{x.title}</bdi></a>)}
                    </div>
                  </details>
                );
              })}
            </nav>
          </div>
        </aside>
      )}

      {design && showCart && (
        /* the cart drawn inside the preview where he is looking, filled with the first products when nothing was added
           (sample products while the store has none, so the cart's design can be seen) */
        <div className={`absolute z-[60] ${cartAt ? "" : "inset-x-0 top-0 h-[min(100%,880px)]"}`} style={cartAt ? { top: cartAt.top, height: cartAt.height, left: cartAt.left, width: cartAt.width } : undefined}>
          <CartPanel contained open page={cartPage} startAt={cartStep === "details" ? "details" : "cart"} onClose={onCartClose ?? (() => {})} lang={lang} catList={data.catList} lines={cartLines.length ? cartLines : (data.products.length ? data.products : sampleProducts(lang)).flatMap((p) => sampleLine(p)).slice(0, 2)} products={data.products} setQty={designCartQty} fd={fd} priceLanguage={priceLang(config.theme.prices, lang)} onCleared={() => setQtyMap({})} pickup={data.pickup} ownFee={data.ownFee} ownCities={data.ownCities} shipMode={data.shipMode} shipSpeeds={data.shipSpeeds} freeSpeeds={data.freeSpeeds} ownOptions={data.ownOptions} chosenPays={data.pays} look={config.cart?.style} showStep={cartStep} doneWords={doneWords} hide={config.cart?.off} checkoutWord={config.texts.checkout?.[lang]?.trim() ?? ""} buyNowWord={config.productPage?.buyNowText?.[lang]?.trim() ?? ""} terms={cartTerms} policies={cartPolicies} />
        </div>
      )}
      {/* on the public store the order goes to Bastah's server for the merchant (a test order: no payment yet), in his preview it is saved in his browser */}
      {basketFull > 0 && !design && (
        <p role="status" className="fixed inset-x-4 bottom-4 z-[70] mx-auto max-w-md rounded-2xl bg-[#1c1a17] px-4 py-3 text-center text-sm font-semibold text-white shadow-2xl">
          {lang === "ar"
            ? `تتسع سلتك لـ ${ORDER_LIMITS.lines} منتجًا مختلفًا كحد أقصى. أكمل هذا الطلب أولًا، ثم أضف المزيد في طلب جديد.`
            : `Your cart can hold up to ${ORDER_LIMITS.lines} different products. Place this order first, then add more in a new one.`}
        </p>
      )}
      {welcomeOpen && !design && welcomeOn && (
        <div className="fixed inset-0 z-[75] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={lang === "ar" ? "نافذة ترحيب" : "Welcome"} onMouseDown={(e) => e.target === e.currentTarget && setWelcomeOpen(false)}>
          <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[var(--sf-r2)] bg-[var(--sf-bg)] text-[var(--sf-text)] shadow-2xl">
            <button type="button" autoFocus onClick={() => setWelcomeOpen(false)} aria-label={lang === "ar" ? "إغلاق" : "Close"} className="absolute end-2 top-2 z-10 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-xl text-[#1c1a17] shadow">×</button>
            {welcomeSignup(config.sections, ctx)}
          </div>
        </div>
      )}
      {addedBox && !design && !cartOpen && !cartPage && (
        /* the small "Added to your cart" box (cart.after "box"), in the store's own colours and fonts, at the top on the
           end side, just under the header (which stays in view: the box never hides its cart button); it goes by itself
           after 5 seconds */
        <div role="status" key={addedBox.at} className="fixed end-3 top-[calc(var(--sf-headend,var(--sf-head,0px))+0.75rem)] z-[70] w-[min(22rem,calc(100vw-1.5rem))] rounded-[var(--sf-r)] border border-black/10 bg-[var(--sf-bg)] p-3 text-[var(--sf-text)] shadow-2xl">
          <div className="flex items-center gap-3">
            <ProductImage p={addedBox.p} className="h-14 w-14 shrink-0 overflow-hidden rounded-[min(var(--sf-r),10px)]" sizes="56px" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-xs font-bold opacity-80"><span aria-hidden className="[&>svg]:h-4 [&>svg]:w-4">{icons.check}</span>{lang === "ar" ? "أُضيف إلى سلتك" : "Added to your cart"}</p>
              <p className="truncate text-sm font-semibold">{addedBox.p.name}</p>
            </div>
            <button type="button" onClick={() => setAddedBox(null)} aria-label={lang === "ar" ? "إغلاق" : "Close"} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-lg opacity-60 transition hover:bg-black/[0.06] hover:opacity-100">×</button>
          </div>
          <button type="button" data-sf-viewcart="" onClick={() => { setAddedBox(null); setQuick(null); setCartStart("cart"); setCartOpen(true); }} className="mt-3 h-10 w-full rounded-[min(var(--sf-r),12px)] bg-[var(--sf-primary)] text-sm font-bold text-[var(--sf-on)] transition hover:opacity-90">
            {lang === "ar" ? "عرض السلة" : "View cart"}
          </button>
        </div>
      )}
      {addedBox && !design && !cartOpen && cartPage && addToast && (
        /* the theme.fx "addToast": one green line at the top on the end side, a thin line running out under it */
        <div role="status" key={addedBox.at} data-sf-addtoast="" className="fixed end-4 top-3 z-[70] flex w-[min(19rem,calc(100vw-2rem))] items-center gap-3 overflow-hidden rounded-[4px] bg-green-600 px-4 py-3 text-sm font-semibold text-white shadow-xl">
          <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-current [&>svg]:h-3 [&>svg]:w-3">{icons.check}</span>
          <p className="min-w-0 flex-1">{lang === "ar" ? "تمت إضافة المنتج بنجاح" : "Added to your cart"}</p>
          <button type="button" onClick={() => setAddedBox(null)} aria-label={lang === "ar" ? "إغلاق" : "Close"} className="grid h-7 w-7 shrink-0 place-items-center text-lg">×</button>
          <span aria-hidden data-sf-addedtime="" className="absolute inset-x-0 bottom-0 h-0.5 bg-white" />
        </div>
      )}
      {addedBox && !design && !cartOpen && cartPage && !addToast && (
        /* a theme with a cart page (cart.page): a white card at the top corner on the end side, with a line that runs out,
           the product with what was chosen and its price, and the two ways on; it goes by itself after 5 seconds */
        <div role="status" key={addedBox.at} data-sf-addedcard="" className="fixed end-4 top-4 z-[70] w-[min(25rem,calc(100vw-2rem))] rounded-lg bg-white p-5 text-[#1c1a17] shadow-2xl">
          <span aria-hidden className="block h-2 overflow-hidden bg-black/[0.06]"><span data-sf-addedtime="" className="block h-full bg-green-500" /></span>
          <div className="flex items-center gap-2 border-b border-black/10 py-4">
            <span aria-hidden className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-500 text-white [&>svg]:h-2.5 [&>svg]:w-2.5">{icons.check}</span>
            <p className="min-w-0 flex-1 text-sm font-semibold">{lang === "ar" ? "تمت الإضافة إلى سلة التسوق" : "Added to your cart"}</p>
            <button type="button" onClick={() => setAddedBox(null)} aria-label={lang === "ar" ? "إغلاق" : "Close"} className="grid h-7 w-7 shrink-0 place-items-center text-xl opacity-60 transition hover:opacity-100">×</button>
          </div>
          <div className="flex items-start gap-3 py-4">
            <ProductImage p={addedBox.p} className="h-[86px] w-[86px] shrink-0 overflow-hidden rounded-lg border border-black/[0.06]" sizes="86px" />
            <div className="min-w-0 flex-1">
              <p dir="auto" className="line-clamp-2 text-sm font-semibold ltr:text-left rtl:text-right">{addedBox.p.name}</p>
              {addedColour && <p className="mt-1 text-xs opacity-70">{lang === "ar" ? "اللون" : "Colour"}: <bdi>{addedColour}</bdi></p>}
              {addedBox.size && <p className="mt-1 text-xs opacity-70">{lang === "ar" ? "المقاس" : "Size"}: <bdi>{addedBox.size}</bdi></p>}
            </div>
            <p className="shrink-0 text-end text-sm font-bold" dir="auto">
              <span className={addedWas ? "text-red-700" : undefined}>{boxMoney(priceOf(addedBox.p) * addedBox.n)}</span>
              {addedWas !== null && <s className="mt-1 block text-xs font-normal opacity-60"><span className="sr-only">{lang === "ar" ? "بدلًا من" : "was"} </span>{boxMoney(addedWas * addedBox.n)}</s>}
            </p>
          </div>
          <div data-sf-addedbtns="" className="grid grid-cols-2 gap-3 text-sm font-semibold">
            <button type="button" data-sf-checkout="" onClick={() => { setAddedBox(null); setQuick(null); setCartStart("details"); setCartWide(true); setCartOpen(true); }} className="flex h-11 min-w-0 items-center justify-center gap-2 bg-[var(--sf-primary)] px-2 text-[var(--sf-on)] transition hover:opacity-90">
              {/* his own words for the button (Store wording), as in the basket; long ones end with "…" */}
              <span className="min-w-0 truncate">{config.texts.checkout?.[lang]?.trim() || (lang === "ar" ? "إتمام الطلب" : "Checkout")}</span>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3 10h18M14 15h4" /></svg>
            </button>
            <button type="button" data-sf-viewcart="" onClick={() => { setAddedBox(null); setQuick(null); setCartStart("cart"); setCartWide(true); setCartOpen(true); }} className="flex h-11 items-center justify-center gap-2 border border-black/10 bg-white transition hover:bg-black/[0.04]">
              {lang === "ar" ? "عرض السلة" : "View cart"}
              <span aria-hidden className="[&>svg]:h-[18px] [&>svg]:w-[18px]">{icons.bag}</span>
            </button>
          </div>
        </div>
      )}
      {!design && interactive && <CartPanel onDiscount={quick ? undefined : setCartOff} catList={data.catList} onFreeMiss={quick ? undefined : setFreeMiss} open={cartOpen} onClose={() => { setCartOpen(false); setQuick(null); setCartStart("cart"); }} onWide={sideCart && !cartAsPage ? () => setCartWide(true) : undefined} page={cartAsPage} startAt={cartStart} lang={lang} lines={quick ? linesOf(quick) : cartLines} products={data.products} setQty={quick ? setQuickQty : setQty} quick={!!quick} fd={fd} priceLanguage={priceLang(config.theme.prices, lang)} onCleared={() => (quick ? setQuick((m) => (m ? {} : m)) : setQtyMap({}))} pickup={data.pickup} ownFee={data.ownFee} ownCities={data.ownCities} shipMode={data.shipMode} chosenPays={data.pays} look={sideCart && !cartAsPage ? "drawer" : config.cart?.style} doneWords={doneWords} hide={config.cart?.off} checkoutWord={config.texts.checkout?.[lang]?.trim() ?? ""} buyNowWord={config.productPage?.buyNowText?.[lang]?.trim() ?? ""} terms={cartTerms} policies={cartPolicies} orderTo={visitor ? visitor.setup.slug : undefined} autoDiscounts={visitor?.discounts} shipSpeeds={data.shipSpeeds} freeSpeeds={data.freeSpeeds} ownOptions={data.ownOptions} notice={quick ? undefined : basketLost} onNoticeSeen={noticeSeen} />}
      <main style={{ maxWidth: STORE_COLUMN, marginInline: "auto", ...(overCover ? ({ "--sf-over": `${headH}px` } as React.CSSProperties) : {}) }}>
        {acct && routed && visitor ? (
          <AccountView tab={acct} lang={lang} prices={priceLang(config.theme.prices, lang)} compact={compact} onTab={openAccount} onClose={closeAccount} />
        ) : shownProduct ? (
          <>
          {sampleProduct && (
            <p data-sample-product className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-xs font-medium`} style={{ background: "color-mix(in srgb, var(--sf-primary) 10%, white)", color: "#1c1917" }}>
              {/* the strip is nearly white whatever the page's colours, so its words are dark and the link is the store
                  colour darkened by half: readable even on a dark page or with a pale store colour (review: sample-product
                  link vanishes on dark pages) */}
              {lang === "ar" ? "منتج تجريبي: أضف منتجاتك لترى منتجك هنا" : "A sample product: add your products to see yours here"}
              <a href="/products" target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="font-bold underline underline-offset-2" style={{ color: "color-mix(in srgb, var(--sf-primary) 50%, #111)" }}>{lang === "ar" ? "أضف منتجًا" : "Add a product"}</a>
            </p>
          )}
          <ProductPage p={shownProduct} ctx={ctx} onBack={closePage} look={config.productPage?.style} hide={config.productPage?.off} few={config.productPage?.few} buyNow={config.productPage?.buyNow ? config.productPage.buyNowText ?? { en: "", ar: "" } : undefined} fd={fd} pickup={data.pickup} sections={config.sections} ask={whatsappHref(config.footer.whatsapp?.trim() || data.whatsapp)} />
          {/* the product page's own blocks (the designer's product page), under the product */}
          {(config.pageBlocks?.product ?? []).map((s) => renderSection(s, ctx))}
          </>
        ) : shownPage ? (
          <>
            <section className={`${compact ? "px-4 pt-8" : "px-8 pt-12"} ${shownPage.sections.length || design ? "pb-2" : compact ? "min-h-[420px] pb-10" : "min-h-[640px] pb-16"}`}>
              <div className="mx-auto max-w-3xl">
                {shownHidden && (
                  <p className="mb-5 rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 px-4 py-3 text-center text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
                    {"untitled" in shownPage && shownPage.untitled
                      ? lang === "ar" ? "هذه الصفحة بلا عنوان بالعربية: لا يراها العملاء بالعربية ولا يرون أي رابط إليها حتى تضيف لها عنوانًا بالعربية" : "This page has no title in English: customers don't see it in English, or any link to it, until you give it an English title"
                      : "blank" in shownPage && shownPage.blank
                      ? lang === "ar" ? "هذه الصفحة فارغة بالعربية: لا يرى العملاء أي رابط إليها حتى تضيف لها عنوانًا أو نصًا بالعربية" : "This page is empty in English: customers see no link to it until you give it a title or text in English"
                      : lang === "ar" ? "هذه الصفحة مخفية: لا يراها العملاء حتى تشغّل «منشورة»" : "This page is hidden: customers can't see it until you turn on Published"}
                  </p>
                )}
                <button type="button" onClick={closePage} className="inline-flex items-center gap-2 text-sm font-bold text-[var(--sf-accenttext,var(--sf-accent))] hover:underline">
                  <span className="rotate-180">{icons.arrow}</span>
                  {config.texts.back?.[lang]?.trim() || (lang === "ar" ? "العودة إلى المتجر" : "Back to the store")}
                </button>
                <h1 className={`mt-6 font-extrabold leading-tight text-[var(--sf-title)] ${compact ? "text-3xl" : "text-5xl"}`} style={{ fontFamily: "var(--sf-heading)" }}>{shownPage.title}</h1>
                {/* a page written with the formatting bar shows its formatting (drawn with React elements only: richText.tsx);
                    one saved before shows its plain text, a paragraph per line */}
                <div>
                  {shownPage.rich ? (
                    <RichBody doc={shownPage.rich} className={`mt-8 leading-[2] text-sf-text/85 ${compact ? "text-base" : "text-lg"}`} />
                  ) : shownPage.content.trim() && (
                    <div className={`mt-8 space-y-5 leading-[2] text-sf-text/85 ${compact ? "text-base" : "text-lg"}`}>
                      {shownPage.content.split("\n").map((l) => l.trim()).filter((l, i) => l && !(i === 0 && l === shownPage.title)).map((l, i) => (
                        <p key={i}>{l}</p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
            {/* The elements of the page, built in the designer like the home page */}
            {(forCustomers ? hideDeadPageLinks(shownPage.sections, pageOpens) : shownPage.sections).map((s) => renderSection(s, ctx))}
            {design && shownPage.sections.length === 0 && (
              <p className="mx-8 mb-10 mt-4 rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 py-10 text-center text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]">
                {shownPage.rich || shownPage.content.trim()
                  ? lang === "ar" ? "لا توجد عناصر إضافية بعد. أضف عنصرًا تحت نص الصفحة" : "No extra blocks yet. Add one under the page text"
                  : lang === "ar" ? "الصفحة فارغة: أضف عناصر من القائمة الجانبية" : "The page is empty: add elements from the side panel"}
              </p>
            )}
          </>
        ) : notFoundShown ? (
          <NotFoundView lang={lang} compact={compact} config={config} onBack={closePage} />
        ) : shownCat && !searchQ ? (
          <>
            <CategoryPage name={shownCat} items={catItems} ctx={ctx} onBack={closePage} tools={config.categoryPage} perRow={gridPerRow(config.sections)} />
            {(config.pageBlocks?.category ?? []).map((s) => renderSection(s, ctx))}
          </>
        ) : design && !config.sections.length ? (
          /* the home page with every block taken off: only the designer sees where blocks would go */
          <p className={`${compact ? "mx-4" : "mx-8"} my-10 rounded-[var(--sf-r)] border-2 border-dashed border-sf-primary/40 px-4 py-14 text-center text-sm font-semibold text-[var(--sf-primarytext,var(--sf-primary))]`}>
            {lang === "ar" ? "الصفحة فارغة: أضف أول عنصر من «عناصر الصفحة» في القائمة الجانبية" : "This page is empty: add your first block from Page elements in the side panel"}
          </p>
        ) : (
          <>
            {searchQ && <SearchResults query={searchQ} items={found} ctx={ctx} onClear={clearFromResults} tools={config.categoryPage} perRow={gridPerRow(config.sections)} />}
            {/* the search page's own blocks, under the results */}
            {searchQ && (config.pageBlocks?.search ?? []).map((s) => renderSection(s, ctx))}
            {/* hidden, not taken away, while a search shows: its sliders and places are as he left them when it clears */}
            {/* the first section shown (most often the hero) loads its picture first: fetchPriority high (sections.tsx) */}
            {/* data-sf-home: the home page's blocks are drawn (the empty-parts measurement reads them only here) */}
            <div data-sf-home="" style={{ display: searchQ ? "none" : "contents" }}>{homeOrder(config.sections, firstShown).map((s) => renderSection(s, ctx, s.id === firstShown, true))}</div>
          </>
        )}
      </main>

      {/* "Report this store" is for customers on a live store: never in the designer, a static or theme preview, or the owner's own look */}
      <Footer shop={shop} pays={config.footer.showPays ? sells.pays : []} langSwitch={footLang ? <button type="button" onClick={switchLang} lang={lang === "ar" ? "en" : "ar"} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 font-semibold transition hover:opacity-70" style={{ borderColor: "color-mix(in srgb, currentColor 30%, transparent)" }}><svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.8}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" /></svg>{lang === "ar" ? "English" : "العربية"}</button> : null} signup={footerSignups(config.sections, ctx)} config={config} data={data} compact={compact} lang={lang} design={design} logo={logo} namePlace={namePlace} onPage={openPage} pageHref={pageHref} onSection={(id) => { if (!design) showSection(id); }} toCategory={{ of: linkCategory, href: categoryHref, open: openCategory }} toProduct={(id) => linkProps(productLink(id), ctx)} partShows={partShows} reportSlug={!design && interactive && !owner && !products && !data.isDemo ? data.slug : ""} />

      {config.footer.backToTop && <BackToTop lang={lang} design={!!design} />}
      {/* a theme's phone bar (theme.fx bottomBar): home, menu, search and basket within the thumb's reach; he can switch it off (header.phoneBar) */}
      {compact && config.theme.fx?.includes("bottomBar") && config.header.phoneBar !== false && (
        <nav data-sf-bottombar="" aria-label={lang === "ar" ? "التنقل السريع" : "Quick links"} className="sticky bottom-0 z-40 flex items-stretch justify-around border-t border-sf-text/10 bg-[var(--sf-bg)] px-2 pb-[env(safe-area-inset-bottom)] text-[11px] text-[var(--sf-text)] shadow-[0_-6px_20px_-12px_rgb(0_0_0/0.35)]">
          {([
            ["home", lang === "ar" ? "الرئيسية" : "Home", <svg key="i" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m3 11 9-7 9 7M5 9.500V20h5v-6h4v6h5V9.500" /></svg>, () => { goHome(); window.scrollTo({ top: 0 }); }],
            ["menu", lang === "ar" ? "القائمة" : "Menu", icons.menu, () => setMenu(true)],
            ["search", lang === "ar" ? "البحث" : "Search", icons.search, () => setSearchOpen((v) => !v)],
            ["cart", c.cart, icons.bag, openCart],
          ] as [string, string, React.ReactNode, () => void][]).map(([key, word, icon, go]) => (
            <button key={key} type="button" {...(key === "search" ? { "data-search-zone": "" } : {})} aria-label={key === "cart" ? `${word}: ${cart.count}` : word} onClick={(e) => { e.stopPropagation(); if (!design) go(); }} className="relative flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-1">
              {icon}
              <span className="max-w-full truncate">{word}</span>
              {key === "cart" && settled && cart.count > 0 && <span className="absolute end-[calc(50%-1.4rem)] top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--sf-sale)] px-1 text-[10px] font-bold text-[var(--sf-onsale)]">{cart.count}</span>}
            </button>
          ))}
        </nav>
      )}

      {menu && (
        /* the sidebar opens from the side its button is on (the end, when the name and the menu button sit there). The
           header stays in view, so its menu button can be pressed anywhere down the page: on the store the sidebar is over
           the screen where he is (fixed, as tall as the screen), not at the top of the page; the designer keeps it in its
           preview. Above the Back to top button (z-40). */
        <div className={`${design ? "absolute" : "fixed"} inset-0 z-50 flex ${nameEnd ? "justify-end" : ""}`} role="dialog" aria-modal="true" aria-label={c.menu}>
          <button type="button" aria-label={c.close} onClick={() => setMenu(false)} className="absolute inset-0 bg-black/40" />
          <nav className={`relative z-10 flex h-full w-80 max-w-[85%] flex-col gap-6 overflow-y-auto overscroll-contain p-6 shadow-2xl ${config.theme.titleStyle === "pop" ? (nameEnd ? "border-s-2 border-[var(--sf-text)]" : "border-e-2 border-[var(--sf-text)]") : ""}`} style={{ background: "var(--sf-bg)", color: "var(--sf-text)" }}>
            <div className="flex items-center justify-between">
              {config.nav.style === "pill" ? pillBrand : brand}
              <button type="button" onClick={() => setMenu(false)} aria-label={c.close} style={onWhite} className={config.theme.titleStyle === "pop" ? "grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-[var(--sf-text)] bg-white transition hover:-translate-y-0.5" : iconBtn}>
                {icons.close}
              </button>
            </div>
            {config.drawer.items.filter(drawerShows).map((it) => {
              /* sub: a dropdown of the header, a group that opens in place (MegaMenu.tsx DrawerDropdown) */
              /* page: the store page the row opens (a page shows once in the side menu, see sidePageListed) */
              const rows: { key: string | number; title: string; on: () => void; color?: string; page?: number; href?: string; /* a web address, an email or a phone: opened by the browser itself (a web address in a new tab) */ out?: { target?: string; rel?: string }; sub?: { items: MegaItem[]; viewAll: MegaItem | null; cards: MegaCard[] } }[] =
                it.kind === "categories"
                  ? /* a main category with sub-categories opens in place to them, with a link to all of it (decision #18) */
                    nestCategories(menuCategories(data.categories), data.catList ?? []).map((g) => {
                      const subs = g.subs.filter((name) => !(it.hidden ?? []).some((h) => h === name || sameCategory(h, name, data.catList)));
                      const sub = (name: string, title = name): MegaItem => ({ key: name, title, link: { href: categoryHref(name), onClick: (e: React.MouseEvent) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return; e.preventDefault(); setMenu(false); openCategory(name); } } });
                      return { key: g.name, title: g.name, href: categoryHref(g.name), on: () => { setMenu(false); openCategory(g.name); }, ...(subs.length ? { sub: { items: subs.map((n) => sub(n)), viewAll: sub(g.name, c.viewAll), cards: [] } } : {}) };
                    })
                  : it.kind === "pages"
                    ? data.links.map((l) => ({ key: l.id, title: l.title, page: l.id, on: () => { setMenu(false); openPage(l.id); } }))
                    : it.kind === "custom"
                      ? (config.drawer.custom ?? [])
                          /* a label of only spaces counts as empty: not shown */
                          /* like the header's links: a page of the store, a part of the page, a category, a product, or a web
                             address, an email or a phone */
                          /* a link that leads nowhere is not shown, like the header's: no destination picked (anywhere), and for
                             customers a page the store no longer has or a part of the page that is not there or shows nothing
                             (the designer still lists those, and its panel marks them) */
                          .filter((x) => x.visible && inLang(x.label, lang).trim() && sideLinkGoes(x.link, [x.label.en, x.label.ar]) && !linkGone(x.link))
                          .map((x) => ({
                            key: x.id,
                            title: inLang(x.label, lang).trim(),
                            page: sidePageOf(x.link),
                            ...(!design && resolveLink(x.link)?.kind === "url" ? ((lp) => ({ href: lp.href, out: { target: "target" in lp ? lp.target : undefined, rel: "rel" in lp ? lp.rel : undefined } }))(linkProps(x.link, ctx)) : {}),
                            on: () => {
                              setMenu(false);
                              if (design || !x.link.trim()) return;
                              /* the same rules as every button: a store page, a part of the page, or a category */
                              const lp = linkProps(x.link, ctx, [x.label.en, x.label.ar]);
                              if (lp.onClick) lp.onClick({ preventDefault() {} } as React.MouseEvent<HTMLAnchorElement>);
                            },
                          }))
                    : navLinks.filter((l) => !l.hole && !sideTwice(l)).map((l) => ({ key: l.at, title: l.name, color: l.color, page: l.menu || l.cat ? undefined : sidePageOf(l.to ?? ""), href: l.cat ? categoryHref(l.cat) : undefined, on: () => { setMenu(false); goTo({ preventDefault() {} } as React.MouseEvent, l.to, l.cat); }, ...(l.menu ? { sub: megaOf(l.menu, l.to) } : {}) }));
              /* the items he left out of this group in the designer */
              /* (the "Other" group left out in one language is left out in the other too: «أخرى» / "Other") */
              const left = (key: string) => (it.hidden ?? []).some((h) => h === key || (it.kind === "categories" && ((isOther(h) && isOther(key)) || sameCategory(h, key, data.catList))));
              /* a row that opens a page of the store is a real link to its address, like a category's (pages test #9) */
              const shown = rows.filter((r) => !left(String(r.key))).filter(sideFirstTime).map((r) => (r.href || r.out || r.sub || r.page === undefined ? r : { ...r, href: pageHref(r.page) }));
              if (!shown.length) return null;
              const heading = it.title?.[lang]?.trim() || drawerHeading(it.kind, lang);
              return (
                <div key={it.kind}>
                  <p className={config.theme.titleStyle === "pop" ? "mb-3 text-lg font-extrabold" : "mb-2 text-xs font-bold uppercase tracking-wide text-sf-text/50"} style={config.theme.titleStyle === "pop" ? { color: "var(--sf-accenttext, var(--sf-accent))", fontFamily: "var(--sf-heading)" } : undefined}><bdi>{heading}</bdi></p>
                  <ul className={config.theme.titleStyle === "pop" ? "space-y-2" : "space-y-1"}>
                    {shown.map((r) => (
                      <li key={r.key}>
                        {(() => {
                          const cls = config.theme.titleStyle === "pop" ? "w-full rounded-full border-2 border-[var(--sf-text)] bg-white px-5 py-2.5 text-start text-base font-bold transition duration-200 hover:-translate-y-0.5 hover:scale-[1.02]" : "w-full rounded-xl px-3 py-2.5 text-start text-sm font-semibold transition duration-200 hover:bg-black/[0.05] hover:ps-4";
                          const style = { ...(config.theme.titleStyle === "pop" ? onWhite : {}), ...(linkColor(r.color, drawerLinkOn) ? { color: r.color } : {}) };
                          if (r.sub) return <DrawerDropdown title={r.title} items={r.sub.items} cards={r.sub.cards} viewAll={r.sub.viewAll} className={cls} style={style} onGo={() => setMenu(false)} />;
                          /* a category or a page is a real link (its own address: a new tab opens it); the rest are buttons */
                          if (r.out) return <a href={r.href} target={r.out.target} rel={r.out.rel} onClick={() => setMenu(false)} className={`block ${cls}`} style={style}><bdi>{r.title}</bdi></a>;
                          return r.href ? (
                            <a href={r.href} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return; e.preventDefault(); r.on(); }} className={`block ${cls}`} style={style}>
                              <bdi>{r.title}</bdi>
                            </a>
                          ) : (
                            <button type="button" onClick={r.on} className={cls} style={style}>
                              <bdi>{r.title}</bdi>
                            </button>
                          );
                        })()}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </nav>
        </div>
      )}
    </div>
    </StoreToneContext.Provider>
  );
}

/* An email address in a narrow column: on one line where it fits, else the part after its @ goes to the next line whole, and only
   a part too long for a line of its own is cut, after a dot first (it broke in the middle of a word) */
function Address({ text }: { text: string }) {
  const at = text.indexOf("@") + 1;
  const dots = (s: string) => (s.match(/[^.]+\.*|\.+/g) ?? []).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>);
  return <>{dots(text.slice(0, at))}<wbr /><span className="inline-block max-w-full">{dots(text.slice(at))}</span></>;
}

/* The free delivery amount with its currency ("25 JOD" / "٢٥ د.أ"), as the bar's offer writes it */
const freeDeliveryAmount = (fd: FreeDelivery, prices: "en" | "ar") => `${moneyIn(fd.min, prices)} ${currency(prices)}`;

/* The "free delivery above ..." offer from the Marketing menu, worded for the customer's basket:
   the offer itself, how much is left to add, or that the order already gets it. */
function freeDeliveryText(fd: FreeDelivery, lang: "en" | "ar", total: number, prices: "en" | "ar", miss: FreeMiss = ""): string {
  if (!fd.on) return "";
  const ar = lang === "ar";
  const cur = currency(prices);
  const money = (n: number) => moneyIn(n, prices);
  const left = fd.min - total;
  if (total <= 0) return ar ? `توصيل مجاني للطلبات فوق ${freeDeliveryAmount(fd, prices)}` : `Free delivery on orders above ${freeDeliveryAmount(fd, prices)}`;
  if (left > 0) return ar ? `أضف ${money(left)} ${cur} للحصول على توصيل مجاني` : `Add ${money(left)} ${cur} more for free delivery`;
  /* the amount is reached, but the cart charges delivery: why (see CartPanel onFreeMiss) */
  if (miss) return freeMissText(miss, lang);
  return ar ? "طلبك يحصل على توصيل مجاني" : "Your order gets free delivery";
}

function AnnouncementBar({ config, lang, design, reduceMotion, offer, freeAmount, basketEmpty, offerColor, linkFor, linkShows, noReturns = false, spotted = false }: { config: StorefrontConfig; lang: "en" | "ar"; design?: Design; reduceMotion: boolean; offer: string; /* the store's free delivery amount, "" while the offer is off */ freeAmount: string; basketEmpty: boolean; offerColor: string; /* a link's place, with its words (one naming a category opens it: linkProps) */ linkFor: (link: string, labels: (string | undefined)[]) => React.AnchorHTMLAttributes<HTMLAnchorElement>; /* whether a link to a block of the home page shows (partLinkShows: the header's, side menu's and footer's one rule) */ linkShows: (link: string, labels: (string | undefined)[]) => boolean; /* the store has no return policy customers can open: a message promising returns is left out (sections.tsx Sells.returns) */ noReturns?: boolean; /* its settings are open in the designer: switched off, it shows where it would be */ spotted?: boolean }) {
  const a = config.announcement;
  /* only what he wrote in this language: an empty message is skipped (never the other language's words in its place) */
  const written = a.show ? a.messages.map((m) => ({ ...m, label: m.text[lang] ?? "", bold: inLang(m.lead, lang) })).filter((m) => m.label.trim() || m.bold) : [];
  /* a message naming the free delivery amount (FREE_DELIVERY_AMOUNT) gets the store's own amount, the one the cart and the
     product page use; while the offer is off it is left out, so it never promises what the store doesn't give */
  const namesFree = (m: { label: string; bold: string }) => m.label.includes(FREE_DELIVERY_AMOUNT) || m.bold.includes(FREE_DELIVERY_AMOUNT);
  const kept = written.filter((m) => (!namesFree(m) || freeAmount) && !(noReturns && RETURN_WORDS.test(`${m.label} ${m.bold}`)));
  const own = kept.map((m) => (namesFree(m) ? { ...m, label: m.label.split(FREE_DELIVERY_AMOUNT).join(freeAmount), bold: m.bold.split(FREE_DELIVERY_AMOUNT).join(freeAmount) } : m));
  /* The free delivery offer is one more message of the same bar, so there is never a second bar. With the basket empty it
     only repeats the amount, so it is left out when a message of his already names it. */
  const showOffer = !!offer && !(basketEmpty && kept.some(namesFree));
  const list = showOffer ? [...own, { text: { en: offer, ar: offer }, link: "", color: offerColor, textColor: "", label: offer, bold: "" }] : own;
  /* the links at the side of the bar (his words in this language only) and his social accounts at the other side: a computer only */
  /* for customers, never one to a block they don't see (the one rule of the header, side menu and footer: linkShows) */
  const sideLinks = a.show ? (a.links ?? []).map((l) => ({ label: inLang(l.text, lang), link: l.link, labels: [l.text.en, l.text.ar] })).filter((l) => l.label && (design || linkShows(l.link, l.labels))) : [];
  const sideSocial = a.show && a.social ? barNetworks.flatMap((key, k) => {
    const to = resolveLink(config.footer.social[key] ?? "", { social: key });
    return to?.kind === "url" ? [{ key, href: to.href, blank: to.blank, icon: icons.social[k] }] : [];
  }) : [];
  const sides = sideLinks.length > 0 || sideSocial.length > 0;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const rotate = a.motion === "fade" && list.length > 1 && !reduceMotion;
  useEffect(() => {
    if (!rotate || paused) return;
    const id = setInterval(() => setI((n) => n + 1), Math.max(2, a.seconds) * 1000);
    return () => clearInterval(id);
  }, [rotate, paused, a.seconds]);

  if (!list.length && !sides) {
    /* turned on with nothing written yet: customers see no bar; the designer shows a dashed place that opens its settings */
    if (design && !a.show && spotted) return <div className="flex justify-center px-4 py-1.5"><SpotHole spot="announcement" text={holeWords[lang].bar} className="w-full" /></div>;
    if (!design || !a.show) return null;
    return (
      <button type="button" data-spot="announcement" onClick={() => design.select("announcement")} className="block w-full border-y border-dashed border-fg/25 bg-fg/[0.03] py-2 text-center text-xs font-semibold text-sf-text/55">
        {/* messages written in the other language only: the bar is not empty, it has no words in this language yet (designer notes) */}
        {a.messages.some((m) => (m.text[lang === "ar" ? "en" : "ar"] ?? "").trim())
          ? lang === "ar" ? "رسائل الشريط مكتوبة بالإنجليزية فقط: اكتبها بالعربية في الإعدادات لتظهر هنا" : "The bar's messages are written in Arabic only: write them in English in its settings to show them here"
          : lang === "ar" ? "اكتب رسالة الشريط الإعلاني في الإعدادات لتظهر هنا" : "Write the announcement bar's message in its settings to show it here"}
      </button>
    );
  }
  const inkOn = (m: { color: string; textColor: string }) => legibleOn(m.textColor || onColor(m.color), m.color, onColor(m.color));
  const item = (m: (typeof list)[number], key: string, extra = "") => {
    /* his text color, unless it vanishes on the bar's color: then the automatic one */
    const color = inkOn(m);
    /* a message is plain words: its "where it goes when pressed" setting was removed (owner, 18 Dec 2026), so a link an
       older design saved is not followed either (the bar's side links keep theirs) */
    const lead = false as boolean;
    /* <bdi>: his words keep their own direction ("خصم 20%" in an English store, or inside the left-to-right ticker).
       The bold words first, then the message in a lighter weight. */
    const words = m.bold ? <><bdi className="font-extrabold">{m.bold}</bdi>{m.label.trim() && <> <bdi className="font-normal">{m.label}</bdi></>}</> : <bdi>{m.label}</bdi>;
    return lead ? (
      <a key={key} {...linkFor(m.link, [m.text.en, m.text.ar])} className={`underline-offset-2 hover:underline ${extra}`} style={{ color }}>{words}</a>
    ) : (
      <span key={key} className={extra} style={{ color }}>{words}</span>
    );
  };

  const wrap = `overflow-hidden text-sm font-semibold transition-colors duration-500 ${design ? "cursor-pointer" : ""}`;
  /* the bar with its side parts: his links at the start, his accounts at the end, the messages in the middle */
  const frame = (bar: { color: string; textColor: string }, middle: React.ReactNode, extra: React.HTMLAttributes<HTMLDivElement> = {}) => {
    const ink = inkOn(bar);
    return (
      <div role="note" data-spot="announcement" onClick={() => design?.select("announcement")} className={wrap} style={{ background: bar.color }} {...extra}>
        <div className={sides ? "flex items-center gap-3 px-4" : ""}>
          {sides && (
            <ul className="hidden min-w-0 flex-1 basis-0 items-center gap-4 text-xs font-medium md:flex">
              {sideLinks.map((l, k) => (
                <li key={k} className="truncate">
                  {design || !l.link.trim() ? <span style={{ color: ink }}><bdi>{l.label}</bdi></span> : <a {...linkFor(l.link, l.labels)} className="underline-offset-2 hover:underline" style={{ color: ink }}><bdi>{l.label}</bdi></a>}
                </li>
              ))}
            </ul>
          )}
          <div className={sides ? "min-w-0 flex-[2] basis-0" : ""}>{middle}</div>
          {sides && (
            <ul className="hidden min-w-0 flex-1 basis-0 items-center justify-end gap-1 md:flex">
              {sideSocial.map((x) => (
                <li key={x.key}>
                  <a href={x.href} {...(x.blank ? { target: "_blank", rel: "noreferrer" } : {})} aria-label={copy[lang].networks[x.key]} onClick={design ? (e) => e.preventDefault() : undefined} className="grid h-7 w-7 place-items-center transition hover:opacity-70 [&_svg]:h-4 [&_svg]:w-4" style={{ color: ink }}>{x.icon}</a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  };
  /* no message in this language, only his links or accounts: those show on a computer only, so on a phone there is no
     bar at all (never an empty coloured strip) */
  if (!list.length) return frame(a.messages[0] ?? { color: "#1f0433", textColor: "" }, <div className="py-2">&nbsp;</div>, { className: `${wrap} hidden md:block` });

  /* A ticker: every message slides across, over and over, and stops while the mouse is over it */
  if (a.motion === "ticker" && !reduceMotion) {
    const chars = list.reduce((n, m) => n + m.label.length + m.bold.length, 0);
    /* one bar: every message in the colors of the first one (the free delivery offer too) */
    const bar = { color: list[0].color, textColor: list[0].textColor };
    const pace = { slow: 1.6, normal: 1, fast: 0.6 }[a.speed ?? "normal"];
    /* enough copies to fill a wide screen: a letter is about 4.5px wide or more, and each message has
       about 70px of room and a dot after it (three copies left up to half of the bar empty in Arabic) */
    const reps = Math.min(40, Math.max(3, Math.ceil(2600 / Math.max(1, chars * 4.5 + list.length * 70))));
    const copies = (k: string) => (
      <div key={k} className="flex shrink-0 items-center" aria-hidden={k !== "a"}>
        {Array.from({ length: reps }, (_, r) => list.map((m, n) => (
          <span key={`${r}-${n}`} className="flex items-center">
            {item({ ...m, ...bar }, `${k}${r}${n}`, "px-8")}
            <span aria-hidden className="opacity-50" style={{ color: inkOn(bar) }}>•</span>
          </span>
        )))}
      </div>
    );
    return frame(bar, (
      <div dir="ltr" className="dk-ticker overflow-hidden py-2">
        <div className={`dk-marquee flex w-max ${lang === "ar" ? "dk-marquee-rev" : ""}`} style={{ "--dk-d": `${Math.round(Math.max(20, chars * 0.9 * 3 / 2) * (reps / 3) * pace)}s` } as React.CSSProperties}>
          {copies("a")}
          {copies("b")}
        </div>
      </div>
    ));
  }

  const at = (((rotate || a.arrows ? i : 0) % list.length) + list.length) % list.length;
  const m = list[at];
  /* ‹ › to the last and the next message (one at a time, two messages or more, when he turned them on) */
  const arrows = !!a.arrows && a.motion === "fade" && list.length > 1;
  const arrow = (step: 1 | -1) => (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); setI(at + step); }}
      aria-label={step > 0 ? (lang === "ar" ? "الرسالة التالية" : "Next message") : (lang === "ar" ? "الرسالة السابقة" : "Previous message")}
      className="grid h-7 w-7 shrink-0 place-items-center rounded-full transition hover:bg-black/10"
      style={{ color: inkOn(m) }}
    >
      <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" style={(step > 0) === (lang === "ar") ? undefined : { transform: "rotate(180deg)" }} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
    </button>
  );
  return frame(m, (
    <div className={`flex items-center justify-center gap-2 py-2 text-center ${sides ? "" : "px-4"}`}>
      {arrows && arrow(-1)}
      <div key={rotate || arrows ? at : 0} className={`min-w-0 ${rotate || arrows ? "dk-ann-in" : ""}`}>{item(m, "m")}</div>
      {arrows && arrow(1)}
    </div>
  ), { onMouseEnter: () => setPaused(true), onMouseLeave: () => setPaused(false) });
}

/* the ways to pay as the footer's marks name them (the checkout's words, Cart.tsx) */
const payWords: Record<"en" | "ar", Record<Payment, string>> = {
  en: { cliq: "CliQ", cash: "Cash on delivery", card: "Card" },
  ar: { cliq: "كليك", cash: "الدفع عند الاستلام", card: "بطاقة" },
};

const barNetworks: Network[] = ["instagram", "facebook", "x", "youtube", "snapchat", "tiktok"];

/** A line of the designer's sample cart for this product: one of it in a size and colour it has in stock (as a shopper
    would have added it), so the cart's stock note says nothing untrue ("Only 0 available"); none when nothing is left */
function sampleLine(p: StoreProduct): { p: StoreProduct; qty: number; size?: string; colour?: string }[] {
  const sizes = (p.sizes ?? []).map((z) => z.name);
  const colours = p.colours?.length ? p.colours.map((c) => c.id) : [undefined];
  for (const colour of colours) {
    for (const size of sizes.length ? sizes : [undefined]) {
      if (lineStock(p, size, colour) > 0) return [{ p, qty: 1, ...(size ? { size } : {}), ...(colour ? { colour } : {}) }];
    }
  }
  return [];
}

/** Whether a link leads to a category or a product the store no longer has (renamed, deleted or hidden), or to a part
    of the home page the design no longer has: the menus, the header, the footer and the sidebar leave such a link out
    (menu test #5, #12; the designer marks it in red) */
function linkGoneIn(l: string | undefined, data: { categories: string[]; catList?: CategoryItem[]; products: { id: number }[] }, sections?: { id: string }[]): boolean {
  /* a part of the home page this design does not have (another theme was put on since: menu test #12) */
  if (sections && resolveLink(l ?? "")?.kind === "section") {
    const id = (l ?? "").trim();
    return id !== "footer" && !sections.some((s) => s.id === id);
  }
  const named = categoryOfLink(l);
  if (named !== null) return !matchCategory(named, data.categories, data.catList);
  const pid = productOfLink(l);
  return pid !== null && !data.products.some((p) => p.id === pid);
}

/* Where a link the merchant wrote leads: a page of the store ("page:5", "dead" when that page is gone), a part of the page, or an address.
   mailto:, tel:, sms: and whatsapp: stay as written (in the same tab); a bare email or phone number becomes one; "@name" in a social
   field becomes that network's profile; javascript:/data: and loose words (spaces, no dot) are not links. */
type Resolved = { kind: "page"; id: number } | { kind: "section"; id: string } | { kind: "cat"; name: string } | { kind: "product"; id: number } | { kind: "url"; href: string; blank: boolean } | { kind: "dead" } | null;
type Network = "instagram" | "facebook" | "x" | "youtube" | "snapchat" | "tiktok";
const profileOf: Record<Network, string> = { instagram: "https://instagram.com/", facebook: "https://facebook.com/", x: "https://x.com/", youtube: "https://youtube.com/@", snapchat: "https://snapchat.com/add/", tiktok: "https://tiktok.com/@" };
function resolveLink(raw: string, opts: { pages?: number[]; sections?: string[]; social?: Network } = {}): Resolved {
  const l = (raw ?? "").trim();
  if (!l) return null;
  const pg = /^page:(\d+)$/.exec(l);
  if (pg) return !opts.pages || opts.pages.includes(Number(pg[1])) ? { kind: "page", id: Number(pg[1]) } : { kind: "dead" };
  /* a category of the store ("cat:Women", categoryLinks.ts) */
  const named = categoryOfLink(l);
  if (named !== null) return { kind: "cat", name: named };
  /* a product of the store ("product:12"): its page, or all the products once it is gone (linkProps in sections.tsx) */
  const pid = productOfLink(l);
  if (pid !== null) return { kind: "product", id: pid };
  if (/^(javascript|data|vbscript|file):/i.test(l)) return null;
  if (/^(mailto|tel|sms|whatsapp):/i.test(l)) return { kind: "url", href: l, blank: false };
  /* any other kind of link (javascript:, data:, vbscript:, …) is never one, only "shop.com:8080" (a port) */
  if (/^[a-z][a-z0-9+.-]*:/i.test(l) && !/^https?:/i.test(l) && !/^[a-z0-9.-]+:\d+(\/|$)/i.test(l)) return null;
  if (/^https?:\/\//i.test(l)) return /\s/.test(l) ? null : { kind: "url", href: l, blank: true };
  if (opts.social && /^@?[\w.-]+$/.test(l) && (l.startsWith("@") || !l.includes("."))) return { kind: "url", href: profileOf[opts.social] + l.replace(/^@/, ""), blank: true };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l)) return { kind: "url", href: `mailto:${l}`, blank: false };
  if (isPhoneLink(l)) return { kind: "url", href: `tel:${l.startsWith("+") ? "+" : ""}${l.replace(/\D/g, "")}`, blank: false };
  if (/\s/.test(l)) return null;
  if (!l.includes(".")) return !opts.sections || opts.sections.includes(l) ? { kind: "section", id: l } : null;
  return { kind: "url", href: `https://${l}`, blank: true };
}

/* The contact lines as links: WhatsApp and Telegram open the chat (a local 07… number gets Jordan's 962).
   A Jordan number is read the way the designer accepts it (jordanNumber): "+962 079…", "00962 79…", "٠٧٩…" all give
   962 and the number without its 0, never "9620791…", which WhatsApp and phones don't know. */
const digitsOf = (s: string) => latin(s).replace(/\D/g, "");
const whatsappHref = (s: string) => {
  const v = s.trim();
  if (/^(https?:\/\/)?(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//i.test(v)) return /^https?:/i.test(v) ? v : `https://${v}`;
  const jo = jordanNumber(v);
  if (jo) return `https://wa.me/962${jo}`;
  let d = digitsOf(v);
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = `962${d.slice(1)}`;
  return d.length >= 8 ? `https://wa.me/${d}` : "";
};
const telegramHref = (s: string) => {
  const v = s.trim();
  if (/^(https?:\/\/)?(t|telegram)\.me\//i.test(v)) return /^https?:/i.test(v) ? v : `https://${v}`;
  if (/^\+?[\d\s-]+$/.test(latin(v)) && digitsOf(v).length >= 7) return `https://t.me/+${jordanNumber(v) ? `962${jordanNumber(v)}` : digitsOf(v)}`;
  const h = v.replace(/^@/, "");
  return /^\w{3,}$/.test(h) ? `https://t.me/${h}` : "";
};

function Footer({ config, data, compact, lang, shop, design, logo, namePlace, onPage, pageHref, onSection, toCategory, toProduct, partShows, reportSlug = "", signup, pays = [], langSwitch = null }: { /* whether a link to a block of the home page shows (partLinkShows: the header's and side menu's one rule) */ partShows?: (link: string, labels: (string | undefined)[]) => boolean; /* the ways to pay whose marks the bottom row shows (footer.showPays: the checkout's own, sellsOf) */ pays?: Payment[]; /* the button that switches the language (footer.showLanguage) */ langSwitch?: React.ReactNode; /* the sign-ups he put inside the footer (sections.tsx footerSignups), at its top */ signup?: React.ReactNode; config: StorefrontConfig; data: ReturnType<typeof useStoreData>; compact: boolean; lang: "en" | "ar"; design?: Design; logo: LogoConfig; /* the designer's empty place for the store name (none: the name) */ namePlace?: React.ReactNode; onPage: (id: number) => void; /* a page's own address (?page=), so its link opens in a new tab or is copied (pages test #9, #22) */ pageHref?: (id: number) => string | undefined; onSection: (id: string) => void; /* a link that names a category of the store leads to its page (the menu's rule): which category, its address, opening it */ toCategory?: { of: (labels: (string | undefined)[], to?: string) => string | null; href: (name: string) => string | undefined; open: (name: string) => void }; /* a link to a product: its address and click (linkProps) */ toProduct?: (id: number) => { href: string; onClick?: (e: React.MouseEvent) => void; target?: string; rel?: string }; /* the store link "Report this store" is about (none: the link is not shown) */ reportSlug?: string; /* where a link to a category that is gone leads: the products customers see (shopTarget) */ shop: string }) {
  const c = copy[lang];
  const f = config.footer;
  const simple = f.style === "simple";
  /* A text in the page's language only: an empty one shows nothing (sections.tsx inLang) */
  const bi = (v?: { en: string; ar: string }) => inLang(v, lang).trim();
  /* The sizes of the footer's texts, in px */
  const sizeTitle = f.sizes?.title ?? 14;
  const sizeText = f.sizes?.text ?? 14;
  const sizeName = footerNameSize(config, f.style);
  /* A title of a column: the merchant's word, or the default one */
  const word = (k: "pages" | "contact" | "follow" | "licenses") => bi(f.labels?.[k]) || c[k];
  /* The colors drawn (footerColors, the same the designer shows): the text reads on the background whatever the merchant picks.
     It is also the footer's `color`, so dimmed lines follow it; they stay readable (footerDim). */
  const fc = footerColors(config, data.color);
  const dim = (pct: number) => footerDim(fc, pct);
  const ownVars = {
    "--sf-text": fc.text,
    /* a sweeping button fills with the text color and takes the ground's for its words (theme.fx sweep) */
    ...(config.theme.fx?.includes("sweep") && /^#[0-9a-f]{6}$/i.test(fc.bg) ? { "--sf-bg": fc.bg } : {}),
    "--sf-title": fc.title,
    "--sf-primary": fc.primary,
    "--sf-accent": fc.primary,
    "--sf-on": fc.onPrimary,
    color: fc.text,
    ...(fc.shadow ? { textShadow: fc.dark ? "0 1px 2px rgba(0,0,0,.55)" : "0 1px 2px rgba(255,255,255,.7)" } : {}),
  } as React.CSSProperties;
  /* In the designer a click on a text opens its field in the side panel */
  const edit = (field?: string) => (design ? (e: React.MouseEvent) => { e.stopPropagation(); design.select(field === "name" ? "identity" : "footer", field === "name" ? undefined : field); } : undefined);
  const hot = design ? "cursor-pointer rounded-md outline-2 outline-offset-4 outline-transparent transition hover:outline-dashed hover:outline-primary" : "";
  /* the same, for pieces with corners of their own (icons, the badge) */
  const hotShape = hot.replace("rounded-md ", "");
  const newTab = <span className="sr-only"> ({c.newTab})</span>;

  /* The links: a page that is gone is left out for visitors (the designer shows it struck through) */
  const pageIds = data.pages.map((p) => p.id);
  const sectionIds = [...config.sections.map((s) => s.id), "footer"];
  type Item = { key: string; title: string; to: Resolved; cat?: string | null };
  const items = (list: { id: string; label: { en: string; ar: string }; link: string; visible: boolean }[] | undefined): Item[] =>
    (list ?? [])
      /* for customers, never a link to a part of the page they don't see (it would do nothing): the header's and the side
         menu's one rule (partShows), so one whose words name a category still goes to its page. The designer keeps it,
         and its link list says so. */
      .filter((x) => x.visible && bi(x.label) && !linkGoneIn(x.link, data, config.sections) && (design || !partShows || partShows(x.link, [x.label.en, x.label.ar])))
      .map((x) => ({ key: x.id, title: bi(x.label), to: resolveLink(x.link, { pages: pageIds, sections: sectionIds }), cat: toCategory?.of([x.label.en, x.label.ar], x.link) }))
      .filter((x) => design || x.to?.kind !== "dead");
  /* The pages column: the pages of the store, then the merchant's own links. Its switch hides all of it. */
  const pageItems: Item[] = f.showLinks ? [...data.links.map((l) => ({ key: `p${l.id}`, title: l.title, to: { kind: "page", id: l.id } as Resolved })), ...items(f.tabs)] : [];
  const aProps = (to: Resolved, cat?: string | null): React.AnchorHTMLAttributes<HTMLAnchorElement> | null => {
    if (!to || to.kind === "dead") return null;
    if (design) return { href: "#", onClick: (e) => e.preventDefault() };
    if (cat && toCategory) {
      const href = toCategory.href(cat);
      return { href: href ?? "#", onClick: (e) => { if (href && (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0)) return; e.preventDefault(); toCategory.open(cat); } };
    }
    if (to.kind === "page") {
      /* its own address (a new tab or a copied link opens the page); a plain click opens it in place */
      const href = pageHref?.(to.id);
      return { href: href ?? "#", onClick: (e) => { if (href && (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0)) return; e.preventDefault(); onPage(to.id); } };
    }
    if (to.kind === "product") return toProduct ? toProduct(to.id) : null;
    if (to.kind === "section") return { href: `#${to.id}`, onClick: (e) => { e.preventDefault(); onSection(to.id); } };
    /* a category the store no longer has (renamed or removed): all the products */
    if (to.kind === "cat") {
      const sh = shop;
      return { href: sh ? `#${sh}` : "#", onClick: (e) => { e.preventDefault(); if (sh) onSection(sh); } };
    }
    return to.blank ? { href: to.href, target: "_blank", rel: "noreferrer" } : { href: to.href };
  };

  const networks: Network[] = ["instagram", "facebook", "x", "youtube", "snapchat", "tiktok"];
  const socials = networks.flatMap((key, i) => {
    const to = resolveLink(f.social[key] ?? "", { social: key });
    return to?.kind === "url" ? [{ key, href: to.href, blank: to.blank, icon: icons.social[i] }] : [];
  });
  type Line = { key: string; icon: React.ReactNode; text: string; /* an address with no spaces: too long for its column, it goes on after its @ or a dot (Address) */ breaks?: boolean; ltr: boolean; href: string; blank?: boolean };
  /* a Jordan number calls +962 and the number without its 0 (a "+962 079…" would call nowhere) */
  const tel = jordanNumber(data.phone) ? ({ kind: "url", href: `tel:+962${jordanNumber(data.phone)}`, blank: false } as const) : resolveLink(data.phone);
  const mail = resolveLink(f.email);
  /* the design's own WhatsApp, or the one given in setup */
  const whatsapp = f.whatsapp?.trim() || data.whatsapp;
  const address = bi(f.address);
  const contactLines: Line[] = ([
    data.phone && { key: "phone", icon: icons.phone, text: data.phone, ltr: true, href: tel?.kind === "url" && tel.href.startsWith("tel:") ? tel.href : "" },
    whatsapp && { key: "whatsapp", icon: icons.whatsapp, text: whatsapp, ltr: true, href: whatsappHref(whatsapp), blank: true },
    f.telegram?.trim() && { key: "telegram", icon: icons.telegram, text: f.telegram, ltr: true, href: telegramHref(f.telegram), blank: true },
    f.email?.trim() && { key: "email", icon: icons.mail, text: f.email, breaks: true, ltr: true, href: mail?.kind === "url" && mail.href.startsWith("mailto:") ? mail.href : "" },
    address && { key: "address", icon: icons.pin, text: address, ltr: false, href: "" },
  ] as (Line | false | "" | undefined)[]).filter((x): x is Line => !!x);
  /* The about text: the footer's own words when it has some, otherwise the store's description (Store identity) */
  const aboutText = (f.about == null ? "" : bi(f.about)) || data.description;

  /* His licenses: the first (certificate) and the others he added (moreCertificates, up to MAX_LICENSES in all), each its
     own badge; one with nothing in it is not shown */
  const certs = [f.certificate, ...(f.moreCertificates ?? [])].flatMap((cert) => {
    const number = cert?.number?.trim() ?? "";
    const other = cert?.kind === "other" ? cert.label?.trim() ?? "" : "";
    if (!cert || !(number || cert.logo || other)) return [];
    /* The words of the badge show with a number or a name of his own; a logo alone is named for screen readers */
    const text = number || other ? other || c.certificate[cert.kind] || c.certificate.commercial : "";
    const link = resolveLink(cert.url);
    return [{ number, other, text, logo: cert.logo, url: link?.kind === "url" ? link : null }];
  });
  const hasCertificate = certs.length > 0;

  /* The links of each link column. A page is listed once in the whole footer: the first column (in his order) that shows it keeps
     it, and the others leave it out. A theme's link column can lead to his page (Founders' «Exchanges» goes to his return policy,
     see mergeFooter in themes.ts) while his pages column lists all his pages, so his Returns page showed twice. Done here, when
     the footer is drawn, so stores saved before this are right too. A hidden column (or the pages column with its switch off,
     whose list is then empty) keeps nothing, so the page still shows where the customer can see it. */
  const listed = new Set<number>();
  const firstTime = (x: Item) => {
    /* a link that opens a category goes there, not to the page */
    if (x.to?.kind !== "page" || (x.cat && toCategory)) return true;
    if (listed.has(x.to.id)) return false;
    listed.add(x.to.id);
    return true;
  };
  const colItems = new Map<string, Item[]>();
  for (const col of footerColumns(f)) {
    if (col.visible === false || (col.kind !== "pages" && col.kind !== "custom")) continue;
    colItems.set(col.id, (col.kind === "pages" ? pageItems : items(col.links)).filter(firstTime));
  }
  const linksOf = (col: ReturnType<typeof footerColumns>[number]) => colItems.get(col.id) ?? [];
  /* The columns, in the order the merchant chose. Visitors only see a column with something in it; the designer also shows empty ones. */
  const isOn = (col: ReturnType<typeof footerColumns>[number]) => {
    if (col.visible === false) return false;
    if (col.kind === "about") return !!(f.showLogo || aboutText);
    if (col.kind === "pages") return f.showLinks && (linksOf(col).length > 0 || !!design);
    if (col.kind === "contact") return f.showContact && (contactLines.length > 0 || !!design);
    if (col.kind === "social") return f.showSocial && (socials.length > 0 || !!design);
    if (col.kind === "licenses") return hasCertificate;
    return linksOf(col).length > 0 || !!design;
  };
  /* the designer's settings of a column that does not show (hidden, or nothing in it yet) are open: it gets a dashed place */
  const spots = useSpots();
  const spotted = (col: ReturnType<typeof footerColumns>[number]) => !!design && spots.some((s) => s.key === `footer:${col.kind}`);
  const shown = footerColumns(f).filter((col) => isOn(col) || spotted(col));

  /* The parts both styles share */
  /* a long title breaks between words; inside a word only when one word alone is wider than the column */
  const heading = (text: string) => text && <h2 className={`${simple ? "mb-2" : "mb-3"} font-extrabold [overflow-wrap:break-word] [word-break:normal]`} style={{ fontSize: sizeTitle, color: "var(--sf-title)" }}><bdi>{text}</bdi></h2>;
  const brand = f.showLogo && (
    <div onClick={edit("name")} className={`inline-flex min-w-0 max-w-full items-center gap-2.5 font-extrabold ${hot}`} style={{ fontFamily: config.identity.nameFont ? heroTitleFamily(config.identity.nameFont) : "var(--sf-heading)", fontSize: sizeName, color: fc.name || undefined }}>
      {config.identity.showLogo && <LogoMark logo={logo} name={data.name} tile />}
      <span className="min-w-0">{namePlace ?? <bdi>{data.name}</bdi>}</span>
    </div>
  );
  const textSize = simple ? undefined : sizeText;
  const linkList = (label: string, list: Item[]) => (
    <nav aria-label={label || c.pages}>
      <ul className={simple ? "flex flex-wrap items-center gap-x-6 gap-y-2 font-medium" : "space-y-2"} style={{ color: dim(simple ? 75 : 70), fontSize: textSize }}>
        {/* an empty column: customers never see it; the designer says so and where to fill it */}
        {design && list.length === 0 && <li className="rounded-md border border-dashed border-current px-2 py-1 text-xs opacity-60">{lang === "ar" ? "لا روابط هنا بعد، فلا يراه العملاء. أضف روابطه من إعدادات التذييل" : "No links here yet, so customers don't see it. Add links in the footer settings"}</li>}
        {list.map((l) => {
          const p = aProps(l.to, l.cat);
          return (
            <li key={l.key}>
              {p ? (
                <a {...p} className="transition hover:text-[var(--sf-primary)]"><bdi>{l.title}</bdi>{p.target && newTab}</a>
              ) : l.to?.kind === "dead" ? (
                <span className="line-through opacity-50" title={c.missingPage}><bdi>{l.title}</bdi></span>
              ) : (
                <span><bdi>{l.title}</bdi></span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
  const contactList = (
    <ul className={simple ? "space-y-2.5" : "space-y-2"} style={{ color: dim(simple ? 75 : 70), fontSize: textSize }}>
      {design && contactLines.length === 0 && <li className="rounded-md border border-dashed border-current px-2 py-1 text-xs opacity-60">{lang === "ar" ? "لا بيانات تواصل بعد، فلا يراه العملاء" : "No contact details yet, so customers don't see it"}</li>}
      {contactLines.map((x) => {
        const body = (
          <>
            <span className="shrink-0">{x.icon}</span>
            <span dir={x.ltr ? "ltr" : undefined} className="min-w-0">{x.breaks ? <Address text={x.text} /> : x.ltr ? x.text : <bdi>{x.text}</bdi>}</span>
          </>
        );
        return (
          <li key={x.key} data-spot={`footer:${x.key}`} onClick={edit(x.key)} className={`flex min-w-0 items-center gap-2 ${hot}`}>
            {x.href && !design ? (
              <a href={x.href} {...(x.blank ? { target: "_blank", rel: "noreferrer" } : {})} className="flex min-w-0 items-center gap-2 transition hover:text-[var(--sf-primary)]">{body}{x.blank && newTab}</a>
            ) : body}
          </li>
        );
      })}
    </ul>
  );
  const chip = simple
    ? "grid h-9 w-9 place-items-center rounded-full border-2 border-[var(--sf-text)] text-[var(--sf-text)]"
    : `grid h-10 w-10 place-items-center rounded-full text-[var(--sf-primary)] ring-1 ${fc.dark ? "bg-white/10 ring-white/15" : "bg-white ring-black/[0.08]"}`;
  const socialList =
    socials.length === 0 ? (
      /* no accounts yet: the networks, dimmed, in the designer only */
      <ul aria-hidden className="flex flex-wrap gap-2 opacity-40">
        {icons.social.map((icon, k) => <li key={k} onClick={edit(`social-${networks[k]}`)} className={`${chip} ${hotShape}`}>{icon}</li>)}
      </ul>
    ) : (
      <ul className="flex flex-wrap gap-2">
        {socials.map((x) => (
          <li key={x.key}>
            <a href={x.href} {...(x.blank ? { target: "_blank", rel: "noreferrer" } : {})} aria-label={x.blank ? `${c.networks[x.key]} (${c.newTab})` : c.networks[x.key]} onClick={design ? (e) => { e.preventDefault(); edit(`social-${x.key}`)?.(e); } : undefined} className={`${chip} ${hotShape} transition hover:-translate-y-0.5`}>
              {x.icon}
            </a>
          </li>
        ))}
      </ul>
    );
  const certBody = (cert: (typeof certs)[number]) => (
    <>
      {cert.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cert.logo} alt={cert.text ? "" : cert.other || c.licenses} className={simple ? "h-8 w-auto max-w-[5rem] object-contain" : "h-9 w-auto max-w-[5.5rem] object-contain"} />
      ) : (
        <span className="shrink-0 text-[var(--sf-primary)]">{icons.shield}</span>
      )}
      {cert.text && (
        <span className="min-w-[7rem] flex-1">
          {cert.text}
          {cert.number && <> <span dir="ltr">{cert.number}</span></>}
        </span>
      )}
    </>
  );
  /* the badge's words follow «النصوص والروابط» / "Texts and links" (a little smaller, as at the first size: 12 px at 14); in a
     narrow column they go under the logo instead of being squeezed into a thin strip beside it */
  const certCls = simple ? "flex max-w-full flex-wrap items-center gap-2 font-semibold" : `inline-flex max-w-full flex-wrap items-center gap-3 rounded-2xl px-3.5 py-2.5 font-semibold ring-1 ${fc.dark ? "bg-white/10 ring-white/15" : "bg-white ring-black/[0.08]"}`;
  const certSize = { fontSize: Math.round((sizeText * 6) / 7) };
  const certBadge = (cert: (typeof certs)[number], i: number) => cert.url ? (
    <a key={i} href={cert.url.href} {...(cert.url.blank ? { target: "_blank", rel: "noreferrer" } : {})} onClick={design ? (e) => { e.preventDefault(); edit("licenses")?.(e); } : undefined} className={`${certCls} ${hotShape} transition hover:-translate-y-0.5`} style={simple ? { ...certSize, color: dim(75) } : certSize}>{certBody(cert)}{cert.url.blank && newTab}</a>
  ) : (
    <div key={i} onClick={edit("licenses")} className={`${certCls} ${hotShape}`} style={simple ? { ...certSize, color: dim(75) } : certSize}>{certBody(cert)}</div>
  );

  /* One column: its title and its content */
  const column = (col: (typeof shown)[number]) => {
    const cls = "min-w-0 [overflow-wrap:anywhere]";
    /* each column says which part of the designer's footer settings fills it (see spotSignal) */
    const spot = `footer:${col.kind}`;
    if (!isOn(col)) {
      const hw = holeWords[lang];
      const title = col.kind === "about" ? "" : col.kind === "pages" ? word("pages") : col.kind === "contact" ? word("contact") : col.kind === "social" ? word("follow") : col.kind === "licenses" ? word("licenses") : bi(col.title);
      return (
        <div key={col.id} className={cls}>
          {heading(title)}
          <SpotHole spot={spot} text={col.visible === false ? hw.column : col.kind === "licenses" ? hw.license : col.kind === "about" ? hw.about : hw.column} />
        </div>
      );
    }
    if (col.kind === "about")
      return (
        <div key={col.id} data-spot={spot} className={`${cls} ${simple ? "max-w-xs" : ""}`} style={!simple && !compact ? { gridColumn: "span 2" } : undefined}>
          {brand}
          {aboutText && <p data-spot="footer:about" onClick={edit("about")} className={`${simple ? "mt-2" : "mt-3 max-w-sm"} block whitespace-pre-line leading-relaxed ${hot}`} style={{ color: dim(simple ? 70 : 65), fontSize: textSize }}><bdi>{aboutText}</bdi></p>}
          {!aboutText && design && spots.some((s) => s.key === "footer:about") && <SpotHole spot="footer:about" text={holeWords[lang].about} className="mt-3" />}
        </div>
      );
    if (col.kind === "pages" || col.kind === "custom") {
      const title = col.kind === "pages" ? word("pages") : bi(col.title);
      return (
        <div key={col.id} data-spot={spot} className={cls}>
          {heading(title)}
          {linkList(title, linksOf(col))}
        </div>
      );
    }
    if (col.kind === "contact")
      return (
        <div key={col.id} data-spot={spot} className={cls}>
          {heading(word("contact"))}
          {contactList}
        </div>
      );
    if (col.kind === "social")
      return (
        <div key={col.id} data-spot={spot} className={cls}>
          {heading(word("follow"))}
          {socialList}
        </div>
      );
    return (
      <div key={col.id} data-spot={spot} onClick={edit("licenses")} className={cls}>
        {heading(word("licenses"))}
        {certs.length > 1 ? <div className="flex flex-col items-start gap-2">{certs.map(certBadge)}</div> : certs.map(certBadge)}
      </div>
    );
  };

  const ring = design && <span aria-hidden className={`pointer-events-none absolute inset-1 rounded-xl ring-2 ring-primary transition ${design.selected === "footer" ? "opacity-100" : "opacity-0 group-hover/sel:opacity-100"}`} />;
  /* The copyright line and "Made with Bastah" are fixed. The merchant can neither change nor remove them, nor the
     "Report this store" link beside it (ReportStore.tsx) that customers of a live store get. */
  const bottom = (
    <div className={`flex flex-wrap items-center justify-between gap-2 border-t text-xs ${simple ? "border-sf-text/10" : fc.dark ? "border-white/10" : "border-black/[0.06]"} ${compact ? "px-4 py-4" : "px-8 py-5"}`} style={{ color: dim(55) }}>
      <span>© {new Date().getFullYear()} <bdi>{data.name}</bdi>. {c.rights}</span>
      {(pays.length > 0 || langSwitch) && (
        <span className="flex flex-wrap items-center gap-2">
          {/* the marks of the ways to pay the store takes now, each named for screen readers (CliQ's logo says its name) */}
          {pays.length > 0 && (
            <ul className="flex flex-wrap items-center gap-1.5" aria-label={lang === "ar" ? "طرق الدفع" : "Ways to pay"}>
              {pays.map((k) => (
                <li key={k} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white px-2 text-[11px] font-semibold text-[#1f0433] ring-1 ring-black/[0.08]">
                  <PaymentMethodIcon method={k === "cash" ? "cod" : k} size={18} />
                  {k === "cliq" ? <span className="sr-only">{payWords[lang].cliq}</span> : <span>{payWords[lang][k]}</span>}
                </li>
              ))}
            </ul>
          )}
          {langSwitch}
        </span>
      )}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>{c.made}</span>
        {reportSlug && <ReportStore slug={reportSlug} lang={lang} />}
      </span>
    </div>
  );

  /* The simple footer: the columns in one row that wraps, then the copyright line */
  if (simple)
    return (
      <footer data-sf="footer" onClick={() => design?.select("footer")} className={`group/sel relative ${config.theme.hairlines ? "mt-24 border-t border-[color-mix(in_srgb,var(--sf-primary)_60%,transparent)]" : "mt-6"} ${design ? "cursor-pointer" : ""}`} data-sf-name={config.theme.fx?.includes("nada") ? data.name.trim() : undefined} style={{ ...(config.theme.fx?.includes("nada") ? ({ "--sf-namelen": Math.max(4, data.name.trim().length) } as React.CSSProperties) : {}), background: fc.autoBg ? "transparent" : fc.bg, ...ownVars, paddingInline: COLUMN_PAD }}>
        {signup && <div onClick={(e) => design && e.stopPropagation()} className="border-b" style={{ borderColor: "color-mix(in srgb, currentColor 12%, transparent)" }}>{signup}</div>}
        <div className={`flex flex-wrap items-start justify-between gap-x-10 gap-y-5 ${compact ? "px-4 py-6" : "px-8 py-8"}`} style={{ fontSize: sizeText }}>
          {shown.map(column)}
        </div>
        {ring}
        {bottom}
      </footer>
    );
  /* The full footer: columns that wrap onto more rows (the about column twice as wide), one under the other on a phone */
  return (
    <footer data-sf="footer" onClick={() => design?.select("footer")} className={`group/sel relative mt-6 ${config.theme.hairlines ? "border-t border-[color-mix(in_srgb,var(--sf-primary)_60%,transparent)]" : ""} ${design ? "cursor-pointer" : ""}`} data-sf-name={config.theme.fx?.includes("nada") ? data.name.trim() : undefined} style={{ ...(config.theme.fx?.includes("nada") ? ({ "--sf-namelen": Math.max(4, data.name.trim().length) } as React.CSSProperties) : {}), background: fc.bg, ...ownVars, paddingInline: COLUMN_PAD }}>
      {signup && <div onClick={(e) => design && e.stopPropagation()} className="border-b" style={{ borderColor: "color-mix(in srgb, currentColor 12%, transparent)" }}>{signup}</div>}
      <div data-sf-footcols="" className={`grid gap-8 ${compact ? "grid-cols-1 px-4 py-9" : "px-8 py-12"}`} style={compact ? undefined : { gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
        {shown.map(column)}
      </div>
      {ring}
      {bottom}
    </footer>
  );
}

/* the tab's title on the public store (pageTitle.ts keeps it when Next puts its own <title> back) */
/** The store's own "page not found", in Bastah's "not found" look (components/StoreNotice.tsx: the 404 whose 0 is a
    magnifying glass, and the raised key) drawn in the store's own colours (.nf-store, storeMissing.css; owner, 20 Dec
    2026): the merchant's words (the designer's "Page not found" page) or the store's, and the key back to the store */
function NotFoundView({ lang, compact, config, onBack }: { lang: "en" | "ar"; compact: boolean; config: StorefrontConfig; onBack: () => void }) {
  const own = (k: "notFound" | "notFoundText" | "back") => config.texts[k]?.[lang]?.trim() ?? "";
  return (
    <section data-not-found className={`nf-store grid place-items-center text-center ${compact ? "min-h-[420px] px-4 py-12" : "min-h-[560px] px-8 py-16"}`}>
      <div className="nf max-w-xl">
        <StoreMissingArt />
        <h1 className={`mt-2 font-extrabold leading-tight text-[var(--sf-title)] [overflow-wrap:anywhere] ${compact ? "text-3xl" : "text-4xl"}`} style={{ fontFamily: "var(--sf-heading)" }}>
          {own("notFound") || pageWords[lang].notFound}
        </h1>
        <p className="mt-4 text-base leading-relaxed text-sf-text/75 [overflow-wrap:anywhere]">
          {own("notFoundText") || pageWords[lang].notFoundText}
        </p>
        <button type="button" onClick={onBack} className="nf-key">
          <span className="nf-key-face">
            <span className="nf-key-label">{own("back") || pageWords[lang].back}</span>
            <span className="nf-key-arrow"><KeyArrow /></span>
          </span>
        </button>
      </div>
    </section>
  );
}

function StoreTabTitle({ title }: { title: string }) {
  usePageTitle(title);
  return null;
}

/* «زر العودة للأعلى» / "Back to top" (footer.backToTop): a round arrow that stays at the bottom corner on the end side
   while the page scrolls (sticky at the very end of the store, so it takes no room), shown once the shopper has scrolled
   down a screen; in the designer it always shows where it will be, and pressing it does nothing there */
function BackToTop({ lang, design }: { lang: "ar" | "en"; design: boolean }) {
  const [down, setDown] = useState(false);
  useEffect(() => {
    if (design) return;
    const on = () => setDown(window.scrollY > 600);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [design]);
  const label = lang === "ar" ? "العودة إلى الأعلى" : "Back to top";
  return (
    <div className="pointer-events-none sticky bottom-0 z-40 h-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (!design) window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        }}
        aria-label={label}
        title={label}
        tabIndex={design || down ? 0 : -1}
        aria-hidden={!design && !down}
        className={`absolute bottom-4 end-4 grid h-11 w-11 place-items-center rounded-full border border-black/10 bg-[var(--sf-bg)] text-[var(--sf-text)] shadow-lg transition-opacity hover:opacity-90 ${design || down ? "pointer-events-auto opacity-100" : "opacity-0"}`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M6 11l6-6 6 6" /></svg>
      </button>
    </div>
  );
}
