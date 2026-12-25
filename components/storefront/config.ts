/* The contract between the starter storefront and the store designer.
   Plain JSON only: the designer edits this object, the storefront renders it. */

import type { StoreLanguage } from "../storeEnglish";
import { isObj } from "../isObj";

export type Bi = { en: string; ar: string };
/** The store's other pages that have blocks of their own (see StorefrontConfig.pageBlocks) */
export type BlockPage = "product" | "category" | "search";
/** Words the store uses in small places, each in both languages (an empty one: the store's own wording). The keys after
    noProducts belong to the store's other pages: the category page, the search results, the page not found and the
    thank-you step of the checkout. */
const textKeys = ["search", "viewAll", "allFilter", "noProducts", "back", "catEmpty", "searchNone", "notFound", "notFoundText", "doneTitle", "doneText", "addToCart", "checkout"] as const;
/** The parts of the product page and of the cart a merchant can switch off: the "Ask about this product" button, the
    delivery and payment boxes, "You may also like"; the cart's suggestions and its coupon box */
export const productPageParts = ["ask", "perks", "also", "share"] as const;
export type ProductPagePart = (typeof productPageParts)[number];
export const cartParts = ["suggest", "coupon"] as const;
/** What happens when a shopper presses "Add to cart" (StorefrontConfig.cart.after) */
export const cartAfters = ["box", "open", "stay"] as const;
type CartAfter = (typeof cartAfters)[number];
/** What happens after "Add to cart": his choice; none made, the small box, or the side cart itself in a theme whose
    reference opens it (theme.fx cartFoot) */
export const cartAfterOf = (c: StorefrontConfig): CartAfter => c.cart?.after ?? (c.theme.fx?.includes("cartFoot") ? "open" : "box");
export type CartPart = (typeof cartParts)[number];
export type TextKey = (typeof textKeys)[number];
type StoreTexts = Record<TextKey, Bi>;
/** The store's own wording for the words of its other pages (what an empty text of the merchant shows). doneText has none:
    his message under the order number shows only when he wrote one. */
export const pageWords: Record<"en" | "ar", Record<"back" | "catEmpty" | "searchNone" | "notFound" | "notFoundText" | "doneTitle", string>> = {
  en: {
    back: "Back to the store",
    catEmpty: "There are no products in this category right now.",
    searchNone: "No products match your search",
    notFound: "This page isn't available",
    notFoundText: "The link may be old, or the page was removed. Browse the store to find what you're looking for.",
    doneTitle: "Thank you, your order is in",
  },
  ar: {
    back: "العودة إلى المتجر",
    catEmpty: "لا توجد منتجات في هذا التصنيف حاليًا.",
    searchNone: "لا توجد منتجات تطابق بحثك",
    notFound: "هذه الصفحة غير متاحة",
    notFoundText: "ربما الرابط قديم، أو أُزيلت الصفحة. تصفّح المتجر لتجد ما تبحث عنه.",
    doneTitle: "شكرًا لك، وصلنا طلبك",
  },
};

