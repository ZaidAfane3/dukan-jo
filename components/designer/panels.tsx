"use client";

import { createContext, Fragment, useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { latin } from "../digits";
import { usePrefs } from "../Prefs";
import type { Lang } from "../content";
import { cartAfterOf, drawnWhere, cartStyles, cartParts, productPageParts, type CartPart, type ProductPagePart, pageWords, type TextKey, CATEGORY_TITLE, defaultConfig, FILTER_KEYS, type FilterKey, drawerShows, dropNavHidden, LOGO_SIZES, NAV_MENU_CARDS_MAX, NAV_MENU_LINKS_MAX, NAV_MENU_NAME_MAX, NAV_MENU_SUB_MAX, type ProductRows, type NavLink, type NavMenu, type NavMenuCard, type NavMenuLink, type NavMenuSubLink, productPageStyles, type ProductPageStyle, footerColumns, fontChoices, fontFamily, storeFonts, type CartStyle, heroTitleFamily, newBanner, newBanners, newChip, newChips, newCollection, newPerk, newPerks, newContact, newFaq, FAQ_ROWS_MAX, type FaqRow, newNewsletter, newVideo, newRibbon, newSlides, newTextSection, newTiles, HERO_TITLE_MAX, HERO_TITLE_MIN, FOOTER_SIZES, ANNOUNCE_MESSAGES_MAX, ANNOUNCE_TEXT_MAX, TAGLINE_MAX, HAS_SAVED_LIST, type Banner, type DisplayFont, type HeroBg, type FooterColumn, isHisColumn, type PatternKey, type HeroFont, type ThemeFont, type Tile, type Slide, type MarkKey, type Perk, type Review, type PerkIcon, type SectionConfig, type SectionType, type TextStyle, type StorefrontConfig, type TitleLook, type ProductTab, ANNOUNCE_LEAD_MAX, BAR_LINKS_MAX, BAR_LINK_MAX, type FeaturedSource } from "../storefront/config";
import { categoryPageOf } from "../storefront/filters";
import { FREE_DELIVERY_AMOUNT, MAX_LICENSES, showsRatings } from "../storefront/config";
import { withMainColor } from "../storefront/mainColor";
import { copy as storeCopy, drawerHeading, fillColors, flowingOf, gradientOf, icons as storeIcons, isFlowing, isGradient, LogoMark, markKeys, onColor, resolveLogo, sampleMarks } from "../storefront/parts";
import { editLocked } from "../demoSandbox";
import { findTheme, loadThemeState, ownsLook, type ThemeInfo } from "../themes";
import { isOwnCopy } from "../demoSandbox";
import { loadSetup } from "../setup";
import { patterns } from "../storefront/patterns";
import { FocusPicker, type Focus as PicFocus } from "../FocusPicker";
import { pickedNote, pickPicture, readPicture, type PicNote } from "./image";
import { ImageCropper, type CropShape } from "../ImageCropper";
import { checkImage, cleanFileName, hasStoreContact, imageRules, normalizeHex, PICTURE_ACCEPT, safeUrl, smallPictureNote, uploadProblemFor, visibleLength } from "../safe";
import { RudeNote } from "../RudeNote";
import { digitsOnlyError, isJordanNumber, numberError, typedAnyPhone, typedPhone } from "../phone";
import { PicNoteLine } from "./PicNoteLine";
import { categoriesOf, countDiscounted, matchCategory, readProducts, useStoreData, type StoreProduct } from "../storefront/useStoreData";
import { designerCategoryName, isOther, menuCategories, sameCategory, type CategoryItem } from "../storefront/categories";
import { categoryOfLink, isPhoneLink, partLinkShows, productOfLink } from "../storefront/categoryLinks";
import { deleteMedia, getMedia, putMedia, setLiveMedia, useMediaUrl } from "../storefront/mediaStore";
import { uploadImage } from "../media";
import { DitherPicture } from "../DitherUpload";
import { onServer } from "../merchantApi";
import { showSlide } from "../storefront/slideSignal";
import { useSpotWhile, type Spot } from "../storefront/spotSignal";
import { Blocked, ColorPicker, Field, input, NumberBox, SecondsPicker, Toggle } from "./controls";

/* the reason a setting is greyed out (see Blocked), in his language */
const why = (lang: Lang, ar: string, en: string) => (lang === "ar" ? ar : en);
import { videoOf } from "../storefront/video";
import { DeleteAsk } from "./DeleteAsk";
import { EnglishNotice } from "./EnglishNotice";
import { dc, sampleTexts } from "./copy";
import { LinkPicker, LinkTargets, NameOpensCategory, PictureMover, pageLinkNote, pageLinkState, useCategoryList, useStoreLangs, useStoreCategories, useStorePages, useStoreProducts } from "./PageLink";
import { inView, NEEDS_WORDS, NeedsTexts, useTextLang } from "./translations";
import { categoryTiles, coverFirstAnywhere, emptyForCustomers, partUnseen, perkHiddenBy, sellsOf, shopAt, showOnWords, type PartData, type Sells } from "../storefront/sections";
import { useShownRatings } from "../storefront/ratings";
import { storePays, usePublicSettings } from "../platformPublic";
import { designLanguage, headerWithLanguage, STORE_LANGUAGE_WORDS, STORE_LANGUAGES, storeOnlyLang, type StoreLanguage } from "../storeEnglish";
import { orderPays, savedPays } from "../safeOrder";
import { load as loadInfoPages, type InfoPage } from "../InfoPages";
import { bannerInk, bannerSurface, cardGround, dimOn, footerColors, footerNameSize, hex, inkOn, legibleOn, mix, readsOn } from "../storefront/footerColors";
import { isDarkPageText, isLightPageBg, PAGE_VEIL_MIN } from "../storefront/lightPage";

/* `description` the Arabic one, `descriptionEn` the English one (setup.ts SavedSetup): each language its own box */
export type Identity = { name: string; description: string; descriptionEn: string; color: string; phone: string };
/* `pages`: the store's pages as he changed them in the designer, not saved yet (none: the saved pages, unchanged). Saved
   with the design by its Save button (Designer.tsx), never before. */
export type Draft = { config: StorefrontConfig; identity: Identity; pages?: InfoPage[] };
export type Update = (fn: (d: Draft) => Draft) => void;
export type Focus = { id: string; field?: string; n: number } | null;

const icon = { viewBox: "0 0 24 24", className: "h-[18px] w-[18px]", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

const ic = {
  edit: <svg {...icon}><path d="M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16v4ZM14 6l4 4" /></svg>,
  eye: <svg {...icon}><path d="M2 12s3.500-6 10-6 10 6 10 6-3.500 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.500" /></svg>,
  eyeOff: <svg {...icon}><path d="M3 3l18 18M10.600 6.100A10 10 0 0 1 12 6c6.500 0 10 6 10 6a17 17 0 0 1-3.200 3.800M6.300 7.800A16 16 0 0 0 2 12s3.500 6 10 6c1.300 0 2.500-.3 3.600-.7" /></svg>,
  up: <svg {...icon}><path d="m6 15 6-6 6 6" /></svg>,
  down: <svg {...icon}><path d="m6 9 6 6 6-6" /></svg>,
  copy: <svg {...icon}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>,
  trash: <svg {...icon}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>,
  plus: <svg {...icon}><path d="M12 5v14M5 12h14" /></svg>,
  swap: <svg {...icon}><path d="M4 9h13l-3-3M20 15H7l3 3" /></svg>,
  back: <svg {...icon} className="h-5 w-5 rtl:rotate-180"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>,
  more: <svg {...icon}><circle cx="5" cy="12" r="1.200" /><circle cx="12" cy="12" r="1.200" /><circle cx="19" cy="12" r="1.200" /></svg>,
  gear: <svg {...icon}><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14.2 3H9.800l-.4 2.700a7 7 0 0 0-2 1.200l-2.300-1-2 3.400 2 1.500a7 7 0 0 0 0 2.400l-2 1.500 2 3.400 2.300-1a7 7 0 0 0 2 1.200l.4 2.700h4.400l.4-2.700a7 7 0 0 0 2-1.200l2.300 1 2-3.400-2-1.500c.1-.4.1-.8.1-1.200Z" /></svg>,
  megaphone: <svg {...icon}><path d="M4 10v4h3l7 4V6l-7 4H4ZM17 9a4 4 0 0 1 0 6" /></svg>,
  headset: <svg {...icon}><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1ZM20 14h-3v5h3a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1Z" /></svg>,
  badge: <svg {...icon}><path d="M12 3 5 6v5c0 4.500 3 8 7 10 4-2 7-5.500 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></svg>,
  share: <svg {...icon}><circle cx="6" cy="12" r="2.500" /><circle cx="18" cy="6" r="2.500" /><circle cx="18" cy="18" r="2.500" /><path d="m8.200 10.800 7.600-3.600M8.200 13.200l7.600 3.600" /></svg>,
  chevron: <svg {...icon} className="h-4 w-4"><path d="m6 9 6 6 6-6" /></svg>,
  columns: <svg {...icon}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 4v16" /></svg>,
  link: <svg {...icon}><path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1" /></svg>,
  palette: <svg {...icon}><path d="M12 3a9 9 0 1 0 0 18c1 0 1.500-.8 1.500-1.500 0-1-.8-1.300-.8-2.200 0-.8.7-1.300 1.500-1.300H16a5 5 0 0 0 5-5c0-4.400-4-8-9-8Z" /><circle cx="7.500" cy="11" r="1" /><circle cx="10" cy="7" r="1" /><circle cx="15" cy="7.500" r="1" /></svg>,
  close: <svg {...icon}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  search: <svg {...icon}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.500-3.500" /></svg>,
  types: {
    hero: <svg {...icon}><rect x="3" y="5" width="18" height="11" rx="3" /><path d="M7 20h10" /></svg>,
    perks: <svg {...icon}><rect x="3" y="6" width="5" height="12" rx="1.500" /><rect x="10" y="6" width="5" height="12" rx="1.500" /><rect x="17" y="6" width="4" height="12" rx="1.500" /></svg>,
    featured: <svg {...icon}><path d="m12 3 2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8L12 3Z" /></svg>,
    discounts: <svg {...icon}><path d="M4 12 12 4h8v8l-8 8-8-8Z" /><circle cx="15.500" cy="8.500" r="1" /></svg>,
    text: <svg {...icon}><path d="M5 6h14M5 11h14M5 16h9" /></svg>,
    reviews: <svg {...icon}><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-5 4v-4a2 2 0 0 1-1-2V6Z" /><path d="m9 10 1.500 1.500L14 8" /></svg>,
    slides: <svg {...icon}><rect x="3" y="6" width="18" height="12" rx="2.500" /><path d="m3 15 5-4 4 3 3-2 6 4M8.500 9.500h.01" /></svg>,
    /* three pictures side by side, each with its little hill: not the perks' three plain bars */
    tiles: <svg {...icon}><rect x="3" y="4" width="5" height="16" rx="1.500" /><rect x="9.500" y="4" width="5" height="16" rx="1.500" /><rect x="16" y="4" width="5" height="16" rx="1.500" /><path d="m3.500 17 2-2.500 2 2.500M10 17l2-2.500 2 2.500M16.500 17l2-2.500 2 2.500" /></svg>,
    banners: <svg {...icon}><rect x="3" y="4" width="18" height="16" rx="2.500" /><path d="M7 14h6M7 10h9" /></svg>,
    chips: <svg {...icon}><rect x="3" y="6" width="8" height="5" rx="2.500" /><rect x="13" y="6" width="8" height="5" rx="2.500" /><rect x="7" y="13" width="10" height="5" rx="2.500" /></svg>,
    newsletter: <svg {...icon}><rect x="3" y="5" width="18" height="14" rx="2.500" /><path d="m3.500 7 8.500 6 8.500-6" /></svg>,
    video: <svg {...icon}><rect x="3" y="5" width="18" height="14" rx="2.500" /><path d="m10 9 5 3-5 3z" /></svg>,
    faq: <svg {...icon}><path d="M4 6h16M4 12h16M4 18h16" /><path d="m17 4.500 1.500 1.500L20 4.500" /></svg>,
    contact: <svg {...icon}><path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-9l-5 3v-3H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" /><path d="M7 9h10M7 12.500h6" /></svg>,
    ribbon: <svg {...icon}><rect x="2.500" y="8" width="19" height="8" rx="1.500" /><path d="M7 12h.01M12 12h.01M17 12h.01" /></svg>,
    collection: <svg {...icon}><path d="M12 17v5M8 3h8l-1 6 3 3v2H6v-2l3-3-1-6Z" /></svg>,
    products: <svg {...icon}><rect x="4" y="4" width="7" height="7" rx="1.500" /><rect x="13" y="4" width="7" height="7" rx="1.500" /><rect x="4" y="13" width="7" height="7" rx="1.500" /><rect x="13" y="13" width="7" height="7" rx="1.500" /></svg>,
  } satisfies Record<SectionType, React.ReactNode>,
};

const noText = { en: "", ar: "" };

/* The looks of the basket (see Cart.tsx): a name and a short line for each */
const cartT: Record<"en" | "ar", { title: string; hint: string; kinds: Record<CartStyle, [string, string]> }> = {
  en: {
    title: "Cart design",
    hint: "How the cart and checkout look when a customer opens them. It uses your colors and fonts.",
    kinds: { drawer: ["Side panel", "Soft cards, two steps"], editorial: ["Bastah Founders", "Sharp, small capitals"], luxe: ["Misk", "Large window, summary beside the products"], pop: ["Lamma", "Bold lines, hard shadow"] },
  },
  ar: {
    title: "تصميم السلة",
    hint: "شكل السلة وإتمام الطلب عندما يفتحها العميل. تستخدم ألوانك وخطوطك.",
    kinds: { drawer: ["لوحة جانبية", "بطاقات ناعمة وخطوتان"], editorial: ["مؤسسو بسطة", "حادة وبأحرف صغيرة"], luxe: ["مِسك", "نافذة كبيرة، الملخص بجانب المنتجات"], pop: ["لَمّة", "خطوط عريضة وظل صلب"] },
  },
};

/* a video behind the main cover's words (HeroBackgrounds) */
const heroVideoT = {
  en: { name: "Video", add: "Add a video", link: "Video link (YouTube or Vimeo)", hint: "It plays by itself behind your words, muted and on repeat. Upload it to YouTube or Vimeo, then paste its link.", bad: "This isn't a YouTube or Vimeo video link. Copy the link from the video's page." },
  ar: { name: "فيديو", add: "إضافة فيديو", link: "رابط الفيديو (يوتيوب أو فيميو)", hint: "يعمل وحده خلف كلامك، بلا صوت وبتكرار. ارفعه على يوتيوب أو فيميو، ثم الصق رابطه.", bad: "هذا ليس رابط فيديو من يوتيوب أو فيميو. انسخ الرابط من صفحة الفيديو." },
};

/* «صفوف تُفتح وتُغلق» / "Rows that open and close": its settings' words */
const faqT = {
  en: {
    hint: "Each row is a heading customers press to open its text: your questions and answers, or a product's details, care and delivery.",
    title: "Title (optional)",
    firstOpen: "The first row starts open",
    newRow: "New row",
    q: "Heading",
    qPh: "For example: How long does delivery take?",
    a: "Its text",
    aPh: "What customers read when they open it",
    add: "Add a row",
    remove: "Remove this row",
    notShown: "Customers don't see this row until it has a heading and a text in this language",
  },
  ar: {
    hint: "كل صف عنوان يضغطه العميل ليفتح نصه: أسئلتك وأجوبتها، أو تفاصيل المنتج والعناية به والتوصيل.",
    title: "العنوان (اختياري)",
    firstOpen: "الصف الأول مفتوح من البداية",
    newRow: "صف جديد",
    q: "العنوان",
    qPh: "مثال: كم يستغرق التوصيل؟",
    a: "نصه",
    aPh: "ما يقرؤه العميل عندما يفتحه",
    add: "إضافة صف",
    remove: "حذف هذا الصف",
    notShown: "لا يرى العملاء هذا الصف حتى يكون له عنوان ونص بهذه اللغة",
  },
};

/* «فيديو» / "Video": its settings' words */
const videoT = {
  en: {
    hint: "Upload your video to YouTube or Vimeo, then paste its link here. It plays inside your store.",
    link: "Video link",
    linkHint: "A YouTube link (also Shorts) or a Vimeo link.",
    bad: "This isn't a YouTube or Vimeo video link. Copy the link from the video's page.",
    play: "How it plays",
    press: "When the customer presses play (with sound)",
    quiet: "By itself, muted and on repeat (no controls)",
    ratio: "Shape",
    wide: "Wide 16:9",
    standard: "Classic 4:3",
    tall: "Tall 9:16",
    text: "Text under the title (optional)",
  },
  ar: {
    hint: "ارفع الفيديو على يوتيوب أو فيميو، ثم الصق رابطه هنا. يعمل داخل متجرك.",
    link: "رابط الفيديو",
    linkHint: "رابط من يوتيوب (والشورتس أيضًا) أو من فيميو.",
    bad: "هذا ليس رابط فيديو من يوتيوب أو فيميو. انسخ الرابط من صفحة الفيديو.",
    play: "طريقة التشغيل",
    press: "عندما يضغط العميل تشغيل (مع الصوت)",
    quiet: "وحده، بلا صوت وبتكرار (بلا أزرار)",
    ratio: "الشكل",
    wide: "عريض 16:9",
    standard: "كلاسيكي 4:3",
    tall: "طولي 9:16",
    text: "النص تحت العنوان (اختياري)",
  },
};

/* «نموذج تواصل» / "Contact form": its settings' words */
const contactT = {
  en: {
    hint: "Customers write their name, email or phone, and a message. Each message comes to your notifications (the bell) and your email, with their details so you can reply.",
    text: "Text under the title",
    phone: "Ask for a phone number too",
    thanks: "Message after sending",
  },
  ar: {
    hint: "يكتب العميل اسمه وبريده أو هاتفه ورسالته. تصلك كل رسالة في الإشعارات (الجرس) وعلى بريدك، مع بياناته لترد عليه.",
    text: "النص تحت العنوان",
    phone: "اطلب رقم الهاتف أيضًا",
    thanks: "الرسالة بعد الإرسال",
  },
};

/* The looks of the product page (see ProductPage in sections.tsx): a name and a short line for each */
const productPageT: Record<"en" | "ar", { title: string; hint: string; kinds: Record<ProductPageStyle, [string, string]>; buyNow: string; buyNowHint: string; buyNowText: string; buyNowDefault: string }> = {
  en: {
    title: "Product page design",
    hint: "How a product's own page looks when a customer opens it. It uses your colors and fonts.",
    buyNow: "\"Buy it now\" button",
    buyNowHint: "A second button under \"Add to cart\" that takes the customer straight to checkout with this product only. Their cart stays as it is.",
    buyNowText: "Button words",
    buyNowDefault: "Buy it now",
    kinds: { classic: ["Classic", "Soft panels, clean and modern"], editorial: ["Bastah Founders", "Tall photo, small capitals"], luxe: ["Misk", "Framed photo, centered, airy"], pop: ["Lamma", "Bold lines, hard shadow"] },
  },
  ar: {
    title: "تصميم صفحة المنتج",
    hint: "شكل صفحة المنتج عندما يفتحها العميل. تستخدم ألوانك وخطوطك.",
    buyNow: "زر «اشترِ الآن»",
    buyNowHint: "زر ثانٍ تحت «أضف إلى السلة» يأخذ العميل مباشرة لإتمام الطلب بهذا المنتج وحده. تبقى سلته كما هي.",
    buyNowText: "كلمات الزر",
    buyNowDefault: "اشترِ الآن",
    kinds: { classic: ["كلاسيكي", "لوحات ناعمة، نظيف وعصري"], editorial: ["مؤسسو بسطة", "صورة طويلة وخطوط رفيعة"], luxe: ["مِسك", "صورة بإطار، في المنتصف، واسع"], pop: ["لَمّة", "خطوط عريضة وظل صلب"] },
  },
};

/* The category page's shopper tools (ShopFilters.tsx): filters and sorting, and which filters show */
const categoryPageT: Record<"en" | "ar", { title: string; hint: string; filters: string; sort: string; which: string; keys: Record<FilterKey, string>; note: string; titleSize: string; rows: string; rowsCenter: string; rowsStart: string }> = {
  en: {
    title: "Category page",
    hint: "What customers can do on a category page and in search results: filter the products and sort them.",
    filters: "Show filters",
    sort: "Show sorting (newest, price)",
    which: "Filters to show",
    keys: { price: "Price", stock: "In stock only", size: "Size", colour: "Colour", category: "Category" },
    note: "A filter only shows when it can narrow the products: sizes when products have sizes, colours when they have colours.",
    titleSize: "Size of the category name",
    rows: "When a row has only a few products",
    rowsCenter: "In the middle",
    rowsStart: "From the start",
  },
  ar: {
    title: "صفحة التصنيفات",
    hint: "ما يستطيع العملاء فعله في صفحة التصنيف ونتائج البحث: تصفية المنتجات وترتيبها.",
    filters: "إظهار التصفية",
    sort: "إظهار الترتيب (الأحدث، السعر)",
    which: "خيارات التصفية الظاهرة",
    keys: { price: "السعر", stock: "المتوفر فقط", size: "المقاس", colour: "اللون", category: "التصنيف" },
    note: "يظهر خيار التصفية فقط عندما يفيد: المقاس عندما يكون للمنتجات مقاسات، واللون عندما يكون لها ألوان.",
    titleSize: "حجم اسم التصنيف",
    rows: "عندما يحوي الصف منتجات قليلة",
    rowsCenter: "في المنتصف",
    rowsStart: "من البداية",
  },
};

/* The words of the playful ("pop") features: the hero layout, colored chips, the newsletter, round "+" cards, the pill header */
const popT = {
  en: {
    layoutPop: "Lamma",
    chip: "Small chip above the title",
    accentWord: "Colored word of the title",
    accentWordHint: "A word of the title that is shown in a color of its own",
    sticker: "Round sticker",
    photo1: "Main photo (arch)",
    photo2: "Second photo (tilted)",
    colorAccent: "Highlight color",
    colorBlob: "Shape behind the photos",
    colorSticker: "Sticker color",
    chipsHint: "Small colored buttons, a little tilted. Under each button, choose from the list where it goes: a part of this page, another page of your store, or a web address.",
    chipLabel: "Button text",
    chipColor: "Button color",
    chipLink: "Where it leads",
    chipRemove: "Remove this button",
    chipAdd: "Add a button",
    layoutOrbit: "Round photo",
    pageBgTitle: "Page background",
    bgColorOpt: "Page background color",
    bgFileOpt: "Attach a background",
    patArea: "Where the pattern shows",
    patAll: "Whole page",
    patBelow: "Under the cover",
    patTop: "Top of the page",
    patStrength: "How visible",
    patLight: "Light",
    patMedium: "Medium",
    patStrong: "Strong",
    patFade: "Fades out toward the bottom",
    fillSolid: "One color",
    fillGradient: "Gradient",
    fillFrom: "First color",
    fillTo: "Second color",
    fillFlow: "Moving gradient",
    textLook: "Alignment and style",
    alignRight: "Align right",
    alignCenter: "Center",
    alignLeft: "Align left",
    bold: "Bold",
    italic: "Italic",
    bannerNth: "Banner",
    slideWords: "Words for this one (Optional)",
    slideWordsHint: "Leave a box empty to use the cover's main words.",
    slideTitle: "Title",
    slideText: "Subtitle",
    slideButton: "Button text",
    slideLeads: "Where its button leads",
    slideOwnWords: "Words on this picture (Optional)",
    slideOwnWordsHint: "Empty: the picture shows alone. The button shows only with a link.",
    slideLine: "Short text",
    optional: "Optional",
    tileBig: "Big picture (two rows high)",
    tileNameLook: "Name look",
    nameShade: "On a dark fade",
    nameLabel: "On a white label",
    nameUnder: "Under the picture",
    cardsPick: "Products on the cards",
    cardsHint: "Pick up to 3, in the order they show. Until you pick, your first products show.",
    cardsPicked: "picked",
    cardsExtra: "Not on the store: only the first 3 show. Untick it, or untick one above to show it.",
    cardsNone: "None picked: the cards are hidden. Pick a product to show them again.",
    cardsAuto: "Use my first products",
    partMore: "Size and color",
    kickerLatin: "Small line above the title",
    tagLabel: "Price tag: the piece's name",
    tagPrice: "Price tag: the price",
    colorGold: "Accent color (marked words, buttons)",
    colorTag: "Price tag color",
    tilesCircles: "Circles",
    tilesLogos: "Brand logos",
    tilesLogosHint: "Each logo shows whole, all the same height, in one centered row. The name is read out to blind visitors only.",
    viewAllLeads: "Where \"view all\" leads",
    viewAllEvery: "All products",
    bandOn: "A band of its own color across the page",
    bandBg: "Band color",
    bandText: "Band text color",
    infoCenter: "Centered",
    textStyle: "Look",
    textPlain: "Plain",
    textStatement: "Centered statement",
    textEyebrow: "Small line above the title",
    textButton: "Button text (empty hides it)",
    textLeads: "Where the button leads",
    textPic: "Picture beside the text",
    textPicHint: "Optional. On a phone it sits above the text.",
    textPicSide: "Picture side",
    textPicStart: "Before the text",
    textPicEnd: "After the text",
    textWidth: "Text width",
    textNarrow: "Narrow",
    textFull: "Full",
    trustTitle: "Short promises under the button",
    trustAdd: "Add a promise",
    trustRemove: "Remove this promise",
    titleOrnament: "Ornament",
    hairlines: "Thin lines under the header and over the footer",
    navPlace: "Where the links sit (name in the middle)",
    navBelow: "Under the name",
    navStart: "At the start of the row",
    cartLook: "Saved and cart buttons",
    cartIcon: "Icons",
    /* the word "Saved" only while the store draws a saved (wishlist) button (HAS_SAVED_LIST in storefront/config.ts) */
    cartText: HAS_SAVED_LIST ? "Words: Saved · Cart (0)" : "Word: Cart (0)",
    nameFont: "Font of the store name",
    nameColor: "Color of the store name",
    nameSize: "Size of the store name in the header",
    logoSize: "Logo size",
    showName: "Show the store name beside the logo",
    nameFontSame: "Like the titles",
    namePlace: "Logo and name position",
    placeRight: "Right",
    placeCenter: "Center",
    placeLeft: "Left",
    namePlaceOther: "In the Arabic store it shows on the other side, because Arabic reads from right to left.",
    tagline: "Small line under the name",
    taglineWords: "Words of the line",
    taglinePh: "For example: Fresh coffee since 2010",
    taglineHint: "Shows under the store name in the header. Leave it empty to show no line.",
    taglineFont: "Font of the line",
    taglineColor: "Color of the line",
    taglineFontDefault: "Thin and slanted (default)",
    pricesTitle: "Language of the prices",
    pricesAuto: "Like the page",
    pricesAr: "Arabic (٢٤ د.أ)",
    pricesEn: "English (24 JOD)",
    nAfterPop: "Show a pop-up",
    popTitle: "Pop-up title",
    popText: "Subtitle",
    popButton: "Pop-up button",
    popBg: "Pop-up color",
    popAccent: "Pop-up button color",
    popPic: "Pop-up picture (Optional)",
    popHint: "Press the subscribe button in the preview to see the pop-up while you adjust it.",
    nAfter: "After someone subscribes",
    nAfterMsg: "Show the thank-you message",
    nAfterLink: "Show it, then go to...",
    nSubs: "Subscribers",
    nSubsOpen: "See subscribers",
    nSubsHint: "The emails visitors leave on your live store are saved for you in Marketing > Customer notifications. Nothing is sent to them automatically.",
    colHidden: "This column is hidden, so customers don't see what you fill in here. Show it with its switch in Footer columns.",
    colHiddenOpen: "Open Footer columns",
    sizesTitle: "Footer text sizes",
    szTitles: "Column titles",
    szText: "Texts and links",
    szName: "Store name",
    morePics: "More pictures (a small collage)",
    morePicsHint: "Add up to 3 more pictures. They sit beside the first one, a little overlapping and tilted.",
    addPic: "Add a picture",
    removePic: "Remove this picture",
    colsTitle: "Footer columns",
    colsHint: "Show or hide each column with its switch here. Drag a column by its handle to change the order (or open it and use Move up / Move down), or add a column of your own with its own title and links.",
    cAbout: "Name and about text",
    cPages: "Important links",
    cContact: "Contact us",
    cSocial: "Follow us",
    cLicenses: "Store licenses",
    colAdd: "Add a column",
    colTitle: "Column title",
    colRemove: "Remove this column",
    wordsTitle: "Footer words",
    wordsHint: "Leave it empty to use the usual name.",
    wPages: "Title of the links column",
    wContact: "Title of the contact column",
    wFollow: "Title of the social media column",
    wLicenses: "Title of the licenses column",
    dCustom: "Side-menu-only links: you add them below",
    dOpen: "Rename it and choose what it shows",
    dName: "Heading in the sidebar",
    dIncludes: { categories: "Categories it shows", pages: "Pages it shows", links: "Header links it shows", custom: "Links it shows" },
    dEmpty: "Nothing here yet.",
    dEmptyLinks: "No header links yet. Add them in Navigation links.",
    menuLinkAdd: "Add a sidebar link",
    menuLinksTitle: "Side-menu-only links",
    /* the kinds of place the link picker offers (PageLink.tsx LinkPicker): a category only while Diwan's switch offers them */
    menuLinksHint: (cats: boolean) => `Choose what else the sidebar has and where each link goes: a page of the store, a part of the page, ${cats ? "a category, " : ""}a product or a web address. Each one has its own switch.`,
    tabsTitle: "Your own footer links",
    tabsHint: "Add links like Contact us or Shipping. Each one leads where you choose and has its own switch. Use the arrows (or drag by the handle) to change its place.",
    tabLabel: "Link text",
    /* the link picker's own name for screen readers (it had the words box's name, «نص الرابط» / "Link text", too) */
    tabWhere: "Where the link goes",
    tabAdd: "Add a footer link",
    tabRemove: "Remove this link",
    tabDefault: "Contact us",
    tabShow: "Show this link",
    colUntitled: "Untitled column",
    colLinksTitle: "Links in this column",
    colLinksHint: "Each link has its text and the place it leads to.",
    colAsk: "Remove this column and its links?",
    colContent: "Edit what this column shows",
    colRename: "Rename this column",
    linkPickTarget: "Choose where this link goes",
    linkOutside: "The sidebar only opens places inside the store, so this link won't show there. Choose a page of the store, a part of the page or a category.",
    pagesFrom: "Store pages: {p} · Your own links: {o}",
    pagesHint: "To show an info page here (like your return policy), open it in Info pages in your dashboard and turn on \"Show the page link in the store footer\".",
    licensesEmpty: "Nothing shows yet. Add a license number, logo or name under Store licenses.",
    licensesOpen: "Open Store licenses",
    logoNameHint: "Hides or shows the logo and the store name together.",
    logoMarkHint: "Only the name shows: the logo mark is turned off in Identity.",
    aboutColOff: "This column is off, so the about text does not show.",
    autoColor: "Automatic",
    autoColorNow: "Automatic: the color the theme picks",
    pickColor: "Choose a color",
    lowContrast: "Hard to read on this background. The store will use automatic text.",
    lowContrastKept: "Hard to read on part of this gradient. The store keeps your color, so check that it still reads well.",
    lowContrastText: "Your text color is hard to read on this background. The store will use automatic text.",
    lowContrastIn: (places: string) => `Hard to read in these places: ${places}. The store will use automatic text there.`,
    placeHeader: "the page header",
    placeFooter: "the page footer",
    socialBad: "Paste the full link of your page, or write @name.",
    emailBad: "This email does not look right. Example: name@store.com",
    contactNeeded: "Add a valid phone or WhatsApp number. Customers need one of them to reach you, and the store can't be saved without it.",
    socialPh: "Link or @name",
    eyebrowSize: "Size of the small line",
    cardOpens: "Pressing a product opens its page",
    drawerTitle: "What the sidebar shows",
    drawerHint: "Turn each group on or off, and drag a group up or down to change its order.",
    dCategories: "Product categories: from your products",
    dPages: "Store pages: from Pages",
    dLinks: "Header links: set in Navigation links",
    buttonLeads: "Where this button leads",
    button2Leads: "Where the second button leads",
    titleFont: "Title font",
    productsCard: "Product cards",
    titleFontTheme: "The theme's font", fontArOnly: "Writes Arabic only: English text shows in Readex", subFont: "Subtitle font", fromTheme: "Comes with the {t} theme you bought",
    addButton: "Add another button",
    secondButton: "Second button",
    removeButton: "Remove this button",
    storePages: "Pages of the store",
    chipMove: "Pull a button with the mouse to a new place, right on the page or in this list. The first one comes first in the row.",
    chipRules: "How the row sits",
    chipAlign: "Where the buttons gather",
    alStart: "Start",
    alCenter: "Center",
    alEnd: "End",
    chipTilt: "Tilt the buttons a little",
    chipSize: "Button size",
    szS: "Small",
    szM: "Medium",
    szL: "Large",
    nTitle: "Title",
    nAccent: "Colored word of the title",
    nText: "Subtitle",
    nButton: "Button",
    nPlaceholder: "Email field text",
    nThanks: "Thank-you message",
    nHint: "The visitor writes an email and presses the button. On your live store the emails are saved for you in Marketing > Customer notifications.",
    perks: "Perks", perkNew: "New perk", perkIcon: "Icon", perkTitlePh: "For example: Fast delivery", perkSubPh: "For example: Across Jordan in 2 days", perksLook: "How the boxes look", perksBg: "Box background", perksBorder: "Border", borderNone: "None", borderThin: "Thin", borderThick: "Thick", borderColor: "Border color",
    nBg: "Block color",
    nAccentColor: "Colored word color",
    nButtonColor: "Button color",
    stylePop: "Lamma",
    cardAdd: "Add to cart button",
    addWide: "Wide button",
    addPlus: "Round +",
    addHover: "On the picture",
    priceColor: "Price color",
    addColor: "Round + button color",
    titlePop: "Lamma",
    navPill: "Lamma",
    navBarHint: "Your links show in a bar under the header, above the first section (like Men, Women, Kids). Each one takes the visitor to a page of your store or a part of this page.",
    navSidebarOff: "The sidebar is hidden, so customers see no way to move around. Show it in Sidebar settings, or add links below.",
    navNoLinks: "No link is ready yet, so customers see none in the header. Add a link below, write its name and choose where it leads.",
    navActive: "Chosen link color",
    navCart: "Cart button color",
    footerStyle: "Footer style",
    footerFull: "Full (tinted, in columns)",
    footerSimple: "Simple (no tint, in a row)",
    bannerVariant: "Banner look",
    variantPhoto: "Photo",
    variantCard: "Lamma",
    cardColor: "Card color",
    shape: "Picture shape",
    shapeArch: "Arch",
    shapeTilt: "Tilted",
    btnColor: "Button color",
    linkAsk: "Delete this link?",
    colorAuto: "Auto",
    colorReset: "Reset",
    /* the sale color, the color of one menu link, the banner cover's text place and height, the promo banner in the middle */
    saleColor: "Discount color",
    saleColorHint: "Paints the discount badges, the prices after a discount and the number on the basket, as in the sample under the colors.",
    saleSample: "Sample",
    saleColorAuto: "Reset (back to the store color)",
    linkColor: "Link color",
    heroTextPos: "Text position",
    textPosCenter: "Side",
    textPosBottomStart: "Bottom side",
    textPosBottomCenter: "Bottom center",
    textPosHint: "Bottom center hides the product pictures.",
    heroHeight: "Cover height",
    heightNormal: "Normal",
    heightTall: "Tall",
    heroSize: "Cover size",
    sizeW: "Width",
    sizeH: "Height",
    sizeLinked: "Linked: width and height change together",
    sizeUnlinked: "Separate: each one changes on its own",
    sizeAuto: "Back to the automatic size",
    heroFullWidth: "Full page width",
    heroShade: "Darken the pictures",
    heroShadeHint: "Off: pictures and videos show as they are. Pick a text color that reads on them.",
    heroOrbs: "Soft circles",
    slidePos: "Text position for this one",
    slidePosSame: "Like the cover",
    bannerCenter: "In the middle",
    sampleMarks: { shop: "Shop sign", bag: "Shopping bag", star: "Star", heart: "Heart", leaf: "Leaf", bolt: "Lightning" },
  },
  ar: {
    layoutPop: "لَمّة",
    chip: "الشارة الصغيرة فوق العنوان",
    accentWord: "الكلمة الملوّنة من العنوان",
    accentWordHint: "كلمة من العنوان تظهر بلون مميز",
    sticker: "الملصق الدائري",
    photo1: "الصورة الرئيسية (قوس)",
    photo2: "الصورة الثانية (مائلة)",
    colorAccent: "اللون المميز",
    colorBlob: "الشكل خلف الصور",
    colorSticker: "لون الملصق",
    chipsHint: "أزرار صغيرة ملوّنة ومائلة قليلًا. تحت كل زر اختر من القائمة إلى أين يذهب: جزء من هذه الصفحة، أو صفحة أخرى من متجرك، أو عنوان موقع.",
    chipLabel: "نص الزر",
    chipColor: "لون الزر",
    chipLink: "إلى أين يذهب",
    chipRemove: "إزالة هذا الزر",
    chipAdd: "إضافة زر",
    layoutOrbit: "صورة دائرية",
    pageBgTitle: "خلفية الصفحة",
    bgColorOpt: "لون خلفية الصفحة",
    bgFileOpt: "إرفاق خلفية",
    patArea: "مكان النقش",
    patAll: "كل الصفحة",
    patBelow: "تحت الغلاف",
    patTop: "أعلى الصفحة",
    patStrength: "وضوح النقش",
    patLight: "خفيف",
    patMedium: "متوسط",
    patStrong: "واضح",
    patFade: "يتلاشى نحو الأسفل",
    fillSolid: "لون واحد",
    fillGradient: "تدرّج",
    fillFrom: "اللون الأول",
    fillTo: "اللون الثاني",
    fillFlow: "تدرّج متحرك",
    textLook: "المحاذاة والشكل",
    alignRight: "محاذاة لليمين",
    alignCenter: "في الوسط",
    alignLeft: "محاذاة لليسار",
    bold: "عريض",
    italic: "مائل",
    bannerNth: "بنر",
    slideWords: "كلمات خاصة بها (اختياري)",
    slideWordsHint: "اترك أي خانة فارغة لتظهر كلمات الغلاف الأساسية.",
    slideTitle: "العنوان",
    slideText: "العنوان الفرعي",
    slideButton: "نص الزر",
    slideLeads: "إلى أين يذهب زرها",
    slideOwnWords: "كلمات على هذه الصورة (اختياري)",
    slideOwnWordsHint: "فارغة: تظهر الصورة وحدها. الزر يظهر فقط مع رابط.",
    slideLine: "نص قصير",
    optional: "اختياري",
    tileBig: "صورة كبيرة (بارتفاع صفّين)",
    tileNameLook: "شكل الاسم",
    nameShade: "على ظل داكن",
    nameLabel: "على بطاقة بيضاء",
    nameUnder: "تحت الصورة",
    cardsPick: "المنتجات في البطاقات",
    cardsHint: "اختر حتى 3 منتجات بالترتيب الذي تظهر به. إلى أن تختار تظهر أول منتجاتك.",
    cardsPicked: "مختار",
    cardsExtra: "لا يظهر في المتجر: تظهر أول 3 فقط. ألغِ اختياره، أو ألغِ اختيار منتج قبله ليظهر.",
    cardsNone: "لم تختر أي منتج: البطاقات مخفية. اختر منتجًا لتظهر من جديد.",
    cardsAuto: "استخدم أول منتجاتي",
    partMore: "الحجم واللون",
    kickerLatin: "سطر صغير فوق العنوان",
    tagLabel: "بطاقة السعر: اسم القطعة",
    tagPrice: "بطاقة السعر: السعر",
    colorGold: "لون التمييز (الكلمات المميّزة والأزرار)",
    colorTag: "لون بطاقة السعر",
    tilesCircles: "دوائر",
    tilesLogos: "شعارات العلامات",
    tilesLogosHint: "يظهر كل شعار كاملًا وبنفس الارتفاع في صف واحد في الوسط. الاسم يُقرأ للزوار المكفوفين فقط.",
    viewAllLeads: "إلى أين يذهب «عرض الكل»",
    viewAllEvery: "كل المنتجات",
    bandOn: "شريط بلون خاص على عرض الصفحة",
    bandBg: "لون الشريط",
    bandText: "لون النص في الشريط",
    infoCenter: "في المنتصف",
    textStyle: "الشكل",
    textPlain: "عادي",
    textStatement: "كتلة في المنتصف",
    textEyebrow: "سطر صغير فوق العنوان",
    textButton: "نص الزر (فارغ: بدون زر)",
    textLeads: "إلى أين يذهب الزر",
    textPic: "صورة بجانب النص",
    textPicHint: "اختياري. على الهاتف تظهر فوق النص.",
    textPicSide: "جهة الصورة",
    textPicStart: "قبل النص",
    textPicEnd: "بعد النص",
    textWidth: "عرض النص",
    textNarrow: "ضيّق",
    textFull: "كامل",
    trustTitle: "وعود قصيرة تحت الزر",
    trustAdd: "إضافة وعد",
    trustRemove: "إزالة هذا الوعد",
    titleOrnament: "زخرفة",
    hairlines: "خطوط رفيعة تحت الرأس وفوق التذييل",
    navPlace: "مكان الروابط (الاسم في المنتصف)",
    navBelow: "تحت الاسم",
    navStart: "في بداية السطر",
    cartLook: "زرا المفضلة والسلة",
    cartIcon: "أيقونات",
    cartText: HAS_SAVED_LIST ? "كلمات: المفضلة · السلة (٠)" : "كلمة: السلة (٠)",
    nameFont: "خط اسم المتجر",
    nameColor: "لون اسم المتجر",
    nameSize: "حجم اسم المتجر في رأس الصفحة",
    logoSize: "حجم الشعار",
    showName: "إظهار اسم المتجر بجانب الشعار",
    nameFontSame: "مثل العناوين",
    namePlace: "موضع الشعار والاسم",
    placeRight: "يمين",
    placeCenter: "الوسط",
    placeLeft: "يسار",
    namePlaceOther: "في المتجر الإنجليزي يظهر في الجهة المقابلة، لأن الإنجليزية تُقرأ من اليسار إلى اليمين.",
    tagline: "سطر صغير تحت الاسم",
    taglineWords: "نص السطر",
    taglinePh: "مثال: قهوة طازجة منذ 2010",
    taglineHint: "يظهر تحت اسم المتجر في رأس الصفحة. اتركه فارغًا ليختفي السطر.",
    taglineFont: "خط السطر",
    taglineColor: "لون السطر",
    taglineFontDefault: "رفيع وأنيق (الافتراضي)",
    pricesTitle: "لغة الأسعار",
    pricesAuto: "مثل لغة الصفحة",
    pricesAr: "عربي (٢٤ د.أ)",
    pricesEn: "إنجليزي (24 JOD)",
    nAfterPop: "إظهار نافذة منبثقة",
    popTitle: "عنوان النافذة",
    popText: "العنوان الفرعي",
    popButton: "زر النافذة",
    popBg: "لون النافذة",
    popAccent: "لون زر النافذة",
    popPic: "صورة النافذة (اختيارية)",
    popHint: "اضغط زر الاشتراك في المعاينة لترى النافذة أثناء تعديلها.",
    nAfter: "بعد الاشتراك",
    nAfterMsg: "إظهار رسالة الشكر",
    nAfterLink: "إظهارها ثم الذهاب إلى...",
    nSubs: "المشتركون",
    nSubsOpen: "عرض المشتركين",
    nSubsHint: "الإيميلات التي يتركها الزوّار في متجرك المنشور تُحفظ لك في التسويق > إشعارات العملاء. لا يُرسل إليهم شيء تلقائيًا.",
    colHidden: "هذا العمود مخفي، فلا يرى العملاء ما تكتبه هنا. أظهره من مفتاحه في «أعمدة التذييل».",
    colHiddenOpen: "فتح أعمدة التذييل",
    sizesTitle: "أحجام نصوص التذييل",
    szTitles: "عناوين الأعمدة",
    szText: "النصوص والروابط",
    szName: "اسم المتجر",
    morePics: "صور أخرى (كولاج صغير)",
    morePicsHint: "أضف حتى 3 صور أخرى. تظهر بجانب الأولى، متداخلة قليلًا ومائلة.",
    addPic: "إضافة صورة",
    removePic: "إزالة هذه الصورة",
    colsTitle: "أعمدة التذييل",
    colsHint: "أظهر كل عمود أو أخفه من مفتاحه هنا. اسحب العمود من مقبضه لتغيير ترتيبه (أو افتحه واستخدم زرّي التحريك)، أو أضف عمودًا خاصًا بك بعنوانه وروابطه.",
    cAbout: "الاسم والنص التعريفي",
    cPages: "روابط مهمة",
    cContact: "تواصل معنا",
    cSocial: "تابعنا",
    cLicenses: "رُخَص المتجر",
    colAdd: "إضافة عمود",
    colTitle: "عنوان العمود",
    colRemove: "إزالة هذا العمود",
    wordsTitle: "كلمات التذييل",
    wordsHint: "اتركه فارغًا ليظهر الاسم المعتاد.",
    wPages: "عنوان عمود الروابط",
    wContact: "عنوان عمود التواصل",
    wFollow: "عنوان عمود التواصل الاجتماعي",
    wLicenses: "عنوان عمود التراخيص",
    dCustom: "روابط القائمة الجانبية فقط: تضيفها في الأسفل",
    dOpen: "إعادة التسمية واختيار ما يظهر",
    dName: "العنوان في القائمة الجانبية",
    dIncludes: { categories: "التصنيفات التي تظهر فيها", pages: "الصفحات التي تظهر فيها", links: "روابط رأس الصفحة التي تظهر فيها", custom: "الروابط التي تظهر فيها" },
    dEmpty: "لا يوجد شيء بعد.",
    dEmptyLinks: "لا روابط في الهيدر بعد. أضفها من «روابط التنقل».",
    menuLinkAdd: "إضافة رابط في القائمة الجانبية",
    menuLinksTitle: "روابط القائمة الجانبية فقط",
    menuLinksHint: (cats: boolean) => `اختر ماذا تضم القائمة الجانبية أيضًا وإلى أين يذهب كل رابط: صفحة من المتجر أو جزء من الصفحة أو ${cats ? "تصنيف أو " : ""}منتج أو عنوان موقع. لكل واحد مفتاحه الخاص.`,
    tabsTitle: "روابطك الخاصة في التذييل",
    tabsHint: "أضف روابط مثل تواصل معنا أو الشحن. كل رابط يذهب إلى ما تختاره وله مفتاحه الخاص. غيّر مكانه بالأسهم (أو اسحبه من مقبضه).",
    tabLabel: "نص الرابط",
    tabWhere: "إلى أين يذهب الرابط",
    tabAdd: "إضافة رابط في التذييل",
    tabRemove: "إزالة هذا الرابط",
    tabDefault: "تواصل معنا",
    tabShow: "إظهار هذا الرابط",
    colUntitled: "عمود بلا عنوان",
    colLinksTitle: "روابط هذا العمود",
    colLinksHint: "لكل رابط نصّه والمكان الذي يذهب إليه.",
    colAsk: "هل تريد إزالة هذا العمود وروابطه؟",
    colContent: "تعديل ما يعرضه هذا العمود",
    colRename: "تغيير اسم هذا العمود",
    linkPickTarget: "اختر إلى أين يذهب هذا الرابط",
    linkOutside: "القائمة الجانبية تفتح أماكن داخل المتجر فقط، لذلك لن يظهر هذا الرابط فيها. اختر صفحة من المتجر أو جزءًا من الصفحة أو تصنيفًا.",
    pagesFrom: "صفحات المتجر: {p} · روابطك الخاصة: {o}",
    pagesHint: "لإظهار صفحة تعريفية هنا (مثل سياسة الاسترجاع)، افتحها من «الصفحات التعريفية» في لوحة التحكم وفعّل «عرض رابط الصفحة في تذييل الموقع».",
    licensesEmpty: "لا يظهر شيء بعد. أضف رقم الرخصة أو شعارها أو اسمها من «رُخَص المتجر».",
    licensesOpen: "فتح رُخَص المتجر",
    logoNameHint: "يُظهر شعار المتجر واسمه معًا أو يخفيهما.",
    logoMarkHint: "يظهر الاسم فقط: علامة الشعار مُطفأة في «الهوية».",
    aboutColOff: "هذا العمود مُطفأ، لذلك لا يظهر النص التعريفي.",
    autoColor: "تلقائي",
    autoColorNow: "تلقائي: اللون الذي يختاره الثيم",
    pickColor: "اختيار لون",
    lowContrast: "يصعب قراءته على هذه الخلفية. سيستخدم المتجر لون نص تلقائيًا.",
    lowContrastKept: "يصعب قراءته على جزء من هذا التدرّج. سيُبقي المتجر لونك، فتأكّد أنه ما زال مقروءًا.",
    lowContrastText: "يصعب قراءة لون النص على هذه الخلفية. سيستخدم المتجر لون نص تلقائيًا.",
    lowContrastIn: (places: string) => `يصعب قراءته في الأماكن التالية: ${places}. سيستخدم المتجر هناك لون نص تلقائيًا.`,
    placeHeader: "رأس الصفحة",
    placeFooter: "تذييل الصفحة",
    socialBad: "الصق رابط صفحتك كاملًا، أو اكتب @الاسم.",
    emailBad: "يبدو أن البريد غير صحيح. مثال: name@store.com",
    contactNeeded: "أضف رقم هاتف أو واتساب صحيحًا. يحتاج العملاء أحدهما للتواصل معك، ولا يُحفظ المتجر بدونه.",
    socialPh: "الرابط أو @الاسم",
    eyebrowSize: "حجم السطر الصغير",
    cardOpens: "الضغط على المنتج يفتح صفحته",
    drawerTitle: "ماذا تعرض القائمة الجانبية",
    drawerHint: "فعّل أو ألغِ كل مجموعة، واسحب المجموعة لأعلى أو أسفل لتغير ترتيبها.",
    dCategories: "أقسام المنتجات: من منتجاتك",
    dPages: "صفحات المتجر: من «الصفحات»",
    dLinks: "روابط رأس الصفحة: تُضبط في «روابط التنقل»",
    buttonLeads: "إلى أين يذهب هذا الزر",
    button2Leads: "إلى أين يذهب الزر الثاني",
    titleFont: "خط العنوان",
    productsCard: "بطاقات المنتجات",
    titleFontTheme: "خط الثيم", fontArOnly: "يكتب العربية فقط: يظهر النص الإنجليزي بخط ريديكس", subFont: "خط العنوان الفرعي", fromTheme: "من ثيم {t} الذي اشتريته",
    addButton: "إضافة زر آخر",
    secondButton: "الزر الثاني",
    removeButton: "إزالة هذا الزر",
    storePages: "صفحات المتجر",
    chipMove: "اسحب الزر بالماوس إلى مكان جديد، مباشرة على الصفحة أو في هذه القائمة. الأول يظهر أولًا في الصف.",
    chipRules: "كيف ينتظم الصف",
    chipAlign: "أين تتجمع الأزرار",
    alStart: "البداية",
    alCenter: "المنتصف",
    alEnd: "النهاية",
    chipTilt: "إمالة الأزرار قليلًا",
    chipSize: "حجم الأزرار",
    szS: "صغير",
    szM: "متوسط",
    szL: "كبير",
    nTitle: "العنوان",
    nAccent: "الكلمة الملوّنة من العنوان",
    nText: "العنوان الفرعي",
    nButton: "الزر",
    nPlaceholder: "نص حقل الإيميل",
    nThanks: "رسالة الشكر",
    nHint: "يكتب الزائر إيميله ويضغط الزر، وفي متجرك المنشور تُحفظ الإيميلات لك في التسويق > إشعارات العملاء.",
    perks: "المزايا", perkNew: "ميزة جديدة", perkIcon: "الأيقونة", perkTitlePh: "مثال: توصيل سريع", perkSubPh: "مثال: لكل مناطق الأردن خلال يومين", perksLook: "شكل المربعات", perksBg: "خلفية المربع", perksBorder: "الإطار", borderNone: "بدون", borderThin: "رفيع", borderThick: "عريض", borderColor: "لون الإطار",
    nBg: "لون الكتلة",
    nAccentColor: "لون الكلمة الملوّنة",
    nButtonColor: "لون الزر",
    stylePop: "لَمّة",
    cardAdd: "زر الإضافة للسلة",
    addWide: "زر عريض",
    addPlus: "+ دائري",
    addHover: "على الصورة",
    priceColor: "لون السعر",
    addColor: "لون زر + الدائري",
    titlePop: "لَمّة",
    navPill: "لَمّة",
    navBarHint: "تظهر روابطك في شريط تحت رأس الصفحة وفوق أول قسم (مثل: رجالي، نسائي، أطفال). كل رابط ينقل الزائر إلى صفحة في متجرك أو إلى جزء من هذه الصفحة.",
    navSidebarOff: "القائمة الجانبية مخفية، فلا يجد العملاء طريقة للتنقل. أظهرها من إعدادات القائمة الجانبية، أو أضف روابط في الأسفل.",
    navNoLinks: "لا رابط جاهزًا بعد، فلا يرى العملاء أي رابط في رأس الصفحة. أضف رابطًا في الأسفل، واكتب اسمه واختر وجهته.",
    navActive: "لون الرابط المختار",
    navCart: "لون زر السلة",
    footerStyle: "شكل التذييل",
    footerFull: "كامل (بخلفية ملوّنة وأعمدة)",
    footerSimple: "بسيط (بلا تلوين، في صف)",
    bannerVariant: "شكل البنر",
    variantPhoto: "صورة",
    variantCard: "لَمّة",
    cardColor: "لون البطاقة",
    shape: "شكل الصورة",
    shapeArch: "قوس",
    shapeTilt: "مائلة",
    btnColor: "لون الزر",
    linkAsk: "هل تريد حذف هذا الرابط؟",
    colorAuto: "تلقائي",
    colorReset: "إعادة ضبط",
    saleColor: "لون الخصم",
    saleColorHint: "يلوّن شارات الخصم والسعر بعد الخصم والرقم على السلة، كما في المثال تحت الألوان.",
    saleSample: "مثال",
    saleColorAuto: "إعادة ضبط (لون المتجر)",
    linkColor: "لون الرابط",
    heroTextPos: "مكان النص",
    textPosCenter: "على الجانب",
    textPosBottomStart: "أسفل الجانب",
    textPosBottomCenter: "أسفل الوسط",
    textPosHint: "«أسفل الوسط» يخفي صور المنتجات.",
    heroHeight: "ارتفاع الغلاف",
    heightNormal: "عادي",
    heightTall: "طويل",
    heroSize: "مقاس الغلاف",
    sizeW: "العرض",
    sizeH: "الارتفاع",
    sizeLinked: "مرتبطان: يتغير العرض والارتفاع معًا",
    sizeUnlinked: "منفصلان: يتغير كل واحد وحده",
    sizeAuto: "الرجوع إلى المقاس التلقائي",
    heroFullWidth: "بعرض الصفحة كاملًا",
    heroShade: "تظليل الصور",
    heroShadeHint: "عند الإيقاف تظهر الصور والفيديو كما هي. اختر لونًا للنص يُقرأ عليها.",
    heroOrbs: "دوائر خفيفة",
    slidePos: "مكان النص لهذه",
    slidePosSame: "مثل الغلاف",
    bannerCenter: "في الوسط",
    sampleMarks: { shop: "واجهة متجر", bag: "حقيبة تسوّق", star: "نجمة", heart: "قلب", leaf: "ورقة شجر", bolt: "برق" },
  },
};
const popPastels = ["#ff8fb1", "#c9b6ff", "#ffe36e", "#b9f3d0", "#ffb787", "#ffffff"];

/** A row of choices: one is on. */
/* Looks that come with a theme of the theme store: offered only once that theme is bought (the store keeps only those, see
   withoutUnboughtLooks in themes.ts). Trying a theme from the theme store shows them in the preview. */
const lockedBy = (themeId: string | undefined): ThemeInfo | null => (themeId && !ownsLook(themeId) ? findTheme(themeId) : null);

/* The fields that are there because of a theme he bought (its layout's own words, pictures and colors): every Part, color and
   choice inside gets the theme's mark */
const FromTheme = createContext<string | undefined>(undefined);
/** A * beside an option or a field that comes with a theme he bought from the theme store (free themes have none): Purple
    on light, Dark on a chosen (Lavender) choice. It was the gold of the old Theme store button. */
function ThemeMark({ lang, theme, on = false }: { lang?: Lang; theme?: string; on?: boolean }) {
  const t = theme && loadThemeState().owned.some((o) => o.id === theme) ? findTheme(theme) : null;
  if (!t) return null;
  const tip = lang ? popT[lang].fromTheme.replace("{t}", t.name[lang]) : undefined;
  return <span title={tip} aria-label={tip} className={`ms-1 inline-block shrink-0 text-sm font-extrabold leading-none ${on ? "text-onink" : "text-primary"}`}>*</span>;
}

/* the theme the page uses (or is built over), from the designer: a theme's own options are offered only while it is used */
export const UsingTheme = createContext("");

/* a look of a theme he does not own is never shown (no lock, no note: nothing about a theme he has not bought). One he owns is
   offered while the page uses that theme, and still shows when his design already uses it. */
const segShown = <T extends string, O extends { key: T; theme?: string }>(all: O[], value: T, using: string) => all.filter((o) => !o.theme || isOwnCopy() || (!lockedBy(o.theme) && (o.theme === using || o.key === value)));
/* nothing to choose: no choice left, or only the one already chosen (owner, 17 Dec 2026, decision #61: a setting that offers
   one choice is hidden) */
const oneChoice = (shown: { key: string }[], value: string) => shown.length === 0 || (shown.length === 1 && shown[0].key === value);

/** What holds a row of choices (its Part, with its name): hidden whole while the row has only one choice to offer (decision #61) */
function IfChoices<T extends string>({ value, options, children }: { value: T; options: { key: T; theme?: string }[]; children: React.ReactNode }) {
  const using = useContext(UsingTheme);
  return oneChoice(segShown(options, value, using), value) ? null : <>{children}</>;
}

/** A row of choices. An option with a `theme` is a look of that theme: offered only while the page uses that theme and he owns it.
    With only one choice to offer it is not shown (decision #61). */
function Seg<T extends string>({ value, options: all, onChange, cols = 2, lang }: { value: T; options: { key: T; label: string; theme?: string }[]; onChange: (v: T) => void; cols?: number; lang?: Lang }) {
  const using = useContext(UsingTheme);
  const options = segShown(all, value, using);
  if (oneChoice(options, value)) return null;
  return (
    <div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(cols, Math.max(1, options.length))}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button key={o.key} type="button" onClick={() => onChange(o.key)} aria-pressed={value === o.key} className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${value === o.key ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
            {o.label}
            <ThemeMark lang={lang} theme={o.theme} on={value === o.key} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** A background: one color, or a gradient from one color to another. Every background color of the store uses it. */
function FillPicker({ lang, value, fallback, onChange, label, list }: { lang: Lang; value: string; fallback: string; onChange: (v: string) => void; label: string; list?: string[] }) {
  const w = popT[lang];
  const bad = dc[lang].identity.hexBad;
  const grad = isGradient(value);
  const [a, b] = grad ? [fillColors(value)[0] ?? fallback, fillColors(value)[1] ?? "#dcc6ff"] : [value || fallback, ""];
  /* switching to a gradient starts it fading into the Lavender tint #dcc6ff (it was the pale orange #fbd9bf, before that mint) */
  /* a moving gradient stays moving when its colors change */
  const flow = isFlowing(value);
  const make = (x: string, y: string) => (flow ? flowingOf(x, y) : gradientOf(x, y));
  /* the last gradient he made: back on «تدرّج» / "Gradient" it comes back (its second color, moving or not) instead of the
     default (designer notes: switching to one color and back forgot it) */
  const lastGrad = useRef(grad ? value : "");
  if (grad) lastGrad.current = value;
  const regrad = () => {
    const was = lastGrad.current;
    const to = was ? fillColors(was)[1] ?? "#dcc6ff" : "#dcc6ff";
    return was && isFlowing(was) ? flowingOf(a, to) : gradientOf(a, to);
  };
  return (
    <div className="space-y-3">
      <Seg value={grad ? "gradient" : "solid"} onChange={(k) => onChange(k === "gradient" ? regrad() : a)} options={[{ key: "solid", label: w.fillSolid }, { key: "gradient", label: w.fillGradient }]} />
      {grad ? (
        <>
          {/* how the gradient looks */}
          <span aria-hidden className="block h-8 rounded-lg ring-1 ring-black/10" style={{ background: value }} />
          <Toggle on={flow} onChange={(on) => onChange(on ? flowingOf(a, b) : gradientOf(a, b))} label={w.fillFlow} />
          <p className="text-xs font-semibold text-fg/80">{w.fillFrom}</p>
          <ColorPicker value={a} onChange={(c) => onChange(make(c, b))} label={`${label}: ${w.fillFrom}`} bad={bad} list={list} />
          <p className="text-xs font-semibold text-fg/80">{w.fillTo}</p>
          <ColorPicker value={b} onChange={(c) => onChange(make(a, c))} label={`${label}: ${w.fillTo}`} bad={bad} list={list} />
        </>
      ) : (
        <ColorPicker value={a} onChange={onChange} label={label} bad={bad} list={list} />
      )}
    </div>
  );
}

/** The color the texts of the store have now (the theme's text color): shown in a color box that has not been changed yet */
export const TextColorNow = createContext("#1f0433");
/* the store color, for the colors that follow it until he picks one (a perk box's border) */
export const StoreColorNow = createContext("#ae72ff");
/** The page's background and the store color the cover falls back to, so a color box can say when its color vanishes there */
export const PageLookNow = createContext({ bg: "#ffffff", primary: "#ae72ff", text: "#1f0433", title: "#1f0433", accent: "#ae72ff", titleSize: 24 });

/** A color code to type, in a color box: a full code is used at once; leaving the box with a wrong one shows the color again */
function HexBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      value={typed ?? value}
      onChange={(e) => {
        const v = `#${e.target.value.replace(/\s/g, "").replace(/^#+/, "")}`.slice(0, 7);
        setTyped(v);
        /* only a whole code (#abc or #aabbcc) changes the color while typing */
        if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) {
          const full = normalizeHex(v);
          if (full && full !== value.toLowerCase()) onChange(full);
        }
      }}
      onBlur={() => setTyped(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") (e.target as HTMLInputElement).blur();
      }}
      spellCheck={false}
      maxLength={7}
      aria-label={label}
      className="w-[4.5rem] bg-transparent text-xs font-bold uppercase tabular-nums outline-none"
    />
  );
}

/** The color of one text: a swatch that opens the color picker and shows the color it has now.
    `auto` is the color the preview draws when nothing is chosen (white on a banner); without it, the store's text color.
    `on` is what the text sits on (one background, or each of the cover's): a chosen color that vanishes there is warned about,
    and the store draws the automatic one instead; on a gradient the store keeps his color and the note says so (decision #23). */
function ColorChip({ lang, label, value, auto, onChange, onReset, on }: { lang?: Lang; label: string; value: string | undefined; auto?: string; onChange: (v: string) => void; onReset?: () => void; on?: string | string[] }) {
  const now = useContext(TextColorNow);
  const shown = value || auto || now;
  const w = popT[lang ?? "ar"];
  const fromTheme = useContext(FromTheme);
  const fails = value && on !== undefined ? (Array.isArray(on) ? on : [on]).filter((bg) => !readsOn(value, bg)) : [];
  const vanishes = fails.length > 0;
  /* the swatch opens the same color circles and code box as every other color setting, under the row (designer notes:
     it opened the computer's own color window) */
  const [picking, setPicking] = useState(false);
  return (
    <div>
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-fg/80">{label}<ThemeMark lang={lang} theme={fromTheme} /></span>
      <div className="flex items-center gap-2" dir="ltr">
        {/* a chosen color can go back to the automatic one */}
        {value && onReset && <button type="button" onClick={onReset} className="me-1 text-xs font-semibold text-primary hover:underline">{w.colorReset}</button>}
        <span className="flex items-center gap-2 rounded-lg border border-fg/15 px-2 py-1 transition focus-within:border-primary hover:bg-soft">
          <button type="button" onClick={() => setPicking((x) => !x)} aria-expanded={picking} aria-label={label} className="h-6 w-6 shrink-0 cursor-pointer rounded-full ring-1 ring-black/15" style={{ background: /^#[0-9a-f]{3,8}$/i.test(shown) ? shown : "#1f0433" }} />
          {/* the code can be typed too ("#abc", "abc"); a wrong one goes back to the color it has when he leaves the box */}
          <HexBox value={shown} onChange={onChange} label={label} />
          {/* nothing chosen yet: the color comes by itself */}
          {!value && <span className="text-[10px] font-semibold text-muted">{w.colorAuto}</span>}
        </span>
      </div>
    </div>
    {picking && (
      <div className="mt-2 rounded-xl bg-soft/70 p-2">
        <ColorPicker value={normalizeHex(shown) ?? "#1f0433"} onChange={onChange} label={label} bad={dc[lang ?? "ar"].identity.hexBad} />
      </div>
    )}
    <Bad show={vanishes} text={fails.every((bg) => isGradient(bg)) ? w.lowContrastKept : w.lowContrast} />
    </div>
  );
}

/** A text size with a - and a + (2 px at a time), a box to type any size, and a way back to the theme's own size. */
/** The cover's width and height in px, each with a slider and a box to type in. Linked at first: moving one moves the other
    so the cover keeps its shape; the chain between them separates them. */
type CoverBox = { width?: number; height?: number; unlinked?: boolean };
const COVER = { w: [320, 1600], h: [160, 900] } as const;
function CoverSize({ lang, box, tall, full, onChange }: { lang: Lang; box?: CoverBox; tall: boolean; full: boolean; onChange: (b: CoverBox | undefined) => void }) {
  const pp = popT[lang];
  /* before he changes anything: about the size the cover has on its own */
  const w = box?.width ?? 1200;
  const h = box?.height ?? (tall ? 720 : 300);
  const linked = !box?.unlinked;
  const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.round(Math.min(hi, Math.max(lo, v)));
  /* the shape when he started typing in a box: each number typed is scaled from it, so passing through "45" on the way to
     "450" never bends the shape (a width or height stopped at its end would otherwise change it for good) */
  const start = useRef<{ w: number; h: number } | null>(null);
  const setW = (v: number) => { const b = start.current ?? { w, h }; onChange({ ...box, width: clamp(v, COVER.w), height: linked ? clamp((b.h * v) / b.w, COVER.h) : h }); };
  const setH = (v: number) => { const b = start.current ?? { w, h }; onChange({ ...box, height: clamp(v, COVER.h), width: linked ? clamp((b.w * v) / b.h, COVER.w) : w }); };
  const row = (label: string, value: number, range: readonly [number, number], set: (v: number) => void, off = false) => (
    <div className={off ? "opacity-50" : ""}>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-sm font-semibold">
        <span>{label}</span>
        <span dir="ltr" className="flex items-center gap-1 text-xs text-muted">
          {off ? (
            <span className="inline-flex h-8 w-20 items-center justify-end rounded-lg border border-control px-2 text-sm text-fg">{value}</span>
          ) : (
            <span onBlur={() => (start.current = null)} className="contents">
              <NumberBox value={value} min={range[0]} max={range[1]} onChange={set} onFocus={() => (start.current = { w, h })} label={label} className="h-8 w-20 rounded-lg border border-control bg-transparent px-2 text-end text-sm text-fg outline-none focus:border-primary" />
            </span>
          )}
          px
        </span>
      </div>
      <input type="range" min={range[0]} max={range[1]} step={10} value={value} disabled={off} onChange={(e) => set(Number(e.target.value))} aria-label={label} className="h-1.5 w-full cursor-pointer accent-[rgb(var(--primary))]" />
      <p dir="ltr" className="mt-1 text-end text-[11px] text-muted">{range[0]}–{range[1]} px</p>
    </div>
  );
  return (
    <div className="space-y-2">
      {/* edge to edge, the cover is as wide as the page */}
      {row(pp.sizeW, w, COVER.w, setW, full)}
      <div className="flex items-center gap-2">
        <span className="h-px flex-1 bg-fg/10" />
        <button type="button" onClick={() => onChange({ ...box, unlinked: linked })} aria-pressed={linked} title={linked ? pp.sizeLinked : pp.sizeUnlinked} aria-label={linked ? pp.sizeLinked : pp.sizeUnlinked} className={`grid h-8 w-8 place-items-center rounded-full border transition ${linked ? "border-ink bg-ink text-onink" : "border-fg/15 text-muted hover:text-fg"}`}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {linked ? <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.5 1.5" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.5-1.5" /></> : <><path d="M15 7h2a5 5 0 0 1 0 10h-2M9 17H7A5 5 0 0 1 7 7h2" /></>}
          </svg>
        </button>
        <span className="h-px flex-1 bg-fg/10" />
      </div>
      {row(pp.sizeH, h, COVER.h, setH)}
      <p className="text-xs text-muted">{linked ? pp.sizeLinked : pp.sizeUnlinked}</p>
      {box && (box.width || box.height) && (
        <button type="button" onClick={() => onChange(undefined)} className="text-xs font-semibold text-primary hover:underline">{pp.sizeAuto}</button>
      )}
    </div>
  );
}

/** A subtitle's own font (empty: the theme's) */
function SubFontField({ lang, value, onChange }: { lang: Lang; value?: HeroFont; onChange: (v: HeroFont | undefined) => void }) {
  const pp = popT[lang];
  return (
    <Part lang={lang} label={pp.subFont}>
      <FontGrid lang={lang} value={value} onChange={(k) => onChange(k || undefined)} first={pp.titleFontTheme} />
    </Part>
  );
}

const titleLines = { en: { under: "Line under the title" }, ar: { under: "سطر تحت العنوان" } };

/** A section title's own size, color and font (each empty: the theme's), and the small lines over and under it */
function TitleLookFields({ lang, value, onChange }: { lang: Lang; value?: TitleLook; onChange: (v: TitleLook | undefined) => void }) {
  const t = dc[lang];
  const pp = popT[lang];
  const page = useContext(PageLookNow);
  const set = (patch: Partial<TitleLook>) => {
    const next = { ...value, ...patch };
    onChange(Object.values(next).some((x) => x !== undefined) ? next : undefined);
  };
  /* the small line over the title and the line under it: some themes bring them, and any title can have them */
  const line = (k: "eyebrow" | "sub", label: string, max: number) => (
    <Field label={`${label} (${pp.optional})`}>
      <input data-title-line={k} value={value?.[k]?.[lang] ?? ""} onChange={(e) => { const words = { en: "", ar: "", ...value?.[k], [lang]: e.target.value }; set({ [k]: words.en || words.ar ? words : undefined }); }} aria-label={label} maxLength={max} className={`${input} h-10`} />
      <CharCount value={value?.[k]?.[lang] ?? ""} text={value?.[k]} max={max} />
      <RudeNote lang={lang} text={value?.[k]?.[lang]} />
    </Field>
  );
  return (
    <div className="space-y-3">
      {line("eyebrow", t.luxe.heroEyebrow, 60)}
      {line("sub", titleLines[lang].under, 120)}
      <Stepper lang={lang} label={t.luxe.textSize} value={value?.size ?? page.titleSize} auto={value?.size === undefined} onChange={(size) => set({ size })} onReset={() => set({ size: undefined })} min={12} max={120} />
      <ColorChip lang={lang} label={t.luxe.textColor} value={value?.color} onChange={(color) => set({ color })} onReset={() => set({ color: undefined })} on={page.bg} />
      <Part lang={lang} label={pp.titleFont}>
        <FontGrid lang={lang} value={value?.font} onChange={(font) => set({ font })} first={pp.titleFontTheme} />
      </Part>
    </div>
  );
}

function Stepper({ lang, label, value, auto, onChange, onReset, min = 10, max = 160 }: { lang: Lang; label: string; value: number; auto: boolean; onChange: (v: number) => void; onReset: () => void; min?: number; max?: number }) {
  const lx = dc[lang].luxe;
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  /* the size right now, so holding − or + keeps counting from the last step */
  const now = useRef(value);
  now.current = value;
  /* the usual size (the theme's): coming back to it by hand is the usual size again, so the change is undone, not a new one */
  const usual = useRef<number | null>(null);
  if (auto) usual.current = value;
  const put = (n: number) => (n === usual.current ? onReset() : onChange(n));
  const go = (d: number) => {
    const next = clamp(now.current + d);
    if (next === now.current) return false;
    now.current = next;
    put(next);
    return true;
  };
  /* press and hold: one step at once, then on and on until let go (or the end of the range) */
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const hold = (d: number) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    stop();
    if (!go(d)) return;
    const again = () => { timer.current = go(d) ? setTimeout(again, 70) : null; };
    timer.current = setTimeout(again, 400);
    window.addEventListener("pointerup", stop, { once: true });
    window.addEventListener("pointercancel", stop, { once: true });
  };
  /* the keyboard (Enter or Space) still steps once */
  const key = (d: number) => (e: React.MouseEvent) => { if (e.detail === 0) go(d); };
  const btn = "grid h-9 touch-manipulation select-none place-items-center rounded-lg border border-fg/15 text-base font-bold transition hover:bg-soft disabled:opacity-30 disabled:hover:bg-transparent";
  /* two rows, so every size control lines up the same: its name (and the reset link) above, then − size + across the whole width */
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-fg/80">{label} <span dir="ltr" className="whitespace-nowrap font-normal text-muted">({min}–{max} px)</span></span>
        {!auto && <button type="button" onClick={onReset} className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:underline">{lx.sizeReset}</button>}
      </div>
      <div className="grid grid-cols-[2.25rem_1fr_2.25rem] items-center gap-1.5" dir="ltr">
        <button type="button" className={btn} disabled={value <= min} onPointerDown={hold(-1)} onPointerLeave={stop} onClick={key(-1)} onContextMenu={(e) => e.preventDefault()} aria-label={lx.sizeSmaller} title={lx.sizeSmaller}>−</button>
        <label className="flex h-9 items-center rounded-lg border border-control px-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
          {/* typed sizes (Arabic digits too) show at once when in range; an empty box goes back to the usual size */}
          <NumberBox
            value={value}
            min={min}
            max={max}
            onChange={put}
            onBlank={onReset}
            label={label}
            className="w-full min-w-0 bg-transparent text-center text-sm font-bold tabular-nums outline-none"
          />
          <span className="text-xs text-muted">px</span>
        </label>
        <button type="button" className={btn} disabled={value >= max} onPointerDown={hold(1)} onPointerLeave={stop} onClick={key(1)} onContextMenu={(e) => e.preventDefault()} aria-label={lx.sizeBigger} title={lx.sizeBigger}>+</button>
      </div>
    </div>
  );
}

/** Asks once before a link is deleted: the same red question as deleting an element, under that link. */
function LinkAsk({ lang, onYes, onNo, text }: { lang: Lang; onYes: () => void; onNo: () => void; /* another question than "Delete this link?" */ text?: string }) {
  const t = dc[lang];
  return (
    /* the question on its line, and the two answers side by side under it, the same size */
    <div className="rounded-lg bg-rose-500/10 p-3">
      <p className="text-xs font-semibold text-rose-700">{text ?? popT[lang].linkAsk}</p>
      <div className="mt-2.5 flex gap-2">
        <button type="button" onClick={onYes} className="inline-flex h-8 flex-1 items-center justify-center rounded-md bg-rose-600 px-3 text-xs font-semibold text-white transition hover:bg-rose-700">{t.deleteYes}</button>
        <button type="button" onClick={onNo} className="inline-flex h-8 flex-1 items-center justify-center rounded-md border border-fg/20 bg-card px-3 text-xs font-semibold transition hover:bg-soft">{t.cancel}</button>
      </div>
    </div>
  );
}

const roundBtnSm = "grid h-7 w-7 max-lg:h-9 max-lg:w-9 shrink-0 place-items-center rounded-md text-muted transition hover:bg-fg/10 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent";
const menuBtn = "flex items-center gap-1.5 rounded-md border border-fg/15 px-2.5 py-1 text-xs font-semibold text-muted transition hover:bg-soft hover:text-fg";
const roundBtn = "grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-fg/10 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent";

/** The small editor of one text: right, center or left, bold and italic. Pressing the chosen alignment again goes back to the theme's. */
function StyleBar({ lang, value, onChange, boldNow, alignNow }: { lang: Lang; value?: TextStyle; onChange: (v: TextStyle) => void; /* whether the text is bold in the theme */ boldNow: boolean; /* where the text sits while none is chosen (the theme's), shown as the chosen one (designer notes: none looked chosen) */ alignNow?: "left" | "center" | "right" }) {
  const w = popT[lang];
  const v = value ?? {};
  const align = v.align ?? alignNow;
  const bold = v.bold ?? boldNow;
  const btn = (on: boolean) => `grid h-9 w-9 place-items-center rounded-lg border text-sm transition ${on ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`;
  const lines = (a: "left" | "center" | "right") => (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d={a === "left" ? "M4 6h16M4 10h10M4 14h16M4 18h10" : a === "center" ? "M4 6h16M7 10h10M4 14h16M7 18h10" : "M4 6h16M10 10h10M4 14h16M10 18h10"} />
    </svg>
  );
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-fg/80">{w.textLook}</p>
      {/* dir="ltr" so the left button is on the left and the right one on the right, in both languages */}
      <div dir="ltr" className="flex flex-wrap items-center gap-1.5">
        {(["left", "center", "right"] as const).map((a) => (
          <button key={a} type="button" onClick={() => onChange({ ...v, align: v.align === a ? undefined : a })} aria-pressed={align === a} aria-label={a === "left" ? w.alignLeft : a === "center" ? w.alignCenter : w.alignRight} title={a === "left" ? w.alignLeft : a === "center" ? w.alignCenter : w.alignRight} className={btn(align === a)}>
            {lines(a)}
          </button>
        ))}
        <span aria-hidden className="mx-1 h-6 w-px bg-fg/15" />
        <button type="button" onClick={() => onChange({ ...v, bold: !bold })} aria-pressed={bold} aria-label={w.bold} title={w.bold} className={`${btn(bold)} font-extrabold`}>B</button>
        <button type="button" onClick={() => onChange({ ...v, italic: !v.italic })} aria-pressed={!!v.italic} aria-label={w.italic} title={w.italic} className={`${btn(!!v.italic)} font-serif italic`}>I</button>
      </div>
    </div>
  );
}

/** Where a button leads, shown inside that button's block under its text */
/** A second button beside the first: "Add another button" until he adds it, then its text and where it leads, with a way to
    remove it again. It opens by itself when he clicks that button in the preview. */
/** Under a hero button's words while they are empty in this language: the store does not show that button (see btnText in sections.tsx) */
function ButtonHiddenNote({ lang }: { lang: Lang }) {
  return <p className="mt-1.5 text-xs font-medium text-muted">{lang === "ar" ? "الزر مخفي ما دام بلا نص" : "The button is hidden while it has no text"}</p>;
}

function MoreButton({ lang, value, onChange, onRemove, children }: { lang: Lang; value: { en: string; ar: string }; onChange: (v: { en: string; ar: string }) => void; onRemove: () => void; children: React.ReactNode }) {
  const pp = popT[lang];
  const focus = useContext(PartFocus);
  const has = !!(value.en.trim() || value.ar.trim());
  const [open, setOpen] = useState(has);
  useEffect(() => {
    if (focus.field === "button2") setOpen(true);
  }, [focus.field, focus.n]);
  if (!open && !has)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/50 bg-primary/5 text-sm font-bold text-primary transition hover:bg-primary/10">
        {ic.plus}
        {pp.addButton}
      </button>
    );
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-fg/10 p-3">
      <span className="block text-xs font-semibold text-fg/80">{pp.secondButton}</span>
      <input data-field="button2" value={value[lang]} onChange={(e) => onChange({ ...value, [lang]: e.target.value })} maxLength={60} aria-label={pp.secondButton} autoFocus={!has} className={`${input} h-11`} />
      <CharCount value={value[lang] ?? ""} text={value} max={60} />
      <RudeNote lang={lang} text={value[lang]} />
      {!value[lang]?.trim() && <ButtonHiddenNote lang={lang} />}
      {children}
      <button type="button" onClick={() => { onRemove(); setOpen(false); }} className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:underline">{ic.trash}{pp.removeButton}</button>
    </div>
  );
}

/** Where the store's products are (its products part, see shopTarget): a hero button he never set leads there */
const ShopNow = createContext("");

/** The Shop now target for every panel, worked out ONCE from the home design (`cfg`: the home page's config, never a page's
    own blocks): the store's ctx.shop on every page is the home page's products part (StorefrontTheme pageShop), so the
    designer's notes, link lists and new buttons/chips use that same one while he edits an info page or a store page's
    blocks too. The same rule as pageShop: never a block customers see empty (Featured with nothing picked, Deals with no
    sale). Goes inside PreviewProducts (the preview's products). */
export function HomeShopNow({ cfg, lang, children }: { cfg: StorefrontConfig; lang: Lang; children: React.ReactNode }) {
  const { partData, sells } = usePartData(lang);
  const shop = shopAt(cfg, partData, lang, sells);
  return <ShopNow.Provider value={shop}>{children}</ShopNow.Provider>;
}
/** What the panels' checks of what customers see read: the preview's products (the store's, or his own list while he
    edits) and the store's ratings (ratings.ts, the same ones its preview reads: StorefrontTheme), and what the store
    offers (sellsOf). The same input as the store's own empty check (sections.tsx emptyForCustomers), so a block (an empty
    reviews block of real ratings too) is empty in the designer exactly when it is on the store. */
function usePartData(lang: Lang): { partData: PartData; sells: Sells } {
  const previewOf = useContext(PreviewProducts);
  const stored = useStoreData(lang, previewOf.sample);
  const ratings = useShownRatings();
  const partData = previewOf.products ? { products: previewOf.products, categories: previewCategories(previewOf.products), catList: stored.catList, isDemo: false, ratings } : { ...stored, ratings };
  const sells = sellsOf(usePublicSettings(), stored);
  return { partData, sells };
}

/* A button (or link) with words and nowhere to go is not shown, to customers or in the preview: what its card and its
   destination say, and the note's look (it opens the place to choose a destination) */
/* a button with words and nowhere to go: the store leaves the button out (the rest of the block stays) */
const hiddenWords = { en: "The button stays hidden from customers until you choose where it goes.", ar: "الزر مخفي عن العملاء حتى تختار إلى أين يأخذهم." };
/* a picture tile whose page he deleted (owner, 19 Dec 2026): it keeps that link, so customers don't see it (config.ts
   hideDeadPageLinks) until he picks another place; said on its card while the card is closed too */
const tilePageGoneWords = { en: "Hidden from customers: its page was deleted. Choose where it goes.", ar: "مخفية عن العملاء: حُذفت صفحتها. اختر وجهتها من جديد." };
/* its page has no title in a language of the store (storefront/pageLanguage.ts): hidden from the customers reading it */
const tilePageUntitledWords = {
  en: { ar: "Hidden from customers reading Arabic: its page has no Arabic title. Give the page an Arabic title.", en: "Hidden from customers reading English: its page has no English title. Give the page an English title." },
  ar: { ar: "مخفية عن العملاء بالعربية: صفحتها بلا عنوان بالعربية. أضف للصفحة عنوانًا بالعربية.", en: "مخفية عن العملاء بالإنجليزية: صفحتها بلا عنوان بالإنجليزية. أضف للصفحة عنوانًا بالإنجليزية." },
};
const hasWords = (b?: { en?: string; ar?: string }) => !!(b?.en?.trim() || b?.ar?.trim());
const flagCls = "flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-amber-800 transition hover:bg-amber-100";
/* the note on a closed item card: opens the card, then the part inside it that the note points at */
const openFlagged = (from: HTMLElement) => {
  const card = from.closest<HTMLElement>("[data-item-card]");
  card?.querySelector<HTMLButtonElement>(":scope > div > button[aria-expanded=false], :scope > div > div > button[aria-expanded=false]")?.click();
  setTimeout(() => card?.querySelector<HTMLButtonElement>("[data-part-flag]")?.click(), 320);
};

/** Where a button leads. A button set to nowhere gets a warning (`warn` false: a picture, where nowhere is normal); given its
    `words`, only when it has some (it is hidden from customers then), in the words of the other hidden buttons. */
function Leads({ lang, label, value, onChange, warn = true, words }: { lang: Lang; label: string; value: string; onChange: (v: string) => void; warn?: boolean; words?: { en?: string; ar?: string } }) {
  const hidden = warn && !value.trim() && (words === undefined || hasWords(words));
  return (
    <div className="mt-3" data-leads={hidden ? "hidden" : undefined}>
      <p className="mb-1.5 text-xs font-semibold text-fg/80">{label}</p>
      <LinkPicker lang={lang} value={value} onChange={onChange} label={label} />
      {hidden && (
        <p role="status" className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">
          <span aria-hidden>⚠</span>
          {hiddenWords[lang]}
        </p>
      )}
    </div>
  );
}

/* The part of the store that was clicked in the preview: the part of the form that holds it opens by itself */
const PartFocus = createContext<{ field?: string; n: number }>({ n: 0 });
/* true: the Parts here are shown open with their names above, not folded (a panel with only a couple of things in it) */
const PartFlat = createContext(false);
/* What part of the store the settings here change (see spotSignal): a Part's field is looked for inside it ("sec:<id>" for a
   block of the page, "footer" for the footer), so opening the Part outlines that text in the preview */
const SpotScope = createContext<string | null>(null);

/** One part of an element (the title, the text, a button...): closed at first, only its name and a ▾. A press opens it:
    its box, and under it the options of that part only (its size, color, font). */
/* Only one block is open at a time on each level: opening one closes the others beside it, so the panel never turns into a long
   tangle. The blocks of a panel share one group; the blocks inside a block have their own group, so opening one of them keeps
   the block around it open. A block with a mistake in it stays open. */
type PartGroupValue = { open: string | null; set: (id: string | null) => void };
const PartGroup = createContext<PartGroupValue | null>(null);
let rootOpen: string | null = null;
const rootListeners = new Set<() => void>();
const setRootOpen = (id: string | null) => {
  rootOpen = id;
  rootListeners.forEach((l) => l());
};
const subscribeRoot = (l: () => void) => {
  rootListeners.add(l);
  return () => void rootListeners.delete(l);
};

function Part({ lang, label, hint, more, field, also, force = false, error, icon, preview, before, after, spot, onOpen, onClose, flag, children }: { lang?: Lang; label: string; /* while closed, a note under the name (a button hidden from customers): pressing it opens the part at its destination */ flag?: string; /* told when he opens or closes it himself (the cart design shows the cart while open) */ onOpen?: () => void; onClose?: () => void; /* a small picture before the name (a banner's color) */ icon?: React.ReactNode; /* in the name's row, outside the button that folds it */ before?: React.ReactNode; after?: React.ReactNode; hint?: string; more?: React.ReactNode; field?: string; /* other fields that sit inside it and open it too */ also?: string[]; /* opened from outside: the tour points at it */ force?: boolean; error?: string; /* while closed, a short grey look at what is written in it */ preview?: string; /* the part of the store it changes, when it is not its field (see SpotScope) */ spot?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  /* opened by him (its name pressed, or its text clicked in the preview), not by a mistake or the tour: the preview shows where it is */
  const [aimed, setAimed] = useState(false);
  const scope = useContext(SpotScope);
  const spotKey = spot ?? (field ? (scope ? `${scope}:${field}` : field) : undefined);
  useSpotWhile(open && aimed && spotKey ? { key: spotKey, label: label.replace(/ \*$/, "") } : null);
  /* what is inside is made the first time it opens, and then stays so it can slide closed again */
  const [made, setMade] = useState(false);
  const focus = useContext(PartFocus);
  const id = useId();
  const parent = useContext(PartGroup);
  const root = useSyncExternalStore(subscribeRoot, () => rootOpen, () => null);
  const group: PartGroupValue = parent ?? { open: root, set: setRootOpen };
  /* the group of the blocks inside this one */
  const [inner, setInner] = useState<string | null>(null);
  /* the first time, what is inside is made closed and it opens on the next frame, so it slides open like every other time */
  const show = () => {
    setMade(true);
    group.set(id);
    requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
  };
  const hide = () => {
    setOpen(false);
    if (group.open === id) group.set(null);
  };
  /* another block of the same group opened: this one closes */
  useEffect(() => {
    if (open && group.open !== id && !error) {
      setOpen(false);
      onClose?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.open]);
  useEffect(() => {
    if ((field && focus.field === field) || (focus.field && also?.includes(focus.field))) {
      setAimed(true);
      show();
    }
  }, [field, focus.field, focus.n]);
  /* a part with a mistake in it, or one the tour points at, opens by itself */
  useEffect(() => {
    if (force || error) show();
  }, [force, error]);
  /* while closed nothing inside can be reached with the keyboard */
  const box = useRef<HTMLDivElement>(null);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (open) setMade(true);
    else {
      setSettled(false);
      setAimed(false);
    }
    box.current?.toggleAttribute("inert", !open);
  }, [open]);
  /* a name that ends with * must be filled: the star is red */
  const must = label.endsWith(" *");
  const fromTheme = useContext(FromTheme);
  const flat = useContext(PartFlat);
  if (flat)
    return (
      <div data-part-flat>
        <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-fg/80">
          {icon}
          <span className="min-w-0 leading-snug [overflow-wrap:anywhere] [unicode-bidi:plaintext]">{must ? label.slice(0, -2) : label}</span>
          {must && <span className="ms-1 text-rose-600">*</span>}
          <ThemeMark lang={lang} theme={fromTheme} />
        </p>
        <div className="pt-3">
          {/* what is inside folds as usual */}
          <PartFlat.Provider value={false}>
            <PartGroup.Provider value={{ open: inner, set: setInner }}>
              {children}
              {hint && !error && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
              {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
              {more && <div className="mt-3 space-y-3 rounded-xl bg-soft/70 p-3">{more}</div>}
            </PartGroup.Provider>
          </PartFlat.Provider>
        </div>
      </div>
    );
  const head = (
    <button type="button" onClick={() => { if (open) { hide(); onClose?.(); return; } setAimed(true); show(); onOpen?.(); }} aria-expanded={open} className={`flex items-center justify-between gap-2 text-start ${before || after ? "min-w-0 flex-1" : "w-full"}`}>
      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-fg/80">
        {icon}
        <span className="min-w-0 leading-snug [overflow-wrap:anywhere] [unicode-bidi:plaintext]">{must ? label.slice(0, -2) : label}</span>
        {must && <span className="ms-1 text-rose-600">*</span>}
        <ThemeMark lang={lang} theme={fromTheme} />
      </span>
      {preview && !open && <span dir="auto" className="ms-auto min-w-0 max-w-[45%] truncate text-xs font-normal text-muted">{preview}</span>}
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md transition duration-300 ${open ? "rotate-180 text-primary" : "text-muted"}`}>{ic.chevron}</span>
    </button>
  );
  return (
    <div>
      {/* things beside the name that are not part of the fold (a drag grip, an on/off switch): in the name's row only, so what
          opens below has the whole width */}
      {before || after ? <div className="flex items-center gap-1.5">{before}{head}{after}</div> : head}
      {error && !open && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
      {flag && !open && (
        <button
          type="button"
          data-part-flag
          onClick={() => {
            setAimed(true);
            show();
            setTimeout(() => box.current?.querySelector<HTMLElement>('[data-leads="hidden"] :is(button, select, input)')?.focus(), 320);
          }}
          className={`mt-1.5 ${flagCls}`}
        >
          <span aria-hidden>⚠</span>
          {flag}
        </button>
      )}
      {/* it slides open and fades in, and slides closed again */}
      <div ref={box} onTransitionEnd={(e) => { if (e.target === e.currentTarget && open) setSettled(true); }} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        {/* cut only while it slides: once open, nothing inside is cut (an error under a field, a focus ring) */}
        {/* min-w-0: never wider than the panel, whatever is inside (a cropper's controls pushed it out before) */}
        <div className={`min-h-0 min-w-0 ${open && settled ? "" : "overflow-hidden"}`}>
          {made && (
            <div className="pt-3">
              <PartGroup.Provider value={{ open: inner, set: setInner }}>
                {children}
                {hint && !error && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
                {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
                {more && <div className="mt-3 space-y-3 rounded-xl bg-soft/70 p-3">{more}</div>}
              </PartGroup.Provider>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/*  A list of things of the same kind (perks, messages, banners, links...): the same rules everywhere                    */
/* ------------------------------------------------------------------ */

/** The list: clear room between its cards, so one ends where the next starts */
function ItemList({ children }: { children: React.ReactNode }) {
  return <div className="space-y-3.5">{children}</div>;
}

/** Keys for the cards of a list whose items have no id of their own: each item keeps its key when it moves or another one is
    removed, so a card that is open stays open on the same item, not on the same place. `carry(from, to)` gives an item's
    changed copy its key (an edit makes a new object). */
function useObjKeys<T extends object>() {
  const keys = useRef(new WeakMap<T, number>());
  const next = useRef(0);
  const keyOf = (x: T) => {
    let k = keys.current.get(x);
    if (k === undefined) {
      k = next.current++;
      keys.current.set(x, k);
    }
    return k;
  };
  const carry = (from: T | undefined, to: T) => {
    if (from) keys.current.set(to, keyOf(from));
    return to;
  };
  return { keyOf, carry };
}

/** Under a field with a length limit: how much of it is used ("42/90"), amber near the end, so the text never stops without a word.
    It shows once the text gets past 60% of the limit (`always`: from the first letter). */
/** A one-line text of a block. A line written on two lines (a theme's "Style / every day" title) gets a two-line box: a
    one-line box drops the break and joins the words ("Styleevery day") at the first letter typed. Which box it is stays as
    it opened, so taking the break out never swaps the box (and the cursor) mid-typing. */
function LineBox({ field, value, onChange }: { field?: string; value: string; onChange: (v: string) => void }) {
  const [two] = useState(() => /[\r\n]/.test(value));
  return two ? (
    <textarea data-field={field} value={value} onChange={(e) => onChange(e.target.value)} rows={2} maxLength={60} className={`${input} resize-none py-2.5`} />
  ) : (
    <input data-field={field} value={value} onChange={(e) => onChange(e.target.value)} maxLength={60} className={`${input} h-11`} />
  );
}

function CharCount({ value, max, always, text }: { value: string; max: number; always?: boolean; /* the text of the design this box writes (its {en, ar}): it carries the tag when that text is tagged */ text?: object }) {
  const { lang } = usePrefs();
  /* this text's other language changed since these words were written: "Needs English" / «يحتاج ترجمة» (decisions #11, #66).
     Told by the text itself, never by its words (another box with the same words is not tagged) */
  const tagged = useContext(NeedsTexts);
  const needs = !!text && tagged.has(text);
  /* from the first letter, so he sees the room left before the box stops him (designer notes: the count came too late and a
     long text stopped mid-word); at the limit a line says the box takes no more, so he can end on a whole word */
  if (!always && !value.length) return null;
  const near = value.length >= max - Math.max(3, Math.round(max * 0.1));
  const full = value.length >= max;
  return (
    <p aria-live="polite" className={`mt-1 flex justify-end gap-2 text-[11px] ${near ? "font-semibold text-amber-600" : "text-muted"}`}>
      {needs && <span title={NEEDS_WORDS[lang].why} className="me-auto shrink-0 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">{NEEDS_WORDS[lang].tag}<span className="sr-only">: {NEEDS_WORDS[lang].why}</span></span>}
      {full && <span>{lang === "ar" ? "وصلت إلى الحد: اختصر النص حتى لا تُقطع كلمة." : "Limit reached: shorten it so no word is cut."}</span>}
      <span dir="ltr" className="tabular-nums">{value.length}/{max}</span>
    </p>
  );
}

/** What a list with a limit is called: "Links" beside its count, and the sentence said when it is full (see limitWords) */
type LimitText = { counted: string; full: (n: number) => string };

/** Under a list with a limit: how many it has ("Links: 3/8") and, once it is full, why nothing more can be added. `note`: another
    reason said before it is full (the cover's pictures run out before its colors do) */
function LimitLine({ count, max, words, note }: { count: number; max: number; words: LimitText; note?: string }) {
  const done = count >= max;
  return (
    <p className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted">
      <span className={done || note ? "font-semibold text-amber-700" : ""}>{done ? words.full(max) : note ?? ""}</span>
      <span className="shrink-0 tabular-nums">{words.counted}: <span dir="ltr">{count}/{max}</span></span>
    </p>
  );
}

/** The add button of a list that can only hold so many: the count beside it ("3/5"), and at the limit the button stays, switched
    off, with the reason under it (instead of disappearing without a word). `onPick`: it chooses picture files instead (the big
    round upload look of the slides and the pictures rows); `compact`: a list inside a card. */
function AddLimited({ count, max, label, words, onAdd, onPick, multiple, compact, filled }: { count: number; max: number; label: string; words: LimitText; onAdd?: () => void; onPick?: (el: HTMLInputElement) => void; multiple?: boolean; compact?: boolean; /* how many of them customers see (a review with no words isn't one): what the count line says */ filled?: number }) {
  const done = count >= max;
  const tone = done ? "cursor-not-allowed border-fg/20 text-muted" : "border-primary/50 bg-primary/5 text-primary hover:bg-primary/10";
  const look = onPick ? `flex w-full items-center gap-3 rounded-xl border-2 border-dashed px-4 py-3 text-start ${tone}` : `flex ${compact ? "h-10" : "h-11"} w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed ${tone}`;
  const inside = onPick ? (
    <>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full shadow-sm ${done ? "bg-fg/30 text-white" : "bg-ink text-onink"}`}>{upIcon}</span>
      <span className="text-sm font-bold">{label}</span>
    </>
  ) : (
    <>
      {ic.plus}
      {label}
    </>
  );
  return (
    <div>
      {onPick && !done ? (
        <label className={`${look} cursor-pointer transition focus-within:ring-2 focus-within:ring-primary/40`}>
          <input type="file" multiple={multiple} accept={PICTURE_ACCEPT} className="sr-only" onChange={(e) => onPick(e.currentTarget)} />
          {inside}
        </label>
      ) : (
        <button type="button" disabled={done} onClick={onAdd} className={`${look} text-sm font-bold transition`}>
          {inside}
        </button>
      )}
      <LimitLine count={filled ?? count} max={max} words={words} note={done && (filled ?? count) < max ? words.full(max) : undefined} />
    </div>
  );
}

/** One thing of a list. Its frame is thicker than the boxes inside it (purple while open), and it folds: closed, it shows its
    own name (what he wrote as its title, or "New …" while empty) and a small picture of it. Inside, each field has its name
    above it and an example in it (see Field), and the remove button comes last. */
function ItemCard({ lang, name, empty, icon, force, extra, end, note, onRemove, removeLabel, children }: { lang: Lang; /* under the name row, outside the fold: seen while the card is closed too (what a link is missing) */ note?: React.ReactNode; /* what he wrote as its title (or link text, message...) */ name?: string; /* shown while that is empty: "New perk" */ empty: string; icon?: React.ReactNode; /* opened from outside (just added) */ force?: boolean; /* beside the name, outside the fold (a drag handle, a show/hide switch) */ extra?: React.ReactNode; /* at the other end of the name row, outside the fold (an on/off switch) */ end?: React.ReactNode; onRemove?: () => void; removeLabel?: string; children: React.ReactNode }) {
  return (
    <div data-item-card className="rounded-2xl border-2 border-fg/15 bg-card px-3 py-2.5 shadow-sm transition has-[>div>button[aria-expanded=true]]:border-primary/45 has-[>div>div>button[aria-expanded=true]]:border-primary/45">
      {/* the grip and the switch sit in the name's row; what opens below has the whole width of the card */}
      <Part lang={lang} label={name?.trim() || empty} icon={icon} force={force} before={extra} after={end}>
        <div className="space-y-4">
          {children}
          {onRemove && (
            <button type="button" onClick={onRemove} className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-rose-500/40 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/10">
              {ic.trash}
              {removeLabel ?? dc[lang].form.removeItem}
            </button>
          )}
        </div>
      </Part>
      {note && <div className="mt-2">{note}</div>}
    </div>
  );
}

function Accordion({ title, info, open, onToggle, children }: { title: string; info: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section className="border-b border-fg/10">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start">
        <span className="text-sm font-bold text-black">{title}</span>
        <span className={`grid h-6 w-6 place-items-center rounded-full border border-fg/15 text-muted transition-transform ${open ? "rotate-180" : ""}`}>{ic.chevron}</span>
      </button>
      {open && (
        <div className="px-4 pb-4">
          <p className="mb-3 text-xs leading-relaxed text-muted">{info}</p>
          {children}
        </div>
      )}
    </section>
  );
}

/* a new tile's or chip's own name (see itemKey in safeDesign.ts) */
const newKey = () => `k${Math.random().toString(36).slice(2, 10)}`;
const newId = (type: string) => `${type}-${Date.now().toString(36)}${Math.floor(Math.random() * 100)}`;
/* A picture just chosen for a list is cropped in its own card: `i` is its place, `before` what Cancel puts back (null: it
   was just added, so Cancel takes it away). A GIF (kept as it is, not redrawn as a JPEG) is not cropped, or it stops moving. */
type Cropping = { i: number; src: string; before: Pick<HeroBg, "image" | "pos"> | null };
const cuttable = (url: string) => url.startsWith("data:image/jpeg");

/** A block's name in the designer's lists: its kind, numbered when the page has more than one of that kind ("Promo banners 2") */
function blockName(s: SectionConfig, all: SectionConfig[], lang: Lang): string {
  const same = all.filter((x) => x.type === s.type);
  /* the number is held to the name's last word (a no-break space), so it never drops onto a line of its own */
  return same.length > 1 ? `${dc[lang].elements[s.type]}\u00a0${same.indexOf(s) + 1}` : dc[lang].elements[s.type];
}
/** The block's own words that tell it apart: its title, or its first picture's title (empty when it has none) */
function blockTitle(s: SectionConfig, lang: Lang): string {
  const other = lang === "ar" ? "en" : "ar";
  type Words = { en: string; ar: string };
  const st = s.settings as { title?: Words; items?: { title?: Words; label?: Words }[] };
  const bi = st.title && typeof st.title === "object" ? st.title : st.items?.[0]?.title ?? st.items?.[0]?.label;
  const own = (bi?.[lang]?.trim() || bi?.[other]?.trim() || "").replace(/\s+/g, " ");
  /* a title that only repeats the kind's name ("Customer reviews") tells nothing more */
  return own.toLowerCase() === dc[lang].elements[s.type].toLowerCase() ? "" : own;
}

/* a review with no words: the store leaves it out (sections.tsx Reviews) */
const emptyReview = { en: "Customers don't see this review until you write it.", ar: "لا يرى العملاء هذا الرأي حتى تكتبه." };

/* the row of a block with nothing in it yet: customers don't see it until it has something (emptyForCustomers) */
const emptyRow = {
  en: { hidden: "Hidden", tag: "Empty – not shown in your store", why: "Nothing in this block yet, so the store leaves it out. Open it to fill it." },
  ar: { hidden: "مخفي", tag: "فارغ – لا يظهر في متجرك", why: "لا شيء في هذا العنصر بعد، لذلك لا يظهر في المتجر. افتحه لتملأه." },
};

/* «يظهر على» / "Show on" in a block's ⋯ menu: both screen sizes (default), only a phone or only a computer (decision #64) */
const showOnMenu = {
  en: { label: "Show on:", both: "Both", phone: "Phone", computer: "Computer" },
  ar: { label: "يظهر على:", both: "كلاهما", phone: "الجوال", computer: "الكمبيوتر" },
};

/* New coloured buttons start with no link (owner, 19 Dec 2026): a chip with none is hidden from customers until he picks
   where each goes (its card says so). A banner button with none already leads to the products, so a new banner has none. */
function defaultSection(type: SectionType, lang: Lang): SectionConfig {
  if (type === "text") return newTextSection(newId("text"));
  if (type === "collection") return newCollection(newId("collection"));
  if (type === "slides") return newSlides(newId("slides"));
  if (type === "tiles") return newTiles(newId("tiles"));
  if (type === "banners") return newBanners(newId("banners"));
  if (type === "perks") return newPerks(newId("perks"));
  if (type === "ribbon") return newRibbon(newId("ribbon"));
  if (type === "chips") return newChips(newId("chips"));
  if (type === "newsletter") return newNewsletter(newId("newsletter"));
  if (type === "contact") return newContact(newId("contact"));
  if (type === "video") return newVideo(newId("video"));
  if (type === "faq") return newFaq(newId("faq"));
  const base = defaultConfig.sections.find((s) => s.type === type);
  const copy = base ? (JSON.parse(JSON.stringify(base)) as SectionConfig) : (null as never);
  copy.id = newId(type);
  copy.visible = true;
  void lang;
  return copy;
}

/* ------------------------------------------------------------------ */
/*  Store pages: header, page elements, footer                         */
/* ------------------------------------------------------------------ */

/* Which part of the footer's screen owns a text clicked in the preview */
const footerBlockOf = (field: string): FootBlock =>
  ["phone", "whatsapp", "telegram", "email", "address"].includes(field) || field === "title-contact" ? "contact" : field.startsWith("social") || field === "title-social" ? "social" : field === "licenses" || field === "licenseNumber" || field === "title-licenses" ? "licenses" : field === "title-pages" ? "links" : "layout";

/** A link with no name yet that is sent to a page of the store (one just made from its list too) takes the page's title,
    each language its own (a title missing in one language leaves that name empty). Written as the panels see the design
    (`lang`: the designer's, `textLang`: the language the boxes write, translations.ts inView), so on an Arabic-only store in
    the English designer the Arabic title lands in the store's Arabic */
function pageNames(link: { en: string; ar: string }, to: string, lang: Lang, textLang: Lang): { en?: string; ar?: string } {
  const m = /^page:(\d+)$/.exec(to);
  if (!m || link.en.trim() || link.ar.trim()) return {};
  const page = loadInfoPages().find((p) => p.id === Number(m[1]));
  return page ? inView({ en: (page.title.en ?? "").trim().slice(0, 30), ar: (page.title.ar ?? "").trim().slice(0, 30) }, lang, textLang) : {};
}

/** Puts the cursor in a field of the side panel once it can take it (its part may still be sliding open) */
function focusField(field: string) {
  let tries = 0;
  const tick = () => {
    const el = document.querySelector(`[data-field="${field}"]`) as HTMLElement | null;
    if (el && !el.closest("[inert]")) {
      el.focus();
      if (document.activeElement === el) return el.scrollIntoView({ block: "nearest" });
    }
    if (++tries < 25) setTimeout(tick, 60);
  };
  setTimeout(tick, 60);
}

export function PagesPanel({ lang, draft, update, editing, setEditing, focus, onlyElements = false, onSub, emptyNote }: { lang: Lang; draft: Draft; update: Update; editing: string | null; setEditing: (id: string | null) => void; focus: Focus; /* a page of the store has only elements: no header and no footer */ onlyElements?: boolean; /* what the box says while the list has no blocks (a page with its own content: its text, its product, its results) */ emptyNote?: { title: string; text: string }; /* which screen of the header or footer is open (the designer shows the sidebar open while its settings are) */ onSub?: (sub: string | null) => void }) {
  const t = dc[lang];
  const [open, setOpen] = useState({ header: false, elements: true, footer: false });
  const [picker, setPicker] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  /* the block just moved (arrows or dragging): the preview brings it into view for a moment, outlined (designer notes: after
     a move the preview stayed put or jumped to another block) */
  const [moved, setMoved] = useState<{ id: string; n: number } | null>(null);
  useEffect(() => {
    if (!moved) return;
    const tm = setTimeout(() => setMoved((m) => (m === moved ? null : m)), 1800);
    return () => clearTimeout(tm);
  }, [moved]);
  useSpotWhile(moved ? { key: `sec:${moved.id}`, label: "", ring: false } : null);
  const [sub, setSub] = useState<SubKey | null>(null);
  useEffect(() => {
    onSub?.(sub);
    return () => onSub?.(null);
  }, [sub, onSub]);
  /* the part of the footer's screen to open (asked again with a new n, so the same part can be asked twice) */
  const [footAsk, setFootAsk] = useState<{ block: FootBlock; n: number } | null>(null);
  const cfg = draft.config;

  /* Clicking the header or footer in the preview opens that group here. */
  useEffect(() => {
    if (focus?.id === "header") {
      setOpen({ header: true, elements: false, footer: false });
      /* a press on the header while one of its screens is open (a header link pressed while he edits a link) keeps him
         there, not back at the header's list (designer notes) */
      setSub((cur) => (cur && cur !== "announcement" && cur !== "footerSettings" ? cur : null));
    }
    if (focus?.id === "announcement") {
      setOpen({ header: true, elements: false, footer: false });
      setSub("announcement");
    }
    if (focus?.id === "footer") {
      setOpen({ header: false, elements: false, footer: true });
      /* A text of the footer was clicked: the footer's screen opens on the part that owns it, its field's part opens (PartFocus)
         and the cursor goes in its field */
      if (focus.field) {
        setSub("footerSettings");
        setFootAsk({ block: footerBlockOf(focus.field), n: focus.n });
        focusField(focus.field);
      } else setSub(null);
    }
  }, [focus]);

  const setCfg = (fn: (c: StorefrontConfig) => StorefrontConfig) => update((d) => ({ ...d, config: fn(d.config) }));
  const setSections = (fn: (s: SectionConfig[]) => SectionConfig[]) => setCfg((c) => ({ ...c, sections: fn(c.sections) }));
  /* a block customers don't see (hidden, or nothing in it yet: the same check as the store's, emptyForCustomers): its row
     says so, and the link lists mark it (designer notes: empty blocks showed in the designer but not on the live store) */
  const { partData, sells } = usePartData(lang);
  /* where a link that leads nowhere goes: the home design's products part (HomeShopNow), on a page's blocks too */
  const shopNow = useContext(ShopNow);
  const unseen = (x: SectionConfig) => !x.visible || emptyForCustomers(x, partData, lang, sells, shopNow);
  /* a link to a block: customers miss it also when the block is only the welcome pop-up (nothing on the page to scroll to);
     a sign-up inside the footer is drawn there, so a link to it leads there (the store's own check: sections.tsx partUnseen).
     Only the home page's blocks are drawn elsewhere: a page's own sign-up is in its place there (config.ts drawnWhere) */
  const home = !onlyElements;
  const targets = (list: SectionConfig[]) => list.map((x) => ({ id: x.id, name: blockName(x, cfg.sections, lang), hidden: partUnseen(x, partData, lang, sells, shopNow, home) }));
  const removeSection = (sec: SectionConfig) => setSections((all) => all.filter((x) => x.id !== sec.id));

  /* a move goes past the blocks customers don't see next to it, and past the ones drawn elsewhere (a sign-up inside the
     footer, the welcome pop-up: config.ts drawnWhere), so every press changes the store (moving past a hidden block or a
     footer sign-up alone looked like the arrow did nothing); with only such ones left on that side it moves one step */
  const move = (i: number, dir: -1 | 1) => {
    const id = cfg.sections[i]?.id;
    setSections((s) => {
      if (i + dir < 0 || i + dir >= s.length) return s;
      let j = i + dir;
      while (j >= 0 && j < s.length && (unseen(s[j]) || drawnWhere(s[j], home) !== "home")) j += dir;
      if (j < 0 || j >= s.length) j = i + dir;
      const n = [...s];
      const [x] = n.splice(i, 1);
      n.splice(j, 0, x);
      return n;
    });
    if (id) setMoved({ id, n: Date.now() });
  };

  const dropOn = (targetId: string) => {
    if (dragId && dragId !== targetId) {
      setSections((all) => {
        const from = all.findIndex((x) => x.id === dragId);
        const to = all.findIndex((x) => x.id === targetId);
        if (from < 0 || to < 0) return all;
        const n = [...all];
        const [item] = n.splice(from, 1);
        n.splice(to, 0, item);
        return n;
      });
      setMoved({ id: dragId, n: Date.now() });
    }
    setDragId(null);
    setOverId(null);
  };

  if (editing) {
    const s = cfg.sections.find((x) => x.id === editing);
    if (s) return <LinkTargets.Provider value={targets(cfg.sections.filter((x) => x.id !== s.id))}><ElementForm lang={lang} section={s} home={home} focusField={focus?.id === s.id ? focus.field : undefined} nonce={focus?.n ?? 0} onBack={() => setEditing(null)} onChange={(next) => setSections((all) => all.map((x) => (x.id === s.id ? next : x)))} onDelete={() => { removeSection(s); setEditing(null); }} /></LinkTargets.Provider>;
  }

  if (sub) {
    return (
      <SubShell lang={lang} title={t.rows[sub]} spot={subSpot[sub]} tag={sub !== "searchCart"} onBack={() => { setSub(null); setFootAsk(null); }}>
        <PartFocus.Provider value={{ field: focus?.id === "footer" ? focus.field : undefined, n: focus?.n ?? 0 }}>
        {sub === "nameLogo" && <NameLogoForm lang={lang} cfg={cfg} setCfg={setCfg} draft={draft} update={update} />}
        {/* the parts of the page a sidebar link can lead to (as the header's links): without them its picker offers none and a link to one is marked as leading outside */}
        {sub === "sidebarSettings" && <LinkTargets.Provider value={[...targets(cfg.sections), { id: "footer", name: t.luxe.navFooter }]}><SidebarSettingsForm lang={lang} cfg={cfg} setCfg={setCfg} /></LinkTargets.Provider>}
        {sub === "navigation" && <LinkTargets.Provider value={[...targets(cfg.sections), { id: "footer", name: t.luxe.navFooter }]}><NavigationForm lang={lang} cfg={cfg} setCfg={setCfg} /></LinkTargets.Provider>}
        {sub === "searchCart" && <SearchCartForm lang={lang} cfg={cfg} setCfg={setCfg} />}
        {sub === "headerLook" && <HeaderLookForm lang={lang} cfg={cfg} setCfg={setCfg} />}
        {sub === "announcement" && <LinkTargets.Provider value={targets(cfg.sections)}><AnnouncementForm lang={lang} cfg={cfg} setCfg={setCfg} /></LinkTargets.Provider>}
        {sub === "footerSettings" && <LinkTargets.Provider value={targets(cfg.sections)}><FooterForm lang={lang} draft={draft} update={update} ask={footAsk} /></LinkTargets.Provider>}
        </PartFocus.Provider>
      </SubShell>
    );
  }

  return (
    <div>
      {!onlyElements && (
      <Accordion title={t.sectionsTitle.header} info={t.sectionsInfo.header} open={open.header} onToggle={() => setOpen((o) => ({ ...o, header: !o.header }))}>
        <ul>
          {/* Store identity lives in the design options (OptionsPanel) */}
          <RowLink icon={sidebarIcon} label={t.rows.sidebarSettings} onClick={() => setSub("sidebarSettings")} />
          <RowLink icon={navIcon} label={t.rows.navigation} onClick={() => setSub("navigation")} />
          <RowLink icon={searchCartIcon} label={t.rows.searchCart} onClick={() => setSub("searchCart")} />
          <RowLink icon={ic.palette} label={t.rows.headerLook} onClick={() => setSub("headerLook")} />
          <RowLink icon={ic.megaphone} label={t.rows.announcement} onClick={() => setSub("announcement")} />
        </ul>
      </Accordion>
      )}

      <Accordion title={t.sectionsTitle.elements} info={t.sectionsInfo.elements} open={open.elements} onToggle={() => setOpen((o) => ({ ...o, elements: !o.elements }))}>
        <ul className="space-y-1.5">
          {cfg.sections.map((s, i) => (
            <li
              key={s.id}
              draggable
              onDragStart={(e) => {
                setDragId(s.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                setOverId(s.id);
              }}
              onDrop={(e) => {
                e.preventDefault();
                dropOn(s.id);
              }}
              onDragEnd={() => {
                setDragId(null);
                setOverId(null);
              }}
              className={`relative rounded-lg border bg-card transition ${overId === s.id && dragId && dragId !== s.id ? "border-primary shadow-[0_0_0_2px_rgb(var(--primary)/0.25)]" : "border-fg/10"} ${dragId === s.id ? "opacity-40" : s.visible ? "" : "opacity-55"}`}
            >
              <div className="flex items-center gap-1 px-1.5 py-1">
                <span aria-hidden title={t.actions.drag} className="grid h-7 w-5 shrink-0 cursor-grab place-items-center text-muted/70 active:cursor-grabbing">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><circle cx="9" cy="6" r="1.500" /><circle cx="15" cy="6" r="1.500" /><circle cx="9" cy="12" r="1.500" /><circle cx="15" cy="12" r="1.500" /><circle cx="9" cy="18" r="1.500" /><circle cx="15" cy="18" r="1.500" /></svg>
                </span>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-soft text-primary">{ic.types[s.type]}</span>
                <button type="button" onClick={() => setEditing(s.id)} className="flex min-w-0 flex-1 items-center gap-1.5 px-1 text-start text-sm font-semibold">
                  {/* names wrap onto a second line instead of being cut ("Featured prod…") */}
                  <span className="flex min-w-0 flex-col gap-0.5 py-0.5 leading-tight">
                    <span className="line-clamp-2 break-words" title={blockName(s, cfg.sections, lang)}>{blockName(s, cfg.sections, lang)}</span>
                    {blockTitle(s, lang) && <span className="line-clamp-2 break-words text-[11px] font-medium text-muted" title={blockTitle(s, lang)}>{blockTitle(s, lang)}</span>}
                    {/* nothing in it yet: the store leaves it out (designer notes: empty blocks showed only in the designer) */}
                    {s.visible && unseen(s) && <span title={emptyRow[lang].why} className="mt-0.5 w-fit rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">{emptyRow[lang].tag}</span>}
                    {/* shown on one screen size only («يظهر على» in its ⋯ menu) */}
                    {s.showOn && <span className="mt-0.5 w-fit rounded-full bg-soft px-2 py-0.5 text-[10px] font-bold text-fg">{showOnWords[lang][s.showOn]}</span>}
                  </span>
                </button>
                {/* hidden: said in words, and a press shows it again (designer notes: only a faint eye that couldn't be clicked) */}
                {!s.visible && (
                  <button type="button" onClick={() => setSections((all) => all.map((x) => (x.id === s.id ? ({ ...x, visible: true } as SectionConfig) : x)))} title={t.actions.show} aria-label={`${t.actions.show}: ${blockName(s, cfg.sections, lang)}`} className="flex shrink-0 items-center gap-1 rounded-full bg-fg/5 px-2 py-1 text-[10px] font-bold text-fg transition hover:bg-fg/10">
                    {ic.eyeOff}
                    {emptyRow[lang].hidden}
                  </button>
                )}
                <button type="button" className={roundBtnSm} disabled={i === 0} onClick={() => move(i, -1)} aria-label={t.actions.up} title={t.actions.up}>{ic.up}</button>
                <button type="button" className={roundBtnSm} disabled={i === cfg.sections.length - 1} onClick={() => move(i, 1)} aria-label={t.actions.down} title={t.actions.down}>{ic.down}</button>
                <button type="button" className={roundBtnSm} onClick={() => setMenuId(menuId === s.id ? null : s.id)} aria-expanded={menuId === s.id} aria-label={t.more} title={t.more}>{ic.more}</button>
              </div>

              {menuId === s.id && (
                <div className="flex flex-wrap gap-1 border-t border-fg/10 px-2 py-1.5">
                  <button type="button" onClick={() => { setEditing(s.id); setMenuId(null); }} className={menuBtn}>{ic.edit}{t.actions.edit}</button>
                  <button type="button" onClick={() => { setSections((all) => all.map((x) => (x.id === s.id ? ({ ...x, visible: !x.visible } as SectionConfig) : x))); setMenuId(null); }} className={menuBtn}>{s.visible ? ic.eyeOff : ic.eye}{s.visible ? t.actions.hide : t.actions.show}</button>
                  <button type="button" onClick={() => { setSections((all) => { const n = [...all]; n.splice(i + 1, 0, { ...(JSON.parse(JSON.stringify(s)) as SectionConfig), id: newId(s.type), like: s.like ?? s.id }); return n; }); setMenuId(null); }} className={menuBtn}>{ic.copy}{t.actions.duplicate}</button>
                  <button type="button" onClick={() => { setConfirm(s.id); setMenuId(null); }} className={`${menuBtn} hover:!text-rose-600`}>{ic.trash}{t.actions.delete}</button>
                  {/* «يظهر على»: the live store leaves the block out on the other screen size; the designer keeps it, marked */}
                  <div role="group" aria-label={showOnMenu[lang].label} className="flex w-full flex-wrap items-center gap-1 pt-1">
                    <span className="text-[11px] font-semibold text-muted">{showOnMenu[lang].label}</span>
                    {(["both", "phone", "computer"] as const).map((k) => {
                      const on = (s.showOn ?? "both") === k;
                      return (
                        <button key={k} type="button" aria-pressed={on} onClick={() => setSections((all) => all.map((x) => (x.id === s.id ? ({ ...x, showOn: k === "both" ? undefined : k } as SectionConfig) : x)))} className={`${menuBtn} ${on ? "!border-ink bg-ink !text-onink hover:bg-deep" : ""}`}>
                          {showOnMenu[lang][k]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {confirm === s.id && (
                <DeleteAsk lang={lang} inRow name={blockName(s, cfg.sections, lang)} onYes={() => { removeSection(s); setConfirm(null); }} onNo={() => setConfirm(null)} />
              )}
            </li>
          ))}
        </ul>
        {/* a page with no blocks: say so, and make adding the first one the obvious next step */}
        {cfg.sections.length === 0 && (
          /* a page with content of its own (its text, its product, its results) is not empty: a calm note, not a warning */
          <div className={`rounded-xl border px-3 py-3 text-xs leading-relaxed ${emptyNote ? "border-fg/10 bg-soft text-muted [&_.font-bold]:text-fg" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
            <p className="text-sm font-bold">{emptyNote ? emptyNote.title : lang === "ar" ? "هذه الصفحة فارغة" : "This page is empty"}</p>
            <p className="mt-1">{emptyNote ? emptyNote.text : lang === "ar" ? "لا يرى عملاؤك فيها إلا رأس الصفحة وتذييلها. أضف أول عنصر لتبدأ، مثل الغلاف الرئيسي أو شبكة المنتجات." : "Your customers see only the header and the footer. Add your first block to start, like a main cover or a product grid."}</p>
          </div>
        )}
        <button type="button" onClick={() => setPicker(true)} className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition ${cfg.sections.length === 0 && !emptyNote ? "bg-ink text-onink shadow-sm hover:bg-deep" : "border border-dashed border-primary/60 text-primary hover:bg-primary/5"}`}>
          {ic.plus}
          {cfg.sections.length === 0 && !emptyNote ? (lang === "ar" ? "أضف أول عنصر" : "Add your first block") : t.actions.add}
        </button>
      </Accordion>

      {!onlyElements && (
      <Accordion title={t.sectionsTitle.footer} info={t.sectionsInfo.footer} open={open.footer} onToggle={() => setOpen((o) => ({ ...o, footer: !o.footer }))}>
        <ul>
          {/* the whole footer is edited on one screen, in parts that open and close */}
          <RowLink icon={ic.gear} label={t.rows.footerSettings} onClick={() => { setFootAsk(null); setSub("footerSettings"); }} />
        </ul>
      </Accordion>
      )}

      {picker && (
        <Picker
          lang={lang}
          onClose={() => setPicker(false)}
          onPick={(type) => {
            const s = defaultSection(type, lang);
            setSections((all) => [...all, s]);
            setPicker(false);
            setEditing(s.id);
          }}
        />
      )}
    </div>
  );
}

/* What each kind of block is, in a line, and the other words a merchant may search for it with (both languages are searched,
   whatever the designer's language). Kept with the picker: a new kind of block gets its line, words and sketch here. */
const blockInfo: Record<SectionType, { en: string; ar: string; words: string }> = {
  hero: { en: "The big first block: title, words, buttons and a picture", ar: "أول عنصر كبير: عنوان وكلام وأزرار وصورة", words: "hero banner cover header top intro welcome بانر بنر غلاف هيرو واجهة ترحيب" },
  perks: { en: "Small boxes with icons: fast delivery, safe payment…", ar: "مربعات صغيرة بأيقونات: توصيل سريع، دفع آمن…", words: "features benefits icons trust delivery shipping مزايا ميزات أيقونات توصيل شحن ضمان ثقة" },
  featured: { en: "The products you pin on the Products page, or ones you pick by hand", ar: "المنتجات التي تثبّتها في صفحة المنتجات، أو تختارها بنفسك", words: "featured best picks highlight products pinned picked selection collection handpicked hand-picked مميزة مختارة أفضل منتجات مثبتة تختارها مجموعة تشكيلة" },
  discounts: { en: "Products on sale, with their old price", ar: "المنتجات المخفّضة مع سعرها القديم", words: "sale discount offers deals promo تخفيضات خصم عروض تنزيلات" },
  products: { en: "All your products in a grid, with filters", ar: "كل منتجاتك في شبكة مع فلاتر", words: "catalog shop all products grid list collection كتالوج كل المنتجات شبكة قائمة متجر" },
  text: { en: "A title and a paragraph: about you, a welcome…", ar: "عنوان وفقرة: من أنتم، رسالة ترحيب…", words: "about paragraph story text words content نص فقرة من نحن قصة كلام محتوى" },
  reviews: { en: "What your customers say about you", ar: "ما يقوله عملاؤك عنك", words: "testimonials reviews ratings stars feedback quotes آراء تقييمات نجوم شهادات مراجعات" },
  /* not offered any more (decision #38: one Featured products block); kept for older designs that have one */
  collection: { en: "The products you pin on the Products page, or ones you pick by hand", ar: "المنتجات التي تثبّتها في صفحة المنتجات، أو تختارها بنفسك", words: "pinned picked selection collection handpicked مثبتة مختارة مجموعة تشكيلة" },
  slides: { en: "Pictures that slide one after another", ar: "صور تتحرك واحدة بعد الأخرى", words: "slider slideshow carousel gallery animated rotating gif gifs جيف صور متحركة سلايدر عرض شرائح شرائح كاروسيل متحركة صور" },
  tiles: { en: "A row of pictures, each with a name and a link", ar: "صف صور، لكل صورة اسم ورابط", words: "gallery images categories photos grid tiles معرض صور أقسام فئات" },
  banners: { en: "Big promo pictures with a title and a button", ar: "صور ترويجية كبيرة بعنوان وزر", words: "promo banner ad advertisement campaign بنر بانر إعلان ترويج حملة" },
  ribbon: { en: "A dark strip of short words that scroll", ar: "شريط داكن بكلمات قصيرة متحركة", words: "marquee ticker strip band words scrolling شريط كلمات متحرك نوتات" },
  chips: { en: "Colored quick buttons for your categories", ar: "أزرار سريعة ملوّنة لأقسامك", words: "buttons tags pills categories quick links أزرار وسوم أقسام روابط سريعة" },
  faq: { en: "Headings customers press to open their text: questions, details, care, delivery", ar: "عناوين يضغطها العميل لتفتح نصها: أسئلة، تفاصيل، عناية، توصيل", words: "faq questions answers accordion collapsible rows details care shipping delivery tabs open close أسئلة أجوبة شائعة صفوف تفاصيل عناية شحن توصيل يفتح يغلق" },
  video: { en: "A YouTube or Vimeo video, from its link", ar: "فيديو من يوتيوب أو فيميو، من رابطه", words: "video youtube vimeo movie clip film reel play فيديو يوتيوب فيميو مقطع فلم تشغيل ريلز" },
  contact: { en: "A form customers fill to send you a message", ar: "نموذج يملؤه العملاء ليرسلوا لك رسالة", words: "contact form message enquiry inquiry question email us get in touch تواصل اتصل نموذج رسالة استفسار سؤال راسلنا" },
  newsletter: { en: "An email box so customers can subscribe", ar: "خانة بريد ليشترك العملاء", words: "newsletter subscribe email signup mailing list نشرة اشتراك بريد إيميل قائمة بريدية" },
};

/** Lower case, without Arabic marks and with one form of alef, ya and ta marbuta, so "سلايدر" and "slider" find the same block */
const searchable = (s: string) =>
  s.toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");

/** A small sketch of how each block looks, in the site's colors: currentColor is the brand colour, the faint parts follow the text color */
function BlockSketch({ type }: { type: SectionType }) {
  const soft = "fill-fg/10";
  const mid = "fill-fg/25";
  const accent = "fill-current";
  const shapes: Record<SectionType, React.ReactNode> = {
    hero: <><rect x="4" y="4" width="72" height="40" rx="5" className="fill-current opacity-20" /><rect x="10" y="12" width="30" height="5" rx="2" className={accent} /><rect x="10" y="21" width="24" height="3" rx="1.5" className={mid} /><rect x="10" y="31" width="14" height="6" rx="3" className={accent} /><rect x="50" y="10" width="20" height="28" rx="3" className={mid} /></>,
    perks: <>{[4, 30, 56].map((x) => <g key={x}><rect x={x} y="14" width="22" height="20" rx="3" className={soft} /><circle cx={x + 6} cy="24" r="3.5" className={accent} /><rect x={x + 11} y="21" width="8" height="2.5" rx="1" className={mid} /><rect x={x + 11} y="26" width="6" height="2" rx="1" className={soft} /></g>)}</>,
    featured: <>{[4, 30, 56].map((x) => <g key={x}><rect x={x} y="8" width="20" height="22" rx="3" className={mid} /><path d={`M${x + 16} 11l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3z`} className={accent} /><rect x={x} y="33" width="14" height="3" rx="1.5" className={soft} /><rect x={x} y="38" width="9" height="3" rx="1.5" className={accent} /></g>)}</>,
    discounts: <>{[4, 30, 56].map((x) => <g key={x}><rect x={x} y="8" width="20" height="22" rx="3" className={mid} /><rect x={x + 2} y="10" width="9" height="5" rx="2" className="fill-rose-500" /><rect x={x} y="33" width="9" height="3" rx="1.5" className={accent} /><rect x={x + 11} y="33" width="7" height="3" rx="1.5" className={soft} /></g>)}</>,
    products: <>{[4, 23, 42, 61].flatMap((x) => [6, 27].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width="15" height="16" rx="2.5" className={y === 6 ? mid : soft} />))}</>,
    text: <><rect x="20" y="8" width="40" height="5" rx="2" className={accent} /><rect x="12" y="19" width="56" height="3" rx="1.5" className={mid} /><rect x="12" y="25" width="56" height="3" rx="1.5" className={mid} /><rect x="18" y="31" width="44" height="3" rx="1.5" className={mid} /><rect x="26" y="37" width="28" height="3" rx="1.5" className={soft} /></>,
    reviews: <>{[4, 42].map((x) => <g key={x}><rect x={x} y="8" width="34" height="32" rx="4" className={soft} /><path d={`M${x + 5} 15h4v4l-2 3h-2l1.5-3H${x + 5}z`} className={accent} /><rect x={x + 5} y="25" width="24" height="2.5" rx="1" className={mid} /><rect x={x + 5} y="30" width="18" height="2.5" rx="1" className={mid} /></g>)}</>,
    collection: <><rect x="4" y="6" width="22" height="4" rx="2" className={accent} />{[4, 30, 56].map((x) => <g key={x}><rect x={x} y="14" width="20" height="20" rx="3" className={mid} /><circle cx={x + 17} cy="17" r="2" className={accent} /><rect x={x} y="37" width="13" height="3" rx="1.5" className={soft} /></g>)}</>,
    slides: <><rect x="12" y="6" width="56" height="30" rx="4" className={mid} /><rect x="4" y="12" width="6" height="18" rx="2" className={soft} /><rect x="70" y="12" width="6" height="18" rx="2" className={soft} /><circle cx="34" cy="42" r="2" className={accent} /><circle cx="40" cy="42" r="2" className={soft} /><circle cx="46" cy="42" r="2" className={soft} /></>,
    tiles: <>{[4, 23, 42, 61].map((x) => <g key={x}><rect x={x} y="8" width="15" height="24" rx="3" className={mid} /><rect x={x + 2} y="26" width="11" height="4" rx="2" className={accent} /></g>)}</>,
    banners: <><rect x="4" y="8" width="35" height="32" rx="4" className={mid} /><rect x="41" y="8" width="35" height="32" rx="4" className="fill-current opacity-25" /><rect x="8" y="26" width="18" height="3" rx="1.5" className={accent} /><rect x="8" y="32" width="11" height="4" rx="2" className={accent} /><rect x="45" y="26" width="18" height="3" rx="1.5" className={accent} /><rect x="45" y="32" width="11" height="4" rx="2" className={accent} /></>,
    ribbon: <><rect x="0" y="16" width="80" height="16" className="fill-fg/80" />{[6, 30, 54].map((x) => <rect key={x} x={x} y="22" width="16" height="4" rx="2" className="fill-lavender" />)}{[25, 49].map((x) => <circle key={x} cx={x} cy="24" r="1.5" className="fill-lavender opacity-70" />)}</>,
    chips: <>{[[4, 14, "fill-pink-300"], [26, 18, "fill-violet-300"], [48, 12, "fill-amber-300"], [16, 16, "fill-emerald-300"], [38, 20, "fill-sky-300"]].map(([x, w, c], i) => <rect key={i} x={x as number} y={i < 3 ? 12 : 27} width={(w as number) + 6} height="10" rx="5" className={c as string} />)}</>,
    video: <><rect x="8" y="6" width="64" height="36" rx="5" className="fill-current opacity-20" /><path d="M35 16 48 24 35 32Z" className={accent} /></>,
    faq: <>{[8, 20, 32].map((y, i) => <Fragment key={y}><rect x="8" y={y} width="64" height="9" rx="2" className={i === 0 ? mid : "fill-current opacity-20"} /><rect x="64" y={y + 3.5} width="5" height="2" rx="1" className={accent} /></Fragment>)}</>,
    contact: <><rect x="20" y="4" width="40" height="4" rx="2" className={accent} /><rect x="14" y="12" width="25" height="7" rx="2" className="fill-current opacity-20" /><rect x="41" y="12" width="25" height="7" rx="2" className="fill-current opacity-20" /><rect x="14" y="22" width="52" height="12" rx="2" className="fill-current opacity-20" /><rect x="14" y="37" width="18" height="7" rx="3.5" className={accent} /></>,
    newsletter: <><rect x="4" y="6" width="72" height="36" rx="5" className="fill-current opacity-20" /><rect x="22" y="12" width="36" height="4" rx="2" className={accent} /><rect x="14" y="24" width="36" height="9" rx="4.5" className="fill-card" /><rect x="52" y="24" width="14" height="9" rx="4.5" className={accent} /></>,
  };
  return <svg viewBox="0 0 80 48" className="h-full w-full rtl:-scale-x-100" aria-hidden>{shapes[type]}</svg>;
}

/* The add-element list's groups, in this order (owner, 17 Dec 2026, decision #65). A kind of block not named here goes with Text. */
const pickerGroups: { en: string; ar: string; types: SectionType[] }[] = [
  { en: "Products", ar: "منتجات", types: ["featured", "products", "collection", "discounts"] },
  { en: "Pictures", ar: "صور", types: ["hero", "slides", "tiles", "video"] },
  { en: "Text", ar: "نصوص", types: ["text", "faq", "reviews", "perks", "ribbon"] },
  { en: "Marketing", ar: "تسويق", types: ["banners", "chips", "newsletter", "contact"] },
];
const pickerPeek = { en: "Point at a block to see it bigger here.", ar: "مرّر المؤشر على عنصر لتراه هنا بحجم أكبر." };

function Picker({ lang, onClose, onPick }: { lang: Lang; onClose: () => void; onPick: (t: SectionType) => void }) {
  const t = dc[lang];
  const [q, setQ] = useState("");
  /* the block the pointer (or the keyboard) is on: shown bigger beside the list */
  const [peek, setPeek] = useState<SectionType | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  /* every word he types must be found in the block's names (both languages), its line or its other words */
  const words = searchable(q).split(/\s+/).filter(Boolean);
  /* the blocks whose own name has the words come first, then those whose line has them, then the rest ("Promo" gives
     Promo banners before Deals, whose other words say promo too; designer notes: the first one found was the wrong part) */
  const rank = (k: SectionType) => {
    const name = searchable(`${dc.en.elements[k]} ${dc.ar.elements[k]}`);
    if (words.every((w) => name.includes(w))) return 0;
    return words.every((w) => searchable(`${name} ${blockInfo[k].en} ${blockInfo[k].ar}`).includes(w)) ? 1 : 2;
  };
  /* Hand-picked products is now a choice inside Featured products (decision #38): not offered as a block of its own */
  const types = (Object.keys(t.elements) as SectionType[])
    .filter((k) => k !== "collection")
    .filter((k) => {
      const hay = searchable([dc.en.elements[k], dc.ar.elements[k], blockInfo[k].en, blockInfo[k].ar, blockInfo[k].words].join(" "));
      return words.every((w) => hay.includes(w));
    })
    .map((k, i) => ({ k, i, r: words.length ? rank(k) : 0 }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.k);
  /* with nothing typed the blocks come in their groups; a search lists what it found, best first */
  const grouped = words.length === 0;
  const groupOf = (k: SectionType) => pickerGroups.find((g) => g.types.includes(k)) ?? pickerGroups[2];
  const item = (k: SectionType) => (
    <li key={k}>
      <button type="button" onClick={() => onPick(k)} onMouseEnter={() => setPeek(k)} onFocus={() => setPeek(k)} className="group flex h-full w-full flex-col gap-2 rounded-2xl border border-fg/15 p-2.5 text-start transition hover:border-primary hover:bg-primary/5 sm:p-3">
        <span className="block aspect-[5/3] w-full rounded-xl bg-soft p-1.5 text-primary transition group-hover:bg-primary/10">
          <BlockSketch type={k} />
        </span>
        <span className="flex items-center gap-1.5 text-sm font-bold leading-tight">
          <span className="shrink-0 text-primary [&_svg]:h-4 [&_svg]:w-4">{ic.types[k]}</span>
          {t.elements[k]}
        </span>
        <span className="text-[11px] leading-snug text-muted">{blockInfo[k][lang]}</span>
      </button>
    </li>
  );
  const grid = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-3 sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={t.picker.title} className="dash flex max-h-[min(44rem,92vh)] w-full max-w-2xl flex-col rounded-3xl bg-card p-4 text-fg shadow-2xl ring-1 ring-fg/10 sm:p-6 lg:max-w-4xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{t.picker.title}</h2>
          <button type="button" onClick={onClose} aria-label={t.picker.close} className={roundBtn}>{ic.close}</button>
        </div>
        <label className="relative mt-4 block shrink-0">
          <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted">{ic.search}</span>
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.picker.search} aria-label={t.picker.search} className={`${input} h-11 ps-11`} />
        </label>
        {types.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold">{t.picker.none}</p>
            <p className="mt-1 text-xs text-muted">{lang === "ar" ? "جرّب كلمة أخرى، مثل: صور، منتجات، نص، آراء." : "Try another word, like: pictures, products, text, reviews."}</p>
            <button type="button" onClick={() => setQ("")} className="mt-3 text-sm font-bold text-primary hover:underline">{lang === "ar" ? "عرض كل العناصر" : "Show all elements"}</button>
          </div>
        ) : (
          <div className="mt-4 flex min-h-0 gap-5">
            <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-1" onMouseLeave={() => setPeek(null)}>
              {grouped ? (
                pickerGroups.map((g) => {
                  const list = types.filter((k) => groupOf(k) === g);
                  return list.length === 0 ? null : (
                    <section key={g.en} className="mb-4 last:mb-0">
                      <h3 className="mb-2 text-xs font-bold text-muted">{g[lang]}</h3>
                      <ul className={grid}>{list.map(item)}</ul>
                    </section>
                  );
                })
              ) : (
                <ul className={grid}>{types.map(item)}</ul>
              )}
            </div>
            {/* the block under the pointer, bigger (on a wide screen, where there is a pointer to point with) */}
            <aside aria-hidden className="hidden w-72 shrink-0 flex-col gap-3 lg:flex">
              {peek ? (
                <>
                  <span className="block aspect-[5/3] w-full rounded-2xl bg-primary/10 p-3 text-primary">
                    <BlockSketch type={peek} />
                  </span>
                  <p className="flex items-center gap-1.5 text-base font-bold leading-tight">
                    <span className="shrink-0 text-primary [&_svg]:h-5 [&_svg]:w-5">{ic.types[peek]}</span>
                    {t.elements[peek]}
                  </p>
                  <p className="text-sm leading-relaxed text-muted">{blockInfo[peek][lang]}</p>
                </>
              ) : (
                <p className="grid aspect-[5/3] w-full place-items-center rounded-2xl border border-dashed border-fg/20 p-4 text-center text-xs leading-relaxed text-muted">{pickerPeek[lang]}</p>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

/* The words of a block's own background (every kind of block) */
const sectionBgT = {
  ar: { title: "خلفية القسم", hint: "لون خلف هذا القسم كله من الحافة إلى الحافة. يتغيّر لون الكلام فيه تلقائيًا ليبقى واضحًا.", none: "بدون (خلفية الصفحة)" },
  en: { title: "Section background", hint: "A color behind this whole block, from edge to edge. The words in it change color by themselves so they stay readable.", none: "None (the page's)" },
} as const;
function ElementForm({ lang, section, home, focusField, nonce, onBack, onChange, onDelete }: { lang: Lang; section: SectionConfig; /* a block of the home page (not a page's own) */ home: boolean; focusField?: string; nonce: number; onBack: () => void; onChange: (s: SectionConfig) => void; onDelete: () => void }) {
  const t = dc[lang];
  /* The delete button at the bottom of the form asks once before it deletes */
  const [asking, setAsking] = useState(false);
  const askBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    /* The question opens at the very bottom: bring it into view so he does not have to look for it */
    if (asking) askBox.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [asking]);
  const s = section;
  /* the preview brings this block into view (it is already outlined as the selected one); its parts point at their own texts */
  useSpotWhile({ key: `sec:${s.id}`, label: t.elements[s.type], ring: false });

  /* Opened by clicking a part of the store: put the cursor in that part's field. */
  useEffect(() => {
    if (!focusField) return;
    const id = setTimeout(() => (document.querySelector(`[data-field="${focusField}"]`) as HTMLElement | null)?.focus(), 60);
    return () => clearTimeout(id);
  }, [focusField, nonce, section.id]);
  const text = (v: { en: string; ar: string }, set: (b: { en: string; ar: string }) => void, label: string, area = false, field?: string, more?: React.ReactNode, extra?: React.ReactNode, flag?: string) => (
    <Part lang={lang} label={label} more={more} field={field} flag={flag} preview={v[lang]?.trim() ? (v[lang].trim().length > 24 ? `${v[lang].trim().slice(0, 24)}…` : v[lang].trim()) : undefined}>
      {area ? (
        <textarea data-field={field} value={v[lang]} onChange={(e) => set({ ...v, [lang]: e.target.value })} rows={area ? 6 : 3} maxLength={600} className={`${input} resize-y py-3`} />
      ) : (
        <LineBox key={lang} field={field} value={v[lang] ?? ""} onChange={(x) => set({ ...v, [lang]: x })} />
      )}
      <CharCount value={v[lang] ?? ""} text={v} max={area ? 600 : 60} />
      <RudeNote lang={lang} text={v[lang]} />
      {extra}
    </Part>
  );

  /* the title's own size, color and font, for the sections whose title is the usual section heading */
  const titleLook = <TitleLookFields lang={lang} value={s.titleLook} onChange={(titleLook) => onChange({ ...s, titleLook })} />;
  const perksStoreColor = useContext(StoreColorNow);
  const usingTheme = useContext(UsingTheme);
  /* what the store offers (a way to pay, delivery to a door): a perk promising what it doesn't is left out for customers */
  const perksSells = sellsOf(usePublicSettings(), useStoreData(lang, useContext(PreviewProducts).sample));
  const shopNow = useContext(ShopNow);
  /* the language the boxes write (translations.ts TextLang): ready-made words (the Text block's samples) are written in
     the boxes' terms through inView, like typed words */
  const textLang = useTextLang(lang);
  const page = useContext(PageLookNow);
  const pageText = useContext(TextColorNow);
  const subFont = <SubFontField lang={lang} value={s.subFont} onChange={(subFont) => onChange({ ...s, subFont })} />;
  let body: React.ReactNode;
  if (s.type === "hero") {
    const split = s.settings.layout === "split";
    const full = !!s.settings.fullWidth;
    const pop = s.settings.layout === "pop";
    const orbit = s.settings.layout === "orbit";
    const pp = popT[lang];
    const tall = s.settings.height === "tall";
    const defaults = { title: orbit ? 80 : pop ? 80 : split ? (full ? 100 : 48) : tall ? 56 : 36, subtitle: pop ? 20 : split ? (full ? 24 : 15) : tall ? 17 : 15, eyebrow: 34, price: 26, detail: 13, button: pop ? 16 : split ? 15 : 14, ...(split || pop || orbit ? {} : { eyebrow: 13 }) };
    const setPop = (patch: Partial<NonNullable<typeof s.settings.popColors>>) => onChange({ ...s, settings: { ...s.settings, popColors: { ...(s.settings.popColors ?? {}), ...patch } } });
    type HeroKey = keyof typeof defaults;
    const setSize = (key: HeroKey, v: number | undefined) => onChange({ ...s, settings: { ...s.settings, sizes: { ...(s.settings.sizes ?? {}), [key]: v } } });
    const stepper = (key: HeroKey) => (
      <Stepper lang={lang} label={t.luxe.textSize} value={s.settings.sizes?.[key] ?? defaults[key]} auto={s.settings.sizes?.[key] === undefined} onChange={(v) => setSize(key, v)} onReset={() => setSize(key, undefined)} min={key === "title" ? HERO_TITLE_MIN : undefined} max={key === "title" ? HERO_TITLE_MAX : undefined} />
    );
    const setColor = (key: HeroKey, v: string | undefined) => onChange({ ...s, settings: { ...s.settings, colors: { ...(s.settings.colors ?? {}), [key]: v } } });
    /* the color the preview draws when none is chosen, worked out as the store does (Hero in sections.tsx), so the box shows
       it next to "Auto": on the banner the words sit on the first picture or color (with none, the store color's gradient),
       and the button is dark on white; the pop and orbit layouts use the page's text, titles and accent; the split one the
       panel's own text */
    const first = s.settings.backgrounds?.[0];
    const onBanner = (first?.kind === "image" && first.image) || (first?.kind === "video" && videoOf(first.video)) ? "#ffffff" : onColor(first?.color || page.primary);
    const splitPanel = s.settings.panelColor || (first?.kind === "color" ? first.color || page.primary : page.primary);
    const splitLight = onColor(splitPanel) !== "#ffffff";
    const autoColor = (key: HeroKey): string => {
      if (pop) return key === "title" ? page.title : key === "button" ? page.bg : pageText;
      if (orbit) return key === "title" ? page.title : key === "eyebrow" ? page.accent : key === "button" ? page.bg : key === "subtitle" && hex(pageText) && hex(page.bg) ? mix(hex(pageText), hex(page.bg), 0.8) : pageText;
      if (split) {
        /* the panel's words: the page's text color where it reads on the panel, else the page text's rule (surfaceInk) */
        const text = legibleOn(pageText, splitPanel);
        return key === "button" ? (splitLight ? onColor(page.primary) : "#3c1c54") : key === "eyebrow" && splitLight ? legibleOn(page.accent, splitPanel, text) : text;
      }
      /* the white cover button's own words: the Royal purple the store gives them (sections.tsx, Hero) */
      return key === "button" ? "#3c1c54" : onBanner;
    };
    /* what each text sits on (as the store draws it), so a chosen color that vanishes there is warned about: the page in the pop
       and orbit layouts, the text panel in the split one, every colored picture of the cover (a photo has its own dark fade) */
    const bgsNow = s.settings.backgrounds?.length ? s.settings.backgrounds : [{ kind: "color" as const, color: "", image: "" }];
    const slideBgs = bgsNow.filter((b) => !(b.kind === "image" && b.image) && !(b.kind === "video" && videoOf(b.video))).map((b) => b.color || page.primary);
    const panelBg = s.settings.panelColor || (bgsNow[0].kind === "color" ? bgsNow[0].color || page.primary : page.primary);
    const second = !!s.settings.button2?.[lang]?.trim();
    const sitsOn = (key: HeroKey): string[] =>
      pop ? [key === "eyebrow" ? s.settings.popColors?.sticker || "#ffe36e" : key === "button" ? pageText : page.bg]
      : orbit ? [key === "button" ? s.settings.popColors?.accent || page.primary : page.bg]
      : split ? (key === "button" ? [onColor(panelBg) !== "#ffffff" ? page.primary : "#ffffff", ...(second ? [panelBg] : [])] : [panelBg])
      : key === "button" ? ["#ffffff", ...(second ? slideBgs : [])] : slideBgs;
    const colorChip = (key: HeroKey) => (
      <ColorChip lang={lang} label={t.luxe.textColor} value={s.settings.colors?.[key]} auto={autoColor(key)} onChange={(v) => setColor(key, v)} onReset={() => setColor(key, undefined)} on={sitsOn(key)} />
    );
    /* the size and color of one part, opened with the ▾ beside its name */
    const setStyle = (key: "title" | "subtitle" | "eyebrow", v: TextStyle) => onChange({ ...s, settings: { ...s.settings, styles: { ...(s.settings.styles ?? {}), [key]: v } } });
    const more = (key: HeroKey) => (
      <>
        {(key === "title" || key === "subtitle" || key === "eyebrow") && <StyleBar lang={lang} value={s.settings.styles?.[key]} onChange={(v) => setStyle(key, v)} boldNow={key !== "subtitle"} alignNow={(s.settings.layout ?? "banner") === "banner" && s.settings.textPos === "bottom-center" ? "center" : lang === "ar" ? "right" : "left"} />}
        {stepper(key)}
        {colorChip(key)}
      </>
    );
    const fontGrid = (
      <div className="space-y-2">
        <p className="text-xs font-semibold text-fg/80">{t.luxe.titleFont}</p>
        <FontGrid lang={lang} value={s.settings.titleFont} onChange={(k) => onChange({ ...s, settings: { ...s.settings, titleFont: k ?? "" } })} first={t.luxe.fontDefault} />
      </div>
    );
    const set = (patch: Partial<typeof s.settings>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
    const link2 = <Leads lang={lang} label={popT[lang].button2Leads} value={s.settings.link2 ?? ""} onChange={(link2) => set({ link2 })} words={s.settings.button2} />;
    const photoField = (label: string, ratio: string, radius: string, max: number, fill = false, hint?: string) => (
      <Part lang={lang} label={label} hint={hint}>
        <div data-field="photo" className="space-y-3">
          <PhotoPicker lang={lang} value={s.settings.photo ?? ""} onChange={(photo) => set({ photo, photoPos: undefined })} max={max} />
          <PictureMover lang={lang} image={s.settings.photo ?? ""} value={s.settings.photoPos} onChange={(photoPos) => set({ photoPos })} ratio={ratio} radius={radius} fill={fill} />
        </div>
      </Part>
    );
    body = (
      <>
        {text(s.settings.title, (title) => set({ title }), t.form.title, false, "title", <>{more("title")}{fontGrid}</>)}
        {text(s.settings.subtitle, (subtitle) => set({ subtitle }), t.form.subtitle, true, "subtitle", <>{more("subtitle")}{subFont}</>)}
        <Part lang={lang} label={lang === "ar" ? "الأزرار" : "Buttons"} more={more("button")} field="button" also={["button2"]} preview={s.settings.button[lang]?.trim() || undefined} flag={hasWords(s.settings.button2) && !s.settings.link2?.trim() ? hiddenWords[lang] : undefined}>
          <span className="mb-1.5 block text-xs font-semibold">{t.form.button}</span>
          <input data-field="button" aria-label={t.form.button} value={s.settings.button[lang]} onChange={(e) => set({ button: { ...s.settings.button, [lang]: e.target.value } })} maxLength={60} className={`${input} h-11`} />
          <CharCount value={s.settings.button[lang] ?? ""} text={s.settings.button} max={60} />
          <RudeNote lang={lang} text={s.settings.button[lang]} />
          {!s.settings.button[lang]?.trim() && <ButtonHiddenNote lang={lang} />}
          <Leads lang={lang} label={popT[lang].buttonLeads} value={s.settings.link?.trim() || shopNow} onChange={(link) => set({ link })} />
          <MoreButton lang={lang} value={s.settings.button2 ?? noText} onChange={(button2) => set({ button2 })} onRemove={() => set({ button2: undefined, link2: undefined })}>{link2}</MoreButton>
        </Part>
        {/* the round-photo layout came with a theme that was removed: it is offered only to a design that already uses it */}
        <Part lang={lang} label={t.form.heroLayout} hint={t.form.coverMove}>
          <Seg lang={lang} value={s.settings.layout ?? "banner"} onChange={(layout) => {
            /* a layout with its own photo starts with the cover pictures he already uploaded (designer notes: "Photo beside
               text" asked for a picture again) */
            const pics = (s.settings.backgrounds ?? []).filter((b) => b.kind === "image" && b.image);
            const carry: Partial<typeof s.settings> = {};
            if (layout !== "banner" && !s.settings.photo && pics[0]) Object.assign(carry, { photo: pics[0].image, photoPos: pics[0].pos });
            if (layout === "pop" && !s.settings.photo2 && pics[1]) Object.assign(carry, { photo2: pics[1].image, photo2Pos: pics[1].pos });
            set({ layout, ...carry });
          }} options={[{ key: "banner", label: t.form.layoutBanner }, { key: "split", label: t.form.layoutSplit }, { key: "pop", label: pp.layoutPop, theme: "lamma" }, ...(orbit ? [{ key: "orbit" as const, label: pp.layoutOrbit }] : [])]} />
        </Part>
        {!split && !pop && !orbit && text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), t.luxe.heroEyebrow, false, "eyebrow", more("eyebrow"))}
        {split && (
          <>
            {photoField(t.form.heroPhoto, "4 / 5", "12px", 1600, true, t.form.heroPhotoHint)}
            <Part lang={lang} label={t.form.heroPhotoSide}>
              <Seg value={s.settings.photoSide ?? "start"} onChange={(photoSide) => set({ photoSide })} options={[{ key: "start", label: t.form.sideStart }, { key: "end", label: t.form.sideEnd }]} />
            </Part>
            {text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), t.luxe.heroEyebrow, false, "eyebrow", more("eyebrow"))}
            <Part lang={lang} label={t.luxe.heroPrice} more={more("price")}>
              <input data-field="price" value={s.settings.price ?? ""} onChange={(e) => set({ price: e.target.value })} maxLength={60} className={`${input} h-11`} />
            </Part>
            {text(s.settings.size ?? noText, (size) => set({ size }), t.luxe.heroSize, false, "size", more("detail"))}
          </>
        )}
        {pop && (
          <FromTheme.Provider value="lamma">
            {text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), pp.chip, false, "eyebrow", colorChip("eyebrow"))}
            <Part lang={lang} label={pp.accentWord} hint={pp.accentWordHint} more={<ColorChip lang={lang} label={pp.colorAccent} value={s.settings.popColors?.accent} auto="#f2457f" onChange={(accent) => setPop({ accent })} onReset={() => setPop({ accent: undefined })} on={page.bg} />}>
              <input data-field="accentWord" value={(s.settings.accentWord ?? noText)[lang]} onChange={(e) => set({ accentWord: { ...(s.settings.accentWord ?? noText), [lang]: e.target.value } })} maxLength={30} className={`${input} h-11`} />
              <CharCount value={(s.settings.accentWord ?? noText)[lang] ?? ""} text={(s.settings.accentWord ?? noText)} max={30} />
            </Part>
            <Part lang={lang} label={pp.sticker} more={<ColorChip lang={lang} label={pp.colorSticker} value={s.settings.popColors?.sticker} auto="#ffe36e" onChange={(sticker) => setPop({ sticker })} onReset={() => setPop({ sticker: undefined })} />}>
              <textarea data-field="sticker" value={(s.settings.sticker ?? noText)[lang]} onChange={(e) => set({ sticker: { ...(s.settings.sticker ?? noText), [lang]: e.target.value } })} rows={2} maxLength={30} className={`${input} resize-none py-2.5`} />
              <CharCount value={(s.settings.sticker ?? noText)[lang] ?? ""} text={(s.settings.sticker ?? noText)} max={30} />
              <RudeNote lang={lang} text={(s.settings.sticker ?? noText)[lang]} />
            </Part>
            {photoField(pp.photo1, "3 / 4", "999px 999px 26px 26px", 1200)}
            <Part lang={lang} label={pp.photo2}>
              <div data-field="photo2" className="space-y-3"><PhotoPicker lang={lang} value={s.settings.photo2 ?? ""} onChange={(photo2) => set({ photo2, photo2Pos: undefined })} max={1200} /><PictureMover lang={lang} image={s.settings.photo2 ?? ""} value={s.settings.photo2Pos} onChange={(photo2Pos) => set({ photo2Pos })} ratio="3 / 4" radius="22px" /></div>
            </Part>
            <ColorChip lang={lang} label={pp.colorBlob} value={s.settings.popColors?.blob} auto="#c9b6ff" onChange={(blob) => setPop({ blob })} onReset={() => setPop({ blob: undefined })} />
          </FromTheme.Provider>
        )}
        {orbit && (
          <>
            {text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), pp.kickerLatin, false, "eyebrow", more("eyebrow"))}
            <Part lang={lang} label={pp.accentWord} hint={pp.accentWordHint} more={<ColorChip lang={lang} label={pp.colorGold} value={s.settings.popColors?.accent} auto={page.primary} onChange={(accent) => setPop({ accent })} onReset={() => setPop({ accent: undefined })} on={page.bg} />}>
              <input data-field="accentWord" value={(s.settings.accentWord ?? noText)[lang]} onChange={(e) => set({ accentWord: { ...(s.settings.accentWord ?? noText), [lang]: e.target.value } })} maxLength={40} className={`${input} h-11`} />
              <CharCount value={(s.settings.accentWord ?? noText)[lang] ?? ""} text={(s.settings.accentWord ?? noText)} max={40} />
            </Part>
            {photoField(pp.photo1, "1 / 1", "999px", 1400, true)}
            {text(s.settings.size ?? noText, (size) => set({ size }), pp.tagLabel, false, "size", <ColorChip lang={lang} label={pp.colorTag} value={s.settings.popColors?.sticker || "#f2eee6"} onChange={(sticker) => setPop({ sticker })} onReset={() => setPop({ sticker: undefined })} />)}
            <Part lang={lang} label={pp.tagPrice}>
              <input data-field="price" value={s.settings.price ?? ""} onChange={(e) => set({ price: e.target.value })} maxLength={30} className={`${input} h-11`} />
            </Part>
          </>
        )}
        {/* The backgrounds and the product cards belong to the plain banner. In the photo-beside-text layout the panel color above is the color. */}
        {!split && !pop && !orbit && (
          <Part lang={lang} label={t.form.backgrounds}>
            <HeroBackgrounds lang={lang} id={s.id} settings={s.settings} onChange={(settings) => onChange({ ...s, settings })} />
          </Part>
        )}
        {/* the plain banner: where the words sit, how big it is and edge to edge. With another layout they stay, greyed out, saying why */}
        {(() => {
          const notBanner = split || pop || orbit;
          const onlyBanner = why(lang, `يعمل فقط مع «${t.form.layoutBanner}» (من «${t.form.heroLayout}»).`, `Works only with “${t.form.layoutBanner}” (in “${t.form.heroLayout}”).`);
          const bottomMid = s.settings.textPos === "bottom-center";
          const cardsWhy = notBanner ? onlyBanner : bottomMid ? why(lang, `لا يعمل مع «${pp.textPosBottomCenter}» (من «${pp.heroTextPos}»).`, `Doesn't work with “${pp.textPosBottomCenter}” (in “${pp.heroTextPos}”).`) : "";
          return (
            <>
              <Blocked when={notBanner} why={onlyBanner}>
                <Part lang={lang} label={pp.heroTextPos} hint={pp.textPosHint}>
                  <Seg value={s.settings.textPos ?? "center"} cols={3} onChange={(textPos) => set({ textPos })} options={[{ key: "center", label: pp.textPosCenter }, { key: "bottom-start", label: pp.textPosBottomStart }, { key: "bottom-center", label: pp.textPosBottomCenter }]} />
                </Part>
              </Blocked>
              <Blocked when={notBanner} why={onlyBanner}>
                <Part lang={lang} label={pp.heroSize}>
                  <CoverSize lang={lang} box={s.settings.box} tall={s.settings.height === "tall"} full={!!s.settings.fullWidth} onChange={(box) => set({ box })} />
                </Part>
              </Blocked>
              <Blocked when={pop || orbit} why={why(lang, `لا يعمل مع «${pop ? pp.layoutPop : pp.layoutOrbit}» (من «${t.form.heroLayout}»).`, `Doesn't work with “${pop ? pp.layoutPop : pp.layoutOrbit}” (in “${t.form.heroLayout}”).`)}>
                <Toggle on={full} onChange={(fullWidth) => set({ fullWidth })} label={pp.heroFullWidth} />
              </Blocked>
              {/* the dark fade over the pictures, and the two soft circles of the usual cover (only a normal-height cover with
                  its words at the side, not edge to edge: the same test as the storefront's Hero) */}
              <Blocked when={notBanner} why={onlyBanner}>
                <div>
                  <Toggle on={s.settings.shade ?? true} onChange={(shade) => set({ shade })} label={pp.heroShade} />
                  {!(s.settings.shade ?? true) && <p className="mt-1 text-xs leading-relaxed text-muted">{pp.heroShadeHint}</p>}
                </div>
              </Blocked>
              <Blocked when={notBanner || s.settings.height === "tall" || full || (s.settings.textPos ?? "center") !== "center"} why={notBanner ? onlyBanner : why(lang, `يعمل فقط مع غلاف بارتفاع عادي، ليس بعرض الصفحة، والنص «${pp.textPosCenter}».`, `Works only on a normal-height cover, not full page width, with the text at “${pp.textPosCenter}”.`)}>
                <Toggle on={s.settings.orbs ?? true} onChange={(orbs) => set({ orbs })} label={pp.heroOrbs} />
              </Blocked>
              {/* the product cards show only on the plain banner with its words at the side (the same test as the storefront's Hero) */}
              <Blocked when={notBanner || bottomMid} why={cardsWhy}>
                <Toggle on={s.settings.showCards ?? true} onChange={(showCards) => set({ showCards })} label={t.form.showCards} />
              </Blocked>
            </>
          );
        })()}
        {/* the cards' own settings: under their switch (greyed out with it when it can't apply), greyed out while the switch is off */}
        {!split && !pop && !orbit && s.settings.textPos !== "bottom-center" && (
          <Blocked when={!(s.settings.showCards ?? true)} why={why(lang, `يعمل فقط عند تشغيل «${t.form.showCards}».`, `Works only when “${t.form.showCards}” is on.`)}>
            {/* everything about the product cards beside the words, in one place (how they sit and their frame were taken
                out: he moves the cards himself in the preview) */}
            <Part lang={lang} label={pp.productsCard} field="cards">
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-muted">{lang === "ar" ? "تظهر البطاقات على الشاشات العريضة، لا على الهاتف." : "The cards show on wide screens, not on phones."}</p>
                <HeroCards lang={lang} ids={s.settings.cardIds} onChange={(cardIds) => set({ cardIds })} />
                <Part lang={lang} label={t.form.cardsShape}>
                  <Seg value={s.settings.cardLook?.shape ?? "portrait"} cols={3} onChange={(shape) => set({ cardLook: { ...s.settings.cardLook, shape } })} options={[{ key: "portrait", label: t.form.shapePortrait }, { key: "square", label: t.form.shapeSquare }, { key: "round", label: t.form.shapeRound }]} />
                </Part>
                <Toggle on={s.settings.cardLook?.showName ?? true} onChange={(showName) => set({ cardLook: { ...s.settings.cardLook, showName } })} label={t.form.cardsName} />
              </div>
            </Part>
          </Blocked>
        )}
      </>
    );
  } else if (s.type === "featured" || s.type === "discounts") {
    /* the title and how many, both shown open; Featured products also has its products to pick */
    body = (
      <PartFlat.Provider value={true}>
        {s.type === "featured" ? (
          /* «أي المنتجات» (decision #38): the pinned ones (where to pin them), or his own picks */
          <WhichProducts lang={lang} value={featuredSource(s.settings)} onChange={(source) => onChange({ ...s, settings: { ...s.settings, source } })}>
            <ProductChecklist lang={lang} ids={s.settings.productIds ?? []} onChange={(productIds) => onChange({ ...s, settings: { ...s.settings, productIds, source: "picked" } })} hint={t.form.featuredHint} empty={t.form.collectionEmpty} shows={{ n: s.settings.count, label: t.form.count }} />
          </WhichProducts>
        ) : (
          <ProductsPageNote lang={lang} kind={s.type} />
        )}
        {text(s.settings.title, (title) => onChange({ ...s, settings: { ...s.settings, title } } as SectionConfig), t.form.title, false, "title", titleLook)}
        <Part lang={lang} label={t.form.count}>
          <div className="flex gap-2">
            {[2, 4, 6, 8, 12, 18, 24].map((n) => (
              <button key={n} type="button" onClick={() => onChange({ ...s, settings: { ...s.settings, count: n } } as SectionConfig)} aria-pressed={s.settings.count === n} className={`h-10 flex-1 rounded-xl border text-sm font-semibold transition ${s.settings.count === n ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
                {n}
              </button>
            ))}
          </div>
        </Part>
        <ProductRowsFields lang={lang} value={s.settings} onChange={(patch) => onChange({ ...s, settings: { ...s.settings, ...patch } } as SectionConfig)} />
      </PartFlat.Provider>
    );
  } else if (s.type === "products") {
    body = (
      <>
        {text(s.settings.title, (title) => onChange({ ...s, settings: { ...s.settings, title } }), t.form.title, false, "title", titleLook)}
        <GridProducts lang={lang} s={s} onChange={onChange} />
        <GridTabs lang={lang} s={s} onChange={onChange} />
        <ProductRowsFields lang={lang} value={s.settings} base={s.settings.columns} onChange={(patch) => onChange({ ...s, settings: { ...s.settings, ...patch } } as SectionConfig)} />
        <Part lang={lang} label={t.luxe.limit}>
          <Seg value={String(s.settings.limit ?? 0)} cols={3} onChange={(v) => onChange({ ...s, settings: { ...s.settings, limit: Number(v) } })} options={[0, 4, 8, 12, 18, 24].map((n) => ({ key: String(n), label: n === 0 ? t.luxe.limitAll : String(n) }))} />
        </Part>
      </>
    );
  } else if (s.type === "slides") {
    body = <SlidesForm lang={lang} s={s} onChange={onChange} />;
  } else if (s.type === "tiles") {
    body = <TilesForm lang={lang} s={s} onChange={onChange} text={text} />;
  } else if (s.type === "banners") {
    body = <BannersForm lang={lang} s={s} onChange={onChange} />;
  } else if (s.type === "ribbon") {
    body = <RibbonForm lang={lang} s={s} onChange={onChange} />;
  } else if (s.type === "chips") {
    body = <ChipsForm lang={lang} s={s} onChange={onChange} />;
  } else if (s.type === "newsletter") {
    body = <NewsletterForm lang={lang} s={s} home={home} onChange={onChange} text={text} />;
  } else if (s.type === "faq") {
    /* «صفوف تُفتح وتُغلق» / "Rows that open and close": the rows fold up under their headings, in his language only */
    const fw = faqT[lang];
    const items = s.settings.items ?? [];
    const setItems = (next: FaqRow[]) => onChange({ ...s, settings: { ...s.settings, items: next } });
    const setRow = (i: number, k: "q" | "a", v: string) => setItems(items.map((r, j) => (j === i ? { ...r, [k]: { ...(r[k] ?? { en: "", ar: "" }), [lang]: v } } : r)));
    const move = (i: number, d: -1 | 1) => { const next = [...items]; const [x] = next.splice(i, 1); next.splice(i + d, 0, x); setItems(next); };
    body = (
      <>
        <p className="rounded-xl bg-soft px-4 py-3 text-xs leading-relaxed text-muted">{fw.hint}</p>
        {text(s.settings.title, (title) => onChange({ ...s, settings: { ...s.settings, title } }), fw.title, false, "title", titleLook)}
        <Toggle on={!!s.settings.firstOpen} onChange={(firstOpen) => onChange({ ...s, settings: { ...s.settings, firstOpen } })} label={fw.firstOpen} />
        <ItemList>
          {items.map((r, i) => (
            <ItemCard
              key={i}
              lang={lang}
              name={r.q?.[lang] ?? ""}
              empty={fw.newRow}
              onRemove={() => setItems(items.filter((_, j) => j !== i))}
              removeLabel={fw.remove}
              note={!(r.q?.[lang]?.trim() && r.a?.[lang]?.trim()) ? <button type="button" onClick={(e) => openFlagged(e.currentTarget)} className={flagCls}><span aria-hidden>⚠</span>{fw.notShown}</button> : undefined}
            >
              {items.length > 1 && (
                <Field label={itemWords[lang].order}>
                  <div className="flex gap-2">
                    <button type="button" className={orderBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={dc[lang].actions.up} title={dc[lang].actions.up}>{ic.up}{dc[lang].actions.up}</button>
                    <button type="button" className={orderBtn} disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label={dc[lang].actions.down} title={dc[lang].actions.down}>{ic.down}{dc[lang].actions.down}</button>
                  </div>
                </Field>
              )}
              <Field label={fw.q}>
                <input value={r.q?.[lang] ?? ""} onChange={(e) => setRow(i, "q", e.target.value)} placeholder={fw.qPh} maxLength={200} className={`${input} h-10`} />
                <CharCount value={r.q?.[lang] ?? ""} text={r.q} max={200} />
                <RudeNote lang={lang} text={r.q?.[lang] ?? ""} />
              </Field>
              <Field label={fw.a}>
                <textarea value={r.a?.[lang] ?? ""} onChange={(e) => setRow(i, "a", e.target.value)} placeholder={fw.aPh} rows={4} maxLength={2000} className={`${input} resize-y py-2.5`} />
                <CharCount value={r.a?.[lang] ?? ""} text={r.a} max={2000} />
                <RudeNote lang={lang} text={r.a?.[lang] ?? ""} />
              </Field>
            </ItemCard>
          ))}
        </ItemList>
        <AddLimited count={items.length} filled={items.filter((r) => r.q?.[lang]?.trim() && r.a?.[lang]?.trim()).length} max={FAQ_ROWS_MAX} label={fw.add} words={limitWords[lang].items} onAdd={() => setItems([...items, { q: { en: "", ar: "" }, a: { en: "", ar: "" } }])} />
      </>
    );
  } else if (s.type === "video") {
    const set = (patch: Partial<Extract<SectionConfig, { type: "video" }>["settings"]>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
    const vw = videoT[lang];
    const link = s.settings.link ?? "";
    body = (
      <>
        <p className="text-xs leading-relaxed text-muted">{vw.hint}</p>
        <Field label={vw.link} error={link.trim() && !videoOf(link) ? vw.bad : undefined} hint={vw.linkHint}>
          <input value={link} onChange={(e) => set({ link: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" dir="ltr" inputMode="url" maxLength={300} className={`${input} h-11`} />
        </Field>
        <Part lang={lang} label={vw.play}>
          <Seg value={s.settings.quiet ? "quiet" : "press"} cols={1} onChange={(v) => set({ quiet: v === "quiet" })} options={[{ key: "press", label: vw.press }, { key: "quiet", label: vw.quiet }]} />
        </Part>
        <Part lang={lang} label={vw.ratio}>
          <Seg value={s.settings.ratio ?? "wide"} cols={3} onChange={(ratio) => set({ ratio })} options={[{ key: "wide", label: vw.wide }, { key: "standard", label: vw.standard }, { key: "tall", label: vw.tall }]} />
        </Part>
        {text(s.settings.title, (title) => set({ title }), t.form.title, false, "title", titleLook)}
        {text(s.settings.text, (v) => set({ text: v }), vw.text, true, "text")}
      </>
    );
  } else if (s.type === "contact") {
    const set = (patch: Partial<Extract<SectionConfig, { type: "contact" }>["settings"]>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
    const cw = contactT[lang];
    body = (
      <>
        <p className="text-xs leading-relaxed text-muted">{cw.hint}</p>
        {text(s.settings.title, (title) => set({ title }), t.form.title, false, "title", titleLook)}
        {text(s.settings.text, (v) => set({ text: v }), cw.text, true, "text")}
        <Toggle on={s.settings.phone !== false} onChange={(phone) => set({ phone })} label={cw.phone} />
        {text(s.settings.button, (button) => set({ button }), t.form.button)}
        {text(s.settings.thanks, (thanks) => set({ thanks }), cw.thanks, true)}
      </>
    );
  } else if (s.type === "collection") {
    body = <CollectionForm lang={lang} s={s} onChange={onChange} text={text} />;
  } else if (s.type === "reviews") {
    const items = s.settings.items ?? [];
    /* any change to his typed reviews saves that the block shows them (source "typed"): a block saved before he could choose
       has no source, and its guess (showsRatings) would turn it to the real ratings the moment its last review is emptied */
    const setItems = (next: Review[]) => onChange({ ...s, settings: { ...s.settings, items: next, source: "typed" } });
    const setItem = (i: number, patch: Partial<Review>) => setItems(items.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    /* his customers' real ratings, or reviews he types (his typed ones are kept while the ratings show) */
    const real = showsRatings(s.settings);
    body = (
      <>
        {text(s.settings.title, (title) => onChange({ ...s, settings: { ...s.settings, title } }), t.form.title, false, "title", titleLook)}
        <Part lang={lang} label={t.form.reviewsFrom}>
          <Seg lang={lang} value={real ? "ratings" : "typed"} onChange={(source) => onChange({ ...s, settings: { ...s.settings, source } })} options={[{ key: "ratings", label: t.form.reviewsRatings }, { key: "typed", label: t.form.reviewsTyped }]} />
        </Part>
        <p className="rounded-xl bg-soft px-4 py-3 text-xs leading-relaxed text-muted">{real ? t.form.reviewsRatingsHint : t.form.reviewsHint}</p>
        {!real && (<>
        {/* each review folds up under the customer's name, with its stars beside it */}
        <ItemList>
          {items.map((r, i) => (
            <ItemCard
              key={i}
              lang={lang}
              name={r.name}
              empty={itemWords[lang].newReview}
              icon={<span aria-hidden className="flex h-7 shrink-0 items-center gap-0.5 rounded-lg bg-lavender-wash px-1.5 text-xs font-bold text-primary">★{r.stars}</span>}
              onRemove={() => setItems(items.filter((_, j) => j !== i))}
              removeLabel={t.form.removeReview}
              note={!r.text.trim() ? <button type="button" onClick={(e) => openFlagged(e.currentTarget)} className={flagCls}><span aria-hidden>⚠</span>{emptyReview[lang]}</button> : undefined}
            >
              <Field label={t.form.reviewName}>
                <input value={r.name} onChange={(e) => setItem(i, { name: e.target.value })} placeholder={itemWords[lang].reviewNamePh} aria-label={t.form.reviewName} maxLength={40} className={`${input} h-10`} />
                <CharCount value={r.name} max={40} />
                <RudeNote lang={lang} text={r.name} />
              </Field>
              <Field label={t.form.reviewText}>
                <textarea value={r.text} onChange={(e) => setItem(i, { text: e.target.value })} placeholder={itemWords[lang].reviewTextPh} aria-label={t.form.reviewText} rows={3} maxLength={240} className={`${input} resize-none py-2.5`} />
                <CharCount value={r.text} max={240} />
                <RudeNote lang={lang} text={r.text} />
              </Field>
              <Field label={t.form.reviewStars}>
                <div className="flex items-center gap-1" role="group" aria-label={t.form.reviewStars}>
                  {([1, 2, 3, 4, 5] as const).map((n) => (
                    <button key={n} type="button" onClick={() => setItem(i, { stars: n })} aria-label={`${n}`} aria-pressed={r.stars === n} className="p-0.5">
                      <svg viewBox="0 0 24 24" className="h-6 w-6" fill={n <= r.stars ? "#f5b301" : "#d1d5db"} aria-hidden>
                        <path d="m12 3 2.600 5.400 5.900.8-4.300 4.100 1 5.800L12 16.300 6.800 19.100l1-5.800L3.500 9.200l5.900-.8L12 3Z" />
                      </svg>
                    </button>
                  ))}
                </div>
              </Field>
            </ItemCard>
          ))}
        </ItemList>
        <AddLimited count={items.length} filled={items.filter((r) => r.text.trim()).length} max={12} label={t.form.addReview} words={limitWords[lang].reviews} onAdd={() => setItems([...items, { name: "", text: "", stars: 5 }])} />
        </>)}
      </>
    );
  } else if (s.type === "text") {
    const set = (patch: Partial<typeof s.settings>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
    const statement = s.settings.style === "statement";
    type TextKey = "title" | "body" | "eyebrow" | "button";
    const defaults: Record<TextKey, number> = { title: statement ? 56 : 24, body: statement ? 18 : 15, eyebrow: 22, button: 15 };
    /* one alignment per text: a block saved with the old block-wide "center" shows it on the texts that have none of their own, and the
       first change writes it into each text, so pressing a button again really goes back to the usual start */
    const oldCenter = !statement && s.settings.align === "center";
    const shownStyle = (k: Exclude<TextKey, "button">) => (oldCenter && (k === "title" || k === "body") ? { ...s.settings.styles?.[k], align: s.settings.styles?.[k]?.align ?? ("center" as const) } : s.settings.styles?.[k]);
    const setStyle = (k: Exclude<TextKey, "button">, v: TextStyle) => {
      const styles = { ...(s.settings.styles ?? {}) };
      if (oldCenter) for (const f of ["title", "body"] as const) styles[f] = { ...styles[f], align: styles[f]?.align ?? "center" };
      set({ styles: { ...styles, [k]: v }, ...(oldCenter ? { align: "start" as const } : {}) });
    };
    const more = (k: TextKey) => (
      <>
        {k !== "button" && <StyleBar lang={lang} value={shownStyle(k)} onChange={(v) => setStyle(k as Exclude<TextKey, "button">, v)} boldNow={k === "title"} />}
        <Stepper lang={lang} label={t.luxe.textSize} value={s.settings.sizes?.[k] ?? defaults[k]} auto={s.settings.sizes?.[k] === undefined} onChange={(v) => set({ sizes: { ...(s.settings.sizes ?? {}), [k]: v } })} onReset={() => set({ sizes: { ...(s.settings.sizes ?? {}), [k]: undefined } })} />
        <ColorChip lang={lang} label={t.luxe.textColor} value={s.settings.colors?.[k]} auto={k === "title" ? page.title : k === "eyebrow" ? page.accent : k === "button" ? onColor(page.primary) : pageText} onChange={(v) => set({ colors: { ...(s.settings.colors ?? {}), [k]: v } })} onReset={() => set({ colors: { ...(s.settings.colors ?? {}), [k]: undefined } })} />
      </>
    );
    body = (
      <>
        {text(s.settings.title, (title) => set({ title }), t.form.title, false, "title", more("title"))}
        {text(s.settings.body, (b) => set({ body: b }), t.form.body, true, "body", <>{more("body")}{subFont}</>)}
        {/* The centered statement came with a theme that was removed: a design that already uses it keeps it, and can go back to the plain one */}
        {s.settings.style === "statement" && <Part lang={lang} label={popT[lang].textStyle}>
          <Seg lang={lang} value={s.settings.style ?? "plain"} onChange={(style) => set({ style })} options={[{ key: "plain", label: popT[lang].textPlain }, { key: "statement", label: popT[lang].textStatement }]} />
        </Part>}
        {s.settings.style === "statement" && (
          <>
            {text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), popT[lang].textEyebrow, false, "eyebrow", more("eyebrow"))}
            {text(s.settings.button ?? noText, (button) => set({ button }), popT[lang].textButton, false, "button", more("button"), <Leads lang={lang} label={popT[lang].textLeads} value={s.settings.link ?? ""} onChange={(link) => set({ link })} words={s.settings.button} />, hasWords(s.settings.button) && !s.settings.link?.trim() ? hiddenWords[lang] : undefined)}
            <Part lang={lang} label={popT[lang].trustTitle}>
              <div data-field="trust" className="space-y-3.5">
                <ItemList>
                  {(s.settings.trust ?? []).map((x, i) => (
                    <ItemCard
                      key={i}
                      lang={lang}
                      name={x[lang]?.trim() || x[lang === "ar" ? "en" : "ar"]}
                      empty={itemWords[lang].newPromise}
                      onRemove={() => set({ trust: (s.settings.trust ?? []).filter((_, j) => j !== i) })}
                      removeLabel={popT[lang].trustRemove}
                    >
                      <Field label={itemWords[lang].promise}>
                        <input value={x[lang] ?? ""} onChange={(e) => set({ trust: (s.settings.trust ?? []).map((y, j) => (j === i ? { ...y, [lang]: e.target.value } : y)) })} placeholder={itemWords[lang].promisePh} maxLength={40} aria-label={popT[lang].trustTitle} className={`${input} h-10`} />
                        <CharCount value={x[lang] ?? ""} text={x} max={40} />
                        <RudeNote lang={lang} text={x[lang]} />
                      </Field>
                    </ItemCard>
                  ))}
                </ItemList>
                <AddLimited compact count={(s.settings.trust ?? []).length} max={5} label={popT[lang].trustAdd} words={limitWords[lang].promises} onAdd={() => set({ trust: [...(s.settings.trust ?? []), { en: "", ar: "" }] })} />
              </div>
            </Part>
          </>
        )}
        {/* the plain look: a button under the words, and a picture beside them (none: words only) */}
        {s.settings.style !== "statement" && (
          <>
            {/* these themes draw a small line above the title (sections.tsx TextBlock) */}
            {(usingTheme === "majlis" || usingTheme === "masar" || usingTheme === "layan") && text(s.settings.eyebrow ?? noText, (eyebrow) => set({ eyebrow }), popT[lang].textEyebrow, false, "eyebrow", more("eyebrow"))}
            {text(s.settings.button ?? noText, (button) => set({ button }), popT[lang].textButton, false, "button", more("button"), <Leads lang={lang} label={popT[lang].textLeads} value={s.settings.link ?? ""} onChange={(link) => set({ link })} words={s.settings.button} />, hasWords(s.settings.button) && !s.settings.link?.trim() ? hiddenWords[lang] : undefined)}
            <Part lang={lang} label={popT[lang].textPic} hint={popT[lang].textPicHint} field="image">
              <div className="space-y-3">
                <PhotoPicker lang={lang} value={s.settings.image ?? ""} onChange={(image) => set({ image: image || undefined, imagePos: undefined })} max={1600} />
                <PictureMover lang={lang} image={s.settings.image ?? ""} value={s.settings.imagePos} onChange={(imagePos) => set({ imagePos })} fill ratio="4 / 3" radius="12px" />
                {s.settings.image && (
                  <Field label={popT[lang].textPicSide}>
                    <Seg value={s.settings.imageSide ?? "start"} onChange={(imageSide) => set({ imageSide })} options={[{ key: "start", label: popT[lang].textPicStart }, { key: "end", label: popT[lang].textPicEnd }]} />
                  </Field>
                )}
              </div>
            </Part>
            {/* «عرض النص»: the words in a narrow column (easier to read, as before) or across the whole block; with a picture
                beside them they take their half, so there is no choice to make (decision #60) */}
            {!s.settings.image && (
              <Part lang={lang} label={popT[lang].textWidth}>
                <Seg value={s.settings.width ?? "narrow"} onChange={(width) => set({ width })} options={[{ key: "narrow", label: popT[lang].textNarrow }, { key: "full", label: popT[lang].textFull }]} />
              </Part>
            )}
          </>
        )}
        <Blocked when={s.settings.style === "statement"} why={why(lang, `لا يعمل مع «${popT[lang].textStatement}» (من «${popT[lang].textStyle}»).`, `Doesn't work with “${popT[lang].textStatement}” (in “${popT[lang].textStyle}”).`)}>
          <Toggle on={s.settings.tint} onChange={(tint) => set({ tint })} label={t.form.tint} />
        </Blocked>
        <Part lang={lang} label={t.form.samples} hint={t.form.samplesHint}>
          <ul className="space-y-2">
            {sampleTexts.map((x) => (
              <li key={x.name.en}>
                <button type="button" onClick={() => set({ title: inView(x.title, lang, textLang), body: inView(x.body, lang, textLang) })} className="w-full rounded-xl border border-fg/15 px-4 py-2.5 text-start text-sm font-semibold transition hover:border-primary hover:bg-primary/5">
                  {x.name[lang]}
                </button>
              </li>
            ))}
          </ul>
        </Part>
      </>
    );
  } else if (s.type === "perks") {
    const items = s.settings.items ?? [];
    const storeColor = perksStoreColor;
    const setItem = (i: number, patch: Partial<Perk>) => onChange({ ...s, settings: { ...s.settings, items: items.map((p, j) => (j === i ? { ...p, ...patch } : p)) } });
    body = (
      <>
        <p className="text-sm font-bold text-black">{popT[lang].perks}</p>
        {/* each perk folds up on its own: its icon and name in the row, everything else inside */}
        <ItemList>
          {items.map((p, i) => (
            <ItemCard
              key={i}
              lang={lang}
              name={p.title[lang]?.trim() || p.title[lang === "ar" ? "en" : "ar"]}
              empty={popT[lang].perkNew}
              icon={<span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-lg bg-primary/10 text-primary [&_svg]:h-4 [&_svg]:w-4">{p.icon === "image" && p.image ? <img src={p.image} alt="" className="h-full w-full object-cover" /> : storeIcons[p.icon as PerkIcon]}</span>}
              onRemove={() => onChange({ ...s, settings: { ...s.settings, items: items.filter((_, j) => j !== i) } })}
              note={(() => {
                /* the preview and the live store leave this perk out: said on its card, seen while it is closed too */
                const why = perkHiddenBy(p, lang, perksSells);
                if (!why) return null;
                const words = why === "returns"
                  ? lang === "ar" ? "لا يراه العملاء: ليس في متجرك سياسة استبدال واسترجاع ظاهرة. أظهرها من «السياسات» ليظهر." : "Customers don't see it: your store has no visible return and exchange policy. Make it visible in “Policies” to show it."
                  : why === "delivery"
                  ? lang === "ar" ? "لا يراه العملاء: متجرك لا يوصّل الطلبات إلى البيت. فعّل التوصيل من «خيارات التوصيل» ليظهر." : "Customers don't see it: your store doesn't deliver to the door. Turn on delivery in “Delivery options” to show it."
                  : lang === "ar" ? "لا يراه العملاء: لا توجد طريقة دفع مفعّلة في متجرك. فعّل طريقة دفع ليظهر." : "Customers don't see it: no way to pay is on in your store. Turn one on to show it.";
                return <p className="text-xs font-semibold text-amber-800">{words}</p>;
              })()}
            >
              {/* the words first, each with its name and an example; the icon under them */}
              <Field label={t.form.title}>
                <input value={p.title[lang]} onChange={(e) => setItem(i, { title: { ...p.title, [lang]: e.target.value } })} placeholder={popT[lang].perkTitlePh} aria-label={t.form.itemTitle} maxLength={60} className={`${input} h-10`} />
                <CharCount value={p.title[lang] ?? ""} text={p.title} max={60} />
                <RudeNote lang={lang} text={p.title[lang]} />
              </Field>
              <Field label={t.form.subtitle}>
                <textarea value={p.desc[lang]} onChange={(e) => setItem(i, { desc: { ...p.desc, [lang]: e.target.value } })} placeholder={popT[lang].perkSubPh} aria-label={t.form.subtitle} maxLength={160} rows={2} className={`${input} resize-none py-2.5`} />
                <CharCount value={p.desc[lang] ?? ""} text={p.desc} max={160} />
                <RudeNote lang={lang} text={p.desc[lang]} />
              </Field>
              <Field label={popT[lang].perkIcon}>
                <IconChoice lang={lang} value={p.icon} image={p.image} onPick={(icon) => setItem(i, { icon })} onImage={(image) => setItem(i, { icon: "image", image })} />
              </Field>
            </ItemCard>
          ))}
        </ItemList>
        <AddLimited count={items.length} max={4} label={t.form.addItem} words={limitWords[lang].items} onAdd={() => onChange({ ...s, settings: { ...s.settings, items: [...items, newPerk()] } })} />
        <Part lang={lang} label={popT[lang].perksLook}>
          <div className="space-y-4">
            <Field label={t.form.align}>
              {/* left, middle or right as he sees them (in Arabic the row reads from the right, so Right comes first); an older "start" is the side the words begin on */}
              <Seg
                cols={3}
                value={s.settings.align === "center" || s.settings.align === "left" || s.settings.align === "right" ? s.settings.align : lang === "ar" ? "right" : "left"}
                onChange={(align) => onChange({ ...s, settings: { ...s.settings, align } })}
                options={(lang === "ar" ? (["right", "center", "left"] as const) : (["left", "center", "right"] as const)).map((k) => ({ key: k, label: { left: lang === "ar" ? "يسار" : "Left", center: lang === "ar" ? "وسط" : "Center", right: lang === "ar" ? "يمين" : "Right" }[k] }))}
              />
            </Field>
            <Field label={popT[lang].perksBg}>
              <FillPicker lang={lang} value={s.settings.cardBg ?? ""} fallback="#ffffff" onChange={(cardBg) => onChange({ ...s, settings: { ...s.settings, cardBg: cardBg || undefined } })} label={popT[lang].perksBg} list={["#ffffff", "#f5f4f6", "#dcc6ff", "#1f0433", storeColor]} />
            </Field>
            <Field label={popT[lang].perksBorder}>
              <Seg value={s.settings.border ?? "thin"} cols={3} onChange={(border) => onChange({ ...s, settings: { ...s.settings, border } })} options={[{ key: "none", label: popT[lang].borderNone }, { key: "thin", label: popT[lang].borderThin }, { key: "thick", label: popT[lang].borderThick }]} />
            </Field>
            <Blocked when={s.settings.border === "none"} why={why(lang, `لا يعمل مع «${popT[lang].borderNone}» (من «${popT[lang].perksBorder}»).`, `Doesn't work with “${popT[lang].borderNone}” (in “${popT[lang].perksBorder}”).`)}><ColorChip lang={lang} label={popT[lang].borderColor} value={s.settings.borderColor} auto={storeColor} onChange={(borderColor) => onChange({ ...s, settings: { ...s.settings, borderColor } })} onReset={() => onChange({ ...s, settings: { ...s.settings, borderColor: undefined } })} /></Blocked>
          </div>
        </Part>
      </>
    );
  } else {
    body = <p className="text-sm text-muted">{t.form.noSettings}</p>;
  }

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-fg/10 px-4 py-3">
        <button type="button" onClick={onBack} aria-label={t.form.back} className={roundBtn}>{ic.back}</button>
        <div>
          <p className="text-xs text-muted">{t.form.now}</p>
          <p className="font-bold text-black">{t.elements[s.type]}</p>
        </div>
      </div>
      {/* every part of the element on its own, with a thin line between them */}
      <PartFocus.Provider value={{ field: focusField, n: nonce }}>
        <SpotScope.Provider value={`sec:${s.id}`}>
          <div className="divide-y divide-fg/10 px-4 [&>*]:py-5">
            {body}
            {/* «خلفية القسم»: a color of its own behind the whole block, for every kind of block */}
            <Part lang={lang} label={sectionBgT[lang].title} hint={sectionBgT[lang].hint} preview={!s.bg ? sectionBgT[lang].none : isGradient(s.bg) ? popT[lang].fillGradient : s.bg} icon={s.bg ? <span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: s.bg }} /> : undefined}>
              <div className="space-y-3">
                <Seg value={s.bg ? "own" : "none"} onChange={(k) => onChange({ ...s, bg: k === "none" ? undefined : "#f3ecff" })} options={[{ key: "none", label: sectionBgT[lang].none }, { key: "own", label: popT[lang].pickColor }]} />
                {s.bg && <FillPicker lang={lang} value={s.bg} fallback="#f3ecff" onChange={(bg) => onChange({ ...s, bg: bg || undefined })} label={sectionBgT[lang].title} list={["#f3ecff", "#dcc6ff", "#1f0433"]} />}
              </div>
            </Part>
          </div>
        </SpotScope.Provider>
      </PartFocus.Provider>

      {/* Deleting the element: the last thing in its form */}
      <div className="border-t border-fg/10 p-4">
        {asking ? (
          <DeleteAsk lang={lang} boxRef={askBox} name={t.elements[s.type]} onYes={onDelete} onNo={() => setAsking(false)} />
        ) : (
          <button type="button" onClick={() => setAsking(true)} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-500/50 text-sm font-semibold text-rose-600 transition hover:bg-rose-500/10">
            {ic.trash}
            {/* the whole block, not one of its items (designer notes: a red «حذف» under «إزالة هذا البنر») */}
            {lang === "ar" ? `حذف «${t.elements[s.type]}» كاملًا` : `Delete the whole “${t.elements[s.type]}” block`}
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Store identity                                                     */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/*  Design options                                                     */
/* ------------------------------------------------------------------ */

/** The website background: none, a picture or GIF, or a looping video. */
function PageBackground({ lang, draft, update }: { lang: Lang; draft: Draft; update: Update }) {
  const t = dc[lang].pageBg;
  const bg = draft.config.pageBackground;
  const url = useMediaUrl(bg.kind === "none" ? "" : bg.media);
  const [problem, setProblem] = useState("");
  /* a picture that was taken but is very small: a warning, not a refusal */
  const [small, setSmall] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof bg>) => update((d) => ({ ...d, config: { ...d.config, pageBackground: { ...d.config.pageBackground, ...patch } } }));
  const draftNow = useRef(bg);
  draftNow.current = bg;
  /* a still picture is cropped right after it is chosen: the page shows the cut as he moves it, "Done" keeps it, Cancel puts
     back the background that was there before */
  const [pending, setPending] = useState<{ id: string; src: string } | null>(null);
  const before = useRef(bg);
  const saving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const store = (id: string, url: string) =>
    fetch(url)
      .then((r) => r.blob())
      .then(async (blob) => ((await putMedia(id, blob)) ? blob.size : 0));
  /* A signed-in store keeps its background on Bastah's server, so its visitors (and other devices) see it: the file kept
     in this browser (while it was cut) is sent, and the design names it by its address from then on. The copy here
     stays, so Undo can still show it. Signed out or in the tour, it stays in this browser only, as before. If it can't
     be sent now, the next save of the design sends it (components/media.ts picturesOutOf). */
  const promote = async (id: string) => {
    if (!onServer()) return;
    const blob = await getMedia(id);
    if (!blob) return;
    const r = await uploadImage(blob, "background", { redraw: false });
    if ("problem" in r) {
      if (r.problem === "size" || r.problem === "type" || r.problem === "broken") {
        /* the browser took it but Bastah's server did not (a video built in a way the server can't check): it would never
           reach the live store, so it is not kept here either. The designer shows what customers will see, and says why. */
        const video = /^video\//.test(blob.type) || /\.(mp4|webm)$/i.test(draftNow.current.name);
        setProblem(uploadProblemFor(video && r.problem === "type" ? "broken" : r.problem, imageRules.background, lang));
        update((d) => (d.config.pageBackground.media === id ? { ...d, config: { ...d.config, pageBackground: { ...d.config.pageBackground, kind: "none", media: "", name: "", size: 0 } } } : d));
        void deleteMedia(id);
      }
      return;
    }
    update((d) => (d.config.pageBackground.media === id ? { ...d, config: { ...d.config, pageBackground: { ...d.config.pageBackground, media: r.url } } } : d));
  };
  useEffect(
    () => () => {
      /* leaving the panel while cropping keeps the last cut, which is already being saved */
      clearTimeout(saving.current);
      if (pending) setLiveMedia(pending.id, null);
    },
    [pending],
  );

  /* the newest pick: a file picked while an earlier one is still being read wins, and the earlier one, finishing later,
     is let go (its copy in this browser too) instead of taking its place */
  const pickSeq = useRef(0);
  const take = async (file: File | undefined) => {
    if (!file || editLocked()) return;
    const seq = ++pickSeq.current;
    const stale = () => seq !== pickSeq.current;
    /* what the file really is, from its bytes */
    const check = await checkImage(file, imageRules.background);
    if (stale()) return;
    if ("problem" in check) {
      /* an earlier pick still being read is let go, so nothing stays busy */
      setBusy(false);
      return setProblem(uploadProblemFor(check.problem, imageRules.background, lang));
    }
    const isVideo = check.kind === "mp4" || check.kind === "webm";
    setSmall(smallPictureNote(check.w, check.h, imageRules.background, lang));
    setBusy(true);
    /* a still picture is redrawn: right way up, without its hidden data (EXIF, GPS) */
    let media: Blob = file;
    if (!isVideo && !check.animated) {
      const picked = await pickPicture(file, imageRules.background, 2400, "image/jpeg", 0.85);
      if (stale()) return;
      if ("problem" in picked) {
        setBusy(false);
        return setProblem(uploadProblemFor(picked.problem, imageRules.background, lang));
      }
      media = await (await fetch(picked.url)).blob();
      const id = `bg-${Date.now().toString(36)}${seq.toString(36)}`;
      const ok = await putMedia(id, media);
      if (stale()) {
        if (ok) void deleteMedia(id);
        return;
      }
      setBusy(false);
      if (!ok) return setProblem(t.failed);
      setProblem("");
      before.current = bg;
      setLiveMedia(id, picked.url);
      set({ kind: "image", media: id, name: cleanFileName(file.name), size: media.size, pos: undefined });
      setPending({ id, src: picked.url });
      return;
    }
    const id = `bg-${Date.now().toString(36)}${seq.toString(36)}`;
    const ok = await putMedia(id, media);
    if (stale()) {
      if (ok) void deleteMedia(id);
      return;
    }
    setBusy(false);
    if (!ok) return setProblem(t.failed);
    setProblem("");
    if (bg.media) void deleteMedia(bg.media);
    set({ kind: isVideo ? "video" : "image", media: id, name: cleanFileName(file.name), size: media.size, pos: undefined });
    void promote(id);
  };

  if (pending) {
    const { id } = pending;
    const old = before.current;
    return (
      <ImageCropper
        lang={lang}
        scan
        src={pending.src}
        shapes={["original", "wide"]}
        out={2400}
        type="image/jpeg"
        onLive={(url) => {
          setLiveMedia(id, url);
          clearTimeout(saving.current);
          saving.current = setTimeout(() => void store(id, url).then((size) => size && set({ size })), 600);
        }}
        onCancel={() => {
          clearTimeout(saving.current);
          setPending(null);
          setLiveMedia(id, null);
          void deleteMedia(id);
          /* the picture was not taken: its warning goes with it */
          setSmall("");
          set({ ...old });
        }}
        onDone={async (url) => {
          clearTimeout(saving.current);
          const size = await store(id, url);
          setPending(null);
          setLiveMedia(id, null);
          if (old.media && old.media !== id) void deleteMedia(old.media);
          if (size) set({ size });
          if (size) void promote(id);
        }}
      />
    );
  }

  const remove = () => {
    if (editLocked()) return;
    if (bg.media) void deleteMedia(bg.media);
    setSmall("");
    set({ kind: "none", media: "", name: "", size: 0 });
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">{t.hint}</p>

      {bg.kind === "none" ? (
        <DitherPicture
          lang={lang}
          bare
          compact
          scanHere={false}
          accept={`${PICTURE_ACCEPT},video/mp4,video/webm`}
          label={busy ? "…" : t.upload}
          disabled={busy}
          onFile={async (f) => {
            /* a file that is not a picture or video is refused at once; the rest is read and kept by take() once the scan has shown it */
            const check = await checkImage(f, imageRules.background);
            if ("problem" in check) {
              setProblem(uploadProblemFor(check.problem, imageRules.background, lang));
              return;
            }
            return () => void take(f);
          }}
        />
      ) : (
        <div className="space-y-3 rounded-xl border border-fg/10 p-3">
          <div className="flex items-center gap-3">
            <span className="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-soft ring-1 ring-black/10">
              {url && bg.kind === "video" ? (
                <video src={url} muted loop playsInline autoPlay className="h-full w-full object-cover" />
              ) : url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt="" className="h-full w-full object-cover" />
              ) : null}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-primary">{bg.kind === "video" ? t.video : t.image}</span>
              <span className="block truncate text-xs text-muted" dir="ltr">{bg.name}</span>
              <span className="block text-xs text-muted" dir="ltr">{(bg.size / 1_000_000).toFixed(1)} {t.sizeMb}</span>
            </span>
            <button type="button" onClick={remove} aria-label={t.remove} title={t.remove} className={`${roundBtn} hover:!text-rose-600`}>{ic.trash}</button>
          </div>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-primary/50 py-2 text-xs font-semibold text-primary transition hover:bg-primary/5 focus-within:ring-2 focus-within:ring-primary/40">
            <input type="file" accept={`${PICTURE_ACCEPT},video/mp4,video/webm`} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void take(f); }} />
            {busy ? "…" : t.replace}
          </label>
          <div>
            <p className="mb-1.5 flex items-center justify-between text-sm font-semibold">
              <span>{t.veil}</span>
              <span dir="ltr" className="text-xs text-muted">{Math.max(PAGE_VEIL_MIN, bg.veil)}%</span>
            </p>
            <input type="range" min={PAGE_VEIL_MIN} max={90} value={Math.max(PAGE_VEIL_MIN, bg.veil)} onChange={(e) => set({ veil: Number(e.target.value) })} aria-label={t.veil} className="h-1.5 w-full cursor-pointer accent-[rgb(var(--primary))]" />
            <p className="mt-1 text-xs text-muted">{t.veilHint}</p>
          </div>
          {/* the part of the picture that stays in view on wide and narrow screens */}
          {url && <PictureMover lang={lang} image={url} video={bg.kind === "video"} value={bg.pos} onChange={(pos) => set({ pos })} fill ratio="16 / 9" radius="10px" />}
        </div>
      )}
      <PicNoteLine note={problem ? { tone: "error", text: problem } : small ? { tone: "warn", text: small } : null} />
      <div className="flex items-start gap-1.5 text-xs text-muted">
        <svg viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9h16M9 4v16" /></svg>
        {/* one short plain line; the sizes and limits behind a small "More" (designer notes: too technical for a merchant) */}
        <div>
          {lang === "ar" ? "صورة كبيرة عريضة، أو فيديو قصير يتكرر بلا صوت." : "A big wide picture, or a short silent video that loops."}{" "}
          <details className="inline">
            <summary className="inline cursor-pointer font-semibold text-primary">{lang === "ar" ? "المزيد" : "More"}</summary>
            <span className="mt-1 block">{t.spec}</span>
          </details>
        </div>
      </div>
    </div>
  );
}

/** The page background: «لون خلفية الصفحة» or «إرفاق خلفية». Going back to the color keeps the attached file, so choosing it again brings it back. */
function PageBgChoice({ lang, draft, update, color }: { lang: Lang; draft: Draft; update: Update; color: React.ReactNode }) {
  const w = popT[lang];
  const bg = draft.config.pageBackground;
  const [mode, setMode] = useState<"color" | "file">(bg.kind === "none" ? "color" : "file");
  const pick = (m: "color" | "file") => {
    setMode(m);
    const kind = m === "color" ? "none" : bg.media ? (/\.(mp4|webm)$/i.test(bg.name) ? "video" : "image") : "none";
    if (kind !== bg.kind) update((d) => ({ ...d, config: { ...d.config, pageBackground: { ...d.config.pageBackground, kind } } }));
  };
  return (
    <div className="space-y-3">
      <Seg value={mode} onChange={pick} options={[{ key: "color", label: w.bgColorOpt }, { key: "file", label: w.bgFileOpt }]} />
      {mode === "color" ? color : <PageBackground lang={lang} draft={draft} update={update} />}
    </div>
  );
}

/** The categories of the preview's own products (a theme try-out's samples), as the preview finds them (StorefrontTheme) */
const previewCategories = (products: StoreProduct[]) => Array.from(new Set(products.flatMap(categoriesOf).filter(Boolean)));

/** What the preview's products are, from the designer: with sample products or not, and a theme try-out's own samples
    (none: the store's), so the link list can tell what the preview's parts hold */
export const PreviewProducts = createContext<{ sample: boolean; products?: StoreProduct[] }>({ sample: false });

/** The preview with sample products, from the designer (null: not offered, the store has products of its own) */
export const SampleProducts = createContext<{ on: boolean; set: (on: boolean) => void } | null>(null);

/** The switch that fills the preview with sample products, so the cards and the product page can be seen and styled */
function SampleSwitch({ lang }: { lang: Lang }) {
  const s = useContext(SampleProducts);
  if (!s) return null;
  return (
    <div className="mb-3 rounded-xl bg-primary/[0.07] p-3">
      <Toggle on={s.on} onChange={s.set} label={lang === "ar" ? "معاينة بمنتجات تجريبية" : "Preview with sample products"} />
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{lang === "ar" ? "متجرك بلا منتجات بعد. اعرض منتجات تجريبية لترى البطاقات وصفحة المنتج، في هذه المعاينة فقط ولا تُحفظ." : "Your store has no products yet. Show sample products to see the cards and the product page. Only in this preview, never saved."}</p>
    </div>
  );
}

/* What the discount color paints, drawn small under its colors: a discount badge, a price after a discount (with the old price
   beside it, which keeps the text color) and the number on the basket. No color of his own: the store color, and the price
   stays in the text color, like the store does. */
/* Merchant colour choices, owner 16 Dec 2026: fresh sets with none of the old Dukkan orange, espresso browns or
   mint/teal, Bastah's Lavender in each. The discount colours fill a badge with white or Dark words (onColor): reds and
   pinks first, then Cobalt, Dark and Lavender. The title colours are words on the light page, so each has 3:1 or more
   on white (Lavender, the brand, about 3:1): Lavender, Royal, Forest, Cobalt, Crimson, Raspberry, Plum, Dark. */
const SALE_SWATCHES = ["#e11d48", "#b0265e", "#2f54c8", "#1f0433", "#ae72ff"];
const TITLE_SWATCHES = ["#ae72ff", "#2e7d32", "#2f54c8", "#c62839", "#b0265e", "#1f0433"];

function DiscountSample({ lang, color, store, text }: { lang: Lang; color?: string; store: string; text?: string }) {
  const fill = color || store || "#ae72ff";
  const ink = legibleOn(text || "#1f0433", "#ffffff");
  const ar = lang === "ar";
  return (
    <div aria-hidden className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-3 py-2.5 text-fg">
      <span className="text-[11px] font-semibold text-muted">{popT[lang].saleSample}</span>
      <span className="flex items-center gap-3">
        <span className="rounded-full px-2 py-0.5 text-[11px] font-extrabold" style={{ background: fill, color: onColor(fill) }} dir="ltr">-20%</span>
        <span dir="ltr" className="flex items-baseline gap-1.5">
          <span className="text-sm font-extrabold" style={{ color: color ? inkOn(color, "#ffffff", ink) : ink }}>{ar ? "١٥ د.أ" : "15 JOD"}</span>
          <s className="text-[13px] font-medium" style={{ color: dimOn(ink, "#ffffff", 70), textDecorationThickness: 1.5 }}>{ar ? "١٩ د.أ" : "19 JOD"}</s>
        </span>
        <span className="relative grid h-8 w-8 place-items-center rounded-full border border-line text-fg">
          {storeIcons.bag}
          <span className="absolute -end-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-extrabold" style={{ background: fill, color: onColor(fill) }}>{ar ? "٢" : "2"}</span>
        </span>
      </span>
    </div>
  );
}

export function OptionsPanel({ lang, draft, update, attn, ask, openStorePage }: { lang: Lang; draft: Draft; update: Update; attn?: string | null; /* opens the product page or the cart (their designs are on their own screens) */ openStorePage?: (page: "product" | "cart" | "category") => void; /* a screen something asked for: Store identity (a click on the logo or name in the preview, a save problem) or Product card (a click on a card) */ ask?: OptionsScreen | null }) {
  const t = dc[lang].options;
  const th = draft.config.theme;
  const lx = dc[lang].luxe;
  const set = (patch: Partial<StorefrontConfig["theme"]>) => update((d) => ({ ...d, config: { ...d.config, theme: { ...d.config.theme, ...patch } } }));
  const setCfg: SetCfg = (fn) => update((d) => ({ ...d, config: fn(d.config) }));
  /* Store identity (name, logo, store color...) is the first screen of the design options */
  const [screen, setScreen] = useState<OptionsScreen | "sections" | null>(ask ?? null);
  useEffect(() => {
    if (ask) setScreen(ask);
  }, [ask]);
  if (screen === "identity") {
    return (
      <SubShell lang={lang} title={dc[lang].rows.nameLogo} spot={subSpot.nameLogo} onBack={() => setScreen(null)}>
        <NameLogoForm lang={lang} cfg={draft.config} setCfg={setCfg} draft={draft} update={update} />
      </SubShell>
    );
  }
  /* Product card: everything about how a product shows in a list, in one screen */
  if (screen === "cards") {
    return (
      <SubShell lang={lang} title={cardWord[lang]} onBack={() => setScreen(null)}>
      <div>
        <SampleSwitch lang={lang} />
        <p className="mb-2 text-sm font-semibold">{t.cards}</p>
        {(["showName", "showShort", "showBrand", "showCategory", "showColours", "showPrice", "showOldPrice", "showBadge", "showStock", "showAdd", "hoverImage"] as const).map((k) => (
          <Toggle key={k} on={draft.config.cards[k] ?? k === "showColours"} onChange={(v) => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, [k]: v } } }))} label={t[k]} />
        ))}
        {(draft.config.cards.showAdd ?? true) && th.fx?.includes("bareeq") && <p className="mt-1.5 text-xs text-muted">{lang === "ar" ? "في هذا الثيم يظهر زر الإضافة إلى السلة في صفحات التصنيفات والبحث، وليس في الصفحة الرئيسية." : "In this theme the Add to cart button shows on the category and search pages, not on the home page."}</p>}
      </div>
      <Part lang={lang} label={lx.cardInfo}>
        <Seg value={draft.config.cards.info ?? "stack"} onChange={(info) => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, info } } }))} cols={3} options={[{ key: "stack", label: lx.infoStack }, { key: "row", label: lx.infoRow }, { key: "center", label: popT[lang].infoCenter }]} />
      </Part>
      <Blocked when={!(draft.config.cards.showAdd ?? true)} why={why(lang, `يعمل فقط عند تشغيل «${t.showAdd}».`, `Works only when “${t.showAdd}” is on.`)}>
        <Part lang={lang} label={popT[lang].cardAdd}>
          <Seg value={draft.config.cards.add ?? "wide"} onChange={(add) => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, add } } }))} options={[{ key: "wide", label: popT[lang].addWide }, { key: "plus", label: popT[lang].addPlus }, { key: "hover", label: popT[lang].addHover }]} />
        </Part>
      </Blocked>
      <Part lang={lang} label={popT[lang].saleColor} hint={popT[lang].saleColorHint}>
        <ColorPicker value={th.saleColor || (th.primary || draft.identity.color)} onChange={(saleColor) => set({ saleColor })} label={popT[lang].saleColor} bad={dc[lang].identity.hexBad} list={SALE_SWATCHES} />
        <DiscountSample lang={lang} color={th.saleColor} store={th.primary || draft.identity.color} text={th.text} />
        {th.saleColor && (
          <button type="button" onClick={() => set({ saleColor: "" })} className="mt-3 text-sm font-semibold text-primary hover:underline">
            {popT[lang].saleColorAuto}
          </button>
        )}
      </Part>
      <ColorChip lang={lang} label={popT[lang].priceColor} value={draft.config.cards.priceColor || undefined} on={[cardGround(draft.config.cards, draft.config.theme.background), draft.config.theme.background]} onChange={(priceColor) => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, priceColor } } }))} onReset={() => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, priceColor: "" } } }))} />
      <Blocked when={!(draft.config.cards.showAdd ?? true) || draft.config.cards.add !== "plus"} why={!(draft.config.cards.showAdd ?? true) ? why(lang, `يعمل فقط عند تشغيل «${t.showAdd}».`, `Works only when “${t.showAdd}” is on.`) : why(lang, `يعمل فقط مع «${popT[lang].addPlus}» (من «${popT[lang].cardAdd}»).`, `Works only with “${popT[lang].addPlus}” (in “${popT[lang].cardAdd}”).`)}><ColorChip lang={lang} label={popT[lang].addColor} value={draft.config.cards.addColor} auto="#1f0433" onChange={(addColor) => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, addColor } } }))} onReset={() => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, addColor: undefined } } }))} /></Blocked>
      <Part lang={lang} label={t.cardImage}>
        <div className="grid grid-cols-3 gap-2">
          {(["portrait", "square", "wide"] as const).map((r) => (
            <button key={r} type="button" onClick={() => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, image: r } } }))} aria-pressed={draft.config.cards.image === r} className={`flex flex-col items-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition ${draft.config.cards.image === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              <span className="border-2 border-current" style={{ width: r === "wide" ? 40 : r === "square" ? 30 : 26, height: r === "wide" ? 30 : r === "square" ? 30 : 34, borderRadius: 6 }} />
              {t.imageKinds[r]}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">{lx.cropNote}</p>
      </Part>
      <Part lang={lang} label={t.cardStyle}>
        <div className="grid grid-cols-2 gap-2">
          {(["shadow", "outline", "flat", "pop"] as const).map((r) => (
            <button key={r} type="button" onClick={() => update((d) => ({ ...d, config: { ...d.config, cards: { ...d.config.cards, style: r } } }))} aria-pressed={draft.config.cards.style === r} className={`rounded-xl border px-3 py-3 text-xs font-semibold transition ${draft.config.cards.style === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              {r === "pop" ? popT[lang].stylePop : t.styleKinds[r]}
            </button>
          ))}
        </div>
      </Part>
      </SubShell>
    );
  }
  /* Sections: everything that changes the sections' titles, in one screen */
  if (screen === "sections") {
    return (
      <SubShell lang={lang} title={sectionsWord[lang]} onBack={() => setScreen(null)}>
      <Part lang={lang} label={lx.headingFont}>
        <FontGrid lang={lang} value={th.headingFont} onChange={(k) => set({ headingFont: k ?? "" })} first={lx.sameAsFont} firstFamily={fontFamily[th.font] ?? fontFamily.readex} />
      </Part>
      {/* the ornament titles came with a theme that was removed: offered only to a design that already uses them */}
      <Part lang={lang} label={lx.titleStyle}>
        <Seg lang={lang} value={th.titleStyle ?? "bold"} onChange={(titleStyle) => set({ titleStyle })} cols={2} options={[{ key: "bold", label: lx.titleBold }, { key: "light", label: lx.titleLight }, { key: "pop", label: popT[lang].titlePop, theme: "lamma" }, ...(th.titleStyle === "ornament" ? [{ key: "ornament" as const, label: popT[lang].titleOrnament }] : [])]} />
      </Part>
      {/* slanted words: the last word of each section title, or the whole title (missing features #53, #55) */}
      <Part lang={lang} label={slantWords[lang].label}>
        <Seg lang={lang} value={th.titleSlant ?? "none"} onChange={(titleSlant) => set({ titleSlant })} cols={3} options={[{ key: "none", label: slantWords[lang].none }, { key: "last", label: slantWords[lang].last }, { key: "all", label: slantWords[lang].all }]} />
        <p className="mt-1.5 text-xs text-muted">{slantWords[lang].hint}</p>
      </Part>
      {/* the ornament look always centers its titles */}
      <Blocked when={th.titleStyle === "ornament"} why={why(lang, `لا يعمل مع «${popT[lang].titleOrnament}» (من «${lx.titleStyle}»).`, `Doesn't work with “${popT[lang].titleOrnament}” (in “${lx.titleStyle}”).`)}>
        <Part lang={lang} label={lx.titleAlign}>
          <Seg value={th.titleAlign ?? "start"} onChange={(titleAlign) => set({ titleAlign })} options={[{ key: "start", label: lx.alignStart }, { key: "center", label: lx.alignCenter }]} />
        </Part>
      </Blocked>
      <div>
      <Part lang={lang} label={t.titles}>
        <ColorPicker value={th.titleColor || th.text} onChange={(titleColor) => set({ titleColor })} label={t.titles} bad={dc[lang].identity.hexBad} list={TITLE_SWATCHES} />
        {th.titleColor && (
          <button type="button" onClick={() => set({ titleColor: "" })} className="mt-3 text-sm font-semibold text-primary hover:underline">
            {t.sameAsText}
          </button>
        )}
      </Part>
      <Bad show={!!th.titleColor && !readsOn(th.titleColor, th.background)} text={popT[lang].lowContrast} />
      </div>
      <Part lang={lang} label={lx.sectionTitleSize}>
        <Stepper lang={lang} label={lx.textSize} value={th.sectionTitleSize ?? (th.titleStyle === "light" ? 34 : th.titleStyle === "pop" || th.titleStyle === "ornament" ? 44 : 24)} auto={th.sectionTitleSize === undefined} min={14} max={80} onChange={(sectionTitleSize) => set({ sectionTitleSize })} onReset={() => set({ sectionTitleSize: undefined })} />
      </Part>
      </SubShell>
    );
  }
  return (
    <div className="divide-y divide-fg/10 px-4 [&>*]:py-5">
      <h2 className="font-bold text-black">{t.title}</h2>
      <ul className="!py-2">
        <RowLink icon={nameLogoIcon} label={dc[lang].rows.nameLogo} onClick={() => setScreen("identity")} />
        <RowLink icon={sectionsIcon} label={sectionsWord[lang]} onClick={() => setScreen("sections")} />
        <RowLink icon={cardIcon} label={cardWord[lang]} onClick={() => setScreen("cards")} />
      </ul>
      {/* The page background: a color, or a picture / GIF / video he attaches (the color still shows through its veil) */}
      <div data-attn="background" className={attn === "background" ? "attention" : ""}>
      <Part lang={lang} force={attn === "background"} label={popT[lang].pageBgTitle}>
        <PageBgChoice lang={lang} draft={draft} update={update} color={<ColorPicker value={th.background} onChange={(background) => set({ background })} label={t.background} bad={dc[lang].identity.hexBad} list={["#ffffff", "#ead7b8", "#b9e3d4", "#b6d3f4", "#f6bfca"]} accept={isLightPageBg} refuse={t.bgTooDark} />} />
      </Part>
      </div>
      <div data-attn="text" className={attn === "text" ? "attention" : ""}>
      <Part lang={lang} force={attn === "text"} label={t.text}>
        <ColorPicker value={th.text} onChange={(text) => set({ text })} label={t.text} bad={dc[lang].identity.hexBad} list={["#1f0433"]} accept={isDarkPageText} refuse={t.textTooLight} />
      </Part>
      {/* outside the boxes, so it shows while he changes the background too */}
      <Bad show={!readsOn(th.text, th.background)} text={popT[lang].lowContrastText} />
      </div>
      <Part lang={lang} label={t.font}>
        <FontGrid lang={lang} value={th.font ?? "readex"} onChange={(k) => k && set({ font: k as ThemeFont, /* titles in the same font as the page go with it (a theme names both) */ ...(th.headingFont && th.headingFont === (th.font ?? "readex") ? { headingFont: k } : {}) })} text />
      </Part>
      <Toggle on={!!th.hairlines} onChange={(hairlines) => set({ hairlines })} label={popT[lang].hairlines} />
      <Toggle on={th.titleWeight === "regular"} onChange={(on) => set({ titleWeight: on ? "regular" : undefined })} label={buttonWords[lang].thinTitles} />
      <Toggle on={!!th.reveal} onChange={(reveal) => set({ reveal })} label={buttonWords[lang].reveal} />
      <Part lang={lang} label={lx.spacing}>
        <Seg value={th.spacing ?? "normal"} onChange={(spacing) => set({ spacing })} options={[{ key: "normal", label: lx.spaceNormal }, { key: "airy", label: lx.spaceAiry }]} />
      </Part>
      {/* the product page and the cart have their own screens (the page menu's pages): these open them, with the page in the preview */}
      {openStorePage && (
        <ul className="!py-2">
          <RowLink icon={cardIcon} label={productPageT[lang].title} onClick={() => openStorePage("product")} />
          <RowLink icon={searchCartIcon} label={cartT[lang].title} onClick={() => openStorePage("cart")} />
          <RowLink icon={sectionsIcon} label={categoryPageT[lang].title} onClick={() => openStorePage("category")} />
        </ul>
      )}
      <Part lang={lang} label={popT[lang].pricesTitle}>
        <Seg value={th.prices ?? "auto"} cols={1} onChange={(prices) => set({ prices })} options={[{ key: "auto", label: popT[lang].pricesAuto }, { key: "ar", label: popT[lang].pricesAr }, { key: "en", label: popT[lang].pricesEn }]} />
      </Part>
      <Part lang={lang} label={t.corners}>
        <div className="grid grid-cols-3 gap-2">
          {(["none", "md", "xl"] as const).map((r) => (
            <button key={r} type="button" onClick={() => set({ radius: r })} aria-pressed={th.radius === r} className={`flex flex-col items-center gap-2 rounded-xl border px-3 py-3 text-xs font-semibold transition ${th.radius === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              <span className="h-8 w-12 border-2 border-current" style={{ borderRadius: r === "none" ? 0 : r === "md" ? 8 : 16 }} />
              {t.corner[r]}
            </button>
          ))}
        </div>
      </Part>
      {/* the buttons on the big picture and the banners: their shape and the color of the white ones (missing features #52) */}
      <Part lang={lang} label={buttonWords[lang].title}>
        <p className="mb-3 text-xs text-muted">{buttonWords[lang].hint}</p>
        <Seg lang={lang} value={th.buttonShape ?? "auto"} cols={2} onChange={(k) => set({ buttonShape: k === "auto" ? undefined : k })} options={[{ key: "auto", label: buttonWords[lang].auto }, { key: "round", label: buttonWords[lang].round }, { key: "soft", label: buttonWords[lang].soft }, { key: "slight", label: buttonWords[lang].slight }, { key: "square", label: buttonWords[lang].square }]} />
        <Toggle on={th.buttonText === "spaced"} onChange={(on) => set({ buttonText: on ? "spaced" : undefined })} label={buttonWords[lang].spaced} />
        <div className="mt-3">
          <ColorChip lang={lang} label={buttonWords[lang].color} value={th.buttonColor} auto="#ffffff" onChange={(buttonColor) => set({ buttonColor })} onReset={() => set({ buttonColor: undefined })} />
        </div>
      </Part>
      <div className="space-y-3">
        <p className="text-sm font-semibold">{lx.texture}</p>
        <Part lang={lang} label={lx.patternTitle}>
          <div className="grid grid-cols-3 gap-2">
            {(["none", "stars", "dots", "lines", "diamonds", "waves"] as PatternKey[]).map((k) => {
              const on = draft.config.texture.pattern === k;
              const name = { none: lx.patNone, stars: lx.patStars, dots: lx.patDots, lines: lx.patLines, diamonds: lx.patDiamonds, waves: lx.patWaves }[k];
              return (
                <button key={k} type="button" onClick={() => update((d) => ({ ...d, config: { ...d.config, texture: { ...d.config.texture, pattern: k } } }))} aria-pressed={on} className={`rounded-xl border p-2 text-center transition ${on ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
                  <span aria-hidden className="relative mb-1.5 block h-10 overflow-hidden rounded-lg bg-card ring-1 ring-fg/10">
                    {k !== "none" && <span className="absolute inset-0 opacity-70" style={{ background: "rgb(var(--fg))", WebkitMaskImage: `url("${patterns[k].url}")`, maskImage: `url("${patterns[k].url}")`, WebkitMaskSize: `${patterns[k].w}px ${patterns[k].h}px`, maskSize: `${patterns[k].w}px ${patterns[k].h}px` }} />}
                  </span>
                  <span className="text-xs font-semibold">{name}</span>
                </button>
              );
            })}
          </div>
        </Part>
        {draft.config.texture.pattern !== "none" && (() => {
          const tx = draft.config.texture;
          const setTx = (patch: Partial<typeof tx>) => update((d) => ({ ...d, config: { ...d.config, texture: { ...d.config.texture, ...patch } } }));
          return (
            <>
              <Part lang={lang} label={popT[lang].patArea}>
                <Seg value={tx.area ?? "below"} cols={3} onChange={(area) => setTx({ area })} options={[{ key: "all", label: popT[lang].patAll }, { key: "below", label: popT[lang].patBelow }, { key: "top", label: popT[lang].patTop }]} />
              </Part>
              <Part lang={lang} label={popT[lang].patStrength}>
                <Seg value={tx.strength ?? "light"} cols={3} onChange={(strength) => setTx({ strength })} options={[{ key: "light", label: popT[lang].patLight }, { key: "medium", label: popT[lang].patMedium }, { key: "strong", label: popT[lang].patStrong }]} />
              </Part>
              <Toggle on={tx.fade ?? true} onChange={(fade) => setTx({ fade })} label={popT[lang].patFade} />
            </>
          );
        })()}
      </div>
    </div>
  );
}

/* Where each wording shows in the store (the "no products" words show to customers only, in an empty store: no place to point at) */
const wordingSpot: Partial<Record<keyof StorefrontConfig["texts"], string>> = { search: "search", viewAll: "viewall" };

export function TextsPanel({ lang, draft, update }: { lang: Lang; draft: Draft; update: Update }) {
  const t = dc[lang].texts;
  const tx = draft.config.texts;
  const set = (k: keyof StorefrontConfig["texts"], v: string) => update((d) => ({ ...d, config: { ...d.config, texts: { ...d.config.texts, [k]: { ...d.config.texts[k], [lang]: v } } } }));
  return (
    <div className="space-y-5 p-4">
      <div>
        <h2 className="font-bold text-black">{t.title}</h2>
        <p className="mt-1 text-xs text-muted">{t.hint}</p>
      </div>
      {/* An empty field shows the store's own wording faintly, so he sees what customers read. ("allFilter" is kept in saved designs but not offered: the store no longer has an "All" filter row.) */}
      {(["search", "viewAll", "noProducts"] as const).map((k) => (
        <Part lang={lang} key={k} label={t[k]} preview={tx[k][lang] || storeCopy[lang][k]} spot={wordingSpot[k]}>
          <input value={tx[k][lang]} onChange={(e) => set(k, e.target.value)} placeholder={storeCopy[lang][k]} maxLength={60} className={`${input} h-11`} />
          <CharCount value={tx[k][lang] ?? ""} text={tx[k]} max={60} />
          <RudeNote lang={lang} text={tx[k][lang]} />
        </Part>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  The store's other pages (the page menu): product page, cart, ...   */
/* ------------------------------------------------------------------ */

/** The store's pages the designer opens besides the home page and the merchant's own pages */
export type StorePage = "product" | "cart" | "checkout" | "thanks" | "category" | "search" | "searchNone" | "notFound";
export const storePageList: StorePage[] = ["product", "category", "search", "searchNone", "cart", "checkout", "thanks", "notFound"];

/* each page's name in the page menu, and a line on what it is and when customers see it */
export const storePageT: Record<Lang, Record<StorePage, [string, string]>> = {
  en: {
    product: ["Product page", "What customers see when they open a product. Blocks you add here show under the product, on every product's page."],
    category: ["Category page", "Opens when a customer picks a category from the menu or a link. Blocks you add here show under its products, on every category."],
    search: ["Search results", "Shows in place of the home page while a customer searches. Blocks you add here show under the results."],
    searchNone: ["Search with no results", "What a customer sees when the search finds nothing. Its blocks are the same as Search results'."],
    cart: ["Cart", "The cart a customer opens from the header: the first step of ordering."],
    checkout: ["Checkout: details", "The second step of the cart: the customer's name, phone and address."],
    thanks: ["Thank you", "Shows once an order is placed. The order here is a sample: nothing is sent."],
    notFound: ["Page not found", "Shows when a customer opens a link to a product or a page that's gone or hidden."],
  },
  ar: {
    product: ["صفحة المنتج", "ما يراه العميل عندما يفتح منتجًا. العناصر التي تضيفها هنا تظهر تحت المنتج، في صفحة كل منتج."],
    category: ["صفحة التصنيف", "تفتح عندما يختار العميل تصنيفًا من القائمة أو من رابط. العناصر التي تضيفها هنا تظهر تحت منتجاته، في كل تصنيف."],
    search: ["نتائج البحث", "تظهر مكان الصفحة الرئيسية أثناء بحث العميل. العناصر التي تضيفها هنا تظهر تحت النتائج."],
    searchNone: ["بحث بلا نتائج", "ما يراه العميل عندما لا يجد البحث شيئًا. عناصرها هي نفسها عناصر «نتائج البحث»."],
    cart: ["السلة", "السلة التي يفتحها العميل من رأس الصفحة: أول خطوة في الطلب."],
    checkout: ["إتمام الطلب: المعلومات", "الخطوة الثانية في السلة: اسم العميل ورقمه وعنوانه."],
    thanks: ["شكرًا لك", "تظهر بعد إرسال الطلب. الطلب هنا مثال فقط: لا يُرسل شيء."],
    notFound: ["صفحة غير موجودة", "تظهر عندما يفتح العميل رابطًا لمنتج أو صفحة أُزيلت أو أُخفيت."],
  },
};

/* the store's words each page uses (Store wording keeps the same words: one place each, both languages) */
const pageWordKeys: Partial<Record<StorePage, TextKey[]>> = {
  product: ["addToCart"],
  cart: ["checkout"],
  category: ["back", "catEmpty"],
  search: ["search"],
  searchNone: ["searchNone", "search"],
  thanks: ["doneTitle", "doneText"],
  notFound: ["notFound", "notFoundText", "back"],
};
const pageWordT: Record<Lang, Record<"title" | "empty" | "colors" | "colorsGo" | "blocks" | "noBlocks" | "noBlocksText" | "doneTextHint" | "backHint" | "shows" | "addHint" | "few" | "fewHint" | "fewAt" | "after" | "afterBox" | "afterOpen" | "afterStay" | "afterHint" | "terms" | "termsHint" | "termsText" | "termsDefault" | "termsPage" | "termsNone" | ProductPagePart | CartPart, string> & Partial<Record<TextKey, string>>> = {
  en: {
    title: "This page's words",
    empty: "Leave a box empty to use your store's own words.",
    colors: "This page uses your store's colours and fonts.",
    colorsGo: "Change them in Design options",
    blocks: "This page's blocks",
    noBlocks: "No extra blocks yet",
    noBlocksText: "Customers see the page as it is. Add a block to show more under it, like a text, banners or pinned products.",
    doneTextHint: "e.g. Thanks for supporting our small shop",
    backHint: "The same button shows on your info pages, the category page and Page not found.",
    back: "'Back to the store' button",
    addToCart: "'Add to cart' button",
    checkout: "'Checkout' button",
    shows: "What this page shows",
    share: "'Share' button",
    few: "Say «Only a few left» when stock is low",
    fewHint: "Shows «Only 3 left» under the price when this many or fewer are in stock. It uses the stock you keep on each product.",
    fewAt: "Say it at this many or fewer",
    after: "After «Add to cart»",
    afterBox: "A small «Added to your cart» box",
    afterOpen: "The cart opens",
    afterStay: "Only the button changes",
    afterHint: "When a customer adds a product from a product card or its page.",
    terms: "«I agree to the terms» box",
    termsHint: "Customers must tick it before they place the order.",
    termsText: "Its words",
    termsDefault: "I agree to the store's terms and policies",
    termsPage: "Page it opens (optional)",
    termsNone: "No link",
    ask: "'Ask about this product' button",
    perks: "Delivery and payment boxes",
    also: "'You may also like'",
    suggest: "'You may also like'",
    coupon: "Coupon box",
    addHint: "Also on your product cards.",
    catEmpty: "When a category has no products",
    searchNone: "When the search finds nothing",
    notFound: "Title",
    notFoundText: "Text",
    doneTitle: "Thank-you title",
    doneText: "Your message to the customer (optional)",
  },
  ar: {
    title: "كلمات هذه الصفحة",
    empty: "اترك المربع فارغًا لتظهر كلمات متجرك الأصلية.",
    colors: "تستخدم هذه الصفحة ألوان متجرك وخطوطه.",
    colorsGo: "غيّرها من خيارات التصميم",
    blocks: "عناصر هذه الصفحة",
    noBlocks: "لا توجد عناصر إضافية بعد",
    noBlocksText: "يرى العملاء الصفحة كما هي. أضف عنصرًا ليظهر تحتها، مثل نص أو بنرات أو منتجات مثبتة.",
    doneTextHint: "مثل: شكرًا لدعمك متجرنا الصغير",
    backHint: "الزر نفسه يظهر في صفحاتك وصفحة التصنيف وصفحة «غير موجودة».",
    back: "زر «العودة إلى المتجر»",
    addToCart: "زر «أضف إلى السلة»",
    checkout: "زر «إتمام الطلب»",
    shows: "ما تعرضه هذه الصفحة",
    share: "زر «مشاركة»",
    few: "عرض «بقيت كمية قليلة» عند قلة المخزون",
    fewHint: "تظهر «بقي 3 فقط» تحت السعر عندما يكون في المخزون هذا العدد أو أقل. تعتمد على المخزون الذي تحفظه لكل منتج.",
    fewAt: "تظهر عند هذا العدد أو أقل",
    after: "بعد «أضف إلى السلة»",
    afterBox: "مربع صغير «أُضيف إلى سلتك»",
    afterOpen: "تُفتح السلة",
    afterStay: "يتغير الزر فقط",
    afterHint: "عندما يضيف العميل منتجًا من بطاقته أو من صفحته.",
    terms: "مربع «أوافق على الشروط»",
    termsHint: "على العميل أن يحدده قبل إرسال الطلب.",
    termsText: "كلماته",
    termsDefault: "أوافق على شروط المتجر وسياساته",
    termsPage: "الصفحة التي يفتحها (اختياري)",
    termsNone: "بلا رابط",
    ask: "زر «اسأل عن هذا المنتج»",
    perks: "مربعات التوصيل والدفع",
    also: "«قد يعجبك أيضًا»",
    suggest: "«قد يعجبك أيضًا»",
    coupon: "مربع كود الخصم",
    addHint: "يظهر أيضًا على بطاقات منتجاتك.",
    catEmpty: "عندما لا يحوي التصنيف منتجات",
    searchNone: "عندما لا يجد البحث شيئًا",
    notFound: "العنوان",
    notFoundText: "النص",
    doneTitle: "عنوان الشكر",
    doneText: "رسالتك للعميل (اختيارية)",
  },
};

/** The category page's settings (also used by the search results): the shoppers' filters and sorting, and the title */
function CategoryPageSettings({ lang, draft, update }: { lang: Lang; draft: Draft; update: Update }) {
  return (
    <Part lang={lang} label={categoryPageT[lang].title} hint={categoryPageT[lang].hint}>
        {(() => {
          const cp = categoryPageOf(draft.config.categoryPage);
          const setCp = (patch: Partial<typeof cp>) => update((d) => ({ ...d, config: { ...d.config, categoryPage: { ...categoryPageOf(d.config.categoryPage), ...patch } } }));
          const w = categoryPageT[lang];
          return (
            <div className="space-y-2">
              <Toggle on={cp.filters} onChange={(filters) => setCp({ filters })} label={w.filters} />
              {cp.filters && (
                <div className="ms-3 space-y-1 border-s-2 border-fg/10 ps-3">
                  <p className="pb-1 text-xs font-semibold text-muted">{w.which}</p>
                  {FILTER_KEYS.map((k) => (
                    <Toggle key={k} on={cp.show.includes(k)} onChange={(on) => setCp({ show: FILTER_KEYS.filter((x) => (x === k ? on : cp.show.includes(x))) })} label={w.keys[k]} />
                  ))}
                  <p className="pt-1 text-xs text-muted">{w.note}</p>
                </div>
              )}
              <Toggle on={cp.sort} onChange={(sort) => setCp({ sort })} label={w.sort} />
              {/* the category's name: as big as he wants (a huge title like some themes have), and where it sits */}
              <div className="space-y-3 pt-3">
                <Stepper lang={lang} label={w.titleSize} value={cp.titleSize ?? 48} auto={cp.titleSize === undefined} min={CATEGORY_TITLE.min} max={CATEGORY_TITLE.max} onChange={(titleSize) => setCp({ titleSize })} onReset={() => setCp({ titleSize: undefined })} />
                <p className="text-sm font-medium">{dc[lang].luxe.titleAlign}</p>
                <Seg value={cp.titleAlign} onChange={(titleAlign) => setCp({ titleAlign })} options={[{ key: "start", label: dc[lang].luxe.alignStart }, { key: "center", label: dc[lang].luxe.alignCenter }]} />
                <p className="text-sm font-medium">{w.rows}</p>
                <Seg value={cp.rows} onChange={(rows) => setCp({ rows })} options={[{ key: "center", label: w.rowsCenter }, { key: "start", label: w.rowsStart }]} />
              </div>
            </div>
          );
        })()}
    </Part>
  );
}

/** One of the store's other pages, opened from the page menu: what it is, its look (the product page's, the cart's), its
    words in the language being edited (the other language's stay as they are), its blocks where it has some (edited with
    the same list as the home page's), and the way to its colours. Every change waits for Save like the rest. */
export function StorePagePanel({ lang, page, draft, update, blocks, onOptions, preview }: { lang: Lang; page: StorePage; draft: Draft; update: Update; /* the product page: which product the preview shows (only on screen) */ preview?: { id: number | null; set: (id: number | null) => void; list: { id: number; name: string }[] }; /* the page's own blocks (product, category and search pages): the list's draft, its update, and what is open in it */ blocks?: { draft: Draft; update: Update; editing: string | null; setEditing: (id: string | null) => void; focus: Focus }; onOptions: () => void }) {
  const w = pageWordT[lang];
  /* his pages' titles are his own words: shown in the language the boxes write (translations.ts TextLang) */
  const textLang = useTextLang(lang);
  const tx = draft.config.texts;
  const set = (k: TextKey, v: string) => update((d) => ({ ...d, config: { ...d.config, texts: { ...d.config.texts, [k]: { ...(d.config.texts[k] ?? { en: "", ar: "" }), [lang]: v } } } }));
  /* a block of the page open: its form takes the panel, as on the home page */
  if (blocks?.editing && blocks.draft.config.sections.some((x) => x.id === blocks.editing)) return <PagesPanel lang={lang} draft={blocks.draft} update={blocks.update} editing={blocks.editing} setEditing={blocks.setEditing} focus={blocks.focus} onlyElements />;
  const keys = pageWordKeys[page] ?? [];
  const isCart = page === "cart" || page === "checkout" || page === "thanks";
  const label = (k: TextKey) => w[k] ?? dc[lang].texts[k as "search"] ?? k;
  const holder = (k: TextKey) => (k === "doneText" ? w.doneTextHint : k === "search" ? storeCopy[lang].search : k === "addToCart" ? storeCopy[lang].add : k === "checkout" ? (lang === "ar" ? "إتمام الطلب" : "Checkout") : pageWords[lang][k as keyof (typeof pageWords)["en"]] ?? "");
  const max = (k: TextKey) => (k === "notFoundText" || k === "doneText" ? 300 : k === "catEmpty" || k === "searchNone" ? 200 : k === "search" ? 60 : k === "addToCart" || k === "checkout" ? 40 : 80);
  /* the parts of the product page and of the cart he can switch off */
  const productOff = draft.config.productPage?.off ?? [];
  const cartOff = draft.config.cart?.off ?? [];
  const setProductOff = (part: ProductPagePart, on: boolean) => update((d) => { const was = d.config.productPage?.off ?? []; const off = on ? was.filter((x) => x !== part) : [...was.filter((x) => x !== part), part]; const { off: _was, ...rest } = d.config.productPage ?? { style: "classic" as const }; void _was; return { ...d, config: { ...d.config, productPage: { ...rest, style: rest.style ?? "classic", ...(off.length ? { off } : {}) } } }; });
  const setCart = (patch: Partial<NonNullable<StorefrontConfig["cart"]>>) => update((d) => ({ ...d, config: { ...d.config, cart: { ...d.config.cart, style: d.config.cart?.style ?? "drawer", ...patch } } }));
  const setProductPage = (patch: Partial<NonNullable<StorefrontConfig["productPage"]>>) => update((d) => ({ ...d, config: { ...d.config, productPage: { ...d.config.productPage, style: d.config.productPage?.style ?? "classic", ...patch } } }));
  const setCartOff = (part: CartPart, on: boolean) => update((d) => { const was = d.config.cart?.off ?? []; const off = on ? was.filter((x) => x !== part) : [...was.filter((x) => x !== part), part]; const { off: _was, ...rest } = d.config.cart ?? {}; void _was; return { ...d, config: { ...d.config, cart: { ...rest, style: d.config.cart?.style ?? "drawer", ...(off.length ? { off } : {}) } } }; });
  return (
    <div className="divide-y divide-fg/10 px-4 [&>*]:py-5">
      <div>
        <h2 className="font-bold text-black">{storePageT[lang][page][0]}</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">{storePageT[lang][page][1]}</p>
      </div>
      {(page === "category" || page === "search" || page === "searchNone") && <CategoryPageSettings lang={lang} draft={draft} update={update} />}
      {page === "product" && preview && preview.list.length > 1 && (
        /* see each style with a product in sizes, on sale or sold out before saving */
        <Field label={lang === "ar" ? "المنتج المعروض في المعاينة" : "Product shown in the preview"} hint={lang === "ar" ? "للمعاينة فقط، لا يتغير شيء في متجرك." : "Only for this preview: nothing in your store changes."}>
          {/* the product the preview shows: his pick while the store still shows it, else its first product (StorefrontTheme does the same) */}
          <select value={preview.list.some((p) => p.id === preview.id) ? (preview.id as number) : preview.list[0].id} onChange={(e) => preview.set(Number(e.target.value))} className={`${input} h-11`}>
            {preview.list.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </Field>
      )}
      {page === "product" && (
        <Part lang={lang} label={productPageT[lang].title}>
          {/* the looks' hint above the looks, so it doesn't read as the "Buy it now" switch's under them */}
          <p className="mb-2 text-xs text-muted">{productPageT[lang].hint}</p>
          <div className="grid grid-cols-2 gap-2">
            {productPageStyles.map((r) => (
              <button key={r} type="button" onClick={() => update((d) => ({ ...d, config: { ...d.config, productPage: { ...d.config.productPage, style: r } } }))} aria-pressed={(draft.config.productPage?.style ?? "classic") === r} className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-start text-xs font-semibold transition ${(draft.config.productPage?.style ?? "classic") === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
                {productPageT[lang].kinds[r][0]}
                <span className="text-[11px] font-normal text-muted">{productPageT[lang].kinds[r][1]}</span>
              </button>
            ))}
          </div>
          {/* «اشترِ الآن» / "Buy it now": a second button that checks out this product alone, the basket kept */}
          <div className="mt-4 space-y-2 border-t border-fg/10 pt-3">
            <Toggle on={!!draft.config.productPage?.buyNow} onChange={(buyNow) => update((d) => ({ ...d, config: { ...d.config, productPage: { ...d.config.productPage, style: d.config.productPage?.style ?? "classic", buyNow } } }))} label={productPageT[lang].buyNow} />
            <p className="text-xs text-muted">{productPageT[lang].buyNowHint}</p>
            {draft.config.productPage?.buyNow && (
              <Field label={productPageT[lang].buyNowText}>
                <input
                  value={draft.config.productPage?.buyNowText?.[lang] ?? ""}
                  onChange={(e) => { const v = e.target.value; update((d) => ({ ...d, config: { ...d.config, productPage: { ...d.config.productPage, style: d.config.productPage?.style ?? "classic", buyNowText: { en: "", ar: "", ...d.config.productPage?.buyNowText, [lang]: v } } } })); }}
                  placeholder={productPageT[lang].buyNowDefault}
                  maxLength={40}
                  className={`${input} h-11`}
                />
                <CharCount value={draft.config.productPage?.buyNowText?.[lang] ?? ""} text={draft.config.productPage?.buyNowText} max={40} />
                <RudeNote lang={lang} text={draft.config.productPage?.buyNowText?.[lang] ?? ""} />
              </Field>
            )}
          </div>
        </Part>
      )}
      {isCart && (
        <Part lang={lang} label={cartT[lang].title} hint={cartT[lang].hint}>
          <div className="grid grid-cols-2 gap-2">
            {cartStyles.map((r) => (
              <button key={r} type="button" onClick={() => update((d) => ({ ...d, config: { ...d.config, cart: { ...d.config.cart, style: r } } }))} aria-pressed={(draft.config.cart?.style ?? "drawer") === r} className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-start text-xs font-semibold transition ${(draft.config.cart?.style ?? "drawer") === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
                {cartT[lang].kinds[r][0]}
                <span className="text-[11px] font-normal text-muted">{cartT[lang].kinds[r][1]}</span>
              </button>
            ))}
          </div>
          {draft.config.cart?.style === "luxe" && <Toggle on={!!draft.config.cart.full} onChange={(full) => setCart({ full })} label={buttonWords[lang].cartFull} />}
        </Part>
      )}
      {(page === "product" || page === "cart") && (
        <div>
          <p className="mb-2 text-sm font-bold">{w.shows}</p>
          {page === "product"
            ? productPageParts.map((part) => <Toggle key={part} on={!productOff.includes(part)} onChange={(on) => setProductOff(part, on)} label={w[part]} />)
            : cartParts.map((part) => <Toggle key={part} on={!cartOff.includes(part)} onChange={(on) => setCartOff(part, on)} label={w[part]} />)}
          {page === "product" && (
            /* «بقي N فقط» / "Only N left": from the stock he keeps, said at his number or fewer (productPage.few) */
            <div className="mt-2 space-y-2 border-t border-fg/10 pt-3">
              <Toggle on={draft.config.productPage?.few !== 0} onChange={(on) => setProductPage({ few: on ? 5 : 0 })} label={w.few} />
              <p className="text-xs text-muted">{w.fewHint}</p>
              {draft.config.productPage?.few !== 0 && (
                <Field label={w.fewAt}>
                  <input type="number" inputMode="numeric" min={1} max={50} value={draft.config.productPage?.few ?? 5} onChange={(e) => { const n = Math.round(Number(latin(e.target.value))); if (n >= 1 && n <= 50) setProductPage({ few: n }); }} dir="ltr" className={`${input} h-11 w-28`} />
                </Field>
              )}
            </div>
          )}
          {page === "cart" && (
            <div className="mt-2 space-y-2 border-t border-fg/10 pt-3">
              {/* «أوافق على الشروط» / "I agree to the terms": a tick box the customer must tick before placing the order */}
              <Toggle on={!!draft.config.cart?.terms} onChange={(terms) => setCart({ terms })} label={w.terms} />
              <p className="text-xs text-muted">{w.termsHint}</p>
              {draft.config.cart?.terms && (
                <>
                  <Field label={w.termsText}>
                    <input value={draft.config.cart?.termsText?.[lang] ?? ""} onChange={(e) => { const v = e.target.value; update((d) => ({ ...d, config: { ...d.config, cart: { ...d.config.cart, style: d.config.cart?.style ?? "drawer", termsText: { en: "", ar: "", ...d.config.cart?.termsText, [lang]: v } } } })); }} placeholder={w.termsDefault} maxLength={200} className={`${input} h-11`} />
                    <CharCount value={draft.config.cart?.termsText?.[lang] ?? ""} text={draft.config.cart?.termsText} max={200} />
                  </Field>
                  <Field label={w.termsPage}>
                    <select value={draft.config.cart?.termsPage ?? ""} onChange={(e) => setCart({ termsPage: e.target.value ? Number(e.target.value) : undefined })} className={`${input} h-11`}>
                      <option value="">{w.termsNone}</option>
                      {(draft.pages ?? loadInfoPages()).filter((pg) => pg.published).map((pg) => (
                        <option key={pg.id} value={pg.id}>{pg.title[textLang] || pg.title[textLang === "ar" ? "en" : "ar"]}</option>
                      ))}
                    </select>
                  </Field>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {page === "cart" && (
        <Part lang={lang} label={w.after} hint={w.afterHint}>
          <Seg value={cartAfterOf(draft.config)} cols={1} onChange={(after) => setCart({ after })} options={[{ key: "box", label: w.afterBox }, { key: "open", label: w.afterOpen }, { key: "stay", label: w.afterStay }]} />
        </Part>
      )}
      {keys.length > 0 && (
        <div className="space-y-4">
          <div>
            <p className="text-sm font-bold">{w.title}</p>
            <p className="mt-0.5 text-xs text-muted">{w.empty}</p>
          </div>
          {keys.map((k) => (
            <Field key={k} label={label(k)} hint={k === "back" ? w.backHint : k === "addToCart" ? w.addHint : undefined}>
              {k === "notFoundText" || k === "doneText" ? (
                <textarea value={tx[k]?.[lang] ?? ""} onChange={(e) => set(k, e.target.value)} placeholder={holder(k)} maxLength={max(k)} rows={3} className={`${input} min-h-[5rem] py-2`} />
              ) : (
                <input value={tx[k]?.[lang] ?? ""} onChange={(e) => set(k, e.target.value)} placeholder={holder(k)} maxLength={max(k)} className={`${input} h-11`} />
              )}
              <CharCount value={tx[k]?.[lang] ?? ""} text={tx[k]} max={max(k)} />
              <RudeNote lang={lang} text={tx[k]?.[lang] ?? ""} />
            </Field>
          ))}
        </div>
      )}
      {blocks && (
        <div className="-mx-4 !py-0">
          <PagesPanel lang={lang} draft={blocks.draft} update={blocks.update} editing={blocks.editing} setEditing={blocks.setEditing} focus={blocks.focus} onlyElements emptyNote={{ title: w.noBlocks, text: w.noBlocksText }} />
        </div>
      )}
      <div className="text-xs leading-relaxed text-muted">
        <p>{w.colors}</p>
        <button type="button" onClick={onOptions} className="mt-1.5 text-sm font-semibold text-primary hover:underline">{w.colorsGo}</button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Picking a sample icon or uploading a picture                       */
/* ------------------------------------------------------------------ */

const tile = "grid h-11 w-11 place-items-center rounded-xl border transition";

const upIcon = <svg {...icon} className="h-5 w-5"><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 15V4M8 8l4-4 4 4" /></svg>;

/**
 * "Upload your own picture". It is a big, clearly labelled box (also a drop target), so nobody misses it.
 * With a picture already chosen it shows that picture with Change and Remove.
 */
function UploadBox({ lang, current, onImage, onRemove, size = 256, spec, words, shapes = ["square"] }: { lang: Lang; current?: string; onImage: (url: string) => void; onRemove?: () => void; size?: number; spec: string; words: string[]; /* the crop frames offered after a picture is chosen */ shapes?: CropShape[] }) {
  const t = dc[lang].form;
  const [problem, setProblem] = useState<PicNote>(null);
  /* the chosen picture, waiting to be cropped */
  const [pending, setPending] = useState("");
  /* the cropper is open for a picture just chosen (it arrives as a dither scan), not for "Crop the picture" again */
  const [fresh, setFresh] = useState(false);
  /* the picture there was before he started cropping (the preview shows the cut one meanwhile) */
  const before = useRef<string | undefined>(undefined);

  /* reads the chosen file; what it gives back puts it in place once the dither scan has shown it arriving */
  const take = async (f: File) => {
    /* kept bigger than the result, so cropping closer stays sharp */
    const picked = await pickPicture(f, imageRules.picture, Math.max(1024, size), "image/png");
    setProblem(pickedNote(picked, imageRules.picture, lang));
    if (!("url" in picked)) return;
    const url = picked.url;
    /* a moving GIF or WebP is kept as it is: cropping would redraw it and stop it */
    if (!url.startsWith("data:image/png")) return () => onImage(url);
    return () => {
      before.current = current;
      setFresh(true);
      setPending(url);
    };
  };

  /* While he crops, the store preview already shows the cut picture; Cancel puts back what was there (or nothing) */
  const canGoBack = before.current !== undefined || !!onRemove;
  const goBack = () => (before.current !== undefined ? onImage(before.current) : onRemove?.());
  if (pending) return <div className="space-y-2"><PicNoteLine note={problem} /><ImageCropper lang={lang} scan={fresh} src={pending} shapes={shapes} out={size} onLive={onImage} onCancel={() => { setPending(""); /* the picture was not taken: its warning goes with it */ setProblem(null); if (canGoBack) goBack(); }} onDone={(url) => { setPending(""); onImage(url); }} /></div>;

  return (
    <div>
      <DitherPicture lang={lang} bare compact scanHere={false} fit="contain" accept={PICTURE_ACCEPT} value={current} label={words[0]} hint={t.uploadHint} onFile={take} />
      <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
        <svg viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9h16M9 4v16" /></svg>
        <span><b className="font-semibold text-fg">{t.sizeLabel}:</b> {spec}</span>
      </p>
      {current && (
        <button type="button" onClick={() => { before.current = current; setFresh(false); setPending(current); }} className="me-4 mt-2 text-xs font-semibold text-primary hover:underline">
          {lang === "ar" ? "قصّ الصورة" : "Crop the picture"}
        </button>
      )}
      {current && onRemove && (
        <button type="button" onClick={() => { setProblem(null); onRemove(); }} className="mt-2 text-xs font-semibold text-rose-600 hover:underline">
          {t.removeImage}
        </button>
      )}
      {problem && <div className="mt-2"><PicNoteLine note={problem} /></div>}
    </div>
  );
}

/** Icons for the perks: sample icons with their names, or his own picture. */
function IconChoice({ lang, value, image, onPick, onImage }: { lang: Lang; value: PerkIcon | "image"; image?: string; onPick: (i: PerkIcon) => void; onImage: (url: string) => void }) {
  const own = value === "image" && !!image;
  /* the ready icon it had before his picture: Cancel or Remove puts it back */
  const lastIcon = useRef<PerkIcon>(value === "image" ? "truck" : value);
  if (value !== "image") lastIcon.current = value;
  const t = dc[lang].form;
  const list: PerkIcon[] = ["truck", "shield", "returns", "gift", "clock", "chat"];
  return (
    <div className="min-w-0 flex-1 space-y-3">
      {!own && <div className="grid grid-cols-3 gap-2">
        {list.map((k) => {
          const on = value === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => onPick(k)}
              aria-pressed={on}
              className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-[11px] font-semibold transition ${on ? "border-ink bg-ink text-onink shadow-sm" : "border-fg/15 text-fg hover:border-primary/60 hover:bg-primary/5"}`}
            >
              {storeIcons[k]}
              {t.icons[k]}
            </button>
          );
        })}
      </div>}
      <UploadBox lang={lang} current={own ? image : undefined} onImage={onImage} onRemove={() => onPick(lastIcon.current)} size={256} spec={t.sizes.perk} words={t.ups.icon} />
    </div>
  );
}

/** The store logo: the logo from setup, the first letter, sample marks, or his own picture. */
function LogoChoice({ lang, draft, update }: { lang: Lang; draft: Draft; update: Update }) {
  const t = dc[lang];
  const logo = draft.config.identity.logo;
  const set = (patch: Partial<typeof logo>) => update((d) => ({ ...d, config: { ...d.config, identity: { ...d.config.identity, logo: { ...d.config.identity.logo, ...patch } } } }));
  /* no name yet: the same word the store shows in its place */
  const name = draft.identity.name.trim() || (lang === "ar" ? "متجرك" : "Your store");
  const setupLogo = loadSetup()?.logo ?? "";
  const pick = (on: boolean) => `${tile} ${on ? "border-primary bg-primary/10 ring-2 ring-primary/40" : "border-fg/15 hover:bg-soft"}`;
  /* the marks in the store's color, with white or dark on them (whichever reads), as the store shows them: white on a
     light color would barely show */
  const color = HEXISH.test(draft.identity.color) ? draft.identity.color : "#ae72ff";
  return (
    <div className="space-y-3" style={{ ["--sf-primary" as string]: color, ["--sf-on" as string]: onColor(color) }}>
      {/* the ready-made marks stay beside his own picture: he can switch between them, and back to his picture (its own tile) */}
      <div className="flex flex-wrap items-center gap-2">
        {logo.image && (
          <button type="button" onClick={() => set({ kind: "image" })} aria-pressed={logo.kind === "image"} title={t.identity.logoOwn} aria-label={t.identity.logoOwn} className={pick(logo.kind === "image")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo.image} alt="" className="h-8 w-8 rounded-lg object-contain ring-1 ring-black/15" />
          </button>
        )}
        {/* "my logo from setup" only when setup has one: without it, it is the first letter, the same as the next tile */}
        {setupLogo && (
          <button type="button" onClick={() => set({ kind: "auto" })} aria-pressed={logo.kind === "auto"} title={t.identity.logoAuto} aria-label={t.identity.logoAuto} className={pick(logo.kind === "auto")}>
            <LogoMark logo={resolveLogo({ ...logo, kind: "auto" }, setupLogo)} name={name} className="h-8 w-8 rounded-lg text-sm ring-1 ring-black/15" />
          </button>
        )}
        <button type="button" onClick={() => set({ kind: "letter" })} aria-pressed={logo.kind === "letter" || (logo.kind === "auto" && !setupLogo)} title={t.identity.logoLetter} aria-label={t.identity.logoLetter} className={pick(logo.kind === "letter" || (logo.kind === "auto" && !setupLogo))}>
          <LogoMark logo={{ ...logo, kind: "letter" }} name={name} className="h-8 w-8 rounded-lg text-sm ring-1 ring-black/15" />
        </button>
        {markKeys.map((k: MarkKey) => (
          <button key={k} type="button" onClick={() => set({ kind: "sample", sample: k })} aria-pressed={logo.kind === "sample" && logo.sample === k} aria-label={popT[lang].sampleMarks[k]} title={popT[lang].sampleMarks[k]} className={pick(logo.kind === "sample" && logo.sample === k)}>
            <span className="grid h-8 w-8 place-items-center rounded-lg ring-1 ring-black/15" style={{ background: "var(--sf-primary)", color: "var(--sf-on)" }}>
              <svg {...icon} className="h-4 w-4">{sampleMarks[k]}</svg>
            </span>
          </button>
        ))}
      </div>
      <UploadBox lang={lang} current={logo.kind === "image" ? logo.image : undefined} onImage={(image) => set({ kind: "image", image })} onRemove={() => set({ kind: "auto", image: "" })} /* twice the widest it shows (a 4:1 logo at the biggest size, 120: 480 px), so it stays sharp on sharp screens */ size={960} /* the whole logo first: a square cut of a wide one lost its letters */ shapes={["original", "square", "wide"]} spec={t.form.sizes.logo} words={t.form.ups.logo} />
    </div>
  );
}

const HEXISH = /^#[0-9a-f]{6}$/i;

/** The tab icon: upload a picture and see how the browser tab will look. */
function FaviconChoice({ lang, draft, update }: { lang: Lang; draft: Draft; update: Update }) {
  const t = dc[lang];
  const icon = draft.config.identity.favicon;
  const set = (favicon: string) => update((d) => ({ ...d, config: { ...d.config, identity: { ...d.config.identity, favicon } } }));
  /* how the tab looks comes first, so it stays in sight while the picture is cut below it (the cutter shows each move in it) */
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-xs text-muted">{t.identity.tabPreview}</p>
        <div className="flex w-56 max-w-full items-center gap-2 rounded-t-xl bg-soft px-3 py-2 text-xs">
          {icon ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={icon} alt="" className="h-4 w-4 shrink-0 object-contain" />
          ) : (
            <span className="h-4 w-4 shrink-0 rounded-sm bg-fg/20" />
          )}
          <span className="truncate font-medium">{draft.identity.name || "…"}</span>
        </div>
      </div>
      <UploadBox lang={lang} current={icon || undefined} onImage={set} onRemove={() => set("")} size={64} spec={t.form.sizes.favicon} words={t.form.ups.favicon} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Hero banner backgrounds: add, order, and set how they change       */
/* ------------------------------------------------------------------ */

type HeroSettings = Extract<SectionConfig, { type: "hero" }>["settings"];

/** Which products stand on the cards beside the cover's text (up to 3, in his order) */
/* `ids` undefined: never picked, so the cards show the first products. Picked and then all taken off: no cards. */
function HeroCards({ lang, ids, onChange }: { lang: Lang; ids?: number[]; onChange: (ids: number[] | undefined) => void }) {
  const w = popT[lang];
  const [products, setProducts] = useState<{ id: number; name: string; category: string }[]>([]);
  useEffect(() => setProducts(readProducts(true)), []);
  /* a picked product he hid or that is out of the list for now stays picked (the store skips it and shows the next one, up
     to 3: sections.tsx Hero), so it comes back when he shows it again; only the shown ones count toward the 3. When it
     comes back with 3 others picked, the store shows the first 3 in his order: the ones after them are marked as not shown. */
  const shownIds = (ids ?? []).filter((id) => products.some((p) => p.id === id));
  const on = shownIds.slice(0, 3);
  const extra = shownIds.slice(3);
  const all = ids ?? [];
  const toggle = (id: number) => onChange(shownIds.includes(id) ? all.filter((x) => x !== id) : on.length >= 3 ? all : [...all, id]);
  return (
    <Part lang={lang} label={w.cardsPick} hint={w.cardsHint} field="cards">
      {products.length === 0 ? (
        <div className="rounded-xl bg-soft px-4 py-4 text-sm text-muted">
          <p>{dc[lang].form.collectionNone}</p>
          <a href="/products" target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-primary hover:underline">{dc[lang].form.addProducts}</a>
        </div>
      ) : (
        <>
          <p className="mb-2 text-xs font-semibold text-primary">{on.length} / 3 {w.cardsPicked}</p>
          {ids && on.length === 0 && (
            <div className="mb-2 rounded-lg border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-xs text-muted">
              <p>{w.cardsNone}</p>
              <button type="button" onClick={() => onChange(undefined)} className="mt-1 font-semibold text-primary hover:underline">{w.cardsAuto}</button>
            </div>
          )}
          <ul className="max-h-64 divide-y divide-fg/10 overflow-y-auto rounded-xl border border-fg/10">
            {products.map((p) => {
              const order = on.indexOf(p.id);
              const over = extra.includes(p.id);
              const full = order < 0 && !over && on.length >= 3;
              return (
                <li key={p.id}>
                  <label className={`flex items-center gap-3 px-3 py-2.5 text-sm transition ${full ? "cursor-not-allowed opacity-45" : "cursor-pointer hover:bg-fg/[0.04]"}`}>
                    <input type="checkbox" checked={order >= 0 || over} disabled={full} onChange={() => toggle(p.id)} className="peer sr-only" />
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-control bg-card text-xs font-bold text-transparent transition peer-checked:border-ink peer-checked:bg-ink peer-checked:text-onink peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40">{order >= 0 ? order + 1 : over ? "–" : ""}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.name}</span>
                      {p.category && <span className="block truncate text-xs text-muted">{p.category}</span>}
                      {over && <span className="mt-0.5 block text-[11px] font-semibold leading-snug text-amber-800">{w.cardsExtra}</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Part>
  );
}

/* The words of the lists that fold item by item (reviews, promises, cover backgrounds, header links, bar messages, animated
   pictures): the name of a new one, and an example in each field */
const itemWords = {
  en: {
    newReview: "New review", reviewNamePh: "For example: Lina from Amman", reviewTextPh: "For example: Fast delivery and the quality is great",
    newPromise: "New promise", promise: "Promise", promisePh: "For example: Free returns",
    order: "Order", like: "For example:",
    newLink: "New link", linkTextPh: "For example: New arrivals",
    newMessage: "New message", messagePh: "For example: Free delivery on orders over 30 JOD",
    newSlide: "New picture", picture: "Picture", to: "To:", place: "Where it sits in the frame",
  },
  ar: {
    newReview: "رأي جديد", reviewNamePh: "مثال: لينا من عمّان", reviewTextPh: "مثال: توصيل سريع والجودة ممتازة",
    newPromise: "ميزة جديدة", promise: "الميزة", promisePh: "مثال: إرجاع مجاني",
    order: "الترتيب", like: "مثال:",
    newLink: "رابط جديد", linkTextPh: "مثال: وصلنا حديثًا",
    newMessage: "رسالة جديدة", messagePh: "مثال: توصيل مجاني للطلبات فوق 30 دينار",
    newSlide: "صورة جديدة", picture: "صورة", to: "إلى:", place: "مكانها في الإطار",
  },
};

/* The lists with a limit: their name beside the count and what is said when one is full (see LimitLine). In Arabic the noun after
   the number is plural from 3 to 10 ("8 روابط") and singular from 11 ("12 رأيًا"). */
const arCount = (n: number, plural: string, one: string) => `${n} ${n >= 3 && n <= 10 ? plural : one}`;
const enLimit = (counted: string, things: string): LimitText => ({ counted, full: (n) => `You can add up to ${n} ${things}` });
const arLimit = (counted: string, plural: string, one: string): LimitText => ({ counted, full: (n) => `يمكنك إضافة ${arCount(n, plural, one)} كحد أقصى` });
const limitWords: Record<Lang, Record<"messages" | "reviews" | "promises" | "items" | "links" | "pictures" | "backgrounds" | "banners" | "words" | "buttons" | "columns" | "tabs", LimitText>> = {
  en: {
    messages: enLimit("Messages", "messages"), reviews: enLimit("Reviews", "reviews"), promises: enLimit("Promises", "promises"), items: enLimit("Items", "items"),
    links: enLimit("Links", "links"), pictures: enLimit("Pictures", "pictures"), backgrounds: enLimit("Backgrounds", "backgrounds"), banners: enLimit("Banners", "banners"),
    words: enLimit("Words", "words"), buttons: enLimit("Buttons", "buttons"), columns: enLimit("Your columns", "columns of your own"), tabs: enLimit("More lists", "more lists"),
  },
  ar: {
    messages: arLimit("الرسائل", "رسائل", "رسالةً"), reviews: arLimit("الآراء", "آراء", "رأيًا"), promises: arLimit("الوعود", "وعود", "وعدًا"), items: arLimit("العناصر", "عناصر", "عنصرًا"),
    links: arLimit("الروابط", "روابط", "رابطًا"), pictures: arLimit("الصور", "صور", "صورةً"), backgrounds: arLimit("الخلفيات", "خلفيات", "خلفيةً"), banners: arLimit("البنرات", "بنرات", "بنرًا"),
    words: arLimit("الكلمات", "كلمات", "كلمةً"), buttons: arLimit("الأزرار", "أزرار", "زرًّا"), columns: arLimit("أعمدتك", "أعمدة خاصة بك", "عمودًا خاصًا بك"), tabs: arLimit("القوائم الإضافية", "قوائم إضافية", "قائمةً إضافية"),
  },
};
/* said when pictures were picked past a list's limit: the ones that did not fit were not added */
const picturesFullNote = (lang: Lang, n: number): PicNote => ({
  tone: "warn",
  text: lang === "ar" ? `يمكنك استخدام ${arCount(n, "صور", "صورةً")} كحد أقصى: لم تُضف الصور الزائدة.` : `You can use up to ${n} pictures: the extra ones were not added.`,
});
/* the cover's pictures run out before its backgrounds do: colors can still be added */
/* (one limit, said one way: up to 6 backgrounds, of which up to n pictures; designer notes: "4 pictures" beside "5/6") */
const coverPicsFull = { en: (n: number) => `Up to ${n} of the 6 backgrounds can be pictures, so the picture button is off. You can still add colors.`, ar: (n: number) => `يمكن أن تكون ${n} فقط من الخلفيات الست صورًا، لذلك زر الصور متوقف. ويمكنك إضافة ألوان.` };
/* moving one up or down its list, inside its card */
const orderBtn = "flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-fg/15 text-xs font-semibold transition hover:bg-soft disabled:opacity-30 disabled:hover:bg-transparent";

/* the one background a cover with none has (the store color): always the same object, so its card keeps its key */
/* a tall cover (most themes have one) shows far more of the picture than the usual low one */
const tallCoverSize = { en: "1600 × 1000 px (wider than tall). Phones show the middle, so keep the important part there.", ar: "1600 × 1000 بكسل (أعرض من طولها). يظهر وسطها على الهاتف، فاجعل الجزء المهم هناك." };
const NO_BG: HeroBg = { kind: "color", color: "", image: "" };

function HeroBackgrounds({ lang, id, settings, onChange }: { lang: Lang; id: string; settings: HeroSettings; onChange: (s: HeroSettings) => void }) {
  const t = dc[lang].form;
  const list: HeroBg[] = settings.backgrounds?.length ? settings.backgrounds : [NO_BG];
  const [bad, setBad] = useState<PicNote>(null);
  const set = (backgrounds: HeroBg[]) => onChange({ ...settings, backgrounds });
  /* each card keeps its own key, so the card that is open stays with its background when one is moved or removed */
  const { keyOf, carry } = useObjKeys<HeroBg>();
  /* the slide he changes is the one the preview shows */
  const edit = (i: number, patch: Partial<HeroBg>) => {
    set(list.map((b, j) => (j === i ? carry(b, { ...b, ...patch }) : b)));
    showSlide(id, i);
  };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const n = [...list];
    [n[i], n[j]] = [n[j], n[i]];
    set(n);
  };
  const photos = list.filter((b) => b.kind === "image").length;
  /* the picture just chosen is cropped in its own card; the cover shows each cut as he moves it */
  const [crop, setCrop] = useState<Cropping | null>(null);
  /* a video just added opens at once, ready for its link */
  const [newVideo, setNewVideo] = useState<number | null>(null);

  /* the cover as it is now: a picture is read for a moment, and what he changed meanwhile must stay (see SlidesForm) */
  const latest = useRef(settings);
  latest.current = settings;
  /* a picture so small it would look blurry on the cover waits for him to say he wants it anyway (designer notes: a 20 × 20
     picture was used at once) */
  const [held, setHeld] = useState<{ url: string; i: number } | null>(null);
  const pickPhoto = async (file: File | undefined, i: number) => {
    if (!file) return;
    const { url, note } = await readPicture(file, lang);
    setBad(note);
    setHeld(null);
    if (!url) return;
    if (note?.tone === "warn") return setHeld({ url, i });
    takePhoto(url, i);
  };
  const takePhoto = (url: string, i: number) => {
    const now = latest.current;
    const cur: HeroBg[] = now.backgrounds?.length ? now.backgrounds : [NO_BG];
    /* the first picture he adds takes the place of a lone plain color, or of the picture the theme came with: visitors would
       see that one first, and it is not his */
    if (i === cur.length && cur.length === 1 && ((cur[0].kind === "color" && !hasWords(cur[0].title) && !hasWords(cur[0].subtitle)) || (cur[0].kind === "image" && (!cur[0].image || cur[0].image.startsWith("/demo/"))))) {
      const was = cur[0];
      const next = { ...now, backgrounds: [carry(cur[0], { ...cur[0], kind: "image" as const, image: url, pos: undefined })] };
      latest.current = next;
      onChange(next);
      showSlide(id, 0);
      if (cuttable(url)) setCrop({ i: 0, src: url, before: { image: was.image, pos: was.pos } });
      return;
    }
    const old = cur[i];
    const backgrounds: HeroBg[] = old ? cur.map((b, j) => (j === i ? carry(b, { ...b, image: url, pos: undefined }) : b)) : [...cur, { kind: "image", color: "", image: url }];
    const next = { ...now, backgrounds };
    latest.current = next;
    onChange(next);
    showSlide(id, i);
    if (cuttable(url)) setCrop({ i, src: url, before: old ? { image: old.image, pos: old.pos } : null });
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">{t.backgroundsHint}</p>

      {/* each background folds up under its own title (or what it is: a picture, a color, the store color), with a look at it */}
      <ItemList>
        {list.map((b, i) => (
          /* touching a slide's card shows that slide in the preview */
          <div key={keyOf(b)} onClickCapture={() => showSlide(id, i)} onFocusCapture={() => showSlide(id, i)}>
          <ItemCard
            lang={lang}
            name={b.title?.[lang]?.trim() || `${b.kind === "image" ? t.bgPictureN : b.kind === "video" ? heroVideoT[lang].name : b.color ? t.bgColor : t.bgStoreColor} ${i + 1}`}
            empty={`${t.bgPictureN} ${i + 1}`}
            icon={
              <span
                aria-hidden
                className="h-7 w-11 shrink-0 rounded-md ring-1 ring-black/10"
                style={{ background: b.kind === "image" && b.image ? `center / cover url(${b.image})` : b.kind === "video" ? "rgb(31 4 51)" : b.color || `linear-gradient(120deg, ${draftColor}, color-mix(in srgb, ${draftColor} 62%, #dcc6ff))` }}
              >
                {b.kind === "video" && <svg viewBox="0 0 44 28" className="h-full w-full" aria-hidden><path d="M18 9l9 5-9 5z" fill="#fff" /></svg>}
              </span>
            }
            force={crop?.i === i || newVideo === i}
            onRemove={list.length > 1 ? () => set(list.filter((_, j) => j !== i)) : undefined}
            removeLabel={t.removeBg}
          >
            {list.length > 1 && (
              <Field label={itemWords[lang].order}>
                <div className="flex gap-2">
                  <button type="button" className={orderBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={dc[lang].actions.up} title={dc[lang].actions.up}>{ic.up}{dc[lang].actions.up}</button>
                  <button type="button" className={orderBtn} disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={dc[lang].actions.down} title={dc[lang].actions.down}>{ic.down}{dc[lang].actions.down}</button>
                </div>
              </Field>
            )}
            {b.kind === "video" ? (
              <Field label={heroVideoT[lang].link} error={(b.video ?? "").trim() && !videoOf(b.video) ? heroVideoT[lang].bad : undefined} hint={heroVideoT[lang].hint}>
                <input value={b.video ?? ""} onChange={(e) => edit(i, { video: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" dir="ltr" inputMode="url" maxLength={300} className={`${input} h-11`} />
              </Field>
            ) : b.kind === "color" ? (
              <Field label={t.bgColor}>
                <div className="space-y-2">
                  <FillPicker lang={lang} value={b.color} fallback={draftColor} onChange={(color) => edit(i, { color })} label={t.bgColor} list={bgSwatches} />
                  {b.color && (
                    <button type="button" onClick={() => edit(i, { color: "" })} className="text-sm font-semibold text-primary hover:underline">
                      {t.useStoreColor}
                    </button>
                  )}
                </div>
              </Field>
            ) : (
              <Field label={t.bgPicture}>
                {crop?.i === i ? (
                  <ImageCropper
                    lang={lang}
                    src={crop.src}
                    zoom={false}
                    /* the whole picture first: a theme's cover is often tall, and a wide cut of it lost most of the photo */
                    shapes={["original", "wide"]}
                    out={1600}
                    type="image/jpeg"
                    onLive={(image) => edit(i, { image })}
                    onCancel={() => {
                      setCrop(null);
                      if (crop.before) edit(i, crop.before);
                      else set(list.filter((_, j) => j !== i));
                    }}
                    onDone={(image) => {
                      setCrop(null);
                      edit(i, { image });
                    }}
                  />
                ) : (
                  <div className="space-y-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-primary/60 px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary/5 focus-within:ring-2 focus-within:ring-primary/40">
                      <input type="file" accept={PICTURE_ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void pickPhoto(f, i); }} />
                      {b.image ? ic.swap : ic.plus}
                      {t.ups.cover[b.image ? 1 : 0]}
                      {!b.image && <span className="text-xs font-normal text-muted">({(settings.height === "tall" ? tallCoverSize[lang] : t.sizes.banner).split(" (")[0]})</span>}
                    </label>
                    {b.image && <PictureMover lang={lang} image={b.image} value={b.pos} onChange={(pos) => edit(i, { pos })} fill ratio="16 / 7" radius="12px" />}
                  </div>
                )}
              </Field>
            )}
            {list.length > 1 && (
              <Part lang={lang} label={popT[lang].slideWords} hint={popT[lang].slideWordsHint}>
                <div className="space-y-3">
                  {(["title", "subtitle", "button"] as const).map((k) => {
                    const name = k === "title" ? popT[lang].slideTitle : k === "subtitle" ? popT[lang].slideText : popT[lang].slideButton;
                    return (
                      <Field key={k} label={name}>
                        {/* empty: the cover's main words show, so they are the example */}
                        <input value={b[k]?.[lang] ?? ""} onChange={(e) => edit(i, { [k]: { ...(b[k] ?? { en: "", ar: "" }), [lang]: e.target.value } })} placeholder={settings[k][lang] ? `${itemWords[lang].like} ${settings[k][lang]}` : undefined} aria-label={name} maxLength={k === "subtitle" ? 140 : 60} className={`${input} h-10`} />
                        <CharCount value={b[k]?.[lang] ?? ""} text={b[k]} max={k === "subtitle" ? 140 : 60} />
                        <RudeNote lang={lang} text={b[k]?.[lang]} />
                      </Field>
                    );
                  })}
                  <Leads lang={lang} label={popT[lang].slideLeads} value={b.link ?? ""} onChange={(link) => edit(i, { link })} warn={false} />
                  {/* where the words sit while this one shows (none: the cover's own spot) */}
                  <Field label={popT[lang].slidePos}>
                    <Seg value={b.textPos ?? "same"} cols={2} onChange={(v) => edit(i, { textPos: v === "same" ? undefined : v })} options={[{ key: "same", label: popT[lang].slidePosSame }, { key: "center", label: popT[lang].textPosCenter }, { key: "bottom-start", label: popT[lang].textPosBottomStart }, { key: "bottom-center", label: popT[lang].textPosBottomCenter }]} />
                  </Field>
                </div>
              </Part>
            )}
          </ItemCard>
          </div>
        ))}
      </ItemList>

      {/* up to 6 backgrounds, of which 4 pictures: a button that can't add more stays, switched off, and the line under says why */}
      <div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={list.length >= 6} onClick={() => { set([...list, { kind: "color", color: nextColor(list), image: "" }]); showSlide(id, list.length); }} className="flex items-center gap-2 rounded-xl border border-dashed border-primary/60 px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/5 disabled:cursor-not-allowed disabled:border-fg/20 disabled:text-muted disabled:hover:bg-transparent">
            {ic.plus}
            {t.addColor}
          </button>
          {/* a YouTube or Vimeo video behind the cover's words */}
          <button type="button" disabled={list.length >= 6} onClick={() => { set([...list, { kind: "video", color: "", image: "", video: "" }]); setNewVideo(list.length); showSlide(id, list.length); }} className="flex items-center gap-2 rounded-xl border border-dashed border-primary/60 px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/5 disabled:cursor-not-allowed disabled:border-fg/20 disabled:text-muted disabled:hover:bg-transparent">
            {ic.plus}
            {heroVideoT[lang].add}
          </button>
          {list.length < 6 && photos < 4 ? (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-primary/60 px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/5 focus-within:ring-2 focus-within:ring-primary/40">
              <input type="file" accept={PICTURE_ACCEPT} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void pickPhoto(f, list.length); }} />
              {ic.plus}
              {t.addPicture}
            </label>
          ) : (
            <button type="button" disabled className="flex cursor-not-allowed items-center gap-2 rounded-xl border border-dashed border-fg/20 px-4 py-2.5 text-sm font-semibold text-muted">
              {ic.plus}
              {t.addPicture}
            </button>
          )}
        </div>
        <LimitLine count={list.length} max={6} words={limitWords[lang].backgrounds} note={photos >= 4 ? coverPicsFull[lang](4) : undefined} />
      </div>
      <PicNoteLine note={bad} />
      {held && (
        <div className="-mt-2 flex flex-wrap gap-3 text-xs font-semibold">
          <button type="button" onClick={() => { takePhoto(held.url, held.i); setHeld(null); setBad(null); }} className="text-primary underline underline-offset-2 hover:no-underline">{lang === "ar" ? "استخدمها رغم ذلك" : "Use it anyway"}</button>
          <button type="button" onClick={() => { setHeld(null); setBad(null); }} className="text-muted underline underline-offset-2 hover:no-underline">{lang === "ar" ? "لا، سأختار صورة أخرى" : "No, I'll pick another"}</button>
        </div>
      )}
      <p className="flex items-start gap-1.5 text-xs text-muted">
        <svg viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9h16M9 4v16" /></svg>
        <span><b className="font-semibold text-fg">{t.sizeLabel}:</b> {settings.height === "tall" ? tallCoverSize[lang] : t.sizes.banner}</span>
      </p>
      <p className="text-xs text-muted">{t.picturesNote}</p>

      {list.length > 1 && (
        <div className="space-y-3 rounded-xl bg-soft/70 p-3">
          <Toggle on={settings.autoplay ?? true} onChange={(autoplay) => onChange({ ...settings, autoplay })} label={t.autoplay} />
          <Blocked when={!(settings.autoplay ?? true)} why={why(lang, `يعمل فقط عند تشغيل «${t.autoplay}».`, `Works only when “${t.autoplay}” is on.`)}>
            <Field label={t.every}>
              <SecondsPicker value={settings.seconds || 5} onChange={(n) => onChange({ ...settings, seconds: n })} unit={t.seconds} />
            </Field>
          </Blocked>
        </div>
      )}
    </div>
  );
}

const draftColor = "#ae72ff";
/* Dark second, so "Add color" after the Lavender slide gives a Dark one (before: orange then espresso, and the old dark teal before that).
   Forest #2e7d32 in place of the teal-green #1f7a4d (merchant colour choices, owner 16 Dec 2026) */
const bgSwatches = ["#ae72ff", "#1f0433", "#2e7d32", "#2f6fde", "#d9534f"];
/* a new color slide takes the first color of the list that no other slide has yet (an empty color is the store color) */
const nextColor = (list: HeroBg[]) => {
  const used = list.filter((b) => b.kind === "color").map((b) => (b.color || draftColor).toLowerCase());
  return bgSwatches.find((c) => !used.includes(c)) ?? bgSwatches[list.length % bgSwatches.length];
};

/** Which products the Product grid shows: all of them, the ones in categories he ticks, or the ones he picks (in his order) */
function GridProducts({ lang, s, onChange }: { lang: Lang; s: Extract<SectionConfig, { type: "products" }>; onChange: (s: SectionConfig) => void }) {
  const t = dc[lang].form;
  const set = (patch: Partial<typeof s.settings>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
  const source = s.settings.source ?? "all";
  const chosen = (s.settings.categories ?? []).filter((c) => c.trim());
  const ids = s.settings.productIds ?? [];
  /* the store's categories as they are now (renamed or deleted in another tab: read again) */
  const cats = useStoreCategories(lang);
  const [live, setLive] = useState(0);
  const idsKey = ids.join(",");
  useEffect(() => {
    const products = readProducts(true);
    setLive(ids.filter((id) => products.some((p) => p.id === id)).length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, idsKey]);
  /* one category, also when ticked while the designer was in the other language (his list's two names) */
  const catList = useCategoryList();
  const same = (a: string, b: string) => sameCategory(a, b, catList);
  /* a ticked category that no product has any more stays listed, so it can be unticked */
  const offered = [...cats, ...chosen.filter((c) => !cats.some((x) => same(x, c)))];
  const tick = (c: string) => set({ categories: chosen.some((x) => same(x, c)) ? chosen.filter((x) => !same(x, c)) : [...chosen, c] });
  const limit = s.settings.limit ?? 0;
  return (
    <Part lang={lang} label={t.gridSource}>
      <div className="space-y-3">
        <Seg value={source} cols={3} onChange={(v) => set({ source: v as "all" | "categories" | "picked" })} options={[{ key: "all", label: t.gridAll }, { key: "categories", label: t.gridCategories }, { key: "picked", label: t.gridPicked }]} />
        {source === "all" && <p className="text-xs text-muted">{t.gridAllHint}</p>}
        {source === "categories" && (
          <div>
            <p className="text-sm font-bold text-black">{t.gridCats}</p>
            <p className="mt-0.5 text-xs text-muted">{t.gridCatsHint}</p>
            {cats && offered.length === 0 ? (
              <div className="mt-3 rounded-xl bg-soft px-4 py-4 text-sm text-muted">
                <p>{t.gridCatsNone}</p>
                <a href="/products" target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-primary hover:underline">{t.addProducts}</a>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {offered.map((c) => {
                  const on = chosen.some((x) => same(x, c));
                  const gone = !cats.some((x) => same(x, c));
                  return (
                    <button key={c} type="button" aria-pressed={on} onClick={() => tick(c)} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${on ? "border-ink bg-ink text-onink" : "border-fg/15 hover:bg-soft"} ${gone ? "line-through opacity-70" : ""}`}>
                      <bdi>{designerCategoryName(c, lang)}</bdi>
                    </button>
                  );
                })}
              </div>
            )}
            {cats && offered.length > 0 && chosen.length === 0 && <p className="mt-2 text-xs text-muted">{t.gridCatsEmpty}</p>}
          </div>
        )}
        {source === "picked" && (
          <>
            <ProductChecklist lang={lang} ids={ids} onChange={(productIds) => set({ productIds })} hint={t.gridPickedHint} empty={t.gridPickedEmpty} title={t.gridPickTitle} />
            {limit > 0 && live > limit && <p className="text-xs font-semibold text-amber-700">{t.gridLimitNote(limit, live)}</p>}
          </>
        )}
      </div>
    </Part>
  );
}

/* «تبويبات» / "Tabs" of a Product grid: the block's own list gets a tab name, and each more list has its name and its products
   (picked the same way as the block's own, GridProducts) */
const tabsT = {
  en: { title: "Tabs (Optional)", hint: "Show more lists in this block, each behind its own tab (like “New” and “Best sellers”). Tabs show when two or more lists have a name; a list with an empty name has no tab.", first: "Tab name of the list above", name: "Tab name", newTab: "New list", add: "Add a list", remove: "Remove this list", products: "Its products" },
  ar: { title: "تبويبات (اختياري)", hint: "اعرض قوائم أخرى في هذا القسم، لكل قائمة تبويب خاص (مثل «الجديد» و«الأكثر مبيعًا»). تظهر التبويبات عندما يكون لقائمتين أو أكثر اسم؛ القائمة بلا اسم لا تبويب لها.", first: "اسم تبويب القائمة أعلاه", name: "اسم التبويب", newTab: "قائمة جديدة", add: "إضافة قائمة", remove: "حذف هذه القائمة", products: "منتجاتها" },
} as const;
function GridTabs({ lang, s, onChange }: { lang: Lang; s: Extract<SectionConfig, { type: "products" }>; onChange: (s: SectionConfig) => void }) {
  const w = tabsT[lang];
  const tabs = s.settings.tabs ?? [];
  const set = (patch: Partial<typeof s.settings>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
  const edit = (i: number, patch: Partial<ProductTab>) => set({ tabs: tabs.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const first = s.settings.tabName ?? { en: "", ar: "" };
  return (
    <Part lang={lang} label={w.title} hint={w.hint}>
      <div className="space-y-3.5">
        <Field label={w.first}>
          <input value={first[lang] ?? ""} onChange={(e) => set({ tabName: { ...first, [lang]: e.target.value } })} maxLength={30} aria-label={w.first} className={`${input} h-10`} />
          <CharCount value={first[lang] ?? ""} text={first} max={30} />
          <RudeNote lang={lang} text={first[lang]} />
        </Field>
        {tabs.length > 0 && (
          <ItemList>
            {tabs.map((x, i) => (
              <ItemCard key={x.key ?? i} lang={lang} name={x.label?.[lang]?.trim() || x.label?.[lang === "ar" ? "en" : "ar"]} empty={w.newTab} onRemove={() => set({ tabs: tabs.filter((_, j) => j !== i) })} removeLabel={w.remove}>
                <Field label={w.name}>
                  <input value={x.label?.[lang] ?? ""} onChange={(e) => edit(i, { label: { ...(x.label ?? { en: "", ar: "" }), [lang]: e.target.value } })} maxLength={30} aria-label={w.name} className={`${input} h-10`} />
                  <CharCount value={x.label?.[lang] ?? ""} text={x.label} max={30} />
                  <RudeNote lang={lang} text={x.label?.[lang]} />
                </Field>
                {/* the same choice as the block's own list: all, by category, or picked */}
                <GridProducts
                  lang={lang}
                  s={{ ...s, settings: { ...s.settings, source: x.source ?? "all", categories: x.categories, productIds: x.productIds } }}
                  onChange={(n) => {
                    const ns = (n as typeof s).settings;
                    edit(i, { source: ns.source, categories: ns.categories, productIds: ns.productIds });
                  }}
                />
              </ItemCard>
            ))}
          </ItemList>
        )}
        <AddLimited compact count={tabs.length} max={4} label={w.add} words={limitWords[lang].tabs} onAdd={() => set({ tabs: [...tabs, { key: newKey(), label: { en: "", ar: "" }, source: "all" }] })} />
      </div>
    </Part>
  );
}

/** The products of a section, picked from his own: a search box and a list to tick, numbered in the order he picks them.
    Used by Pinned products, Featured products and the Product grid. `hint`/`empty` replace the usual words under the title and when none is picked.
    The picked ones come first, in his order, with buttons to move them; a picked product that was deleted is named with a way to remove it. */
/* Where the products of Deals / Featured products come from, with a link to the Products page (a new tab, so the design he
   has not saved stays open here; the preview reloads the products when he comes back). Deals also says plainly when none of
   his products has a discount, since customers then don't see the block. */
const productsNote = {
  en: {
    discounts: "This block shows your products that have a discount. To add a discount, open the",
    featured: "To pin products, turn on “Feature this product” for them on the",
    page: "Products page",
    none: "None of your products has a discount yet, so customers don't see this block.",
  },
  ar: {
    discounts: "يعرض هذا القسم منتجاتك التي عليها خصم. لإضافة خصم، افتح",
    featured: "لتثبيت منتجات، فعّل «تثبيت المنتج» لها في",
    page: "صفحة المنتجات",
    none: "لا توجد منتجات عليها خصم بعد، فلن يظهر هذا القسم للعملاء.",
  },
};
/* «أي المنتجات» / "Which products" of Featured products (owner, decision #38, 17 Dec 2026: Featured and Pinned products are
   one block): the ones he pins on the Products page, with the link to it, or the ones he picks by hand (`children`: the list
   to pick from). A block saved before the choice: his picks when he picked any, else the pinned ones (featuredItems). */
const whichT = {
  en: { label: "Which products", pinned: "The ones you pin on the Products page", picked: "Pick by hand" },
  ar: { label: "أي المنتجات", pinned: "التي تثبّتها في صفحة المنتجات", picked: "تختارها بنفسك" },
} as const;
const featuredSource = (s: { source?: FeaturedSource; productIds?: number[] }): FeaturedSource => s.source ?? ((s.productIds?.length ?? 0) > 0 ? "picked" : "pinned");
function WhichProducts({ lang, value, onChange, children }: { lang: Lang; value: FeaturedSource; onChange: (v: FeaturedSource) => void; children: React.ReactNode }) {
  const w = whichT[lang];
  return (
    <div className="mb-4 space-y-3">
      <Field label={w.label}>
        <Seg value={value} onChange={onChange} options={[{ key: "pinned", label: w.pinned }, { key: "picked", label: w.picked }]} />
      </Field>
      {value === "pinned" ? <ProductsPageNote lang={lang} kind="featured" /> : children}
    </div>
  );
}
function ProductsPageNote({ lang, kind }: { lang: Lang; kind: "discounts" | "featured" }) {
  const w = productsNote[lang];
  const [onSale, setOnSale] = useState<number | null>(null);
  useEffect(() => {
    if (kind !== "discounts") return;
    const read = () => setOnSale(countDiscounted());
    read();
    window.addEventListener("storage", read);
    window.addEventListener("focus", read);
    return () => {
      window.removeEventListener("storage", read);
      window.removeEventListener("focus", read);
    };
  }, [kind]);
  return (
    <div className="mb-4 space-y-2">
      <p className="text-xs leading-relaxed text-muted">
        {w[kind]}{" "}
        <a href="/products" target="_blank" rel="noopener" className="font-semibold text-primary underline underline-offset-2 hover:no-underline">{w.page}</a>.
      </p>
      {kind === "discounts" && onSale === 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-800">{w.none}</p>
      )}
    </div>
  );
}

function ProductChecklist({ lang, ids, onChange, hint, empty, title, shows }: { lang: Lang; ids: number[]; onChange: (ids: number[]) => void; hint?: string; empty?: string; title?: string; /* how many the block shows (its number of products, and that setting's name): fewer than he picked is said */ shows?: { n: number; label: string } }) {
  const t = dc[lang].form;
  const a = dc[lang].actions;
  const [q, setQ] = useState("");
  const [products, setProducts] = useState<{ id: number; name: string; category: string }[] | null>(null);
  useEffect(() => setProducts(readProducts(true)), []);
  const list = products ?? [];
  const toggle = (id: number) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const live = ids.filter((id) => list.some((p) => p.id === id));
  const move = (id: number, d: -1 | 1) => {
    const i = live.indexOf(id), j = i + d;
    if (i < 0 || j < 0 || j >= live.length) return;
    const next = [...live];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
    setRows(layout(next));
  };
  /* the rows keep their places while he ticks: picked ones first, in their order, as the list stood when it opened (or after
     he moved one with the arrows). Re-sorting on every tick moved the row under the mouse, so the next click hit another. */
  const layout = (picked: number[]) => [...picked, ...list.filter((p) => !picked.includes(p.id)).map((p) => p.id)];
  const [rows, setRows] = useState<number[] | null>(null);
  useEffect(() => {
    if (products) setRows(layout(ids.filter((id) => products.some((p) => p.id === id))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products]);
  /* only once his products are read, so a slow first read never calls them deleted */
  const gone = products ? ids.length - live.length : 0;
  const match = (p: { name: string; category: string }) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()) || p.category.toLowerCase().includes(q.trim().toLowerCase());
  const shown = (rows ?? layout(live)).map((id) => list.find((p) => p.id === id)).filter((p): p is (typeof list)[number] => !!p).filter(match);
  const orderBtnXs = "grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-fg/15 text-muted transition hover:bg-soft hover:text-fg disabled:opacity-30 [&_svg]:h-3.5 [&_svg]:w-3.5";
  return (
      <div>
        <p className="text-sm font-bold text-black">{title ?? t.collection}</p>
        <p className="mt-0.5 text-xs text-muted">{hint ?? t.collectionHint}</p>
        {gone > 0 && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-800">
            <span>{t.pickedGone(gone)}</span>
            <button type="button" onClick={() => onChange(live)} className="shrink-0 underline underline-offset-2 hover:no-underline">{t.pickedGoneRemove}</button>
          </div>
        )}
        {!products ? null : list.length === 0 ? (
          <div className="mt-3 rounded-xl bg-soft px-4 py-4 text-sm text-muted">
            <p>{t.collectionNone}</p>
            <a href="/products" target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-primary hover:underline">{t.addProducts}</a>
          </div>
        ) : (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.collectionSearch} aria-label={t.collectionSearch} className={`${input} mt-3 h-10`} />
            <p className="mt-2 text-xs font-semibold text-primary">
              {live.length} {t.collectionPicked}
            </p>
            {/* fewer shown than picked: the last ones wait, said (designer notes: they disappeared without a word) */}
            {shows && shows.n < live.length && (
              <p role="status" className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">
                {lang === "ar" ? `يظهر أول ${shows.n} فقط من ${arCount(live.length, "منتجات", "منتجًا")} اخترتها. زِد «${shows.label}» لتظهر كلها.` : `Only the first ${shows.n} of the ${live.length} products you picked show. Raise “${shows.label}” to show them all.`}
              </p>
            )}
            {q.trim() && shown.length === 0 && <p className="mt-2 rounded-xl bg-soft px-3 py-3 text-xs text-muted">{lang === "ar" ? `لا توجد منتجات تطابق «${q.trim()}».` : `No products match “${q.trim()}”.`}</p>}
            <ul className={`mt-2 max-h-64 divide-y divide-fg/10 overflow-y-auto rounded-xl border border-fg/10 ${q.trim() && shown.length === 0 ? "hidden" : ""}`}>
              {shown.map((p) => {
                const order = live.indexOf(p.id);
                return (
                  <li key={p.id} className="flex items-center gap-1 pe-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2.5 text-sm transition hover:bg-fg/[0.04]">
                      <input type="checkbox" checked={order >= 0} onChange={() => toggle(p.id)} className="peer sr-only" />
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-control bg-card text-xs font-bold text-transparent transition peer-checked:border-ink peer-checked:bg-ink peer-checked:text-onink peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40">
                        {order >= 0 ? order + 1 : ""}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{p.name}</span>
                        {/* a product with no category says so («بلا تصنيف»), never «أخرى» */}
                        <span className="block truncate text-xs text-muted">{designerCategoryName(p.category, lang)}</span>
                      </span>
                    </label>
                    {order >= 0 && live.length > 1 && (
                      <>
                        <button type="button" className={orderBtnXs} disabled={order === 0} onClick={() => move(p.id, -1)} aria-label={`${a.up}: ${p.name}`} title={a.up}>{ic.up}</button>
                        <button type="button" className={orderBtnXs} disabled={order === live.length - 1} onClick={() => move(p.id, 1)} aria-label={`${a.down}: ${p.name}`} title={a.down}>{ic.down}</button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            {ids.length === 0 && <p className="mt-2 text-xs text-muted">{empty ?? t.collectionEmpty}</p>}
          </>
        )}
      </div>
  );
}

/* «عدد المنتجات في الصف»: the products a row of a product block holds on a computer and on a phone, and one sliding row or
   as many rows as they need. Shared by the product grid, the featured products, the deals and the pinned products. */
const rowsT = {
  ar: { edge: "حتى حافة الصفحة، مع عدّاد الصفحات", computer: "على الكمبيوتر", phone: "على الجوال", arrange: "طريقة العرض", slide: "صف واحد يتحرك", rows: "صفوف تحت بعضها", slideHint: "المنتجات الزائدة عن الصف تظهر بالسحب أو بالأسهم.", rowsHint: "كل المنتجات تظهر في صفوف تحت بعضها." },
  en: { edge: "Run to the page edge, with a page count", computer: "On a computer", phone: "On a phone", arrange: "How they sit", slide: "One sliding row", rows: "Rows under each other", slideHint: "Products that don't fit in the row show with a swipe or the arrows.", rowsHint: "Every product shows, in rows under each other." },
} as const;
function ProductRowsFields({ lang, value, base = 4, onChange }: { lang: Lang; value: ProductRows; /* the block's own number when he chose none */ base?: number; onChange: (patch: ProductRows) => void }) {
  const w = rowsT[lang];
  const pick = (on: boolean) => `h-10 flex-1 rounded-xl border text-sm font-semibold transition ${on ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`;
  const cols = value.columns ?? base;
  const phone = value.phoneColumns ?? 2;
  const arrange = value.arrange ?? "slide";
  return (
    <Part lang={lang} label={dc[lang].form.columns} preview={`${cols} · ${phone}`}>
      <div className="space-y-4">
        <Field label={w.computer}>
          <div className="flex gap-2">
            {([2, 3, 4, 5, 6] as const).map((n) => (
              <button key={n} type="button" onClick={() => onChange({ columns: n })} aria-pressed={cols === n} className={pick(cols === n)}>{n}</button>
            ))}
          </div>
        </Field>
        <Field label={w.phone}>
          <div className="flex gap-2">
            {([1, 2, 3] as const).map((n) => (
              <button key={n} type="button" onClick={() => onChange({ phoneColumns: n })} aria-pressed={phone === n} className={pick(phone === n)}>{n}</button>
            ))}
          </div>
        </Field>
        <Field label={w.arrange}>
          <Seg value={arrange} onChange={(a) => onChange({ arrange: a })} options={[{ key: "slide", label: w.slide }, { key: "rows", label: w.rows }]} />
          <p className="mt-2 text-xs leading-relaxed text-muted">{arrange === "rows" ? w.rowsHint : w.slideHint}</p>
        </Field>
        {/* the sliding row can run off the page's edge, with a page count instead of dots */}
        <Blocked when={arrange === "rows"} why={why(lang, `يعمل فقط مع «${w.slide}».`, `Works only with “${w.slide}”.`)}>
          <Toggle on={!!value.edge} onChange={(edge) => onChange({ edge })} label={w.edge} />
        </Blocked>
      </div>
    </Part>
  );
}

/* ------------------------------------------------------------------ */
/*  Pinned products: pick which products show, name it, set the count  */
/* ------------------------------------------------------------------ */

type CollectionEl = Extract<SectionConfig, { type: "collection" }>;

const besideT = {
  en: { title: "Picture beside the products", hint: "With no picture, the products take the whole width.", side: "Side of the picture" },
  ar: { title: "الصورة بجانب المنتجات", hint: "من دون صورة تأخذ المنتجات العرض كله.", side: "جهة الصورة" },
} as const;

function CollectionForm({ lang, s, onChange, text }: { lang: Lang; s: CollectionEl; onChange: (s: SectionConfig) => void; text: (v: { en: string; ar: string }, set: (b: { en: string; ar: string }) => void, label: string, area?: boolean, field?: string, more?: React.ReactNode) => React.ReactNode }) {
  const t = dc[lang].form;
  const [hadPhoto] = useState(!!s.settings.photo);
  const ids = s.settings.productIds ?? [];
  const set = (patch: Partial<CollectionEl["settings"]>) => onChange({ ...s, settings: { ...s.settings, ...patch } });

  return (
    <>
      {text(s.settings.title, (title) => set({ title }), dc[lang].form.title, false, "title", <TitleLookFields lang={lang} value={s.titleLook} onChange={(titleLook) => onChange({ ...s, titleLook })} />)}
      {/* a theme's picture beside the row, with its own words and button (settings.photo): shown while the block has one, or had
          one when this form opened, so taking it off can be turned back */}
      {(hadPhoto || !!s.settings.photo) && (
        <Part lang={lang} label={besideT[lang].title} hint={besideT[lang].hint} field="photo">
          <div className="space-y-3">
            <PhotoPicker lang={lang} value={s.settings.photo ?? ""} onChange={(photo) => set({ photo })} max={1600} />
            {([["photoTitle", dc[lang].form.title, 60], ["photoText", dc[lang].form.subtitle, 200], ["photoButton", t.button, 40]] as const).map(([k, label, max]) => (
              <Field key={k} label={label}>
                <input data-field={k} value={s.settings[k]?.[lang] ?? ""} onChange={(e) => set({ [k]: { en: "", ar: "", ...s.settings[k], [lang]: e.target.value } })} aria-label={label} maxLength={max} className={`${input} h-11`} />
                <CharCount value={s.settings[k]?.[lang] ?? ""} text={s.settings[k]} max={max} />
                <RudeNote lang={lang} text={s.settings[k]?.[lang]} />
              </Field>
            ))}
            <Leads lang={lang} label={popT[lang].buttonLeads} value={s.settings.photoLink ?? ""} onChange={(photoLink) => set({ photoLink })} warn={false} />
            <Field label={besideT[lang].side}>
              <Seg value={s.settings.photoSide ?? "start"} onChange={(photoSide) => set({ photoSide })} options={[{ key: "start", label: t.sideStart }, { key: "end", label: t.sideEnd }]} />
            </Field>
          </div>
        </Part>
      )}
      <Part lang={lang} label={popT[lang].viewAllLeads}>
        <LinkPicker lang={lang} value={s.settings.link ?? ""} onChange={(link) => set({ link })} label={popT[lang].viewAllLeads} none={popT[lang].viewAllEvery} />
      </Part>
      <Toggle on={!!s.settings.background} onChange={(on) => set(on ? { background: "#f5f4f6", color: "#1f0433" } : { background: "", color: "" })} label={popT[lang].bandOn} />
      <Blocked when={!s.settings.background} why={why(lang, `يعمل فقط عند تشغيل «${popT[lang].bandOn}».`, `Works only when “${popT[lang].bandOn}” is on.`)}>
        <div className="space-y-2">
          <FillPicker lang={lang} label={popT[lang].bandBg} value={s.settings.background ?? ""} fallback="#f2eee6" onChange={(background) => set({ background })} />
          {/* with no color chosen, the box shows the one the band really uses (white on a dark band), and warns when his
              color doesn't read on the band (the store then uses that automatic one) */}
          <ColorChip lang={lang} label={popT[lang].bandText} value={s.settings.color || undefined} auto={s.settings.background ? legibleOn(onColor(s.settings.background), s.settings.background, onColor(s.settings.background)) : undefined} on={s.settings.background || undefined} onChange={(color) => set({ color })} onReset={() => set({ color: "" })} />
        </div>
      </Blocked>
      <Part lang={lang} label={t.collectionLimit}>
        <div className="flex gap-2">
          {[2, 3, 4, 6, 8, 12].map((n) => (
            <button key={n} type="button" onClick={() => set({ count: n })} aria-pressed={s.settings.count === n} className={`h-10 flex-1 rounded-xl border text-sm font-semibold transition ${s.settings.count === n ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              {n}
            </button>
          ))}
        </div>
      </Part>
      <ProductRowsFields lang={lang} value={s.settings} base={s.settings.columns} onChange={(patch) => set(patch as Partial<CollectionEl["settings"]>)} />

      {/* «أي المنتجات», as in Featured products (decision #38): his picks (as this block always had), or the pinned ones */}
      <WhichProducts lang={lang} value={s.settings.source ?? "picked"} onChange={(source) => set({ source })}>
        <ProductChecklist lang={lang} ids={ids} onChange={(productIds) => set({ productIds })} shows={{ n: s.settings.count, label: t.collectionLimit }} />
      </WhichProducts>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Header and footer: rows that open their own small forms            */
/* ------------------------------------------------------------------ */

/* the buttons on the big picture and the banners (theme.buttonShape, theme.buttonColor) */
const buttonWords: Record<Lang, { title: string; hint: string; auto: string; round: string; soft: string; slight: string; square: string; color: string; spaced: string; reveal: string; thinTitles: string; cartFull: string }> = {
  en: { title: "Buttons", hint: "The buttons on the big picture and the banners.", auto: "Like the corners", round: "Round", soft: "Slightly rounded", slight: "Barely rounded", square: "Square", color: "Button color (white when not set)", spaced: "Thin, spaced capitals", reveal: "Titles and products fade in while scrolling", thinTitles: "Light titles (not bold)", cartFull: "Fill the whole screen" },
  ar: { title: "الأزرار", hint: "الأزرار على الصورة الكبيرة والبانرات.", auto: "مثل الزوايا", round: "دائرية", soft: "مستديرة قليلًا", slight: "شبه مربعة", square: "مربعة", color: "لون الأزرار (أبيض إن لم تختر)", spaced: "كلمات الأزرار بخط رفيع", reveal: "ظهور العناوين والمنتجات بهدوء أثناء التمرير", thinTitles: "عناوين رفيعة (غير عريضة)", cartFull: "ملء الشاشة كاملة" },
};
/* the section titles' slanted words (theme.titleSlant) */
const slantWords: Record<Lang, { label: string; none: string; last: string; all: string; hint: string }> = {
  en: { label: "Slanted words", none: "None", last: "The last word", all: "The whole title", hint: "Like “Featured Collections” with “Collections” slanted." },
  ar: { label: "كلمات مائلة", none: "بدون", last: "الكلمة الأخيرة", all: "العنوان كله", hint: "مثل «تشكيلات مختارة» وكلمة «مختارة» مائلة." },
};
type SubKey = "nameLogo" | "sidebarSettings" | "navigation" | "searchCart" | "headerLook" | "announcement" | "footerSettings";
/* The parts of the footer's screen */
type FootBlock = "layout" | "links" | "contact" | "social" | "licenses" | "look";
type SetCfg = (fn: (c: StorefrontConfig) => StorefrontConfig) => void;
/* The part of the store each screen changes, outlined in the preview while it is open (see spotSignal) */
const subSpot: Record<SubKey, string> = { nameLogo: "identity", sidebarSettings: "sidebar", navigation: "nav", searchCart: "search", headerLook: "header", announcement: "announcement", footerSettings: "footer" };
/* the footer's column each part of its screen fills (its layout and colors are the whole footer) */
const footSpot: Partial<Record<FootBlock, string>> = { links: "footer:pages", contact: "footer:contact", social: "footer:social", licenses: "footer:licenses" };
/** Points the preview at a part of the store while it is given (for places that are not a Part or a screen) */
function PointAt({ spot }: { spot: Spot | null }) {
  useSpotWhile(spot);
  return null;
}

/** A row that opens a form. The "‹" says it can be pressed. */
function RowLink({ icon: ico, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-start text-sm font-medium transition hover:bg-fg/[0.04]">
        <span className="text-muted">{ico}</span>
        <span className="flex-1">{label}</span>
        <span className="text-muted rtl:rotate-180">
          <svg {...icon} className="h-4 w-4"><path d="m9 6 6 6-6 6" /></svg>
        </span>
      </button>
    </li>
  );
}

function SubShell({ lang, title, spot, tag = true, onBack, children }: { lang: Lang; title: string; /* the part of the store it changes (see subSpot) */ spot?: string; /* the screen's name on the outline in the preview (off: the outline alone) */ tag?: boolean; onBack: () => void; children: React.ReactNode }) {
  const t = dc[lang];
  useSpotWhile(spot ? { key: spot, label: tag ? title : "" } : null);
  return (
    <div>
      <div className="flex items-center gap-3 border-b border-fg/10 px-4 py-3">
        <button type="button" onClick={onBack} aria-label={t.form.back} className={roundBtn}>{ic.back}</button>
        <div>
          <p className="text-xs text-muted">{t.sub.now}</p>
          <p className="text-sm font-bold text-black">{title}</p>
        </div>
      </div>
      {/* a thin line between every option, so the screen reads as a list; its parts point at their own places inside it */}
      <SpotScope.Provider value={spot ?? null}>
        <div className="divide-y divide-fg/10 px-4 py-2 [&>*]:py-4">{children}</div>
      </SpotScope.Provider>
    </div>
  );
}

const nameLogoIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="7.500" cy="12" r="3.500" /><path d="M14 10h7M14 14h5" /></svg>;
const navIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="18" height="5" rx="1.500" /><path d="M6.500 6.500h2M11 6.500h2M15.500 6.500h2M4 14h16M4 18h10" /></svg>;
const sectionsIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 5h10M4 10h16M4 14h16M4 19h10" /></svg>;
/* the design options' screen for the sections' titles (font, style, place, color, size) */
const sectionsWord = { ar: "الأقسام", en: "Sections" } as const;
const cardIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M5 13h14M8 16.500h5M8 19h3" /></svg>;
/* the design options' screen for the product card (what it shows, its look, its colors) */
const cardWord = { ar: "بطاقة المنتج", en: "Product card" } as const;
/** The screens of the design options that something outside can ask for */
export type OptionsScreen = "identity" | "cards";
const searchCartIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="8" cy="8" r="4.500" /><path d="M11.300 11.300 14 14M13 15h8l-1 6h-6zM15 15v-1a2 2 0 0 1 4 0v1" /></svg>;
const sidebarIcon = <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M5.500 8h1.500M5.500 11h1.500M5.500 14h1.500" /></svg>;

/** The sidebar (the button at the top that opens the store's side list): whether it shows, what it lists and his own links in it */
function SidebarSettingsForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const t = dc[lang];
  return (
    <>
      <div>
        <Toggle on={cfg.header.showMenu} onChange={(v) => setCfg((c) => ({ ...c, header: { ...c.header, showMenu: v } }))} label={t.header.showMenu} />
        {!cfg.header.showMenu && <Tip text={t.header.tipMenu} />}
      </div>
      <Blocked when={!cfg.header.showMenu} why={why(lang, `يعمل فقط عند تشغيل «${t.header.showMenu}».`, `Works only when “${t.header.showMenu}” is on.`)}>
        <DrawerItemsForm lang={lang} cfg={cfg} setCfg={setCfg} />
      </Blocked>
    </>
  );
}

/** Clicking a product's picture in the preview opens this: choose the part of the picture that stays visible. */
export function ProductPicturePanel({ lang, name, image, value, onChange, onBack, blocked, onBlocked }: { lang: Lang; name: string; image: string; value: PicFocus; onChange: (f: PicFocus) => void; onBack: () => void; blocked: boolean; onBlocked: () => void }) {
  const t = dc[lang];
  return (
    <SubShell lang={lang} title={name} onBack={onBack}>
      <p className="text-xs leading-relaxed text-muted">{t.luxe.picNote}</p>
      <FocusPicker image={image} value={value} onChange={onChange} disabled={blocked} onBlocked={onBlocked} labels={{ tall: t.options.imageKinds.portrait, square: t.options.imageKinds.square, wide: t.options.imageKinds.wide, center: t.luxe.picCenter , zoom: lang === "ar" ? "تكبير (قصّ أقرب)" : "Zoom (crop closer)" }} />
    </SubShell>
  );
}

/** Where the logo and name sit in the header, named by the side he sees (in Arabic the start is the right); the theme's
    own place until he picks one, and the header's buttons move to the free side. In Store identity and in the header's
    look (where he looks for it first): the same setting in both. */
function NamePlace({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const pt = popT[lang];
  const align = cfg.identity.align;
  return (
    <Part lang={lang} label={pt.namePlace}>
      <Seg value={align} onChange={(a) => setCfg((c) => ({ ...c, identity: { ...c.identity, align: a } }))} cols={3} options={[{ key: "start", label: lang === "ar" ? pt.placeRight : pt.placeLeft }, { key: "center", label: pt.placeCenter }, { key: "end", label: lang === "ar" ? pt.placeLeft : pt.placeRight }]} />
      {align !== "center" && <p className="mt-2 text-[11px] leading-relaxed text-muted">{pt.namePlaceOther}</p>}
    </Part>
  );
}

/** The store's identity, all in one screen: its name and how it shows at the top of the store (logo, font, color, size, the
    small line under it), the tab icon, the description the footer shows, and the store color. Always a screen of its own. */
function NameLogoForm({ lang, cfg, setCfg, draft, update }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; draft: Draft; update: Update }) {
  const t = dc[lang];
  const pt = popT[lang];
  const id = cfg.identity;
  const setId = (patch: Partial<StorefrontConfig["identity"]>) => setCfg((c) => ({ ...c, identity: { ...c.identity, ...patch } }));
  /* the store's own details (its name, description and color, kept with the store, not the design) */
  const setStore = (patch: Partial<Draft["identity"]>) => update((d) => ({ ...d, identity: { ...d.identity, ...patch } }));
  /* the description of the language the designer is in (a store in the other language only: its own, as the panels get its
     two descriptions swapped, translations.ts arabicView) */
  const descNow = (lang === "en" ? draft.identity.descriptionEn : draft.identity.description) ?? "";
  /* where the name sits: the header (the page's background), or in the pill style a pill of the text color; and the footer */
  const textNow = useContext(TextColorNow);
  const storeColor = useContext(StoreColorNow);
  const pageNow = useContext(PageLookNow);
  /* the header's own bar and words («ألوان رأس الصفحة»), as the store draws them (StorefrontTheme headGround / headInk): the
     name sits on that bar, and with no color of his own it takes the header's readable words color */
  const headGround = hex(cfg.header.background) || cfg.theme.background;
  const pageInk = legibleOn(cfg.theme.text, cfg.theme.background);
  const headInk = legibleOn(hex(cfg.header.text) || pageInk, headGround, pageInk);
  const nameOn = cfg.nav.style === "pill" ? (cfg.nav.links.length ? [textNow] : [headGround, textNow]) : [headGround];
  const nameLostInFooter = !!id.nameColor && !footerColors(cfg, storeColor).name;
  /* the name hidden beside the logo (with no logo it always shows), and whether the footer still shows it */
  const nameHidden = id.showLogo && id.showName === false;
  const footerName = cfg.footer.showLogo !== false;
  const nameOffWhy = why(lang, `يعمل فقط عند تشغيل «${pt.showName}».`, `Works only when “${pt.showName}” is on.`);
  const nameHardIn = [
    ...(id.nameColor && !nameOn.every((bg) => readsOn(id.nameColor!, bg)) ? [pt.placeHeader] : []),
    ...(nameLostInFooter ? [pt.placeFooter] : []),
  ];
  return (
    <>
      <StoreLanguagePicker lang={lang} cfg={cfg} setCfg={setCfg} />
      <label data-attn="name" className="block">
        <span className="mb-1.5 block text-sm font-semibold">{t.identity.name}</span>
        <input value={draft.identity.name} onChange={(e) => setStore({ name: e.target.value })} maxLength={40} className={`${input} h-11`} />
        <CharCount value={draft.identity.name} max={40} />
        <RudeNote lang={lang} text={draft.identity.name} />
        {visibleLength(draft.identity.name) < 2 && <span className="mt-1 block text-xs font-semibold text-rose-600">{t.identity.errName}</span>}
      </label>
      {/* his own choice: a theme put on later keeps it (themes.ts keptShowLogo) */}
      <Toggle on={id.showLogo} onChange={(v) => setId({ showLogo: v, showLogoByHim: true })} label={t.header.showLogo} />
      <Blocked when={!id.showLogo} why={why(lang, `يعمل فقط عند تشغيل «${t.header.showLogo}».`, `Works only when “${t.header.showLogo}” is on.`)}>
        {/* with no logo the name always shows (the store has to be named somewhere), so the switch says ON then */}
        <Toggle on={id.showName !== false || !id.showLogo} onChange={(v) => setId({ showName: v })} label={pt.showName} />
      </Blocked>
      <Blocked when={!id.showLogo} why={why(lang, `يعمل فقط عند تشغيل «${t.header.showLogo}».`, `Works only when “${t.header.showLogo}” is on.`)}>
        <Part lang={lang} label={t.identity.logo}>
          <LogoChoice lang={lang} draft={draft} update={update} />
        </Part>
        <Stepper lang={lang} label={pt.logoSize} value={id.logoSize ?? 40} auto={id.logoSize === undefined} min={LOGO_SIZES[0]} max={LOGO_SIZES[1]} onChange={(logoSize) => setId({ logoSize })} onReset={() => setId({ logoSize: undefined })} />
      </Blocked>
      <div data-attn="color">
        <Part lang={lang} label={t.identity.color}>
          <ColorPicker value={cfg.theme.primary || draft.identity.color} onChange={(color) => { setStore({ color }); if (cfg.theme.primary && HEXISH.test(color)) setCfg((c) => withMainColor(c, color)); }} label={t.identity.hex} bad={t.identity.hexBad} />
        </Part>
      </div>
      <NamePlace lang={lang} cfg={cfg} setCfg={setCfg} />
      {/* the name hidden in the header: its size there does nothing, and its font and color only reach the footer's name
          (when the footer shows it), so they go grey like the logo's settings or say so (designer notes) */}
      <Blocked when={nameHidden && !footerName} why={nameOffWhy}>
      {nameHidden && footerName && <p className="text-[11px] leading-relaxed text-muted">{lang === "ar" ? "الاسم مخفي في رأس الصفحة، فخطه ولونه يغيّران اسم المتجر في التذييل فقط." : "The name is hidden in the header, so its font and color change the store name in the footer only."}</p>}
      <Part lang={lang} label={pt.nameFont}>
        <FontGrid lang={lang} value={id.nameFont} onChange={(nameFont) => setId({ nameFont, /* the size he sees stays: a font of its own used to double an automatic size (20 to 40) */ nameSize: id.nameSize ?? (!!id.nameFont === !!nameFont ? undefined : id.nameFont ? 40 : 20) })} first={pt.nameFontSame} />
      </Part>
      <div>
        <ColorChip lang={lang} label={pt.nameColor} value={id.nameColor} auto={cfg.nav.style === "pill" ? undefined : headInk} onChange={(nameColor) => setId({ nameColor })} onReset={() => setId({ nameColor: undefined })} />
        {/* one warning that names every place the color is hard to read (the header, the footer, or both) */}
        <Bad show={nameHardIn.length > 0} text={pt.lowContrastIn(nameHardIn.join(lang === "ar" ? "، " : ", "))} />
      </div>
      </Blocked>
      <Blocked when={nameHidden} why={nameOffWhy}>
        <Stepper lang={lang} label={pt.nameSize} value={id.nameSize ?? (id.nameFont ? 40 : 20)} auto={id.nameSize === undefined} min={12} max={72} onChange={(nameSize) => setId({ nameSize })} onReset={() => setId({ nameSize: undefined })} />
        {/* the header's size changes only the header; the footer's name keeps its own size (owner's decision #45) */}
        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{lang === "ar" ? "يغيّر رأس الصفحة فقط. لاسم المتجر في التذييل حجمه الخاص في «أحجام نصوص التذييل»." : "Changes the header only. The store name in the footer has its own size in “Footer text sizes”."}</p>
      </Blocked>
      <Part lang={lang} label={pt.tagline} preview={id.tagline?.[lang]} spot="identity:tagline">
        <div className="space-y-4">
          {nameHidden && <p className="text-[11px] font-semibold leading-relaxed text-amber-800">{lang === "ar" ? "الاسم مخفي، فيظهر هذا السطر وحده بجانب الشعار. اتركه فارغًا ليختفي." : "The name is hidden, so this line shows alone beside the logo. Leave it empty to hide it."}</p>}
          <div>
            <label className="mb-1.5 block text-xs font-semibold">
              {pt.taglineWords}
              <input value={id.tagline?.[lang] ?? ""} onChange={(e) => setId({ tagline: { ...(id.tagline ?? { en: "", ar: "" }), [lang]: e.target.value } })} maxLength={TAGLINE_MAX} placeholder={pt.taglinePh} className={`${input} mt-1.5 h-11 font-normal`} />
            </label>
            <CharCount value={id.tagline?.[lang] ?? ""} text={id.tagline} max={TAGLINE_MAX} always />
            <RudeNote lang={lang} text={id.tagline?.[lang]} />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">{pt.taglineHint}</p>
          </div>
          <Part lang={lang} label={pt.taglineFont}>
            <FontGrid lang={lang} value={id.taglineFont} onChange={(taglineFont) => setId({ taglineFont })} first={pt.taglineFontDefault} firstFamily={TAGLINE_DEFAULT_FONT} />
          </Part>
          <ColorChip lang={lang} label={pt.taglineColor} value={id.taglineColor} auto={cfg.theme.accent || pageNow.primary} onChange={(taglineColor) => setId({ taglineColor })} onReset={() => setId({ taglineColor: undefined })} on={cfg.theme.background} />
        </div>
      </Part>
      {/* one box per language, like the small line under the name: the English designer writes the English description and
          the Arabic one the Arabic, so writing one never replaces the other (setup.ts SavedSetup descriptionEn) */}
      <Part lang={lang} label={t.identity.description} preview={descNow} spot="footer:about">
        <textarea value={descNow} onChange={(e) => setStore(lang === "en" ? { descriptionEn: e.target.value } : { description: e.target.value })} placeholder={t.identity.descriptionPh} rows={4} maxLength={200} className={`${input} resize-none py-3`} />
        <CharCount value={descNow} max={200} />
        <RudeNote lang={lang} text={descNow} />
      </Part>
      <Part lang={lang} label={t.identity.favicon} hint={t.identity.faviconHint}>
        <FaviconChoice lang={lang} draft={draft} update={update} />
      </Part>
    </>
  );
}

/* The words around the store's language (components/storeEnglish.ts) */
const englishT = {
  ar: {
    header: `يظهر زر اللغة في رأس الصفحة حين تكون «${STORE_LANGUAGE_WORDS.ar.label}» «${STORE_LANGUAGE_WORDS.ar.options.both}» في «هوية المتجر».`,
    footer: `يعمل فقط حين تكون «${STORE_LANGUAGE_WORDS.ar.label}» «${STORE_LANGUAGE_WORDS.ar.options.both}» في «هوية المتجر».`,
  },
  en: {
    header: `The language button shows in the header when the “${STORE_LANGUAGE_WORDS.en.label}” is “${STORE_LANGUAGE_WORDS.en.options.both}” in “Store identity”.`,
    footer: `Works only when the “${STORE_LANGUAGE_WORDS.en.label}” is “${STORE_LANGUAGE_WORDS.en.options.both}” in “Store identity”.`,
  },
} as const;

/** «لغة المتجر» / "Store language": Arabic, English, or both (components/storeEnglish.ts), the same drop-down as the setup's
    Store identity step and the same value (the design's header.storeLanguage). Only while Diwan's store_english switch is
    on; off there, it is not shown and the header's own language button switch is, as before. Choosing both tells him, for
    4 seconds he can't skip, that he writes every text in both languages himself (EnglishNotice). */
function StoreLanguagePicker({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const feature = usePublicSettings().store_english.on;
  const [notice, setNotice] = useState(false);
  if (!feature) return null;
  const value = designLanguage(cfg);
  const w = STORE_LANGUAGE_WORDS[lang];
  return (
    <div data-attn="english">
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">{w.label}</span>
        <select
          value={value}
          onChange={(e) => {
            const l = e.target.value as StoreLanguage;
            setCfg((c) => ({ ...c, header: headerWithLanguage(c.header, l) }));
            if (l === "both") setNotice(true);
          }}
          className={`${input} h-11`}
        >
          {STORE_LANGUAGES.map((l) => (
            <option key={l} value={l}>{w.options[l]}</option>
          ))}
        </select>
      </label>
      <p className="mt-1 text-[11px] leading-relaxed text-muted">{w.hint}</p>
      {notice && <EnglishNotice lang={lang} onClose={() => setNotice(false)} />}
    </div>
  );
}

/* The look of the small line under the store name when he has not picked a font for it */
const TAGLINE_DEFAULT_FONT = "var(--font-elegant-latin), Georgia, serif";

/** A choice of fonts, each shown writing the same sample: every font picker shows the store's one list of fonts
    (fontChoices: in English only the fonts that write English letters). The first choice ("", when `first` names it) is the
    usual one. text: a picker for the store's body text, so no title-only fonts. */
function FontGrid({ lang, value, onChange, first, firstFamily, text }: { lang: Lang; value?: HeroFont; onChange: (k: HeroFont | undefined) => void; first?: string; firstFamily?: string; text?: boolean }) {
  const t = dc[lang];
  const pp = popT[lang];
  const choices: { key: HeroFont; name: string; arOnly?: boolean }[] = [
    ...(first !== undefined ? [{ key: "" as HeroFont, name: first }] : []),
    /* with a first choice of its own (the small line's "Thin and slanted (default)"), that one is the default here: the store
       font's own "(default)" is left off, so only one is called default (designer notes) */
    ...fontChoices(lang, value, text).map((f) => ({ key: f.key, name: first !== undefined ? f.name[lang].replace(/\s*\((default|الافتراضي)\)/, "") : f.name[lang], arOnly: lang === "en" && !f.latin })),
  ];
  return (
    <div className="grid grid-cols-2 gap-2">
      {choices.map(({ key: k, name, arOnly }) => {
        const on = (value ?? "") === k;
        return (
          <button key={k || "same"} type="button" onClick={() => onChange(k || undefined)} aria-pressed={on} className={`rounded-xl border px-3 py-2.5 text-start transition ${on ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
            <span className="block text-base font-bold leading-snug [overflow-wrap:anywhere]" style={{ fontFamily: k === "" && firstFamily ? firstFamily : heroTitleFamily(k) }}>{t.options.fontSample}</span>
            <span className="mt-1 block text-[11px] font-semibold text-muted">{name}</span>
            {/* picked before (in Arabic): English text falls back to the usual font, so say it */}
            {arOnly && <span className="mt-0.5 block text-[11px] text-muted">{pp.fontArOnly}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* The words of the Search and cart screen */
const scT = {
  ar: {
    search: "البحث",
    cart: "السلة",
    searchLook: "البحث مفتوح دائمًا",
    barOn: "خانة البحث ظاهرة دائمًا في رأس الصفحة.",
    barOff: "تظهر أيقونة بحث، وتفتح الخانة عند الضغط عليها.",
    bar: "ظاهر دائمًا",
    icon: "أيقونة تفتح عند الضغط",
    suggest: "اقتراحات أثناء الكتابة",
    suggestOn: "أثناء كتابة العميل تظهر تحت خانة البحث حتى 5 منتجات مطابقة، مع «عرض كل النتائج». وتظهر النتائج كلها عند الضغط على Enter.",
    suggestOff: "تظهر النتائج كلها أثناء الكتابة، بلا قائمة تحت الخانة.",
    size: "عرض خانة البحث",
    sizeIcon: "عرض الخانة عندما تُفتح بالضغط على الأيقونة.",
    small: "صغير",
    medium: "متوسط",
    large: "كبير",
    place: "مكان شريط البحث",
    middle: "في الوسط",
    byMenu: "بجانب زر القائمة",
    byCart: "بجانب السلة",
    words: "نص خانة البحث",
    phone: "على الجوال يظهر البحث كأيقونة دائمًا لضيق المساحة.",
    cartLook: "شكل السلة",
    saved: "زر المفضلة",
    withTotal: "أيقونة ومبلغ السلة",
    iconAlone: "أيقونة فقط",
    pillCart: "زر دائري (شكل «لَمّة»)",
    language: "اللغة",
    langBtn: "زر تغيير اللغة",
    langOn: "يظهر زر في رأس الصفحة يبدّل المتجر بين العربية والإنجليزية للزائر، ويتذكّر اختياره في هذا المتجر.",
    langOff: "يظهر المتجر بلغة الزائر دون زر لتغييرها.",
    langWrite: "اكتب عناوينك ونصوصك باللغتين: النص المكتوب بلغة واحدة يظهر كما هو في اللغة الأخرى.",
  },
  en: {
    search: "Search",
    cart: "Cart",
    searchLook: "Search always open",
    barOn: "The search box always shows in the header.",
    barOff: "A search icon shows, and the box opens when it is pressed.",
    bar: "Always open",
    icon: "Icon that opens when pressed",
    suggest: "Suggestions while typing",
    suggestOn: "As customers type, up to 5 matching products show under the search box, with “See all results”. All the results show when they press Enter.",
    suggestOff: "All the results show as customers type, with no list under the box.",
    size: "Search width",
    sizeIcon: "How wide the field is when it opens from the icon.",
    small: "Small",
    medium: "Medium",
    large: "Large",
    place: "Search bar place",
    middle: "In the middle",
    byMenu: "Beside the menu button",
    byCart: "Beside the cart",
    words: "Search field text",
    phone: "On phones the search is always an icon, as there is little room.",
    cartLook: "Cart look",
    saved: "Favourites button",
    withTotal: "Icon and cart total",
    iconAlone: "Icon only",
    pillCart: "Round button (Lamma style)",
    language: "Language",
    langBtn: "Language switch button",
    langOn: "A button in the header switches the store between Arabic and English for the visitor, and remembers the choice for this store.",
    langOff: "The store shows in the visitor's language, with no button to change it.",
    langWrite: "Write your titles and texts in both languages: a text written in one language only shows as it is in the other.",
  },
} as const;

/** Search and cart: how the header's search and cart look, their size and where they sit, in one screen */
function SearchCartForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const w = scT[lang];
  const nav = cfg.nav;
  const setNav = (patch: Partial<StorefrontConfig["nav"]>) => setCfg((c) => ({ ...c, nav: { ...c.nav, ...patch } }));
  const centered = cfg.identity.align === "center";
  /* the search box open all the time, or an icon (with none chosen: open beside a name at the side in the sidebar-button header) */
  const bar = (nav.searchLook ?? (nav.style === "button" && !centered ? "bar" : "icon")) === "bar";
  const words = cfg.texts.search[lang] ?? "";
  const heading = "text-xs font-bold uppercase tracking-wide text-muted";
  const englishFeature = usePublicSettings().store_english.on;
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <h3 className={heading}>{w.search}</h3>
        {(
          /* on: the search box is open all the time; off: an icon that opens it when pressed */
          <div>
            <Toggle on={bar} onChange={(on) => setNav({ searchLook: on ? "bar" : "icon" })} label={w.searchLook} />
            <p className="mt-1 text-[11px] leading-relaxed text-muted">{bar ? w.barOn : w.barOff}</p>
          </div>
        )}
        {/* the width of the always-open bar, or of the field the icon opens */}
        {(
          <Part lang={lang} label={w.size} hint={bar ? undefined : w.sizeIcon}>
            <Seg value={nav.searchSize ?? "medium"} onChange={(searchSize) => setNav({ searchSize })} cols={3} options={[{ key: "small", label: w.small }, { key: "medium", label: w.medium }, { key: "large", label: w.large }]} />
          </Part>
        )}
        {/* the place is a choice only in the sidebar-button header (in the others it sits with the buttons) */}
        {(
          <Blocked when={!bar || nav.style !== "button"} why={!bar ? why(lang, `يعمل فقط عند تشغيل «${w.searchLook}».`, `Works only when “${w.searchLook}” is on.`) : why(lang, `لا يعمل مع روابط داخل رأس الصفحة («${dc[lang].rows.navigation}»): تبقى خانة البحث بجانب السلة.`, `Doesn't work with links in the header (“${dc[lang].rows.navigation}”): the search box stays beside the cart.`)}>
          <Part lang={lang} label={w.place}>
            <Seg value={nav.searchPlace ?? "middle"} onChange={(searchPlace) => setNav({ searchPlace })} options={[{ key: "middle", label: centered ? w.byMenu : w.middle }, { key: "cart", label: w.byCart }]} />
          </Part>
          </Blocked>
        )}
        {/* «اقتراحات أثناء الكتابة» (decision #25): on unless he turns it off */}
        <div>
          <Toggle on={nav.suggest !== false} onChange={(suggest) => setNav({ suggest })} label={w.suggest} />
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{nav.suggest !== false ? w.suggestOn : w.suggestOff}</p>
        </div>
        <Part lang={lang} label={w.words} preview={words || storeCopy[lang].search}>
          <input value={words} onChange={(e) => { const v = e.target.value; setCfg((c) => ({ ...c, texts: { ...c.texts, search: { ...c.texts.search, [lang]: v } } })); }} placeholder={storeCopy[lang].search} maxLength={60} className={`${input} h-11`} />
          <CharCount value={words} max={60} text={cfg.texts.search} />
          <RudeNote lang={lang} text={words} />
        </Part>
        <p className="text-[11px] leading-relaxed text-muted">{w.phone}</p>
      </div>
      <div className="space-y-3 border-t border-fg/10 pt-4">
        <h3 className={heading}>{w.cart}</h3>
        <Part lang={lang} label={w.cartLook}>
          {nav.style === "button" && <Seg value={nav.cartTotal === false ? "icon" : "total"} onChange={(v) => setNav({ cartTotal: v === "total" })} options={[{ key: "total", label: w.withTotal }, { key: "icon", label: w.iconAlone }]} />}
          {nav.style === "links" && <Seg value={nav.cartLook ?? "icon"} onChange={(cartLook) => setNav({ cartLook })} options={[{ key: "icon", label: popT[lang].cartIcon }, { key: "text", label: popT[lang].cartText }]} />}
          {nav.style === "pill" && <p className="text-xs text-muted">{w.pillCart}</p>}
        </Part>
        {/* the heart (or the word "Saved") beside the basket: only the links header has one, and only once there is a
            saved list for it to open (HAS_SAVED_LIST in storefront/config.ts); until then the switch is not shown */}
        {HAS_SAVED_LIST && <Blocked when={nav.style !== "links"} why={why(lang, `يعمل فقط مع «${dc[lang].luxe.navLinks}» (من «${dc[lang].luxe.navStyle}»).`, `Works only with “${dc[lang].luxe.navLinks}” (in “${dc[lang].luxe.navStyle}”).`)}>
          <Toggle on={nav.showSaved !== false} onChange={(showSaved) => setNav({ showSaved })} label={w.saved} />
        </Blocked>}
      </div>
      {/* the visitors' language button (header.showLanguage), in every header look; off unless he turns it on. With Diwan's
          store_english switch on it follows the store's language, in Store identity (StoreLanguagePicker): only said here */}
      <div className="space-y-3 border-t border-fg/10 pt-4">
        <h3 className={heading}>{w.language}</h3>
        {englishFeature ? (
          <p className="text-[11px] leading-relaxed text-muted">{englishT[lang].header}</p>
        ) : (
        <div>
          {/* Diwan's switch off: every store is in both languages and this is only the button. A store language chosen while
              it was on follows it (on: both; off: the one it had, Arabic for both), so turning Diwan's switch on again keeps
              what he sees now */}
          <Toggle on={cfg.header.showLanguage} onChange={(showLanguage) => setCfg((c) => ({ ...c, header: c.header.storeLanguage ? headerWithLanguage(c.header, showLanguage ? "both" : c.header.storeLanguage === "en" ? "en" : "ar") : { ...c.header, showLanguage } }))} label={w.langBtn} />
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{cfg.header.showLanguage ? w.langOn : w.langOff}</p>
          {cfg.header.showLanguage && <p className="mt-1 text-[11px] leading-relaxed text-muted">{w.langWrite}</p>}
        </div>
        )}
      </div>
    </div>
  );
}

/** Navigation design: how visitors move around the store from the top of the page (a sidebar button, links in the header or
    pill buttons), the header links themselves and their colors */
/* what a header link still needs before customers see it */
/* on a link customers do not see (it is not in the preview's header either): what it is missing, as a button that opens it */
const navMissing = {
  en: { both: "Hidden from customers: write its name and choose where it goes.", name: "Hidden from customers: write its name.", to: "Hidden from customers: choose where it goes." },
  ar: { both: "مخفي عن العملاء: اكتب اسمه واختر وجهته.", name: "مخفي عن العملاء: اكتب اسمه.", to: "مخفي عن العملاء: اختر وجهته." },
};
/* on a link to a part of the page that shows customers nothing (no products, reviews or pictures in it yet): the preview's
   header leaves it out too, though the preview still draws the part's dashed place */

/* «قائمة منسدلة» / "Dropdown menu" (owner, 16 Dec 2026; storefront/MegaMenu.tsx): a header link can open a panel of all the
   store's categories, or of links he picks. Shown while Diwan's mega_menu switch is on. */
const megaWords = {
  en: {
    type: "Link type", link: "Link", menu: "Dropdown menu", shows: "What it shows", all: "All categories", picked: "Links I pick",
    pictures: "Category pictures (the first product's picture)", counts: "Number of products", viewAll: "“View all” leads to",
    viewAllHint: "Nowhere chosen: all the products.", viewAllHintLinks: "Nowhere chosen: the dropdown has no “View all” link.", noCats: "Your products have no categories yet. Give your products categories and they show here by themselves.",
    catsHint: (n: number) => (n === 1 ? "1 category. New categories are added by themselves; untick one to leave it out." : `${n} categories. New categories are added by themselves; untick one to leave it out.`),
    childName: "Link name", childTo: "Where it goes", add: "+ Add a link", remove: "Remove this link", empty: "Hidden from customers: the dropdown has nothing in it yet.",
    look: "How it opens", lookPanel: "Wide panel", lookList: "Small list",
    linksHint: "Add links. To make a column with a heading, add links under a link: it becomes the heading.",
    headingName: "Heading", headingTo: "Where the heading goes", headingPlain: "Nowhere chosen: the heading shows as plain words.",
    subName: "Link name", addSub: "+ Add a link under it", ownPic: "Its picture (none: the category's or product's picture)",
    linkPictures: "Pictures beside the links", cards: "Big pictures", cardsHint: "Up to 3 pictures beside the links, each with your own words and link.",
    cardName: "Words under the picture", cardNoPic: "Hidden from customers until it has a picture.", addCard: "+ Add a picture", removeCard: "Remove this picture",
    gone: "Hidden from customers: where it goes is no longer in the store (a category, product or part of the page that was renamed, deleted or hidden). Choose where it goes again.",
    /* its "View all" leads to a block customers don't see (the store's one rule): what they get instead */
    viewAllUnseen: "Customers don't see this section (it is hidden or empty), so “View all” takes them to all the products instead.",
    viewAllUnseenLinks: "Customers don't see this section (it is hidden or empty), so the dropdown shows no “View all” link.",
  },
  ar: {
    type: "نوع الرابط", link: "رابط", menu: "قائمة منسدلة", shows: "ماذا تعرض", all: "كل التصنيفات", picked: "روابط أختارها",
    pictures: "صور التصنيفات (صورة أول منتج)", counts: "عدد المنتجات", viewAll: "زر «عرض الكل» يؤدي إلى",
    viewAllHint: "إن لم تختر وجهة: كل المنتجات.", viewAllHintLinks: "إن لم تختر وجهة: لا يظهر رابط «عرض الكل» في القائمة.", noCats: "لا توجد تصنيفات لمنتجاتك بعد. أضف تصنيفات لمنتجاتك وستظهر هنا تلقائيًا.",
    catsHint: (n: number) => (n === 1 ? "تصنيف واحد. تُضاف التصنيفات الجديدة تلقائيًا، وأزل العلامة عن تصنيف لإخفائه." : `${n} تصنيفات. تُضاف التصنيفات الجديدة تلقائيًا، وأزل العلامة عن تصنيف لإخفائه.`),
    childName: "اسم الرابط", childTo: "وجهته", add: "+ إضافة رابط", remove: "حذف هذا الرابط", empty: "مخفي عن العملاء: لا شيء في القائمة المنسدلة بعد.",
    look: "كيف تُفتح", lookPanel: "لوحة عريضة", lookList: "قائمة صغيرة",
    linksHint: "أضف روابط. لعمل عمود بعنوان، أضف روابط تحت رابط فيصير عنوانها.",
    headingName: "العنوان", headingTo: "وجهة العنوان", headingPlain: "لم تختر وجهة: يظهر العنوان كنص فقط.",
    subName: "اسم الرابط", addSub: "+ إضافة رابط تحته", ownPic: "صورته (إن لم تخترها: صورة التصنيف أو المنتج)",
    linkPictures: "صور بجانب الروابط", cards: "صور كبيرة", cardsHint: "حتى 3 صور بجانب الروابط، لكل صورة كلماتك ورابطك.",
    cardName: "الكلمات تحت الصورة", cardNoPic: "مخفية عن العملاء حتى تختار لها صورة.", addCard: "+ إضافة صورة", removeCard: "حذف هذه الصورة",
    gone: "مخفي عن العملاء: وجهته لم تعد في المتجر (تصنيف أو منتج أو جزء من الصفحة تغيّر اسمه أو حُذف أو أُخفي). اختر وجهته من جديد.",
    viewAllUnseen: "لا يرى العملاء هذا القسم (مخفي أو فارغ)، لذلك يأخذهم «عرض الكل» إلى كل المنتجات بدلًا منه.",
    viewAllUnseenLinks: "لا يرى العملاء هذا القسم (مخفي أو فارغ)، لذلك لا يظهر رابط «عرض الكل» في القائمة.",
  },
};

/** A header link's dropdown: a plain link or a dropdown, and what the dropdown shows */
const newMenuId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
function NavDropdownForm({ lang, link, onChange }: { lang: Lang; link: NavLink; onChange: (menu: NavMenu | undefined) => void }) {
  const w = megaWords[lang];
  /* the categories the dropdown lists: never the "Other" group, as on the store (menuCategories) */
  const cats = menuCategories(useStoreCategories(lang));
  const catList = useCategoryList();
  /* a link customers miss (to a block they don't see, words naming no category): said under it, as on the header's links */
  const linkUnseen = useLinkUnseen(lang);
  const m = link.menu;
  const kids = m?.links ?? [];
  const setKids = (links: NavMenuLink[]) => m && onChange({ ...m, links });
  const editKid = (j: number, patch: Partial<NavMenuLink>) => setKids(kids.map((x, n) => (n === j ? { ...x, ...patch } : x)));
  const moveKid = (j: number, d: -1 | 1) => {
    const to = j + d;
    if (to < 0 || to >= kids.length) return;
    const next = [...kids];
    [next[j], next[to]] = [next[to], next[j]];
    setKids(next);
  };
  const cards = m?.cards ?? [];
  const setCards = (list: NavMenuCard[]) => m && onChange({ ...m, cards: list });
  /* the categories he left out of "All categories" (matched like the store matches them) */
  const hidden = (c: string) => (m?.hide ?? []).some((h) => matchCategory(h, [c], catList));
  const x = (onClick: () => void, label: string) => (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-rose-50 hover:text-rose-600">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden className="h-4 w-4"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>
  );
  const name = (value: string, set: (v: string) => void, label: string, text?: object) => (
    <div className="min-w-0 flex-1">
      <input value={value} onChange={(e) => set(e.target.value)} placeholder={label} aria-label={label} maxLength={NAV_MENU_NAME_MAX} className={`${input} h-10 w-full`} />
      <CharCount value={value} max={NAV_MENU_NAME_MAX} text={text} />
      <RudeNote lang={lang} text={value} />
    </div>
  );
  return (
    <div className="space-y-3">
      <Field label={w.type}>
        <Seg value={m ? "menu" : "link"} onChange={(v) => onChange(v === "menu" ? { kind: "categories", pictures: true } : undefined)} options={[{ key: "link", label: w.link }, { key: "menu", label: w.menu }]} />
      </Field>
      {m && (
        <>
          <Field label={w.look}>
            <Seg value={m.look ?? "panel"} onChange={(look) => onChange({ ...m, look })} options={[{ key: "panel", label: w.lookPanel }, { key: "list", label: w.lookList }]} />
          </Field>
          <Field label={w.shows}>
            <div className="space-y-2.5">
              <Seg value={m.kind} onChange={(kind) => onChange({ ...m, kind })} options={[{ key: "categories", label: w.all }, { key: "links", label: w.picked }]} />
              {m.kind === "categories" ? (
                <>
                  <p className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed ${cats.length ? "bg-soft text-muted" : "bg-amber-50 text-amber-800"}`}>{cats.length ? w.catsHint(cats.length) : w.noCats}</p>
                  {/* which categories show (menu test #6): every one is ticked until he leaves it out; new ones show by themselves */}
                  {cats.length > 0 && (
                    <ul className="divide-y divide-fg/10 rounded-lg border border-fg/10">
                      {cats.map((c) => (
                        <li key={c}>
                          <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm">
                            <input type="checkbox" checked={!hidden(c)} onChange={(e) => onChange({ ...m, hide: e.target.checked ? (m.hide ?? []).filter((h) => !matchCategory(h, [c], catList)) : [...(m.hide ?? []), c] })} className="h-4 w-4 accent-[rgb(var(--primary))]" />
                            <span className={`min-w-0 truncate ${hidden(c) ? "text-muted line-through" : ""}`}>{c}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Toggle on={m.pictures !== false} onChange={(pictures) => onChange({ ...m, pictures })} label={w.pictures} />
                  <Toggle on={!!m.counts} onChange={(counts) => onChange({ ...m, counts })} label={w.counts} />
                </>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[11px] leading-relaxed text-muted">{w.linksHint}</p>
                  {kids.map((k, j) => {
                    const subs = k.links ?? [];
                    const setSubs = (list: NavMenuSubLink[]) => editKid(j, { links: list.length ? list : undefined });
                    return (
                      <div key={k.id} className="space-y-2 rounded-xl border border-fg/10 p-2.5">
                        <div className="flex items-start gap-2">
                          <StackArrows lang={lang} first={j === 0} last={j === kids.length - 1} onMove={(d) => moveKid(j, d)} />
                          {name(k.label[lang] ?? "", (v) => editKid(j, { label: { ...k.label, [lang]: v } }), subs.length ? w.headingName : w.childName, k.label)}
                          {x(() => setKids(kids.filter((_, n) => n !== j)), w.remove)}
                        </div>
                        <LinkPicker lang={lang} value={k.link} onChange={(to) => editKid(j, { link: to })} label={subs.length ? w.headingTo : w.childTo} labels={[k.label.en, k.label.ar]} />
                        {linkUnseen(k.link, [k.label.en, k.label.ar]) && <p className="text-[11px] font-semibold text-amber-700">{subs.length ? headingLinkUnseen[lang] : ownLinkUnseen[lang]}</p>}
                        {subs.length > 0 && !k.link.trim() && <p className="text-[11px] leading-relaxed text-muted">{w.headingPlain}</p>}
                        {/* his own picture for the link (shown while "Pictures" is on) */}
                        {m.pictures && (
                          <Field label={w.ownPic}>
                            <PhotoPicker lang={lang} value={k.image ?? ""} onChange={(image) => editKid(j, { image: image || undefined })} max={600} />
                          </Field>
                        )}
                        {/* the links under it: it becomes the heading of a column (menu test #1) */}
                        {subs.length > 0 && (
                          <ul className="space-y-2 border-s-2 border-fg/10 ps-3">
                            {subs.map((sub, n) => (
                              <li key={sub.id} className="space-y-1.5">
                                <div className="flex items-start gap-2">
                                  {name(sub.label[lang] ?? "", (v) => setSubs(subs.map((y, q) => (q === n ? { ...y, label: { ...y.label, [lang]: v } } : y))), w.subName, sub.label)}
                                  {x(() => setSubs(subs.filter((_, q) => q !== n)), w.remove)}
                                </div>
                                <LinkPicker lang={lang} value={sub.link} onChange={(to) => setSubs(subs.map((y, q) => (q === n ? { ...y, link: to } : y)))} label={w.childTo} labels={[sub.label.en, sub.label.ar]} />
                                {linkUnseen(sub.link, [sub.label.en, sub.label.ar]) && <p className="text-[11px] font-semibold text-amber-700">{ownLinkUnseen[lang]}</p>}
                              </li>
                            ))}
                          </ul>
                        )}
                        {subs.length < NAV_MENU_SUB_MAX && (
                          <button type="button" onClick={() => setSubs([...subs, { id: newMenuId("s"), label: { en: "", ar: "" }, link: "" }])} className="text-xs font-semibold text-primary hover:underline">{w.addSub}</button>
                        )}
                      </div>
                    );
                  })}
                  {kids.length < NAV_MENU_LINKS_MAX && (
                    <button type="button" onClick={() => setKids([...kids, { id: newMenuId("m"), label: { en: "", ar: "" }, link: "" }])} className="text-sm font-semibold text-primary hover:underline">{w.add}</button>
                  )}
                  <Toggle on={!!m.pictures} onChange={(pictures) => onChange({ ...m, pictures })} label={w.linkPictures} />
                </div>
              )}
            </div>
          </Field>
          {/* pictures beside the links, each with his own picture, words and link (menu test #2) */}
          <Field label={w.cards} hint={w.cardsHint}>
            <div className="space-y-2.5">
              {cards.map((k, j) => (
                <div key={k.id} className="space-y-2 rounded-xl border border-fg/10 p-2.5">
                  <div className="flex items-start gap-2">
                    {name(k.label[lang] ?? "", (v) => setCards(cards.map((y, q) => (q === j ? { ...y, label: { ...y.label, [lang]: v } } : y))), w.cardName, k.label)}
                    {x(() => setCards(cards.filter((_, q) => q !== j)), w.removeCard)}
                  </div>
                  <PhotoPicker lang={lang} value={k.image} onChange={(image) => setCards(cards.map((y, q) => (q === j ? { ...y, image } : y)))} max={900} />
                  {!k.image && <p className="text-[11px] font-semibold text-amber-700">{w.cardNoPic}</p>}
                  <LinkPicker lang={lang} value={k.link} onChange={(to) => setCards(cards.map((y, q) => (q === j ? { ...y, link: to } : y)))} label={w.childTo} labels={[k.label.en, k.label.ar]} />
                  {linkUnseen(k.link, [k.label.en, k.label.ar]) && <p className="text-[11px] font-semibold text-amber-700">{ownLinkUnseen[lang]}</p>}
                </div>
              ))}
              {cards.length < NAV_MENU_CARDS_MAX && <button type="button" onClick={() => setCards([...cards, { id: newMenuId("c"), image: "", label: { en: "", ar: "" }, link: "" }])} className="text-sm font-semibold text-primary hover:underline">{w.addCard}</button>}
            </div>
          </Field>
        </>
      )}
    </div>
  );
}

/** Whether a dropdown has something to show customers (the store's rule: StorefrontTheme navOwn, megaOf). `unseen`: a link
    customers miss, to a block they don't see (useLinkUnseen, the store's one rule), which fills nothing. */
const dropdownFilled = (m: NavMenu, cats: string[], lang: Lang, list: CategoryItem[] = [], unseen: (link: string, labels: (string | undefined)[]) => boolean = () => false) => {
  const named = (x: { label: { en: string; ar: string } }) => !!x.label[lang]?.trim();
  const goes = (x: { label: { en: string; ar: string }; link: string }) => !!x.link.trim() && !unseen(x.link, [x.label.en, x.label.ar]);
  if ((m.cards ?? []).some((k) => k.image && !unseen(k.link, [k.label.en, k.label.ar]))) return true;
  return m.kind === "categories"
    ? menuCategories(cats).some((c) => !(m.hide ?? []).some((h) => matchCategory(h, [c], list)))
    : (m.links ?? []).some((x) => named(x) && (x.links?.length ? x.links.some((k) => named(k) && goes(k)) : goes(x)));
};

function NavigationForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const lx = dc[lang].luxe;
  /* the language the boxes write (translations.ts TextLang): a link named after its page takes the title in it */
  const textLang = useTextLang(lang);
  /* a link customers miss: to a block they don't see, with words that name no category (the store's one rule) */
  const linkUnseen = useLinkUnseen(lang);
  /* dropdowns and links to categories (Diwan's mega_menu switch) */
  const megaOn = usePublicSettings().mega_menu.on;
  /* a dropdown's "View all" with nowhere of his own (or one customers don't see) leads where the store's does: a dropdown
     of categories to all the products (the store's Shop now target, HomeShopNow: the same one as StorefrontTheme megaOf),
     and with no such products part customers see, nowhere: then the dropdown has no "View all" at all */
  const shopNow = useContext(ShopNow);
  const viewAllNone = (m: NavMenu) => m.kind === "links" || !shopNow;
  const navCats = useStoreCategories(lang);
  const navList = useCategoryList();
  const navProducts = useStoreProducts();
  /* the store's languages: a link to a page with no title in one of them is hidden from its customers */
  const storeLangs = useStoreLangs();
  /* the header link whose trash was pressed: it asks before it goes */
  const [asking, setAsking] = useState<number | null>(null);
  /* a link just added opens by itself, the others stay closed under their names */
  const [added, setAdded] = useState<number | null>(null);
  /* a link just added: once its card has slid open, the cursor waits in its name */
  useEffect(() => {
    if (added === null) return;
    const t = setTimeout(() => (document.querySelector(`[data-nav-name="${added}"]`) as HTMLInputElement | null)?.focus(), 260);
    return () => clearTimeout(t);
  }, [added]);
  /* the note on a hidden link pressed: its card opens, with where it goes open too (or its name, when that is what is
     missing), and the cursor goes there; let go right after, so the next press opens it again */
  const [aim, setAim] = useState<{ i: number; to: boolean } | null>(null);
  useEffect(() => {
    if (!aim) return;
    const t = setTimeout(() => {
      const el = aim.to
        ? document.querySelector<HTMLElement>(`[data-nav-to="${aim.i}"] :is(button, select, input)`)
        : document.querySelector<HTMLElement>(`[data-nav-name="${aim.i}"]`);
      el?.focus();
      setAim(null);
    }, 260);
    return () => clearTimeout(t);
  }, [aim]);
  return (
    <>
      <Part lang={lang} label={lx.navStyle}>
        <Seg value={cfg.nav.style} onChange={(style) => setCfg((c) => ({ ...c, nav: { ...c.nav, style } }))} cols={3} options={[{ key: "button", label: lx.navButton }, { key: "links", label: lx.navLinks }, { key: "pill", label: popT[lang].navPill }]} />
      </Part>
      {/* a style that would show nothing says why, instead of seeming to do nothing (outside the fold, so it shows while closed) */}
      {cfg.nav.style === "button" && !cfg.header.showMenu && !cfg.nav.links.some((l) => (l.en.trim() || l.ar.trim()) && (l.to?.trim() || l.menu)) && <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">{popT[lang].navSidebarOff}</p>}
      {cfg.nav.style !== "button" && !cfg.nav.links.some((l) => (l.en.trim() || l.ar.trim()) && (l.to?.trim() || l.menu)) && <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">{popT[lang].navNoLinks}</p>}
      <div className="space-y-3.5">
          <p className="text-xs text-muted">{cfg.nav.style === "button" ? popT[lang].navBarHint : lx.navHint}</p>
          {/* each link folds up under its own words, in its own color */}
          <ItemList>
            {cfg.nav.links.map((l, i) => (
              <ItemCard
                key={i}
                lang={lang}
                name={l[lang]?.trim() || l[lang === "ar" ? "en" : "ar"]}
                empty={itemWords[lang].newLink}
                icon={<span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-fg/15" style={{ background: l.color || cfg.theme.text }} />}
                force={added === i || aim?.i === i}
                extra={cfg.nav.links.length > 1 ? <StackArrows lang={lang} first={i === 0} last={i === cfg.nav.links.length - 1} onMove={(d) => { setAdded(null); setCfg((c) => { const links = [...c.nav.links]; [links[i], links[i + d]] = [links[i + d], links[i]]; return { ...c, nav: { ...c.nav, links } }; }); }} /> : undefined}
                note={(() => {
                  /* customers only see a link with a name and somewhere to go: the card says so, open or closed */
                  const noName = !(l.en.trim() || l.ar.trim()), noTo = !l.menu && !l.to?.trim();
                  /* a link to a category the store no longer has (renamed or removed): it shows all the products */
                  const gone = categoryOfLink(l.to);
                  const goneProduct = productOfLink(l.to);
                  /* a part of the page this design no longer has (another theme was put on since) */
                  const to = l.to?.trim() ?? "";
                  const partGone = !!to && to !== "footer" && !isPhoneLink(to) && /^[\w-]{1,60}$/.test(to) && gone === null && goneProduct === null && !cfg.sections.some((x) => x.id === to);
                  if (!noName && !l.menu && ((gone !== null && !matchCategory(gone, navCats, navList)) || (goneProduct !== null && !navProducts.some((p) => p.id === goneProduct)) || partGone))
                    return (
                      <button type="button" onClick={() => setAim({ i, to: true })} className="flex w-full items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-rose-700 transition hover:bg-rose-100">
                        <span aria-hidden>⚠</span>
                        {megaWords[lang].gone}
                      </button>
                    );
                  /* a link to one of his pages that was deleted (red), is hidden or has no title in a language of the
                     store (amber): customers (in that language) don't see it (pages test #1, #11; pageLanguage.ts); the
                     same words as the picker, so it is seen with the card folded too */
                  const pageState = !noName && !l.menu ? pageLinkState(l.to, storeLangs) : null;
                  if (pageState === "gone")
                    return (
                      <button type="button" onClick={() => setAim({ i, to: true })} className="flex w-full items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-rose-700 transition hover:bg-rose-100">
                        <span aria-hidden>⚠</span>
                        {pageLinkNote(lang, pageState)}
                      </button>
                    );
                  if (pageState)
                    return (
                      <button type="button" onClick={() => setAim({ i, to: true })} className="flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-amber-800 transition hover:bg-amber-100">
                        <span aria-hidden>⚠</span>
                        {pageLinkNote(lang, pageState)}
                      </button>
                    );
                  /* a dropdown with nothing in it yet (no categories, or no finished link) */
                  if (!noName && l.menu && !dropdownFilled(l.menu, navCats, lang, navList, linkUnseen))
                    return (
                      <p className="flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-amber-800">
                        <span aria-hidden>⚠</span>
                        {megaWords[lang].empty}
                      </p>
                    );
                  /* everything set, but it leads to a part customers don't see (switched off or empty), and its words name
                     no category (one that does opens the category's page): nothing to fix on the link itself */
                  /* (a dropdown while Diwan's switch is on shows with what is in it; only its "View all" goes: said by that picker) */
                  if (!noName && !noTo && l.to && !(megaOn && l.menu) && linkUnseen(l.to, [l.en, l.ar]))
                    return (
                      <p className="flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-amber-800">
                        <span aria-hidden>⚠</span>
                        {ownLinkUnseen[lang]}
                      </p>
                    );
                  if (!noName && !noTo) return null;
                  return (
                    <button type="button" onClick={() => setAim({ i, to: noTo })} className="flex w-full items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-start text-[11px] font-semibold leading-relaxed text-amber-800 transition hover:bg-amber-100">
                      <span aria-hidden>⚠</span>
                      {navMissing[lang][noName ? (noTo ? "both" : "name") : "to"]}
                    </button>
                  );
                })()}
                /* it asks before it goes: while asking, the question takes the button's place */
                onRemove={asking === i ? undefined : () => setAsking(i)}
                removeLabel={lx.navRemove}
              >
                <Field label={lx.navLink}>
                  <input data-nav-name={i} value={l[lang] ?? ""} onChange={(e) => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, j) => (j === i ? { ...x, [lang]: e.target.value } : x)) } }))} placeholder={itemWords[lang].linkTextPh} aria-label={lx.navLink} maxLength={30} className={`${input} h-10`} />
                  <CharCount value={l[lang] ?? ""} text={l} max={30} />
                  <RudeNote lang={lang} text={l[lang]} />
                </Field>
                {/* a dropdown instead of a plain link (while Diwan's switch is on) */}
                {megaOn && <NavDropdownForm lang={lang} link={l} onChange={(menu) => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, j) => { if (j !== i) return x; const { menu: _was, ...rest } = x; void _was; return menu ? { ...rest, menu } : rest; }) } }))} />}
                <Part lang={lang} label={megaOn && l.menu ? megaWords[lang].viewAll : lx.navTarget} hint={megaOn && l.menu ? (viewAllNone(l.menu) ? megaWords[lang].viewAllHintLinks : megaWords[lang].viewAllHint) : undefined} force={added === i || (aim?.i === i && aim.to)}>
                  <div data-nav-to={i}>
                    <LinkPicker lang={lang} value={l.to ?? ""} onChange={(to) => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, j) => (j === i ? { ...x, to: to || undefined, /* he chose: the place it had before another theme is forgotten */ was: undefined, ...pageNames(x, to, lang, textLang) } : x)) } }))} label={megaOn && l.menu ? megaWords[lang].viewAll : lx.navTarget} {...(megaOn && l.menu ? { labels: [], hiddenSays: viewAllNone(l.menu) ? megaWords[lang].viewAllUnseenLinks : megaWords[lang].viewAllUnseen } : { labels: [l.en, l.ar] })} />
                    {!l.menu && <NameOpensCategory lang={lang} labels={[l.en, l.ar]} link={l.to} onLink={(to) => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, k) => (k === i ? { ...x, to } : x)) } }))} />}
                  </div>
                </Part>
                {/* a link can stand out in a color of its own, like a red "Sale" */}
                <ColorChip lang={lang} label={popT[lang].linkColor} value={l.color} onChange={(color) => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, j) => (j === i ? { ...x, color } : x)) } }))} onReset={() => setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.map((x, j) => (j === i ? { ...x, color: undefined } : x)) } }))} on={[cfg.nav.style === "pill" ? "#ffffff" : cfg.theme.background, ...(cfg.header.showMenu ? [cfg.theme.titleStyle === "pop" ? "#ffffff" : cfg.theme.background] : [])]} />
                {asking === i && <LinkAsk lang={lang} onYes={() => { setCfg((c) => ({ ...c, nav: { ...c.nav, links: c.nav.links.filter((_, j) => j !== i) }, /* the links he left out of the side menu stay the same links */ drawer: dropNavHidden(c.drawer, [i]) })); setAsking(null); }} onNo={() => setAsking(null)} />}
              </ItemCard>
            ))}
          </ItemList>
          <AddLimited compact count={cfg.nav.links.length} max={8} label={lx.navAdd} words={limitWords[lang].links} onAdd={() => { setAdded(cfg.nav.links.length); setCfg((c) => ({ ...c, nav: { ...c.nav, links: [...c.nav.links, { key: newKey(), en: "", ar: "" }] } })); }} />
      </div>
      {/* two looks of the menu that need another setting first: after the links, which he came for */}
      <Blocked
        when={cfg.nav.style !== "links" || cfg.identity.align !== "center"}
        why={why(lang, `يعمل فقط عندما تكون الروابط داخل رأس الصفحة («${lx.navLinks}») والاسم في المنتصف («${popT[lang].placeCenter}»).`, `Works only with the links in the header (“${lx.navLinks}”) and the name in the middle (“${popT[lang].placeCenter}”).`)}
        fix={{ label: why(lang, "اضبطهما الآن", "Set both now"), run: () => setCfg((c) => ({ ...c, nav: { ...c.nav, style: "links" }, identity: { ...c.identity, align: "center" } })) }}
      >
        <Part lang={lang} label={popT[lang].navPlace}>
          <Seg value={cfg.nav.place ?? "below"} onChange={(place) => setCfg((c) => ({ ...c, nav: { ...c.nav, place } }))} options={[{ key: "below", label: popT[lang].navBelow }, { key: "start", label: popT[lang].navStart }]} />
        </Part>
      </Blocked>
      <Blocked when={cfg.nav.style !== "pill"} why={why(lang, `يعمل فقط مع «${popT[lang].navPill}» (من «${lx.navStyle}»).`, `Works only with “${popT[lang].navPill}” (in “${lx.navStyle}”).`)} fix={{ label: why(lang, `اختر «${popT[lang].navPill}»`, `Use “${popT[lang].navPill}”`), run: () => setCfg((c) => ({ ...c, nav: { ...c.nav, style: "pill" } })) }}>
        <div className="space-y-3">
          <ColorChip lang={lang} label={popT[lang].navActive} value={cfg.nav.activeColor} auto="#ff8fb1" onChange={(activeColor) => setCfg((c) => ({ ...c, nav: { ...c.nav, activeColor } }))} onReset={() => setCfg((c) => ({ ...c, nav: { ...c.nav, activeColor: undefined } }))} />
          {/* the round basket button's color; "Automatic" is Bastah's brand colour (the store draws it in StorefrontTheme's pillCart) */}
          <ColorChip lang={lang} label={popT[lang].navCart} value={cfg.nav.cartColor} auto="#ae72ff" onChange={(cartColor) => setCfg((c) => ({ ...c, nav: { ...c.nav, cartColor } }))} onReset={() => setCfg((c) => ({ ...c, nav: { ...c.nav, cartColor: undefined } }))} />
        </div>
      </Blocked>
    </>
  );
}

/* a dropdown heading (links under it) whose link goes to a block customers don't see: the store shows it as plain words */
const headingLinkUnseen = { en: "Customers see this heading as plain words: the section it leads to is hidden or empty.", ar: "يرى العملاء هذا العنوان كنص فقط: القسم الذي يقود إليه مخفي أو فارغ." };
/* a message of the bar whose link goes to a block customers don't see: the store shows the message without its link */
const freeCodeNote = {
  en: `Customers see your free delivery amount in place of ${FREE_DELIVERY_AMOUNT}. While free delivery is off, they do not see this message.`,
  ar: `يرى عملاؤك مبلغ التوصيل المجاني مكان ${FREE_DELIVERY_AMOUNT}. وحين يكون التوصيل المجاني متوقفًا لا تظهر لهم هذه الرسالة.`,
} as const;

function AnnouncementForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const t = dc[lang].sub.announcement;
  const a = cfg.announcement;
  const set = (patch: Partial<StorefrontConfig["announcement"]>) => setCfg((c) => ({ ...c, announcement: { ...c.announcement, ...patch } }));
  const edit = (i: number, patch: Partial<StorefrontConfig["announcement"]["messages"][number]>) => set({ messages: a.messages.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const last = a.messages[a.messages.length - 1];
  /* a link customers miss (to a block they don't see, words naming no category: the store's one rule) */
  const linkUnseen = useLinkUnseen(lang);
  /* a message he has just added opens by itself, and once its card has slid open the cursor waits in its words (as a new header link) */
  const [added, setAdded] = useState<number | null>(null);
  useEffect(() => {
    if (added === null) return;
    const t = setTimeout(() => (document.querySelector(`[data-announce-text="${added}"]`) as HTMLInputElement | null)?.focus(), 260);
    return () => clearTimeout(t);
  }, [added]);
  /* a side link he has just added opens, and its words box takes the cursor */
  const [addedLink, setAddedLink] = useState<number | null>(null);
  useEffect(() => {
    if (addedLink === null) return;
    const t = setTimeout(() => (document.querySelector(`[data-bar-link="${addedLink}"]`) as HTMLInputElement | null)?.focus(), 260);
    return () => clearTimeout(t);
  }, [addedLink]);
  const seg = (on: boolean) => `h-10 flex-1 rounded-lg text-sm font-semibold transition ${on ? "bg-ink text-onink" : "text-muted hover:bg-fg/5"}`;
  type Msg = StorefrontConfig["announcement"]["messages"][number];
  /* the bar color and the text color: of one message (fading), or of the whole bar (scrolling) */
  const msgColors = (m: Msg, put: (patch: Partial<Msg>) => void) => (
    <>
      <Field label={t.color}>
        <FillPicker lang={lang} value={m.color} fallback="#ae72ff" onChange={(color) => put({ color })} label={t.color} />
      </Field>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold text-fg/80">{t.textColor}</p>
          {m.textColor && <button type="button" onClick={() => put({ textColor: "" })} className="text-xs font-semibold text-primary hover:underline">{t.auto}</button>}
        </div>
        <ColorPicker value={m.textColor || onColor(m.color)} onChange={(textColor) => put({ textColor })} label={t.textColor} bad={dc[lang].identity.hexBad} list={["#ffffff", "#1f0433", "#ffd166", "#dcc6ff", "#ffb4b4"]} />
        {/* the words' color follows the bar's until he picks one: said, so a bar color that turns the words dark is no surprise */}
        {!m.textColor && <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{lang === "ar" ? "يتغيّر وحده مع لون الشريط ليبقى سهل القراءة. اختر لونًا لتثبيته." : "It changes by itself with the bar color so it stays easy to read. Pick a color to keep it."}</p>}
        <Bad show={!!m.textColor && !readsOn(m.textColor, m.color)} text={popT[lang].lowContrast} />
      </div>
    </>
  );
  return (
    <>
      <Toggle on={a.show} onChange={(show) => set({ show })} label={t.show} />
      <Blocked when={!a.show} why={why(lang, `يعمل فقط عند تشغيل «${t.show}».`, `Works only when “${t.show}” is on.`)}>
      <div className="space-y-4">

      <Part lang={lang} label={t.motion}>
        <div className="flex gap-1 rounded-xl border border-fg/15 bg-card p-1">
          <button type="button" aria-pressed={a.motion === "fade"} onClick={() => set({ motion: "fade" })} className={seg(a.motion === "fade")}>{t.fade}</button>
          <button type="button" aria-pressed={a.motion === "ticker"} onClick={() => set({ motion: "ticker", messages: a.messages.map((m) => ({ ...m, color: a.messages[0].color, textColor: a.messages[0].textColor })) })} className={seg(a.motion === "ticker")}>{t.ticker}</button>
        </div>
        <p className="mt-1.5 text-xs text-muted">{a.motion === "ticker" ? t.tickerHint : t.fadeHint}</p>
      </Part>

      <Blocked when={a.motion !== "fade" || a.messages.length < 2} why={a.motion !== "fade" ? why(lang, `يعمل فقط مع «${t.fade}» (من «${t.motion}»).`, `Works only with “${t.fade}” (in “${t.motion}”).`) : why(lang, "يعمل فقط مع رسالتين أو أكثر.", "Works only with two messages or more.")}>
        <Part lang={lang} label={t.every}>
          <SecondsPicker value={a.seconds} onChange={(seconds) => set({ seconds })} unit={t.sec} presets={[3, 4, 6, 8]} />
        </Part>
      </Blocked>
      <Blocked when={a.motion !== "fade" || a.messages.length < 2} why={a.motion !== "fade" ? why(lang, `يعمل فقط مع «${t.fade}» (من «${t.motion}»).`, `Works only with “${t.fade}” (in “${t.motion}”).`) : why(lang, "يعمل فقط مع رسالتين أو أكثر.", "Works only with two messages or more.")}>
        <div>
          <Toggle on={!!a.arrows} onChange={(arrows) => set({ arrows })} label={t.arrows} />
          <p className="mt-1.5 text-xs text-muted">{t.arrowsHint}</p>
        </div>
      </Blocked>

      {/* a scrolling bar: its speed, and one pair of colors for the whole bar (kept on every message, so fading keeps them too) */}
      <Blocked when={a.motion !== "ticker"} why={why(lang, `يعمل فقط مع «${t.ticker}» (من «${t.motion}»).`, `Works only with “${t.ticker}” (in “${t.motion}”).`)}>
        <div className="space-y-4">
          <Part lang={lang} label={t.speed}>
            <Seg lang={lang} value={a.speed ?? "normal"} onChange={(speed) => set({ speed })} cols={3} options={[{ key: "slow", label: t.slow }, { key: "normal", label: t.normal }, { key: "fast", label: t.fast }]} />
          </Part>
          <Part lang={lang} label={t.barColors}>
            <p className="mb-3 text-xs text-muted">{t.barColorsHint}</p>
            {msgColors(a.messages[0], (patch) => set({ messages: a.messages.map((m) => ({ ...m, ...patch })) }))}
          </Part>
        </div>
      </Blocked>

      {/* each message folds up under its own words, with its color beside them */}
      <ItemList>
        {a.messages.map((m, i) => (
          <ItemCard
            key={i}
            lang={lang}
            name={m.text[lang]?.trim() || m.text[lang === "ar" ? "en" : "ar"]}
            /* a theme's free delivery message holds a code in place of the amount */
            note={`${m.text.en}${m.text.ar}`.includes(FREE_DELIVERY_AMOUNT) ? <p className="rounded-lg bg-soft px-2.5 py-1.5 text-[11px] leading-relaxed text-muted">{freeCodeNote[lang]}</p> : undefined}
            empty={itemWords[lang].newMessage}
            icon={<span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-fg/15" style={{ background: m.color }} />}
            force={added === i}
            onRemove={a.messages.length > 1 ? () => set({ messages: a.messages.filter((_, j) => j !== i) }) : undefined}
            removeLabel={t.remove}
          >
            <Field label={t.textLabel}>
              <input data-announce-text={i} value={m.text[lang]} onChange={(e) => edit(i, { text: { ...m.text, [lang]: e.target.value } })} aria-label={t.textLabel} placeholder={itemWords[lang].messagePh} maxLength={ANNOUNCE_TEXT_MAX} className={`${input} h-11`} />
              <CharCount value={m.text[lang]} text={m.text} max={ANNOUNCE_TEXT_MAX} always />
              <RudeNote lang={lang} text={m.text[lang]} />
            </Field>
            {/* a few words in bold before the message (this language only; the other one keeps its own) */}
            <Field label={t.lead} hint={t.leadHint}>
              <input value={m.lead?.[lang] ?? ""} onChange={(e) => edit(i, { lead: { en: m.lead?.en ?? "", ar: m.lead?.ar ?? "", [lang]: e.target.value } })} aria-label={t.lead} maxLength={ANNOUNCE_LEAD_MAX} className={`${input} h-11 font-bold`} />
              <CharCount value={m.lead?.[lang] ?? ""} text={m.lead} max={ANNOUNCE_LEAD_MAX} />
              <RudeNote lang={lang} text={m.lead?.[lang] ?? ""} />
            </Field>
            <Blocked when={a.motion === "ticker"} why={why(lang, `لا يعمل مع «${t.ticker}» (من «${t.motion}»).`, `Doesn't work with “${t.ticker}” (in “${t.motion}”).`)}>
              <div className="space-y-3">{msgColors(m, (patch) => edit(i, patch))}</div>
            </Blocked>
          </ItemCard>
        ))}
      </ItemList>

      <AddLimited
        count={a.messages.length}
        max={ANNOUNCE_MESSAGES_MAX}
        label={t.add}
        words={limitWords[lang].messages}
        onAdd={() => { setAdded(a.messages.length); set({ messages: [...a.messages, { text: { en: "", ar: "" }, link: "", color: last.color, textColor: last.textColor }] }); }}
      />

      {/* the bar's side parts: short links at its start and his social accounts at its end (a computer only) */}
      <Part lang={lang} label={t.sideLinks}>
        <p className="mb-3 text-xs text-muted">{t.sideLinksHint}</p>
        <ItemList>
          {(a.links ?? []).map((l, k) => (
            <ItemCard key={k} lang={lang} name={l.text[lang]?.trim()} empty={dc[lang].sub.announcement.sideLinkText} force={addedLink === k} onRemove={() => set({ links: (a.links ?? []).filter((_, j) => j !== k) })} removeLabel={t.removeSideLink}>
              <Field label={t.sideLinkText}>
                <input data-bar-link={k} value={l.text[lang] ?? ""} onChange={(e) => set({ links: (a.links ?? []).map((x, j) => (j === k ? { ...x, text: { ...x.text, [lang]: e.target.value } } : x)) })} aria-label={t.sideLinkText} maxLength={BAR_LINK_MAX} className={`${input} h-11`} />
                <CharCount value={l.text[lang] ?? ""} text={l.text} max={BAR_LINK_MAX} />
                <RudeNote lang={lang} text={l.text[lang] ?? ""} />
              </Field>
              <Field label={t.linkLabel}>
                <LinkPicker lang={lang} value={l.link} onChange={(link) => set({ links: (a.links ?? []).map((x, j) => (j === k ? { ...x, link } : x)) })} label={t.linkLabel} labels={[l.text.en, l.text.ar]} />
                {linkUnseen(l.link, [l.text.en, l.text.ar]) && <p className="mt-1.5 text-[11px] font-semibold text-amber-700">{ownLinkUnseen[lang]}</p>}
              </Field>
            </ItemCard>
          ))}
        </ItemList>
        <AddLimited count={(a.links ?? []).length} max={BAR_LINKS_MAX} label={t.addSideLink} words={limitWords[lang].links} onAdd={() => { setAddedLink((a.links ?? []).length); set({ links: [...(a.links ?? []), { text: { en: "", ar: "" }, link: "" }] }); }} />
      </Part>
      <div>
        <Toggle on={!!a.social} onChange={(social) => set({ social })} label={t.social} />
        <p className="mt-1.5 text-xs text-muted">{Object.values(cfg.footer.social).some((v) => v?.trim()) ? t.socialHint : t.socialNone}</p>
      </div>
      </div>
      </Blocked>
    </>
  );
}

/* The footer's columns are drawn only when their own switch (columns[].visible) is on and, for the links, contact and social ones,
   the footer's older switch too. Every switch here shows that real state, and turning one on turns both on. */
type FooterCfg = StorefrontConfig["footer"];
type Tabs = NonNullable<FooterCfg["tabs"]>;
const colFlag = { pages: "showLinks", contact: "showContact", social: "showSocial" } as const;
const hasFlag = (k: FooterColumn["kind"]): k is keyof typeof colFlag => k in colFlag;
function colOn(f: FooterCfg, col: FooterColumn) {
  if (col.visible === false) return false;
  return hasFlag(col.kind) ? f[colFlag[col.kind]] : true;
}
/* a column of his own details (his pages, about, contact, social: isHisColumn) turned on or off here is his own choice: a theme
   put on later keeps it (themes.ts mergeFooter) */
function colTurn(f: FooterCfg, id: string, v: boolean): FooterCfg {
  const columns = footerColumns(f).map((x) => (x.id === id ? { ...x, visible: v, ...(isHisColumn(x.kind) ? { byHim: true } : {}) } : x));
  const kind = columns.find((x) => x.id === id)?.kind;
  return kind && hasFlag(kind) ? { ...f, columns, [colFlag[kind]]: v } : { ...f, columns };
}
const colOf = (f: FooterCfg, kind: FooterColumn["kind"]) => footerColumns(f).find((x) => x.kind === kind) as FooterColumn;
const hasLicense = (f: FooterCfg) => [f.certificate, ...(f.moreCertificates ?? [])].some((c) => !!(c.number?.trim() || c.logo || (c.kind === "other" && c.label?.trim())));
const reorder = <T,>(list: T[], from: number, to: number) => {
  if (from === to || to < 0 || to >= list.length) return list;
  const n = [...list];
  const [x] = n.splice(from, 1);
  n.splice(to, 0, x);
  return n;
};
/* The built-in columns keep their title in the footer's own words (empty: the store's usual word) */
const wordKey = { pages: "pages", contact: "contact", social: "follow", licenses: "licenses" } as const;
type WordKind = keyof typeof wordKey;
const isWord = (k: FooterColumn["kind"]): k is WordKind => k in wordKey;
/** The name a column has in the store, as the storefront picks it: this language, then the other one, then the usual word ("" for an untitled column of his own) */
function colName(f: FooterCfg, col: FooterColumn, lang: Lang) {
  const other = lang === "ar" ? "en" : "ar";
  if (col.kind === "custom") return col.title?.[lang]?.trim() || col.title?.[other]?.trim() || "";
  if (isWord(col.kind)) {
    const k = wordKey[col.kind];
    return f.labels?.[k]?.[lang]?.trim() || f.labels?.[k]?.[other]?.trim() || storeCopy[lang][k];
  }
  return popT[lang].cAbout;
}
const hexOr = (v: string, d: string) => {
  const c = fillColors(v)[0] ?? "";
  return /^#[0-9a-f]{6}$/i.test(c) ? c : d;
};
/* gentle checks: they never stop him typing, only say what looks wrong */
/* A web address: a name with a dot and an ending of two letters or more, with or without http(s)://. */
const WEB = /^(https?:\/\/)?[^\s/?#.]+(\.[^\s/?#.]+)*\.[a-z؀-ۿ]{2,}(:\d+)?([/?#]\S*)?$/i;
/** The one check for every web address he types (the footer's links, the license link, the social pages): it must look like one and
    open as http or https, so javascript:, data: and the like are always wrong (safeUrl gives "" for them). */
export const okWeb = (v: string) => !v.trim() || (WEB.test(v.trim()) && !!safeUrl(v.trim()));
/** A social account: its page's address, or its name ("@shop", or "shop" with no dot), as the store reads it (StorefrontTheme resolveLink) */
export const okSocial = (v: string) => !v.trim() || /^@[\w.-]{1,60}$/.test(v.trim()) || /^[\w-]{1,60}$/.test(v.trim()) || okWeb(v);
export const okEmail = (v: string) => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
/** A phone or WhatsApp number of the store: empty, or a Jordan mobile or landline (see jordanNumber) */
export const okPhone = (v: string) => !v.trim() || isJordanNumber(v);
const Bad = ({ show, text }: { show: boolean; text: string }) => (show ? <p role="alert" className="mt-1.5 text-xs text-rose-600">{text}</p> : null);

/** The title of a built-in column, at the top of the form that edits what it shows */
function ColTitle({ lang, cfg, setCfg, kind }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; kind: WordKind }) {
  const pp = popT[lang];
  const key = wordKey[kind];
  const other = lang === "ar" ? "en" : "ar";
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-fg/80">{pp.colTitle}</p>
      <input
        data-field={`title-${kind}`}
        value={cfg.footer.labels?.[key]?.[lang] ?? ""}
        onChange={(e) => {
          const v = e.target.value;
          setCfg((c) => ({ ...c, footer: { ...c.footer, labels: { pages: noText, contact: noText, follow: noText, licenses: noText, ...(c.footer.labels ?? {}), [key]: { ...(c.footer.labels?.[key] ?? noText), [lang]: v } } } }));
        }}
        placeholder={cfg.footer.labels?.[key]?.[other]?.trim() || storeCopy[lang][key]}
        aria-label={pp.colTitle}
        maxLength={30}
        className={`${input} h-11`}
      />
      <CharCount value={cfg.footer.labels?.[key]?.[lang] ?? ""} text={cfg.footer.labels?.[key]} max={30} />
      <RudeNote lang={lang} text={cfg.footer.labels?.[key]?.[lang]} />
      <p className="mt-1.5 text-xs text-muted">{pp.wordsHint}</p>
    </div>
  );
}

/** At the top of the form that fills a built-in column, while that column is hidden. A column is shown or hidden in one place
    only, its switch in the list of columns, so this says so and opens that list. */
function ColOff({ lang, cfg, kind, go }: { lang: Lang; cfg: StorefrontConfig; kind: FooterColumn["kind"]; go: (b: FootBlock) => void }) {
  if (colOn(cfg.footer, colOf(cfg.footer, kind))) return null;
  const pp = popT[lang];
  return (
    <div className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-800">
      <p>{pp.colHidden}</p>
      <button type="button" onClick={() => go("layout")} className="mt-1 font-semibold underline">{pp.colHiddenOpen}</button>
    </div>
  );
}

/** One part of a long screen (the footer's): its icon and name, a short look at what is in it while closed, and a ▾.
    Several can be open at once. It slides open like a Part, and while closed nothing inside can be reached with the keyboard. */
function Block({ id, title, icon: ico, preview, open, onToggle, children }: { id: string; title: string; icon: React.ReactNode; preview?: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  /* what is inside is made the first time it opens, and then stays so it can slide closed again */
  const [made, setMade] = useState(open);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) setMade(true);
    box.current?.toggleAttribute("inert", !open);
  }, [open]);
  return (
    <section data-block={id} className={`scroll-mt-3 rounded-xl border transition ${open ? "border-fg/15 bg-card" : "border-fg/10"}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-3 py-2.5 text-start">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-soft text-primary">{ico}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold leading-snug text-black [overflow-wrap:anywhere]">{title}</span>
          {preview && !open && <span dir="auto" className="block truncate text-xs text-muted">{preview}</span>}
        </span>
        <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md transition duration-300 ${open ? "rotate-180 text-primary" : "text-muted"}`}>{ic.chevron}</span>
      </button>
      <div ref={box} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden">{made && <div className="space-y-4 border-t border-fg/10 px-3 pb-4 pt-3">{children}</div>}</div>
      </div>
    </section>
  );
}

/** The whole footer on one screen, in parts: its columns and style, its links, the contact details, the social media accounts,
    the licenses, and its colors and text sizes. The columns part is open at first (it is the map of the footer: each column's
    pencil opens the part that fills it). `ask` opens a part from outside (a text clicked in the preview). */
function FooterForm({ lang, draft, update, ask }: { lang: Lang; draft: Draft; update: Update; ask: { block: FootBlock; n: number } | null }) {
  const t = dc[lang];
  const fb = t.footBlocks;
  const cfg = draft.config;
  const f = cfg.footer;
  const setCfg: SetCfg = (fn) => update((d) => ({ ...d, config: fn(d.config) }));
  const [opened, setOpened] = useState<FootBlock[]>(() => [ask?.block ?? "layout"]);
  /* opens a part (the others stay as they are) and brings it into view */
  const go = (b: FootBlock) => {
    setOpened((o) => (o.includes(b) ? o : [...o, b]));
    setTimeout(() => document.querySelector(`[data-block="foot-${b}"]`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
  };
  useEffect(() => {
    if (ask) go(ask.block);
  }, [ask?.block, ask?.n]);
  const toggle = (b: FootBlock) => setOpened((o) => (o.includes(b) ? o.filter((x) => x !== b) : [...o, b]));
  /* an open part points the preview at its column (the newest one opened shows) */
  const block = (b: FootBlock, title: string, ico: React.ReactNode, preview: string | undefined, body: React.ReactNode) => (
    <Fragment key={b}>
      <PointAt spot={opened.includes(b) && footSpot[b] ? { key: footSpot[b]!, label: title } : null} />
      <Block id={`foot-${b}`} title={title} icon={ico} preview={preview} open={opened.includes(b)} onToggle={() => toggle(b)}>{body}</Block>
    </Fragment>
  );
  const off = (kind: FooterColumn["kind"]) => !colOn(f, colOf(f, kind));
  /* the links column lists the store pages shown in the footer, then his own links: the count says the same (only links
     the footer shows in this language: switched on, named in it, and leading somewhere) */
  const ownLinks = (loadInfoPages() as { published: boolean; footer: boolean }[]).filter((p) => p.published && p.footer).length + (f.tabs ?? []).filter((x) => x.visible && x.label[lang]?.trim() && x.link?.trim()).length;
  /* only the accounts the footer shows (one written wrong is not, and the save stops at it) */
  const socials = Object.values(f.social).filter((v) => v?.trim() && okSocial(v)).length;
  const contact = [draft.identity.phone && `+962 ${draft.identity.phone}`, f.whatsapp, f.email].find((v) => v?.trim()) || undefined;
  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{fb.hint}</p>
      <div className="space-y-2.5">
        {block("layout", fb.layout, ic.columns, (f.style ?? "full") === "simple" ? popT[lang].footerSimple : popT[lang].footerFull, <FooterLayoutForm lang={lang} cfg={cfg} setCfg={setCfg} go={go} />)}
        {block("links", fb.links, ic.link, off("pages") ? fb.off : fb.count.replace("{n}", String(ownLinks)), <FooterLinksForm lang={lang} cfg={cfg} setCfg={setCfg} go={go} />)}
        {block("contact", t.rows.service, ic.headset, off("contact") ? fb.off : contact, <ServiceForm lang={lang} draft={draft} update={update} go={go} />)}
        {block("social", t.rows.social, ic.share, off("social") ? fb.off : fb.accounts.replace("{n}", String(socials)), <SocialForm lang={lang} cfg={cfg} setCfg={setCfg} go={go} />)}
        {block("licenses", t.rows.certificate, ic.badge, off("licenses") ? fb.off : f.certificate.number.trim() || undefined, <CertificateForm lang={lang} cfg={cfg} setCfg={setCfg} go={go} />)}
        {block("look", fb.look, ic.palette, undefined, <FooterLookForm lang={lang} cfg={cfg} setCfg={setCfg} storeColor={draft.identity.color} />)}
      </div>
    </>
  );
}

/** The footer's style and its columns (which ones, in which order) */
function FooterLayoutForm({ lang, cfg, setCfg, go }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; /* opens another part of the footer's screen */ go: (b: FootBlock) => void }) {
  const pp = popT[lang];
  const style = cfg.footer.style ?? "full";
  return (
    <>
      <Part lang={lang} label={pp.footerStyle} preview={style === "simple" ? pp.footerSimple : pp.footerFull}>
        <Seg value={style} onChange={(st) => setCfg((c) => ({ ...c, footer: { ...c.footer, style: st } }))} options={[{ key: "full", label: pp.footerFull }, { key: "simple", label: pp.footerSimple }]} />
      </Part>
      <FooterColumnsForm lang={lang} cfg={cfg} setCfg={setCfg} go={go} />
      {/* «زر العودة للأعلى» / "Back to top button" (storefront BackToTop) */}
      <div className="space-y-1">
        <Toggle on={!!cfg.footer.backToTop} onChange={(backToTop) => setCfg((c) => ({ ...c, footer: { ...c.footer, backToTop } }))} label={lang === "ar" ? "زر «العودة للأعلى»" : "'Back to top' button"} />
        <p className="text-xs text-muted">{lang === "ar" ? "سهم صغير في زاوية الصفحة يظهر بعد النزول، يعيد العميل إلى أعلى الصفحة." : "A small arrow in the corner of the page, shown once customers scroll down, that takes them back to the top."}</p>
      </div>
      <FooterBottomForm lang={lang} cfg={cfg} setCfg={setCfg} />
    </>
  );
}

/* The footer's bottom row: the marks of the ways to pay and a language button (footer.showPays, footer.showLanguage) */
const footBottomT = {
  ar: { title: "أسفل التذييل", pays: "إظهار طرق الدفع", paysHint: "تظهر فقط الطرق التي يقبلها متجرك الآن عند الدفع (مثل كليك والدفع عند الاستلام). البطاقة تظهر حين تصبح متاحة.", paysNone: "متجرك لا يقبل أي طريقة دفع الآن، فلن يظهر شيء للعملاء.", lang: "إظهار زر تغيير اللغة", langHint: "زر «English» / «العربية» بجانب طرق الدفع." },
  en: { title: "Bottom of the footer", pays: "Show the ways to pay", paysHint: "Only the ways your store takes at checkout now show (like CliQ and Cash on delivery). Card shows once it is available.", paysNone: "Your store takes no way to pay right now, so customers see nothing here.", lang: "Show a language button", langHint: "An «English» / «العربية» button beside the ways to pay." },
} as const;
function FooterBottomForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const w = footBottomT[lang];
  const platform = usePublicSettings();
  const englishOn = platform.store_english.on;
  const oneLang = storeOnlyLang(cfg, englishOn) !== null;
  const takes = orderPays(storePays(platform), savedPays(loadSetup()?.pays));
  const set = (patch: Partial<StorefrontConfig["footer"]>) => setCfg((c) => ({ ...c, footer: { ...c.footer, ...patch } }));
  return (
    <Part lang={lang} label={w.title}>
      <div className="space-y-4">
        <div>
          <Toggle on={!!cfg.footer.showPays} onChange={(showPays) => set({ showPays })} label={w.pays} />
          <p className="mt-1.5 text-xs leading-relaxed text-muted">{takes.length ? w.paysHint : w.paysNone}</p>
        </div>
        <Blocked when={oneLang} why={why(lang, englishT.ar.footer, englishT.en.footer)}>
          <div>
            <Toggle on={!!cfg.footer.showLanguage} onChange={(showLanguage) => set({ showLanguage })} label={w.lang} />
            <p className="mt-1.5 text-xs leading-relaxed text-muted">{w.langHint}</p>
          </div>
        </Blocked>
      </div>
    </Part>
  );
}

/** The links column: its title, where its links come from, and his own links */
function FooterLinksForm({ lang, cfg, setCfg, go }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; go: (b: FootBlock) => void }) {
  const pp = popT[lang];
  return (
    <>
      <ColOff lang={lang} cfg={cfg} kind="pages" go={go} />
      <ColTitle lang={lang} cfg={cfg} setCfg={setCfg} kind="pages" />
      <p className="text-xs leading-relaxed text-muted">{pp.pagesHint}</p>
      <OwnLinksForm lang={lang} tabs={cfg.footer.tabs ?? []} update={(fn) => setCfg((c) => ({ ...c, footer: { ...c.footer, tabs: fn(c.footer.tabs ?? []) } }))} title={pp.tabsTitle} hint={pp.tabsHint} add={pp.tabAdd} others={otherLinks(cfg, lang, "footer")} />
    </>
  );
}

/** The footer's colors and the size of its texts */
/* «ألوان رأس الصفحة» / "Header colors": the header bar's own color and the color of its words and links. Nothing chosen: the
   page's, as before. The store draws an automatic words color where his does not read on the bar (StorefrontTheme headInk). */
const headerLookT = {
  ar: { bg: "لون الشريط", bgHint: "خلفية رأس الصفحة الذي فيه الشعار والروابط والسلة.", samePage: "مثل خلفية الصفحة", text: "لون الكلام والروابط", over: "رأس شفاف فوق صورة الغلاف", overHint: "في الصفحة الرئيسية يظهر رأس الصفحة فوق الغلاف بلا شريط وبكلام أبيض، ويعود بلونه عندما يمرّر العميل الصفحة." },
  en: { bg: "Bar color", bgHint: "The background of the header, where the logo, the links and the cart are.", samePage: "Same as the page", text: "Words and links color", over: "See-through over the cover", overHint: "On the home page the header sits over the cover with no bar and white words, and gets its colors back once the customer scrolls." },
} as const;
function HeaderLookForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const w = headerLookT[lang];
  /* the store's first block skips one showing nothing (config.ts firstDrawn), which can differ by language (a text block
     with words in one only) and by screen size: offered when the store puts the header over the cover in ANY language it
     shows, at either size (sections.tsx coverFirstAnywhere). A store in one language shows only it, which is in the
     boxes' language here (translations.ts TextLang: the designer in the other language writes it in its own places) */
  const { partData, sells } = usePartData(lang);
  const swappedHere = useTextLang(lang) !== lang;
  const only = storeOnlyLang(cfg, usePublicSettings().store_english.on);
  const storeLangs: Lang[] = only ? [swappedHere ? lang : only] : ["ar", "en"];
  const pp = popT[lang];
  const hd = cfg.header;
  const set = (patch: Partial<StorefrontConfig["header"]>) => setCfg((c) => ({ ...c, header: { ...c.header, ...patch } }));
  const ground = hex(hd.background) || cfg.theme.background;
  const autoInk = legibleOn(cfg.theme.text, ground, cfg.theme.text);
  return (
    <>
      <NamePlace lang={lang} cfg={cfg} setCfg={setCfg} />
      <Part lang={lang} label={w.bg} hint={w.bgHint} preview={hd.background ? hd.background : w.samePage} icon={<span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: ground }} />}>
        <div className="space-y-3">
          <Seg value={hd.background ? "own" : "auto"} onChange={(k) => set({ background: k === "auto" ? "" : "#1f0433" })} options={[{ key: "auto", label: w.samePage }, { key: "own", label: pp.pickColor }]} />
          {hd.background && <ColorPicker value={hd.background} onChange={(background) => set({ background })} label={w.bg} bad={dc[lang].identity.hexBad} list={["#1f0433", "#3c1c54", "#ffffff"]} />}
        </div>
      </Part>
      <ColorChip lang={lang} label={w.text} value={hd.text || undefined} auto={autoInk} on={ground} onChange={(text) => set({ text })} onReset={() => set({ text: "" })} />
      {/* a theme's bar at the bottom of the phone (theme.fx bottomBar): only where the theme has one */}
      {cfg.theme.fx?.includes("bottomBar") && <Toggle on={hd.phoneBar !== false} onChange={(on) => set({ phoneBar: on ? undefined : false })} label={lang === "ar" ? "شريط أسفل الشاشة على الهاتف" : "Bar at the bottom of the phone"} />}
      {/* offered only when the home page starts with an edge-to-edge cover (owner's decision #15; storefront/config.ts coverUnderHeader) */}
      {coverFirstAnywhere(cfg, partData, storeLangs, sells) && (
        <div>
          <Toggle on={!!hd.overCover} onChange={(overCover) => set({ overCover })} label={w.over} />
          <p className="mt-1.5 text-xs leading-relaxed text-muted">{w.overHint}</p>
        </div>
      )}
    </>
  );
}

function FooterLookForm({ lang, cfg, setCfg, storeColor }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; storeColor?: string }) {
  const t = dc[lang];
  const pp = popT[lang];
  const f = cfg.footer;
  const set = (patch: Partial<StorefrontConfig["footer"]>) => setCfg((c) => ({ ...c, footer: { ...c.footer, ...patch } }));
  /* the colors the footer really draws now, and the ones it draws with nothing chosen */
  const drawn = footerColors(cfg, storeColor);
  const auto = footerColors({ ...cfg, footer: { ...f, background: "", text: "" } }, storeColor);
  const autoText = footerColors({ ...cfg, footer: { ...f, text: "" } }, storeColor).text;
  const bgHex = hexOr(drawn.bg, "#f4f1ea");
  const style = f.style ?? "full";
  const colorPreview = (v: string) => (!v ? pp.autoColor : isGradient(v) ? pp.fillGradient : v);
  const autoRow = (color: string) => (
    <span className="flex items-center gap-2 rounded-lg border border-fg/15 px-2.5 py-2 text-xs text-muted">
      <span aria-hidden className="h-6 w-6 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: color }} />
      {pp.autoColorNow}
    </span>
  );
  return (
    <>
      <div className="space-y-3">
        <p className="text-sm font-semibold">{t.luxe.footerColors}</p>
        <Part lang={lang} label={t.luxe.footerBg} preview={colorPreview(f.background)} icon={<span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: drawn.bg }} />}>
          <div className="space-y-3">
            <Seg value={f.background ? "own" : "auto"} onChange={(k) => set({ background: k === "auto" ? "" : bgHex })} options={[{ key: "auto", label: pp.autoColor }, { key: "own", label: pp.pickColor }]} />
            {f.background ? <FillPicker lang={lang} value={f.background} fallback={bgHex} onChange={(v) => set({ background: v })} label={t.luxe.footerBg} list={["#1f0433", "#3c1c54", "#f5f4f6"]} /> : autoRow(auto.bg)}
          </div>
        </Part>
        <Part lang={lang} label={t.luxe.footerText} preview={f.text && drawn.autoText ? pp.autoColor : colorPreview(f.text)} flag={f.text && drawn.autoText ? pp.lowContrast : undefined} icon={<span aria-hidden className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15" style={{ background: drawn.text }} />}>
          <div className="space-y-3">
            <Seg value={f.text ? "own" : "auto"} onChange={(k) => set({ text: k === "auto" ? "" : hexOr(drawn.text, autoText) })} options={[{ key: "auto", label: pp.autoColor }, { key: "own", label: pp.pickColor }]} />
            {f.text ? <ColorPicker value={f.text} onChange={(v) => set({ text: v })} label={t.luxe.footerText} bad={t.identity.hexBad} list={["#ffffff", "#dcc6ff", "#1f0433", "#e9e1d3"]} /> : autoRow(autoText)}
          </div>
          <Bad show={!!f.text && drawn.autoText} text={pp.lowContrast} />
        </Part>
      </div>
      <div className="space-y-3">
        <p className="text-sm font-semibold">{pp.sizesTitle}</p>
        {([["title", pp.szTitles, 14, ...FOOTER_SIZES.title], ["text", pp.szText, 14, ...FOOTER_SIZES.text], ["name", pp.szName, footerNameSize({ ...cfg, footer: { ...f, sizes: { ...(f.sizes ?? {}), name: undefined } } }, style), ...FOOTER_SIZES.name]] as const).map(([k, label, def, min, max]) => (
          <Stepper key={k} lang={lang} label={label} value={f.sizes?.[k] ?? def} auto={f.sizes?.[k] === undefined} min={min} max={max} onChange={(v) => setCfg((c) => ({ ...c, footer: { ...c.footer, sizes: { ...(c.footer.sizes ?? {}), [k]: v } } }))} onReset={() => setCfg((c) => ({ ...c, footer: { ...c.footer, sizes: { ...(c.footer.sizes ?? {}), [k]: undefined } } }))} />
        ))}
      </div>
    </>
  );
}

function ServiceForm({ lang, draft, update, go }: { lang: Lang; draft: Draft; update: Update; go: (b: FootBlock) => void }) {
  const t = dc[lang];
  const pp = popT[lang];
  const f = draft.config.footer;
  const setCfg: SetCfg = (fn) => update((d) => ({ ...d, config: fn(d.config) }));
  const set = (patch: Partial<StorefrontConfig["footer"]>) => setCfg((c) => ({ ...c, footer: { ...c.footer, ...patch } }));
  /* A number is said to be wrong once he has left its field (or it was already there when the form opened), not while he types it.
     A letter or symbol typed in it is not kept, and that is said right away. */
  const [left, setLeft] = useState(() => ({ phone: !!draft.identity.phone.trim(), whatsapp: !!f.whatsapp.trim() }));
  const [dropped, setDropped] = useState<"phone" | "whatsapp" | null>(null);
  const typed = (k: "phone" | "whatsapp", raw: string) => setDropped(/[^\d\s+\-().]/.test(latin(raw)) ? k : dropped === k ? null : dropped);
  const numberBad = (k: "phone" | "whatsapp", v: string) => (dropped === k ? digitsOnlyError[lang] : left[k] && !okPhone(v) ? numberError[lang] : "");
  const phoneBad = numberBad("phone", draft.identity.phone);
  const whatsappBad = numberBad("whatsapp", f.whatsapp);
  return (
    <>
      <ColOff lang={lang} cfg={draft.config} kind="contact" go={go} />
      <ColTitle lang={lang} cfg={draft.config} setCfg={setCfg} kind="contact" />
      <p className="text-xs text-muted">{t.sub.service.hint}</p>
      {!hasStoreContact(draft.identity.phone, f.whatsapp) && <p role="alert" className="rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700">{pp.contactNeeded}</p>}
      <Part lang={lang} label={t.footerFields.servicePhone} hint={t.footerFields.servicePhoneHint} field="phone" preview={draft.identity.phone ? `+962 ${draft.identity.phone}` : ""}>
        <span dir="ltr" className="flex h-11 items-center overflow-hidden rounded-xl border border-control bg-card text-sm focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25">
          <span className="flex h-full items-center border-e border-fg/15 bg-soft/60 px-3 font-semibold">+962</span>
          <input
            data-field="phone"
            value={draft.identity.phone}
            onChange={(e) => {
              const raw = e.target.value;
              typed("phone", raw);
              update((d) => ({ ...d, identity: { ...d.identity, phone: typedPhone(raw) } }));
            }}
            onBlur={() => setLeft((x) => ({ ...x, phone: true }))}
            inputMode="tel"
            maxLength={16}
            aria-label={t.footerFields.servicePhone}
            aria-invalid={!!phoneBad}
            className="h-full flex-1 bg-transparent px-3 outline-none"
          />
        </span>
        <Bad show={!!phoneBad} text={phoneBad} />
      </Part>
      <Part lang={lang} label={t.sub.service.whatsapp} field="whatsapp" preview={f.whatsapp}>
        <span className="relative block">
          <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[#1fa855]">{storeIcons.whatsapp}</span>
          {/* digits only, with a + at the start if he likes */}
          <input data-field="whatsapp" dir="ltr" value={f.whatsapp} onChange={(e) => { const raw = e.target.value; typed("whatsapp", raw); set({ whatsapp: typedAnyPhone(raw) }); }} onBlur={() => setLeft((x) => ({ ...x, whatsapp: true }))} inputMode="tel" maxLength={20} placeholder="+962 7X XXX XXXX" aria-label={t.sub.service.whatsapp} aria-invalid={!!whatsappBad} className={`${input} h-11 text-start ps-10`} />
        </span>
        <Bad show={!!whatsappBad} text={whatsappBad} />
      </Part>
      <Part lang={lang} label={t.sub.service.telegram} field="telegram" preview={f.telegram}>
        <span className="relative block">
          <span className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[#229ed9]">{storeIcons.telegram}</span>
          <input data-field="telegram" dir="ltr" value={f.telegram} onChange={(e) => set({ telegram: e.target.value })} maxLength={40} placeholder="@name" aria-label={t.sub.service.telegram} className={`${input} h-11 text-start ps-10`} />
        </span>
      </Part>
      <Part lang={lang} label={t.footerFields.email} field="email" preview={f.email}>
        <input data-field="email" dir="ltr" type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} maxLength={80} aria-label={t.footerFields.email} aria-invalid={!okEmail(f.email)} className={`${input} h-11 text-start`} />
        <Bad show={!okEmail(f.email)} text={pp.emailBad} />
      </Part>
      <Part lang={lang} label={t.footerFields.address} field="address" preview={f.address[lang]}>
        <input data-field="address" value={f.address[lang]} onChange={(e) => { const v = e.target.value; setCfg((c) => ({ ...c, footer: { ...c.footer, address: { ...c.footer.address, [lang]: v } } })); }} maxLength={100} aria-label={t.footerFields.address} className={`${input} h-11`} />
        <CharCount value={f.address[lang] ?? ""} text={f.address} max={100} />
        <RudeNote lang={lang} text={f.address[lang]} />
      </Part>
    </>
  );
}

type License = StorefrontConfig["footer"]["certificate"];

/* The store's licenses: the first one's fields, then each other one (up to MAX_LICENSES in all) in its own card, added with
   "Add a license" (owner, 17 Dec 2026) */
function CertificateForm({ lang, cfg, setCfg, go }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; go: (b: FootBlock) => void }) {
  const t = dc[lang].sub.certificate;
  const more = cfg.footer.moreCertificates ?? [];
  const setFirst = (patch: Partial<License>) => setCfg((x) => ({ ...x, footer: { ...x.footer, certificate: { ...x.footer.certificate, ...patch } } }));
  const setMore = (list: (now: License[]) => License[]) => setCfg((x) => ({ ...x, footer: { ...x.footer, moreCertificates: list(x.footer.moreCertificates ?? []).slice(0, MAX_LICENSES - 1) } }));
  return (
    <>
      <ColOff lang={lang} cfg={cfg} kind="licenses" go={go} />
      <ColTitle lang={lang} cfg={cfg} setCfg={setCfg} kind="licenses" />
      <p className="rounded-xl bg-soft px-4 py-3 text-xs leading-relaxed text-muted">{t.hint}</p>
      <LicenseFields lang={lang} c={cfg.footer.certificate} set={setFirst} first />
      {more.length > 0 && (
        <ItemList>
          {more.map((m, i) => (
            <ItemCard key={i} lang={lang} name={(m.kind === "other" ? m.label?.trim() : "") || m.number?.trim() || undefined} empty={`${t.nth} ${i + 2}`} onRemove={() => setMore((now) => now.filter((_, j) => j !== i))} removeLabel={t.remove}>
              <LicenseFields lang={lang} c={m} set={(patch) => setMore((now) => now.map((x, j) => (j === i ? { ...x, ...patch } : x)))} />
            </ItemCard>
          ))}
        </ItemList>
      )}
      <AddLimited count={1 + more.length} max={MAX_LICENSES} label={t.add} words={lang === "ar" ? arLimit("الرخص", "رخص", "رخصةً") : enLimit("Licenses", "licenses")} onAdd={() => setMore((now) => [...now, { kind: "license", number: "", url: "", logo: "", label: "" }])} />
    </>
  );
}

/** One license's fields. The first one's number is the field the footer's badge opens (licenseNumber). */
function LicenseFields({ lang, c, set, first = false }: { lang: Lang; c: License; set: (patch: Partial<License>) => void; first?: boolean }) {
  const t = dc[lang].sub.certificate;
  return (
    <>
      <Part lang={lang} label={t.kind} preview={c.kind === "other" ? c.label || t.other : t[c.kind]}>
        <div className="grid grid-cols-3 gap-2">
          {(["commercial", "license", "other"] as const).map((k) => (
            <button key={k} type="button" onClick={() => set({ kind: k })} aria-pressed={c.kind === k} className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition ${c.kind === k ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              {t[k]}
            </button>
          ))}
        </div>
      </Part>
      {/* "Other" opens a field where he writes what it is */}
      {c.kind === "other" && (
        <Part lang={lang} label={t.otherName} preview={c.label}>
          <input autoFocus value={c.label ?? ""} onChange={(e) => set({ label: e.target.value })} placeholder={t.otherNamePh} maxLength={40} className={`${input} h-11`} />
          <CharCount value={c.label ?? ""} max={40} />
          <RudeNote lang={lang} text={c.label} />
        </Part>
      )}
      <Part lang={lang} label={t.number} field={first ? "licenseNumber" : undefined} preview={c.number}>
        <input data-field={first ? "licenseNumber" : undefined} dir="ltr" value={c.number} onChange={(e) => set({ number: latin(e.target.value).slice(0, 30) })} maxLength={30} className={`${input} h-11 text-start`} />
        <CharCount value={c.number} max={30} />
      </Part>
      <Part lang={lang} label={t.logo}>
        <UploadBox lang={lang} current={c.logo || undefined} onImage={(logo) => set({ logo })} onRemove={() => set({ logo: "" })} size={256} shapes={["original", "square", "wide"]} spec={t.logoSpec} words={dc[lang].form.ups.license} />
      </Part>
      <Part lang={lang} label={t.url} preview={c.url}>
        <input dir="ltr" value={c.url} onChange={(e) => set({ url: e.target.value })} maxLength={160} placeholder="https://" aria-invalid={!okWeb(c.url)} className={`${input} h-11 text-start`} />
        <Bad show={!okWeb(c.url)} text={dc[lang].ownLinks.webBad} />
      </Part>
    </>
  );
}

function SocialForm({ lang, cfg, setCfg, go }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; go: (b: FootBlock) => void }) {
  const t = dc[lang];
  const pp = popT[lang];
  const f = cfg.footer;
  const names: { k: keyof StorefrontConfig["footer"]["social"]; label: string }[] = [
    { k: "instagram", label: t.footerFields.instagram },
    { k: "facebook", label: t.footerFields.facebook },
    { k: "x", label: t.footerFields.x },
    { k: "youtube", label: t.footerFields.youtube },
    { k: "snapchat", label: t.sub.social.snapchat },
    { k: "tiktok", label: t.sub.social.tiktok },
  ];
  return (
    <>
      <ColOff lang={lang} cfg={cfg} kind="social" go={go} />
      <ColTitle lang={lang} cfg={cfg} setCfg={setCfg} kind="social" />
      <p className="text-xs text-muted">{t.footerFields.socialHint}</p>
      <div className="space-y-3">
        {names.map((n) => (
          <label key={n.k} className="block">
            <span className="mb-1.5 block text-xs font-semibold text-fg/80">{n.label}</span>
            <input data-field={`social-${n.k}`} dir="ltr" value={f.social[n.k]} onChange={(e) => { const v = e.target.value; setCfg((c) => ({ ...c, footer: { ...c.footer, social: { ...c.footer.social, [n.k]: v } } })); }} placeholder={pp.socialPh} aria-invalid={!okSocial(f.social[n.k])} maxLength={120} className={`${input} h-11 text-start`} />
            <Bad show={!okSocial(f.social[n.k])} text={pp.socialBad} />
          </label>
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Animated pictures: his pictures and GIFs                           */
/* ------------------------------------------------------------------ */

type SlidesEl = Extract<SectionConfig, { type: "slides" }>;

function SlidesForm({ lang, s, onChange }: { lang: Lang; s: SlidesEl; onChange: (s: SectionConfig) => void }) {
  const t = dc[lang].form;
  const slides = s.settings.slides ?? [];
  const [bad, setBad] = useState<PicNote>(null);
  const set = (patch: Partial<SlidesEl["settings"]>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
  const edit = (i: number, patch: Partial<Slide>) => set({ slides: slides.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= slides.length) return;
    const n = [...slides];
    [n[i], n[j]] = [n[j], n[i]];
    set({ slides: n });
  };
  /* the pictures just added (several can be picked at once) are cropped one after another, each in its own card; the
     slider shows each cut as he moves it. By the picture's own name, so moving it keeps its card on it. */
  const [queue, setQueue] = useState<{ key: string; src: string; before?: Pick<Tile, "image" | "pos"> }[]>([]);
  const cropping = queue[0];
  /* the section as it is now: pictures are read for a moment, and what he changed meanwhile (or another picture added)
     must not be undone by the list as it was when he picked them */
  const latest = useRef(s);
  latest.current = s;
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const all = Array.from(files);
    const fits = all.slice(0, Math.max(0, 8 - slides.length));
    const read = await Promise.all(fits.map((f) => readPicture(f, lang)));
    const ok = read.map((r) => r.url).filter((u): u is string => !!u);
    const now = latest.current;
    const list = now.settings.slides ?? [];
    const added = ok.map((image) => ({ key: newKey(), image, link: "" })).slice(0, Math.max(0, 8 - list.length));
    /* the first refusal, else that some did not fit, else the first warning: never dropped without a word */
    setBad(read.find((r) => r.note?.tone === "error")?.note ?? (all.length > fits.length || ok.length > added.length ? picturesFullNote(lang, 8) : null) ?? read.find((r) => r.note)?.note ?? null);
    if (!added.length) return;
    const next = { ...now, settings: { ...now.settings, slides: [...list, ...added] } };
    latest.current = next;
    onChange(next);
    setQueue((q) => [...q, ...added.filter((x) => cuttable(x.image)).map((x) => ({ key: x.key, src: x.image }))]);
  };
  /* another picture in the place of one: the card keeps its link and words */
  const change = async (key: string, f: File) => {
    const r = await readPicture(f, lang);
    setBad(r.note ?? null);
    const now = latest.current;
    const old = (now.settings.slides ?? []).find((x, i) => (x.key ?? String(i)) === key);
    if (!r.url || !old) return;
    const image = r.url, own = old.key ?? newKey();
    const next = { ...now, settings: { ...now.settings, slides: (now.settings.slides ?? []).map((x) => (x === old ? { ...x, key: own, image, pos: undefined } : x)) } };
    latest.current = next;
    onChange(next);
    if (cuttable(image)) setQueue((q) => [...q.filter((c) => c.key !== own), { key: own, src: image, before: { image: old.image, pos: old.pos } }]);
  };
  /* a picture has no words of its own: it is named by where it leads (a part of the page, a page, a web address) */
  const sections = useContext(LinkTargets);
  const pages = useStorePages(useTextLang(lang));
  const leadsTo = (link: string) => {
    if (!link) return "";
    const page = /^page:(\d+)$/.exec(link);
    const name = page ? pages.find((p) => p.id === Number(page[1]))?.title : sections.find((x) => x.id === link)?.name ?? link.replace(/^https?:\/\//, "");
    return name ? `${itemWords[lang].to} ${name}` : "";
  };

  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{t.slidesHint}</p>

      {slides.length > 0 && (
        <ItemList>
          {slides.map((x, i) => (
            <ItemCard
              key={x.key ?? i}
              lang={lang}
              name={leadsTo(x.link) || `${itemWords[lang].picture} ${i + 1}`}
              empty={itemWords[lang].newSlide}
              /* eslint-disable-next-line @next/next/no-img-element */
              icon={<img src={x.image} alt="" className="h-7 w-11 shrink-0 rounded-md object-cover ring-1 ring-black/10" />}
              force={!!cropping && cropping.key === x.key}
              onRemove={() => {
                setQueue((q) => q.filter((c) => c.key !== x.key));
                set({ slides: slides.filter((_, j) => j !== i) });
              }}
              removeLabel={t.removeSlide}
            >
              {cropping && cropping.key === x.key && (
                <ImageCropper
                  lang={lang}
                  src={cropping.src}
                  zoom={false}
                  shapes={["wide", "original"]}
                  out={1600}
                  type="image/jpeg"
                  onLive={(image) => edit(i, { image })}
                  onCancel={() => {
                    setQueue((q) => q.slice(1));
                    /* a picture that took another's place gives it back; one just added goes */
                    if (cropping.before) return edit(i, cropping.before);
                    set({ slides: slides.filter((_, j) => j !== i) });
                  }}
                  onDone={(image) => {
                    setQueue((q) => q.slice(1));
                    edit(i, { image });
                  }}
                />
              )}
              {cropping?.key !== x.key && <ChangePicture lang={lang} image={x.image} wide onFile={(f) => void change(x.key ?? String(i), f)} />}
              {slides.length > 1 && (
                <Field label={itemWords[lang].order}>
                  <div className="flex gap-2">
                    <button type="button" className={orderBtn} disabled={i === 0} onClick={() => move(i, -1)} aria-label={dc[lang].actions.up} title={dc[lang].actions.up}>{ic.up}{dc[lang].actions.up}</button>
                    <button type="button" className={orderBtn} disabled={i === slides.length - 1} onClick={() => move(i, 1)} aria-label={dc[lang].actions.down} title={dc[lang].actions.down}>{ic.down}{dc[lang].actions.down}</button>
                  </div>
                </Field>
              )}
              <Field label={t.slideLink}>
                <LinkPicker lang={lang} value={x.link} onChange={(link) => edit(i, { link })} label={t.slideLink} />
              </Field>
              {/* words of its own on the picture (all optional: empty shows nothing); the button needs the link above */}
              <Part lang={lang} label={popT[lang].slideOwnWords} hint={popT[lang].slideOwnWordsHint}>
                <div className="space-y-3">
                  {(["title", "text", "button"] as const).map((k) => {
                    const name = k === "title" ? popT[lang].slideTitle : k === "text" ? popT[lang].slideLine : popT[lang].slideButton;
                    const max = k === "text" ? 160 : 60;
                    return (
                      <Field key={k} label={name}>
                        <input value={x[k]?.[lang] ?? ""} onChange={(e) => edit(i, { [k]: { ...(x[k] ?? { en: "", ar: "" }), [lang]: e.target.value } })} aria-label={name} maxLength={max} className={`${input} h-10`} />
                        <CharCount value={x[k]?.[lang] ?? ""} text={x[k]} max={max} />
                        <RudeNote lang={lang} text={x[k]?.[lang]} />
                        {k === "button" && !!x.button?.[lang]?.trim() && !x.link?.trim() && <p className="mt-1 text-xs text-amber-700">{hiddenWords[lang]}</p>}
                      </Field>
                    );
                  })}
                </div>
              </Part>
              {cropping?.key !== x.key && (
                <Field label={itemWords[lang].place}>
                  <PictureMover lang={lang} image={x.image} value={x.pos} onChange={(pos) => edit(i, { pos })} fill ratio={s.settings.ratio === "standard" ? "2 / 1" : "3 / 1"} radius="10px" />
                </Field>
              )}
            </ItemCard>
          ))}
        </ItemList>
      )}

      <AddLimited count={slides.length} max={8} label={t.addSlide} words={limitWords[lang].pictures} multiple onPick={(el) => void add(el.files).then(() => { el.value = ""; })} />
      <PicNoteLine note={bad} />
      <p className="flex items-start gap-1.5 text-xs text-muted">
        <svg viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9h16M9 4v16" /></svg>
        <span><b className="font-semibold text-fg">{t.sizeLabel}:</b> {t.slidesSpec}</span>
      </p>

      <Part lang={lang} label={t.shapeLabel}>
        <div className="grid grid-cols-2 gap-2">
          {(["wide", "standard"] as const).map((r) => (
            <button key={r} type="button" onClick={() => set({ ratio: r })} aria-pressed={s.settings.ratio === r} className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${s.settings.ratio === r ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              {r === "wide" ? t.shapeWide : t.shapeStandard}
            </button>
          ))}
        </div>
      </Part>

      {slides.length > 1 && (
        <div className="space-y-3 rounded-xl bg-soft/70 p-3">
          <Toggle on={s.settings.autoplay ?? true} onChange={(autoplay) => set({ autoplay })} label={t.slidesAutoplay} />
          <Blocked when={!(s.settings.autoplay ?? true)} why={why(lang, `يعمل فقط عند تشغيل «${t.slidesAutoplay}».`, `Works only when “${t.slidesAutoplay}” is on.`)}>
            <Part lang={lang} label={t.every}>
              <SecondsPicker value={s.settings.seconds || 5} onChange={(n) => set({ seconds: n })} unit={t.seconds} />
            </Part>
          </Blocked>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  One picture the merchant uploads (shrunk, kept with the store)     */
/* ------------------------------------------------------------------ */

function PhotoPicker({ lang, value, onChange, max = 1200 }: { lang: Lang; value: string; onChange: (v: string) => void; max?: number }) {
  const t = dc[lang].form;
  const [bad, setBad] = useState<PicNote>(null);
  /* the chosen photo, waiting to be cut; what there was before, for Cancel */
  const [pending, setPending] = useState("");
  const before = useRef("");
  /* reads the chosen photo; what it gives back opens the cropper once the dither scan has shown it arriving */
  const pick = async (file: File) => {
    const { url, note } = await readPicture(file, lang, { max });
    setBad(note);
    if (!url) return;
    return () => {
      before.current = value;
      setPending(url);
    };
  };
  if (pending) return <div className="space-y-2"><PicNoteLine note={bad} /><ImageCropper lang={lang} scan src={pending} shapes={["original", "square", "tall", "wide"]} out={max} type="image/jpeg" onLive={onChange} onCancel={() => { setPending(""); /* the picture was not taken: its warning goes with it */ setBad(null); onChange(before.current); }} onDone={(url) => { setPending(""); onChange(url); }} /></div>;
  return (
    <div className="space-y-2">
      <DitherPicture lang={lang} bare compact scanHere={false} accept={PICTURE_ACCEPT} value={value} label={t.pic} onFile={pick} onRemove={() => { setBad(null); onChange(""); }} />
      <PicNoteLine note={bad} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Picture tiles: a row of pictures with names and links              */
/* ------------------------------------------------------------------ */

type TilesEl = Extract<SectionConfig, { type: "tiles" }>;
type BannersEl = Extract<SectionConfig, { type: "banners" }>;

/* Words of the lists below (tiles, banners, chips, menu items, own links, footer columns): the name a thing has while he has
   not written one, each field's name, and an example in it */
const listB = {
  en: {
    newTile: "New picture", tileName: "Name on the picture (Optional)", tileNamePh: "For example: Dresses", tilePic: "What shows in the frame",
    newBanner: "New banner", bannerN: "Banner", tileN: "Picture", bannerPic: "Banner picture", bannerEyebrowPh: "For example: SUMMER 2026", bannerTitlePh: "For example: New collection", bannerTextPh: "For example: Discover what is new in our store", bannerButtonPh: "For example: Shop now",
    newChip: "New button", chipPh: "For example: Summer sale",
    newLink: "New link", linkPh: "For example: Contact us", colPh: "Write the column title (for example: Help)",
    examplePrefix: "For example:",
  },
  ar: {
    newTile: "صورة جديدة", tileName: "الاسم على الصورة (اختياري)", tileNamePh: "مثال: فساتين", tilePic: "ما يظهر في الإطار",
    newBanner: "بنر جديد", bannerN: "بنر", tileN: "صورة", bannerPic: "صورة البنر", bannerEyebrowPh: "مثال: صيف 2026", bannerTitlePh: "مثال: تشكيلة جديدة", bannerTextPh: "مثال: اكتشف الجديد في متجرنا", bannerButtonPh: "مثال: تسوّق الآن",
    newChip: "زر جديد", chipPh: "مثال: تخفيضات الصيف",
    newLink: "رابط جديد", linkPh: "مثال: تواصل معنا", colPh: "اكتب عنوان العمود (مثال: المساعدة)",
    examplePrefix: "مثال:",
  },
};

/** A switch alone (its name is the card's name beside it), for a list card's on/off */
function OnOff({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="relative flex cursor-pointer items-center" title={label}>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} aria-label={label} className="peer sr-only" />
      <span aria-hidden dir="ltr" className="relative h-5 w-9 shrink-0 rounded-full bg-fg/20 transition-colors peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 peer-checked:[&>span]:left-[18px]">
        <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all" />
      </span>
    </label>
  );
}

/** Inside an open card of a list that is also dragged by its grip: move it one place up or down without dragging */
function MoveRow({ lang, first, last, onMove }: { lang: Lang; first: boolean; last: boolean; onMove: (d: -1 | 1) => void }) {
  const a = dc[lang].actions;
  const btn = "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-fg/15 text-xs font-semibold text-fg/80 transition hover:bg-soft disabled:opacity-35 disabled:hover:bg-transparent [&_svg]:h-3.5 [&_svg]:w-3.5";
  return (
    <div className="flex gap-2">
      <button type="button" className={btn} disabled={first} onClick={() => onMove(-1)}>{ic.up}{a.up}</button>
      <button type="button" className={btn} disabled={last} onClick={() => onMove(1)}>{ic.down}{a.down}</button>
    </div>
  );
}

/** "Change the picture" of one card of a list: the picture now, and a button that puts another in its place (its name, link
    and words stay) */
function ChangePicture({ lang, image, onFile, wide }: { lang: Lang; image: string; onFile: (f: File) => void; wide?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-primary/50 bg-primary/5 px-3 py-2.5 text-primary transition focus-within:ring-2 focus-within:ring-primary/40 hover:bg-primary/10">
      <input type="file" accept={PICTURE_ACCEPT} data-change-picture="" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt="" className={`h-10 ${wide ? "w-16" : "w-9"} shrink-0 rounded-md object-cover ring-1 ring-black/10`} />
      <span className="text-sm font-bold">{dc[lang].form.picChange}</span>
    </label>
  );
}

/** Two small arrows, one over the other, beside a list card's name: move it up or down the list */
function StackArrows({ lang, first, last, onMove }: { lang: Lang; first: boolean; last: boolean; onMove: (d: -1 | 1) => void }) {
  const a = dc[lang].actions;
  const btn = "grid h-[18px] w-6 place-items-center rounded text-muted transition hover:bg-fg/10 hover:text-fg disabled:opacity-25 disabled:hover:bg-transparent [&_svg]:h-3.5 [&_svg]:w-3.5";
  return (
    <div className="-ms-1 flex shrink-0 flex-col pt-0.5">
      <button type="button" className={btn} disabled={first} onClick={() => onMove(-1)} aria-label={a.up} title={a.up}>{ic.up}</button>
      <button type="button" className={btn} disabled={last} onClick={() => onMove(1)} aria-label={a.down} title={a.down}>{ic.down}</button>
    </div>
  );
}

/* the row of pictures that follows his categories by itself */
const autoRowWords = {
  en: { hint: "This row shows your categories by itself, each with a photo of one of its products. A new category appears here on its own. You can change any picture.", back: "Use the product's photo again" },
  ar: { hint: "يعرض هذا الصف أقسامك تلقائيًا، ومع كل قسم صورة من أحد منتجاته. ويظهر القسم الجديد هنا وحده. ويمكنك تغيير أي صورة.", back: "ارجع إلى صورة المنتج" },
};

function TilesForm({ lang, s, onChange, text }: { lang: Lang; s: TilesEl; onChange: (s: SectionConfig) => void; text: (v: { en: string; ar: string }, set: (b: { en: string; ar: string }) => void, label: string, area?: boolean, field?: string, more?: React.ReactNode) => React.ReactNode }) {
  const t = dc[lang].form;
  const lx = dc[lang].luxe;
  const items = s.settings.items ?? [];
  const [bad, setBad] = useState<PicNote>(null);
  /* a tile leading to a category or product the store no longer has is hidden from customers (Tiles in sections.tsx) */
  const tileCats = useStoreCategories(lang);
  const tileList = useCategoryList();
  const tileProducts = useStoreProducts();
  /* the store's languages: a tile to a page with no title in one of them is hidden from its customers (pageLanguage.ts) */
  const storeLangs = useStoreLangs();
  const tileGone = (l?: string) => {
    const named = categoryOfLink(l);
    if (named !== null) return !matchCategory(named, tileCats, tileList);
    const pid = productOfLink(l);
    return pid !== null && !tileProducts.some((p) => p.id === pid);
  };
  const set = (patch: Partial<TilesEl["settings"]>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
  const edit = (i: number, patch: Partial<Tile>) => set({ items: items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const n = [...items];
    [n[i], n[j]] = [n[j], n[i]];
    set({ items: n });
  };
  /* the pictures just added are cropped one after another, each in its own card; the tiles show each cut as he moves it */
  const [queue, setQueue] = useState<{ key: string; src: string; before?: Pick<Tile, "image" | "pos"> }[]>([]);
  const cropping = queue[0];
  const autoNow = useRef<Parameters<typeof categoryTiles>[0]>({ categories: [], products: [], catList: [] });
  /* the section as it is now (see SlidesForm): what he changed while the pictures were read stays */
  const latest = useRef(s);
  latest.current = s;
  const add = async (files: FileList | null) => {
    if (!files) return;
    const all = Array.from(files);
    /* only the pictures that fit are read: 10 tiles in all */
    const fits = all.slice(0, Math.max(0, 10 - items.length));
    /* kept at 1600 on the long side, like the other photo blocks: a big tile is two columns wide (about 740 px on a
       computer), and 900 came out soft on sharp screens */
    const read = await Promise.all(fits.map((f) => readPicture(f, lang, { max: 1600 })));
    const ok = read.map((r) => r.url).filter((u): u is string => !!u);
    const now = latest.current;
    /* a picture added to the row of his categories comes after them: they stay, as tiles of his own */
    const cur = now.settings.items?.length || !now.settings.auto || !ok.length ? now.settings.items ?? [] : categoryTiles(autoNow.current, now.settings.catPics).map((x) => ({ ...x, key: newKey() }));
    const added = ok.map((image) => ({ key: newKey(), image, label: { en: "", ar: "" }, link: "" })).slice(0, Math.max(0, 10 - cur.length));
    /* the first refusal, else that some did not fit, else the first warning: never dropped without a word */
    setBad(read.find((r) => r.note?.tone === "error")?.note ?? (all.length > fits.length || ok.length > added.length ? picturesFullNote(lang, 10) : null) ?? read.find((r) => r.note)?.note ?? null);
    const next = { ...now, settings: { ...now.settings, items: [...cur, ...added] } };
    latest.current = next;
    onChange(next);
    setQueue((q) => [...q, ...added.filter((x) => cuttable(x.image)).map((x) => ({ key: x.key, src: x.image }))]);
  };
  /* another picture in the place of one: the card keeps its name, link and words */
  const change = async (key: string, f: File) => {
    const r = await readPicture(f, lang, { max: 1600 });
    setBad(r.note ?? null);
    const now = latest.current;
    const old = (now.settings.items ?? []).find((x, i) => (x.key ?? String(i)) === key);
    if (!r.url || !old) return;
    const image = r.url, own = old.key ?? newKey();
    const next = { ...now, settings: { ...now.settings, items: (now.settings.items ?? []).map((x) => (x === old ? { ...x, key: own, image, pos: undefined } : x)) } };
    latest.current = next;
    onChange(next);
    if (cuttable(image)) setQueue((q) => [...q.filter((c) => c.key !== own), { key: own, src: image, before: { image: old.image, pos: old.pos } }]);
  };
  /* the row that shows his categories by itself (settings.auto, no pictures of its own): each category with its picture,
     which he can change; the row goes on following his categories */
  const autoData = useStoreData(lang, useContext(PreviewProducts).sample);
  autoNow.current = autoData;
  const autoRow = s.settings.auto && !items.length ? categoryTiles(autoData, s.settings.catPics) : [];
  const catPics = s.settings.catPics ?? [];
  const changeCat = async (name: string, f: File) => {
    const r = await readPicture(f, lang, { max: 1600 });
    setBad(r.note ?? null);
    if (!r.url) return;
    const now = latest.current;
    const next = { ...now, settings: { ...now.settings, catPics: [...(now.settings.catPics ?? []).filter((x) => x.name !== name), { name, image: r.url }] } };
    latest.current = next;
    onChange(next);
  };

  return (
    <>
      {text(s.settings.title, (title) => set({ title }), t.title, false, "title", <TitleLookFields lang={lang} value={s.titleLook} onChange={(titleLook) => onChange({ ...s, titleLook })} />)}
      <p className="text-xs leading-relaxed text-muted">{autoRow.length ? autoRowWords[lang].hint : t.tilesHint}</p>

      {autoRow.length > 0 && (
        <ItemList>
          {autoRow.map((x) => (
            <ItemCard
              key={x.label.en}
              lang={lang}
              name={x.label[lang]}
              empty=""
              /* eslint-disable-next-line @next/next/no-img-element */
              icon={<img src={x.image} alt="" className="h-8 w-7 shrink-0 rounded-md object-cover ring-1 ring-black/10" />}
              onRemove={catPics.some((p) => p.name === x.label.en) ? () => set({ catPics: catPics.filter((p) => p.name !== x.label.en) }) : undefined}
              removeLabel={autoRowWords[lang].back}
            >
              <ChangePicture lang={lang} image={x.image} onFile={(f) => void changeCat(x.label.en, f)} />
            </ItemCard>
          ))}
        </ItemList>
      )}

      {items.length > 0 && (
        <ItemList>
          {items.map((x, i) => (
            <ItemCard
              key={x.key ?? i}
              lang={lang}
              name={x.label?.[lang]?.trim() || x.label?.[lang === "ar" ? "en" : "ar"]}
              /* with no name of their own, numbered ("Picture 2"), so many look different in the list */
              empty={`${listB[lang].tileN} ${i + 1}`}
              /* eslint-disable-next-line @next/next/no-img-element */
              icon={<img src={x.image} alt="" className="h-8 w-7 shrink-0 rounded-md object-cover ring-1 ring-black/10" />}
              extra={<StackArrows lang={lang} first={i === 0} last={i === items.length - 1} onMove={(d) => move(i, d)} />}
              force={!!cropping && cropping.key === x.key}
              onRemove={() => {
                setQueue((q) => q.filter((c) => c.key !== x.key));
                set({ items: items.filter((_, j) => j !== i) });
              }}
              removeLabel={t.removeTile}
              note={(() => {
                /* its page deleted, or with no title in a language of the store: hidden from those customers */
                const st = pageLinkState(x.link, storeLangs);
                const say = st === "gone" ? tilePageGoneWords[lang] : st === "untitled-ar" || st === "untitled-en" ? tilePageUntitledWords[lang][st === "untitled-ar" ? "ar" : "en"] : "";
                return say ? <button type="button" onClick={(e) => openFlagged(e.currentTarget)} className={flagCls}><span aria-hidden>⚠</span>{say}</button> : undefined;
              })()}
            >
              {cropping && cropping.key === x.key && (
                <ImageCropper
                  lang={lang}
                  src={cropping.src}
                  /* the picture's zoom is the slider under it (decision #62), but a logo tile has no slider under it (the logos style
                     shows the whole logo, not moved in a frame): its zoom stays here */
                  zoom={s.settings.style === "logos"}
                  /* one place picks the shape: «شكل المعرض» / "Tile style" (designer notes: the cropper asked for a shape too, and
                     the style's own frame won); the cut fits the style's frame (editorial frames are wide: the whole picture) */
                  shapes={s.settings.style === "circles" ? ["square"] : s.settings.style === "editorial" || s.settings.style === "logos" ? ["original"] : ["tall"]}
                  out={1600}
                  type="image/jpeg"
                  onLive={(image) => edit(i, { image })}
                  onCancel={() => {
                    setQueue((q) => q.slice(1));
                    /* a picture that took another's place gives it back; one just added goes */
                    if (cropping.before) return edit(i, cropping.before);
                    set({ items: items.filter((_, j) => j !== i) });
                  }}
                  onDone={(image) => {
                    setQueue((q) => q.slice(1));
                    edit(i, { image });
                  }}
                />
              )}
              {cropping?.key !== x.key && <ChangePicture lang={lang} image={x.image} onFile={(f) => void change(x.key ?? String(i), f)} />}
              <Field label={listB[lang].tileName}>
                <input value={x.label?.[lang] ?? ""} onChange={(e) => edit(i, { label: { ...(x.label ?? { en: "", ar: "" }), [lang]: e.target.value } })} placeholder={listB[lang].tileNamePh} aria-label={t.tileLabel} maxLength={40} className={`${input} h-10`} />
                <CharCount value={x.label?.[lang] ?? ""} text={x.label} max={40} />
                <RudeNote lang={lang} text={x.label?.[lang]} />
              </Field>
              <Field label={t.tileLink}>
                <LinkPicker lang={lang} value={x.link} onChange={(link) => edit(i, { link })} label={t.tileLink} labels={[x.label?.en, x.label?.ar]} />
                {tileGone(x.link) && <p className="flex items-start gap-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-rose-700"><span aria-hidden>⚠</span>{megaWords[lang].gone}</p>}
                <NameOpensCategory lang={lang} labels={[x.label?.en, x.label?.ar]} link={x.link} onLink={(link) => edit(i, { link })} />
              </Field>
              {/* its own short text and button (all optional: empty shows nothing); the button needs the link above */}
              <Blocked when={s.settings.style === "logos"} why={why(lang, `لا يعمل مع «${popT[lang].tilesLogos}» (من «${lx.tilesStyle}»).`, `Doesn't work with “${popT[lang].tilesLogos}” (in “${lx.tilesStyle}”).`)}>
              {(["text", "button"] as const).map((k) => {
                const name = k === "text" ? popT[lang].slideLine : popT[lang].slideButton;
                const max = k === "text" ? 120 : 40;
                return (
                  <Field key={k} label={`${name} (${popT[lang].optional})`}>
                    <input value={x[k]?.[lang] ?? ""} onChange={(e) => edit(i, { [k]: { ...(x[k] ?? { en: "", ar: "" }), [lang]: e.target.value } })} aria-label={name} maxLength={max} className={`${input} h-10`} />
                    <CharCount value={x[k]?.[lang] ?? ""} text={x[k]} max={max} />
                    <RudeNote lang={lang} text={x[k]?.[lang]} />
                    {k === "button" && !!x.button?.[lang]?.trim() && !x.link?.trim() && <p className="mt-1 text-xs text-amber-700">{hiddenWords[lang]}</p>}
                  </Field>
                );
              })}
              </Blocked>
              {/* «صورة كبيرة»: two columns and two rows, so big and small pictures mix */}
              <Blocked when={s.settings.style === "circles" || s.settings.style === "logos"} why={why(lang, `لا يعمل مع «${s.settings.style === "logos" ? popT[lang].tilesLogos : popT[lang].tilesCircles}» (من «${lx.tilesStyle}»).`, `Doesn't work with “${s.settings.style === "logos" ? popT[lang].tilesLogos : popT[lang].tilesCircles}” (in “${lx.tilesStyle}”).`)}>
                <Toggle on={!!x.big} onChange={(big) => edit(i, { big: big || undefined })} label={popT[lang].tileBig} />
              </Blocked>
              {/* drag the picture to choose which part shows in its frame (the circle, or the tall card) */}
              {cropping?.key !== x.key && s.settings.style !== "logos" && (
                <Field label={listB[lang].tilePic}>
                  <PictureMover lang={lang} image={x.image} value={x.pos} onChange={(pos) => edit(i, { pos })} fill ratio={s.settings.style === "circles" ? "1 / 1" : s.settings.style === "editorial" ? "4 / 3" : "4 / 5"} radius={s.settings.style === "circles" ? "999px" : "12px"} />
                </Field>
              )}
              <Blocked when={s.settings.style !== "editorial"} why={why(lang, `يعمل فقط مع «${lx.tilesEditorial}» (من «${lx.tilesStyle}»).`, `Works only with “${lx.tilesEditorial}” (in “${lx.tilesStyle}”).`)} fix={{ label: why(lang, `اختر «${lx.tilesEditorial}»`, `Use “${lx.tilesEditorial}”`), run: () => set({ style: "editorial" }) }}>
                <Field label={lx.tileChip}>
                  <Seg value={x.chip ?? "light"} onChange={(chip) => edit(i, { chip })} options={[{ key: "light", label: lx.chipLight }, { key: "dark", label: lx.chipDark }]} />
                </Field>
              </Blocked>
            </ItemCard>
          ))}
        </ItemList>
      )}

      <AddLimited count={items.length} max={10} label={t.addTile} words={limitWords[lang].pictures} multiple onPick={(el) => void add(el.files).then(() => { el.value = ""; })} />
      <PicNoteLine note={bad} />
      <p className="flex items-start gap-1.5 text-xs text-muted">
        <svg viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9h16M9 4v16" /></svg>
        {/* the size that fits the shape he picked (designer notes: it said tall pictures work best even for circles) */}
        <span><b className="font-semibold text-fg">{t.sizeLabel}:</b> {s.settings.style === "circles" ? (lang === "ar" ? "1000 × 1000 بكسل (مربعة)" : "1000 × 1000 px (square)") : s.settings.style === "editorial" ? (lang === "ar" ? "1200 × 900 بكسل (عريضة، 4 إلى 3)" : "1200 × 900 px (wide, 4 to 3)") : s.settings.style === "logos" ? (lang === "ar" ? "شعار بخلفية شفافة (PNG أو SVG)" : "A logo on a clear background (PNG or SVG)") : t.tilesSpec}</span>
      </p>

      <Part lang={lang} label={lx.tilesStyle}>
        <Seg lang={lang} value={s.settings.style ?? "classic"} onChange={(style) => set({ style })} options={[{ key: "classic", label: lx.tilesClassic }, { key: "editorial", label: lx.tilesEditorial }, { key: "circles", label: popT[lang].tilesCircles }, { key: "logos", label: popT[lang].tilesLogos }]} cols={2} />
        {s.settings.style === "logos" && <p className="mt-2 text-xs leading-relaxed text-muted">{popT[lang].tilesLogosHint}</p>}
      </Part>
      {/* where the names sit on the classic tiles: on a dark fade (as before), on a small white label, or under the picture */}
      <Blocked when={(s.settings.style ?? "classic") !== "classic"} why={why(lang, `يعمل فقط مع «${lx.tilesClassic}» (من «${lx.tilesStyle}»).`, `Works only with “${lx.tilesClassic}” (in “${lx.tilesStyle}”).`)}>
        <Part lang={lang} label={popT[lang].tileNameLook}>
          <Seg value={s.settings.nameLook ?? "shade"} cols={3} onChange={(nameLook) => set({ nameLook })} options={[{ key: "shade", label: popT[lang].nameShade }, { key: "label", label: popT[lang].nameLabel }, { key: "under", label: popT[lang].nameUnder }]} />
        </Part>
      </Blocked>
      {/* the editorial look has a «عرض الكل» / "View all" beside the title: where it leads (none chosen: every product) */}
      <Blocked when={s.settings.style !== "editorial"} why={why(lang, `غير متاح لأن «${lx.tilesStyle}» ليس «${lx.tilesEditorial}».`, `Not available because “${lx.tilesStyle}” isn't “${lx.tilesEditorial}”.`)}>
        <Part lang={lang} label={popT[lang].viewAllLeads}>
          <LinkPicker lang={lang} value={s.settings.link ?? ""} onChange={(link) => set({ link })} label={popT[lang].viewAllLeads} none={popT[lang].viewAllEvery} />
        </Part>
      </Blocked>

      <Part lang={lang} label={t.tilesPerRow}>
        <div className="flex gap-2">
          {/* 6 and 8 suit small circles; on a phone the row keeps 2 to 4 */}
          {([3, 4, 5, 6, 8] as const).map((n) => (
            <button key={n} type="button" onClick={() => set({ columns: n })} aria-pressed={s.settings.columns === n} className={`h-10 flex-1 rounded-xl border text-sm font-semibold transition ${s.settings.columns === n ? "border-ink bg-ink text-onink [&_.text-muted]:!text-onink/80" : "border-fg/15 hover:bg-soft"}`}>
              {n}
            </button>
          ))}
        </div>
      </Part>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Promo banners: a picture with a title, text and button on top      */
/* ------------------------------------------------------------------ */

function BannersForm({ lang, s, onChange }: { lang: Lang; s: BannersEl; onChange: (s: SectionConfig) => void }) {
  const textNow = useContext(TextColorNow);
  /* what each banner's words sit on, as the store draws it, so a color that vanishes there is warned about */
  const page = useContext(PageLookNow);
  const storeColor = useContext(StoreColorNow);
  const t = dc[lang].form;
  const lx = dc[lang].luxe;
  const items = s.settings.items ?? [];
  const set = (next: Banner[]) => onChange({ ...s, settings: { ...s.settings, items: next } });
  const shopNow = useContext(ShopNow);
  /* the banner's display fonts, named as in the store's one font list */
  const fontName = (k: DisplayFont) => storeFonts.find((f) => f.key === k)?.name[lang] ?? k;
  const fonts: { key: DisplayFont; label: string }[] = [{ key: "default", label: lx.fontDefault }, { key: "ruqaa", label: fontName("ruqaa") }, { key: "lemonada", label: fontName("lemonada") }, { key: "amiri", label: fontName("amiri") }];
  const edit = (i: number, patch: Partial<Banner>) => set(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  /* The "color card" look has no frosted panel, outline button or fixed height: those fields belong to the photo look only */
  const anyPhoto = items.some((x) => x.variant !== "card");
  const bi = (i: number, k: "title" | "text" | "button" | "eyebrow", v: string) => edit(i, { [k]: { ...(items[i][k] ?? { en: "", ar: "" }), [lang]: v } } as Partial<Banner>);
  /* the photo look, and the color card of the Lamma theme */
  const variants = [{ key: "photo" as const, label: popT[lang].variantPhoto }, { key: "card" as const, label: popT[lang].variantCard, theme: "lamma" }];

  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{t.bannersHint}</p>
      <Blocked when={!anyPhoto} why={why(lang, `يعمل فقط عندما يكون «${popT[lang].bannerVariant}» في بنر واحد على الأقل «${popT[lang].variantPhoto}».`, `Works only when at least one banner has “${popT[lang].bannerVariant}” set to “${popT[lang].variantPhoto}”.`)}>
      <Part lang={lang} label={lx.bannerHeight}>
        <Seg value={s.settings.height ?? "normal"} onChange={(height) => onChange({ ...s, settings: { ...s.settings, height } })} options={[{ key: "normal", label: lx.heightNormal }, { key: "tall", label: lx.heightTall }]} />
      </Part>
      </Blocked>
      <ItemList>
      {items.map((x, i) => (
        <ItemCard
          key={i}
          lang={lang}
          /* a new banner's sample title («مجموعة جديدة») would name every new one the same: those are numbered ("Banner 2"), like the tiles */
          name={((b) => (b.trim() && !Object.values(newBanner().title).includes(b.trim()) ? b : ""))(x.title?.[lang]?.trim() || x.title?.[lang === "ar" ? "en" : "ar"] || "") || undefined}
          empty={`${listB[lang].bannerN} ${i + 1}`}
          icon={<span aria-hidden className="h-6 w-6 shrink-0 rounded-md ring-1 ring-black/10" style={{ background: x.variant === "card" ? x.bg || "#b9f3d0" : x.image ? `center / cover url(${x.image})` : "linear-gradient(135deg, #7a3ea1, #2f6fde)" }} />}
          onRemove={() => set(items.filter((_, j) => j !== i))}
          removeLabel={t.removeBanner}
          note={hasWords(x.button) && !x.link?.trim() && !shopNow ? <button type="button" onClick={(e) => openFlagged(e.currentTarget)} className={flagCls}><span aria-hidden>⚠</span>{hiddenWords[lang]}</button> : undefined}
        >
          <IfChoices value={x.variant ?? "photo"} options={variants}>
            <Part lang={lang} label={popT[lang].bannerVariant}>
              <Seg lang={lang} value={x.variant ?? "photo"} onChange={(variant) => edit(i, { variant })} options={variants} />
            </Part>
          </IfChoices>
          {x.variant === "card" && (
            <FromTheme.Provider value="lamma">
              <Part lang={lang} label={popT[lang].cardColor}>
                <FillPicker lang={lang} value={x.bg ?? ""} fallback="#b9f3d0" onChange={(bg) => edit(i, { bg })} label={popT[lang].cardColor} list={popPastels} />
              </Part>
              <div className="space-y-3">
                <p className="flex items-center gap-1 text-sm font-semibold">{popT[lang].morePics}<ThemeMark lang={lang} theme="lamma" /></p>
                <p className="text-xs leading-relaxed text-muted">{popT[lang].morePicsHint}</p>
                {(x.images ?? []).map((img, k) => (
                  <div key={k} className="space-y-2 rounded-xl border border-fg/10 p-2.5">
                    <PhotoPicker lang={lang} value={img} onChange={(v) => edit(i, { images: (x.images ?? []).map((y, j) => (j === k ? v : y)), imagesPos: (x.imagesPos ?? []).map((y, j) => (j === k ? undefined : y)) })} max={1200} />
                    <PictureMover lang={lang} image={img} value={x.imagesPos?.[k]} onChange={(pos) => edit(i, { imagesPos: Array.from({ length: Math.max(k + 1, (x.imagesPos ?? []).length) }, (_, j) => (j === k ? pos : x.imagesPos?.[j])) })} fill ratio="3 / 4" radius="14px" />
                    <button type="button" onClick={() => edit(i, { images: (x.images ?? []).filter((_, j) => j !== k), imagesPos: (x.imagesPos ?? []).filter((_, j) => j !== k) })} className="text-xs font-semibold text-rose-600 hover:underline">{popT[lang].removePic}</button>
                  </div>
                ))}
                <AddLimited compact count={(x.images ?? []).length} max={3} label={popT[lang].addPic} words={limitWords[lang].pictures} onAdd={() => edit(i, { images: [...(x.images ?? []), ""] })} />
              </div>
                      <Part lang={lang} label={popT[lang].shape}>
                <Seg value={x.shape ?? "arch"} onChange={(shape) => edit(i, { shape })} options={[{ key: "arch", label: popT[lang].shapeArch }, { key: "tilt", label: popT[lang].shapeTilt }]} />
              </Part>
            </FromTheme.Provider>
          )}
          <Field label={listB[lang].bannerPic}>
            <div className="space-y-3">
              <PhotoPicker lang={lang} value={x.image} onChange={(image) => edit(i, { image, pos: undefined })} max={1600} />
              <PictureMover lang={lang} image={x.image} value={x.pos} onChange={(pos) => edit(i, { pos })} ratio={x.variant === "card" ? "3 / 4" : "16 / 9"} radius={x.variant === "card" ? (x.shape === "tilt" ? "20px" : "999px 999px 20px 20px") : "12px"} />
            </div>
          </Field>
          {/* every part of the banner on its own: its box, and its own options behind the ▾ */}
          <div className="divide-y divide-fg/10 [&>*]:py-4">
            <Part lang={lang} label={t.bannerTitle} more={
              <>
                <StyleBar lang={lang} value={x.styles?.title} onChange={(v) => edit(i, { styles: { ...(x.styles ?? {}), title: v } })} boldNow />
                <Field label={lx.bannerFont}>
                  <Seg value={x.font ?? "default"} onChange={(font) => edit(i, { font })} options={fonts} />
                </Field>
                <Stepper lang={lang} label={lx.titleSize} value={x.titleSize ?? (x.variant === "card" ? 64 : 84)} auto={x.titleSize === undefined} min={20} max={200} onChange={(titleSize) => edit(i, { titleSize })} onReset={() => edit(i, { titleSize: undefined })} />
                <ColorChip lang={lang} label={lx.bannerTitleColor} value={x.titleColor} auto={x.variant === "card" ? textNow : bannerInk(x, page.primary, storeColor)} onChange={(titleColor) => edit(i, { titleColor })} onReset={() => edit(i, { titleColor: undefined })} on={bannerSurface(x, page.primary, storeColor)} />
              </>
            }>
              <input value={x.title?.[lang] ?? ""} onChange={(e) => bi(i, "title", e.target.value)} placeholder={listB[lang].bannerTitlePh} aria-label={t.bannerTitle} maxLength={60} className={`${input} h-10`} />
              <CharCount value={x.title?.[lang] ?? ""} text={x.title} max={60} />
              <RudeNote lang={lang} text={x.title?.[lang]} />
            </Part>
            <Part lang={lang} label={t.bannerText} more={
              <>
                <StyleBar lang={lang} value={x.styles?.text} onChange={(v) => edit(i, { styles: { ...(x.styles ?? {}), text: v } })} boldNow={false} />
                <Field label={lx.bannerTextFont}>
                  <Seg value={x.textFont ?? "default"} onChange={(textFont) => edit(i, { textFont })} options={fonts} />
                </Field>
                <Stepper lang={lang} label={lx.textSize} value={x.textSize ?? (x.textFont && x.textFont !== "default" ? 20 : 15)} auto={x.textSize === undefined} min={10} max={60} onChange={(textSize) => edit(i, { textSize })} onReset={() => edit(i, { textSize: undefined })} />
                <ColorChip lang={lang} label={lx.bannerTextColor} value={x.textColor} auto={x.variant === "card" ? textNow : bannerInk(x, page.primary, storeColor)} onChange={(textColor) => edit(i, { textColor })} onReset={() => edit(i, { textColor: undefined })} on={bannerSurface(x, page.primary, storeColor)} />
              </>
            }>
              <textarea value={x.text?.[lang] ?? ""} onChange={(e) => bi(i, "text", e.target.value)} placeholder={listB[lang].bannerTextPh} aria-label={t.bannerText} rows={2} maxLength={140} className={`${input} resize-none py-2.5`} />
              <CharCount value={x.text?.[lang] ?? ""} text={x.text} max={140} />
              <RudeNote lang={lang} text={x.text?.[lang]} />
            </Part>
            <Part lang={lang} label={lx.bannerEyebrow} more={
              <>
                <StyleBar lang={lang} value={x.styles?.eyebrow} onChange={(v) => edit(i, { styles: { ...(x.styles ?? {}), eyebrow: v } })} boldNow />
                {(x.variant === "card" || (x.panel !== "light" && x.panel !== "dark")) && <Stepper lang={lang} label={popT[lang].eyebrowSize} value={x.eyebrowSize ?? (x.variant === "card" ? 24 : 13)} auto={x.eyebrowSize === undefined} min={10} max={60} onChange={(eyebrowSize) => edit(i, { eyebrowSize })} onReset={() => edit(i, { eyebrowSize: undefined })} />}
                <ColorChip lang={lang} label={lx.bannerEyebrowColor} value={x.eyebrowColor} auto={x.variant === "card" ? textNow : x.panel === "light" || x.panel === "dark" ? page.accent : bannerInk(x, page.primary, storeColor)} onChange={(eyebrowColor) => edit(i, { eyebrowColor })} onReset={() => edit(i, { eyebrowColor: undefined })} on={bannerSurface(x, page.primary, storeColor)} />
              </>
            }>
              <input value={x.eyebrow?.[lang] ?? ""} onChange={(e) => bi(i, "eyebrow", e.target.value)} placeholder={listB[lang].bannerEyebrowPh} aria-label={lx.bannerEyebrow} maxLength={40} className={`${input} h-10`} />
              <CharCount value={x.eyebrow?.[lang] ?? ""} text={x.eyebrow} max={40} />
              <RudeNote lang={lang} text={x.eyebrow?.[lang]} />
            </Part>
            <Part lang={lang} label={t.bannerButton} flag={hasWords(x.button) && !x.link?.trim() && !shopNow ? hiddenWords[lang] : undefined} more={
              <>
                <Blocked when={x.variant === "card"} why={why(lang, `يعمل فقط مع «${popT[lang].variantPhoto}» (من «${popT[lang].bannerVariant}»).`, `Works only with “${popT[lang].variantPhoto}” (in “${popT[lang].bannerVariant}”).`)}>
                  <Field label={lx.bannerButtonStyle}>
                    <Seg value={x.buttonStyle ?? "filled"} onChange={(buttonStyle) => edit(i, { buttonStyle })} options={[{ key: "filled", label: lx.btnFilled }, { key: "outline", label: lx.btnOutline }]} />
                  </Field>
                </Blocked>
                <ColorChip lang={lang} label={lx.bannerButtonColor} value={x.accent} onChange={(accent) => edit(i, { accent })} onReset={() => edit(i, { accent: undefined })} on={x.variant !== "card" && x.buttonStyle === "outline" ? bannerSurface(x, page.primary, storeColor) : undefined} />
              </>
            }>
              <input value={x.button?.[lang] ?? ""} onChange={(e) => bi(i, "button", e.target.value)} placeholder={listB[lang].bannerButtonPh} aria-label={t.bannerButton} maxLength={30} className={`${input} h-10`} />
              <CharCount value={x.button?.[lang] ?? ""} text={x.button} max={30} />
              <RudeNote lang={lang} text={x.button?.[lang]} />
              {/* no link of his: all the products, as the cover's button (decision #39), and the picker says so */}
              <Leads lang={lang} label={t.bannerLink} value={x.link?.trim() || shopNow} onChange={(link) => edit(i, { link })} words={x.button} />
            </Part>
            <Blocked when={x.variant === "card"} why={why(lang, `يعمل فقط مع «${popT[lang].variantPhoto}» (من «${popT[lang].bannerVariant}»).`, `Works only with “${popT[lang].variantPhoto}” (in “${popT[lang].bannerVariant}”).`)}>
              <div className="space-y-3">
                <Part lang={lang} label={lx.bannerPanel}>
                  <Seg value={x.panel ?? "none"} cols={3} onChange={(panel) => edit(i, { panel })} options={[{ key: "none", label: lx.panelNone }, { key: "light", label: lx.panelLight }, { key: "dark", label: lx.panelDark }]} />
                </Part>
                <Blocked when={!(x.panel === "light" || x.panel === "dark")} why={why(lang, `لا يعمل مع «${lx.panelNone}» (من «${lx.bannerPanel}»).`, `Doesn't work with “${lx.panelNone}” (in “${lx.bannerPanel}”).`)}>
                  <div className="space-y-3">
                    <Part lang={lang} label={lx.bannerPanelColor}>
                      <ColorPicker value={x.panelColor || (x.panel === "dark" ? "#12100d" : "#fff5f8")} onChange={(panelColor) => edit(i, { panelColor })} label={lx.bannerPanelColor} bad={dc[lang].identity.hexBad} list={["#ffffff", "#f4efe6", "#1f0433", "#ae72ff", "#b03a5b"]} />
                      {x.panelColor && (
                        <button type="button" onClick={() => edit(i, { panelColor: "" })} className="mt-2 text-sm font-semibold text-primary hover:underline">{lx.bannerPanelAuto}</button>
                      )}
                    </Part>
                    <Part lang={lang} label={lx.bannerPosition}>
                      <Seg value={x.position ?? "top-start"} onChange={(position) => edit(i, { position })} options={[{ key: "top-start", label: lx.posTopStart }, { key: "top-end", label: lx.posTopEnd }, { key: "bottom-start", label: lx.posBottomStart }, { key: "bottom-end", label: lx.posBottomEnd }, { key: "center", label: popT[lang].bannerCenter }]} />
                    </Part>
                  </div>
                </Blocked>
                {/* with no panel the words sit at the bottom of the picture, or in the middle */}
                <Blocked when={(x.panel ?? "none") !== "none"} why={why(lang, `يعمل فقط مع «${lx.panelNone}» (من «${lx.bannerPanel}»).`, `Works only with “${lx.panelNone}” (in “${lx.bannerPanel}”).`)}>
                  <Part lang={lang} label={popT[lang].heroTextPos}>
                    <Seg value={x.position === "center" ? "center" : "bottom-start"} onChange={(position) => edit(i, { position })} options={[{ key: "bottom-start", label: lx.posBottomStart }, { key: "center", label: popT[lang].bannerCenter }]} />
                  </Part>
                </Blocked>
              </div>
            </Blocked>
          </div>
        </ItemCard>
      ))}
      </ItemList>

      {/* up to 12 (what a saved design keeps); three sit in a row and the rest go on the next rows */}
      <AddLimited count={items.length} max={12} label={t.addBanner} words={limitWords[lang].banners} onAdd={() => set([...items, { ...newBanner(), variant: items[items.length - 1]?.variant }])} />
      <p className="flex items-start gap-1.5 text-xs text-muted">
        <svg viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9h16M9 4v16" /></svg>
        <span><b className="font-semibold text-fg">{t.sizeLabel}:</b> {t.bannersSpec}</span>
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Notes ribbon: a dark strip of short words                          */
/* ------------------------------------------------------------------ */

type RibbonEl = Extract<SectionConfig, { type: "ribbon" }>;

function RibbonForm({ lang, s, onChange }: { lang: Lang; s: RibbonEl; onChange: (s: SectionConfig) => void }) {
  const lx = dc[lang].luxe;
  const items = s.settings.items ?? [];
  const set = (patch: Partial<RibbonEl["settings"]>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{lx.ribbonHint}</p>
      <ol className="space-y-2">
        {items.map((w, i) => (
          <li key={i} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <input value={w[lang] ?? ""} onChange={(e) => set({ items: items.map((x, j) => (j === i ? { ...x, [lang]: e.target.value } : x)) })} placeholder={lx.ribbonWord} aria-label={lx.ribbonWord} maxLength={120} className={`${input} h-10`} />
              <CharCount value={w[lang] ?? ""} text={w} max={120} />
              <RudeNote lang={lang} text={w[lang]} />
            </div>
            <button type="button" className={`${roundBtnSm} mt-1.5 hover:!text-rose-600`} onClick={() => set({ items: items.filter((_, j) => j !== i) })} aria-label={lx.ribbonRemove} title={lx.ribbonRemove}>{ic.trash}</button>
          </li>
        ))}
      </ol>
      <AddLimited count={items.length} max={12} label={lx.ribbonAdd} words={limitWords[lang].words} onAdd={() => set({ items: [...items, { en: "", ar: "" }] })} />
      <Part lang={lang} label={lx.ribbonMotion}>
        <Seg lang={lang} value={s.settings.motion ?? "move"} onChange={(motion) => set({ motion })} options={[{ key: "move", label: lx.ribbonMove }, { key: "still", label: lx.ribbonStill }]} />
        <p className="mt-1.5 text-xs text-muted">{s.settings.motion === "still" ? lx.ribbonStillHint : lx.ribbonMoveHint}</p>
      </Part>
      <Blocked when={s.settings.motion === "still"} why={why(lang, `يعمل فقط مع «${lx.ribbonMove}» (من «${lx.ribbonMotion}»).`, `Works only with “${lx.ribbonMove}” (in “${lx.ribbonMotion}”).`)}>
        <Part lang={lang} label={lx.ribbonSpeed}>
          <Seg lang={lang} value={s.settings.speed ?? "normal"} onChange={(speed) => set({ speed })} cols={3} options={[{ key: "slow", label: lx.ribbonSlow }, { key: "normal", label: lx.ribbonNormal }, { key: "fast", label: lx.ribbonFast }]} />
        </Part>
      </Blocked>
      <Stepper lang={lang} label={lx.ribbonSize} value={s.settings.size ?? 18} auto={s.settings.size === undefined} min={12} max={120} onChange={(size) => set({ size })} onReset={() => set({ size: undefined })} />
      <Part lang={lang} label={lx.ribbonBg}>
        <FillPicker lang={lang} value={s.settings.background} fallback="#1f0433" onChange={(background) => set({ background })} label={lx.ribbonBg} list={["#1f0433", "#3c1c54", "#ffffff"]} />
      </Part>
      <Part lang={lang} label={lx.ribbonText}>
        <ColorPicker value={s.settings.color} onChange={(color) => set({ color })} label={lx.ribbonText} bad={dc[lang].identity.hexBad} list={["#dcc6ff", "#ffffff", "#c9a46a", "#1f0433"]} />
        {/* hard to read on his band: one color gives way to an automatic one, a gradient keeps his (decision #23) */}
        <Bad show={!!s.settings.color && !!s.settings.background && !readsOn(s.settings.color, s.settings.background)} text={isGradient(s.settings.background) ? popT[lang].lowContrastKept : popT[lang].lowContrast} />
      </Part>
    </>
  );
}

/** A small amber note that appears when a choice may make the store harder to use. */
function Tip({ text }: { text: string }) {
  return (
    <p role="note" className="flex items-start gap-2 rounded-xl bg-amber-500/12 px-3 py-2.5 text-xs leading-relaxed text-amber-800">
      <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 3 2.500 20h19L12 3ZM12 10v4.500M12 17.500v.01" />
      </svg>
      {text}
    </p>
  );
}


/* ------------------------------------------------------------------ */
/*  Colored chips                                                      */
/* ------------------------------------------------------------------ */

type ChipsEl = Extract<SectionConfig, { type: "chips" }>;

function ChipsForm({ lang, s, onChange }: { lang: Lang; s: ChipsEl; onChange: (s: SectionConfig) => void }) {
  const pp = popT[lang];
  const t = dc[lang];
  const items = s.settings.items ?? [];
  const [dragAt, setDragAt] = useState<number | null>(null);
  const [overAt, setOverAt] = useState<number | null>(null);
  /* a card is only pulled by its handle, so the text fields and the color keep working with the mouse */
  const [handle, setHandle] = useState<number | null>(null);
  const set = (next: ChipsEl["settings"]["items"]) => onChange({ ...s, settings: { ...s.settings, items: next } });
  const setRule = (patch: Partial<ChipsEl["settings"]>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
  const edit = (i: number, patch: Partial<ChipsEl["settings"]["items"][number]>) => set(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  /* Moves the button at `from` to the place `to` */
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    set(next);
  };
  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{pp.chipsHint}</p>
      <p className="text-xs leading-relaxed text-muted">{pp.chipMove}</p>
      <ItemList>
      {items.map((x, i) => (
        <div
          key={x.key ?? i}
          draggable={handle === i}
          onDragStart={(e) => {
            setDragAt(i);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setOverAt(i);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (dragAt !== null) move(dragAt, i);
            setDragAt(null);
            setOverAt(null);
          }}
          onDragEnd={() => {
            setDragAt(null);
            setOverAt(null);
            setHandle(null);
          }}
          className={`rounded-2xl transition ${overAt === i && dragAt !== null && dragAt !== i ? "ring-2 ring-primary/50" : ""} ${dragAt === i ? "opacity-40" : ""}`}
        >
          <ItemCard
            lang={lang}
            name={x.label[lang]?.trim() || x.label[lang === "ar" ? "en" : "ar"]}
            empty={listB[lang].newChip}
            icon={<span aria-hidden className="h-5 w-5 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: x.color }} />}
            extra={
              <span aria-hidden title={t.actions.drag} onMouseDown={() => setHandle(i)} onMouseUp={() => setHandle(null)} className="-ms-1 grid h-7 w-6 shrink-0 cursor-grab place-items-center text-muted/70 active:cursor-grabbing">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><circle cx="9" cy="6" r="1.500" /><circle cx="15" cy="6" r="1.500" /><circle cx="9" cy="12" r="1.500" /><circle cx="15" cy="12" r="1.500" /><circle cx="9" cy="18" r="1.500" /><circle cx="15" cy="18" r="1.500" /></svg>
              </span>
            }
            onRemove={() => set(items.filter((_, j) => j !== i))}
            removeLabel={pp.chipRemove}
            note={hasWords(x.label) && !x.link?.trim() ? <button type="button" onClick={(e) => openFlagged(e.currentTarget)} className={flagCls}><span aria-hidden>⚠</span>{hiddenWords[lang]}</button> : undefined}
          >
            <Field label={pp.chipLabel}>
              <input value={x.label[lang] ?? ""} onChange={(e) => edit(i, { label: { ...x.label, [lang]: e.target.value } })} placeholder={listB[lang].chipPh} aria-label={pp.chipLabel} maxLength={24} className={`${input} h-10`} />
              <CharCount value={x.label[lang] ?? ""} text={x.label} max={24} />
              <RudeNote lang={lang} text={x.label[lang]} />
            </Field>
            <Part lang={lang} label={pp.chipColor}>
              <ColorPicker value={x.color} onChange={(color) => edit(i, { color })} label={pp.chipColor} bad={dc[lang].identity.hexBad} list={popPastels} />
            </Part>
            <Part lang={lang} label={pp.chipLink} flag={hasWords(x.label) && !x.link?.trim() ? hiddenWords[lang] : undefined}>
              <div data-leads={hasWords(x.label) && !x.link?.trim() ? "hidden" : undefined}>
                <LinkPicker lang={lang} value={x.link} onChange={(link) => edit(i, { link })} label={pp.chipLink} />
              </div>
            </Part>
          </ItemCard>
        </div>
      ))}
      </ItemList>
      <AddLimited count={items.length} max={8} label={pp.chipAdd} words={limitWords[lang].buttons} onAdd={() => set([...items, newChip(items.length, newKey())])} />

      <div className="space-y-3 rounded-xl bg-soft/70 p-3">
        <p className="text-sm font-semibold">{pp.chipRules}</p>
        <Part lang={lang} label={pp.chipAlign}>
          <Seg value={s.settings.align ?? "center"} cols={3} onChange={(align) => setRule({ align })} options={[{ key: "start", label: pp.alStart }, { key: "center", label: pp.alCenter }, { key: "end", label: pp.alEnd }]} />
        </Part>
        <Part lang={lang} label={pp.chipSize}>
          <Seg value={s.settings.size ?? "md"} cols={3} onChange={(size) => setRule({ size })} options={[{ key: "sm", label: pp.szS }, { key: "md", label: pp.szM }, { key: "lg", label: pp.szL }]} />
        </Part>
        <Toggle on={s.settings.tilt !== false} onChange={(tilt) => setRule({ tilt })} label={pp.chipTilt} />
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Newsletter                                                         */
/* ------------------------------------------------------------------ */

type NewsEl = Extract<SectionConfig, { type: "newsletter" }>;

/* The newsletter block inside the footer */
const footSignT = {
  ar: { on: "داخل تذييل الصفحة", hint: "يظهر صندوق الاشتراك أعلى تذييل الصفحة في كل صفحات المتجر، بدل مكانه في الصفحة الرئيسية.", footerColors: "ألوان التذييل", welcome: "نافذة ترحيب عند أول زيارة", welcomeHint: "يظهر صندوق الاشتراك نافذةً منبثقة بعد ثوانٍ من أول زيارة للعميل (مرة واحدة)، بدل مكانه في الصفحة الرئيسية." },
  en: { on: "Inside the footer", hint: "The sign-up box shows at the top of the footer on every page of the store, instead of its place on the home page.", footerColors: "The footer's colors", welcome: "Welcome pop-up on a first visit", welcomeHint: "The sign-up box pops up a few seconds into a customer's first visit (once), instead of its place on the home page." },
} as const;
function NewsletterForm({ lang, s, home, onChange, text }: { lang: Lang; s: NewsEl; /* a block of the home page: only there can it sit inside the footer or pop up (config.ts drawnWhere) */ home: boolean; onChange: (s: SectionConfig) => void; text: (v: { en: string; ar: string }, set: (b: { en: string; ar: string }) => void, label: string, area?: boolean, field?: string, more?: React.ReactNode) => React.ReactNode }) {
  const pp = popT[lang];
  const set = (patch: Partial<NewsEl["settings"]>) => onChange({ ...s, settings: { ...s.settings, ...patch } });
  const st = s.settings;
  /* inside the footer as the store draws it: a page's own sign-up never is (it is drawn in its place there) */
  const inFoot = home && !!st.inFooter;
  return (
    <>
      <p className="text-xs leading-relaxed text-muted">{pp.nHint}</p>
      {/* «داخل تذييل الصفحة» and «نافذة ترحيب»: only for a sign-up of the home page (they do nothing on a page's blocks) */}
      {/* «داخل تذييل الصفحة»: the block moves to the top of the footer, in the footer's colors at first */}
      {home && <div>
        <Toggle on={!!st.inFooter} onChange={(on) => set(on ? { inFooter: true, welcome: false, background: "" } : { inFooter: false, background: st.background || "#2b1b47" })} label={footSignT[lang].on} />
        <p className="mt-1 text-xs leading-relaxed text-muted">{footSignT[lang].hint}</p>
      </div>}
      {/* «نافذة ترحيب»: the block pops up once on a shopper's first visit instead of sitting on the home page */}
      {home && <div>
        <Toggle on={!!st.welcome} onChange={(on) => set(on ? { welcome: true, inFooter: false, background: st.background || "#2b1b47" } : { welcome: false })} label={footSignT[lang].welcome} />
        <p className="mt-1 text-xs leading-relaxed text-muted">{footSignT[lang].welcomeHint}</p>
      </div>}
      {text(st.title, (title) => set({ title }), pp.nTitle, false, "title")}
      {/* the store colours the word only where the title has it as typed: say so when it doesn't (designer notes) */}
      {text(st.accentWord, (accentWord) => set({ accentWord }), pp.nAccent, false, undefined, (st.accentWord?.[lang] ?? "").trim() && !(st.title?.[lang] ?? "").includes((st.accentWord?.[lang] ?? "").trim()) ? (
        <p role="status" className="text-xs font-semibold text-amber-700">{lang === "ar" ? "هذه الكلمة ليست في العنوان، فلا يتلوّن شيء. اكتبها كما هي في العنوان." : "This word isn't in the title, so nothing is coloured. Type it as it is in the title."}</p>
      ) : undefined)}
      {/* a sentence, not a name: a text box like the other paragraphs (the 60-letter line cut it mid-word: "...special of") */}
      {text(st.text, (t) => set({ text: t }), pp.nText, true, "text", <SubFontField lang={lang} value={s.subFont} onChange={(subFont) => onChange({ ...s, subFont })} />)}
      {text(st.button, (button) => set({ button }), pp.nButton)}
      {text(st.placeholder, (placeholder) => set({ placeholder }), pp.nPlaceholder)}
      {text(st.thanks, (thanks) => set({ thanks }), pp.nThanks, true)}
      <Part lang={lang} label={pp.nBg}>
        <div className="space-y-3">
          {inFoot && <Seg value={st.background ? "own" : "footer"} onChange={(k) => set({ background: k === "footer" ? "" : "#2b1b47" })} options={[{ key: "footer", label: footSignT[lang].footerColors }, { key: "own", label: pp.pickColor }]} />}
          {(!inFoot || !!st.background) && <FillPicker lang={lang} value={st.background} fallback="#2b1b47" onChange={(background) => set({ background })} label={pp.nBg} list={["#2b1b47", "#ae72ff", "#ffffff"]} />}
        </div>
      </Part>
      <Part lang={lang} label={pp.nAccentColor}>
        <ColorPicker value={st.accent} onChange={(accent) => set({ accent })} label={pp.nAccentColor} bad={dc[lang].identity.hexBad} list={["#ffe36e", "#ff8fb1", "#9eec98", "#c9b6ff", "#ffffff"]} />
        {/* hard to read on his band: one color gives way to an automatic one, a gradient keeps his (decision #23) */}
        <Bad show={!!st.accent && !!st.background && !readsOn(st.accent, st.background)} text={isGradient(st.background) ? popT[lang].lowContrastKept : popT[lang].lowContrast} />
      </Part>
      <Part lang={lang} label={pp.nAfter}>
        <Seg value={st.after ?? "message"} onChange={(after) => set({ after })} options={[{ key: "message", label: pp.nAfterMsg }, { key: "link", label: pp.nAfterLink }, { key: "popup", label: pp.nAfterPop }]} cols={1} />
      </Part>
      {st.after === "link" && <LinkPicker lang={lang} value={st.link ?? ""} onChange={(link) => set({ link })} label={pp.nAfter} />}
      {st.after === "popup" && (() => {
        const pop = st.popup ?? { title: { en: "You are in!", ar: "شكرًا لانضمامك!" }, text: st.thanks, button: { en: "Great", ar: "تمام" }, background: "#ffffff", accent: st.buttonColor };
        const setPop = (patch: Partial<typeof pop>) => set({ popup: { ...pop, ...patch } });
        return (
          <div className="space-y-4 rounded-xl bg-soft/70 p-3">
            <p className="text-xs leading-relaxed text-muted">{pp.popHint}</p>
            {text(pop.title, (title) => setPop({ title }), pp.popTitle, false, "popup")}
            {text(pop.text, (t) => setPop({ text: t }), pp.popText, true, "popup", <SubFontField lang={lang} value={pop.textFont} onChange={(textFont) => setPop({ textFont })} />)}
            {text(pop.button, (button) => setPop({ button }), pp.popButton, false, "popup")}
            <Part lang={lang} label={pp.popBg} field="popup">
              <FillPicker lang={lang} value={pop.background} fallback="#ffffff" onChange={(background) => setPop({ background })} label={pp.popBg} list={["#ffffff", "#dcc6ff", "#ffe36e", "#2b1b47"]} />
            </Part>
            <Part lang={lang} label={pp.popAccent} field="popup">
              <ColorPicker value={pop.accent} onChange={(accent) => setPop({ accent })} label={pp.popAccent} bad={dc[lang].identity.hexBad} list={["#ffe36e", "#ff8fb1", "#9eec98", "#c9b6ff", "#ffffff"]} />
            </Part>
            <Part lang={lang} label={pp.popPic} field="popup">
              <PhotoPicker lang={lang} value={pop.image ?? ""} onChange={(image) => setPop({ image, imagePos: undefined })} max={1000} />
              <PictureMover lang={lang} image={pop.image ?? ""} value={pop.imagePos} onChange={(imagePos) => setPop({ imagePos })} fill ratio="12 / 5" radius="12px" />
            </Part>
          </div>
        );
      })()}
      <SubscribersBox lang={lang} />
      <Part lang={lang} label={pp.nButtonColor}>
        <ColorPicker value={st.buttonColor} onChange={(buttonColor) => set({ buttonColor })} label={pp.nButtonColor} bad={dc[lang].identity.hexBad} list={["#ffe36e", "#ff8fb1", "#ae72ff", "#ffffff"]} />
      </Part>
    </>
  );
}


/* ------------------------------------------------------------------ */
/*  The store menu (the burger button): what it shows, and in which order */
/* ------------------------------------------------------------------ */

function DrawerItemsForm({ lang, cfg, setCfg }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg }) {
  const pp = popT[lang];
  /* categories are a kind of link only while Diwan's switch offers them (the help names the kinds the picker has) */
  const catsOn = usePublicSettings().mega_menu.on;
  const t = dc[lang];
  const items = cfg.drawer.items;
  const [dragAt, setDragAt] = useState<number | null>(null);
  const [overAt, setOverAt] = useState<number | null>(null);
  const [handle, setHandle] = useState<number | null>(null);
  const names = { categories: pp.dCategories, pages: pp.dPages, links: pp.dLinks, custom: pp.dCustom };
  const storePages = useStorePages(useTextLang(lang));
  /* the store's categories as they are now (renamed or deleted in another tab: read again) */
  const cats = useStoreCategories(lang);
  const catList = useCategoryList();
  /* what each group would list in the store, with the key the store uses for it */
  const groupRows = (kind: (typeof items)[number]["kind"]): { key: string; title: string; on?: boolean }[] => {
    if (kind === "categories") return menuCategories(cats).map((c) => ({ key: c, title: c }));
    if (kind === "pages") return storePages.map((p) => ({ key: String(p.id), title: p.title }));
    if (kind === "links") return cfg.nav.links.map((l, i) => ({ key: String(i), title: l[lang]?.trim() || l[lang === "ar" ? "en" : "ar"]?.trim() || `#${i + 1}` }));
    return (cfg.drawer.custom ?? []).map((x) => ({ key: x.id, title: x.label[lang]?.trim() || x.label[lang === "ar" ? "en" : "ar"]?.trim() || "…", on: x.visible }));
  };
  /* his own links have their own switch, so ticking one here is that switch; the other groups keep a list of what is left out */
  const include = (i: number, kind: (typeof items)[number]["kind"], key: string, on: boolean) => {
    if (kind === "custom") return setCfg((c) => ({ ...c, drawer: { ...c.drawer, custom: (c.drawer.custom ?? []).map((x) => (x.id === key ? { ...x, visible: on } : x)) } }));
    set(items.map((x, j) => (j === i ? { ...x, hidden: on ? (x.hidden ?? []).filter((k) => !sameRow(kind, k, key)) : [...(x.hidden ?? []), key] } : x)));
  };
  /* the "Other" group is one group in both languages («أخرى» / "Other"), as on the store */
  const sameRow = (kind: (typeof items)[number]["kind"], a: string, b: string) => a === b || (kind === "categories" && ((isOther(a) && isOther(b)) || sameCategory(a, b, catList)));
  const set = (next: typeof items) => setCfg((c) => ({ ...c, drawer: { ...c.drawer, items: next } }));
  const move = (from: number, to: number) => {
    if (from === to) return;
    const next = [...items];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    set(next);
  };
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{pp.drawerTitle}</p>
      <p className="text-xs leading-relaxed text-muted">{pp.drawerHint}</p>
      <ItemList>
      {items.map((it, i) => (
        <div
          key={it.kind}
          draggable={handle === i}
          onDragStart={(e) => {
            setDragAt(i);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setOverAt(i);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (dragAt !== null) move(dragAt, i);
            setDragAt(null);
            setOverAt(null);
          }}
          onDragEnd={() => {
            setDragAt(null);
            setOverAt(null);
            setHandle(null);
          }}
          className={`rounded-2xl transition ${overAt === i && dragAt !== null && dragAt !== i ? "ring-2 ring-primary/50" : ""} ${dragAt === i ? "opacity-40" : ""}`}
        >
          <ItemCard
            lang={lang}
            /* the heading customers see in the side menu (his own, else the usual one); where it comes from is said inside */
            name={it.title?.[lang]?.trim() || drawerHeading(it.kind, lang)}
            empty={drawerHeading(it.kind, lang)}
            extra={
              <span aria-hidden title={t.actions.drag} onMouseDown={() => setHandle(i)} onMouseUp={() => setHandle(null)} className="-ms-1 grid h-7 w-6 shrink-0 cursor-grab place-items-center text-muted/70 active:cursor-grabbing">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><circle cx="9" cy="6" r="1.500" /><circle cx="15" cy="6" r="1.500" /><circle cx="9" cy="12" r="1.500" /><circle cx="15" cy="12" r="1.500" /><circle cx="9" cy="18" r="1.500" /><circle cx="15" cy="18" r="1.500" /></svg>
              </span>
            }
            end={<OnOff on={drawerShows(it)} onChange={(visible) => set(items.map((x, j) => (j === i ? { ...x, visible, byHim: true } : x)))} label={it.title?.[lang]?.trim() || drawerHeading(it.kind, lang)} />}
          >
              <OrderRow lang={lang} i={i} n={items.length} move={move} />
              <Field label={pp.dName}>
                <input value={it.title?.[lang] ?? ""} onChange={(e) => set(items.map((x, j) => (j === i ? { ...x, title: { ...(x.title ?? { en: "", ar: "" }), [lang]: e.target.value } } : x)))} placeholder={`${listB[lang].examplePrefix} ${drawerHeading(it.kind, lang)}`} maxLength={40} className={`${input} h-10`} />
                <CharCount value={it.title?.[lang] ?? ""} text={it.title} max={40} />
                <RudeNote lang={lang} text={it.title?.[lang]} />
                <span className="mt-1 block text-[11px] text-muted">{names[it.kind]}</span>
              </Field>
              <div>
                <p className="mb-1.5 text-xs font-semibold text-fg/80">{pp.dIncludes[it.kind]}</p>
                {groupRows(it.kind).length === 0 ? (
                  <p className="text-xs text-muted">{it.kind === "links" ? pp.dEmptyLinks : pp.dEmpty}</p>
                ) : (
                  <ul className="divide-y divide-fg/10 rounded-lg border border-fg/10">
                    {groupRows(it.kind).map((r) => {
                      const on = it.kind === "custom" ? r.on : !(it.hidden ?? []).some((h) => sameRow(it.kind, h, r.key));
                      return (
                        <li key={r.key}>
                          <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm">
                            <input type="checkbox" checked={on} onChange={(e) => include(i, it.kind, r.key, e.target.checked)} className="h-4 w-4 accent-[rgb(var(--primary))]" />
                            <span className={`min-w-0 truncate ${on ? "" : "text-muted line-through"}`}>{r.title}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
          </ItemCard>
        </div>
      ))}
      </ItemList>
      <div className="pt-3">
        <OwnLinksForm lang={lang} tabs={cfg.drawer.custom ?? []} update={(fn) => setCfg((c) => ({ ...c, drawer: { ...c.drawer, custom: fn(c.drawer.custom ?? []) } }))} title={pp.menuLinksTitle} hint={pp.menuLinksHint(catsOn)} add={pp.menuLinkAdd} others={otherLinks(cfg, lang, "menu")} />
      </div>
    </div>
  );
}


/* ------------------------------------------------------------------ */
/*  The footer's own links ("Contact us"): words, a destination, a switch */
/* ------------------------------------------------------------------ */

/** A grip to drag a row by (mouse and touch). It only arms the row; letting go anywhere disarms it. */
function useGrip() {
  const [handle, setHandle] = useState<number | null>(null);
  useEffect(() => {
    const off = () => setHandle(null);
    window.addEventListener("pointerup", off);
    window.addEventListener("pointercancel", off);
    return () => {
      window.removeEventListener("pointerup", off);
      window.removeEventListener("pointercancel", off);
    };
  }, []);
  return [handle, setHandle] as const;
}

function Grip({ lang, onDown }: { lang: Lang; onDown: () => void }) {
  return (
    <span aria-hidden title={dc[lang].actions.drag} onPointerDown={onDown} className="grid h-7 w-6 shrink-0 cursor-grab touch-none place-items-center text-muted/70 active:cursor-grabbing">
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor"><circle cx="9" cy="6" r="1.500" /><circle cx="15" cy="6" r="1.500" /><circle cx="9" cy="12" r="1.500" /><circle cx="15" cy="12" r="1.500" /><circle cx="9" cy="18" r="1.500" /><circle cx="15" cy="18" r="1.500" /></svg>
    </span>
  );
}

/** "Order": move up / move down inside an item's card, as the cover backgrounds and banners have it: the way to reorder
    without dragging (keyboard, finger) */
function OrderRow({ lang, i, n, move }: { lang: Lang; i: number; n: number; move: (from: number, to: number) => void }) {
  const a = dc[lang].actions;
  if (n < 2) return null;
  return (
    <Field label={itemWords[lang].order}>
      <div className="flex gap-2">
        <button type="button" className={orderBtn} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={a.up} title={a.up}>{ic.up}{a.up}</button>
        <button type="button" className={orderBtn} disabled={i === n - 1} onClick={() => move(i, i + 1)} aria-label={a.down} title={a.down}>{ic.down}{a.down}</button>
      </div>
    </Field>
  );
}

/* ---------------- His own links: one editor for the menu, the footer links and his own footer columns ----------------
   The three lists stay apart in the design (each is drawn in its own place), but they are edited with the same rows, the same
   destination picker and the same checks, and a link made in one can be copied into another. */

type OwnLink = Tabs[number];
type LinkProblem = "target" | "web" | "page" | "outside" | null;

/** A link that stays inside the store: a page of it, a part of the page, or a category (the only kinds the sidebar opens) */
const insideLink = (raw: string, sections: string[]) => {
  const l = (raw ?? "").trim();
  return /^page:\d+$/.test(l) || sections.includes(l) || categoryOfLink(l) !== null || productOfLink(l) !== null;
};

/** What is wrong with where a link leads, by the rules the store follows when it draws it (see resolveLink in the storefront).
    `pages`: every page of his (null while they are still being read): a hidden one is there too (a page made from the picker
    starts hidden), and the picker says it is hidden (PageLink hiddenPageNote); only a page he no longer has is "gone". `sections`: the parts it can scroll to.
    `web` false: a list that leads only inside the store (the sidebar): any other link (a web address, an email or a phone
    from an older or imported design) is "outside", since the store does not show it there (StorefrontTheme). */
export function ownLinkProblem(raw: string, pages: number[] | null, sections: string[], web = true): LinkProblem {
  const l = (raw ?? "").trim();
  if (!l) return "target";
  const pg = /^page:(\d+)$/.exec(l);
  if (pg) return pages && !pages.includes(Number(pg[1])) ? "page" : null;
  if (sections.includes(l)) return null;
  /* a category he picked (one the store no longer has is marked by the picker itself) */
  if (categoryOfLink(l) !== null) return null;
  /* a product he picked (one the store no longer has is marked by the picker itself) */
  if (productOfLink(l) !== null) return null;
  if (!web) return "outside";
  if (/^(javascript|data|vbscript|file):/i.test(l)) return "web";
  if (/^(mailto|tel|sms|whatsapp):\S+$/i.test(l)) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l)) return null;
  if (/^\+?[\d\s\-().]+$/.test(l) && l.replace(/\D/g, "").length >= 7) return null;
  /* a web address, by the same check as every other link of the footer */
  return okWeb(l) ? null : "web";
}

/* a link to a part of the page customers don't see (switched off, or nothing in it yet): the store leaves it out of the
   header, the side menu and the footer (the header's NavigationForm says the same on its links) */
const ownLinkUnseen = { en: "Hidden from customers: the section it leads to is hidden or empty.", ar: "مخفي عن العملاء: القسم الذي يقود إليه مخفي أو فارغ." };
/** The designer's side of the store's one rule for a link to a block of the home page (categoryLinks.ts partLinkShows,
    StorefrontTheme partShows), so a note never says "hidden" on a link customers see: whether customers miss the link,
    asked with the blocks of LinkTargets (switched off or empty: the store's own check, emptyForCustomers) and the
    store's categories, so a link whose words name one (the store keeps it: it opens that category's page) is never
    marked. Read by the header's links (NavigationForm) and every own-links list (the footer, its columns, the side menu). */
function useLinkUnseen(lang: Lang) {
  const targets = useContext(LinkTargets);
  const cats = useStoreCategories(lang);
  const list = useCategoryList();
  return (link: string | undefined, labels: (string | undefined)[]) => !partLinkShows(link, labels, (id) => !!targets.find((t) => t.id === id)?.hidden, cats, list);
}

/** A text of a link: only spaces count as nothing (the store would draw an empty link) */
const linkWords = (v: string) => (v.trim() ? v : "");

/** The other lists of his own links in this design, to copy a link from. `self`: the list being edited ("menu", "footer" or a column's id). */
function otherLinks(cfg: StorefrontConfig, lang: Lang, self: string): { key: string; from: string; links: Tabs }[] {
  const ol = dc[lang].ownLinks;
  const other = lang === "ar" ? "en" : "ar";
  const all = [
    { key: "menu", from: ol.fromMenu, links: cfg.drawer.custom ?? [] },
    { key: "footer", from: ol.fromFooter, links: cfg.footer.tabs ?? [] },
    ...footerColumns(cfg.footer).filter((c) => c.kind === "custom").map((c) => ({ key: c.id, from: `${ol.fromColumn}: ${c.title?.[lang]?.trim() || c.title?.[other]?.trim() || popT[lang].colUntitled}`, links: c.links ?? [] })),
  ];
  return all.filter((g) => g.key !== self).map((g) => ({ ...g, links: g.links.filter((x) => x && (x.label?.[lang]?.trim() || x.label?.[other]?.trim()) && x.link?.trim()) })).filter((g) => g.links.length);
}

/** A list of his own links. `update` gets the list as it is at that moment (never a stale copy). `others`: the other lists, to copy a link from. */
function OwnLinksForm({ lang, tabs, update, title, hint, add, others = [], web = true }: { lang: Lang; tabs: Tabs; update: (fn: (prev: Tabs) => Tabs) => void; title: string; hint: string; add: string; others?: { key: string; from: string; links: Tabs }[]; /* false: the links lead only inside the store (no web address), like the sidebar's */ web?: boolean }) {
  const pp = popT[lang];
  const ol = dc[lang].ownLinks;
  const other = lang === "ar" ? "en" : "ar";
  const [dragAt, setDragAt] = useState<number | null>(null);
  const [overAt, setOverAt] = useState<number | null>(null);
  const [handle, setHandle] = useGrip();
  /* the link whose trash was pressed: it asks before it goes */
  const [asking, setAsking] = useState<string | null>(null);
  /* the link just added: it opens so he can fill it */
  const [added, setAdded] = useState<string | null>(null);
  /* his pages, hidden ones too, read again when a link changes (a page can be made from the picker) */
  const [pages, setPages] = useState<number[] | null>(null);
  const targets = useContext(LinkTargets);
  const linkUnseen = useLinkUnseen(lang);
  const sections = targets.map((x) => x.id);
  const links = tabs.map((x) => x.link).join("|");
  useEffect(() => setPages(loadInfoPages().map((p) => p.id)), [links]);
  const edit = (id: string, patch: Partial<OwnLink>) => update((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const move = (from: number, to: number) => update((all) => reorder(all, from, to));
  /* a list that leads only inside the store (the sidebar) is offered only links that stay inside it */
  const copyable = others.map((g) => ({ ...g, links: g.links.filter((x) => (web || insideLink(x.link, sections)) && !tabs.some((y) => y.link.trim() === x.link.trim() && (y.label[lang] ?? "").trim() === (x.label[lang] ?? "").trim())) })).filter((g) => g.links.length);
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-xs leading-relaxed text-muted">{hint}</p>
      <ItemList>
      {tabs.map((x, i) => {
        const problem = ownLinkProblem(x.link, pages, sections, web);
        const noWords = !(x.label?.[lang] ?? "").trim() && !(x.label?.[other] ?? "").trim();
        /* set right, but customers don't see where it leads (the store leaves it out) */
        const unseen = !problem && !noWords && x.visible && linkUnseen(x.link, [x.label?.en, x.label?.ar]);
        return (
          <div
            key={x.id}
            data-own-link={x.id}
            draggable={handle === i}
            onDragStart={(e) => {
              setDragAt(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOverAt(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragAt !== null) move(dragAt, i);
              setDragAt(null);
              setOverAt(null);
            }}
            onDragEnd={() => {
              setDragAt(null);
              setOverAt(null);
              setHandle(null);
            }}
            className={`rounded-2xl transition [&:has(button[aria-expanded=true])>p]:hidden ${overAt === i && dragAt !== null && dragAt !== i ? "ring-2 ring-primary/50" : ""} ${dragAt === i ? "opacity-40" : ""} ${x.visible ? "" : "opacity-70"}`}
          >
            <ItemCard
              lang={lang}
              name={x.label?.[lang]?.trim() || x.label?.[other]}
              empty={listB[lang].newLink}
              force={added === x.id}
              extra={<Grip lang={lang} onDown={() => setHandle(i)} />}
              end={<OnOff on={x.visible} onChange={(visible) => edit(x.id, { visible })} label={pp.tabShow} />}
              onRemove={() => setAsking(x.id)}
              removeLabel={pp.tabRemove}
            >
              <Field label={pp.tabLabel}>
                <input value={x.label?.[lang] ?? ""} onChange={(e) => { const v = linkWords(e.target.value); update((all) => all.map((y) => (y.id === x.id ? { ...y, label: { ...y.label, [lang]: v } } : y))); }} placeholder={x.label?.[other]?.trim() || listB[lang].linkPh} aria-label={pp.tabLabel} aria-invalid={noWords} maxLength={30} className={`${input} h-10`} />
                <CharCount value={x.label?.[lang] ?? ""} text={x.label} max={30} />
                <RudeNote lang={lang} text={x.label?.[lang]} />
                {noWords && <p className="mt-1.5 text-xs font-semibold text-amber-700">{ol.labelEmpty}</p>}
              </Field>
              <LinkPicker lang={lang} value={x.link} onChange={(link) => edit(x.id, { link })} label={pp.tabWhere} web={web} labels={[x.label?.en, x.label?.ar]} />
              {problem === "target" && <p className="text-xs font-semibold text-amber-700">{pp.linkPickTarget}</p>}
              {problem === "web" && <p role="alert" className="text-xs font-semibold text-rose-600">{ol.webBad}</p>}
              {/* a page that is gone: the picker above says so in red (PageLink.tsx pageGone) */}
              {problem === "outside" && <p role="alert" className="text-xs font-semibold text-rose-600">{pp.linkOutside}</p>}
              {unseen && <p className="text-xs font-semibold text-amber-700">{ownLinkUnseen[lang]}</p>}
              {tabs.length > 1 && <MoveRow lang={lang} first={i === 0} last={i === tabs.length - 1} onMove={(d) => move(i, i + d)} />}
              {asking === x.id && <LinkAsk lang={lang} onYes={() => { update((all) => all.filter((y) => y.id !== x.id)); setAsking(null); }} onNo={() => setAsking(null)} />}
            </ItemCard>
            {/* a problem shows under the card while it is folded (open, it shows by its field) */}
            {(noWords || problem || unseen) && <p className="mt-1 px-3 text-[11px] font-semibold text-amber-700">{noWords ? ol.labelEmpty : problem === "target" ? pp.linkPickTarget : problem === "web" ? ol.webBad : problem === "outside" ? pp.linkOutside : problem === "page" ? ol.pageGone : ownLinkUnseen[lang]}</p>}
          </div>
        );
      })}
      </ItemList>
      <AddLimited count={tabs.length} max={8} label={add} words={limitWords[lang].links} onAdd={() => { const n = newTab(); setAdded(n.id); update((all) => [...all, n]); }} />
      {/* a link he already made in another list (the menu, the footer links, a column) comes over with its words and its destination */}
      {tabs.length < 8 && copyable.length > 0 && (
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-fg/80">{ol.reuse}</span>
          <select
            value=""
            aria-label={ol.reuse}
            onChange={(e) => {
              const [gi, li] = e.target.value.split(":").map(Number);
              const from = copyable[gi]?.links[li];
              if (from) update((all) => (all.length < 8 ? [...all, { id: newId("tab"), label: { en: from.label.en ?? "", ar: from.label.ar ?? "" }, link: from.link, visible: true }] : all));
            }}
            className={`${input} h-10`}
          >
            <option value="">{ol.reusePick}</option>
            {copyable.map((g, gi) => (
              <optgroup key={g.key} label={g.from}>
                {g.links.map((x, li) => (
                  <option key={x.id} value={`${gi}:${li}`}>{x.label[lang]?.trim() || x.label[other]?.trim()}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/* A new link starts with no words and nowhere to go: the row asks for both */
const newTab = (): OwnLink => ({ id: newId("tab"), label: { en: "", ar: "" }, link: "", visible: true });


/* ------------------------------------------------------------------ */
/*  The footer's columns: which ones, in which order, and his own       */
/* ------------------------------------------------------------------ */

function FooterColumnsForm({ lang, cfg, setCfg, go }: { lang: Lang; cfg: StorefrontConfig; setCfg: SetCfg; go: (b: FootBlock) => void }) {
  const pp = popT[lang];
  const t = dc[lang];
  const f = cfg.footer;
  const other = lang === "ar" ? "en" : "ar";
  const cols = footerColumns(f);
  const [dragAt, setDragAt] = useState<number | null>(null);
  const [overAt, setOverAt] = useState<number | null>(null);
  const [handle, setHandle] = useGrip();
  const [open, setOpen] = useState<string | null>(null);
  /* the custom column whose trash was pressed: it asks before it goes */
  const [asking, setAsking] = useState<string | null>(null);
  /* how many store pages asked to be in the footer */
  const [pagesIn, setPagesIn] = useState(0);
  useEffect(() => setPagesIn(loadInfoPages().filter((p) => p.published && p.footer).length), []);
  /* every change is made on the columns as they are at that moment */
  const setCols = (fn: (all: FooterColumn[]) => FooterColumn[]) => setCfg((c) => ({ ...c, footer: { ...c.footer, columns: fn(footerColumns(c.footer)) } }));
  const move = (from: number, to: number) => setCols((all) => reorder(all, from, to));
  const setTabs = (fn: (prev: Tabs) => Tabs) => setCfg((c) => ({ ...c, footer: { ...c.footer, tabs: fn(c.footer.tabs ?? []) } }));
  /* the part of the footer's screen where the content of each built-in column is edited */
  const contentOf: Partial<Record<FooterColumn["kind"], FootBlock>> = { pages: "links", contact: "contact", social: "social", licenses: "licenses" };
  const ownTabs = (f.tabs ?? []).filter((x) => x.visible).length;
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{pp.colsTitle}</p>
      <p className="text-xs leading-relaxed text-muted">{pp.colsHint}</p>
      <ItemList>
      {cols.map((col, i) => {
        const name = colName(f, col, lang);
        const on = colOn(f, col);
        const sub = contentOf[col.kind];
        return (
          <div
            key={col.id}
            draggable={handle === i}
            onDragStart={(e) => {
              setDragAt(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOverAt(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragAt !== null) move(dragAt, i);
              setDragAt(null);
              setOverAt(null);
            }}
            onDragEnd={() => {
              setDragAt(null);
              setOverAt(null);
              setHandle(null);
            }}
            className={`rounded-2xl transition ${overAt === i && dragAt !== null && dragAt !== i ? "ring-2 ring-primary/50" : ""} ${dragAt === i ? "opacity-40" : ""}`}
          >
            <ItemCard
              lang={lang}
              name={name}
              empty={pp.colUntitled}
              force={open === col.id}
              extra={<Grip lang={lang} onDown={() => setHandle(i)} />}
              end={<OnOff on={on} onChange={(v) => setCfg((c) => ({ ...c, footer: colTurn(c.footer, col.id, v) }))} label={name || pp.colUntitled} />}
              onRemove={col.kind === "custom" ? () => setAsking(col.id) : undefined}
              removeLabel={pp.colRemove}
            >
            <OrderRow lang={lang} i={i} n={cols.length} move={move} />
            {/* links, contact, social and licenses: their words are filled in their own part of the screen (its title is at the top there) */}
            {sub && (
              <button type="button" onClick={() => go(sub)} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/5 text-sm font-semibold text-primary transition hover:bg-primary/10">
                {ic.edit}
                {pp.colContent}
              </button>
            )}
            {/* the name and about column: the logo-and-name switch and the about text sit right under it */}
            {col.kind === "about" && (
              <div className="space-y-2">
                {!on && <p className="text-xs text-muted">{pp.aboutColOff}</p>}
                <Toggle on={f.showLogo} onChange={(showLogo) => setCfg((c) => ({ ...c, footer: { ...c.footer, showLogo } }))} label={t.footer.showLogo} />
                <p className="text-xs text-muted">{f.showLogo && cfg.identity.showLogo === false ? pp.logoMarkHint : pp.logoNameHint}</p>
                <Part lang={lang} label={t.footerFields.about} hint={t.footerFields.aboutHint} field="about" preview={f.about[lang] || f.about[other]}>
                  <textarea data-field="about" value={f.about[lang]} onChange={(e) => { const v = e.target.value; setCfg((c) => ({ ...c, footer: { ...c.footer, about: { ...c.footer.about, [lang]: v } } })); }} rows={3} maxLength={200} aria-label={t.footerFields.about} className={`${input} resize-none py-3`} />
                  <CharCount value={f.about[lang] ?? ""} text={f.about} max={200} />
                  <RudeNote lang={lang} text={f.about[lang]} />
                </Part>
              </div>
            )}
            {/* the links column: where its links come from, and a quick way to add one */}
            {col.kind === "pages" && (
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="text-xs text-muted">{pp.pagesFrom.replace("{p}", String(pagesIn)).replace("{o}", String(ownTabs))}</span>
                {(f.tabs ?? []).length < 8 ? (
                  <button type="button" onClick={() => { setTabs((all) => [...all, newTab()]); go("links"); }} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                    {ic.plus}
                    {pp.tabAdd}
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-amber-700">{limitWords[lang].links.full(8)}</span>
                )}
              </div>
            )}
            {col.kind === "custom" && (
              <div className="space-y-4">
                <Field label={pp.colTitle}>
                  <input value={col.title?.[lang] ?? ""} onChange={(e) => { const v = e.target.value; setCols((all) => all.map((x) => (x.id === col.id ? { ...x, title: { en: x.title?.en ?? "", ar: x.title?.ar ?? "", [lang]: v } } : x))); }} placeholder={col.title?.[other] || listB[lang].colPh} aria-label={pp.colTitle} maxLength={30} className={`${input} h-11`} />
                  <CharCount value={col.title?.[lang] ?? ""} text={col.title} max={30} />
                  <RudeNote lang={lang} text={col.title?.[lang]} />
                </Field>
                <OwnLinksForm lang={lang} tabs={col.links ?? []} update={(fn) => setCols((all) => all.map((x) => (x.id === col.id ? { ...x, links: fn(x.links ?? []) } : x)))} title={pp.colLinksTitle} hint={pp.colLinksHint} add={pp.tabAdd} others={otherLinks(cfg, lang, col.id)} />
              </div>
            )}
            <MoveRow lang={lang} first={i === 0} last={i === cols.length - 1} onMove={(d) => move(i, i + d)} />
            {asking === col.id && <LinkAsk lang={lang} text={pp.colAsk} onYes={() => { setCols((all) => all.filter((x) => x.id !== col.id)); setAsking(null); }} onNo={() => setAsking(null)} />}
            </ItemCard>
            {/* the licenses column is on but has nothing to show: said under it, folded or not */}
            {col.kind === "licenses" && on && !hasLicense(f) && (
              <div className="mt-1 px-3">
                <p className="text-xs text-amber-700">{pp.licensesEmpty}</p>
                <button type="button" onClick={() => go("licenses")} className="mt-1 text-xs font-semibold text-primary hover:underline">{pp.licensesOpen}</button>
              </div>
            )}
          </div>
        );
      })}
      </ItemList>
      <AddLimited
        count={cols.filter((x) => x.kind === "custom").length}
        max={4}
        label={pp.colAdd}
        words={limitWords[lang].columns}
        onAdd={() => {
          const id = newId("col");
          setCols((all) => [...all, { id, kind: "custom", visible: true, title: { en: "", ar: "" }, links: [] }]);
          setOpen(id);
        }}
      />
    </div>
  );
}

/* Where the emails left in the newsletter block are: the merchant's list on Bastah's server (Marketing > Customer
   emails), opened in a new tab so the designer stays as it is */
function SubscribersBox({ lang }: { lang: Lang }) {
  const pp = popT[lang];
  return (
    <div className="space-y-2 rounded-xl bg-soft/70 p-3">
      <p className="text-sm font-semibold">{pp.nSubs}</p>
      <p className="text-xs leading-relaxed text-muted">{pp.nSubsHint}</p>
      <a href="/marketing/emails" target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold text-primary hover:underline">{pp.nSubsOpen}</a>
    </div>
  );
}
