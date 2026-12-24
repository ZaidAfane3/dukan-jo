import { bi, type Bi } from "./words";
import { industryTitle, type IndustrySlug } from "./sitePages";

/* The words of the industries pages (/industries and /industries/<slug>, components/site/industries.tsx), in both
   languages. Plain data, so the pages' server files read the titles and descriptions for their metadata.
   The words are the mock-up's (Dukkan-Dashboard-Redesign/industries*.html), word for word (owner, 7 Dec 2026). */

/** The order the industries are shown in (the landing page's order, components/siteContent.ts industries) */
export const INDUSTRY_ORDER: IndustrySlug[] = ["fashion", "perfumes", "jewelry", "digital-products", "electronics", "beauty", "home"];

/** A picture beside an industry's list: a screenshot of the app drawn in its sizes (components/Sections.tsx Shot), or a
    picture of its own (`src` + "-<width>.webp" for each width, or `src` as it is when `widths` is empty) */
export type IndustryPicture =
  | { shot: "dash-products" | "dash-orders" | "dash-dashboard"; alt: Bi }
  | { src: Bi; widths: number[]; width: number; height: number; alt: Bi };

export type Industry = {
  /** its name on the cards, the breadcrumbs and the small label */
  name: Bi;
  /** one line: the card on /industries and the page's big title */
  blurb: Bi;
  lead: Bi;
  listTitle: Bi;
  points: Bi[];
  picture: IndustryPicture;
};

/* What every store gets, whatever it sells */
const PAY = bi("Visa, Apple Pay, CliQ and cash on delivery.", "فيزا وآبل باي وكليك والدفع عند الاستلام.");
const SHIP = bi("Bastah Ship at a flat price per order, or your own courier.", "شحن بسطة بسعر ثابت لكل طلب، أو شركة التوصيل التي تعمل معها.");
const DESIGN = bi("Click any element in your store and edit it live.", "اضغط على أي عنصر في متجرك وعدّله مباشرة.");
const MARKETING = bi("Coupons, offers and abandoned cart recovery.", "كوبونات وعروض واسترجاع السلات المتروكة.");
const COMMON = [PAY, SHIP, DESIGN, MARKETING];

const products = (alt: Bi): IndustryPicture => ({ shot: "dash-products", alt });