/* The filters a shopper can use on a category page and the search results, and the ways to sort them (filters.ts) */
export const FILTER_KEYS = ["price", "stock", "size", "colour", "category"] as const;
/** The most licenses a store shows in its footer: the first (footer.certificate) and the others (footer.moreCertificates) */
export const MAX_LICENSES = 3;
export type FilterKey = (typeof FILTER_KEYS)[number];
/* "store": the store's own order (his products list); "newest": the products added last first */
/* "best": best selling (decision #24), offered only while some product has a place in the store's sales (StoreProduct rank) */
export const SORT_KEYS = ["store", "best", "newest", "priceUp", "priceDown"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
/* What the merchant chose in the designer: filters on or off, sorting on or off, and which filters show */
/* titleSize: the category's title in px (none: the theme's), titleAlign: where it sits, rows: where a row with fewer
   products than it holds sits (none: in the middle, like every short row of cards; "start": from the start, like a list) */
export type CategoryPageConfig = { filters?: boolean; sort?: boolean; show?: FilterKey[]; titleSize?: number; titleAlign?: "start" | "center"; rows?: "center" | "start" };
/* The parts of the category page that are its look (a theme brings them, like its product page design): the title and
   the short rows. Filters and sorting are the store's own choice: a theme never turns them on or off. */
export type CategoryLook = Pick<CategoryPageConfig, "titleSize" | "titleAlign" | "rows">;
export function categoryLook(c: CategoryPageConfig | undefined): CategoryLook | undefined {
  if (!c) return undefined;
  return { ...(c.titleSize !== undefined ? { titleSize: c.titleSize } : {}), ...(c.titleAlign ? { titleAlign: c.titleAlign } : {}), ...(c.rows ? { rows: c.rows } : {}) };
}
/** The store's category page with a theme's look on it (none: the store's own, as it was). The look replaces his title
    and rows choices whole, so a theme with the theme's own title size never keeps his old size. */
function withCategoryLook(cur: CategoryPageConfig | undefined, look: CategoryLook | undefined): CategoryPageConfig | undefined {
  if (!look) return cur;
  const { titleSize: _s, titleAlign: _a, rows: _r, ...own } = cur ?? {};
  return { ...own, ...categoryLook(look) };
}
/** The store's basket with a theme's basket look on it: only the look (style, and whether it is a page of its own) is the theme's; his terms tick box, its
    words and page, the parts he switched off and what "Add to cart" does stay his (none of his: the side panel). */
function withCartLook(cur: StorefrontConfig["cart"], look: StorefrontConfig["cart"]): NonNullable<StorefrontConfig["cart"]> {
  const { full: _full, page: _page, ...his } = cur ?? ({} as Partial<NonNullable<StorefrontConfig["cart"]>>);
  void _full;
  void _page;
  return { ...his, style: look?.style ?? cur?.style ?? "drawer", ...(look?.full ? { full: true } : {}), ...(look?.full && look.page ? { page: true } : {}) };
}
/* the sizes the category page's title can have, in px (on a phone it shrinks, like every big title) */
export const CATEGORY_TITLE = { min: 20, max: 140 };

export type PerkIcon = "truck" | "shield" | "returns" | "gift" | "clock" | "chat";
/* "image" means a picture the merchant uploaded (a small data URL kept in this browser) */
/* A customer review the merchant enters himself: his customers' real words, in one language */
export type Review = { name: string; text: string; stars: 1 | 2 | 3 | 4 | 5 };
/** Whether a reviews block shows his customers' real ratings (storefront/ratings.ts) rather than the reviews he typed
    (owner, 17 Dec 2026). A block saved before he could choose (no `source`): his typed reviews when it has some, else the
    ratings, so a store that typed reviews keeps them and an empty block fills with real ones. */
export const showsRatings = (s: { source?: "ratings" | "typed"; items?: Review[] }) => (s.source ? s.source === "ratings" : !(s.items ?? []).some((r) => r.text.trim()));

/* One message of the bar above the header. Each has its own colors: "" for the text color means automatic. */
/* lead: a few words in bold before the message ("Free delivery" | "on orders over 20 JOD"); empty: none */
type AnnouncementMessage = { text: Bi; link: string; color: string; textColor: string; lead?: Bi };
/* A link at the side of the announcement bar («روابط على طرف الشريط» / "Links at the side of the bar"): its words and where it leads */
type BarLink = { text: Bi; link: string };

export type Perk = { title: Bi; desc: Bi; icon: PerkIcon | "image"; image?: string };

export type MarkKey = "shop" | "bag" | "star" | "heart" | "leaf" | "bolt";
/* "auto" uses the logo from the store setup, or the first letter when there is none */
export type LogoConfig = { kind: "auto" | "letter" | "sample" | "image"; sample: MarkKey; image: string };

/* One background of the hero banner: a color ("" means the store color), a picture kept in this browser, or a video
   (`video`: a YouTube or Vimeo link, played by itself, muted, on a loop: storefront/video.ts) */
export type HeroBg = { kind: "color" | "image" | "video"; color: string; image: string; video?: string; /* where the picture sits in the banner */ pos?: PicPos; /* words of its own while it shows (empty: the cover's main words) */ title?: Bi; subtitle?: Bi; button?: Bi; link?: string; /* where the words sit while it shows (none: the cover's own spot) */ textPos?: "center" | "bottom-start" | "bottom-center" | "middle" };

/* One picture (or GIF) of the animated-pictures element, with an optional link */
export type Slide = { /* its own name, so its card stays open on it when the list is reordered */ key?: string; image: string; link: string; /* where the picture sits in its frame */ pos?: PicPos; /* words of its own on the picture (empty: none); the button shows only with a link */ title?: Bi; text?: Bi; button?: Bi };

/* One picture tile of the picture-tiles element: a picture, an optional name on it, and an optional link.
   `chip` is the color of the frosted label (editorial style). */
export type Tile = { /* its own name, so it keeps its place in the designer when the list is reordered */ key?: string; image: string; label: Bi; link: string; chip?: "light" | "dark"; /* where the picture sits in its frame */ pos?: PicPos; /* its own short text and button (empty: none; the button shows only with a link) */ text?: Bi; button?: Bi; /* «صورة كبيرة»: it takes two columns and two rows (not the circles) */ big?: boolean };

/* The fonts a merchant can pick, and the extra display fonts a banner title can use */
export type ThemeFont = "readex" | "plex" | "elegant" | "cairo" | "tajawal" | "baloo" | "messiri" | "almarai" | "kufi" | "fraunces" | "instrument" | "inter" | "newsreader" | "mono" | "prompt" | "work" | "geist" | "harmattan" | "oswald" | "rubik" | "archivo" | "vazir" | "epilogue";
/* The font of the hero title: "" follows the titles font of the store */
export type HeroFont = "" | ThemeFont | "ruqaa" | "lemonada" | "amiri";
/* Small touches that belong to a theme and have no switch in the designer (theme.fx, globals.css [data-sf-fx]):
   lift (product cards rise under the mouse), fill (outlined buttons fill dark), sweep (the fill slides across), zoom (tiles and
   banners' pictures come closer), shrink (those pictures settle as the page scrolls), gradient (the big text's title in the
   store's two colors), corners6 (buttons rounded by 6px), flush (no strip of page between the last block and the footer),
   squareForms (the newsletter's box and button take the buttons' corners), phoneMenu (on a phone the header is one row, with a
   menu button for the links), ownInk (words on a light button take the theme's text color, not Bastah's dark purple), whiteInk (words on a fill stay white wherever white passes 3:1 on it), shade (a
   soft shadow under a button the mouse is on), greyLinks (the header's links turn grey under the mouse), leafTiles (pictures with the name under them take a leaf shape), torn
   (a torn paper edge above colored bands and the footer), bareIcons (perks without a square behind the icon), accentCover (the
   cover's accent word also in the plain banner), bottomBar (on a phone: home, menu, search and basket in a bar at the
   bottom), titleLine (a thin line with a small diamond under section titles), pillTabs (a block's tabs together in one pill),
   twoLineNames (product names in two lines), barAdd (the add button on the picture is a full-width dark bar), hideHeader (the
   header leaves while scrolling down and comes back on the way up), plainOffers (the offers block without its tinted box),
   cartInk (the basket's colored words in the text color), sideMenu (on a computer the header is a fixed column at the start side,
   the page beside it), pillAdd (the wide add button is a small outlined pill), iconAdd (the add button on the picture is a small
   white square with the basket), stripBadge (the badge is a strip across the top of the picture), midLabel (tile names in a
   centered white label), veilNames (tile names in the middle on an even veil), lineTabs (a block's tabs are plain centered words,
   the open one underlined), wideBanners (banners reach the page's edges), lowBanner (a centered banner's words sit low), farha (the Farha theme's own cards, waves and thin buttons), zayy (the Zayy theme's own card lines and phone bar), evenWords (a phone cover's low words stay
   in the middle, and a picture slider's words follow the page's side), pillForms (every button and tab is a full pill), roundAdd (on a
   phone the add button on the picture is a small circle), haqiba (the Haqiba theme's own square badge and light titles), midTabs (a block's tabs in the middle with a
   thin line), evenCards (a centered card's name and price in one size), noViewAll (no "View all" beside section titles),
   midFooter (the footer's columns are centered), photoApart (products beside a photo stay clear of it), boxTabs (a block's tabs
   without a border, the open one in a beige box), popStack (the first-visit sign-up has its form under its words), barBrand (barAdd in the button color),
   lightNames (product names in a regular weight), atyab (the Atyab theme's links around the name, mosaic of pictures and
   halves of photo and white), lamsa (the Lamsa theme's own small card words, perks line and centered newsletter), jawhar (the Jawhar
   theme's grey row of links that stays, plain category words and strip under tall photos), ghosn (the Ghosn theme's
   bigger small text, white cards, outlined questions and torn title band), safra (the Safra theme's
   cards with the photo to the edges, square category photos and service boxes), bareeq (the Bareeq theme's
   cut photos, outlines and patterned bands), raqmi (the Raqmi theme's link row, two-colour buttons and rounded
   footer), mawja (the Mawja theme's long search, square cart buttons and rounded banners), riwaq, wahj, nabd, raneen, nada, majlis, masar, khatwa, hattaf, souq, wishah, layan and anaqa (these themes' own headers,
   cards and block layouts), wordPics (small round product pictures between the words of a big line or a white words
   strip), tileRail (more categories than the row holds slide in one row with arrows), tileCount (a category's name with
   how many products it has) */
export const themeFx = ["lift", "fill", "sweep", "zoom", "shrink", "gradient", "corners6", "flush", "squareForms", "phoneMenu", "ownInk", "shade", "greyLinks", "leafTiles", "torn", "bareIcons", "accentCover", "bottomBar", "titleLine", "pillTabs", "twoLineNames", "barAdd", "hideHeader", "plainOffers", "cartInk", "sideMenu", "pillAdd", "iconAdd", "stripBadge", "midLabel", "veilNames", "lineTabs", "wideBanners", "lowBanner", "farha", "zayy", "evenWords", "pillForms", "roundAdd", "haqiba", "midTabs", "evenCards", "noViewAll", "midFooter", "photoApart", "boxTabs", "popStack", "barBrand", "lightNames", "atyab", "lamsa", "jawhar", "ghosn", "safra", "bareeq", "raqmi", "mawja", "bayti", "riwaq", "wahj", "nada", "wordPics", "tileRail", "tileCount", "hadiya", "whiteInk", "cartFoot", "cartTable", "cartTitle", "addToast", "majlis", "hattaf", "masar", "khatwa", "nabd", "raneen", "souq", "wishah", "layan", "anaqa", "buyPair", "buyStack", "buyRow", "cartPick", "cartCards", "cartRewards", "cartFree", "cartNote", "cartNoteFold", "cartClear", "cartWord", "cartYours"] as const;
export type ThemeFx = (typeof themeFx)[number];
/* The faint pattern behind the page */
export type PatternKey = "none" | "stars" | "dots" | "lines" | "diamonds" | "waves";

/* The basket's look. "drawer": a panel at the side. "editorial": a sharp, all-caps bag like the big fashion stores.
   "luxe": a whole page with the summary beside the products. "pop": a floating card with bold outlines and hard shadows. */
/* The biggest the hero title can be set (px). Bigger titles broke words and overflowed the cover; the title also shrinks to fit (FitTitle in sectionBase.tsx). */
export const HERO_TITLE_MAX = 120;
/* and never smaller than this, so the cover's main words stay readable */
export const HERO_TITLE_MIN = 20;
/* The footer's text sizes (px): [smallest, biggest]. Bigger looked oversized and broke column titles letter by letter. */
export const FOOTER_SIZES = { title: [10, 24], text: [10, 20], name: [12, 40] } as const;
/* The announcement bar: the longest a message can be (characters) and how many messages it can have. The designer shows both counts. */
export const ANNOUNCE_TEXT_MAX = 90;
export const ANNOUNCE_MESSAGES_MAX = 5;
/* The bold words before a message, and the links at the side of the bar: the longest words and how many links */
export const ANNOUNCE_LEAD_MAX = 30;
export const BAR_LINKS_MAX = 4;
export const BAR_LINK_MAX = 30;
/* Written in a message of the announcement bar, this stands for the store's own "free delivery above" amount (Marketing >
   Free delivery), with its currency, so a message never names another amount than the cart and the product page use. While
   the offer is off, a message with it is not shown, as it would promise what the store doesn't give. */
export const FREE_DELIVERY_AMOUNT = "{free}";
/* The small line under the store name: the longest it can be (characters); the designer shows the count */
export const TAGLINE_MAX = 40;
/* The header logo's height (px): [smallest, biggest]; a phone draws it at 3/4 */
export const LOGO_SIZES = [24, 120] as const;
/* Is there a saved list (wishlist) shoppers can keep products in? Not yet: nothing saves a product and there is no page
   or panel that lists saved ones. So the links header's heart (or the word "Saved") beside the basket is not drawn,
   even when nav.showSaved is on (it is on by default), as a button that does nothing tells the shopper the store is
   broken; and the designer hides its switch, as it would change nothing. nav.showSaved is still kept in the saved designs,
   so the day a saved list exists, turning this on brings the button and the merchants' choices back as they were. */
export const HAS_SAVED_LIST = false;

export const cartStyles = ["drawer", "editorial", "luxe", "pop"] as const;
export type CartStyle = (typeof cartStyles)[number];
/* The product page's look. "classic": soft rounded panels, clean and modern. "editorial": a tall photo, small capitals and hairlines
   like a fashion magazine. "luxe": a framed photo, centered titles and an ornament, airy. "pop": bold outlines, hard shadows and chunky round buttons. */
export const productPageStyles = ["classic", "editorial", "luxe", "pop"] as const;
export type ProductPageStyle = (typeof productPageStyles)[number];
export type DisplayFont = "default" | "ruqaa" | "lemonada" | "amiri";

/* One promo banner: a picture with a title, a line of text and a button laid over it. Without a `panel` the text sits
   straight on the picture; with one it sits on a frosted panel that can go in any corner and never covers the middle. */
export type Banner = {
  image: string;
  title: Bi;
  text: Bi;
  button: Bi;
  link: string;
  eyebrow?: Bi;
  font?: DisplayFont;
  titleColor?: string;
  panel?: "light" | "dark" | "none";
  /* "center": the text sits in the middle of the picture */
  position?: "top-start" | "top-end" | "bottom-start" | "bottom-end" | "center";
  buttonStyle?: "filled" | "outline";
  accent?: string;
  /* The font of the eyebrow and the small text of the banner */
  textFont?: DisplayFont;
  /* Text sizes in pixels, set with the + and - buttons (empty: the theme's own size) */
  titleSize?: number;
  textSize?: number;
  /* The color of the small line and of the text under the title (empty: the panel's own) */
  eyebrowColor?: string;
  textColor?: string;
  /* A color of his own for the frosted panel (otherwise light or dark follows `panel`) */
  panelColor?: string;
  /* "card": a card of one color with the small line, the title and a dark button, and the picture in an arch or tilted */
  variant?: "photo" | "card";
  bg?: string;
  shape?: "arch" | "tilt";
  /* where the picture sits in its frame */
  pos?: PicPos;
  /* the size of the small line above the title of a color card */
  eyebrowSize?: number;
  /* more pictures of a color card, shown with the first one as a small overlapping collage (up to 3 more) */
  images?: string[];
  /* where each of those pictures sits in its frame */
  imagesPos?: (PicPos | undefined)[];
  /* how its texts sit and look */
  styles?: { title?: TextStyle; text?: TextStyle; eyebrow?: TextStyle };
};

/* How one text sits and looks, set in the small editor of that text: right, center or left, bold, italic (empty: the theme's) */
export type TextStyle = { align?: "right" | "center" | "left"; bold?: boolean; italic?: boolean };

/* Where a picture sits inside its frame: moved by x and y (percent of the frame) and zoomed. Set by dragging the picture in the designer. */
export type PicPos = { x: number; y: number; zoom: number };

/* moves: the words and pictures he slid sideways in the designer, by their item and place in it ("img@kabc:0", moveKeys.ts) or, outside a list and in older designs, by their place in the section ("h:0" its first title,
   "p:1" its second line of text, "img:0" its first picture, "btn:0" its first button, "box:0" its first picture made of several pieces, "card:1" the second card of such a group), as a share of the section's width
   (-100 to 100), so they keep their place on a phone and on a computer. Moved up or down too: { x, y } with x that share of the width and
   y in pixels (-600 to 600, + is down). A bare number (saved before he could move up and down) is { x: that, y: 0 }. */
export type SectionMove = { x: number; y: number };
export type SectionMoves = Record<string, number | SectionMove>;
/** a saved move as { x, y }, whichever way it was saved */
export const moveXY = (m: number | SectionMove | undefined): SectionMove => (typeof m === "number" ? { x: m, y: 0 } : m ? { x: Number(m.x) || 0, y: Number(m.y) || 0 } : { x: 0, y: 0 });
/* a picture he edited inside its frame (double-click it in the designer): moved by x and y (a share of its own width and
   height), stretched by sx and sy, turned by r degrees; the frame around it stays where it is */
export type PicEdit = { x: number; y: number; sx: number; sy: number; r: number };
/* the section's own title look (none: the theme's): its size in px, its color and its font */
export type TitleLook = { size?: number; color?: string; font?: HeroFont; /* this title's own side, and a small line above it (a theme's; no switch in the designer) */ align?: "start" | "center"; eyebrow?: Bi; /* and a line under it */ sub?: Bi };

/* How many products a row of product cards holds on a computer (none: 4) */
type RowColumns = 2 | 3 | 4 | 5 | 6;
/* «عدد المنتجات في الصف» (owner: "show more than 4 products in a row"): the products of a product block on a computer and on a
   phone, and whether they sit in one row that slides (default) or in as many rows as they need */
export type ProductRows = { columns?: RowColumns; phoneColumns?: 1 | 2 | 3; arrange?: "slide" | "rows" | /* its named lists side by side, up to three narrow columns of small rows (products block; a theme's) */ "lists"; /* «حتى حافة الصفحة» (sliding row): the row runs off the page's edge, the next card peeking, with a page count ("1/3") instead of dots */ edge?: boolean };

/* «منتجات مميزة» / "Featured products" (owner, decision #38, 17 Dec 2026: Featured and Pinned products are one block): which
   products it shows, the ones he pins on the Products page («تثبيت المنتج» / "Feature this product") or the ones he picks by hand */
export type FeaturedSource = "pinned" | "picked";

/* One more list of a Product grid block, shown as a tab: its name and which products it holds (like the block's own choice) */
export type ProductTab = { key?: string; label: Bi; source?: "all" | "categories" | "picked"; categories?: string[]; productIds?: number[] };

export type SectionConfig = (
  | { id: string; type: "hero"; visible: boolean; settings: { title: Bi; subtitle: Bi; button: Bi; backgrounds: HeroBg[]; autoplay: boolean; seconds: number; showCards: boolean; layout?: "banner" | "split" | "pop" | "orbit"; photo?: string; photoSide?: "start" | "end"; photo2?: string; /* where the two buttons lead (see linkProps in sectionBase.tsx) */ link?: string; link2?: string; photoPos?: PicPos; photo2Pos?: PicPos; sticker?: Bi; accentWord?: Bi; popColors?: { accent?: string; blob?: string; sticker?: string }; eyebrow?: Bi; price?: string; size?: Bi; button2?: Bi; panelColor?: string; fullWidth?: boolean; /* banner cover: where the words sit and how tall it is */ textPos?: "center" | "bottom-start" | "bottom-center" | "middle"; height?: "normal" | "tall"; /* «تظليل الصور»: a dark fade over the pictures and videos so the words read (default on) */ shade?: boolean; /* «دوائر خفيفة»: the two soft circles of the usual cover (default on) */ orbs?: boolean; /* the cover's own size in px (none: as wide as the page and as tall as its words); unlinked: width and height change on their own, not together */ box?: { width?: number; height?: number; unlinked?: boolean }; titleFont?: HeroFont; /* the products on the cards beside the text (empty: the first ones) */ cardIds?: number[]; /* how those cards look: fanned (default), in a row or one big picture; a white frame or the picture alone; the picture shape; the name under it */ cardLook?: { arrange?: "fan" | "row" | "single"; frame?: "card" | "bare"; shape?: "portrait" | "square" | "round"; showName?: boolean }; styles?: { title?: TextStyle; subtitle?: TextStyle; eyebrow?: TextStyle }; colors?: { title?: string; subtitle?: string; eyebrow?: string; price?: string; detail?: string; button?: string }; sizes?: { title?: number; subtitle?: number; eyebrow?: number; price?: number; detail?: number; button?: number } } }
  | { id: string; type: "perks"; visible: boolean; settings: { items: Perk[]; /* where the icon and words sit in each box: in a row on the left or the right, or stacked in the middle ("start": the side the words begin on, the default) */ align?: "start" | "left" | "center" | "right"; /* the boxes' own background (a color or a gradient) and border (empty: the theme's white box with a faint line) */ cardBg?: string; border?: "none" | "thin" | "thick"; borderColor?: string } }
  | { id: string; type: "featured"; visible: boolean; settings: { title: Bi; count: number; /* the products he picked for it, in his order (none: the ones marked featured) */ productIds?: number[]; /* «أي المنتجات» / "Which products" (decision #38): the ones he pins on the Products page, or the ones he picks here (none: as before, the picked ones when he picked any, else the pinned ones) */ source?: FeaturedSource } & ProductRows }
  | { id: string; type: "discounts"; visible: boolean; settings: { title: Bi; count: number } & ProductRows }
  | { id: string; type: "tiles"; visible: boolean; settings: { title: Bi; items: Tile[]; /* while it has no pictures of its own: the store's categories, each with the photo of one of its products (a theme's row, so it is not empty on his store) */ auto?: boolean; /* the pictures he chose for some of those categories, by the category's name; the others keep their product's photo */ catPics?: { name: string; image: string }[]; columns: 3 | 4 | 5 | 6 | 8; /* "circles": round pictures in thin rings, the name under each */ style?: "classic" | "editorial" | "circles" | /* one open picture and narrow ones that open under the mouse */ "accordion" | /* one big picture beside a list of the others */ "journal" | /* the names as big words with a few of the open one's products, its text and its button under them, and its big picture beside them */ "showcase" | /* a row of brand logos, each shown whole */ "logos"; /* where its "view all" leads (editorial; "": every product) */ link?: string; /* «شكل الاسم» (classic): on a dark fade over the picture (default), on a small white label, or under the picture */ nameLook?: "shade" | "label" | "under" } }
  | { id: string; type: "banners"; visible: boolean; settings: { items: Banner[]; height?: "normal" | "tall" } }
  | { id: string; type: "ribbon"; visible: boolean; settings: { items: Bi[]; background: string; color: string; /* the words slide across in one line (default) or stand still */ motion?: "move" | "still"; speed?: "slow" | "normal" | "fast"; /* the words' size in px (empty: 18) */ size?: number } }
  | { id: string; type: "chips"; visible: boolean; settings: { items: { /* its own name, so it keeps its place in the designer when reordered */ key?: string; label: Bi; color: string; link: string }[]; /* how the row sits: where the buttons gather, whether they are tilted, how big */ align?: "start" | "center" | "end"; tilt?: boolean; size?: "sm" | "md" | "lg" } }
  | { id: string; type: "newsletter"; visible: boolean; settings: { title: Bi; accentWord: Bi; text: Bi; button: Bi; placeholder: Bi; thanks: Bi; background: string; accent: string; buttonColor: string; /* after subscribing: the thank-you message (default) or go to a destination */ after?: "message" | "link" | "popup"; link?: string; /* «داخل تذييل الصفحة» / "Inside the footer": the block sits at the top of the footer, on every page, in the footer's colors
     (unless it has a band color of its own), instead of in its place on the home page */ inFooter?: boolean; /* «نافذة ترحيب» / "Welcome pop-up": a home page sign-up shown
     to a shopper as a pop-up a few seconds into his first visit (once per browser), instead of in its place */ welcome?: boolean; /* the pop-up shown after subscribing */ popup?: { title: Bi; text: Bi; button: Bi; background: string; accent: string; image?: string; imagePos?: PicPos; textFont?: HeroFont } } }
  | { id: string; type: "slides"; visible: boolean; settings: { slides: Slide[]; autoplay: boolean; seconds: number; ratio: "wide" | "standard" } }
  | { id: string; type: "collection"; visible: boolean; settings: { title: Bi; productIds: number[]; /* the designer shows this older block as "Featured products" too (decision #38): "pinned" shows the products pinned on the Products page instead of his picks (none: his picks) */ source?: FeaturedSource; count: number; columns: RowColumns; /* where "view all" leads ("": every product of the store) */ link?: string; /* a band of its own color across the whole width ("" : none) */ background?: string; color?: string; /* a picture on half the width with its own words and button, the row sliding beside it (a theme's) */ photo?: string; photoTitle?: Bi; photoText?: Bi; photoButton?: Bi; photoLink?: string; /* the photo at the row's end side instead of its start */ photoSide?: "start" | "end" } & ProductRows }
  | { id: string; type: "reviews"; visible: boolean; settings: { title: Bi; items: Review[]; /* where its reviews come from (showsRatings); none: see there */ source?: "ratings" | "typed"; /* one review at a time in big words under a quote mark (none: cards) */ look?: "quote" } }
  | { id: string; type: "text"; visible: boolean; settings: { title: Bi; body: Bi; align: "start" | "center"; tint: boolean; /* "statement": a centered block with a small line above, a big title, a button and a row of short promises */ style?: "plain" | "statement"; eyebrow?: Bi; button?: Bi; link?: string; trust?: Bi[]; /* text sizes in pixels and colors of their own (empty: the theme's) */ sizes?: { title?: number; body?: number; eyebrow?: number; button?: number }; colors?: { title?: string; body?: string; eyebrow?: string; button?: string }; styles?: { title?: TextStyle; body?: TextStyle; eyebrow?: TextStyle }; /* «صورة بجانب النص» / "Picture beside the text" (plain look): a picture on one side, the words and the button on the other (none: words only); where the picture sits in its frame; its side (start: where the words begin) */ image?: string; imagePos?: PicPos; imageSide?: "start" | "end"; /* «عرض النص» / "Text width" (plain look, no picture): a narrow column of about 42rem (default) or the whole block */ width?: "narrow" | "full" } }
  /* «فيديو» / "Video": a YouTube or Vimeo video from its link (components/storefront/video.ts). quiet: it plays by itself,
     muted and on a loop, with no controls (like a moving picture); otherwise the visitor presses play. ratio: wide 16:9,
     standard 4:3, tall 9:16 (a phone video). Words above it are optional (empty: none). */
  | { id: string; type: "video"; visible: boolean; settings: { title: Bi; text: Bi; link: string; quiet: boolean; ratio: "wide" | "standard" | "tall" } }
  /* «نموذج تواصل» / "Contact form": a visitor writes his name, how to reach him and a message; on the public store it goes
     to the merchant's bell and email (POST /api/public/store/<link>/contact, server/storeContact.ts). phone: ask for a
     phone number too (default yes). An empty text shows the store's own words in the page's language. */
  | { id: string; type: "contact"; visible: boolean; settings: { title: Bi; text: Bi; button: Bi; thanks: Bi; phone?: boolean } }
  /* «صفوف تُفتح وتُغلق» / "Rows that open and close": a title and rows, each a heading the shopper presses to open its
     text (questions and answers, or a product page's details, care and delivery). A row shows only when both its heading
     and its text are written in the visitor's language. firstOpen: the first row starts open. */
  | { id: string; type: "faq"; visible: boolean; settings: { title: Bi; items: FaqRow[]; firstOpen?: boolean } }
  | { id: string; type: "products"; visible: boolean; settings: ProductRows & { title: Bi; columns: RowColumns; showFilters: boolean; limit?: number; /* which products it shows: all (default), the ones in his chosen categories, or the ones he picked, in his order. Ids and category names only, never copies of products */ source?: "all" | "categories" | "picked"; categories?: string[]; productIds?: number[]; /* «تبويبات» / "Tabs": the name of the list above as a tab, and more lists the visitor switches to, each with its own name and products (shown as tabs only when two or more have a name in the visitor's language) */ tabName?: Bi; tabs?: ProductTab[] } }
) & { /* «يظهر على» / "Show on" (the block's ⋯ menu in the designer): only on a phone or only on a computer (none: both); the
     store leaves it out on the other screen size, the designer shows it with a marker */ showOn?: "phone" | "computer"; /* «خلفية القسم» / "Section background": a color or gradient of its own behind the whole block, edge to edge, its words
     turned to colors that read on it (none: the page shows through, as before) */ bg?: string; moves?: SectionMoves; titleLook?: TitleLook; /* the subtitle's own font (empty: the theme's) */ subFont?: HeroFont; /* by the picture's place in the section ("img:0") */ pics?: Record<string, PicEdit>; /* a block he copied: the id of the first one, whose look in the theme it keeps (a theme styles its blocks by their ids) */ like?: string };

export type SectionType = SectionConfig["type"];

/** Finds a block on the page by its id. A block he copied carries the first one's name in data-sf (the themes style blocks by
    it) and its own id in data-sf-copy. */
export const blockSel = (id: string) => `[data-sf="${CSS.escape(id)}"]:not([data-sf-copy]), [data-sf-copy="${CSS.escape(id)}"]`;

/* What the store menu (the burger button) shows, in this order: the categories, the pages of the store, the links of the header */
/* title: his own name for the group, shown as its heading in the sidebar (empty: the usual one).
   hidden: the items of the group he left out (a category's name, a page's id, a header link's place). */
/* byHim: he used the group's switch himself. The header's links (with their dropdowns) show on a phone until he turns
   them off (owner 16 Dec 2026, menu test #3): a design or theme that only carried the old "off" default shows them. */
export type DrawerItem = { kind: "categories" | "pages" | "links" | "custom"; visible: boolean; title?: Bi; hidden?: string[]; byHim?: boolean };
/** Whether the store's sidebar shows a group (the header's links: on unless he turned them off himself) */
export const drawerShows = (it: DrawerItem): boolean => (it.kind === "links" && !it.byHim ? true : it.visible);
/** Whether a block is drawn at this screen size: it is on, and not one he set to show only on the other size («يظهر على» /
    "Show on", decision #64). `compact`: the store laid out for a phone (undefined: at either size). `design`: the designer,
    which draws every block that is on, marked. The ONE rule for everything that picks or skips blocks (the block itself,
    the first block and the see-through header over it, the header's links to a block, a page made of blocks, the welcome
    pop-up, where "Shop now" leads), so none of them can disagree with what is drawn. */
export function drawnAt(s: SectionConfig, compact: boolean | undefined, design = false): boolean {
  return s.visible && (design || compact === undefined || !s.showOn || (s.showOn === "phone") === compact);
}
/** Where a block is drawn: in its place ("home"), inside the footer on every page (a sign-up he put there,
    newsletter.inFooter: sections.tsx footerSignups) or only as the welcome pop-up (newsletter.welcome: welcomeSignup). Only
    a block of the home page (`home`) is ever drawn elsewhere: a sign-up among a page's own blocks (an info page, the
    product, category or search page) is drawn in its place there, whatever those switches say (the designer does not
    offer them there). The ONE answer for everything that draws blocks, picks the first one, moves one past another, or
    asks whether a link to one leads anywhere: a footer sign-up is a place a link scrolls to (in the footer), a pop-up is not. */
export function drawnWhere(s: SectionConfig, home: boolean): "home" | "footer" | "popup" {
  if (!home || s.type !== "newsletter") return "home";
  return s.settings.welcome ? "popup" : s.settings.inFooter ? "footer" : "home";
}
/** The home page's first block as the store draws it at this size: drawn at this size (drawnAt, never the designer's
    "every block that is on"), in its place (drawnWhere: not a footer sign-up, not the welcome pop-up) and not left out for
    showing nothing (`empty`: sections.tsx emptyForCustomers with the store's products). The ONE pick for the see-through
    header over the cover (coverUnderHeader), the block whose pictures load first and whose cover gets room under that
    header (StorefrontTheme firstShown), and the designer's order (homeOrder), so the preview starts with the store's block. */
export function firstDrawn(sections: SectionConfig[], compact: boolean, empty?: (s: SectionConfig) => boolean): SectionConfig | undefined {
  return sections.find((s) => drawnAt(s, compact) && drawnWhere(s, true) === "home" && !empty?.(s));
}
/** The order the home page's blocks are drawn in, `first` (firstDrawn) leading. The store draws nothing of the blocks before
    it; the designer draws them as marked stand-ins (the welcome pop-up, an empty block, one shown only on the other screen
    size), so they come right after it: the preview starts with the block the store starts with, and the see-through header
    sits over the same cover there (round 11: it sat over the pop-up's stand-in). */
export function homeOrder(sections: SectionConfig[], first: string | undefined): SectionConfig[] {
  const at = first ? sections.findIndex((s) => s.id === first) : -1;
  return at > 0 ? [sections[at], ...sections.slice(0, at), ...sections.slice(at + 1)] : sections;
}
/** Whether the header can be see-through over the cover (header.overCover, owner's decision #15): the home page's first
    block as the store draws it (firstDrawn) is an edge-to-edge cover in the usual banner look. The pill header keeps its
    own bar (its name sits on a pill of the text color, which white words would hide). The designer offers the switch when
    that is so at either size (`compact` left out), and the store (and its preview) uses it only at the size where it is so. */
export function coverUnderHeader(cfg: StorefrontConfig, compact?: boolean, empty?: (s: SectionConfig) => boolean): boolean {
  if (compact === undefined) return coverUnderHeader(cfg, false, empty) || coverUnderHeader(cfg, true, empty);
  const first = firstDrawn(cfg.sections, compact, empty);
  return cfg.nav.style !== "pill" && first?.type === "hero" && !!first.settings.fullWidth && (first.settings.layout ?? "banner") === "banner";
}
/** The side menu with header links taken out at the places `gone` (before the change). The header links he left out of
    the side menu are kept by their place ("0", "1"…), so the ones after a deleted link move up with it: the same links
    stay left out, and the deleted one's place is forgotten. */
export function dropNavHidden(drawer: StorefrontConfig["drawer"], gone: number[]): StorefrontConfig["drawer"] {
  if (!gone.length || !drawer.items.some((x) => x.kind === "links" && x.hidden?.length)) return drawer;
  const moved = (k: string): string[] => {
    const n = Number(k);
    if (!/^\d+$/.test(k)) return [k];
    return gone.includes(n) ? [] : [String(n - gone.filter((g) => g < n).length)];
  };
  return { ...drawer, items: drawer.items.map((x) => (x.kind === "links" && x.hidden?.length ? { ...x, hidden: x.hidden.flatMap(moved) } : x)) };
}
/** The side menu once two header links changed places (`a`, `b`): the left-out ones are kept by their place (dropNavHidden),
    so the same links stay left out. */
export function swapNavHidden(drawer: StorefrontConfig["drawer"], a: number, b: number): StorefrontConfig["drawer"] {
  const moved = (k: string) => (k === String(a) ? String(b) : k === String(b) ? String(a) : k);
  return { ...drawer, items: drawer.items.map((x) => (x.kind === "links" && x.hidden?.length ? { ...x, hidden: x.hidden.map(moved) } : x)) };
}
/** The side menu's groups with a theme's (or a saved look's) order and switches put on. His own heading for a group, the
    items he left out of it and a switch he used himself stay his; a group the look does not list keeps his at the end. */
function withDrawerLook(cur: DrawerItem[] | undefined, look: DrawerItem[]): DrawerItem[] {
  const now = Array.isArray(cur) ? cur : [];
  const kinds = new Set(look.map((x) => x.kind));
  return [
    ...look.map((x): DrawerItem => {
      const mine = now.find((y) => y.kind === x.kind);
      return { kind: x.kind, visible: mine?.byHim ? mine.visible : x.visible !== false, ...(mine?.title ? { title: mine.title } : {}), ...(mine?.hidden ? { hidden: mine.hidden } : {}), ...(mine?.byHim ? { byHim: true } : {}) };
    }),
    ...now.filter((x) => !kinds.has(x.kind)),
  ];
}

/* ---------------- A theme's look put on a store design ---------------- */

/** What a look brings when it is put on a store design: a theme used or tried, a saved look, or the free design a store's
    public page is drawn with when its paid theme was not bought. A saved look made by an older version may miss the parts
    after `cards`: the store keeps its own for those. */
export type DesignLook = {
  theme: StorefrontConfig["theme"];
  nav: StorefrontConfig["nav"];
  texture: StorefrontConfig["texture"];
  sections: StorefrontConfig["sections"];
  cards: StorefrontConfig["cards"];
  cart?: StorefrontConfig["cart"];
  productPage?: StorefrontConfig["productPage"];
  categoryPage?: CategoryLook;
  header?: Partial<StorefrontConfig["header"]>;
  identity?: Partial<Pick<StorefrontConfig["identity"], "showLogo" | "align" | "nameFont" | "nameColor">>;
  drawer?: { items: DrawerItem[] };
};

/* Every part of a store design, sorted once for putting a look on it (withThemeLook):
   - "look": the look has a say in it. Each one is set in withThemeLook, and only its look is taken: his choices in it stay
     (see there).
   - "his": who the store is and what he wrote. It stays his, whole.
   A part added to StorefrontConfig must be sorted here or the type check fails, and a "look" part must be set in
   withThemeLook or it fails too, so no way of putting a look on (My themes, the designer's Try and Restore, the public
   store's free look) can forget one and lose his work (review rounds 1 to 4 kept finding one forgotten in one of them). */
const DESIGN_PARTS = {
  theme: "look",
  texture: "look",
  sections: "look",
  cards: "look",
  nav: "look",
  header: "look",
  identity: "look",
  cart: "look",
  productPage: "look",
  categoryPage: "look",
  drawer: "look",
  footer: "look",
  announcement: "his",
  pageBackground: "his",
  texts: "his",
  pageBlocks: "his",
  /* the designer's "Needs English" tags: each holds only while its words are there (designer/translations.ts markNeeds) */
  needsLang: "his",
} as const satisfies Record<keyof StorefrontConfig, "look" | "his">;
type LookPart = { [K in keyof typeof DESIGN_PARTS]: (typeof DESIGN_PARTS)[K] extends "look" ? K : never }[keyof typeof DESIGN_PARTS];

/** His store design with a look put on it. It starts from HIS design: only the "look" parts (DESIGN_PARTS) change, and in
    each only what is the look's; everything else stays exactly his. What depends on where it runs comes from the caller:
    - `navLinks`: the header's links (the dashboard keeps his own and drops the ones a theme brought: themes.ts
      mergeNav, which also keeps the side menu's left-out links in step);
    - `footer`: his footer with the look's layout on it (his contact details, socials and links stay);
    - `showLogo`: "Show the store logo" from the look's choice (none: his own).
    Links to pages are not fixed here: the caller leads them to his pages (relinkPages). */
export function withThemeLook(
  cur: StorefrontConfig,
  look: DesignLook,
  his: { navLinks: NavLink[]; footer: StorefrontConfig["footer"]; showLogo?: (theirs: boolean | undefined) => boolean },
): StorefrontConfig {
  const parts: { [K in LookPart]: StorefrontConfig[K] } = {
    /* the colours, fonts and styles, the pattern, the home page's sections and the product cards: the look's, whole */
    theme: look.theme,
    texture: look.texture,
    sections: look.sections,
    cards: look.cards,
    /* the menu's style and colours; the links are the caller's (his), and how his search works stays his */
    nav: navWithLook(cur.nav, look.nav, his.navLinks),
    /* the header's switches and its own colours; the language button is his (it needs his words in both languages) */
    header: headerWithLook(cur.header, look.header),
    /* how the store name is drawn; his logo, its size, the tab icon, the name's size and the line under it stay his */
    identity: identityWithLook(cur.identity, look.identity, his.showLogo),
    /* the basket's style; his terms tick box, its words and page, the parts he switched off and "Add to cart" stay his */
    cart: withCartLook(cur.cart, look.cart),
    /* the product page's style; his "Buy it now" button and its words stay his */
    productPage: look.productPage ? { ...cur.productPage, style: look.productPage.style } : cur.productPage,
    /* the category title and rows; his filters and sorting stay his */
    categoryPage: withCategoryLook(cur.categoryPage, look.categoryPage),
    /* the side menu's order and switches; his headings, left-out items, switches he used and his own links stay his */
    drawer: drawerWithLook(cur.drawer, look.drawer),
    footer: his.footer,
  };
  return { ...cur, ...parts };
}

/* Inside the "look" parts, the switches that are how HIS store behaves, not how it looks, stay his whatever look is put on
   (a new switch of this kind goes on this list and is kept in its part's helper):
   - nav.suggest: search suggestions while typing (decision #25) (navWithLook)
   - header.showLanguage: the language button, which needs his words in both languages (headerWithLook)
   - cart: the terms tick box, its words and page, the parts he switched off, what follows "Add to cart" (withCartLook)
   - productPage: "Buy it now" and its words, the parts he switched off, "Only N left" (withThemeLook)
   - categoryPage: shoppers' filters and sorting (withCategoryLook)
   - identity: his logo, its size, the tab icon, the name's size and tagline, "Show the store logo" he set (identityWithLook)
   - drawer: his group headings, left-out items, switches he used (drawerWithLook) */
function navWithLook(cur: StorefrontConfig["nav"], look: StorefrontConfig["nav"], links: NavLink[]): StorefrontConfig["nav"] {
  /* (an older saved look may have none: as before, only his links) */
  const { suggest: _theirs, ...style } = look ?? ({} as Partial<StorefrontConfig["nav"]>);
  void _theirs;
  return { ...style, links: withNavKeys(links), ...(typeof cur.suggest === "boolean" ? { suggest: cur.suggest } : {}) };
}

/* The header with a look's switches (only real ones, true or false), its own background and text colours (a look with
   none has the plain header) and its see-through look over the cover (overCover: the cover comes with the look's
   sections, so it follows the look like the colours; a look without it has a solid header). A look with no header at all
   (saved by an older version) leaves his. */
function headerWithLook(cur: StorefrontConfig["header"], look: DesignLook["header"]): StorefrontConfig["header"] {
  if (!look || typeof look !== "object") return cur;
  const out: Record<string, unknown> = { ...cur };
  for (const [k, v] of Object.entries(look)) if (k in defaultConfig.header && k !== "showLanguage" && typeof v === "boolean") out[k] = v;
  if (look.overCover === true) out.overCover = true;
  else delete out.overCover;
  for (const k of ["background", "text"] as const) {
    const v = look[k];
    if (typeof v === "string" && v) out[k] = v;
    else delete out[k];
  }
  return out as StorefrontConfig["header"];
}

/* His identity with a look's way of drawing the store name: where it sits, its font and colour (a look with none draws the
   name in the theme's usual font and colour, so his are taken off), and whether the logo shows (`showLogo`). */
function identityWithLook(cur: StorefrontConfig["identity"], look: DesignLook["identity"], showLogo?: (theirs: boolean | undefined) => boolean): StorefrontConfig["identity"] {
  if (!look || typeof look !== "object") return cur;
  const { nameFont: _f, nameColor: _c, ...rest } = cur;
  void _f;
  void _c;
  return {
    ...rest,
    showLogo: showLogo ? showLogo(look.showLogo) : typeof look.showLogo === "boolean" ? look.showLogo : cur.showLogo,
    align: look.align === "start" || look.align === "center" || look.align === "end" ? look.align : cur.align,
    ...(typeof look.nameFont === "string" && look.nameFont ? { nameFont: look.nameFont } : {}),
    ...(typeof look.nameColor === "string" && look.nameColor ? { nameColor: look.nameColor } : {}),
  };
}

/* The side menu with a look's order and switches (see withDrawerLook). A look saved by hand or by an older version can hold
   anything: only the menu's known parts, each once, are taken; none: his menu stays as it is. */
function drawerWithLook(cur: StorefrontConfig["drawer"], look: DesignLook["drawer"]): StorefrontConfig["drawer"] {
  const known: DrawerItem["kind"][] = ["categories", "pages", "links", "custom"];
  const items = Array.isArray(look?.items) ? look.items.filter((x) => x && known.includes(x.kind)) : [];
  const theirs = items.filter((x, i, all) => all.findIndex((y) => y.kind === x.kind) === i);
  if (!theirs.length) return cur;
  return { ...cur, items: withDrawerLook(cur.items, theirs) };
}

/* «قائمة منسدلة» / "Dropdown menu" (owner, 16 Dec 2026): a header link that opens a panel under the header instead of
   leading somewhere. "categories": every category of the store, by itself (with the first product's picture and the
   number of products when he wants them); "links": the links he picked (categories, pages, parts of the page, web).
   Diwan's mega_menu switch off: the store shows it as a plain link (categoryLinks.ts withoutMegaMenu). */
/* Two levels (owner 16 Dec 2026, menu test #1): a link with links under it (`links`) is the heading of a column, like
   Shopify's "Towels" or "BY BENEFIT"; its own `link` (optional) makes the heading a link too. `image`: his own picture
   for the link, shown when the dropdown shows pictures (none: the product's or the category's picture). */
export type NavMenuSubLink = { id: string; label: Bi; link: string };
export type NavMenuLink = NavMenuSubLink & { image?: string; links?: NavMenuSubLink[] };
/* A picture beside the dropdown's links, with his own words and link ("NEW ARRIVALS", "SHOP ALL"): menu test #2 */
export type NavMenuCard = { id: string; image: string; label: Bi; link: string };
/* hide: the categories he left out of "All categories" (by name; menu test #6). cards: his pictures beside the links. */
/* look: "list" is a small list under the link (Heal's OUR BRAND: menu test #7) instead of the full-width panel (default) */
export type NavMenu = { kind: "categories" | "links"; pictures?: boolean; counts?: boolean; links?: NavMenuLink[]; hide?: string[]; cards?: NavMenuCard[]; look?: "panel" | "list" };
/** One link of the header: its words, where it leads, its own color, and its dropdown when it is one */
/* `key`: the link's own name, kept while it moves (the designer's "Needs English" tags follow it: designer/translations.ts);
   given (withNavKeys) on loading to a link of an older design (safeDesign.ts), and to a theme's links when they are put on */
/* `was`: the block it led to, while a theme without that block is on (`to` is then the products or the categories: themes.ts mergeNav) */
/* `by`: the mark of a link a theme brought (themes.ts "What is the theme's and what is the merchant's") */
export type NavLink = Bi & { key?: string; to?: string; color?: string; menu?: NavMenu; was?: string; by?: string };
/** The header's links, each with its own key: a link with none (an older design, a theme's link) is given one by its place,
    and two links never share one. The same links (the same object) when all have theirs. */
export function withNavKeys<T extends { key?: unknown }>(links: T[]): (T & { key: string })[] {
  const used = new Set<string>();
  let changed = false;
  const out = links.map((l, i) => {
    let key = typeof l.key === "string" && l.key ? l.key : `n${i}`;
    while (used.has(key)) key = `${key}x`;
    used.add(key);
    if (key === l.key) return l as T & { key: string };
    changed = true;
    return { ...l, key };
  });
  return changed ? out : (links as (T & { key: string })[]);
}
/** The most links one dropdown holds */
export const NAV_MENU_LINKS_MAX = 12;
/** The most links under one heading of a dropdown */
export const NAV_MENU_SUB_MAX = 12;
/** The most pictures beside a dropdown's links */
export const NAV_MENU_CARDS_MAX = 3;
/** The longest name of a dropdown's link */
export const NAV_MENU_NAME_MAX = 40;

/* A footer link of the merchant's own ("Contact us"): its words, where it leads (see linkProps), and whether it shows */
/* (`by`: as in NavLink) */
export type FooterTab = { id: string; label: Bi; link: string; visible: boolean; by?: string };

/* A column of the footer. The built-in ones ("pages", "contact", "social", "licenses", "about") follow their own data and switches;
   a "custom" one is the merchant's own: a title and his own links. The list is in the order they show.
   byHim: a column that shows his own details (see hisColumnKinds) was shown or hidden by him in the designer, not left as a theme
   set it (themes.ts mergeFooter). by: the mark of a title a theme brought (as in NavLink). */
export type FooterColumn = { id: string; kind: "about" | "pages" | "contact" | "social" | "licenses" | "custom"; visible: boolean; title?: Bi; links?: FooterTab[]; byHim?: boolean; by?: string };

const builtinColumns = ["about", "pages", "contact", "social", "licenses"] as const;

/* The built-in columns that show his own details: his about text, his info pages, his contact details and his social accounts.
   "Use this theme" tells him these stay (applyKeeps in themesContent.ts), so a theme never hides them: they follow his own switch
   (byHim) and are on when he never used it (themes.ts mergeFooter). Keep this list in step with that promise. */
const hisColumnKinds: readonly FooterColumn["kind"][] = ["about", "pages", "contact", "social"];
export const isHisColumn = (kind: FooterColumn["kind"]) => hisColumnKinds.includes(kind);

/** The columns of a footer in their order. A design saved before columns existed gets the usual five; a missing built-in one is added at the end. */
export function footerColumns(f: { columns?: FooterColumn[] }): FooterColumn[] {
  const out = (f.columns ?? []).filter((x) => x && x.id && ["about", "pages", "contact", "social", "licenses", "custom"].includes(x.kind));
  for (const k of builtinColumns) if (!out.some((x) => x.kind === k)) out.push({ id: k, kind: k, visible: true });
  return out;
}

export type StorefrontConfig = {
  /* custom: the merchant's own links in the menu (each with its words, its destination and its switch) */
  drawer: { items: DrawerItem[]; custom?: FooterTab[] };
  theme: {
    /* "" means: use the color the merchant picked when he set up the store */
    primary: string;
    background: string;
    text: string;
    /* "" means the same color as the text */
    titleColor: string;
    radius: "none" | "md" | "xl";
    font: ThemeFont;
    /* The font of titles ("" means the same as the text) */
    /* any font of the list, the title-only ones too ("": the store font) */
    headingFont: HeroFont;
    /* A second color for small accents: eyebrows, "view all" links, the pattern ("" means the store color) */
    accent: string;
    /* "pop": big heavy titles, and a colored line under "view all". "ornament": centered titles with three small diamonds above */
    titleStyle: "bold" | "light" | "pop" | "ornament";
    /* Slanted words in the sections' titles («كلمات مائلة» / "Slanted words"): none (default), the last word only, or the whole title */
    titleSlant?: "none" | "last" | "all";
    /* The buttons on the big picture and the banners («الأزرار» / "Buttons"): their shape (none: the corners' choice) and the
       color of the ones that are white otherwise (none: white). "auto", "plain" and a "bold" title are what a merchant
       picked; a design that lacks the setting keeps its theme's own look (ownChoices.ts) */
    buttonShape?: "round" | "soft" | "slight" | "square" | "auto";
    /* "spaced": those buttons' words are thin, spaced capitals (Arabic: thin only, as its letters stay joined) */
    buttonText?: "spaced" | "plain";
    /* "regular": every title in the titles font at its plain weight, instead of heavy (globals.css [data-sf-titles]) */
    titleWeight?: "regular" | "medium" | "bold";
    /* The titles and the product cards fade in as the shopper scrolls to them (globals.css [data-sf-reveal]) */
    reveal?: boolean;
    /* the touches of its theme, kept while he edits (none: a design of his own) */
    fx?: ThemeFx[];
    buttonColor?: string;
    /* hairlines: a thin line in the store color under the header and over the footer */
    hairlines?: boolean;
    /* The prices: like the page's language (default), always Arabic (٢٤ د.أ) or always English (24 JOD) */
    prices?: "auto" | "ar" | "en";
    /* The size of the titles of the sections ("Collections", "Best sellers" ...) */
    sectionTitleSize?: number;
    /* Where the titles of the sections sit: at the start of the row (default) or in the middle */
    titleAlign?: "start" | "center";
    spacing: "normal" | "airy";
    /* The color of the sale badges, sale prices and the basket count ("" means the store color) */
    saleColor?: string;
  };
  /* The header's menu: a button that opens the side menu, or a row of links in the middle of the header */
  /* A link can go to a part of the page: `to` is the id of a section, or "footer" (the contact details) */
  /* style "pill": the logo in a dark pill, the links in a white pill (the first one is the active one), and a round basket button */
  /* place "start": with the name in the middle, the links sit at the start of the header row instead of under it.
     cartLook "text": the saved items and the basket are written as words, "Saved · Cart (2)".
     A link can have a color of its own ("" or none: the header's usual color) */
  /* searchLook (the header with the sidebar button): the search as a full bar, or an icon beside the basket that opens it.
     None chosen: an icon when the store name is in the middle, a bar otherwise. */
  /* A link can be a dropdown (`menu`, owner 16 Dec 2026: components/storefront/MegaMenu.tsx): then `to` is where its
     "View all" leads (none: the products). A link's `to` (and any other link of the design) can name a category of the
     store: "cat:<name>" (see categoryLinks.ts). */
  /* (`by`: what the theme in use put in the links, themes.ts navPut; `made`: a print of the look it was put on with, themes.ts lookPrint) */
  nav: { style: "button" | "links" | "pill"; links: NavLink[]; by?: string; made?: string; activeColor?: string; cartColor?: string; place?: "below" | "start"; cartLook?: "icon" | "text"; searchLook?: "bar" | "icon"; /* the full search bar: its width, and whether it sits in the middle of the header or beside the basket */ searchSize?: "small" | "medium" | "large"; searchPlace?: "middle" | "cart"; /* «اقتراحات أثناء الكتابة» / "Suggestions while typing" (decision #25): up to 5 matching products drop under every search box as the shopper types, with "See all results"; the full results show on Enter (none: on; off: the results follow the typing, as before) */ suggest?: boolean; /* the header with the sidebar button: the basket shows the total beside its icon (default yes) */ cartTotal?: boolean; /* the links header: the saved (favourites) button beside the basket (default yes) */ showSaved?: boolean };
  /* A faint pattern behind the page and a big word behind the picture tiles, both in the accent color */
  texture: { pattern: PatternKey; watermark: Bi; /* where the pattern shows (default: under the cover), how strong it is, and whether it fades toward the bottom (default: yes) */ area?: "all" | "below" | "top"; strength?: "light" | "medium" | "strong"; fade?: boolean };
  /* showLanguage: a button in the header that lets visitors switch the store between Arabic and English. Off by default:
     when he turns it on he must write his titles and texts in the other language too. While Diwan's store_english switch
     is on it follows the store's language, «لغة المتجر» / "Store language" (storeLanguage: "ar" | "en" | "both", none in a
     design from before it: components/storeEnglish.ts designLanguage): on for both, off for a store in one language. */
  /* background, text: the header bar's own color and the color of its words and links («ألوان رأس الصفحة» / "Header colors").
     "" or none: the page's background and text, as before. Words that would not read on the bar get an automatic color. */
  header: { showMenu: boolean; showSearch: boolean; showUser: boolean; showCart: boolean; showLanguage: boolean; storeLanguage?: StoreLanguage; sticky: boolean; background?: string; text?: string; /* «رأس شفاف فوق الغلاف» / "See-through over the cover": on the home page the header sits over an edge-to-edge cover with white words, and turns solid once the shopper scrolls (only where coverUnderHeader) */ overCover?: boolean; /* the bar at the bottom of a phone, in a theme that has one (theme.fx bottomBar): on unless he turns it off */ phoneBar?: boolean };
  /* favicon: the small icon in the browser tab, a small data URL kept in this browser */
  /* nameFont, nameColor: the store name in a font and a color of its own (header and footer). tagline: a small line under the name,
     with its own font and color (none: thin and slanted, in the accent color) */
  /* showName: the store name beside the logo (off: the logo stands alone; with no logo the name always shows) */
  /* align: where the logo and name sit in the header. "start" is the side the language reads from (the right in Arabic, the left
     in English), "end" the other side; the header's buttons move to the side the name leaves free */
  /* showLogoByHim: "Show the store logo" was turned on or off by him in the designer, not left as a theme set it (themes.ts keptShowLogo) */
  identity: { showLogo: boolean; showLogoByHim?: boolean; showName?: boolean; align: "start" | "center" | "end"; logo: LogoConfig; favicon: string; nameFont?: HeroFont; nameColor?: string; /* the store name's size in the header, in px (none: the theme's) */ nameSize?: number; /* the logo's height in the header, in px (none: 40); a wide picture keeps its shape */ logoSize?: number; tagline?: Bi; taglineFont?: HeroFont; taglineColor?: string };
  sections: SectionConfig[];
  /* A picture, GIF or looping video behind the whole page. The file itself is kept in the browser's
     media storage under `media`. `veil` is how much of the page color covers it, so text stays readable. */
  pageBackground: { kind: "none" | "image" | "video"; media: string; name: string; size: number; veil: number; /* while the page shows its color ("none") and the file stays attached: what the file is */ was?: "image" | "video"; /* the part of the picture or video that stays in view */ pos?: PicPos };
  /* A thin bar above the header with a short message */
  announcement: { show: boolean; messages: AnnouncementMessage[]; motion: "fade" | "ticker"; seconds: number; /* how fast the ticker slides (none: normal) */ speed?: "slow" | "normal" | "fast";
    /* arrows: ‹ › buttons at the ends of the message, so a visitor can go to the next or the last one (one at a time, 2 messages or more).
       links: up to BAR_LINKS_MAX links at the start side of the bar (a computer only; a phone has no room). social: the store's
       social accounts (from the footer's) at the other side. The bar shows with only links or accounts too. */
    arrows?: boolean; links?: BarLink[]; social?: boolean };
  /* What each product card shows. No stars: products have no reviews stored, so a card never shows a rating until
     product reviews exist (owner, decision #13, 17 Dec 2026); no switch or sample stars either. */
  cards: {
    showName: boolean;
    showCategory: boolean;
    showPrice: boolean;
    showOldPrice: boolean;
    showBadge: boolean;
    showStock: boolean;
    showHeart: boolean;
    showAdd: boolean;
    /* Pressing a product opens its own page */
    openPage: boolean;
    /* The product's notes line (for example "rose · musk · incense"). Never drawn on a card (owner, 8 Nov): kept so saved designs read */
    showNotes: boolean;
    /* «سطر قصير» / "Short line": the product's short description (its notes line) under its name on the card (none: off;
       owner, decision #14, 17 Dec 2026). Its own switch, so a theme that saved showNotes on does not turn it on. */
    showShort?: boolean;
    /* On a computer, the product's second picture shows while the mouse is over its card (a product with one picture keeps it) */
    hoverImage?: boolean;
    /* The product's brand, a small line above its name (a product with no brand shows none) */
    showBrand?: boolean;
    /* The dots of a product's colours under its name (none chosen: shown) */
    showColours?: boolean;
    image: "portrait" | "square" | "wide";
    style: "shadow" | "outline" | "flat" | "pop";
    /* "row" puts the name on one side and the price on the other */
    info: "stack" | "row" | "center";
    /* "plus": a round + button instead of the wide "add to cart" button */
    /* "hover": the wide button on the picture itself, shown under the mouse (always there on a touch screen) */
    add: "wide" | "plus" | "hover";
    /* The color of the price ("" means the text color) */
    priceColor: string;
    /* The color of the round + button */
    addColor?: string;
  };
  /* How the basket looks (see Cart.tsx). A design saved before it was kept has none: the side panel. */
  /* after: what happens when a shopper presses "Add to cart" ("box": a small "Added to your cart" box with "View cart",
     the default; "open": the cart opens; "stay": only the button changes, as before). terms: a tick box «أوافق على
     الشروط» the shopper must tick before placing the order (off unless he turns it on), with his own words (empty: the
     store's own) and the page of his it opens (an info page id; none: no link) */
  cart?: { style: CartStyle; /* the "luxe" cart fills the whole screen, as a page of its own (globals.css [data-sf-cart]) */ full?: boolean; /* with full: the page sits under the store's own header, wide, with a "Home / Cart" line and the code and the sums in cards of their own (globals.css [data-sf-cartpage]) */ page?: boolean; /* the parts of the cart he switched off (none: all show) */ off?: CartPart[]; after?: CartAfter; terms?: boolean; termsText?: Bi; termsPage?: number };
  /* How the page of a product looks (see ProductPage.tsx). A design saved before it was kept has none: the classic page. */
  /* buyNow: a «اشترِ الآن» / "Buy it now" button under the add button (off unless he turns it on), with his own words
     for it (empty: the store's own "Buy it now"); off: the parts of the product page he switched off (none: all show) */
  /* few: «بقي N فقط» / "Only N left" under the price when the product (its chosen size or colour) has this many or fewer
     in stock (none: 5, as before it could be set; 0: never said). It comes from the stock he keeps, nothing invented. */
  productPage?: { style: ProductPageStyle; buyNow?: boolean; buyNowText?: Bi; off?: ProductPagePart[]; few?: number };
  /* The blocks of the store's other pages, each list its own (the home page's are `sections`): shown under the product on
     a product page, under the products of a category page, and under the results of a search. Built in the designer
     like the home page's blocks. A design saved before has none. */
  pageBlocks?: Partial<Record<BlockPage, SectionConfig[]>>;
  /* The category page and the search results: shoppers' filters (which ones show) and sorting, each on or off (filters.ts).
     A design saved before it was kept has none: both on, every filter shown. */
  categoryPage?: CategoryPageConfig;
  /* The designer's «يحتاج ترجمة» / "Needs English" tags (owner, 17 Dec 2026, decisions #11 and #66): the texts whose other
     language was changed since this language was last written, each by its place and a fingerprint of its words
     (designer/translations.ts markNeeds). The words are kept, never emptied; the tag goes when he writes this language. The
     store itself never reads it. */
  needsLang?: { en?: string[]; ar?: string[] };
  /* Words the store uses in small places. An empty text falls back to the built-in wording. */
  texts: StoreTexts;
  footer: {
    showLogo: boolean;
    showLinks: boolean;
    showContact: boolean;
    showSocial: boolean;
    /* «زر العودة للأعلى» / "Back to top button": a small round arrow at the bottom corner of every page once the shopper
       has scrolled down, that takes him back to the top (none: off) */
    backToTop?: boolean;
    /* the merchant's own links, shown with the pages of the store */
    tabs?: FooterTab[];
    /* the columns of the footer, in their order (see footerColumns) */
    columns?: FooterColumn[];
    /* what the theme in use put in the columns (themes.ts footerPut) */
    by?: string;
    /* the size of the footer's texts, in px (empty: the theme's own size) */
    sizes?: { title?: number; text?: number; name?: number };
    /* The titles of the footer's columns. A title left empty shows the default word. */
    labels?: { pages: Bi; contact: Bi; follow: Bi; licenses: Bi };
    /* In the footer's bottom row: the marks of the ways to pay the store takes now (its checkout's: never one that is only
       "coming soon"), and a button that switches the store between Arabic and English (a store with English only). The marks are
       on by default (owner's decision #58: a store shows the ways to pay it takes, until he turns them off); the language
       button is off by default. */
    showPays?: boolean;
    showLanguage?: boolean;
    /* "simple": one row with the name, the links and the copyright line */
    style: "full" | "simple";
    /* Footer colors ("" means a soft tint of the store color) */
    background: string;
    text: string;
    about: Bi;
    email: string;
    address: Bi;
    whatsapp: string;
    telegram: string;
    /* The store's registration, shown as a small badge. It is what the merchant writes; nothing checks it. */
    /* `label` is what he writes when the kind is "other": the name of that registration or license */
    certificate: { kind: "commercial" | "license" | "other"; number: string; url: string; logo: string; label: string };
    /* his other licenses, shown after the first (certificate) in the same column: up to MAX_LICENSES in all (owner, 17 Dec
       2026). Missing in designs saved before: none. */
    moreCertificates?: { kind: "commercial" | "license" | "other"; number: string; url: string; logo: string; label: string }[];
    social: { instagram: string; facebook: string; x: string; youtube: string; snapchat: string; tiktok: string };
  };
};

const none: Bi = { en: "", ar: "" };

export const defaultConfig: StorefrontConfig = {
  theme: { primary: "", background: "#f5f4f6", text: "#1f0433", titleColor: "", radius: "xl", font: "readex", headingFont: "", accent: "", titleStyle: "bold", spacing: "normal" },
  nav: { style: "button", links: [] },
  drawer: { items: [{ kind: "categories", visible: true }, { kind: "pages", visible: true }, { kind: "links", visible: true }, { kind: "custom", visible: true }], custom: [] },
  texture: { pattern: "none", watermark: { en: "", ar: "" } },
  header: { showMenu: true, showSearch: true, showUser: true, showCart: true, showLanguage: false, sticky: true },
  identity: { showLogo: true, align: "start", logo: { kind: "auto", sample: "shop", image: "" }, favicon: "" },
  sections: [
    {
      id: "hero",
      type: "hero",
      visible: true,
      settings: {
        title: { en: "Everything you love, in one place", ar: "كل ما تحبه في مكان واحد" },
        subtitle: { en: "Fresh picks, fair prices and quick delivery across Jordan.", ar: "منتجات مختارة بعناية وأسعار عادلة وتوصيل سريع في كل أنحاء الأردن." },
        button: { en: "Shop now", ar: "تسوّق الآن" },
        backgrounds: [{ kind: "color", color: "", image: "" }],
        autoplay: true,
        seconds: 5,
        showCards: true,
        layout: "banner",
        photo: "",
        photoSide: "start",
      },
    },
    {
      id: "perks",
      type: "perks",
      visible: true,
      settings: {
        items: [
          { icon: "truck", title: { en: "Fast delivery", ar: "توصيل سريع" }, desc: { en: "Irbid, Amman and Salt", ar: "إربد وعمّان والسلط" } },
          { icon: "shield", title: { en: "Secure payment", ar: "دفع آمن" }, desc: { en: "Cards, CliQ or cash", ar: "بطاقة أو كليك أو نقدًا" } },
          { icon: "returns", title: { en: "Easy returns", ar: "إرجاع سهل" }, desc: { en: "Within 7 days", ar: "خلال 7 أيام" } },
        ],
      },
    },
    { id: "featured", type: "featured", visible: true, settings: { title: { en: "Featured picks", ar: "منتجات مميزة" }, count: 4 } },
    { id: "discounts", type: "discounts", visible: true, settings: { title: { en: "Deals this week", ar: "تخفيضات الأسبوع" }, count: 4 } },
    { id: "products", type: "products", visible: true, settings: { title: { en: "All products", ar: "كل المنتجات" }, columns: 4, showFilters: true } },
    /* Starts with no reviews, so a new store never shows invented ones */
    { id: "reviews", type: "reviews", visible: true, settings: { title: { en: "Customer reviews", ar: "آراء العملاء" }, items: [] } },
  ],
  pageBackground: { kind: "none", media: "", name: "", size: 0, veil: 60 },
  announcement: {
    show: false,
    /* Dark bar, white words (textColor "" reads white on it) */
    messages: [{ text: { en: "", ar: "" }, link: "", color: "#1f0433", textColor: "" }],
    motion: "fade",
    seconds: 4,
  },
  cards: { showName: true, showCategory: true, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: true, showAdd: true, openPage: true, showNotes: false, image: "portrait", style: "shadow", info: "stack", add: "wide", priceColor: "" },
  cart: { style: "drawer" },
  productPage: { style: "classic" },
  categoryPage: { filters: true, sort: true, show: [...FILTER_KEYS] },
  texts: Object.fromEntries(textKeys.map((k) => [k, { ...none }])) as StoreTexts,
  footer: {
    showLogo: true,
    showLinks: true,
    showContact: true,
    showSocial: true,
    showPays: true,
    style: "full",
    background: "",
    text: "",
    about: { ...none },
    email: "",
    /* Every store is in Jordan, so the address starts as Jordan. He can add a city or street. */
    address: { en: "Jordan", ar: "الأردن" },
    whatsapp: "",
    telegram: "",
    certificate: { kind: "commercial", number: "", url: "", logo: "", label: "" },
    social: { instagram: "", facebook: "", x: "", youtube: "", snapchat: "", tiktok: "" },
  },
};

export const radiusValue: Record<StorefrontConfig["theme"]["radius"], string> = { none: "0px", md: "12px", xl: "24px" };

/* A new free-text element starts with a friendly welcome. The merchant can write his own or pick a sample. */
export function newTextSection(id: string): SectionConfig {
  return {
    id,
    type: "text",
    visible: true,
    settings: {
      title: { en: "Welcome to our store", ar: "أهلًا بك في متجرنا" },
      body: { en: "Have a look around. If you have a question about anything we sell, write to us and we will help.", ar: "تصفّح منتجاتنا على راحتك، وإن كان لديك سؤال عن أي منتج فراسلنا وسنساعدك." },
      align: "center",
      tint: false,
    },
  };
}

/* A new product collection: the merchant names it and picks the products and how many show. */
export function newCollection(id: string): SectionConfig {
  return { id, type: "collection", visible: true, settings: { title: { en: "Our picks for you", ar: "اختياراتنا لك" }, productIds: [], count: 4, columns: 4 } };
}

/* A new animated-pictures element starts empty: he adds his own pictures or GIFs. */
export function newSlides(id: string): SectionConfig {
  return { id, type: "slides", visible: true, settings: { slides: [], autoplay: true, seconds: 5, ratio: "wide" } };
}

/* The fonts a merchant can pick for his store. "" means the platform's own font (Readex Pro). The others are loaded
   in the app layout (all are open-licensed) and used through these CSS variables. */
export const fontFamily: Record<ThemeFont, string> = {
  readex: "var(--font-sans), sans-serif",
  plex: "var(--font-plex), var(--font-sans), sans-serif",
  elegant: "var(--font-elegant-latin), var(--font-elegant-ar), Georgia, serif",
  cairo: "var(--font-cairo), sans-serif",
  tajawal: "var(--font-tajawal), sans-serif",
  baloo: "var(--font-baloo), var(--font-sans), sans-serif",
  messiri: "var(--font-messiri), var(--font-sans), sans-serif",
  almarai: "var(--font-almarai), var(--font-sans), sans-serif",
  kufi: "var(--font-kufi), var(--font-sans), sans-serif",
  fraunces: "var(--font-fraunces), var(--font-elegant-ar), Georgia, serif",
  instrument: "var(--font-instrument), var(--font-plex), var(--font-sans), sans-serif",
  inter: "var(--font-inter), var(--font-plex), var(--font-sans), sans-serif",
  newsreader: "var(--font-newsreader), var(--font-elegant-ar), Georgia, serif",
  mono: "var(--font-mono-store), var(--font-plex), var(--font-sans), monospace",
  prompt: "var(--font-prompt), var(--font-sans), sans-serif",
  work: "var(--font-work), var(--font-plex), var(--font-sans), sans-serif",
  geist: "var(--font-geist), var(--font-plex), var(--font-sans), sans-serif",
  harmattan: "var(--font-harmattan), var(--font-sans), sans-serif",
  oswald: "var(--font-oswald), var(--font-cairo), var(--font-sans), sans-serif",
  archivo: "var(--font-archivo), var(--font-plex), var(--font-sans), sans-serif",
  rubik: "var(--font-rubik), var(--font-sans), sans-serif",
  vazir: "var(--font-vazir), var(--font-sans), sans-serif",
  epilogue: "var(--font-epilogue), var(--font-plex), var(--font-sans), sans-serif",
};

/* A new picture-tiles element starts empty: he adds his own pictures. */
export function newTiles(id: string): SectionConfig {
  return { id, type: "tiles", visible: true, settings: { title: { en: "", ar: "" }, items: [], columns: 4 } };
}

/* A new store-perks element added from "Add element": the usual secure payment (it follows the ways to pay the store
   has, promises.ts perkLineWith) and words that promise nothing the store didn't decide (designer notes: a new block
   said "Easy returns – within 7 days"). The default design's perks stay as they were. */
export function newPerks(id: string): SectionConfig {
  return {
    id,
    type: "perks",
    visible: true,
    settings: {
      items: [
        { icon: "shield", title: { en: "Secure payment", ar: "دفع آمن" }, desc: { en: "Cards, CliQ or cash", ar: "بطاقة أو كليك أو نقدًا" } },
        newPerk(),
        { icon: "gift", title: { en: "Picked with care", ar: "مختارة بعناية" }, desc: { en: "Products we stand behind", ar: "منتجات نثق بها" } },
      ],
    },
  };
}
/** A perk added to the list: sample words in both languages, so it shows at once (he writes his own over them) */
export const newPerk = (): Perk => ({ icon: "chat", title: { en: "Here to help", ar: "نحن هنا لمساعدتك" }, desc: { en: "Ask us about any product", ar: "اسألنا عن أي منتج" } });

/** A banner added to the list: the same sample words as the first one, its button with no link of its own: a banner button
    with none leads to the products drawn at that moment (decision #39, sections.tsx ctx.shop), so it never keeps the id of
    a block he later switches off or shows at one size only */
export const newBanner = (): Banner => ({ image: "", title: { en: "New collection", ar: "مجموعة جديدة" }, text: { en: "Discover what is new in our store.", ar: "اكتشف الجديد في متجرنا." }, button: { en: "Shop now", ar: "تسوّق الآن" }, link: "" });

/** The pictures of a color card, each with its own place in its frame: the main one first (kept while it is empty), then the
    extra ones that have a picture. An extra one left empty takes only itself out, never the next one's place. */
export const bannerPics = (b: Pick<Banner, "image" | "pos" | "images" | "imagesPos">): { src: string; pos?: PicPos }[] => [
  { src: b.image, pos: b.pos },
  ...(b.images ?? []).map((src, k) => ({ src, pos: b.imagesPos?.[k] ?? undefined })).filter((x) => !!x.src),
];

/** The words and colors new colored buttons take in turn ("New", "Best sellers", "Offers", "Gifts") */
const CHIP_SAMPLES: { label: Bi; color: string }[] = [
  { label: { en: "New", ar: "جديد" }, color: "#ff8fb1" },
  { label: { en: "Best sellers", ar: "الأكثر طلبًا" }, color: "#c9b6ff" },
  { label: { en: "Offers", ar: "عروض" }, color: "#ffe36e" },
  { label: { en: "Gifts", ar: "هدايا" }, color: "#b9f3d0" },
];
/** A colored button added to the row: the next sample words and color in turn, leading to `to` (a theme's own design).
    The designer's new ones have none (owner, 19 Dec 2026): hidden from customers until he picks where each goes. */
export const newChip = (n: number, key: string, to = "") => ({ key, label: { ...CHIP_SAMPLES[n % CHIP_SAMPLES.length].label }, color: CHIP_SAMPLES[n % CHIP_SAMPLES.length].color, link: to });

/* A new promo-banners element starts with one banner he can fill in. */
export function newBanners(id: string): SectionConfig {
  return {
    id,
    type: "banners",
    visible: true,
    settings: {
      items: [newBanner()],
    },
  };
}

/** The usual size of the sections' titles: his, or the title style's own */
export const sectionTitleSizeOf = (theme: Pick<StorefrontConfig["theme"], "sectionTitleSize" | "titleStyle">): number =>
  theme.sectionTitleSize ?? (theme.titleStyle === "light" ? 34 : theme.titleStyle === "pop" || theme.titleStyle === "ornament" ? 44 : 24);

/* The expressive fonts a banner title can use. "default" is the titles font of the store. */
export const displayFamily: Record<DisplayFont, string> = {
  default: "var(--sf-heading)",
  ruqaa: "var(--font-ruqaa), var(--font-elegant-ar), serif",
  lemonada: "var(--font-lemonada), var(--font-sans), sans-serif",
  amiri: "var(--font-elegant-ar), serif",
};

/* A new words ribbon: a dark strip of short words about the store; starts with words that fit any kind of store, in Bastah's
   Dark with Lavender tint words */
export function newRibbon(id: string): SectionConfig {
  return {
    id,
    type: "ribbon",
    visible: true,
    settings: { items: [{ en: "New arrivals", ar: "وصل حديثًا" }, { en: "Best sellers", ar: "الأكثر مبيعًا" }, { en: "Fast delivery", ar: "توصيل سريع" }, { en: "Easy returns", ar: "إرجاع سهل" }], background: "#1f0433", color: "#dcc6ff" },
  };
}

/* The font family of the hero title. Empty: the titles font of the store. */
export function heroTitleFamily(key?: HeroFont): string {
  if (!key) return "var(--sf-heading)";
  if (key === "ruqaa" || key === "lemonada" || key === "amiri") return displayFamily[key];
  return fontFamily[key];
}

/* The font of the store's titles: the titles font he picked, or else the store font */
export function headingFamily(theme: Pick<StorefrontConfig["theme"], "font" | "headingFont">): string {
  return theme.headingFont ? heroTitleFamily(theme.headingFont) : fontFamily[theme.font] ?? fontFamily.readex;
}

/* Every font a merchant can pick, in one list that every font picker of the designer shows (store font, titles, the cover's
   title, the store name, the small line under it, a section's title).
   latin: it also writes English letters. The English pickers leave out the fonts that write Arabic only, since English text
   would fall back to another font. noAr: in Arabic it writes exactly like another font of the list, so the Arabic pickers
   leave it out. titles: a display font, for titles only (never the store's body text).
   A font already picked always shows, so it can be seen and changed. */
type FontKey = Exclude<HeroFont, "">;
export type FontChoice = { key: FontKey; name: Bi; latin: boolean; noAr?: boolean; titles?: boolean };
export const storeFonts: FontChoice[] = [
  { key: "readex", name: { en: "Readex (default)", ar: "ريديكس (الافتراضي)" }, latin: true },
  { key: "plex", name: { en: "IBM Plex Arabic", ar: "آي بي إم بلكس" }, latin: true },
  { key: "cairo", name: { en: "Cairo", ar: "القاهرة" }, latin: true },
  { key: "tajawal", name: { en: "Tajawal", ar: "تجوال" }, latin: true },
  { key: "kufi", name: { en: "Noto Kufi", ar: "نوتو كوفي" }, latin: true },
  { key: "baloo", name: { en: "Baloo (playful)", ar: "بالو (مرح)" }, latin: true },
  { key: "messiri", name: { en: "El Messiri (elegant)", ar: "المسيري (أنيق)" }, latin: true },
  /* English letters in Cormorant Garamond, Arabic letters in Amiri */
  { key: "elegant", name: { en: "Cormorant (elegant)", ar: "أميري (أنيق)" }, latin: true },
  /* English letters only; Arabic ones in Amiri and IBM Plex, which the Arabic pickers already offer */
  { key: "fraunces", name: { en: "Fraunces (warm serif)", ar: "فرونسس (إنجليزي)" }, latin: true, noAr: true },
  { key: "instrument", name: { en: "Instrument Sans (modern)", ar: "إنسترومنت (إنجليزي)" }, latin: true, noAr: true },
  { key: "inter", name: { en: "Inter (clean)", ar: "إنتر (إنجليزي)" }, latin: true, noAr: true },
  { key: "newsreader", name: { en: "Newsreader (newspaper)", ar: "نيوزريدر (إنجليزي)" }, latin: true, noAr: true },
  { key: "mono", name: { en: "Roboto Mono (typewriter)", ar: "روبوتو مونو (إنجليزي)" }, latin: true, noAr: true },
  { key: "prompt", name: { en: "Prompt (wide)", ar: "برومت (إنجليزي)" }, latin: true, noAr: true },
  { key: "work", name: { en: "Work Sans (sturdy)", ar: "وورك سانس (إنجليزي)" }, latin: true, noAr: true },
  { key: "geist", name: { en: "Geist (sharp)", ar: "جيست (إنجليزي)" }, latin: true, noAr: true },
  { key: "harmattan", name: { en: "Harmattan (soft)", ar: "هارمتان (ناعم)" }, latin: true },
  { key: "rubik", name: { en: "Rubik (rounded)", ar: "روبيك (مستدير)" }, latin: true },
  { key: "vazir", name: { en: "Vazirmatn (calm)", ar: "وزير (هادئ)" }, latin: true },
  { key: "epilogue", name: { en: "Epilogue (bold titles)", ar: "إبيلوغ (إنجليزي)" }, latin: true, noAr: true },
  { key: "archivo", name: { en: "Archivo (sturdy)", ar: "أركيفو (إنجليزي)" }, latin: true, noAr: true },
  { key: "oswald", name: { en: "Oswald (tall)", ar: "أوزوالد (إنجليزي)" }, latin: true, noAr: true },
  { key: "almarai", name: { en: "Almarai (light)", ar: "المراعي (خفيف)" }, latin: false },
  { key: "amiri", name: { en: "Amiri (classic)", ar: "أميري (كلاسيكي)" }, latin: true, noAr: true, titles: true },
  { key: "ruqaa", name: { en: "Aref Ruqaa (royal)", ar: "رقعة (ملكي)" }, latin: true, titles: true },
  { key: "lemonada", name: { en: "Lemonada (round)", ar: "ليمونادا (مستدير)" }, latin: true, titles: true },
];

/* The fonts a picker offers in a language. text: a picker for the store's body text, so no title-only fonts. */
export function fontChoices(lang: "en" | "ar", picked?: string, text = false): FontChoice[] {
  return storeFonts.filter((f) => f.key === picked || (!(text && f.titles) && (lang === "en" ? f.latin : !f.noAr)));
}

/* A new row of colored chips (quick categories). Each chip has its own color and sits a little tilted. */
export function newChips(id: string, /* where every chip leads at first (a theme's own design); none: hidden until he picks */ to = ""): SectionConfig {
  return {
    id,
    type: "chips",
    visible: true,
    settings: {
      items: [0, 1, 2, 3].map((n) => newChip(n, `c${n + 1}`, to)),
    },
  };
}

/* A new newsletter block: a dark block with a title, a line of text and an email field. The sign-ups are kept
   for the merchant (server/storeSignups.ts). */
export function newNewsletter(id: string): SectionConfig {
  const bi = (en: string, ar: string): Bi => ({ en, ar });
  return {
    id,
    type: "newsletter",
    visible: true,
    settings: {
      title: bi("Join our club", "انضم لنادينا"),
      accentWord: bi("club", "لنادينا"),
      /* no discount he never offered (designer notes): only what any store can send */
      text: bi("New arrivals and news from the store, straight to your inbox", "وصل حديثًا وأخبار المتجر، مباشرة إلى بريدك"),
      button: bi("Subscribe", "اشترك"),
      placeholder: bi("Your email", "إيميلك"),
      thanks: bi("Thank you! We will be in touch.", "شكرًا! سنتواصل معك."),
      background: "#2b1b47",
      accent: "#ffe36e",
      buttonColor: "#ffe36e",
    },
  };
}

/** One row of «صفوف تُفتح وتُغلق» / "Rows that open and close": its heading and the text it opens to */
export type FaqRow = { q: Bi; a: Bi };
export const FAQ_ROWS_MAX = 30;
/* The most a list holds, one number for the designer's control and for what is kept of a saved design (safeDesign.ts):
   products picked for a row (Featured, Pinned), products and categories of a product grid or of one of its tabs, products
   kept for the cover's cards (hidden ones included), and the blocks of a page */
export const ROW_PICKS_MAX = 48;
export const GRID_PICKS_MAX = 100;
export const GRID_CATEGORIES_MAX = 30;
export const HERO_PICKS_MAX = 24;
export const SECTIONS_MAX = 60;
/* A new block of rows that open and close: no title, one row whose heading he writes over and whose text is empty (an
   empty row is not shown to customers, and the designer says so), so nothing it says is promised before he writes it */
export function newFaq(id: string): SectionConfig {
  return { id, type: "faq", visible: true, settings: { title: { en: "", ar: "" }, items: [{ q: { en: "", ar: "" }, a: { en: "", ar: "" } }], firstOpen: false } };
}

/* A new video block: no link yet (the designer asks for one), plays when pressed, wide */
export function newVideo(id: string): SectionConfig {
  return { id, type: "video", visible: true, settings: { title: { en: "", ar: "" }, text: { en: "", ar: "" }, link: "", quiet: false, ratio: "wide" } };
}

/* A new contact form: a title, a line of text, and the fields a visitor fills (name, email, phone, message) */
export function newContact(id: string): SectionConfig {
  const bi = (en: string, ar: string): Bi => ({ en, ar });
  return {
    id,
    type: "contact",
    visible: true,
    settings: {
      title: bi("Contact us", "تواصل معنا"),
      text: bi("Send us a message and we'll get back to you soon.", "أرسل لنا رسالة وسنرد عليك قريبًا."),
      button: bi("Send", "إرسال"),
      thanks: bi("We got your email! We'll be in touch soon.", "وصلنا ايميلك بنتواصل معك قريبا!"),
      phone: true,
    },
  };
}

/* ---------------- Links to pages the store does not have ---------------- */

/* A ready theme's sample pages (9100 to 9699) are not in a merchant's store */
export const samplePageId = (id: number) => id >= 9100 && id < 9700;
export const pageIdOf = (link: string) => (/^page:\d+$/.test((link ?? "").trim()) ? Number(link.trim().slice(5)) : null);
/* A page of the store, as the links need it */
export type PageRef = { id: number; title: Bi; type?: number; published?: boolean };
const pageTopics: [string, RegExp][] = [
  ["contact", /contact|تواصل|اتصل/i],
  ["about", /about|من نحن|قصتنا/i],
  ["returns", /return|exchange|refund|استرجاع|استبدال|إرجاع/i],
  ["shipping", /shipping|delivery|شحن|توصيل/i],
  ["sizes", /\bsizes?\b|مقاس/i],
  ["care", /\bcar(e|ing)\b|عناية/i],
  ["faq", /faq|questions|أسئلة/i],
  ["privacy", /privacy|خصوصية/i],
  ["terms", /terms|conditions|أحكام|شروط/i],
];
const pageTopicOf = (words: string[]) => pageTopics.find(([, re]) => words.some((w) => re.test(w)))?.[0] ?? null;
const sameWord = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** His page that a link with these words should lead to: one of the same title, then one of the same kind (a returns page for
    "Returns"). With no shipping page, the returns policy is the closest; `near` says it was taken that way. */
export function matchPage(words: string[], live: PageRef[]): { page: PageRef; near: boolean } | undefined {
  const w = words.filter((x) => !!x?.trim());
  const same = live.find((p) => w.some((x) => sameWord(x, p.title.en ?? "") || sameWord(x, p.title.ar ?? "")));
  if (same) return { page: same, near: false };
  const topic = pageTopicOf(w);
  const kind = topic ? live.find((p) => pageTopicOf([p.title.en, p.title.ar]) === topic) : undefined;
  if (kind) return { page: kind, near: false };
  const near = topic === "shipping" ? live.find((p) => p.type === 1) : undefined;
  return near ? { page: near, near: true } : undefined;
}

/** Where a link that led nowhere goes instead: the products of the home page (the grid, then any block of products), else nowhere.
    Only a block customers see is ever it: one he switched off never is, at any size. `compact` given: the store as drawn
    now (only a block drawn at this size, drawnAt). None given (the designer's panels, a link written into the design): a
    block drawn at both sizes first, else one drawn at either. `empty`: whether customers see a block as empty with the
    store's products (sections.tsx emptyForCustomers: Featured with nothing picked, Deals with no sale, Tiles with every
    target gone), which the store does not draw: never it, so Shop now never leads to nothing. The designer's preview asks
    with its previewed size like the store (never "every block that is on"), so its Shop now leads where the store's does. */
export function shopTarget(cfg: StorefrontConfig, compact?: boolean, empty?: (s: SectionConfig) => boolean): string {
  const pick = (s: SectionConfig[]) => (s.find((x) => x.type === "products") ?? s.find((x) => x.type === "featured" || x.type === "collection" || x.type === "discounts" || x.type === "tiles"))?.id;
  const shown = cfg.sections.filter((x) => drawnAt(x, compact) && !empty?.(x));
  return (compact === undefined ? pick(shown.filter((x) => !x.showOn)) ?? pick(shown) : pick(shown)) ?? "";
}

/** The menu, the header's links, the bar above the header and every block of the page, with each link to a theme's sample page
    (a page the store does not have) led to his own page of the same title or kind, or else to his products. A link to a
    page of his own that customers can't open (he deleted or hid it) stays as it is: customers don't see it
    (hideDeadPageLinks) and the designer marks it in red (PageLink.tsx), so it never quietly leads somewhere else
    (pages test: a hidden page's header link opened the products).
    `pages`: the pages of the store (null when they are not known: then only sample pages count as missing). `wordsOf`: more words
    for a missing page (a sample page's title). The footer is left as it is (see mergeFooter: it drops such links). */
export function relinkPages(cfg: StorefrontConfig, pages: PageRef[] | null, wordsOf?: (id: number) => string[]): StorefrontConfig {
  const has = pages ? new Set(pages.map((p) => p.id)) : null;
  const live = (pages ?? []).filter((p) => p.published !== false && !samplePageId(p.id));
  const shop = shopTarget(cfg);
  let changed = false;
  /* `or`: where it goes with no page of his to lead to (a link of the side menu has none: it is left out, as the header's
     links to a product or category he no longer has are, instead of showing and leading to the home page; the designer
     then asks where it goes) */
  const fix = (link: string, words: string[], or: string = shop): string => {
    const id = pageIdOf(link);
    /* a page the store has stays (a copy of a theme keeps its sample pages); unknown pages: only sample ones are missing;
       a page of his own that is gone stays too (see above) */
    if (id === null || !samplePageId(id) || has?.has(id)) return link;
    changed = true;
    const to = matchPage([...(wordsOf?.(id) ?? []), ...words], live);
    return to ? `page:${to.page.id}` : or;
  };
  /* the words around a link: the texts of the same item (its label, title, button) */
  const wordsIn = (o: Record<string, unknown>) =>
    Object.values(o).flatMap((v) => (v && typeof v === "object" && !Array.isArray(v) && typeof (v as Bi).en === "string" ? [(v as Bi).en, (v as Bi).ar] : []));
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(o)) out[k] = k !== "to" && linkKeys.includes(k) && typeof x === "string" ? fix(x, wordsIn(o)) : walk(x);
    return out;
  };
  const next: StorefrontConfig = {
    ...cfg,
    nav: { ...cfg.nav, links: cfg.nav.links.map((l) => (l.to && pageIdOf(l.to) !== null ? { ...l, to: fix(l.to, [l.en, l.ar]) || undefined } : l)) },
    drawer: { ...cfg.drawer, custom: cfg.drawer.custom?.map((x) => ({ ...x, link: fix(x.link, [x.label?.en, x.label?.ar], "") })) },
    announcement: walk(cfg.announcement) as StorefrontConfig["announcement"],
    sections: walk(cfg.sections) as SectionConfig[],
    ...(cfg.pageBlocks ? { pageBlocks: walk(cfg.pageBlocks) as StorefrontConfig["pageBlocks"] } : {}),
  };
  if (!cfg.drawer.custom) delete next.drawer.custom;
  return changed ? next : cfg;
}

