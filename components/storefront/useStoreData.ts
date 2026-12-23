"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Lang } from "../content";
import { accountPhone, defaultStoreName, loadSetup } from "../setup";
import { load as loadPages, pagesScope, starterPages } from "../InfoPages";
import { publicSettings, usePublicSettings } from "../platformPublic";
import { legalOf, pagesForShow, starterLegalPages, type LegalPage, type PublicSettings } from "../diwan/platformSettings";
import { richEmpty, type RichBi, type RichDoc } from "../richDoc";
import { salesRanks, type PublicStoreOpen } from "../publicStore";
import { useVisitorStore } from "./visitorStore";
import { pageOpensIn } from "./pageLanguage";
import { useProofs } from "../proofStatus";
import type { ReturnDays } from "../returnsPromise";
import { useReturnDays } from "../storeReturnsNow";
import type { SectionConfig } from "./config";
import { checkoutShipMode, COLOUR_MAX, isUnlimited, money, productColours, productId, productShips, productSizes, salePrice, sellableStock, withColourTotals, type ColourStock, type OwnSpeed, type Payment, type SizeStock } from "../safeOrder";
import { cleanLine, cleanLines, safeStoredImage } from "../safe";
import { noPhotoHue, WARM_HUE } from "./NoPhoto";
import { cleanProductWords, PRODUCT_MAX, productCategories } from "../records";
import { lineNames, mainWordsOnly, productInLang } from "../productWords";
import { myOnlyLang } from "./storeLanguageNow";
import { shownMobile } from "../phone";
import { cleanCategoryList, storeCategories, withCategoryNames, withOtherCategory, type CategoryItem } from "./categories";
import { cleanRatings, type ShownRating } from "./ratingRules";
import { staffStorePage } from "../staffStore";

/* What the storefront shows comes from what the merchant has saved in this browser,
   so a product added in the dashboard appears in the store by itself. A new store has
   no products and starts empty. Only the designer can switch on sample products, as a
   preview that is never saved. */

/** One colour of a product in the store: its stock as the stock reads it, and its own pictures (none: the product's) */
export type StoreColour = ColourStock & { images?: string[] };

export type StoreProduct = {
  id: number;
  /* in the language shown (components/productWords.ts productInLang) */
  name: string;
  /* its main name, when the other language's is shown in its place: what an order keeps; and the other language's name
     (a search finds the product by either) */
  mainName?: string;
  nameAr?: string;
  nameEn?: string;
  /* the first of its categories (the label on its card) */
  category: string;
  /* every category it is in, when it is in more than one (the menu lists it under each, its page names them all) */
  categories?: string[];
  /* its categories as saved, where the store names them otherwise (his list's name in this language: categories.ts
     withCategoryNames): what has to match the saved names (the cart's discounts by category) reads these */
  catsSaved?: string[];
  price: number | null;
  sale: number | null;
  featured: boolean;
  /* What can be sold: an unlimited product gets UNLIMITED_STOCK, so it is never sold out or "only a few left" */
  quantity: number;
  unlimited?: boolean;
  /* Not delivered to an address (a digital product, a service, or "Needs shipping" off: safeOrder productShips): a cart of
     only such products has no delivery fee and asks no city or address */
  noShip?: boolean;
  /* Clothing and shoes: each size and how many of it (the customer picks one before adding it to the cart) */
  sizes?: SizeStock[];
  /* Clothing and shoes: a picture of the size chart, opened from the product page */
  sizeChart?: string;
  /* Its colours (safeOrder productColours): the customer picks one, and its stock (of each size) is that colour's; a
     colour with its own pictures shows them on the product page (and on its card when its dot is pressed) */
  colours?: StoreColour[];
  /* Sample products get a color so their picture is not a gray box */
  hue?: number;
  /* A picture of the product (the platform tour uses real files in /public/demo) */
  image?: string;
  /* Every picture of the product, the main one first (the product page shows them all); only there when it has more than one */
  images?: string[];
  /* The notes line under the name ("rose · musk · incense") and a short label on the picture ("New") */
  notes?: string;
  badge?: string;
  /* The longer text the merchant wrote about it and its brand, shown on its own page */
  description?: string;
  brand?: string;
  /* The part of the picture that must stay visible when it is cropped (percent from the left and from the top) */
  focus?: { x: number; y: number; zoom?: number };
  /* «الأكثر مبيعًا» (decision #24): its place in the store's online sales, 1 = sold the most (none: not sold online yet, or
     Diwan's switch off). Only the place, never how many sold (components/publicStore.ts salesRanks). */
  rank?: number;
};