export const INDUSTRIES: Record<IndustrySlug, Industry> = {
  fashion: {
    name: bi("Fashion", "أزياء"),
    blurb: bi("A clothing store that looks like you.", "متجر ملابس يشبه ذوقك."),
    lead: bi(
      "Hoodies, tees, caps or anything you can wear. Your store comes alive with bold colors, quick category buttons and a product page with sizes and reviews.",
      "هوديز وتيشيرتات وكابات وكل ما يُلبس. يصير متجرك مليان حياة بألوان جريئة، وأزرار تصنيفات سريعة، وصفحة منتج فيها مقاسات وتقييمات.",
    ),
    listTitle: bi("Everything a fashion store needs.", "كل ما يحتاجه متجر أزياء."),
    points: [
      bi("Colorful quick buttons for Men, Women and more.", "أزرار ملوّنة سريعة لرجالي ونسائي وغيرها."),
      bi("Product pages with sizes, stars and customer opinions.", "صفحات منتجات بمقاسات ونجوم وآراء العملاء."),
      bi("A page for every category, ready to fill.", "صفحة جاهزة لكل تصنيف وتنتظر منتجاتك."),
      ...COMMON,
    ],
    picture: {
      src: bi("/landing/themes/lamma-store-en", "/landing/themes/lamma-store-ar"),
      widths: [800, 1200, 1600, 2360],
      width: 2360,
      height: 1622,
      alt: bi("The Lamma theme for clothing stores", "ثيم لَمّة لمتاجر الملابس"),
    },
  },
  perfumes: {
    name: bi("Perfumes", "العطور"),
    blurb: bi("Smart tools for selling your perfumes.", "حلول ذكية لبيع عطورك."),
    lead: bi(
      "Whether you sell fine fragrances, oud or gift sets, your store shows every scent with elegance and takes orders without any technical fuss.",
      "سواء كنت تبيع عطورًا فاخرة أو دهن عود أو أطقم هدايا، يعرض متجرك كل عطر بأناقة ويستقبل الطلبات بدون أي تعقيدات تقنية.",
    ),
    listTitle: bi("Everything a perfume store needs.", "كل ما يحتاجه متجر العطور."),
    points: [
      bi("Show each perfume's notes and size on its card.", "اعرض نوتات كل عطر وحجمه على بطاقته."),
      bi("A ready luxury design for your collections and banners.", "تصميم فاخر جاهز لمجموعاتك وبنراتك."),
      bi("Choose which part of each bottle's picture shows.", "اختر الجزء الظاهر من صورة كل زجاجة."),
      ...COMMON,
    ],
    picture: {
      src: bi("/landing/pages/industries/perfume-designer", "/landing/pages/industries/perfume-designer"),
      widths: [800, 1600],
      width: 2880,
      height: 1800,
      alt: bi("A perfume store in the Bastah store designer", "متجر عطور في مصمّم متجر بسطة"),
    },
  },
  jewelry: {
    name: bi("Jewelry", "المجوهرات"),
    blurb: bi("Premium presentation with secure checkout.", "عرض فاخر مع دفع آمن."),
    lead: bi("A store worthy of your pieces, with payment methods your customers trust.", "متجر يليق بقطعك، مع طرق دفع يثق بها عملاؤك."),
    listTitle: bi("Everything a jewelry store needs.", "كل ما يحتاجه متجر المجوهرات."),
    points: COMMON,
    picture: {
      src: bi("/landing/pages/industries/mada-store", "/landing/pages/industries/mada-store"),
      widths: [800, 1600],
      width: 2360,
      height: 1622,
      alt: bi("A demo store on Bastah", "متجر تجريبي على بسطة"),
    },
  },
  "digital-products": {
    name: bi("Digital products", "المنتجات الرقمية"),
    blurb: bi("Instant delivery for downloads, courses and licenses.", "تسليم فوري للملفات والدورات والتراخيص."),
    lead: bi("Sell what is downloaded and used right away, from your own store.", "بِع ما يُحمَّل ويُستخدم فورًا من متجرك."),
    listTitle: bi("Everything a digital products store needs.", "كل ما يحتاجه متجر المنتجات الرقمية."),
    points: COMMON,
    picture: { shot: "dash-dashboard", alt: bi("The Bastah dashboard", "لوحة تحكم بسطة") },
  },
  electronics: {
    name: bi("Electronics", "الإلكترونيات"),
    blurb: bi("Warranty, serial tracking and fast fulfilment.", "ضمان وتتبع للأرقام التسلسلية وتجهيز سريع للطلبات."),
    lead: bi(
      "A store for devices and accessories, with orders organised from the first click to delivery.",
      "متجر للأجهزة والإكسسوارات بطلبات مرتبة من أول نقرة حتى التسليم.",
    ),
    listTitle: bi("Everything an electronics store needs.", "كل ما يحتاجه متجر الإلكترونيات."),
    points: COMMON,
    picture: { shot: "dash-orders", alt: bi("Order management in Bastah", "إدارة الطلبات في بسطة") },
  },
  beauty: {
    name: bi("Beauty", "العناية والتجميل"),
    blurb: bi("Routines, bundles and loyalty rewards.", "روتين وباقات ومكافآت ولاء لعملائك."),
    lead: bi("A store for care and beauty products that makes buying again easy.", "متجر لمنتجات العناية والتجميل يجعل الشراء المتكرر سهلًا."),
    listTitle: bi("Everything a beauty store needs.", "كل ما يحتاجه متجر العناية والتجميل."),
    points: COMMON,
    picture: products(bi("Product management in Bastah", "إدارة المنتجات في بسطة")),
  },
  home: {
    name: bi("Home", "مستلزمات المنزل"),
    blurb: bi("Large catalogs with flexible shipping.", "كتالوجات كبيرة مع خيارات شحن مرنة."),
    lead: bi("A store for home goods with room for all your products.", "متجر لمستلزمات المنزل يتّسع لكل منتجاتك."),
    listTitle: bi("Everything a home goods store needs.", "كل ما يحتاجه متجر مستلزمات المنزل."),
    points: COMMON,
    picture: products(bi("Product management in Bastah", "إدارة المنتجات في بسطة")),
  },
};

/** The words of /industries itself */
export const INDUSTRIES_PAGE = {
  title: bi("Industries", "القطاعات"),
  description: bi("One store, with tools that fit what you sell.", "متجر واحد، بأدوات تناسب ما تبيعه."),
  headline: { before: bi("Launch in", "انطلق بتجارتك مهما كان"), highlight: bi("any", "قطاعك"), after: bi("industry.", ".") },
};

/** The words an industry's page shares with the others */
export const INDUSTRY_PAGE = {
  listEyebrow: bi("What you get", "ما تحصل عليه"),
  others: bi("Other industries", "قطاعات أخرى"),
};

/** An industry page's metadata: its title in the site's list of pages (sitePages.ts) and its first paragraph */
export const industryMeta = (slug: IndustrySlug) => ({ title: industryTitle(slug), description: INDUSTRIES[slug].lead });
