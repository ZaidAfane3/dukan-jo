import { onAccountChange } from "./accountChange";
import type { Lang } from "./content";
import { demoSeed } from "./demoData";
import { demoActive, isOwnCopy, signedInAs } from "./demoSandbox";
import { setHereValues } from "./pageStorage";
import { merchantCall, onServer, type Said } from "./merchantApi";
import { lostSession, tellNote } from "./session";
import { FREE_THEME_IDS } from "./platformDefaults";
import { refreshPublicSettings } from "./platformPublic";
import { THEME_PRICES } from "./themePrices";
import { loadSetup } from "./setup";
import { atelierConfig } from "./storefront/atelierTheme";
import type { InfoPage } from "./InfoPages";
import { load as loadPages } from "./infoPagesStore";
import { lammaPages } from "./storefront/lammaPages";
import { lammaConfig, lammaProducts } from "./storefront/lammaTheme";
import { madaPages } from "./storefront/madaPages";
import { madaConfig, madaProducts } from "./storefront/madaTheme";
import { masarPages } from "./storefront/masarPages";
import { masarConfig, masarProducts } from "./storefront/masarTheme";
import { majlisPages } from "./storefront/majlisPages";
import { majlisConfig, majlisProducts } from "./storefront/majlisTheme";
import { khatwaPages } from "./storefront/khatwaPages";
import { khatwaConfig, khatwaProducts } from "./storefront/khatwaTheme";
import { hattafPages } from "./storefront/hattafPages";
import { hattafConfig, hattafProducts } from "./storefront/hattafTheme";
import { layanPages } from "./storefront/layanPages";
import { layanConfig, layanProducts } from "./storefront/layanTheme";
import { farhaPages } from "./storefront/farhaPages";
import { farhaConfig, farhaProducts } from "./storefront/farhaTheme";
import { zayyPages } from "./storefront/zayyPages";
import { zayyConfig, zayyProducts } from "./storefront/zayyTheme";
import { wishahPages } from "./storefront/wishahPages";
import { wishahConfig, wishahProducts } from "./storefront/wishahTheme";
import { raneenPages } from "./storefront/raneenPages";
import { raneenConfig, raneenProducts } from "./storefront/raneenTheme";
import { haqibaPages } from "./storefront/haqibaPages";
import { haqibaConfig, haqibaProducts } from "./storefront/haqibaTheme";
import { anaqaPages } from "./storefront/anaqaPages";
import { anaqaConfig, anaqaProducts } from "./storefront/anaqaTheme";
import { souqPages } from "./storefront/souqPages";
import { souqConfig, souqProducts } from "./storefront/souqTheme";
import { hadiyaPages } from "./storefront/hadiyaPages";
import { hadiyaConfig, hadiyaProducts } from "./storefront/hadiyaTheme";
import { baytiPages } from "./storefront/baytiPages";
import { baytiConfig, baytiProducts } from "./storefront/baytiTheme";
import { atyabPages } from "./storefront/atyabPages";
import { atyabConfig, atyabProducts } from "./storefront/atyabTheme";
import { lamsaPages } from "./storefront/lamsaPages";
import { lamsaConfig, lamsaProducts } from "./storefront/lamsaTheme";
import { nadaPages } from "./storefront/nadaPages";
import { nadaConfig, nadaProducts } from "./storefront/nadaTheme";
import { jawharPages } from "./storefront/jawharPages";
import { jawharConfig, jawharProducts } from "./storefront/jawharTheme";
import { ghosnPages } from "./storefront/ghosnPages";
import { ghosnConfig, ghosnProducts } from "./storefront/ghosnTheme";
import { safraPages } from "./storefront/safraPages";
import { safraConfig, safraProducts } from "./storefront/safraTheme";
import { raqmiPages } from "./storefront/raqmiPages";
import { raqmiConfig, raqmiProducts } from "./storefront/raqmiTheme";
import { mawjaPages } from "./storefront/mawjaPages";
import { mawjaConfig, mawjaProducts } from "./storefront/mawjaTheme";
import { bareeqPages } from "./storefront/bareeqPages";
import { bareeqConfig, bareeqProducts } from "./storefront/bareeqTheme";
import { nabdPages } from "./storefront/nabdPages";
import { nabdConfig, nabdProducts } from "./storefront/nabdTheme";
import { riwaqPages } from "./storefront/riwaqPages";
import { riwaqConfig, riwaqProducts } from "./storefront/riwaqTheme";
import { wahjPages } from "./storefront/wahjPages";
import { wahjConfig, wahjProducts } from "./storefront/wahjTheme";
import { categoryLook, footerColumns, withThemeLook, type DesignLook, isHisColumn, linkKeys, matchPage, pageIdOf, relinkPages, samplePageId, shopTarget, withNavKeys, type Bi, type FooterColumn, type FooterTab, type SectionConfig, type StorefrontConfig } from "./storefront/config";
import { designFrom, loadConfig, loadDesignDraft, loadDesignDraftPages, loadTemplate, storeIsLive, withDeliveryLine } from "./storefront/storage";
import type { Outcome } from "./store/backend";
import { designMine, type DesignOp, type Kept, type ThemesValue } from "./store/design";
import { same } from "./store/item";
import { KINDS } from "./store/kinds";
import { onItsWay, ready, reload, send, versionNow } from "./store/memory";
import { kindNow } from "./store/now";
import type { ListingRow } from "./themeListing";
import { defaultConfig } from "./storefront/config";
import { toStoreProduct, type StoreProduct } from "./storefront/useStoreData";
import { stripPaidLooks } from "./themeLooks";
import { sanitizeDesign } from "./safeDesign";

/* The theme store: ready-made store designs a merchant can buy and use. A theme is a function that builds a
   store design (the same plain JSON the store designer edits), so once it is in use everything in it can be
   changed in the designer. What a merchant has of them is his store's (store/design.ts `themes`; prototype: no payment is
   taken). */

const bi = (en: string, ar: string): Bi => ({ en, ar });

/* What a theme is made of: the look of a store (colors, fonts, menu, texture, sections, cards, the footer's colors and layout),
   not who the store is (logo, name, contact details, announcement bar). */
export type ThemeLook = DesignLook & {
  /* style, columns, sizes, labels: the footer's layout. A look saved before they were kept has only the colors. */
  footer: { background: string; text: string } & Partial<Pick<Footer, "style" | "columns" | "sizes" | "labels" | "by">>;
};

/* The parts of "who the store is" that are only a look: whether the logo shows, where the name sits, its font and its color.
   The logo itself, the tab icon and the line under the name are his. */