export type StoreData = {
  name: string;
  description: string;
  color: string;
  phone: string;
  /* The WhatsApp number from setup ("+962 7…" or ""): the footer uses it while the design has no WhatsApp of its own */
  whatsapp: string;
  slug: string;
  logo: string;
  products: StoreProduct[];
  categories: string[];
  /* his categories list (the Products page), so a category a link or a block names in the other language is still found
     (categories.ts sameCategory); none with sample products */
  catList?: CategoryItem[];
  links: { id: number; title: string }[];
  /* Every published page of the store, with its text: buttons can lead to any of them, and the footer shows the ones that asked to be there */
  /* rich: the page's formatted text in this language (richDoc.ts), shown instead of the plain content when there */
  /* address: its readable address in the store's links (pageAddress.ts), when it has one */
  /* legal: which of Bastah's three policies it is (returns, terms, privacy: platformSettings.ts legalOf), for the links
     the checkout and the thank-you show and the returns promise (sections.tsx sellsOf) */
  pages: { id: number; title: string; content: string; rich?: RichDoc; sections: SectionConfig[]; address?: string; legal?: LegalPage; /* its old addresses, which still open it (pageAddress.ts) */ was?: string[] }[];
  /* `blank`: a published page with nothing to show in this language (pageShows), or `untitled`: with no title in it
     (pageLanguage.ts pageOpensIn): customers have no link to it */
  hiddenPages?: (StoreData["pages"][number] & { blank?: true; untitled?: true })[];
  /* The merchant lets customers collect orders themselves (set on the delivery page) */
  pickup: boolean;
  /* With his own courier: his delivery fee per order (0 is free, his choice), or "ask" when he never set one (the
     checkout then says the store confirms the fee, never "Free"). null with Bastah Ship or no choice yet: the checkout
     charges Bastah Ship's price from Diwan */
  ownFee: number | "ask" | null;
  /* With his own courier: the cities he delivers to as saved (safeOrder deliveryCities reads them; none saved: all) */
  ownCities?: string[];
  /* How he delivers: his own courier, Bastah Ship, or null when he has not chosen yet (then home delivery is not
     offered at checkout: safeOrder storeDelivery) */
  shipMode: "own" | "seen" | null;
  /* The speeds his free delivery covers as saved (left out: Diwan's default; safeOrder freeKeys) */
  freeSpeeds?: string[];
  /* With his own courier: his own delivery options as saved (safeOrder ownSpeeds; none: his one fee) */
  ownOptions?: OwnSpeed[];
  /* The ways to pay he chose (safeOrder orderPays); left out: an older store, every way Bastah has on */
  pays?: Payment[];
  /* The public store: its customers' ratings they allowed on its page (ratingRules.ts). Left out in his own preview, which
     asks the server for them itself (ratings.ts useShownRatings) */
  ratings?: ShownRating[];
  /* The days it takes returns for, null when its customers can't ask, left out while not known (returnsPromise.ts) */
  returnDays?: ReturnDays;
  isDemo: boolean;
};

type Bi = { en: string; ar: string };
/* a page as the store reads it (InfoPages.tsx InfoPage, or what the server sent a visitor) */
type ShowPage = { id: number; type: number; created: number; published: boolean; footer: boolean; title: Bi; content: Bi; rich?: RichBi; legal?: unknown; auto?: unknown; sections?: SectionConfig[]; address?: string; was?: string[] };

