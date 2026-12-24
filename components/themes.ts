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
import { categoryLook, footerColumns, withThemeLook, type CategoryLook, isHisColumn, matchPage, pageIdOf, relinkPages, samplePageId, type Bi, type FooterColumn, type FooterTab, type SectionConfig, type StorefrontConfig } from "./storefront/config";
import { designFrom, loadConfig, loadDesignDraft, loadDesignDraftPages, loadTemplate, saveConfig, saveDesignDraft, storeIsLive, withDeliveryLine } from "./storefront/storage";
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
      "A black header with a wide search bar, product types on white cards, then best sellers, collections in tabs and calm colored panels. Change the words, the pictures and the colors as you like.",
      "ترويسة سوداء فيها شريط بحث عريض، وأقسام المنتجات على بطاقات بيضاء، ثم الأكثر مبيعًا والمجموعات في تبويبات ولوحات بألوان هادئة. غيّر الكلمات والصور والألوان كما تريد.",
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
      bi("Product rows with tabs", "صفوف منتجات بتبويبات"),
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
    use, so the server holds the save to the same rule as "Use this theme" (a paid one needs a purchase). A free theme of
    the theme store tried this way without "Get it free" joins his themes, so My themes has its card. */
export function markThemeInUse(id: string): boolean {
  if (unboughtBase(id)) return false;
  const s = loadThemeState(), t = findTheme(id);
  const joins = !!t && !t.custom && t.inStore !== false && !isFreeTheme(id) && !s.owned.some((o) => o.id === id);
  return saveThemeState({ ...s, active: id, owned: joins ? [...s.owned, { id, at: Date.now(), paid: t.price }] : s.owned });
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

/* A theme's sample pages (9100 to 9699) are not in the buyer's store: a link to one goes to his own page of the same kind (see matchPage) */
let samples: Map<number, InfoPage> | null = null;
const sampleOf = (id: number) => (samples ??= new Map(themes.flatMap((t) => t.pages?.() ?? []).map((p) => [p.id, p] as const))).get(id);
/** The title of a theme's sample page, to find his page of the same kind */
const sampleWords = (id: number) => { const p = sampleOf(id); return p ? [p.title.en, p.title.ar] : []; };

/* The footer columns of their own that Bastah's themes come with, by id */
let themeCols: Map<string, FooterColumn[]> | null = null;
const sameBi = (a?: Bi, b?: Bi) => (a?.en ?? "") === (b?.en ?? "") && (a?.ar ?? "") === (b?.ar ?? "");
/** A footer column a theme put there and he never changed: its title and every link's words are the theme's (its links may have
    been pointed at his pages and named as they are, or dropped). Such a column goes when another design is put on. */
function fromATheme(col: FooterColumn, pages: InfoPage[]): boolean {
  const asHisPage = (theme: FooterTab, l: FooterTab) => {
    const was = pageIdOf(theme.link), now = pageIdOf(l.link);
    const page = was !== null && samplePageId(was) && now !== null ? pages.find((p) => p.id === now) : undefined;
    return !!page && sameBi(l.label, pageWords(page, theme.label));
  };
  if (!themeCols) {
    themeCols = new Map();
    for (const t of [defaultTheme, ...themes]) {
      for (const c of footerColumns(t.build("en", { samples: false }).footer)) if (c.kind === "custom") themeCols.set(c.id, [...(themeCols.get(c.id) ?? []), c]);
    }
  }
  return (themeCols.get(col.id) ?? []).some((t) => sameBi(t.title, col.title) && (col.links ?? []).every((l) => (t.links ?? []).some((x) => x.id === l.id && (sameBi(x.label, l.label) || asHisPage(x, l)))));
}
/** A column of a theme with what he changed in it since (`his`: the same column in his footer now): the links he wrote, or gave
    other words, and a title of his own. The rest is the design's (his own copy of a theme keeps what else he did there). */
function withHisLinks(col: FooterColumn, his: FooterColumn | undefined, pages: InfoPage[]): FooterColumn {
  if (!his || fromATheme(his, pages)) return col;
  const mine = (his.links ?? []).filter((l) => !fromATheme({ ...his, title: themeCols!.get(col.id)?.[0]?.title ?? his.title, links: [l] }, pages));
  const links = col.links ?? [];
  const title = (themeCols!.get(col.id) ?? []).some((t) => sameBi(t.title, his.title)) ? col.title : his.title;
  return { ...col, title, links: [...links.map((l) => mine.find((m) => m.id === l.id) ?? l), ...mine.filter((m) => !links.some((l) => l.id === m.id || (sameBi(l.label, m.label) && l.link === m.link)))] };
}
/** The words of a link to one of his pages: the page's own title, in a language it has none the theme's word */
const pageWords = (p: { title: Bi }, label: Bi): Bi => ({ en: p.title.en?.trim() ? p.title.en : label.en, ar: p.title.ar?.trim() ? p.title.ar : label.ar });

type NavLink = StorefrontConfig["nav"]["links"][number];
/* The menu links Bastah's themes come with */
let themeNav: NavLink[] | null = null;
/** A header link a theme brought and he never changed: its words, where it leads and its color are a theme's, and it is no
    dropdown but the one a theme wrote (a theme's link he made a dropdown of, or pointed or colored himself, is his: it stays) */
/* (in any order of its fields: a saved design writes them in its own) */
const menuShape = (m: NavLink["menu"]) => JSON.stringify(m ?? null, (k, v) => (k === "id" || k === "key" ? undefined : v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v));
const fromThemeNav = (l: NavLink) => (themeNav ??= [defaultTheme, ...themes].flatMap((t) => t.build("en", { samples: false }).nav.links)).some((x) => sameBi(x, l) && (x.to ?? "") === (l.to ?? "") && (x.color ?? "") === (l.color ?? "") && menuShape(x.menu) === menuShape(l.menu));
/** The menu links of a store with a new design put on: the links he wrote himself stay; links a theme brought (as it wrote them)
    go, and the new design's links fill a menu that has none of his. A menu that mixed both keeps his and gets the new design's
    links beside them (but one to a place his own already lead to; a dropdown always comes, it leads to more than one), so a link he renamed does not cost him the others.
    Only one of them leads to the categories: his, when he has one. */
function mergeNavLinks(cur: NavLink[] | undefined, theirs: NavLink[], was: SectionConfig[] = [], now: SectionConfig[] = []): NavLink[] {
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
  const his = (cur ?? []).filter((l) => !fromThemeNav(l));
  const mine = his.map(({ beside: _beside, ...l }) => (void _beside, lead(l)));
  if (!mine.length) return theirs;
  /* a menu all his own stays as it is, unless a theme's links went only because the design before this one has none */
  if (his.length === (cur ?? []).length && !his.some((l) => l.beside)) return mine;
  const all = mine.some(toCategories), dropdown = mine.some((m) => m.menu?.kind === "categories");
  const twice = (t: NavLink) => (all && !t.menu && toCategories(t)) || (all && categoryName(t)) || (dropdown && t.menu?.kind === "categories");
  const rest = theirs.filter((t) => !twice(t) && !mine.some((m) => sameBi(m, t) || (!!t.to && !t.menu && !m.menu && m.to === t.to)));
  /* none of a theme's here (Lamsa has no menu): the next design's come back beside his */
  const menu = [...mine, ...rest];
  return rest.some(fromThemeNav) ? menu : menu.map((l) => ({ ...l, beside: true }));
}
/** The row of a design that fills itself with all his categories */
const categoryRow = (sections: SectionConfig[]) => sections.find((s) => s.type === "tiles" && s.settings.auto)?.id;
/* the ids those rows have in Bastah's themes, where a theme's menu leads to one */
let rowIds: Set<string> | null = null;
const categoryRows = () => (rowIds ??= new Set([defaultTheme, ...themes].flatMap((t) => { const c = t.build("en", { samples: false }); return c.sections.filter((s) => s.type === "tiles" && s.settings.auto && c.nav.links.some((l) => l.to === s.id)).map((s) => s.id); })));
const categoryName = (l: Bi) => /^(categories|shop by category)$/i.test(l.en.trim()) || /^(الأقسام|التصنيفات|تسوّق حسب القسم)$/.test(l.ar.trim());
/** A menu link that opens the store's categories: the dropdown of all of them, a link to their row, or one with that name */
const toCategories = (l: NavLink) => l.menu?.kind === "categories" || categoryRows().has(l.was ?? l.to ?? "") || categoryName(l);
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
    /* No shipping page: the returns policy is the closest (and it is named as his page is). A sample page's link takes his
       page's own title too: a theme's "Exchanges" is his "Return policy" */
    if (m) return { ...x, link: `page:${m.page.id}`, label: m.near || id !== null ? pageWords(m.page, x.label) : x.label };
    /* An empty link the theme left for him to fill stays; a sample page he does not have goes */
    return id === null ? x : null;
  };
}