/* ---------------- Links to a page customers can't open ---------------- */

/** The design (or any part of it: a page's own blocks) as customers get it, with nothing that leads to a page they can't
    open (`shown`: whether they can: one he deleted or hid, or with nothing in their language, can't). The rule for a page
    that is gone (pages test #1, #11, #24): never shown, never leading somewhere else instead.
    - a link of a list (the header, the side menu, the footer, a dropdown) is left out; a header link keeps its place
      with no destination, so it is left out too (StorefrontTheme), and the side menu's choices still count right
    - a picture tile and a dropdown's picture card (or picture link) are left out too, never shown leading nowhere
      (owner, 19 Dec 2026); a tiles block or a dropdown with none left shows as empty ones do
    - a button (its words beside its link: `button` for `link`, and so on: buttonLinks) loses its words and its link, so
      it is not drawn (a cover's main button would lead to the products with no link)
    - anything else (a slide, a chip, a line of the bar, a "view all") loses its link: a chip is not drawn without one,
      a slide shows without leading anywhere
    The same object back when nothing leads to such a page. */
export function hideDeadPageLinks<T>(v: T, shown: (id: number) => boolean): T {
  const dead = (x: unknown) => {
    const id = typeof x === "string" ? pageIdOf(x) : null;
    return id !== null && !shown(id);
  };
  let changed = false;
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) {
      const kept = x.filter((y) => {
        if (!y || typeof y !== "object" || Array.isArray(y)) return true;
        const o = y as Record<string, unknown>;
        if (!(isListLink(o) || isPictureLink(o)) || !(dead(o.link) || dead(o.to))) return true;
        changed = true;
        return false;
      });
      return kept.map(walk);
    }
    if (!x || typeof x !== "object") return x;
    const o = x as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, y] of Object.entries(o)) out[k] = walk(y);
    if (dead(o.to)) {
      delete out.to;
      changed = true;
    }
    for (const [lk, wk] of buttonLinks) {
      if (!dead(o[lk])) continue;
      out[lk] = "";
      /* a sign-up's button is its own (it signs up): only its "go to" after signing up is gone */
      if (isBi(o[wk]) && !("after" in o)) out[wk] = { en: "", ar: "" };
      changed = true;
    }
    return out;
  };
  /* the header's own links keep their places (each is walked on its own: one to a page that is gone loses its
     destination), as the side menu counts the ones he left out of it by place */
  const isCfg = isObj(v) && "nav" in v && "sections" in v;
  let next: unknown;
  if (isCfg) {
    const cfg = v as unknown as StorefrontConfig;
    const links = cfg.nav.links.map(walk) as StorefrontConfig["nav"]["links"];
    const rest = walk({ ...cfg, nav: { ...cfg.nav, links: [] } }) as StorefrontConfig;
    next = { ...rest, nav: { ...rest.nav, links } };
  } else next = walk(v);
  return changed ? (next as T) : v;
}