const lookIdentity = ["showLogo", "align", "nameFont", "nameColor"] as const;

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
  /* The theme's preview (/store?theme=<id>) opens its sample pages. Off: a link to one leads to the products there. */
  opensPages?: true;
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
  {
    id: "riwaq",
    name: bi("Riwaq", "رِواق"),
    tagline: bi("A calm, photo-led home page for home, craft and gift stores", "صفحة رئيسية هادئة تقودها الصور لمتاجر المنزل والحِرف والهدايا"),
    about: bi(
      "A white page with thin lines, a framed cover, centered product cards, a wide photo band, your story beside a picture and questions that open and close. Change the words, the pictures and the colors and it fits any store.",
      "صفحة بيضاء بخطوط رفيعة، وغلاف بإطار، وبطاقات منتجات متوسطة، وشريط صورة عريض، وقصتك بجانب صورة، وأسئلة تُفتح وتُغلق. غيّر الكلمات والصور والألوان فتناسب أي متجر.",
    ),
    price: THEME_PRICES.riwaq,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/riwaq.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A framed cover with two buttons", "غلاف بإطار مع زرّين"),
      bi("Your name in the middle, with the menu in a row under it", "اسمك في المنتصف والقائمة في صف تحته"),
      bi("Centered product cards, three in a row, with category filters", "بطاقات منتجات متوسطة، ثلاث في الصف، مع فلاتر الأقسام"),
      bi("A wide photo band and your story beside a picture", "شريط صورة عريض وقصتك بجانب صورة"),
      bi("Customer reviews and questions that open and close", "آراء العملاء وأسئلة تُفتح وتُغلق"),
      bi("A newsletter band and a footer with your own columns", "نشرة بريدية وتذييل بأعمدتك الخاصة"),
    ],
    sampleProducts: riwaqProducts,
    rev: 1,
    pages: riwaqPages,
    opensPages: true,
    demo: { name: bi("Riwaq", "رِواق"), about: bi("Pieces for the home, made slowly and used every day.", "قطع للمنزل، تُصنع على مهل وتُستعمل كل يوم."), color: "#d9381a", phone: "70 000 0000" },
    build: riwaqConfig,
  },
  {
    id: "wahj",
    name: bi("Wahj", "وهج"),
    tagline: bi("A home page that goes from sunrise to night as you scroll", "صفحة رئيسية تمضي من الشروق إلى الليل كلما مرّرت"),
    about: bi(
      "The page is one day: it opens on a cream sunrise, warms into golden hour and ends at night in the footer, with a stop and pieces for each part of the day. Big plain titles, tall photos and square corners. Change the words, the pictures and the colors and it fits any store.",
      "الصفحة يوم كامل: تبدأ بشروق كريمي، وتدفأ عند الغروب، وتنتهي ليلًا في التذييل، مع محطة وقطع لكل وقت. عناوين كبيرة بسيطة وصور طويلة وحواف مربعة. غيّر الكلمات والصور والألوان فتناسب أي متجر.",
    ),
    price: THEME_PRICES.wahj,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/wahj.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("Section colors that go from sunrise to night down the page", "ألوان أقسام تنتقل من الشروق إلى الليل على طول الصفحة"),
      bi("An edge-to-edge cover under a see-through header", "غلاف بعرض الصفحة تحت رأس شفاف"),
      bi("A sliding row of tall product cards, ready for tabs", "صف منزلق من بطاقات منتجات طويلة، جاهز للتبويبات"),
      bi("Two tall photo banners and a wide night banner", "بنران طويلان بالصور وبنر ليلي عريض"),
      bi("Customer reviews on a night background", "آراء العملاء على خلفية ليلية"),
      bi("A newsletter inside the footer, on every page", "نشرة بريدية داخل التذييل في كل صفحة"),
    ],
    sampleProducts: wahjProducts,
    rev: 1,
    pages: wahjPages,
    opensPages: true,
    demo: { name: bi("Wahj", "وهج"), about: bi("Clothes for the whole day, from first light to last.", "ملابس لليوم كله، من أول ضوء إلى آخره."), color: "#35382e", phone: "70 000 0000" },
    build: wahjConfig,
  },
  {
    id: "nabd",
    name: bi("Nabd", "نبض"),
    tagline: bi("A clear, busy home page for electronics and big catalogs", "صفحة رئيسية واضحة وحيوية للإلكترونيات والمتاجر الكبيرة"),
    about: bi(
      "Categories come first, then best sellers, deals and picks for each time of day. A wide search bar, outlined product cards and blue buttons keep a big catalog easy to shop. Change the words, the pictures and the colors and it fits any store.",
      "الأقسام أولًا، ثم الأكثر طلبًا والعروض واختيارات لكل وقت من اليوم. شريط بحث عريض وبطاقات منتجات بإطار وأزرار زرقاء تسهّل التسوّق من متجر كبير. غيّر الكلمات والصور والألوان فيناسب أي متجر.",
    ),
    price: THEME_PRICES.nabd,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/nabd.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A cover that goes from morning to night", "غلاف ينتقل من الصباح إلى الليل"),
      bi("Four picture cards joined by one heartbeat line", "أربع بطاقات مصوّرة يصلها خط نبض واحد"),
      bi("A wide search bar and a category menu with pictures", "شريط بحث عريض وقائمة أقسام بالصور"),
      bi("Outlined product cards that show a second picture under the mouse", "بطاقات منتجات بإطار تُظهر صورة ثانية تحت المؤشر"),
      bi("Deals, customer reviews and questions that open and close", "عروض وآراء عملاء وأسئلة تُفتح وتُغلق"),
      bi("A newsletter band and a footer with your own columns", "نشرة بريدية وتذييل بأعمدتك الخاصة"),
    ],
    sampleProducts: nabdProducts,
    rev: 1,
    pages: nabdPages,
    opensPages: true,
    demo: { name: bi("Nabd", "نبض"), about: bi("Devices that keep up with your day.", "أجهزة تواكب يومك."), color: "#2563eb", phone: "70 000 0000" },
    build: nabdConfig,
  },
  {
    id: "bareeq",
    name: bi("Bareeq", "بريق"),
    tagline: bi("A playful make-up store like a paper collage, with photos cut in shapes", "متجر مكياج مرح كلوحة قصاصات ورق، بصور مقصوصة بأشكال هندسية"),
    about: bi(
      "Product photos cut as nonagons, squares and octagons, each in a thin outline, some with a colored copy behind. Around them, white boxes on patterned bands that end in a zigzag or a slope, moving bars of words and a slider of geometric pictures. Change the words, the pictures and the colors as you like.",
      "صور منتجات مقصوصة بتسعة أضلاع أو مربعة أو بثمانية أضلاع، لكل منها إطار رفيع، وخلف بعضها نسخة ملوّنة. وحولها مربعات بيضاء على خلفيات منقوشة تنتهي بخط متعرّج أو مائل، وأشرطة كلمات متحركة، وشرائح صور هندسية. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.bareeq,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/bareeq.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("Product photos cut in shapes, a different one for each row", "صور منتجات مقصوصة بأشكال، لكل صف شكل"),
      bi("One accent color changes all the colored outlines", "لون واحد يغيّر كل الإطارات الملوّنة"),
      bi("A slider of pictures with your words on them", "شرائح صور وعليها كلماتك"),
      bi("Moving bars of words between the blocks", "أشرطة كلمات متحركة بين الأجزاء"),
      bi("Your categories in small squares with your products' photos", "أقسام متجرك في مربعات صغيرة بصور منتجاتك"),
      bi("A row for the products on sale", "صف للمنتجات المخفّضة"),
    ],
    sampleProducts: bareeqProducts,
    rev: 1,
    pages: bareeqPages,
    opensPages: true,
    demo: { name: bi("Bareeq", "بريق"), about: bi("Lipstick, gloss, brushes and nail polish.", "أحمر شفاه وملمّع وفرش وطلاء أظافر."), color: "#333333", phone: "70 000 0000" },
    build: bareeqConfig,
  },
  {
    id: "mawja",
    name: bi("Mawja", "موجة"),
    tagline: bi("A home electronics and audio store in white and clear blue, with rounded banners and square buttons", "متجر للأجهزة المنزلية والصوتيات بالأبيض والأزرق الواضح، ببنرات مستديرة الزوايا وأزرار مربعة"),
    about: bi(
      "A long search box over a row of links, a pale cover with big words, and a moving line under it. Then your categories in small squares, wide banners, six products in a row, one product shown alone, a tall photo beside your picks, a black band, reviews and a contact form over a cream footer. Change the words, the pictures and the colors as you like.",
      "مربع بحث طويل فوق صف من الروابط، وغلاف فاتح بكلمات كبيرة، وتحته شريط متحرك. ثم أقسامك في مربعات صغيرة، وبنرات عريضة، وستة منتجات في الصف، ومنتج واحد وحده، وصورة طويلة بجانب اختياراتك، وشريط أسود، وآراء العملاء، ونموذج تواصل فوق تذييل كريمي. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.mawja,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/mawja.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A long search box in the header, always in view", "مربع بحث طويل في الترويسة، ظاهر دائمًا"),
      bi("Your categories in a row of small squares", "أقسامك في صف من المربعات الصغيرة"),
      bi("Six products in a row, each with a square cart button", "ستة منتجات في الصف، لكل منها زر سلة مربع"),
      bi("One product you pin, shown alone and large", "منتج تثبّته يظهر وحده وبحجم كبير"),
      bi("Wide and half-width banners with a button on each", "بنرات عريضة ونصفية وعلى كل منها زر"),
      bi("A small box after adding to the cart, so shoppers stay on the page", "نافذة صغيرة بعد الإضافة إلى السلة، فيبقى المتسوّق في الصفحة"),
    ],
    sampleProducts: mawjaProducts,
    rev: 1,
    pages: mawjaPages,
    opensPages: true,
    demo: { name: bi("Mawja", "موجة"), about: bi("Sound, screens and small devices for every room.", "صوت وشاشات وأجهزة صغيرة لكل غرفة."), color: "#014cc5", phone: "70 000 0000" },
    build: mawjaConfig,
  },
  {
    id: "raqmi",
    name: bi("Raqmi", "رقمي"),
    tagline: bi("A digital cards and top-ups store: dark header, small cards, big pictures", "متجر بطاقات رقمية وشحن رصيد: ترويسة داكنة وبطاقات صغيرة وصور كبيرة"),
    about: bi(
      "An almost black header with a row of links, your categories as square pictures, a wide dark cover, a sliding row of small product cards six across and a wide picture band. Then sand boxes for your store's good points, big centered words and a dark footer. Change the words, the pictures and the colors as you like.",
      "ترويسة شبه سوداء مع صف روابط، وأقسامك بصور مربعة، وغلاف داكن عريض، وصف منزلق من بطاقات منتجات صغيرة، ستة في الصف، ولوحة عريضة بصورة. ثم مربعات رملية لمزايا متجرك وكلمات كبيرة في الوسط وتذييل داكن. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.raqmi,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/raqmi.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("Your categories as pictures at the top of the page", "أقسامك بصور في أعلى الصفحة"),
      bi("Small product cards in a sliding row, with the add button always in view", "بطاقات منتجات صغيرة في صف منزلق وزر الإضافة ظاهر دائمًا"),
      bi("A wide dark cover and a wide band with pictures you can replace", "غلاف داكن عريض ولوحة عريضة بصور يمكنك استبدالها"),
      bi("A picture beside a sliding row of the products you pin", "صورة بجانب صف منزلق من المنتجات التي تثبّتها"),
      bi("A questions block that shows once you write your own", "قسم أسئلة يظهر حين تكتب أسئلتك"),
      bi("A bar at the bottom on phones: home, menu, search and basket", "شريط سفلي على الهاتف: الرئيسية والقائمة والبحث والسلة"),
    ],
    sampleProducts: raqmiProducts,
    rev: 1,
    pages: raqmiPages,
    opensPages: true,
    demo: { name: bi("Raqmi", "رقمي"), about: bi("Gift cards, top-ups and subscriptions.", "بطاقات هدايا وشحن رصيد واشتراكات."), color: "#083b23", phone: "70 000 0000" },
    build: raqmiConfig,
  },
  {
    id: "safra",
    name: bi("Safra", "سفرة"),
    tagline: bi("A travel and services store in calm greens, with large photos", "متجر رحلات وخدمات بأخضر هادئ وصور كبيرة"),
    about: bi(
      "A rounded cover whose photos change, white cards with a square photo and a line for the place or the time, large photos for your categories, a green card with a photo on one side and words on the other, and a message form on a pale band. It suits trips, bookings and services, and any store with good photos. Change the words, the pictures and the colors as you like.",
      "غلاف بزوايا مستديرة تتبدّل صوره، وبطاقات بيضاء بصورة مربعة وسطر للمكان أو المدة، وصور كبيرة لأقسامك، وبطاقة خضراء نصفها صورة ونصفها كلام، ونموذج مراسلة على شريط فاتح. يناسب الرحلات والحجوزات والخدمات، وكل متجر صوره جميلة. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.safra,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/safra.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A rounded cover whose photos change", "غلاف بزوايا مستديرة تتبدّل صوره"),
      bi("A line for the place or the time on each card", "سطر للمكان أو المدة على كل بطاقة"),
      bi("Large photos for your categories, the name in the middle", "صور كبيرة لأقسامك والاسم في وسطها"),
      bi("A green card with a photo beside the words", "بطاقة خضراء فيها صورة بجانب الكلام"),
      bi("A message form on the home page", "نموذج مراسلة في الصفحة الرئيسية"),
      bi("A light footer with centered columns", "تذييل فاتح بأعمدة في الوسط"),
    ],
    sampleProducts: safraProducts,
    rev: 1,
    pages: safraPages,
    opensPages: true,
    demo: { name: bi("Safra", "سفرة"), about: bi("Trips, stays and travel services.", "رحلات وإقامات وخدمات سفر."), color: "#2c2c2c", phone: "70 000 0000" },
    build: safraConfig,
  },
  {
    id: "ghosn",
    name: bi("Ghosn", "غصن"),
    tagline: bi("Natural care on torn paper", "عناية طبيعية على ورق ممزّق"),
    about: bi(
      "A calm olive and paper design for natural skincare, soap and oils: one big product on the cover, categories in the shape of a leaf, and torn paper edges between the sections. Change the words, the pictures and the colors as you like.",
      "تصميم هادئ بلون الزيتون والورق لمتاجر العناية الطبيعية والصابون والزيوت: منتج كبير على الغلاف، وتصنيفات بشكل ورقة شجر، وحواف ورق ممزّقة بين الأقسام. غيّر الكلمات والصور والألوان كما تحب.",
    ),
    price: THEME_PRICES.ghosn,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/ghosn.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A wide cover on paper with a torn edge", "غلاف عريض على ورق بحافة ممزّقة"),
      bi("Categories in the shape of a leaf", "تصنيفات بشكل ورقة شجر"),
      bi("A big photo beside your sliding products", "صورة كبيرة بجانب منتجاتك المتحركة"),
      bi("Four pictures that open under the mouse", "أربع صور تتوسع عند مرور المؤشر"),
      bi("A second picture of the product on hover", "صورة ثانية للمنتج عند مرور المؤشر"),
    ],
    sampleProducts: ghosnProducts,
    rev: 1,
    pages: ghosnPages,
    opensPages: true,
    demo: { name: bi("Ghosn", "غصن"), about: bi("Oils, balms and masks from plants we know, made a little at a time.", "زيوت وبلسم وأقنعة من نباتات نعرفها، نصنعها بكميات قليلة وبعناية."), color: "#505e23", phone: "70 000 0000" },
    build: ghosnConfig,
  },
  {
    id: "jawhar",
    name: bi("Jawhar", "جوهر"),
    tagline: bi("A gold and fine jewelry store on cream, with black words and round thin buttons", "متجر ذهب ومجوهرات بخلفية كريمية وكلمات سوداء وأزرار دائرية رفيعة"),
    about: bi(
      "Your name in the middle over a grey row of links that stays as you scroll, a tall photo cover, square pictures for your categories and flat cards with everything in the middle. Then a black banner, a second cover and a dark green footer. Change the words, the pictures and the colors as you like.",
      "اسم متجرك في الوسط فوق صف روابط رمادي يبقى عند التمرير، وغلاف بصورة كبيرة، وصور مربعة للأقسام، وبطاقات بسيطة كلماتها في الوسط. ثم بنر أسود وغلاف ثانٍ وتذييل أخضر داكن. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.jawhar,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/jawhar.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("Two tall photo covers with an outlined button", "غلافان بصور كبيرة وزر بإطار رفيع"),
      bi("Square pictures for your categories, filled from your products", "صور مربعة لأقسامك تُملأ من منتجاتك"),
      bi("Product rows under round tabs", "صفوف منتجات تحت أزرار دائرية"),
      bi("A wide black banner and a card with a group of photos", "بنر أسود عريض وبطاقة بمجموعة صور"),
      bi("Reviews one at a time in large words", "آراء العملاء واحدًا واحدًا بكلمات كبيرة"),
      bi("A bar at the bottom on phones: home, menu, search and basket", "شريط سفلي على الهاتف: الرئيسية والقائمة والبحث والسلة"),
    ],
    sampleProducts: jawharProducts,
    rev: 1,
    pages: jawharPages,
    opensPages: true,
    demo: { name: bi("Jawhar", "جوهر"), about: bi("Rings, earrings, necklaces and bracelets.", "خواتم وأقراط وقلائد وأساور."), color: "#000000", phone: "70 000 0000" },
    build: jawharConfig,
  },
{
    id: "nada",
    name: bi("Nada", "ندى"),
    tagline: bi("Bright, soft and full of color, for beauty and care stores", "مشرق وناعم ومليء بالألوان لمتاجر الجمال والعناية"),
    about: bi(
      "A white store with soft bands of lilac, pink, lime, yellow and sky between its sections. Big bright covers, product tabs, picture stories and light grey product cards that show a second picture. Change the words, the pictures and the colors and it fits any store.",
      "متجر أبيض تفصل بين أقسامه شرائط ناعمة من الليلكي والوردي والأخضر الفاتح والأصفر والسماوي. أغلفة كبيرة مشرقة، وتبويبات منتجات، وقصص بالصور، وبطاقات منتجات رمادية فاتحة تُظهر صورة ثانية. غيّر الكلمات والصور والألوان فيناسب أي متجر."
    ),
    price: THEME_PRICES.nada,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/nada.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("Three bright covers with a see-through header that turns white as you scroll", "ثلاثة أغلفة مشرقة ورأس صفحة شفاف يصير أبيض عند النزول"),
      bi("Product tabs in one sliding row", "تبويبات منتجات في صف واحد يتحرك"),
      bi("Three picture stories on a soft yellow and pink fade", "ثلاث قصص مصوّرة على تدرّج ناعم من الأصفر إلى الوردي"),
      bi("Product cards that show a second picture under the mouse", "بطاقات منتجات تُظهر صورة ثانية تحت المؤشر"),
      bi("Offers, customer reviews and questions that open and close", "عروض وآراء عملاء وأسئلة تُفتح وتُغلق"),
      bi("A black footer with the newsletter in it and your own columns", "تذييل أسود فيه النشرة البريدية وأعمدتك الخاصة"),
    ],
    sampleProducts: nadaProducts,
    rev: 1,
    pages: nadaPages,
    opensPages: true,
    demo: { name: bi("Nada", "ندى"), about: bi("Bath bombs, soap and lip balm, with every ingredient written down.", "كرات استحمام وصابون ومرطّب شفاه، وكل المكوّنات مكتوبة."), color: "#000000", phone: "70 000 0000" },
    build: nadaConfig,
  },
  {
    id: "lamsa",
    name: bi("Lamsa", "لمسة"),
    tagline: bi("A quiet white page for accessories, with one piece shown large", "صفحة بيضاء هادئة للإكسسوارات تبرز قطعة واحدة كبيرة"),
    about: bi(
      "A short page in black and white. One piece is shown large beside its words, then a pale band with a big title, your products as flat squares, four promises with line icons, a newsletter and a white footer with everything in its middle. Every corner is square. Change the words, the pictures and the colors as you like.",
      "صفحة قصيرة بالأبيض والأسود. قطعة كبيرة بجانب كلماتها، ثم شريط فاتح بعنوان كبير، ومنتجاتك في مربعات بسيطة، وأربع مزايا بأيقونات خطية، ونشرة بريدية وتذييل أبيض كل ما فيه في الوسط. كل الزوايا مربعة. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.lamsa,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/lamsa.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("One large picture beside a title and a button", "صورة كبيرة بجانب عنوان وزر"),
      bi("A pale band with a big title", "شريط فاتح بعنوان كبير"),
      bi("Flat square product cards with a second photo under the mouse", "بطاقات منتجات مربعة بصورة ثانية عند مرور المؤشر"),
      bi("Your categories in a side menu", "أقسامك في قائمة جانبية"),
      bi("Four promises with line icons, without boxes", "أربع مزايا بأيقونات خطية من دون مربعات"),
      bi("A bar at the bottom on phones: home, menu, search and basket", "شريط سفلي على الهاتف: الرئيسية والقائمة والبحث والسلة"),
    ],
    sampleProducts: lamsaProducts,
    rev: 1,
    pages: lamsaPages,
    opensPages: true,
    demo: { name: bi("Lamsa", "لمسة"), about: bi("Earrings, necklaces and bangles for every day.", "أقراط وسلاسل وأساور لكل يوم."), color: "#000000", phone: "70 000 0000" },
    build: lamsaConfig,
  },
  {
    id: "atyab",
    name: bi("Atyab", "أطياب"),
    tagline: bi("A deep green store for perfume, oud and bakhoor", "متجر بأخضر عميق للعطور والعود والبخور"),
    about: bi(
      "A wide cover, category circles and large photo bands lead to your perfumes. Half-page photos sit beside sliding products, and the cart opens as a full page. Change the words, the pictures and the colors to fit your store.",
      "غلاف عريض ودوائر للأقسام وصور كبيرة تقود إلى عطورك. صور بنصف الصفحة بجانب منتجات متحركة، والسلة تُفتح في صفحة كاملة. غيّر الكلمات والصور والألوان لتناسب متجرك.",
    ),
    price: THEME_PRICES.atyab,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/atyab.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A full-width cover under a header that turns green as you scroll", "غلاف بعرض الصفحة تحت شريط علوي يصبح أخضر عند التمرير"),
      bi("Category circles and a mosaic of picture and color tiles", "دوائر للأقسام وفسيفساء من الصور والألوان"),
      bi("Half-page photos beside sliding products", "صور بنصف الصفحة بجانب منتجات متحركة"),
      bi("Product cards that show a second picture under the mouse", "بطاقات منتجات تُظهر صورة ثانية تحت المؤشر"),
      bi("A full-page cart with a clear order summary", "سلة بصفحة كاملة مع ملخص واضح للطلب"),
    ],
    sampleProducts: atyabProducts,
    rev: 1,
    pages: atyabPages,
    opensPages: true,
    demo: { name: bi("Atyab", "أطياب"), about: bi("Perfume, oud and bakhoor, in small batches.", "عطور وعود وبخور، بكميات صغيرة."), color: "#00582c", phone: "70 000 0000" },
    build: atyabConfig,
  },
  {
    id: "bayti",
    name: bi("Bayti", "بيتي"),
    tagline: bi("A home and kitchen store in white and soft green, full of photos of rooms", "متجر للبيت والمطبخ بالأبيض والأخضر الهادئ، مليء بصور الغرف"),
    about: bi(
      "A tall photo cover under a see-through header, a row of categories, product rows with tabs and photos of rooms. Then a grey band with big words, a photo beside your products, a green band for one product, reviews and a contact form. Change the words, the pictures and the colors as you like.",
      "غلاف طويل بصورة تحت ترويسة شفافة، وصف للأقسام، وصفوف منتجات بألسنة، وصور للغرف. ثم شريط رمادي بكلمات كبيرة، وصورة بجانب منتجاتك، ومساحة خضراء لمنتج واحد، وآراء العملاء، ونموذج تواصل. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.bayti,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/bayti.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A tall photo cover under a see-through header", "غلاف طويل بصورة تحت ترويسة شفافة"),
      bi("Product rows with tabs, five side by side", "صفوف منتجات بألسنة، خمسة في الصف"),
      bi("Big photos beside your products", "صور كبيرة بجانب منتجاتك"),
      bi("Shop by room, by place and by category", "تسوّق حسب الغرفة والمكان والقسم"),
      bi("A second photo of the product under the mouse", "صورة ثانية للمنتج عند مرور المؤشر"),
      bi("A bar at the bottom on phones: home, menu, search and basket", "شريط سفلي على الهاتف: الرئيسية والقائمة والبحث والسلة"),
    ],
    sampleProducts: baytiProducts,
    rev: 1,
    pages: baytiPages,
    opensPages: true,
    demo: { name: bi("Bayti", "بيتي"), about: bi("For the table, the kitchen and every room.", "للمائدة والمطبخ وكل غرفة."), color: "#83bc9c", phone: "70 000 0000" },
    build: baytiConfig,
  },
  {
    id: "hadiya",
    name: bi("Hadiya", "هدية"),
    tagline: bi("A calm flower shop in blush and dusty rose, for flowers and gifts", "محل ورد هادئ بالوردي الفاتح والوردي المعتّق، لمتاجر الورد والهدايا"),
    about: bi(
      "A cover that is only a picture, a rose line of moving words, and a white page broken by pale rose bands. Your categories and occasions in pictures, square photos with a second one under the mouse, your story beside a picture, and a light grey footer. Change the words, the pictures and the colors as you like.",
      "غلاف من صورة فقط، وسطر وردي من الكلمات المتحركة، وصفحة بيضاء تتخللها أشرطة وردية فاتحة. أقسامك ومناسباتك بالصور، وصور مربعة تظهر ثانيتها عند مرور المؤشر، وقصتك بجانب صورة، وتذييل رمادي فاتح. غيّر الكلمات والصور والألوان كما تحب.",
    ),
    price: THEME_PRICES.hadiya,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/hadiya.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("An edge-to-edge cover and a moving line of words", "غلاف بعرض الصفحة وسطر كلمات متحرك"),
      bi("Pictures for your categories, and a row for occasions", "صور لأقسامك وصف للمناسبات"),
      bi("Product rows on white and on pale rose, and rows with tabs", "صفوف منتجات على الأبيض وعلى الوردي الفاتح، وصفوف بتبويبات"),
      bi("A second photo and an add button under the mouse", "صورة ثانية وزر إضافة عند مرور المؤشر"),
      bi("Your story beside a picture, and rose boxes of reasons", "قصتك بجانب صورة، ومربعات وردية للمزايا"),
      bi("Questions that open and close, and a light grey footer", "أسئلة تُفتح وتُغلق، وتذييل رمادي فاتح"),
    ],
    sampleProducts: hadiyaProducts,
    rev: 1,
    pages: hadiyaPages,
    opensPages: true,
    demo: { name: bi("Hadiya", "هدية"), about: bi("Flowers and gifts tied by hand, for every occasion.", "ورد وهدايا نربطها باليد، لكل مناسبة."), color: "#a26459", phone: "70 000 0000" },
    build: hadiyaConfig,
  },
  {
    id: "souq",
    name: bi("Souq", "سوق"),
    tagline: bi("Everyday clothes and shoes for the family, with offers", "ملابس وأحذية يومية للعائلة مع العروض"),
    about: bi(
      "A busy clothing store in warm orange on white and grey: a wide cover, categories first, outlined product cards and offers in red. Change the words, the pictures and the colors as you like.",
      "متجر ملابس حيوي بالبرتقالي الدافئ على الأبيض والرمادي: غلاف عريض، والأقسام أولًا، وبطاقات منتجات بإطار، والعروض بالأحمر. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.souq,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/souq.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("Wide cover with a see-through header", "غلاف عريض تحت ترويسة شفافة"),
      bi("Categories menu with pictures and counts", "قائمة أقسام بالصور وعدد المنتجات"),
      bi("Offers row filled from your discounts", "صف عروض يمتلئ من خصوماتك"),
      bi("A second picture when the mouse is over a product", "صورة ثانية عند مرور المؤشر على المنتج"),
      bi("Cart on a full page", "سلة في صفحة كاملة"),
    ],
    sampleProducts: souqProducts,
    rev: 1,
    pages: souqPages,
    opensPages: true,
    demo: { name: bi("Souq", "سوق"), about: bi("T-shirts, jeans, shoes and kids' clothes.", "تيشيرتات وجينز وأحذية وملابس أطفال."), color: "#E99702", phone: "70 000 0000" },
    build: souqConfig,
  },
  {
    id: "anaqa",
    name: bi("Anaqa", "أناقة"),
    tagline: bi("A calm clothing store with its menu at the side", "متجر ملابس هادئ وقائمته على الجانب"),
    about: bi(
      "For women's and men's clothes. The logo and menu stay in a side column on a computer, with large pictures and deep purple buttons. Change the words, the pictures and the colors as you like.",
      "للملابس النسائية والرجالية. يبقى الشعار والقائمة في عمود جانبي على الكمبيوتر، مع صور كبيرة وأزرار بنفسجية داكنة. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.anaqa,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/anaqa.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("The menu stays in view beside the page on a computer", "تبقى القائمة ظاهرة بجانب الصفحة على الكمبيوتر"),
      bi("Product tabs, department pictures and a block for reduced prices", "تبويبات للمنتجات وصور للأقسام وقسم للأسعار المخفّضة"),
    ],
    sampleProducts: anaqaProducts,
    rev: 1,
    pages: anaqaPages,
    opensPages: true,
    demo: { name: bi("Anaqa", "أناقة"), about: bi("Clothes for women and men.", "ملابس للنساء والرجال."), color: "#2f1a49", phone: "70 000 0000" },
    build: anaqaConfig,
  },
  {
    id: "haqiba",
    name: bi("Haqiba", "حقيبة"),
    tagline: bi("A calm bag store on pale grey", "متجر حقائب هادئ على رمادي فاتح"),
    about: bi(
      "A near-black header with your name in the middle, and products that stand straight on a pale grey page. Square buttons, light centered titles, edge-to-edge pictures and a light footer. Change the words, the pictures and the colors as you like.",
      "ترويسة شبه سوداء واسمك في وسطها، ومنتجات تقف مباشرة على صفحة رمادية فاتحة. أزرار مربعة وعناوين خفيفة في الوسط وصور بعرض الصفحة وتذييل فاتح. غيّر الكلمات والصور والألوان كما تحب.",
    ),
    price: THEME_PRICES.haqiba,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/haqiba.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A tall cover with changing pictures", "غلاف طويل بصور متبدلة"),
      bi("Product tabs with a thin line under the open one", "تبويبات للمنتجات بخط رفيع تحت المفتوح منها"),
      bi("A second photo and a small basket button under the mouse", "صورة ثانية وزر سلة صغير عند مرور المؤشر"),
      bi("One big and two small category pictures", "صورة كبيرة وصورتان صغيرتان للأقسام"),
      bi("Edge-to-edge pictures to tell how you work", "صور بعرض الصفحة تحكي عن عملك"),
      bi("A full-page cart", "سلة بصفحة كاملة"),
    ],
    sampleProducts: haqibaProducts,
    rev: 1,
    pages: haqibaPages,
    opensPages: true,
    demo: { name: bi("Haqiba", "حقيبة"), about: bi("Backpacks, handbags, shoulder bags and clutches.", "حقائب ظهر ويد وكتف وكلتش."), color: "#1c1c1c", phone: "70 000 0000" },
    build: haqibaConfig,
  },
  {
    id: "raneen",
    name: bi("Raneen", "رنين"),
    tagline: bi("A busy phone accessories shop, with every product type up front", "متجر إكسسوارات هواتف مليء بالمنتجات، وكل الأقسام في أوله"),
    about: bi(
      "A black header with a wide search bar, product types on white cards, then best sellers, your collections beside a big picture, and calm colored panels. Change the words, the pictures and the colors as you like.",
      "ترويسة سوداء فيها شريط بحث عريض، وأقسام المنتجات على بطاقات بيضاء، ثم الأكثر مبيعًا ومجموعاتك بجانب صورة كبيرة ولوحات بألوان هادئة. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.raneen,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/raneen.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A wide search bar in a black header", "شريط بحث عريض في ترويسة سوداء"),
      bi("Your categories on white cards at the top", "أقسامك على بطاقات بيضاء في أول الصفحة"),
      bi("A second picture and an add button when the mouse is over a product", "صورة ثانية وزر إضافة عند مرور المؤشر على المنتج"),
      bi("Your collections, each with its own big picture", "مجموعاتك، ولكل منها صورة كبيرة"),
    ],
    sampleProducts: raneenProducts,
    rev: 1,
    pages: raneenPages,
    opensPages: true,
    demo: { name: bi("Raneen", "رنين"), about: bi("Cases, cables and small speakers for the phone you already have.", "أغطية وأسلاك ومكبّرات صوت صغيرة للهاتف الذي معك."), color: "#000000", phone: "70 000 0000" },
    build: raneenConfig,
  },
{
  id: "wishah",
  name: bi("Wishah", "وشاح"),
  tagline: bi("A calm store for everyday abayas and scarves", "متجر هادئ للعبايات والأوشحة اليومية"),
  about: bi("White pages and one olive-beige color, with a wide search bar, a dark cover, category pictures and tabs over your products. Made for abayas and scarves, and it suits any clothing store.", "صفحات بيضاء ولون زيتي بيج واحد، مع شريط بحث عريض وغلاف داكن وصور للتصنيفات وتبويبات فوق منتجاتك. صُمّم للعبايات والأوشحة، ويناسب أي متجر ملابس."),
  price: THEME_PRICES.wishah,
  tags: [bi("Bastah design", "تصميم بسطة")],
  shot: "/themes/wishah.webp",
  features: [
    bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
    bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
    bi("A wide search bar, so customers find a model by its number", "شريط بحث عريض، ليجد العملاء الموديل برقمه"),
    bi("Tabs over your products, and a row that fills with your sale prices", "تبويبات فوق منتجاتك، وصف يمتلئ بالمنتجات المخفّضة"),
    bi("On a phone: a bar at the bottom for the menu, search and cart", "على الهاتف: شريط سفلي للقائمة والبحث والسلة"),
  ],
  sampleProducts: wishahProducts,
  rev: 1,
  pages: wishahPages,
  opensPages: true,
  demo: { name: bi("Wishah", "وشاح"), about: bi("Abayas and scarves for every day", "عبايات وأوشحة لكل يوم"), color: "#807967", phone: "70 000 0000" },
  build: wishahConfig,
},
  {
    id: "zayy",
    name: bi("Zayy", "زِيّ"),
    tagline: bi("A calm women's fashion store in deep teal, with tall photos", "متجر أزياء نسائية هادئ بالأخضر المزرق الداكن وصور طويلة"),
    about: bi(
      "A photo cover under a see-through header that turns teal as you scroll, moving bars between the blocks, small cards for your categories, a photo beside a row of products and a mosaic of photos. Then cream boxes for your promises and a teal footer. Change the words, the pictures and the colors as you like.",
      "غلاف بصورة تحت ترويسة شفافة تتلوّن عند التمرير، وأشرطة متحركة بين الأجزاء، وبطاقات صغيرة للأقسام، وصورة بجانب صف منتجات، ولوحة صور. ثم مربعات كريمية لمزايا متجرك وتذييل بلون الترويسة. غيّر الكلمات والصور والألوان كما تريد.",
    ),
    price: THEME_PRICES.zayy,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/zayy.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A photo cover under a see-through header", "غلاف بصورة تحت ترويسة شفافة"),
      bi("Moving bars of words between the blocks", "أشرطة كلمات متحركة بين الأجزاء"),
      bi("A photo beside a sliding row of products", "صورة بجانب صف منتجات منزلق"),
      bi("A second photo and a button on it under the mouse", "صورة ثانية وزر فوقها عند مرور المؤشر"),
      bi("A mosaic of photos with links", "لوحة صور بروابط"),
      bi("A bar at the bottom on phones: home, menu, search and basket", "شريط سفلي على الهاتف: الرئيسية والقائمة والبحث والسلة"),
    ],
    sampleProducts: zayyProducts,
    rev: 1,
    pages: zayyPages,
    opensPages: true,
    demo: { name: bi("Zayy", "زِيّ"), about: bi("Women's clothing, bags and shoes.", "أزياء نسائية وحقائب وأحذية."), color: "#164e61", phone: "70 000 0000" },
    build: zayyConfig,
  },
  {
    id: "farha",
    name: bi("Farha", "فرحة"),
    tagline: bi("A bright, tidy store for children's clothes and toys", "متجر مرتّب ومبهج لملابس الأطفال وألعابهم"),
    about: bi(
      "A tall cover with the header over it, a soft grey page with white cards, a sunny yellow band and rows of products that slide. Then your reasons beside a picture, your brands, your customers' ratings and a dark footer. Change the words, the pictures and the colors as you like.",
      "غلاف طويل والترويسة فوقه، وصفحة رمادية هادئة ببطاقات بيضاء، وشريط أصفر مشمس، وصفوف منتجات منزلقة. ثم مزايا متجرك بجانب صورة، والعلامات التي تبيعها، وتقييمات عملائك، وتذييل داكن. غيّر الكلمات والصور والألوان كما تحب.",
    ),
    price: THEME_PRICES.farha,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/farha.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A tall cover under a see-through header", "غلاف طويل تحت ترويسة شفافة"),
      bi("White product cards with a clear add to cart button", "بطاقات منتجات بيضاء بزر واضح للإضافة إلى السلة"),
      bi("A yellow band for your offer or your story", "شريط أصفر لعرضك أو قصتك"),
      bi("Product rows that slide, with arrows", "صفوف منتجات منزلقة بأسهم"),
      bi("Your reasons beside a picture, and a row for your brands", "مزايا متجرك بجانب صورة، وصف للعلامات التي تبيعها"),
      bi("Your customers' ratings, one at a time on a sky band", "تقييمات عملائك واحدًا تلو الآخر على شريط سماوي"),
    ],
    sampleProducts: farhaProducts,
    rev: 1,
    pages: farhaPages,
    opensPages: true,
    demo: { name: bi("Farha", "فرحة"), about: bi("Clothes and toys for children.", "ملابس وألعاب للأطفال."), color: "#004956", phone: "70 000 0000" },
    build: farhaConfig,
  },
  {
    id: "layan",
    name: bi("Layan", "ليان"),
    tagline: bi("A dressy store in black and sand, for abayas and modest wear", "متجر أنيق بالأسود والرملي، للعبايات والملابس المحتشمة"),
    about: bi(
      "A dark edge-to-edge cover with your name in the middle, a black line of moving words, and a white page with bold centered titles. Outlined cards, sand buttons, round categories and a near-black footer. Change the words, the pictures and the colors as you like.",
      "غلاف داكن بعرض الصفحة واسمك في وسطه، وسطر أسود من الكلمات المتحركة، وصفحة بيضاء بعناوين عريضة في الوسط. بطاقات محددة وأزرار رملية وأقسام دائرية وتذييل شبه أسود. غيّر الكلمات والصور والألوان كما تحب.",
    ),
    price: THEME_PRICES.layan,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/layan.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("An edge-to-edge cover under a see-through header", "غلاف بعرض الصفحة تحت ترويسة شفافة"),
      bi("A second photo and a button on it under the mouse", "صورة ثانية وزر فوقها عند مرور المؤشر"),
      bi("A sliding product row with tabs", "صف منتجات منزلق بتبويبات"),
      bi("Round categories and a wall of pictures with one big tile", "أقسام دائرية وجدار صور مع صورة كبيرة"),
      bi("Your story beside a picture, and boxes of reasons", "قصتك بجانب صورة، ومربعات للمزايا"),
      bi("A newsletter inside a near-black footer", "نشرة بريدية داخل تذييل شبه أسود"),
    ],
    sampleProducts: layanProducts,
    rev: 1,
    pages: layanPages,
    opensPages: true,
    demo: { name: bi("Layan", "ليان"), about: bi("Abayas and modest wear, sewn with care.", "عبايات وملابس محتشمة نخيطها بعناية."), color: "#d4a574", phone: "70 000 0000" },
    build: layanConfig,
  },

  {
    id: "hattaf",
    name: bi("Hattaf", "هتاف"),
    tagline: bi("A bright, busy sports shop, for shirts, kits and fan gear", "متجر رياضي مشرق ومليء بالمنتجات، للقمصان والأطقم ومستلزمات المشجعين"),
    about: bi(
      "A white page, square dark buttons and tall product pictures, so the colors of your products stand out. Offers, categories, new arrivals and best sellers follow each other, with one dark band for your big news. Change the words, the pictures and the colors as you like.",
      "صفحة بيضاء وأزرار داكنة مربعة وصور منتجات طويلة، لتبرز ألوان منتجاتك. تتتابع العروض والأقسام والجديد والأكثر طلبًا، مع شريط داكن واحد لأهم أخبارك. غيّر الكلمات والصور والألوان كما تحب.",
    ),
    price: THEME_PRICES.hattaf,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/hattaf.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A cover with a big picture on one side and your words on the other", "غلاف بصورة كبيرة في جهة وكلماتك في الجهة الأخرى"),
      bi("Tall product cards that show the second picture under the mouse", "بطاقات منتجات طويلة تُظهر الصورة الثانية عند مرور المؤشر"),
      bi("Category pictures, offers, new arrivals and best sellers", "صور للأقسام، وعروض، ومنتجات جديدة، والأكثر طلبًا"),
      bi("Sizes on the product page and as a filter", "المقاسات في صفحة المنتج وفي التصفية"),
      bi("Reviews, questions that open and close, and a journal", "آراء العملاء، وأسئلة تُفتح وتُغلق، ومدونة"),
      bi("A newsletter inside a clean white footer", "نشرة بريدية داخل تذييل أبيض مرتب"),
    ],
    sampleProducts: hattafProducts,
    rev: 1,
    pages: hattafPages,
    opensPages: true,
    demo: { name: bi("Hattaf", "هتاف"), about: bi("Shirts, scarves and balls for the people who sing until the last minute.", "قمصان وأوشحة وكرات لمن يغنّي حتى آخر دقيقة."), color: "#2e2e2e", phone: "70 000 0000" },
    build: hattafConfig,
  },
  {
    id: "khatwa",
    name: bi("Khatwa", "خطوة"),
    tagline: bi("A deep green store for shoes and bags", "متجر بأخضر داكن للأحذية والحقائب"),
    about: bi(
      "White pages, deep green bars, a big moving line of words, square photos and light titles. Change the words, the pictures and the colors as you like.",
      "صفحات بيضاء وأشرطة خضراء داكنة، وسطر كلمات كبير متحرك، وصور مربعة، وعناوين رفيعة. غيّر الكلمات والصور والألوان كما تحب.",
    ),
    price: THEME_PRICES.khatwa,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/khatwa.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("Edge-to-edge photos between the product rows", "صور بعرض الصفحة بين صفوف المنتجات"),
      bi("An edge-to-edge cover and a big moving line of words", "غلاف بعرض الصفحة وسطر كلمات كبير متحرك"),
      bi("Category pictures with one big tile", "صور أقسام مع صورة كبيرة"),
      bi("Product rows with tabs, and a second photo under the mouse", "صفوف منتجات بتبويبات، وصورة ثانية عند مرور المؤشر"),
      bi("Your story beside a picture", "قصتك بجانب صورة"),
      bi("A newsletter inside a deep green footer", "نشرة بريدية داخل تذييل أخضر داكن"),
    ],
    sampleProducts: khatwaProducts,
    rev: 1,
    pages: khatwaPages,
    opensPages: true,
    demo: { name: bi("Khatwa", "خطوة"), about: bi("Shoes and bags for every day.", "أحذية وحقائب لكل يوم."), color: "#17331a", phone: "70 000 0000" },
    build: khatwaConfig,
  },
  {
    id: "majlis",
    name: bi("Majlis", "مجلس"),
    tagline: bi("A calm furniture store in black and white", "متجر أثاث هادئ بالأبيض والأسود"),
    about: bi(
      "A wide dark cover with the header over it, rooms as pictures, products in tabs, your story and a journal. Black, white and soft grey with square corners. Change the words, the pictures and the colors and it fits any store.",
      "غلاف داكن عريض والترويسة فوقه، وغرف بالصور، ومنتجات في تبويبات، وقصتك ومدوّنة. أسود وأبيض ورمادي هادئ بحواف مربعة. غيّر الكلمات والصور والألوان فيناسب أي متجر.",
    ),
    price: THEME_PRICES.majlis,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/majlis.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A full-width cover with the header over it", "غلاف بعرض الصفحة والترويسة فوقه"),
      bi("Add to cart appears on the picture under the mouse", "زر الإضافة إلى السلة يظهر على الصورة تحت المؤشر"),
      bi("Picture tiles with white name labels", "مربعات صور بأسماء على بطاقات بيضاء"),
      bi("Your story beside a picture, and a wide photo band", "قصتك بجانب صورة، وشريط صورة عريض"),
      bi("Titles and products fade in on scroll", "العناوين والمنتجات تظهر بهدوء مع التمرير"),
    ],
    sampleProducts: majlisProducts,
    rev: 1,
    pages: majlisPages,
    opensPages: true,
    demo: { name: bi("Majlis", "مجلس"), about: bi("Sofas, tables, beds and lamps for every room.", "كنب وطاولات وأسرّة ومصابيح لكل غرفة."), color: "#0d0d0d", phone: "70 000 0000" },
    build: majlisConfig,
  },
  {
    id: "masar",
    name: bi("Masar", "مَسار"),
    tagline: bi("A streetwear store with wide photos and light serif titles", "متجر ملابس شارع بصور عريضة وعناوين أنيقة"),
    about: bi(
      "Near-black on white with one red. A slideshow, product rows, your categories in pictures, wide photo bands and your story. Change the words, the pictures and the colors as you like.",
      "أسود على أبيض مع أحمر واحد. صور متحركة، وصفوف منتجات، وأقسامك بالصور، وشرائط صور عريضة، وقصتك. غيّر الكلمات والصور والألوان كما تشاء.",
    ),
    price: THEME_PRICES.masar,
    tags: [bi("Bastah design", "تصميم بسطة")],
    shot: "/themes/masar.webp",
    features: [
      bi("Edit everything: change every text, every picture and every color", "عدّل كل شيء: غيّر كل نص وكل صورة وكل لون"),
      bi("Your current products are imported into it automatically", "تُستورد منتجاتك الحالية فيه تلقائيًا"),
      bi("A slideshow cover", "غلاف بصور متحركة"),
      bi("Your categories in pictures", "أقسامك بالصور"),
      bi("Your name in the middle, with the menu beside it and the cart as a word", "اسمك في المنتصف والقائمة بجانبه والسلة مكتوبة ككلمة"),
      bi("Product cards with the add button on the picture", "بطاقات منتجات وزر الإضافة على الصورة"),
      bi("A wide photo band and your story beside a picture", "شريط صورة عريض وقصتك بجانب صورة"),
      bi("A newsletter and a footer with your own columns", "نشرة بريدية وتذييل بأعمدتك الخاصة"),
    ],
    sampleProducts: masarProducts,
    rev: 1,
    pages: masarPages,
    opensPages: true,
    demo: { name: bi("Masar", "مَسار"), about: bi("Streetwear, shoes and skateboards.", "ملابس شارع وأحذية وألواح تزلج."), color: "#060606", phone: "70 000 0000" },
    build: masarConfig,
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

/* A theme made in Diwan is a copy of a design, and one made from a theme's preview carries what was made up to show it:
   reviews nobody wrote and header dropdowns to its sample pages. None of it goes on a merchant's store: the reviews block
   shows the customers' real ratings there, as in Bastah's own themes (other links to a sample page: relinkPages). */
const samplePage = (link: string | undefined) => samplePageId(pageIdOf(link ?? "") ?? 0);
function withoutMadeUp(c: StorefrontConfig): StorefrontConfig {
  const links = c.nav.links.map((l) => {
    if (!l.menu?.links && !l.menu?.cards) return l;
    const kept = l.menu.links?.flatMap((x) => {
      const under = x.links?.filter((y) => !samplePage(y.link));
      /* a heading keeps its place while links are left under it */
      return samplePage(x.link) && !under?.length ? [] : [{ ...x, link: samplePage(x.link) ? "" : x.link, ...(under ? { links: under } : {}) }];
    });
    const cards = l.menu.cards?.filter((x) => !samplePage(x.link));
    const { menu, ...plain } = l;
    /* a dropdown with nothing left is a plain link again */
    return menu.kind === "links" && !kept?.length && !cards?.length ? plain : { ...l, menu: { ...menu, ...(kept ? { links: kept } : {}), ...(cards ? { cards } : {}) } };
  });
  return { ...c, nav: { ...c.nav, links }, sections: c.sections.map((s) => (s.type === "reviews" && s.settings.items?.length ? { ...s, settings: { ...s.settings, source: "ratings" as const, items: [] } } : s)) };
}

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
    build: (_lang, o) => (o.samples ? designFrom(r.design) : withoutMadeUp(designFrom(r.design))),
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
  /* a theme staff made in Diwan before the code had one of that name keeps its name: merchants may have bought it */
  const t = designThemes.find((x) => x.id === id) ?? themes.find((x) => x.id === id);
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
    const raw = JSON.parse(demoSeed(lang).values["seen-products"]) as Record<string, unknown>[];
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

/** A theme he made himself (a saved design or a copy): it counts toward the ten he can keep (store/design.ts MAX_SAVED) and can be deleted */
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
/** The theme in use: Bastah's default until he picks another, and when the one he picked is gone (an id not known counts
    as gone only once the theme store's list is here) */
export function themeInUse({ active, custom }: ThemeState = loadThemeState()): string {
  const there = custom.some((c) => c.id === active) || !!findTheme(active) || (!!active && !active.startsWith("mine-") && !catalogKnown());
  return there ? active : DEFAULT_THEME_ID;
}

export const ownsLook = (themeId: string) => isOwnCopy() || isFreeTheme(themeId) || findTheme(themeId)?.inStore === false || loadThemeState().owned.some((o) => o.id === themeId);

/** Whether the merchant's store may have the looks that come with a theme: one they have, or one that needs no purchase (the server's rule) */
export const mayUseLook = (themeId: string) => ownsLook(themeId) || !notBought(themeId);

/** The store design with every look of a theme he has not bought put back to the plain one (the rule is in
    components/themeLooks.ts; the server runs it again for the store's visitors, from the purchases it recorded). */
export const withoutUnboughtLooks = (c: StorefrontConfig): StorefrontConfig => stripPaidLooks(c, mayUseLook);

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
  /* a note that a theme was not put on the store is about the one before */
  if (r.result === "ok") tellNote("design-saved");
  return r;
};
/* the design a theme is put on, by its version, and the look put on it */
const onVersion = () => versionNow(designGoesToDraft() ? "draft" : "design");
const withLook = (look: ThemeLook, how?: How): StorefrontConfig => designFrom(composeDesign(designNow(), look, pagesNow(), how));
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
  const lost = s.active === base && !customizedCopy(base, s);
  const copy = lost ? { id: newThemeId(), name: copyOf(findTheme(base)?.name[lang] ?? base, lang), look: lookOf(designNow()) } : undefined;
  const r = await sendOp({ op: "leave", kind: "themes", id: base, v: onVersion(), ...(copy ? { copy } : {}), config: withLook(builtLook(defaultTheme, lang)) });
  return r.result === "ok" ? base : null;
}