const fixLinks = (list: FooterTab[] | undefined, fix: (x: FooterTab) => FooterTab | null) => (list ?? []).map(fix).filter((x): x is FooterTab => !!x);

/** His footer with the footer of a theme (or of a saved look) put on it. The layout (colors, style, columns, sizes, titles) comes from
    the theme; his own details (contact, socials, about, address, licenses, his links) stay. The theme's words only fill what he left
    empty, never the social accounts. No link is kept to a page the store does not have. `asMade`: the design's own columns
    come as it has them, without what he changed in the same ones since (a reset, and a copy of his that has its own). */
export function mergeFooter(cur: Footer, look: ThemeLook["footer"] & Partial<Footer>, pages: InfoPage[] = loadPages(), asMade = false): Footer {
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
    const full = asMade ? col : withHisLinks(col, mineNow.find((c) => c.kind === "custom" && c.id === col.id), pages);
    const links = fixLinks(full.links, fix);
    /* a column whose every link led to a missing page goes with them */
    return links.length || !col.links?.length ? [{ ...full, visible: col.visible !== false, links }] : [];
  });
  /* His own columns that the theme does not have stay at the end, with the links that still lead somewhere. A column another
     theme brought, as that theme wrote it, is not his: it goes with that theme. */
  const ids = new Set(look.columns.map((c) => c.id));
  const mine = footerColumns(cur)
    .filter((col) => col.kind === "custom" && !ids.has(col.id) && !fromATheme(col, pages))
    .map((col) => ({ ...col, links: fixLinks(col.links, fix) }))
    .filter((col) => col.links.length);
  f.columns = [...theirs, ...mine];
  return f;
}

