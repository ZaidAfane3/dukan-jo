import type { Lang } from "../content";
import type { Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { khatwaBand, khatwaLink } from "./khatwaPages";
import type { StoreProduct } from "./useStoreData";

/* "Khatwa" (خطوة, a step): a shoe and bag store in the way of the big outdoor shoe shops. White page, deep forest green bar,
   moving line and footer, light titles in capitals, square corners, square pictures. In this order: a cover of photos
   around a green panel, the categories with one big picture, a big moving line of words, products in tabs, a wide photo,
   more tabs, tall pictures, a row of photos, a photo beside a sliding row, a story, the blog, reviews, and a photo beside a
   short text over the footer. Written only with what the store designer offers.
   Everything of this theme is in this file, khatwaPages.ts and public/demo/khatwa: a fix for it never touches the designer,
   the default design or another theme.

   Its photos are free to use (sources in public/demo/khatwa/SOURCES.md). With `samples` a made-up store is filled in, and its
   menu opens its sample pages (ThemeInfo opensPages). Without them the cover and the wide photo are plain nature photos he
   replaces with his own, the words name no product, the categories and products are his, and a section that needs his own
   products or reviews waits for them (only the designer shows its place). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

export const KHATWA_GREEN = "#17331a";
export const KHATWA_INK = "#29252c";
const PAPER = "#ffffff";
/* white words on it read well (4.5 to 1) */
const SALE = "#d2450e";

/* what the sample store sells: the category links, tabs and products all use these names */
const TYPES = {
  sneakers: bi("Sneakers", "أحذية رياضية"),
  canvas: bi("Canvas shoes", "أحذية قماشية"),
  leather: bi("Leather shoes", "أحذية جلدية"),
  bags: bi("Bags", "حقائب"),
};
const caps = (t: Bi): Bi => bi(t.en.toUpperCase(), t.ar);

export function khatwaConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/khatwa/${f}.jpg`;
  /* a link to one of the sample categories (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;
  const named = (t: Bi) => [lang === "ar" ? t.ar : t.en];

  c.theme = { ...c.theme, fx: ["cartFoot", "cartTable", "khatwa", "phoneMenu", "evenWords", "ownInk", "greyLinks", "veilNames", "wideBanners", "squareForms", "flush", "noViewAll", "iconAdd", "photoApart", "boxTabs", "popStack", "lightNames", "cartWord"], primary: KHATWA_GREEN, background: PAPER, text: KHATWA_INK, titleColor: "#000000", radius: "none", font: "work", headingFont: "work", accent: KHATWA_GREEN, titleStyle: "light", titleWeight: "regular", titleAlign: "start", sectionTitleSize: 36, hairlines: false, spacing: "airy", buttonShape: "square", saleColor: SALE };
  c.texture = { pattern: "none", watermark: NONE };
  /* the sample store is written in both languages, so it has the language button; on a merchant's store the button follows
     his own store language */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true };
  /* the links at the start of the row, the name in the middle */
  c.nav = {
    style: "links",
    place: "start",
    links: S
      ? [
          {
            ...bi("Shoes", "الأحذية"),
            to: "products",
            menu: {
              kind: "links",
              links: [
                { id: "khatwa-menu-all", label: bi("All shoes", "كل الأحذية"), link: "products" },
                { id: "khatwa-menu-sneakers", label: TYPES.sneakers, link: type(TYPES.sneakers) },
                { id: "khatwa-menu-canvas", label: TYPES.canvas, link: type(TYPES.canvas) },
                { id: "khatwa-menu-leather", label: TYPES.leather, link: type(TYPES.leather) },
              ],
              cards: [
                { id: "khatwa-card-sneakers", image: photo("sneaker-brown"), label: TYPES.sneakers, link: type(TYPES.sneakers) },
                { id: "khatwa-card-canvas", image: photo("canvas-navy-b"), label: TYPES.canvas, link: type(TYPES.canvas) },
                { id: "khatwa-card-leather", image: photo("brogue-rose"), label: TYPES.leather, link: type(TYPES.leather) },
              ],
            },
          },
          { ...TYPES.bags, to: type(TYPES.bags) },
          { ...bi("Collections", "المجموعات"), to: "collections" },
          {
            ...bi("About", "عن المتجر"),
            to: khatwaLink("about"),
            menu: {
              kind: "links",
              look: "list",
              links: [
                { id: "khatwa-menu-about", label: bi("About us", "من نحن"), link: khatwaLink("about") },
                { id: "khatwa-menu-stores", label: bi("Store locations", "مواقع المتاجر"), link: khatwaLink("stores") },
                { id: "khatwa-menu-care", label: bi("Materials and care", "المواد والعناية"), link: khatwaLink("care") },
                { id: "khatwa-menu-blog", label: bi("Blog", "المدونة"), link: khatwaLink("blog") },
              ],
            },
          },
        ]
      : [
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Categories", "الأقسام"), to: "categories", menu: { kind: "categories", pictures: true } },
          { ...bi("About us", "من نحن"), to: "story" },
          { ...bi("Contact us", "تواصل معنا"), to: "footer" },
        ],
  };
  /* the sample's menu links are its categories: the phone menu does not list them twice */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameColor: KHATWA_GREEN, nameSize: 30 };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); a store without the offer does not show that line */
  const free = { text: bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), link: "products", color: KHATWA_GREEN, textColor: PAPER };
  c.announcement = {
    show: true,
    motion: "fade",
    seconds: 6,
    arrows: true,
    social: true,
    messages: S ? [{ text: bi("New arrivals are in", "وصلت المنتجات الجديدة"), link: "products", color: KHATWA_GREEN, textColor: PAPER }, { text: bi("Visit our stores in Amman and Irbid", "زر متجرينا في عمّان وإربد"), link: khatwaLink("stores"), color: KHATWA_GREEN, textColor: PAPER }, free] : [free],
  };
  /* square pictures, the second one under the mouse, a small white add button on the picture */
  c.cards = { ...c.cards, style: "flat", image: "square", info: "stack", add: "hover", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showColours: true, hoverImage: true, openPage: true, priceColor: "#000000" };
  c.cart = { style: "luxe", full: true, page: true, after: "open" };
  c.productPage = { style: "editorial", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 48, titleAlign: "center", rows: "start" };

  c.footer = { ...c.footer, style: "full", background: KHATWA_GREEN, text: PAPER, showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, ...(S ? { showLanguage: true } : {}), sizes: { title: 24, text: 14, name: 30 } };
  c.footer.about = NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "khatwa-help",
      kind: "custom",
      visible: true,
      title: bi("HELP", "المساعدة"),
      links: [
        { id: "khatwa-help-faq", label: bi("FAQ", "الأسئلة الشائعة"), link: khatwaLink("faq"), visible: true },
        { id: "khatwa-help-stores", label: bi("Store locations", "مواقع المتاجر"), link: khatwaLink("stores"), visible: true },
        { id: "khatwa-help-returns", label: bi("Return and exchange", "الاسترجاع والاستبدال"), link: khatwaLink("returns"), visible: true },
        { id: "khatwa-help-contact", label: bi("Contact us", "تواصل معنا"), link: khatwaLink("contact"), visible: true },
      ],
    },
    {
      id: "khatwa-brand",
      kind: "custom",
      visible: true,
      title: bi("BRAND", "المتجر"),
      links: [
        { id: "khatwa-brand-about", label: bi("About us", "من نحن"), link: khatwaLink("about"), visible: true },
        { id: "khatwa-brand-care", label: bi("Materials and care", "المواد والعناية"), link: khatwaLink("care"), visible: true },
        { id: "khatwa-brand-blog", label: bi("Blog", "المدونة"), link: khatwaLink("blog"), visible: true },
      ],
    },
    {
      id: "khatwa-shop",
      kind: "custom",
      visible: true,
      title: bi("SHOP", "تسوّق"),
      links: [
        { id: "khatwa-shop-all", label: bi("All products", "كل المنتجات"), link: "products", visible: true },
        { id: "khatwa-shop-types", label: bi("Categories", "الأقسام"), link: "categories", visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      box: { height: 690 },
      textPos: S ? "middle" : "center",
      title: S ? bi("FROM STREET TO TRAIL", "من الشارع إلى الدرب") : bi("WELCOME TO OUR STORE", "أهلًا بك في متجرنا"),
      subtitle: S ? bi("Comfortable shoes for wherever the day goes", "أحذية مريحة أينما أخذك يومك") : bi("New pieces, ready to order", "قطع جديدة جاهزة للطلب"),
      button: bi("Shop now", "تسوّق الآن"),
      link: "products",
      backgrounds: S
        ? [
            { kind: "image", color: "", image: photo("cover-mosaic"), pos: { x: 0, y: 0, zoom: 1 } },
            { kind: "image", color: "", image: photo("cover-canvas"), pos: { x: 0, y: 0, zoom: 1 }, title: bi("FOR EVERY DAY", "أحذية لكل يوم"), subtitle: bi("Light and easy to wear", "خفيفة وسهلة اللبس"), button: bi("View more", "شاهد المزيد"), link: "categories", textPos: "bottom-start" },
          ]
        : [{ kind: "image", color: "", image: photo("rocks"), pos: { x: 0, y: 0, zoom: 1 } }],
      shade: true,
      orbs: false,
      autoplay: S,
      seconds: 6,
      showCards: false,
      sizes: { title: 36, subtitle: 18, button: 16 },
    },
  };

  const tile = (f: string, label: Bi, link: string, big = false) => ({ image: photo(f), label, link, ...(big ? { big: true } : {}) });
  const categories: SectionConfig = {
    id: "categories",
    type: "tiles",
    visible: true,
    titleLook: { align: "center" },
    settings: {
      /* his own categories fill it while it has no pictures of its own */
      auto: true,
      title: S ? bi("OUR COLLECTIONS", "مجموعاتنا") : bi("SHOP BY CATEGORY", "تسوّق حسب القسم"),
      columns: 4,
      style: "classic",
      nameLook: "shade",
      items: S
        ? [
            tile("sneaker-brown", bi("ALL CATEGORIES", "كل الأقسام"), "products", true),
            { ...tile("sneaker-cream", caps(TYPES.sneakers), type(TYPES.sneakers)), button: bi("Shop now", "تسوّق الآن") },
            { ...tile("canvas-navy-b", caps(TYPES.canvas), type(TYPES.canvas)), button: bi("Shop now", "تسوّق الآن") },
            { ...tile("brogue-rose", caps(TYPES.leather), type(TYPES.leather)), button: bi("Shop now", "تسوّق الآن") },
            { ...tile("bag-tan", caps(TYPES.bags), type(TYPES.bags)), button: bi("Shop now", "تسوّق الآن") },
          ]
        : [],
    },
  };

  const line: SectionConfig = {
    id: "line",
    type: "ribbon",
    visible: true,
    settings: { items: S ? [bi("New arrivals", "وصل حديثًا"), bi("Shoes and bags", "أحذية وحقائب")] : [bi("New arrivals", "وصل حديثًا"), bi("Shop now", "تسوّق الآن")], background: KHATWA_GREEN, color: PAPER, motion: "move", speed: "slow", size: 47 },
  };

  const row = { columns: 4 as const, phoneColumns: 2 as const, showFilters: false, arrange: "slide" as const };
  const picked = (label: Bi, productIds: number[]) => ({ label, source: "picked" as const, productIds });
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: S
      ? { title: bi("BEST SELLERS", "الأكثر مبيعًا"), ...row, limit: 8, source: "all", tabName: bi("All", "الكل"), tabs: [picked(bi("Women's shoes", "أحذية نسائية"), [-2, -4, -3, -6]), picked(bi("Men's shoes", "أحذية رجالية"), [-1, -5, -3, -6]), picked(TYPES.bags, [-8, -7, -9])] }
      : { title: bi("NEW ARRIVALS", "وصل حديثًا"), columns: 4, phoneColumns: 2, showFilters: false, arrange: "rows", limit: 8 },
  };

  /* a wide photo with no words, edge to edge */
  const nature: SectionConfig = { id: "nature", type: "banners", visible: true, settings: { height: "tall", items: [{ image: photo(S ? "rocks" : "grass"), title: NONE, text: NONE, button: NONE, link: "products", variant: "photo", panel: "none", position: "center" }] } };

  const occasion: SectionConfig = {
    id: "occasion",
    type: "products",
    visible: true,
    settings: { title: bi("SHOP BY OCCASION", "تسوّق حسب المناسبة"), ...row, limit: 8, source: "picked", productIds: [-2, -1, -3, -9], tabName: bi("Everyday", "كل يوم"), tabs: [picked(bi("Work", "العمل"), [-5, -8, -4, -6]), picked(bi("Weekend", "عطلة الأسبوع"), [-3, -9, -1, -2])] },
  };

  const tall: SectionConfig = {
    id: "collections",
    type: "tiles",
    visible: true,
    titleLook: { align: "center" },
    settings: {
      title: bi("COLLECTIONS", "المجموعات"),
      columns: 4,
      style: "classic",
      nameLook: "shade",
      items: [tile("tall-1", bi("Everyday", "كل يوم"), type(TYPES.sneakers)), tile("tall-2", bi("Work", "العمل"), type(TYPES.bags)), tile("tall-3", bi("City", "المدينة"), type(TYPES.canvas)), tile("tall-4", bi("Travel", "السفر"), type(TYPES.bags))],
    },
  };

  const byType: SectionConfig = {
    id: "types",
    type: "products",
    visible: true,
    settings: {
      title: bi("SHOP BY CATEGORY", "تسوّق حسب القسم"),
      ...row,
      limit: 8,
      source: "categories",
      categories: named(TYPES.leather),
      tabName: TYPES.leather,
      tabs: [TYPES.sneakers, TYPES.canvas, TYPES.bags].map((t) => ({ label: t, source: "categories" as const, categories: named(t) })),
    },
  };

  /* photos side by side with no gaps, edge to edge (one picture made of three) */
  const photos: SectionConfig = { id: "photos", type: "banners", visible: true, settings: { items: [{ image: photo("strip"), title: NONE, text: NONE, button: NONE, link: "products", variant: "photo", panel: "none", position: "center" }] } };

  /* a photo with its words on half the width, a sliding row beside it (the first card lies a little over the photo, so the
     photo is a light one and none of these is on sale: their dark words stay readable on it); on his store the products he pins, once he has some */
  const feature: SectionConfig = S
    ? { id: "feature", type: "collection", visible: true, settings: { title: NONE, productIds: [-8, -7, -9], count: 3, columns: 2, phoneColumns: 2, arrange: "slide", photo: photo("bag-stone"), photoTitle: caps(TYPES.bags), photoText: bi("Firm shapes and strong handles for work and the weekend.", "أشكال متماسكة ومقابض متينة للعمل ولعطلة نهاية الأسبوع."), photoButton: bi("Shop now", "تسوّق الآن"), photoLink: type(TYPES.bags) } }
    : { id: "feature", type: "collection", visible: true, settings: { title: bi("FEATURED PRODUCTS", "منتجات مميزة"), productIds: [], source: "pinned", count: 8, columns: 4, phoneColumns: 2, arrange: "slide" } };

  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("STITCHED BY HAND, MADE TO LAST", "مخيطة باليد ومصنوعة لتدوم") : bi("ABOUT US", "من نحن"),
      body: S
        ? bi("A soft upper that takes the shape of your foot.\n\nA thread you can follow all the way around the sole.\n\nA sole that can be changed when it wears out.", "وجه ناعم يأخذ شكل قدمك.\n\nخيط يمكنك أن تتبعه حول النعل كله.\n\nنعل يمكن تبديله حين يبلى.")
        : bi("We choose each product with care and answer your questions ourselves. Have a look around, and write to us if you need help.", "نختار كل منتج بعناية ونرد على أسئلتكم بأنفسنا. تصفّحوا على مهلكم، واكتبوا لنا إن احتجتم إلى مساعدة."),
      align: S ? "start" : "center",
      tint: false,
      ...(S ? { image: photo("bench"), imageSide: "start" as const } : {}),
      sizes: { title: 28 },
      button: S ? bi("Shop leather shoes", "تسوّق الأحذية الجلدية") : bi("Shop now", "تسوّق الآن"),
      link: S ? type(TYPES.leather) : "products",
    },
  };

  const post = (f: string, label: Bi, text: Bi, link: string) => ({ image: photo(f), label, link, text, button: bi("Read more", "اقرأ المزيد") });
  const blog: SectionConfig = {
    id: "blog",
    type: "tiles",
    visible: true,
    titleLook: { align: "center" },
    settings: {
      title: bi("BLOG", "المدونة"),
      columns: 3,
      style: "classic",
      nameLook: "under",
      items: [
        post("city", bi("An evening walk in Amman", "مشوار مسائي في عمّان"), bi("Stairs, old streets and tea at the end.", "أدراج وشوارع قديمة وشاي في النهاية."), khatwaLink("city")),
        post("stitched-b", bi("How a leather shoe is made", "كيف يُصنع الحذاء الجلدي"), bi("From the wooden last to the final stitch.", "من القالب الخشبي حتى الغرزة الأخيرة."), khatwaLink("made")),
        post("sneaker-cream", bi("How to keep light shoes clean", "كيف تحافظ على الحذاء الفاتح"), bi("Three steps for leather and canvas.", "ثلاث خطوات للجلد والقماش."), khatwaLink("care")),
      ],
    },
  };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const said = (n: Bi, t: Bi, stars: 4 | 5) => ({ name: lang === "ar" ? n.ar : n.en, text: lang === "ar" ? t.ar : t.en, stars });
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    titleLook: { align: "center" },
    settings: {
      title: bi("CUSTOMER REVIEWS", "آراء العملاء"),
      ...(S
        ? {
            source: "typed" as const,
            items: [
              said(bi("Laith N.", "ليث ن."), bi("I stand all day at work and these are the first shoes I forget I am wearing.", "أقف طوال اليوم في عملي، وهذا أول حذاء أنسى أنني ألبسه."), 5),
              said(bi("Hala M.", "هالة م."), bi("I needed one size up, and the exchange was easy.", "احتجت مقاسًا أكبر، وكان الاستبدال سهلًا."), 4),
              said(bi("Rami S.", "رامي س."), bi("The leather looks even better in person than in the photo.", "الجلد أجمل على الطبيعة منه في الصورة."), 5),
              said(bi("Dina K.", "دينا ك."), bi("The bag holds my laptop and still looks light.", "الحقيبة تتسع لحاسوبي وتبقى أنيقة."), 5),
            ],
          }
        : { source: "ratings" as const, items: [] }),
    },
  };

  /* the sign-up in the green footer of every page */
  const signup: SectionConfig = {
    id: "signup",
    type: "newsletter",
    visible: true,
    settings: { title: bi("SUBSCRIBE", "اشترك في النشرة"), accentWord: NONE, text: bi("New arrivals and news from the store.", "المنتجات الجديدة وأخبار المتجر."), button: bi("Subscribe", "اشترك"), placeholder: bi("Enter your email", "بريدك الإلكتروني"), thanks: bi("Thank you! You are on the list.", "شكرًا لك! تم اشتراكك."), background: "", accent: "", buttonColor: PAPER, inFooter: true },
  };
  /* the pop-up of a first visit: it names an offer, so only the sample store has it */
  const welcome: SectionConfig = {
    id: "welcome",
    type: "newsletter",
    visible: true,
    settings: { title: bi("10% OFF", "خصم ١٠٪"), accentWord: NONE, text: bi("Your first order when you subscribe", "على طلبك الأول عند الاشتراك"), button: bi("Subscribe", "اشترك"), placeholder: bi("Enter your email", "بريدك الإلكتروني"), thanks: bi("Thank you! You are on the list.", "شكرًا لك! تم اشتراكك."), background: PAPER, accent: KHATWA_GREEN, buttonColor: KHATWA_GREEN, welcome: true },
  };

  c.sections = S ? [hero, categories, line, products, nature, occasion, tall, byType, photos, feature, story, blog, reviews, khatwaBand("band"), signup, welcome] : [hero, categories, line, products, nature, feature, story, reviews, signup];

  /* under a product and a category of the sample store (these blocks are never put on a merchant's store: they stay his) */
  if (S)
    c.pageBlocks = {
      product: [
        {
          id: "khatwa-product-craft",
          type: "banners",
          visible: true,
          settings: { height: "tall", items: [{ image: photo("bench"), title: bi("MADE BY HAND", "صُنعت باليد"), text: bi("One pair at a time, from the last to the laces.", "حذاءً بعد حذاء، من القالب حتى الأربطة."), button: bi("View more", "شاهد المزيد"), link: khatwaLink("made"), variant: "photo", panel: "none", position: "center", buttonStyle: "outline", accent: PAPER, titleColor: PAPER, textColor: PAPER, titleSize: 28 }] },
        },
        {
          id: "khatwa-product-rows",
          type: "faq",
          visible: true,
          settings: {
            title: bi("FAQ", "الأسئلة الشائعة"),
            firstOpen: false,
            items: [
              { q: bi("How do I choose my size?", "كيف أختار مقاسي؟"), a: bi("Take the size you usually wear. Between two sizes, take the bigger one.", "خذ المقاس الذي تلبسه عادة. وإن كنت بين مقاسين فخذ الأكبر.") },
              { q: bi("Can I exchange it?", "هل يمكنني استبداله؟"), a: bi("Yes, within 14 days, if it is unused and in its box.", "نعم، خلال ١٤ يومًا إذا كان غير مستعمل وفي علبته.") },
            ],
          },
        },
      ],
      category: [{ ...line, id: "khatwa-category-line" } as SectionConfig, { ...tall, id: "khatwa-category-tall" } as SectionConfig],
    };
  return c;
}

/** The made-up shoes and bags a Khatwa preview is shown with (photos in public/demo/khatwa) */
export function khatwaProducts(lang: Lang): StoreProduct[] {
  const L = (t: Bi) => (lang === "ar" ? t.ar : t.en);
  const pic = (f: string) => `/demo/khatwa/${f}.jpg`;
  const mk = (n: number, photos: string[], name: Bi, price: number, cat: Bi, words: Bi, extra: Partial<StoreProduct> = {}): StoreProduct => {
    const sizes = cat === TYPES.bags ? undefined : [38, 39, 40, 41, 42, 43].map((s, i) => ({ name: String(s), quantity: 2 + ((n + i) % 4) }));
    return {
      id: -n,
      name: L(name),
      category: L(cat),
      price,
      sale: null,
      featured: true,
      quantity: sizes ? sizes.reduce((a, s) => a + s.quantity, 0) : 12,
      ...(sizes ? { sizes } : {}),
      hue: 95,
      image: pic(photos[0]),
      /* a second look, shown under the mouse and on the product page */
      ...(photos.length > 1 ? { images: photos.map(pic) } : {}),
      description: L(words),
      ...extra,
    };
  };
  const { sneakers, canvas, leather, bags } = TYPES;
  return [
    mk(1, ["sneaker-brown"], bi("Brown leather sneaker", "حذاء رياضي جلدي بني"), 48, sneakers, bi("Brown leather on a white sole, with tonal laces.", "جلد بني على نعل أبيض، بأربطة من اللون نفسه.")),
    mk(2, ["sneaker-cream", "sneaker-cream-b"], bi("Cream lace-up sneaker", "حذاء رياضي كريمي"), 39, sneakers, bi("A soft cream pair with a stitched toe.", "حذاء كريمي ناعم بمقدمة مخيطة."), { sale: 31 }),
    mk(3, ["canvas-navy", "canvas-navy-b"], bi("Navy canvas shoe", "حذاء قماشي كحلي"), 27, canvas, bi("Navy cloth, white laces and a white sole.", "قماش كحلي وأربطة بيضاء ونعل أبيض.")),
    mk(4, ["brogue-rose", "brogue-rose-b"], bi("Rose lace-up brogue", "حذاء بروغ وردي"), 58, leather, bi("Punched leather in a pale rose, with a gold line around the sole.", "جلد مثقّب بلون وردي فاتح، بخط ذهبي حول النعل.")),
    mk(5, ["shoe-black", "shoe-black-b"], bi("Black thick-sole shoe", "حذاء أسود بنعل سميك"), 65, leather, bi("Smooth black leather on a deep, light sole.", "جلد أسود أملس على نعل سميك وخفيف."), { sale: 52 }),
    mk(6, ["stitched", "stitched-b"], bi("Hand-stitched summer shoe", "حذاء صيفي مخيط يدويًا"), 72, leather, bi("Soft perforated leather, closed by hand.", "جلد ناعم مثقّب، مُغلق بخياطة يدوية.")),
    mk(7, ["bag-stone", "bag-stone-b"], bi("Stone top-handle bag", "حقيبة يد بلون حجري"), 54, bags, bi("A firm bag with a metal clasp and a short handle.", "حقيبة متماسكة بقفل معدني ومقبض قصير.")),
    mk(8, ["bag-tan", "bag-tan-b"], bi("Tan leather work bag", "حقيبة عمل جلدية بلون الجمل"), 89, bags, bi("Two handles, a zip on top and a flat base.", "مقبضان وسحّاب علوي وقاعدة مسطحة.")),
    mk(9, ["bag-olive", "tall-4"], bi("Olive leather backpack", "حقيبة ظهر جلدية زيتية"), 68, bags, bi("Olive leather with striped straps.", "جلد زيتي بأشرطة مخططة.")),
  ];
}