/** After the designer saved a theme being tried (/design?theme=...) as the store design. A free theme of the theme store
    tried this way without "Get it free" joins his themes, so My themes has its card, and is recorded on the server like one
    got there, so it stays the store's whatever it costs later. */
export async function joinTried(id: string): Promise<void> {
  const t = findTheme(id);
  if (!t || t.custom || t.inStore === false || isFreeTheme(id) || loadThemeState().owned.some((o) => o.id === id)) return;
  await buyTheme(t);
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
         refused change does (session.ts) */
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
    if (!s.owned.some((o) => o.id === t.id) && !setHereValues({ [KINDS.themes.key]: KINDS.themes.write({ ...s, owned: [...s.owned, { id: t.id, at: Date.now(), paid: t.price }] }) })) return { ok: false, why: "failed", said: null };
  }
  access?.bought.add(t.id);
  await Promise.all([reload(["themes"]), refreshThemeAccess()]);
  return { ok: true };
}

/** The look of a store design, copied so later edits to the design never change a saved theme. */
export function lookOf(c: StorefrontConfig): ThemeLook {
  const f = c.footer;
  const identity = Object.fromEntries(lookIdentity.map((k) => [k, c.identity[k]]));
  return JSON.parse(JSON.stringify({ theme: c.theme, nav: c.nav, texture: c.texture, sections: c.sections, cards: c.cards, cart: c.cart, productPage: c.productPage, categoryPage: categoryLook(c.categoryPage), footer: { background: f.background, text: f.text, style: f.style, columns: footerColumns(f), sizes: f.sizes, labels: f.labels, by: f.by }, header: c.header, identity, drawer: { items: c.drawer.items } })) as ThemeLook;
}