const demo: { name: Bi; category: Bi; price: number; sale: number | null; featured: boolean; hue: number; qty?: number }[] = [
  { name: { en: "Everyday backpack", ar: "حقيبة ظهر يومية" }, category: { en: "Bags", ar: "حقائب" }, price: 34, sale: null, featured: true, hue: WARM_HUE.orange },
  { name: { en: "Steel water bottle", ar: "قارورة ماء معدنية" }, category: { en: "Home", ar: "المنزل" }, price: 11, sale: 8.5, featured: false, hue: WARM_HUE.espresso },
  { name: { en: "Utility jacket", ar: "جاكيت عملي" }, category: { en: "Clothing", ar: "ملابس" }, price: 62, sale: null, featured: true, hue: WARM_HUE.peach },
  { name: { en: "Canvas cap", ar: "كاب قماشي" }, category: { en: "Clothing", ar: "ملابس" }, price: 14, sale: 10, featured: false, hue: WARM_HUE.cream },
  { name: { en: "Ceramic mug set", ar: "طقم أكواب خزفية" }, category: { en: "Home", ar: "المنزل" }, price: 27, sale: null, featured: true, hue: WARM_HUE.terracotta },
  { name: { en: "Leather wallet", ar: "محفظة جلدية" }, category: { en: "Bags", ar: "حقائب" }, price: 39, sale: 31, featured: false, hue: WARM_HUE.caramel },
  { name: { en: "Wireless earbuds", ar: "سماعات لاسلكية" }, category: { en: "Electronics", ar: "إلكترونيات" }, price: 58, sale: null, featured: true, hue: WARM_HUE.orange },
  { name: { en: "Scented candle", ar: "شمعة عطرية" }, category: { en: "Home", ar: "المنزل" }, price: 16, sale: 12, featured: false, hue: WARM_HUE.cream, qty: 0 },
  /* more, so every products block can be seen at the most it can hold (12 in the grid, 8 featured, 8 on sale) */
  { name: { en: "Cotton tote bag", ar: "حقيبة قماش قطنية" }, category: { en: "Bags", ar: "حقائب" }, price: 12, sale: 9, featured: true, hue: WARM_HUE.peach },
  { name: { en: "Desk lamp", ar: "مصباح مكتب" }, category: { en: "Home", ar: "المنزل" }, price: 29, sale: 24, featured: true, hue: WARM_HUE.espresso },
  { name: { en: "Wool scarf", ar: "وشاح صوف" }, category: { en: "Clothing", ar: "ملابس" }, price: 21, sale: 17, featured: true, hue: WARM_HUE.terracotta },
  { name: { en: "Phone stand", ar: "حامل هاتف" }, category: { en: "Electronics", ar: "إلكترونيات" }, price: 9, sale: null, featured: true, hue: WARM_HUE.caramel },
  { name: { en: "Notebook set", ar: "طقم دفاتر" }, category: { en: "Stationery", ar: "قرطاسية" }, price: 8, sale: 6, featured: false, hue: WARM_HUE.orange },
  { name: { en: "Glass vase", ar: "مزهرية زجاجية" }, category: { en: "Home", ar: "المنزل" }, price: 19, sale: null, featured: false, hue: WARM_HUE.peach },
  { name: { en: "Running socks", ar: "جوارب رياضية" }, category: { en: "Clothing", ar: "ملابس" }, price: 6, sale: 4.5, featured: false, hue: WARM_HUE.cream },
  { name: { en: "Portable charger", ar: "شاحن متنقل" }, category: { en: "Electronics", ar: "إلكترونيات" }, price: 25, sale: 20, featured: false, hue: WARM_HUE.espresso },
];