/** A store design with a look put on it. It starts from his design and only the look's parts change (storefront/config.ts
    withThemeLook, the one list of them): his logo, store name, the line under it, his menu links, contact details,
    announcement bar, page background, words and page blocks stay as they are (the list he is shown before: applyKeeps
    in themesContent.ts, keep it in step). `asMade`: see mergeFooter. */
export function composeDesign(cur: StorefrontConfig, look: ThemeLook, pages?: InfoPage[], asMade = false): StorefrontConfig {
  const l = JSON.parse(JSON.stringify(look)) as ThemeLook;
  const list = pages ?? loadPages();
  /* the theme's links to its sample pages lead to his own pages (or his products) */
  return relinkPages(
    withThemeLook(cur, l, {
      navLinks: mergeNavLinks(cur.nav?.links, l.nav?.links ?? [], cur.sections, l.sections),
      navGone: navGone(cur.nav?.links),
      footer: mergeFooter(cur.footer, l.footer, list, asMade),
      showLogo: (theirs) => keptShowLogo(cur, theirs),
    }),
    list,
    sampleWords,
  );
}

/** A whole theme design (as its build makes it) on his store: the same as putting its look on (composeDesign, withThemeLook),
    so everything of his stays, every part of the design not a look included. As it is a whole design, a look part it
    leaves out is the plain one (the category page's title and rows), and its footer's words fill what his leaves empty
    (see mergeFooter). The theme's own footer columns come as it made them (`asMade`: the designer's "back to the original"
    uses this); false keeps the links he added to them. */