/* ---------------- Links to a theme's sample pages ---------------- */

/* A theme's sample pages (9100 to 9699) are not in the buyer's store: a link to one goes to his own page of the same kind (see matchPage) */
let samples: Map<number, InfoPage> | null = null;
const sampleOf = (id: number) => (samples ??= new Map(themes.flatMap((t) => t.pages?.() ?? []).map((p) => [p.id, p] as const))).get(id);
/** The title of a theme's sample page, to find his page of the same kind */
const sampleWords = (id: number) => { const p = sampleOf(id); return p ? [p.title.en, p.title.ar] : []; };
/** Whether a link of the design (`now`) is where the theme's own (`theirs`) was led, with the pages the store had at that time:
    the same place, or for one to a sample page the store's own page that fits it, a page gone since, or the products (`shop`) */
function ledTo(theirs: string, now: string, words: string[], pages: InfoPage[], shop: string): boolean {
  if (theirs === now) return true;
  const id = pageIdOf(theirs), to = pageIdOf(now);
  if (id === null || !samplePageId(id)) return false;
  if (to === null) return !now || now === shop;
  const page = pages.find((p) => p.id === to);
  return !page || !!matchPage([...sampleWords(id), ...words], [page]);
}
/** The words of a link to one of the store's pages: the page's own title, in a language it has none the theme's word */
const pageWords = (p: { title: Bi }, label: Bi): Bi => ({ en: p.title.en?.trim() ? p.title.en : label.en, ar: p.title.ar?.trim() ? p.title.ar : label.ar });