/** Whether a page has something to show in the language shown: its title, its text, or a block customers see there.
    The one rule for every way to a page (the footer, the header's links, buttons, tiles, the side menu, the checkout's
    terms link): the store's page list (StoreData.pages) holds only these, so no link anywhere opens a blank page; a link
    to one left out leads to the products instead (StorefrontTheme openPage). A policy Bastah writes for him (`auto`)
    already carries the other language's words where Bastah wrote only one (build). `blockShows`: whether a block of the
    page shows anything to customers (StorefrontTheme passes the parts' own check, emptyForCustomers); left out, any block
    that is on counts. */
export function pageShows(pg: StoreData["pages"][number], blockShows: (s: SectionConfig) => boolean = (s) => s.visible): boolean {
  return !!pg.title.trim() || !!pg.content.trim() || !richEmpty(pg.rich) || pg.sections.some(blockShows);
}

/** The sample products the designer can show (a preview only: never saved, never in the store) */
export function sampleProducts(lang: Lang): StoreProduct[] {
  return withOtherCategory(demo.map((d, i) => ({ id: -(i + 1), name: d.name[lang], category: d.category[lang], price: d.price, sale: d.sale, featured: d.featured, quantity: d.qty ?? 10, hue: d.hue })), lang);
}

/** A saved list of records; anything else saved under the key gives an empty list */
function savedList(key: string): Record<string, unknown>[] {
  const v = read<unknown>(key);
  return Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : [];
}