export function adoptTheme(cur: StorefrontConfig, built: StorefrontConfig, pages?: InfoPage[], asMade = true): StorefrontConfig {
  const b = JSON.parse(JSON.stringify(built)) as StorefrontConfig;
  const list = pages ?? loadPages();
  return relinkPages(
    withThemeLook(cur, { ...b, categoryPage: categoryLook(b.categoryPage) ?? {} }, {
      navLinks: mergeNavLinks(cur.nav?.links, b.nav.links, cur.sections, b.sections),
      navGone: navGone(cur.nav?.links),
      footer: mergeFooter(cur.footer, { ...b.footer, columns: footerColumns(b.footer) }, list, asMade),
      showLogo: (theirs) => keptShowLogo(cur, theirs),
    }),
    list,
    sampleWords,
  );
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
/* the pages that design leads to: in his draft, with the pages he made or deleted in the designer and has not saved yet,
   so a link (or footer link) to a new page of his is not taken away; else the saved pages (composeDesign's own) */
const pagesNow = (): InfoPage[] | undefined => (designGoesToDraft() && loadDesignDraftPages()) || undefined;
const putDesign = (c: StorefrontConfig): boolean => (designGoesToDraft() ? saveDesignDraft(c) : saveConfig(c));

/* a design as text, to see whether he changed it: read like a saved one, without the names its rows get when built,
   and with one line under the delivery perk, which follows how the store delivers */
const plainLook = (c: StorefrontConfig) => JSON.stringify(lookOf(withDeliveryLine(designFrom(JSON.parse(JSON.stringify(c))), undefined)), (k, v) => (k === "key" ? undefined : v));
/** His themes with the design in use kept, before another theme takes its place: what he changed in a theme (its pictures,
    words, blocks, colors) must be there when he comes back. A theme he changed is kept as his copy of it in My themes, the
    one "Customize" makes ("Bayti (my copy)"), so a trip to another theme loses nothing and applyTheme brings it back. A
    design he saved, or a copy in use, keeps its last state. A theme left as it came needs no copy. */
function keepWork(s: ThemeState, lang: Lang): ThemeState {
  if (demoActive()) return s;
  const cur = designNow();
  if (s.custom.some((c) => c.id === s.active)) return { ...s, custom: s.custom.map((c) => (c.id === s.active ? { ...c, look: lookOf(cur) } : c)) };
  const t = findTheme(s.active) ?? defaultTheme;
  if (unboughtBase(t.id, s)) return s;
  const now = plainLook(cur);
  /* the default design also as a new store has it */
  const first = [...(["ar", "en"] as const).map((l) => lookOf(t.build(l, { samples: false, storeName: loadSetup()?.name }))), ...(t.id === DEFAULT_THEME_ID ? [lookOf(defaultConfig)] : [])];
  const asItCame = first.some((l) => plainLook(composeDesign(cur, l, pagesNow())) === now);
  if (asItCame) return s;
  const name = `${s.names?.[t.id] ?? t.name[lang]} ${lang === "ar" ? "(نسختي)" : "(my copy)"}`.slice(0, NAME_MAX);
  const mine = s.custom.find((c) => c.from === t.id && !isOwnMade(c));
  /* he has a copy of this theme already, and changed the theme itself as well: both are kept */
  const kept: CustomTheme = { id: newId(), name: mine ? copyName(name, lang === "ar" ? "نسخة" : "copy", s.custom.map((c) => c.name)) : name, at: Date.now(), look: lookOf(cur), from: t.id, ...(mine ? { copyOf: t.name[lang] } : {}) };
  return { ...s, custom: [...s.custom, kept] };
}

/** Whether the design he leaves was kept as his and the one he goes to is another of the same theme (or one he saved himself):
    each has its own footer links, and neither gets the other's (`s`: after keepWork). */
function ownFooters(before: ThemeState, s: ThemeState, to: CustomTheme | undefined): boolean {
  const left = s.custom.find((c) => c.id === before.active) ?? s.custom[before.custom.length];
  return !!to && !!left && (!left.from || !to.from || left.from === to.from);
}

/** Makes the theme the store's design (the designer's draft while the store is not live: designGoesToDraft). A paid theme
    he has not bought (or a copy of one) is not put on: false, nothing changes (the pages ask unboughtBase first, to say why).
    The design he leaves is kept first (keepWork), and a theme he changed before comes back as he left it: his copy of it
    goes on ("Reset" on the copy gives the theme as it was made). */
export function applyTheme(t: ThemeInfo, lang: Lang): boolean {
  if (unboughtBase(t.id)) return false;
  const before = loadThemeState();
  const s = keepWork(before, lang);
  const mine = t.look ? undefined : s.custom.find((c) => c.from === t.id && !isOwnMade(c));
  const saved = s.custom.find((c) => c.id === t.id) ?? mine;
  const look = saved?.look ?? t.look ?? lookOf(t.build(lang, { samples: demoActive(), storeName: loadSetup()?.name }));
  /* the kept design first: with no room for it, his design is not replaced */
  if (!saveThemeState(s) || !putDesign(composeDesign(designNow(), look, pagesNow(), ownFooters(before, s, saved)))) return false;
  return saveThemeState({ ...s, active: saved?.id ?? t.id });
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
  const before = loadThemeState();
  const s = keepWork(before, lang);
  const mine = s.custom.find((c) => c.from === t.id && !isOwnMade(c));
  const look = mine ? mine.look : lookOf(t.build(lang, { samples: demoActive(), storeName: loadSetup()?.name }));
  const id = mine ? mine.id : newId();
  const custom = mine ? s.custom : [...s.custom, { id, name: `${t.name[lang]} ${lang === "ar" ? "(نسختي)" : "(my copy)"}`, at: Date.now(), look, from: t.id }];
  if (!saveThemeState({ ...s, custom }) || !putDesign(composeDesign(designNow(), look, pagesNow(), ownFooters(before, s, mine)))) return "full";
  return saveThemeState({ ...s, custom, active: id }) ? "ok" : "full";
}

/** Puts a customized copy back to the original look of the theme it came from. If it is the store's design now, the store goes back too. */
export function resetCopy(id: string, lang: Lang): "ok" | "full" {
  const s = loadThemeState();
  const c = s.custom.find((x) => x.id === id);
  const original = findTheme(c?.from);
  if (!c || !original) return "full";
  const look = lookOf(original.build(lang, { samples: demoActive(), storeName: loadSetup()?.name }));
  if (s.active === id && !putDesign(composeDesign(designNow(), look, pagesNow(), true))) return "full";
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