/* ---------------- Deleting a page: the links that lead to it ---------------- */

/** Every name a link is kept under in a design (categoryLinks.ts reads it too): a new link field joins it here, or its
    link stays on a page or a category that is gone */
export const linkKeys = ["link", "link2", "photoLink", "to"];
/* a button's link, and its words beside it */
const buttonLinks = [["link", "button"], ["link2", "button2"], ["photoLink", "photoButton"]] as const;
/* a link of a list (the header, the side menu, the footer, a dropdown): words of its own and nothing else to show. A
   picture tile or a coloured chip is a block of its own, kept with no destination; so is a dropdown column heading with
   links under it (only its own link goes, its sub-links stay). */
const isListLink = (o: Record<string, unknown>) =>
  !o.menu && !("image" in o) && !Array.isArray(o.links) && (isBi(o.label) ? !("color" in o) : typeof o.en === "string" && typeof o.ar === "string");
/* a picture tile (Tile), a dropdown's picture card (NavMenuCard) or a dropdown link with its picture and no links under it:
   a picture with its name that leads somewhere. Customers never get one whose page is gone (hideDeadPageLinks); deleting
   the page in the designer keeps it, still leading to that page (dropPageLinks), so his picture is not lost and it stays
   hidden until he picks another place. */
const isPictureLink = (o: Record<string, unknown>) =>
  !o.menu && typeof o.image === "string" && isBi(o.label) && !("color" in o) && !(Array.isArray(o.links) && o.links.length > 0);