function read<T>(key: string): T | null {
  /* Bastah's own design (the starter template, a Diwan theme): nothing of the merchant signed in here is in it */
  if (staffStorePage()) return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** A product as the dashboard saves it, turned into what the store shows. */
export function toStoreProduct(raw: Record<string, unknown>): StoreProduct {
  /* a product in colours: its stock (and each size's) is all its colours' together, whatever totals were saved */
  const p = withColourTotals(raw);
  /* A price that is not a real amount can't be sold, a sale counts only below the price, and the stock is a whole number */
  const price = money(p.price);
  return {
    id: productId(p.id) ?? NaN,
    /* the words are cleaned like the dashboard and the server clean them (cleanProduct, publicStore.ts): a save sent
       straight to the server could hold a huge name or hidden direction marks */
    name: cleanLine(p.name, PRODUCT_MAX.name),
    ...(typeof p.mainName === "string" ? { mainName: cleanLine(p.mainName, PRODUCT_MAX.name) } : {}),
    ...lineNames(cleanProductWords(typeof p.mainName === "string" ? { ...p, name: p.mainName } : p)),
    ...(() => {
      const all = productCategories(p);
      return { category: all[0] ?? "", ...(all.length > 1 ? { categories: all } : {}) };
    })(),
    price,
    sale: salePrice(price, p.sale),
    featured: p.featured === true,
    ...(typeof raw.rank === "number" && Number.isSafeInteger(raw.rank) && raw.rank > 0 ? { rank: raw.rank } : {}),
    quantity: sellableStock(p),
    ...(productSizes(p).length ? { sizes: productSizes(p) } : {}),
    ...(productSizes(p).length && safeStoredImage(p.sizeChart) ? { sizeChart: safeStoredImage(p.sizeChart) } : {}),
    ...(() => {
      /* its colours, each with its own pictures when the product has a picture for each colour (never a link to another site) */
      const colours = productColours(p);
      if (!colours.length) return {};
      const raw = Array.isArray(p.colours) ? p.colours : [];
      return {
        colours: colours.map((c): StoreColour => {
          const r = raw.find((y) => !!y && typeof y === "object" && (y as { id?: unknown }).id === c.id) as { images?: unknown } | undefined;
          const images = p.colourPics === true && Array.isArray(r?.images) ? r.images.map((x) => safeStoredImage(x)).filter(Boolean).slice(0, COLOUR_MAX.pictures) : [];
          return images.length ? { ...c, images } : c;
        }),
      };
    })(),
    ...(isUnlimited(p) ? { unlimited: true } : {}),
    ...(productShips(p) ? {} : { noShip: true }),
    /* the color of its placeholder when it has no photo, the same one the dashboard shows */
    hue: noPhotoHue(Number(p.id)),
    /* a picture saved in this browser, never a link to another site (it could track the visitors) */
    image: Array.isArray(p.images) ? safeStoredImage(p.images[0]) || undefined : undefined,
    ...(() => {
      const all = Array.isArray(p.images) ? p.images.map((x) => safeStoredImage(x)).filter(Boolean).slice(0, 8) : [];
      return all.length > 1 ? { images: all } : {};
    })(),
    notes: cleanLine(p.notes, PRODUCT_MAX.notes) || undefined,
    badge: cleanLine(p.badge, PRODUCT_MAX.badge) || undefined,
    ...(cleanLines(p.description, PRODUCT_MAX.description) ? { description: cleanLines(p.description, PRODUCT_MAX.description) } : {}),
    ...(cleanLine(p.brand, PRODUCT_MAX.brand) ? { brand: cleanLine(p.brand, PRODUCT_MAX.brand) } : {}),
    focus: (() => {
      const f = p.focus as { x?: unknown; y?: unknown; zoom?: unknown } | undefined;
      /* the zoom (crop closer) comes along with the point that stays visible */
      return f && typeof f.x === "number" && typeof f.y === "number" ? { x: f.x, y: f.y, ...(typeof f.zoom === "number" && f.zoom > 1 ? { zoom: Math.min(3, f.zoom) } : {}) } : undefined;
    })(),
  };
}

/* The category rules (the "Other" group, matching a name) live in categories.ts, with no React, so the store's page on
   the server reads a category the same way; kept importable from here for the themes and the designer. */
export { categoriesOf, inCategory, matchCategory } from "./categories";

/* `visitor`: the public store (app/[slug]), built from what the server sent instead of this browser's storage. Its
   name and phone then never fall back to the signed-in account's own (that would be the visitor's account).
   `shownIn`: the language his store is shown in, for its pages (their words and which open: pageLanguage.ts), when it is
   not `lang` (the designer's panels, drawn in the dashboard's language: a store in one language is shown in that one;
   StoreShownIn). Exported for its tests. */
export function buildStoreData(lang: Lang, sample: boolean, visitor: PublicStoreOpen | null = null, legal?: PublicSettings["store_legal_templates"], shownIn: Lang = lang, /* his own preview: his return days now (storeReturnsNow.ts) */ ownDays?: ReturnDays): StoreData {
  const returnDays: ReturnDays = visitor ? (visitor.returns ? visitor.returnDays : null) : ownDays;
  const setup = visitor ? visitor.setup : read<{ name?: string; description?: string; descriptionEn?: string; color?: string; phone?: string; whatsapp?: string; slug?: string; logo?: string; pickup?: unknown }>("seen-setup");
  /* Only products with a real id, each id once (a damaged list must not break the store or sell twice) */
  const seen = new Set<number>();
  const list = visitor ? visitor.products.filter((p): p is Record<string, unknown> => !!p && typeof p === "object") : savedList("seen-products");
  /* Diwan's product colours off: his own preview shows no colours either (the public store gets none from the server) */
  const coloursOn = visitor ? true : publicSettings().product_colours?.on !== false;
  /* his own preview: the places in his online sales worked out from his own products, as the server sends visitors them
     (Diwan's «الأكثر مبيعًا» off: none); a visitor's come from the server */
  const ranks = visitor || publicSettings().best_selling?.on === false ? null : salesRanks(list.filter((p) => !p.deletedAt && !p.hidden));
  /* each product's name and description in the language shown; a store in one language: its main words, as saved */
  const oneLang = visitor ? !!visitor.onlyLang : myOnlyLang(publicSettings().store_english?.on !== false) !== null;
  const said = (p: Record<string, unknown>) => (oneLang ? mainWordsOnly(p) : productInLang(p, lang));
  const saved = list.filter((p) => !p.deletedAt && !p.hidden).map((p) => toStoreProduct({ ...said(coloursOn ? p : { ...p, colours: undefined }), ...(visitor ? {} : { rank: ranks?.get(p.id as number) }) })).filter((p) => !Number.isNaN(p.id) && !seen.has(p.id) && !!seen.add(p.id));

  const isDemo = sample;
  /* his categories list (the Products page): its categories show even before a product is in them (none with samples),
     each named in the language shown (its one name when he wrote only one) */
  const catList = isDemo ? [] : readCategoryList(visitor);
  /* a product with no category shows under "Other", in every theme */
  const products: StoreProduct[] = isDemo ? sampleProducts(lang) : withOtherCategory(withCategoryNames(saved, catList, lang), lang);

  /* his pages in the language the store shows them in */
  const pageLang = visitor ? lang : shownIn;
  const other = pageLang === "ar" ? "en" : "ar";
  /* the same list the Info pages dashboard and the designer's page menu show: a store that never saved its pages has the starting ones */
  /* his own preview shows the pages as the store will (the server does the same for visitors): an automated policy with
     Diwan's template, plain text where Diwan switched the formatting off (platformSettings.ts pagesForShow) */
  const own = (): ShowPage[] => {
    const ps = publicSettings();
    return pagesForShow(loadPages() as ShowPage[], ps.store_legal_templates, ps.info_pages, returnDays);
  };
  const everyPage = ((visitor ? visitor.pages ?? (legal ? pagesForShow(starterLegalPages(legal), legal, { ...publicSettings().info_pages, auto: true }, returnDays) : starterPages()) : own()) as ShowPage[]).filter((p) => pagesScope() !== "seen-pages" || p.id < 9100 || p.id >= 9300);
  const allPages = everyPage.filter((p) => p.published);
  /* A page's title and text in the language shown only: his page with no title in this language has no link in the footer,
     and an emptied text shows nothing, never the other language's words (owner, 17 Dec 2026). A policy Bastah writes for
     him (Diwan's templates, `auto`) still shows the other language where Bastah wrote only one. */
  const say = (p: ShowPage, b: Partial<Bi> | undefined) => b?.[pageLang]?.trim() || (p.auto === true ? b?.[other]?.trim() || "" : "");
  const pages = allPages.filter((p) => p.footer && say(p, p.title)).map((p) => ({ id: p.id, title: say(p, p.title) }));
  const pageOf = (p: ShowPage): StoreData["pages"][number] => {
    /* the formatted text of the language shown (a Bastah policy: else of the other one when this one has no text at all) */
    const rich = p.content?.[pageLang] ? p.rich?.[pageLang] : p.auto === true ? p.rich?.[pageLang] ?? p.rich?.[other] : p.rich?.[pageLang];
    const legal = legalOf(p);
    return { id: p.id, title: say(p, p.title), content: p.content?.[pageLang] || (p.auto === true ? p.content?.[other] : "") || "", ...(rich?.length ? { rich } : {}), sections: Array.isArray(p.sections) ? p.sections : [], ...(p.address ? { address: p.address } : {}), ...(legal ? { legal } : {}), ...(Array.isArray(p.was) && p.was.length ? { was: p.was } : {}) };
  };
  /* only the pages with something to show in this language (pageShows); the designer still shows him the others, marked.
     A page of his with no title in this language: not in this one at all (owner, 19 Dec 2026), the same as the footer
     leaving it out, by the one rule the server's first drawing and its 404 check read too (pageLanguage.ts pageOpensIn;
     a store in one language is shown in it only, so the same rule holds there). A link to it is not shown
     (hideDeadPageLinks), its address and the language button pressed on it show the store's "page not found", never the
     other language's words. The merchant writes both versions. */
  const notHere = (p: ShowPage) => !pageOpensIn(p, pageLang);
  const pageList = allPages.map(pageOf);
  const shownPages = pageList.filter((pg, i) => pageShows(pg) && !notHere(allPages[i]));

  return {
    ...(returnDays !== undefined ? { returnDays } : {}),
    name: setup?.name?.trim() || defaultStoreName(lang),
    /* the description of the language shown: an English store without an English description shows none */
    description: (lang === "en" ? setup?.descriptionEn : setup?.description)?.trim() || "",
    color: setup?.color || "#ae72ff",
    /* the phone is optional once the contact step is answered (it has a WhatsApp then): empty stays empty */
    phone: (() => {
      const p = setup?.phone || (!visitor && setup?.whatsapp === undefined ? accountPhone() : "");
      return p ? `+962 ${shownMobile(p)}` : "";
    })(),
    whatsapp: typeof setup?.whatsapp === "string" && setup.whatsapp ? `+962 ${shownMobile(setup.whatsapp)}` : "",
    slug: setup?.slug || "",
    /* read straight from storage: only picture data or the site's own files, never a link to another site */
    logo: safeStoredImage(setup?.logo),
    products,
    categories: storeCategories(products, lang, catList),
    ...(catList.length ? { catList } : {}),
    links: pages,
    pages: shownPages,
    /* the merchant's own pages he turned off, or with nothing in this language (never a visitor's): the designer still
       shows one he is editing */
    hiddenPages: visitor ? [] : [...everyPage.filter((p) => !p.published).map(pageOf), ...pageList.flatMap((pg, i) => (notHere(allPages[i]) ? [{ ...pg, blank: true as const, untitled: true as const }] : !pageShows(pg) ? [{ ...pg, blank: true as const }] : []))],
    pickup: setup?.pickup === true,
    /* read through the setup's own checks (a fee that is not a valid amount is dropped: the store confirms it) */
    ownFee: (() => {
      const ship = visitor ? visitor.setup.shipping : loadSetup()?.shipping;
      return ship?.mode === "own" ? ship.fee ?? "ask" : null;
    })(),
    ownCities: (visitor ? visitor.setup.shipping : loadSetup()?.shipping)?.cities,
    freeSpeeds: (visitor ? visitor.setup.shipping : loadSetup()?.shipping)?.free,
    ownOptions: (visitor ? visitor.setup.shipping : loadSetup()?.shipping)?.options,
    /* his own preview goes by the same rule as its checkout: no choice saved, no home delivery (checkoutShipMode) */
    shipMode: visitor ? visitor.setup.shipping?.mode ?? null : checkoutShipMode(loadSetup()),
    ...(() => {
      const pays = visitor ? visitor.setup.pays : loadSetup()?.pays;
      return pays ? { pays } : {};
    })(),
    ...(visitor ? { ratings: cleanRatings(visitor.ratings) } : {}),
    isDemo,
  };
}

const empty: StoreData = { name: "", description: "", color: "#ae72ff", phone: "", whatsapp: "", slug: "", logo: "", products: [], categories: [], links: [], pages: [], pickup: false, ownFee: null, shipMode: null, isDemo: true };

/** The store's data has been read (the first draw has none yet: it is read after the page is in the browser) */
export const storeDataReady = (d: StoreData) => d !== empty;

/** The language the merchant's own store is shown in, when the page drawing it is in another (the designer: his store in
    one language, edited in the dashboard's other language); null: the language each reader asks for (the preview's) */
export const StoreShownIn = createContext<Lang | null>(null);

export function useStoreData(lang: Lang, sample = false): StoreData {
  const visitor = useVisitorStore();
  /* his pages are checked in the language customers read them in: a page of an English store with only an English title
     is on it, also while the designer is in Arabic (the returns promise, sellsOf) */
  const shownIn = useContext(StoreShownIn) ?? lang;
  /* the public store's legal pages when it never saved its own: Diwan's text, the same on the server's drawing and the
     browser's first one (usePublicSettings gives the starting values until the page is in the browser) */
  const platform = usePublicSettings();
  const legal = visitor && !visitor.pages ? platform.store_legal_templates : undefined;
  /* Diwan's product colours switch: his own preview is built again when it changes (build reads it) */
  const coloursOn = platform.product_colours?.on !== false;
  /* his return settings, for what his own preview promises */
  const returnDays = useReturnDays(!visitor);
  /* The public store has its data at once, from what the server sent: the server draws the store's products in the
     page's first HTML, and the browser's first drawing is the same, so a visitor sees the products before the page's
     code has even run. Everywhere else it is read from this browser's storage once the page is in the browser. */
  const [data, setData] = useState<StoreData>(() => (visitor ? buildStoreData(lang, sample, visitor, legal) : empty));
  const built = useRef(visitor ? { lang, sample, visitor, legal } : null);
  useEffect(() => {
    /* the public store: the server's copy, which this browser's storage can't change (already built for the first drawing) */
    if (visitor) {
      const b = built.current;
      if (b && b.lang === lang && b.sample === sample && b.visitor === visitor && b.legal === legal) return;
      built.current = { lang, sample, visitor, legal };
      setData(buildStoreData(lang, sample, visitor, legal));
      return;
    }
    built.current = null;
    setData(buildStoreData(lang, sample, null, undefined, shownIn, returnDays));
    /* Other tabs (the dashboard) can change the data while the storefront is open. */
    const onStorage = () => setData(buildStoreData(lang, sample, null, undefined, shownIn, returnDays));
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [lang, sample, visitor, legal, coloursOn, shownIn, returnDays]);
  /* His own courier is offered on the live store only once Bastah approved its proof (server/publicStore.ts): his own
     preview (the designer, the dashboard's view of the store) goes by the same rule, so it never promises a delivery
     the live store hides. Until the server answered, it shows what is saved. */
  const proofs = useProofs(!visitor);
  const courierWaits = !visitor && proofs.read && proofs.state !== "approved";
  return useMemo(() => (courierWaits && data.shipMode === "own" ? { ...data, shipMode: null } : data), [data, courierWaits]);
}

/** His categories list (the Products page's, "seen-categories"), checked: the public store's as the server sent it, else
    this browser's own */
export function readCategoryList(visitor: PublicStoreOpen | null = null) {
  return cleanCategoryList(visitor ? visitor.categories : read<unknown>("seen-categories"));
}

/** The categories the store shows, for the designer's pickers: his list's and his products' (as the store lists them) */
export const storeCategoriesNow = (lang: Lang) => {
  const list = readCategoryList();
  return storeCategories(withCategoryNames(readProducts(true), list, lang), lang, list);
};

/** The merchant's real products (not deleted), for pickers in the designer. */
/** `onStore`: only the ones on show (not hidden), as the store lists them: for its categories */
export function readProducts(onStore = false): { id: number; name: string; category: string; categories?: string[] }[] {
  return savedList("seen-products")
    .filter((p) => !p.deletedAt && !(onStore && p.hidden))
    .map((p) => {
      /* every category it is in, so the designer can offer them all (the first one is its label) */
      const all = productCategories(p);
      return { id: Number(p.id), name: String(p.name ?? ""), category: all[0] ?? String(p.category ?? ""), ...(all.length > 1 ? { categories: all } : {}) };
    });
}

/** How many of the merchant's own products customers see with a discount (the Deals block shows them; none: it stays hidden). */
export function countDiscounted(): number {
  return savedList("seen-products").filter((p) => !p.deletedAt && !p.hidden).map(toStoreProduct).filter((p) => p.sale !== null).length;
}

/** Keeps which part of a product's main picture stays visible (the store designer sets it by clicking the picture). */
export function saveProductFocus(id: number, focus: { x: number; y: number; zoom?: number }) {
  try {
    const list = JSON.parse(localStorage.getItem("seen-products") ?? "[]") as Record<string, unknown>[];
    localStorage.setItem("seen-products", JSON.stringify(list.map((p) => (Number(p.id) === id ? { ...p, focus } : p))));
    /* The store preview reloads its products when this event arrives (the same event other tabs send) */
    window.dispatchEvent(new Event("storage"));
  } catch {
    /* storage unavailable */
  }
}