/* ---------------- What is the theme's and what is the merchant's ----------------
   The menu and the footer mix links the theme in use brought with links the merchant wrote. They are told apart by a mark
   (`by`), never by their words: "Shop" to the products is as much a merchant's link as a theme's.
   - A theme put on gives each of its links and column titles a print of itself (navPrint, tabPrint, titlePrint). One that still
     matches its print is the theme's: it leaves with the theme.
   - One changed since, or with no mark, is the merchant's: it goes along to every theme. Coming back to a kept design, the
     links are taken as they are now, in the places they had there; one that is not there any more was deleted, and stays so.
   - The menu and the footer keep a print of all the theme put in them (nav.by, footer.by), so one of the theme's that is
     missing is known to be deleted (keepWork), and the menu is known to be one a theme's links belong in (mergeNav).
   - The rest of the look has one print (nav.made, lookPrint), so any change in it is seen, a thing taken away too.
   A design saved before the marks gets them when it is read (withMarks): what the theme it is made with has at the same place
   is the theme's, and anything else stays the merchant's. */
type NavLink = StorefrontConfig["nav"]["links"][number];
type Nav = StorefrontConfig["nav"];
/* a theme's link or title the merchant changed: never the theme's again, whatever it is changed to */
const CHANGED = "x";
/* a link only this saved design has (it was not on the store when it was saved): not deleted since, so it comes back */
const ONLY_HERE = "s";
/* the same for a theme's link the merchant changed: another design of that theme went on, with its own words in its place
   (How.apart), so the store lost it with no one deleting it */
const CHANGED_HERE = "xs";
const changed = (by: string | undefined) => by === CHANGED || by === CHANGED_HERE;

/* nav.by of a menu with none of the theme's links (it has none, or each is one of the merchant's already), where a theme's
   links stood beside the merchant's before: the next theme's do too */
const BESIDE = "b";