const isBi = (v: unknown): v is Bi => !!v && typeof v === "object" && typeof (v as Bi).en === "string" && typeof (v as Bi).ar === "string";

/** The design with nothing leading to page `id` any more (he is deleting it): a link of the header, the side menu, the
    footer or a dropdown that leads to it is taken out; a button, a slide or a header link with a dropdown keeps its
    place with no destination; a picture tile or a dropdown's picture card keeps its link (hidden from customers until
    he picks another place: isPictureLink); the basket's terms tick box stays with no page. `found` gets the words of each link that led
    there (and of the tick box). */
export function dropPageLinks(cfg: StorefrontConfig, id: number, found: Bi[] = []): StorefrontConfig {
  const target = `page:${id}`;
  const to = (o: Record<string, unknown>, k: string) => typeof o[k] === "string" && (o[k] as string).trim() === target;
  const leads = (o: Record<string, unknown>) => linkKeys.some((k) => to(o, k));
  const words = (o: Record<string, unknown>): Bi => (to(o, "photoLink") && !to(o, "link") && isBi(o.photoButton) ? o.photoButton : isBi(o.label) ? o.label : isBi(o.title) ? o.title : isBi(o.button) ? o.button : { en: typeof o.en === "string" ? o.en : "", ar: typeof o.ar === "string" ? o.ar : "" });
  let changed = false;
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) {
      const kept = v.filter((x) => {
        if (!x || typeof x !== "object" || Array.isArray(x)) return true;
        const o = x as Record<string, unknown>;
        if (!leads(o) || !isListLink(o)) return true;
        found.push(words(o));
        changed = true;
        return false;
      });
      return kept.map(walk);
    }
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    if (leads(o)) found.push(words(o));
    for (const [k, x] of Object.entries(o)) {
      if (linkKeys.includes(k) && typeof x === "string" && x.trim() === target) {
        /* a picture tile or a dropdown's picture card keeps its link to the deleted page: customers don't get it
           (hideDeadPageLinks), and the designer shows the picture marked until he picks another place (owner, 19 Dec
           2026), never an ordinary picture with no link */
        if (k === "link" && isPictureLink(o)) {
          out[k] = x;
          continue;
        }
        changed = true;
        /* a header link's "to" is left out (no destination), a button's link is emptied */
        if (k !== "to") out[k] = "";
        continue;
      }
      out[k] = walk(x);
    }
    return out;
  };
  const next = walk(cfg) as StorefrontConfig;
  /* the basket's terms tick box opens the page by its id: it stays (and stays required), with no page to open */
  if (cfg.cart?.termsPage === id) {
    found.push({ en: "The terms tick box in the basket", ar: "مربع الموافقة على الشروط في السلة" });
    const { termsPage: _gone, ...cart } = next.cart ?? cfg.cart;
    void _gone;
    next.cart = cart;
    changed = true;
  }
  if (!changed) return cfg;
  /* the header links taken out: the ones he left out of the side menu (kept by their place) stay the same links */
  const gone = cfg.nav.links.flatMap((l, i) => (leads(l as unknown as Record<string, unknown>) && isListLink(l as unknown as Record<string, unknown>) ? [i] : []));
  return { ...next, drawer: dropNavHidden(next.drawer, gone) };
}