/** A short print of a value (cyrb53) */
function print(v: unknown): string {
  const s = JSON.stringify(v);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ s.charCodeAt(i), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `p${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}
const sameBi = (a?: Bi, b?: Bi) => (a?.en ?? "") === (b?.en ?? "") && (a?.ar ?? "") === (b?.ar ?? "");
/* a dropdown's content, in any order of its fields: a saved design writes them in its own */
const menuShape = (m: NavLink["menu"]) => JSON.stringify(m ?? null, (k, v) => (k === "id" || k === "key" ? undefined : v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v));
/* (as a saved design has it, so saving changes no print) */
const navPrint = (link: NavLink) => {
  const l = sanitizeDesign({ nav: { links: [link] } }).nav?.links[0] ?? link;
  return print([l.en, l.ar, l.to ?? "", l.color ?? "", menuShape(l.menu)]);
};
const tabPrint = (tab: FooterTab) => {
  const l = sanitizeDesign({ footer: { tabs: [tab] } }).footer?.tabs?.[0] ?? tab;
  return print([l.label.en, l.label.ar, l.link]);
};
const titlePrint = (c: FooterColumn) => print([(c.title?.en ?? "").trim(), (c.title?.ar ?? "").trim()]);
const marked = (by: string | undefined): by is string => !!by && !changed(by) && by !== ONLY_HERE;
const navTheirs = (l: NavLink) => marked(l.by) && l.by === navPrint(l);
const tabTheirs = (l: FooterTab) => marked(l.by) && l.by === tabPrint(l);
const hisColumn = (c: FooterColumn) => !c.by || c.by === ONLY_HERE;
/** What a theme put in the menu, and in the footer: its links in their order, and which of them are as it wrote them */
const navPut = (links: NavLink[]) => print(links.filter(navTheirs).map((l) => l.by));
const footerPut = (cols: FooterColumn[]) =>
  print(cols.filter((c) => c.kind === "custom" && !hisColumn(c) && c.links?.some(tabTheirs)).map((c) => [c.id, c.visible !== false, c.by === titlePrint(c), c.links!.filter((l) => l.by && l.by !== ONLY_HERE).map((l) => [l.id, l.visible !== false, tabTheirs(l)])]));

/* The footer columns of their own that Bastah's themes come with, by id */
let themeCols: Map<string, FooterColumn[]> | null = null;
function themeColumns(id: string): FooterColumn[] {
  if (!themeCols) {
    themeCols = new Map();
    for (const t of [defaultTheme, ...themes]) for (const c of footerColumns(t.build("en", { samples: false }).footer)) if (c.kind === "custom") themeCols.set(c.id, [...(themeCols.get(c.id) ?? []), c]);
  }
  return themeCols.get(id) ?? [];
}

/* The parts of a design, or of a look, that hold links of both */
type Mixed = { nav: Nav; sections: SectionConfig[]; footer: { columns?: FooterColumn[]; by?: string } };
/** The same with every mark there and up to date (see above). `of`: the theme it is made with, for one saved before the marks */
function withMarks<T extends Mixed>(c: T, of: () => ThemeInfo | null | undefined, pages: InfoPage[]): T {
  const theme = () => of()?.build("en", { samples: false });
  let { nav, footer } = c;
  if (nav?.links && nav.by === undefined) {
    const theirs = theme()?.nav.links ?? [], shop = shopTarget(c as unknown as StorefrontConfig);
    const same = (t: NavLink, l: NavLink) => sameBi(t, l) && (t.color ?? "") === (l.color ?? "") && menuShape(t.menu) === menuShape(l.menu) && ledTo(t.to ?? "", l.to ?? "", [t.en, t.ar], pages, shop);
    /* (each of the theme's is there once: the same link a second time is the merchant's) */
    const found = new Set(pairs(theirs, nav.links, [same]).values());
    const links = nav.links.map((l) => ({ ...l, by: found.has(l) ? navPrint(l) : undefined }));
    nav = { ...nav, links, by: navPut(links) };
  } else if (nav?.links) nav = { ...nav, links: nav.links.map((l) => (marked(l.by) && !navTheirs(l) ? { ...l, by: CHANGED } : l)) };
  if (footer?.columns && footer.by === undefined) {
    const same = (t: FooterTab, l: FooterTab) => {
      const words = [t.label.en, t.label.ar], page = pages.find((p) => p.id === pageIdOf(l.link));
      const place = t.link.trim() ? ledTo(t.link, l.link, words, pages, "") : !l.link.trim() || (!!page && !!matchPage(words, [page]));
      return place && (sameBi(t.label, l.label) || (!!page && sameBi(l.label, pageWords(page, t.label))));
    };
    const columns = footer.columns.map((col) => {
      const theirs = col.kind === "custom" ? themeColumns(col.id) : [];
      if (!theirs.length) return col;
      const links = (col.links ?? []).map((l) => {
        const t = theirs.flatMap((x) => (x.links ?? []).filter((y) => y.id === l.id));
        return t.length ? { ...l, by: t.some((x) => same(x, l)) ? tabPrint(l) : CHANGED } : l;
      });
      return { ...col, links, by: theirs.some((x) => sameBi(x.title, col.title)) ? titlePrint(col) : CHANGED };
    });
    /* a link of the theme that is missing was deleted, but for one to a page: the store may have had no such page */
    const gone = footerColumns(theme()?.footer ?? {}).some((t) => t.links?.some((l) => l.link.trim() && pageIdOf(l.link) === null && !columns.some((x) => x.id === t.id && x.links?.some((y) => y.id === l.id))));
    footer = { ...footer, columns, by: gone ? CHANGED : footerPut(columns) };
  } else if (footer?.columns) {
    footer = { ...footer, columns: footer.columns.map((col) => (col.kind !== "custom" ? col : { ...col, ...(marked(col.by) && col.by !== titlePrint(col) ? { by: CHANGED } : {}), links: (col.links ?? []).map((l) => (marked(l.by) && !tabTheirs(l) ? { ...l, by: CHANGED } : l)) })) };
  }
  return { ...c, nav, footer };
}
/** A theme's look as it comes: every link in it is the theme's. A link's name (`key`) is made of what it is, so the same link is
    found again each time the theme is put on. */
function allTheirs<T extends Mixed>(look: T): T {
  const links = (look.nav?.links ?? []).map((l) => ({ ...l, key: `t${navPrint(l)}`, by: navPrint(l) }));
  const columns = look.footer.columns?.map((c) => (c.kind === "custom" ? { ...c, by: titlePrint(c), links: (c.links ?? []).map((l) => ({ ...l, by: tabPrint(l) })) } : c));
  return { ...look, nav: { ...look.nav, links, by: navPut(links) }, footer: { ...look.footer, ...(columns ? { columns, by: footerPut(columns) } : {}) } };
}

/* The themes there were before the marks. A design a merchant saved then with no theme under its name is read as the one that
   has most of its blocks. */
const BEFORE_MARKS = [MADA_THEME_ID, "atelier", "lamma"];
const madeFrom = (sections: SectionConfig[]): ThemeInfo | undefined =>
  themes.filter((t) => BEFORE_MARKS.includes(t.id)).find((t) => {
    const ids = new Set(t.build("en", { samples: false }).sections.map((s) => s.id));
    return sections.length > 0 && sections.filter((s) => ids.has(s.id)).length * 2 > sections.length;
  });
/** The theme the store's design is made with */
function themeNow(c: Mixed, s: ThemeState = loadThemeState()): ThemeInfo | undefined {
  const own = s.custom.find((x) => x.id === s.active);
  return own ? findTheme(own.from) ?? madeFrom(c.sections) : findTheme(s.active) ?? defaultTheme;
}

/* How a look is put on. `saved`: a design kept in My themes, with what was the merchant's in it (none: a theme as it comes).
   `apart`: the design left is another one kept of the same theme, so each keeps its own words in the theme's links.
   `reset`: back to the original, so the theme's footer columns come without what was added to them. */
type How = { saved?: Pick<CustomTheme, "from">; apart?: boolean; reset?: boolean };

/** Each of `a` with the one of `b` that is the same, by the first rule that finds one */
function pairs<T>(a: T[], b: T[], rules: ((x: T, y: T) => boolean)[]): Map<T, T> {
  const out = new Map<T, T>(), left = new Set(b);
  for (const same of rules) {
    for (const x of a) {
      const y = out.has(x) ? undefined : [...left].find((z) => same(x, z));
      if (!y) continue;
      out.set(x, y);
      left.delete(y);
    }
  }
  return out;
}
const sameKey = (a: NavLink, b: NavLink) => !!a.key && a.key === b.key;
const place = (l: NavLink) => l.was ?? l.to ?? "";
const navRules = [
  (a: NavLink, b: NavLink) => sameKey(a, b) && (sameBi(a, b) || place(a) === place(b)),
  (a: NavLink, b: NavLink) => sameBi(a, b) && place(a) === place(b),
  sameKey,
  sameBi,
  (a: NavLink, b: NavLink) => !a.menu && !b.menu && place(a) === place(b) && !["", "products", "footer"].includes(place(a)),
];

/** The links with a name (`key`) each, no two the same. Two themes can have the same link: one the merchant changed keeps its
    name when the other theme's own comes beside it, so it is found again in the design it was changed in. */
function named(links: NavLink[]): NavLink[] {
  const order = [...links.filter((l) => !navTheirs(l)), ...links.filter(navTheirs)], keyed = withNavKeys(order);
  return links.map((l) => keyed[order.indexOf(l)]);
}

/** The menu of a store with a look put on (both with their marks), and the side menu, which keeps the links left out of it by
    their place. A theme's links fill a menu that has none of the merchant's; a menu that mixed both keeps the merchant's and
    gets the theme's beside them, but one to a place theirs already lead to (a dropdown always comes, it leads to more than
    one). Only one of them leads to the categories: the merchant's, when there is one. `old`: the look is from before the marks,
    so a link in it that the store does not have may never have been there: it stays. A menu is a mixed one while a theme's link
    is in it, once a theme put links in it (nav.by) even if none is left, or while a theme that has none is on (BESIDE). */
function mergeNav(cur: StorefrontConfig, look: Mixed & { drawer?: ThemeLook["drawer"] }, how: How, old: boolean): { nav: { links: NavLink[]; by?: string }; drawer: StorefrontConfig["drawer"] } {
  const was = cur.sections, now = look.sections;
  const has = (list: SectionConfig[], id?: string) => !!id && list.some((s) => s.id === id);
  /* a link of his to a block of the old design that the new one does not have would be hidden from customers: it leads to the
     products (one to the row of all the categories: to the new design's row), and `was` keeps the block, so it leads there
     again with a design that has it. One he pointed somewhere else since then stays where he pointed it. */
  const lead = ({ was: first, ...l }: NavLink): NavLink => {
    const moved = !!first && (l.to === "products" || (categoryRows().has(first) && l.to === categoryRow(was)));
    if (moved && has(now, first)) return { ...l, to: first };
    if (!moved && (l.to === "products" || !has(was, l.to) || has(now, l.to))) return l;
    const from = moved ? first : l.to!;
    return { ...l, to: (!l.menu && categoryRows().has(from) && categoryRow(now)) || "products", was: from };
  };
  /* where each link was in the menu now and in the look's, for the side menu */
  type Put = { l: NavLink; at?: number; there?: number };
  const theirs = look.nav?.links ?? [];
  const all = cur.nav?.links ?? [], his = all.filter((l) => !navTheirs(l));
  const own = ({ by, ...l }: NavLink): NavLink => (changed(by) ? { ...l, by: CHANGED } : l);
  const bring = (l: NavLink): Put => ({ l: lead(own(l)), at: all.indexOf(l) });
  const come = (l: NavLink): Put => ({ l: navTheirs(l) ? l : own(l), there: theirs.indexOf(l) });
  /* the theme's links that would stand twice beside these */
  const beside = (mine: NavLink[]) => {
    const cats = mine.some(toCategories), dropdown = mine.some((m) => m.menu?.kind === "categories");
    return (t: NavLink) =>
      (cats && !t.menu && toCategories(t)) || (cats && categoryName(t)) || (dropdown && t.menu?.kind === "categories") || mine.some((m) => sameBi(m, t) || (!!t.to && !t.menu && !m.menu && m.to === t.to));
  };
  const empty = navPut([]);
  const mixed = his.length < all.length || (cur.nav?.by ?? empty) !== empty;
  let put: Put[];
  if (!how.saved) {
    const mine = his.map(bring), twice = beside(mine.map((x) => x.l));
    /* a menu all the merchant's own stays as it is, unless a theme's links went only because the design before this one has none */
    put = !mine.length ? theirs.map(come) : !mixed ? mine : [...mine, ...theirs.filter((t) => !twice(t)).map(come)];
  } else {
    const kept = theirs.filter((l) => !navTheirs(l));
    /* the other design kept of this theme has its own words for the theme's links */
    const apart = (l: NavLink) => (!!how.apart && l.by === CHANGED) || l.by === CHANGED_HERE;
    const mine = his.filter((l) => !(l.by === CHANGED && theirs.some((t) => !!t.by && (how.apart || t.by === CHANGED_HERE) && sameKey(t, l))));
    const same = pairs(kept.filter((l) => !apart(l)), mine, navRules);
    const paired = new Set(same.values());
    const more = mine.filter((l) => !paired.has(l)).map(bring);
    /* the design comes back as it was left: a theme's link in it goes only for one that opens the same with the same words */
    const twice = (t: NavLink) => more.some((x) => sameBi(x.l, t) || (toCategories(x.l) && toCategories(t)));
    /* one to a block the merchant took out of this design was led elsewhere by the others: here it is as it was left */
    const back = (l: NavLink, x: Put): Put => (x.l.was && x.l.was === l.to ? { ...x, l: { ...x.l, to: l.to, was: undefined } } : x);
    put = [
      ...theirs.flatMap((l) => {
        if (navTheirs(l)) return twice(l) ? [] : [come(l)];
        const m = same.get(l);
        return m ? [back(l, bring(m))] : apart(l) || old || l.by === ONLY_HERE ? [come(l)] : [];
      }),
      ...more,
    ];
  }
  /* none of a theme's here (Lamsa has no menu): the next design's come back beside his */
  const links = put.map((x) => x.l), none = !links.some(navTheirs);
  const hidden = (d?: { items: StorefrontConfig["drawer"]["items"] }) => d?.items.find((x) => x.kind === "links")?.hidden ?? [];
  const out = hidden(cur.drawer), outThere = how.saved ? hidden(look.drawer) : [];
  const left = [...out.filter((k) => !/^\d+$/.test(k)), ...put.flatMap((x, i) => ((x.at !== undefined ? out.includes(String(x.at)) : outThere.includes(String(x.there))) ? [String(i)] : []))];
  return {
    nav: { links: named(links), by: none && how.saved && look.nav?.by !== empty ? look.nav?.by : none && mixed ? BESIDE : undefined },
    drawer: out.length || left.length ? { ...cur.drawer, items: cur.drawer.items.map((x) => (x.kind === "links" ? { ...x, hidden: left } : x)) } : cur.drawer,
  };
}
/** The row of a design that fills itself with all his categories */
const categoryRow = (sections: SectionConfig[]) => sections.find((s) => s.type === "tiles" && s.settings.auto)?.id;
/* the ids those rows have in Bastah's themes, where a theme's menu leads to one */
let rowIds: Set<string> | null = null;
const categoryRows = () => (rowIds ??= new Set([defaultTheme, ...themes].flatMap((t) => { const c = t.build("en", { samples: false }); return c.sections.filter((s) => s.type === "tiles" && s.settings.auto && c.nav.links.some((l) => l.to === s.id)).map((s) => s.id); })));
const categoryName = (l: Bi) => /^(categories|shop by category)$/i.test(l.en.trim()) || /^(الأقسام|التصنيفات|تسوّق حسب القسم)$/.test(l.ar.trim());
/** A menu link that opens the store's categories: the dropdown of all of them, a link to their row, or one with that name */
const toCategories = (l: NavLink) => l.menu?.kind === "categories" || categoryRows().has(l.was ?? l.to ?? "") || categoryName(l);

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
    /* No shipping page: the returns policy is the closest (and it is named as his page is). A sample page's link takes his
       page's own title too: a theme's "Exchanges" is his "Return policy" */
    if (m) return { ...x, link: `page:${m.page.id}`, label: m.near || id !== null ? pageWords(m.page, x.label) : x.label };
    /* An empty link the theme left for him to fill stays; a sample page he does not have goes */
    return id === null ? x : null;
  };
}

const fixLinks = (list: FooterTab[] | undefined, fix: (x: FooterTab) => FooterTab | null) => (list ?? []).map(fix).filter((x): x is FooterTab => !!x);

/** His footer with the footer of a theme (or of a saved look) put on it, both with their marks. The layout (colors, style, columns,
    sizes, titles) comes from the theme; his own details (contact, socials, about, address, licenses, his links) stay. The
    theme's words only fill what he left empty, never the social accounts. No link is kept to a page the store does not have. */
function mergeFooter(cur: Footer, look: ThemeLook["footer"] & Partial<Footer>, pages: InfoPage[], how: How, old: boolean): Footer {
  const linker = pageLinker(pages);
  /* a theme's link takes its print where it is led */
  const fix = (l: FooterTab): FooterTab | null => {
    const { by, ...plain } = l;
    const out = linker(plain);
    return out && (tabTheirs(l) ? { ...out, by: tabPrint(out) } : changed(by) ? { ...out, by: CHANGED } : out);
  };
  const fill = (k: "email" | "whatsapp" | "telegram") => (cur[k]?.trim() ? cur[k] : look[k]?.trim() || "");
  const fillBi = (mine: Bi, theirs?: Bi): Bi => ({ en: mine?.en?.trim() ? mine.en : theirs?.en ?? "", ar: mine?.ar?.trim() ? mine.ar : theirs?.ar ?? "" });
  const f: Footer = { ...cur, background: look.background, text: look.text, tabs: fixLinks(cur.tabs, linker), email: fill("email"), whatsapp: fill("whatsapp"), telegram: fill("telegram"), about: fillBi(cur.about, look.about), address: fillBi(cur.address, look.address) };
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
  const nowOf = (col: FooterColumn) => mineNow.find((c) => c.kind === "custom" && c.id === col.id);
  /* a column of the merchant's own: one whose every link led to a missing page goes with them */
  const own = ({ by: _by, ...col }: FooterColumn): FooterColumn[] => {
    void _by;
    const links = fixLinks(col.links, fix);
    return links.length || !col.links?.length ? [{ ...col, links }] : [];
  };
  const theirs = footerColumns({ columns: look.columns }).flatMap((col): FooterColumn[] => {
    const now = nowOf(col);
    if (isHisColumn(col.kind)) {
      const mine = mineNow.find((c) => c.kind === col.kind);
      const byHim = !!mine?.byHim;
      return [{ id: col.id, kind: col.kind, visible: !byHim || mine?.visible !== false, ...(byHim ? { byHim: true } : {}) }];
    }
    if (col.kind !== "custom") return [{ id: col.id, kind: col.kind, visible: col.visible !== false }];
    if (hisColumn(col)) return now ? own(now) : old || col.by === ONLY_HERE ? own(col) : [];
    /* a theme's column: its links, and in it the ones the merchant changed or added, as they are now */
    const list = col.links ?? [];
    const apart = (l: FooterTab) => (!!how.apart && l.by === CHANGED) || l.by === CHANGED_HERE;
    const mine = how.reset ? [] : (now?.links ?? []).filter((l) => !tabTheirs(l) && !(l.by === CHANGED && list.some((x) => x.id === l.id && (how.apart || x.by === CHANGED_HERE))));
    const added = mine.filter((m) => !list.some((l) => l.id === m.id));
    const links = fixLinks(
      [
        ...list.flatMap((l) => {
          const m = mine.find((x) => x.id === l.id);
          if (m) return [m];
          if (tabTheirs(l)) return added.some((x) => sameBi(x.label, l.label) && x.link === l.link) ? [] : [l];
          return apart(l) || old || l.by === ONLY_HERE ? [l] : [];
        }),
        ...added,
      ],
      fix,
    );
    const titled = !how.reset && now?.by === CHANGED && !(how.apart && col.by === CHANGED) ? now : col;
    /* a column whose every link led to a missing page goes with them */
    return links.length || !list.length || titled.by === CHANGED ? [{ ...col, title: titled.title, by: titled.by, visible: col.visible !== false, links }] : [];
  });
  /* His own columns that the theme does not have stay at the end, with the links that still lead somewhere. A column another
     theme brought goes with that theme: only what the merchant wrote in it stays. */
  const ids = new Set(look.columns.map((c) => c.id));
  const mine = mineNow
    .filter((col) => col.kind === "custom" && !ids.has(col.id))
    .flatMap((col): FooterColumn[] => {
      if (hisColumn(col)) return own(col);
      const links = fixLinks(col.links?.filter((l) => !tabTheirs(l)), fix);
      return links.length || col.by === CHANGED ? [{ ...col, links }] : [];
    });
  f.columns = [...theirs, ...mine];
  f.by = footerPut(f.columns);
  return f;
}

/** A look put on a store design. It starts from his design and only the look's parts change (storefront/config.ts
    withThemeLook, the one list of them): his logo, store name, the line under it, his menu links, contact details,
    announcement bar, page background, words and page blocks stay as they are (the list he is shown before: applyKeeps
    in themesContent.ts, keep it in step). `raw`: the same before the theme's links are led to his pages (asItCame). */
function putOn(cur: StorefrontConfig, look: ThemeLook, pages: InfoPage[], how: How): { design: StorefrontConfig; raw: StorefrontConfig } {
  const mine = withMarks({ ...cur, footer: { ...cur.footer, columns: footerColumns(cur.footer) } }, () => themeNow(cur), pages);
  const l = how.saved ? withMarks(look, () => findTheme(how.saved?.from) ?? madeFrom(look.sections), pages) : allTheirs(look);
  const { nav, drawer } = mergeNav(mine, l, how, look.nav?.by === undefined);
  const raw = withThemeLook({ ...mine, drawer }, l, {
    navLinks: nav.links,
    footer: mergeFooter(mine.footer, l.footer, pages, how, look.footer.by === undefined),
    showLogo: (theirs) => keptShowLogo(cur, theirs),
  });
  /* the theme's links to its sample pages lead to the store's own pages (or its products), and are marked as they lead now */
  const design = relinkPages(raw, pages, sampleWords);
  const links = design.nav.links.map((x, i) => (navTheirs(raw.nav.links[i]) ? { ...x, by: navPrint(x) } : x));
  const { made: _made, ...rest } = design.nav;
  void _made;
  const made = how.saved ? {} : { made: lookPrint(design) };
  return { design: { ...design, nav: { ...rest, links, by: nav.by ?? navPut(links), ...made } }, raw };
}
/** A print of all in a store design that comes with a look (withThemeLook), as a saved design has it: put on a plain design,
    so what is the merchant's in the same parts does not count (the basket's terms, the language button, the logo). The menu's
    links and the footer's columns have prints of their own, and a row's name (`key`) is new each time it is built. */
function lookPrint(c: StorefrontConfig): string {
  const l = lookOf(withDeliveryLine(designFrom(JSON.parse(JSON.stringify(c))), undefined));
  const { background, text, style, sizes, labels } = l.footer;
  const plain = withThemeLook(defaultConfig, l, { navLinks: [], footer: { ...defaultConfig.footer, background, text, style: style ?? defaultConfig.footer.style, sizes, labels }, showLogo: () => true });
  return print(inOrder({ ...lookOf(plain), nav: { ...plain.nav, by: undefined, made: undefined } }));
}
/** A value with the fields of every object in one order, and no row names */
const inOrder = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(inOrder) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== "key" && x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, inOrder(x)])) : v;

/** A store design with a look put on it (see putOn and How): a theme's, or with `saved` one kept in My themes */
export const composeDesign = (cur: StorefrontConfig, look: ThemeLook, pages?: InfoPage[], how: How = {}): StorefrontConfig => putOn(cur, JSON.parse(JSON.stringify(look)) as ThemeLook, pages ?? loadPages(), how).design;

/** A whole theme design (as its build makes it) on his store: the same as putting its look on (composeDesign),
    so everything of his stays, every part of the design not a look included. As it is a whole design, a look part it
    leaves out is the plain one (the category page's title and rows), and its footer's words fill what his leaves empty
    (see mergeFooter). The theme's own footer columns come as it made them (`reset`: the designer's "back to the original"
    uses this); false keeps the links he added to them. */
export function adoptTheme(cur: StorefrontConfig, built: StorefrontConfig, pages?: InfoPage[], reset = true): StorefrontConfig {
  const b = JSON.parse(JSON.stringify(built)) as StorefrontConfig;
  return putOn(cur, { ...b, categoryPage: categoryLook(b.categoryPage) ?? {}, footer: { ...b.footer, columns: footerColumns(b.footer) } }, pages ?? loadPages(), { reset }).design;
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
/* a design's look to compare, read like a saved one, with one line under the delivery perk, which follows how the store
   delivers, and without what is compared apart (the menu's links, the footer's columns) or is not the theme's: whether
   the logo shows, once there is one (keptShowLogo) */
function plainLook(c: StorefrontConfig, byHim: boolean | undefined) {
  const { nav, footer, identity, ...rest } = lookOf(withDeliveryLine(designFrom(JSON.parse(JSON.stringify(c))), undefined));
  return { ...rest, nav: { ...nav, links: undefined, by: undefined, made: undefined }, footer: { ...footer, columns: undefined, by: undefined }, identity: { ...identity, ...(byHim ? {} : { showLogo: undefined }) } };
}
/* the words a theme had before it was given better ones: a store that still has them did not write them */
const WORDS_BEFORE = new Map([
  ["Have a look at what just arrived", "A short line about your new collection"], ["ألقِ نظرة على ما وصل حديثًا", "سطر قصير عن مجموعتك الجديدة"],
  ["One of our favorites", "A short line about your best product"], ["من القطع المفضلة لدينا", "سطر قصير عن أفضل منتج لديك"],
]);
/** Whether a part of the store's design is as the theme makes it, whatever pages the store had when the theme was put on. The names
    (`key`) its rows get when built do not count. */
function asMade(theirs: unknown, now: unknown, pages: InfoPage[], shop: string, name = "", words: string[] = []): boolean {
  if (typeof theirs === "string" && typeof now === "string" && linkKeys.includes(name)) return ledTo(theirs, now, words, pages, shop);
  if (Array.isArray(theirs)) return Array.isArray(now) && theirs.length === now.length && theirs.every((x, i) => asMade(x, now[i], pages, shop, name, words));
  if (!theirs || typeof theirs !== "object") return (theirs ?? null) === (now ?? null) || (typeof theirs === "string" && WORDS_BEFORE.has(theirs) && WORDS_BEFORE.get(theirs) === now);
  if (!now || typeof now !== "object") return false;
  const a = theirs as Record<string, unknown>, b = now as Record<string, unknown>;
  const around = Object.values(a).flatMap((v) => (v && typeof v === "object" && typeof (v as Bi).en === "string" ? [(v as Bi).en, (v as Bi).ar] : []));
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => k === "key" || asMade(a[k], b[k], pages, shop, k, around));
}
/* A look with how it is put on (How) */
type Next = { look: ThemeLook; how: How };
/** What the merchant sees of a menu and a footer, one row for each link and column. A theme's own link to a page counts
    without its words or place: they follow the store's pages. */
function seen(c: StorefrontConfig): { menu: string; footer: string[] } {
  const out = c.drawer.items.find((x) => x.kind === "links")?.hidden ?? [];
  const row = (l: { by?: string }, theirs: boolean, all: unknown[], his: unknown[]) => JSON.stringify([theirs, l.by === CHANGED, ...all, ...(theirs ? [] : his)]);
  return {
    menu: c.nav.links.map((l, i) => row(l, navTheirs(l), [l.en, l.ar, l.color ?? "", menuShape(l.menu), out.includes(String(i))], [l.to ?? ""])).join(),
    footer: footerColumns(c.footer).flatMap((x) => [
      `${x.id} ${x.kind} ${x.visible !== false} ${x.kind === "custom" ? titlePrint(x) : ""}`,
      ...(x.links ?? []).map((l) => `${x.id}/${l.id} ${row(l, tabTheirs(l), [l.visible !== false], [l.label, l.link])}`),
    ]),
  };
}
/** Whether coming back to this theme gives the store's design (with its marks) as it is now, so no copy of it is needed:
    nothing in it was changed or taken away since the theme was put on, and the menu and the footer are the same after a trip
    through the design that is next (`next`), or through any kept one (each puts the merchant's links in its own order).
    What the merchant did elsewhere since (a page written, a logo) is no change of the theme. */
function asItCame(cur: StorefrontConfig, t: ThemeInfo, s: ThemeState, next?: Next): boolean {
  if (navPut(cur.nav.links) !== (cur.nav.by === BESIDE ? navPut([]) : cur.nav.by) || footerPut(footerColumns(cur.footer)) !== cur.footer.by) return false;
  /* (a print from before Bastah changed the plain design does not match: then the theme as it comes today is what tells) */
  const looks = cur.nav.made && lookPrint(cur), kept = looks === cur.nav.made;
  const pages = pagesNow() ?? loadPages(), now = seen(cur), had = new Set(now.footer);
  const trips: Next[] = [...(next ? [next] : []), ...s.custom.map((c) => ({ look: c.look, how: { saved: c } }))];
  /* the default design also as a new store has it */
  const first = [...(["ar", "en"] as const).map((l) => lookOf(t.build(l, { samples: false, storeName: loadSetup()?.name }))), ...(t.id === DEFAULT_THEME_ID ? [lookOf(defaultConfig)] : [])];
  return first.some((look) => {
    const { design, raw } = putOn(cur, look, pages, {});
    /* a design saved before it had a print of its look */
    if (!cur.nav.made && !asMade(plainLook(raw, cur.identity.showLogoByHim), plainLook(cur, cur.identity.showLogoByHim), pages, shopTarget(cur))) return false;
    const made = lookPrint(design);
    if (!kept && looks !== made) return false;
    return [design, ...trips.map((x) => putOn(putOn(cur, x.look, pages, x.how).design, look, pages, {}).design)].every((back) => {
      const then = seen(back);
      /* (the footer: more of the theme's could come now, to pages written since) */
      return then.menu === now.menu && then.footer.filter((x) => had.has(x)).join() === now.footer.join() && back.nav.made === made;
    });
  });
}
/** His themes with the design in use kept, before another theme takes its place: what he changed in a theme (its pictures,
    words, blocks, colors) must be there when he comes back. A theme he changed is kept as his copy of it in My themes, the
    one "Customize" makes ("Bayti (my copy)"), so a trip to another theme loses nothing and applyTheme brings it back. A
    design he saved, or a copy in use, keeps its last state. A theme left as it came needs no copy. The one left is the
    merchant's version of the theme from then on: one from before stays beside it as a copy (`copyOf`). `next`: the design that
    is put on now. */
function keepWork(s: ThemeState, lang: Lang, next?: Next): ThemeState {
  if (demoActive()) return s;
  const design = designNow();
  const cur = withMarks({ ...design, footer: { ...design.footer, columns: footerColumns(design.footer) } }, () => themeNow(design, s), pagesNow() ?? loadPages());
  if (s.custom.some((c) => c.id === s.active)) return { ...s, custom: s.custom.map((c) => (c.id === s.active ? { ...c, look: lookOf(cur) } : c)) };
  const t = findTheme(s.active) ?? defaultTheme;
  if (unboughtBase(t.id, s)) return s;
  /* kept already: that one, not a second */
  const look = lookOf(cur), checked = (l: ThemeLook) => JSON.stringify(sanitizeDesign(JSON.parse(JSON.stringify(l))));
  const had = s.custom.find((c) => c.from === t.id && !isOwnMade(c) && checked(c.look) === checked(look));
  if (had) return s;
  const custom = s.custom.map((c) => (c.from === t.id && !isOwnMade(c) ? { ...c, copyOf: (s.names?.[t.id] ?? t.name[lang]).slice(0, NAME_MAX) } : c));
  if (asItCame(cur, t, s, next)) return { ...s, custom };
  const name = s.names?.[t.id] ?? t.name[lang], word = lang === "ar" ? "نسختي" : "my copy", first = `${name} (${word})`.slice(0, NAME_MAX);
  const kept: CustomTheme = { id: newThemeId(), name: custom.some((c) => c.name === first) ? copyName(name, word, custom.map((c) => c.name)) : first, at: Date.now(), look, from: t.id };
  return { ...s, custom: [...custom, kept] };
}
/** A theme tried in the designer (/design?theme=<id>) on the store's design. It is the version merchants get, as "Use this theme"
    puts it on: the designer's Save keeps it on the store as it is, so it has none of what is made up to show a theme
    (reviews nobody wrote, links to its sample pages). The products shown with it are samples (previewProducts), never saved. */
export const tryOn = (cur: StorefrontConfig, t: ThemeInfo, lang: Lang, storeName?: string): StorefrontConfig =>
  adoptTheme(cur, t.build(lang, { samples: false, storeName }), undefined, false);

/** Whether the design he leaves was kept as his and the one he goes to is another of the same theme (or one he saved himself):
    each has its own words in the theme's links, and neither gets the other's (`s`: after keepWork). */
function keptApart(before: ThemeState, s: ThemeState, to: CustomTheme | undefined): boolean {
  const left = s.custom.find((c) => c.id === before.active) ?? s.custom[before.custom.length];
  return !!to && !!left && (!left.from || !to.from || left.from === to.from);
}

/** The merchant's version of a theme: the one kept when it was left, or that "Customize" made */
const versionIn = (s: ThemeState, t: ThemeInfo) => s.custom.find((c) => c.id === t.id) ?? (t.look ? undefined : s.custom.find((c) => c.from === t.id && !isOwnMade(c)));
/** What goes on the store when a theme is used: the merchant's version of it when there is one, else the theme as it comes */
function nextOf(s: ThemeState, t: ThemeInfo, lang: Lang): Next {
  const saved = versionIn(s, t);
  return { look: saved?.look ?? t.look ?? lookOf(t.build(lang, { samples: demoActive(), storeName: loadSetup()?.name })), how: saved ? { saved } : t.look ? { saved: { from: t.from } } : {} };
}
/** Everything "Use this theme" does, nothing saved yet: the themes with the design in use kept (`s`), and the store's design */
function use(t: ThemeInfo, lang: Lang): { s: ThemeState; saved?: CustomTheme; design: StorefrontConfig } {
  const before = loadThemeState();
  const s = keepWork(before, lang, nextOf(before, t, lang));
  const saved = versionIn(s, t), { look, how } = nextOf(s, t, lang), now = designNow();
  const design = composeDesign(now, look, pagesNow(), saved ? { saved, apart: keptApart(before, s, saved) } : how);
  return { s: withLeftOut(s, now, design), saved, design };
}
/** The kept designs, with each changed link of a theme that the store had (`now`) and has no more (`then`) marked as theirs
    alone, and one that is on the store again as any other: see CHANGED_HERE */
function withLeftOut(s: ThemeState, now: StorefrontConfig, then: StorefrontConfig): ThemeState {
  const links = (c: Mixed) => new Set([...(c.nav?.links ?? []).map((l) => `${l.key} ${l.en} ${l.ar}`), ...(c.footer.columns ?? []).flatMap((x) => (x.links ?? []).map((l) => `${x.id}/${l.id} ${l.label.en} ${l.label.ar}`))]);
  const had = links(now), has = links(then);
  const mark = <T extends { by?: string }>(l: T, name: string): T => (!changed(l.by) ? l : has.has(name) ? { ...l, by: CHANGED } : had.has(name) ? { ...l, by: CHANGED_HERE } : l);
  return { ...s, custom: s.custom.map((c) => ({ ...c, look: { ...c.look,
    ...(c.look.nav?.links ? { nav: { ...c.look.nav, links: c.look.nav.links.map((l) => mark(l, `${l.key} ${l.en} ${l.ar}`)) } } : {}),
    footer: { ...c.look.footer, ...(c.look.footer.columns ? { columns: c.look.footer.columns.map((x) => (x.links ? { ...x, links: x.links.map((l) => mark(l, `${x.id}/${l.id} ${l.label.en} ${l.label.ar}`)) } : x)) } : {}) },
  } })) };
}
/** The store's design with a theme (or a design kept in My themes) on it, exactly as "Use this theme" would put it on and
    the store then shows it (its delivery line too): for the previews on the merchant's own store */
export const designWith = (t: ThemeInfo, lang: Lang): StorefrontConfig => withDeliveryLine(designFrom(use(t, lang).design), loadSetup()?.shipping?.mode);

/* What a change of the theme keeps of the design he leaves (keepWork): the designs of My themes that are another now, or new,
   sent with that change, so both are kept or neither (store/design.ts Kept). None: nothing to keep. */
function keptOf(before: ThemeState, after: ThemeState): { kept?: Kept } {
  const was = new Map(before.custom.map((c) => [c.id, c]));
  const custom = after.custom.flatMap((c): Kept["custom"] => {
    const had = was.get(c.id);
    if (had && had.copyOf === c.copyOf && same(had.look, c.look)) return [];
    return [{ id: c.id, look: c.look, ...(c.copyOf === undefined ? {} : { copyOf: c.copyOf }), ...(had ? {} : { name: c.name, from: c.from }) }];
  });
  return custom.length ? { kept: { v: versionNow("themes"), custom } } : {};
}
/** The same for the designer, before the first save of a tried theme takes the place of the design in use */
export const keptBefore = (next: ThemeInfo, lang: Lang): { kept?: Kept } => {
  const s = loadThemeState();
  return keptOf(s, keepWork(s, lang, nextOf(s, next, lang)));
};

/** Makes the theme the store's design (the draft while the store is not live: designGoesToDraft). A paid theme he has not
    bought (or a copy of one) is refused "theme-not-bought" (the pages ask unboughtBase first, to say why). The design he
    leaves is kept in the same change (keepWork), and a theme he changed before comes back as he left it: his copy of it goes
    on ("Reset" on the copy gives the theme as it was made). */
export async function applyTheme(t: ThemeInfo, lang: Lang): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  const { s, saved, design } = use(t, lang);
  return sendOp({ op: "use", kind: "themes", id: saved?.id ?? t.id, v: onVersion(), ...keptOf(loadThemeState(), s), config: designFrom(design) });
}

/** The design with its marks, and one (ONLY_HERE) on each of the merchant's links and columns that the store does not have: written in the
    designer and not saved on the store, so it is not taken for one deleted since when the design is put on */
function onlyHere(cfg: StorefrontConfig): StorefrontConfig {
  const c = withMarks(cfg, () => themeNow(cfg), loadPages()), now = designNow();
  const menu = c.nav.links.filter((l) => !l.by), there = pairs(menu, now.nav.links, navRules);
  const cols = now.footer.columns ?? [];
  return {
    ...c,
    nav: { ...c.nav, links: c.nav.links.map((l) => (l.by || there.has(l) ? l : { ...l, by: ONLY_HERE })) },
    footer: { ...c.footer, columns: c.footer.columns?.map((col) => {
      const same = cols.find((x) => x.id === col.id);
      if (col.kind !== "custom") return col;
      if (!same && !col.by) return { ...col, by: ONLY_HERE };
      return { ...col, links: col.links?.map((l) => (l.by || same?.links?.some((x) => x.id === l.id) ? l : { ...l, by: ONLY_HERE })) };
    }) },
  };
}

/** Keeps a design as a theme in My themes: the one given, or his design now (his draft while the store is not live), never
    with a look of a paid theme he has not bought. `id`: the same for each press of one form (newThemeId), so a Save that had
    no answer is never kept twice. Refused "limit": he has as many as he can. */
export async function saveDesignAsTheme(id: string, name: string, cfg?: StorefrontConfig): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  return sendOp({ op: "add", kind: "themes", id, name: name.trim().slice(0, NAME_MAX) || "My design", look: lookOf(designFrom(withoutUnboughtLooks(onlyHere(cfg ?? designNow())))) });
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
    build: (lang) => designWith(savedThemeInfo(c), lang),
  };
}

/** The one copy "Customize" made of a bought theme, if it did */
export const customizedCopy = (id: string, s: ThemeState = loadThemeState()) => s.custom.find((c) => c.from === id && c.copyOf === undefined);

/** "Customize" on a bought theme that is not in use: it goes on the store as his copy of it in My themes (made once), so the
    designer can open on it. The bought theme itself is never changed, and the design he leaves is kept (keepWork). */
export async function customizeTheme(t: ThemeInfo, lang: Lang): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  const { s, design } = use(t, lang);
  return sendOp({ op: "customize", kind: "themes", id: t.id, v: onVersion(), ...keptOf(loadThemeState(), s), copy: { id: newThemeId(), name: copyOf(t.name[lang], lang), look: lookOf(design) }, config: designFrom(design) });
}

/** Puts a customized copy back to the original look of the theme it came from. If it is the store's design now, the store goes back too. */
export async function resetCopy(id: string, lang: Lang): Promise<Outcome> {
  if (!(await known())) return OFFLINE;
  const s = loadThemeState();
  const original = findTheme(s.custom.find((x) => x.id === id)?.from);
  if (!original) return { result: "refused" };
  const look = builtLook(original, lang);
  return sendOp({ op: "reset", kind: "themes", id, v: onVersion(), look, ...(s.active === id ? { config: withLook(look, { reset: true }) } : {}) });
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
