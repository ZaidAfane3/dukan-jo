import type { Lang } from "../content";
import type { Banner, Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig } from "./config";
import { mawjaArticles, mawjaLink } from "./mawjaPages";
import type { StoreProduct } from "./useStoreData";

/* "Mawja" (موجة, a wave): a home electronics and audio store. A header with a long search box over a row of centered links, a
   grey cover with big centered words over a row of tall pictures, a moving bronze line, the categories in small grey squares,
   rounded banners, outlined product cards with a square blue button, one product shown alone, colored rows beside tall photos, a
   black band, and a cream footer. Its blue is on the buttons only.
   Everything of this theme is in this file, mawjaPages.ts and public/demo/mawja: a fix for it never touches the designer, the
   default design or another theme.

   Its pictures are made by AI, 3D drawings made for Bastah and four photos (public/demo/mawja/SOURCES.md); the makers' names are invented.
   With `samples` the products, the numbers, the reviews, the articles and the words of a made-up store are filled in, and its
   menu opens its sample pages (ThemeInfo opensPages). Without them the pictures come along for him to replace, no words name
   a product or promise anything, and every link leads to a part of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/* a theme's own colours: the merchant can change each of them in the store designer */
export const MAWJA_BLUE = "#014cc5";
const INK = "#1d1f1f";
const COVER = "#f6f6f6";
const GREY = "#f3f4f6";
const CREAM = "#f7eedd";
const MINT = "#f5fffd";
/* light enough to be red, dark enough for the white words of a badge (onColor) */
const RED = "#d94343";
const MAUVE = "#8e6887";
/* the prices and buttons of the rows beside the violet and the dark picture */
const VIOLET = "#5533ff";
const SKY = "#5c93c7";

/** The categories of the sample store */
const TYPES = {
  speakers: bi("Speakers", "مكبرات صوت"),
  headphones: bi("Headphones", "سماعات"),
  screens: bi("Screens", "شاشات"),
  coffee: bi("Coffee and tea", "قهوة وشاي"),
  kitchen: bi("Kitchen", "أجهزة المطبخ"),
  air: bi("Fans and air", "مراوح وتهوية"),
  lamps: bi("Lamps", "إضاءة"),
  power: bi("Power", "شواحن"),
};
type TypeKey = keyof typeof TYPES;
/** The sample products by category, so a row can name them (see mawjaProducts) */
const IDS: Record<TypeKey, number[]> = { speakers: [-1, -2, -3, -4, -5, -6], headphones: [-7, -8, -9, -10], screens: [-11, -12], coffee: [-13, -14], kitchen: [-15, -16], air: [-17, -18, -19], lamps: [-20, -21], power: [-22] };
const count = (n: number): Bi => bi(n === 1 ? "1 product" : `${n} products`, n === 1 ? "منتج واحد" : n === 2 ? "منتجان" : `${n} منتجات`);

export function mawjaConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/mawja/${f}.jpg`;
  /* a picture whose thing stands on one side, turned to the side the words leave free */
  const sided = (f: string) => photo(lang === "ar" ? f : `${f}-en`);
  const icon = (f: string) => `/demo/mawja/${f}.png`;
  /* a link to one of the sample categories (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;
  const shop = bi("Shop now", "تسوّق الآن");

  c.theme = { ...c.theme, primary: MAWJA_BLUE, background: "#ffffff", text: INK, titleColor: "#000000", radius: "md", font: "baloo", headingFont: "baloo", accent: MAWJA_BLUE, titleStyle: "bold", titleAlign: "start", hairlines: false, spacing: "normal", buttonShape: "soft", reveal: true, fx: ["buyStack", "whiteInk", "phoneMenu", "ownInk", "twoLineNames", "squareForms", "photoApart", "plainOffers", "bareIcons", "mawja", "cartPick", "cartCards"], sectionTitleSize: 30, buttonColor: MAWJA_BLUE, saleColor: RED };
  c.texture = { pattern: "none", watermark: NONE };
  /* the sample store is written in both languages, so it has the language button; on a merchant's store it follows his own language */
  c.header = { ...c.header, showMenu: true, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: false, background: "#ffffff", text: "#222222" };
  const drop = (id: string, label: Bi, link: string) => ({ id: `mawja-${id}`, label, link });
  /* the menu button, the name, a long search box, then the links in their own row */
  c.nav = {
    style: "button",
    cartTotal: true,
    searchLook: "bar",
    searchSize: "large",
    searchPlace: "middle",
    suggest: true,
    cartColor: RED,
    links: S
      ? [
          { ...bi("All products", "كل المنتجات"), to: "products" },
          { ...bi("Audio", "الصوتيات"), to: type(TYPES.speakers), menu: { kind: "links", look: "list", links: [drop("m-speakers", TYPES.speakers, type(TYPES.speakers)), drop("m-headphones", TYPES.headphones, type(TYPES.headphones))] } },
          { ...TYPES.screens, to: type(TYPES.screens) },
          { ...bi("Kitchen", "المطبخ"), to: type(TYPES.kitchen), menu: { kind: "links", look: "list", links: [drop("m-coffee", TYPES.coffee, type(TYPES.coffee)), drop("m-kitchen", TYPES.kitchen, type(TYPES.kitchen))] } },
          { ...bi("Home comfort", "راحة البيت"), to: type(TYPES.air), menu: { kind: "links", look: "list", links: [drop("m-air", TYPES.air, type(TYPES.air)), drop("m-lamps", TYPES.lamps, type(TYPES.lamps)), drop("m-power", TYPES.power, type(TYPES.power))] } },
          { ...bi("Offers", "العروض"), to: "deals", color: RED },
          { ...bi("Articles", "المقالات"), to: mawjaLink("articles") },
          { ...bi("Contact us", "تواصل معنا"), to: mawjaLink("contact") },
        ]
      : [
          { ...bi("Categories", "الأقسام"), to: "types" },
          { ...bi("Products", "المنتجات"), to: "products" },
          { ...bi("Our picks", "اختياراتنا"), to: "picks" },
          { ...bi("Contact us", "تواصل معنا"), to: "contact" },
        ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "start", nameSize: 26 };
  /* the sample's links are its categories already, so the phone's menu does not list them twice */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  c.announcement = { ...c.announcement, show: false };
  /* white cards in a pale line: a square picture, two lines of name, the maker, then the price beside a square blue button */
  c.cards = { ...c.cards, style: "outline", image: "square", info: "stack", add: "plus", addColor: MAWJA_BLUE, showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: true, showAdd: true, showNotes: false, showBrand: true, hoverImage: false, openPage: true, priceColor: INK };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 20, titleAlign: "start", rows: "start" };

  c.footer = { ...c.footer, style: "full", background: CREAM, text: MAWJA_BLUE, showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true };
  c.footer.about = S ? bi("Sound, screens and small devices for the kitchen and every room.", "صوت وشاشات وأجهزة صغيرة للمطبخ وكل غرفة.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `mawja-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    { id: "mawja-pages", kind: "custom", visible: true, title: bi("Pages", "الصفحات"), links: [link("f-about", bi("About us", "من نحن"), mawjaLink("about")), link("f-articles", bi("Articles", "المقالات"), mawjaLink("articles")), link("f-faq", bi("Questions", "الأسئلة الشائعة"), mawjaLink("faq")), link("f-contact", bi("Contact us", "تواصل معنا"), mawjaLink("contact"))] },
    { id: "mawja-help", kind: "custom", visible: true, title: bi("Shop with us", "تسوّق معنا"), links: [link("f-all", bi("All products", "كل المنتجات"), "products"), link("f-delivery", bi("Delivery", "التوصيل"), mawjaLink("delivery")), link("f-warranty", bi("Warranty", "الضمان"), mawjaLink("warranty")), link("f-returns", bi("Returns", "الإرجاع والاستبدال"), mawjaLink("returns"))] },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* ---- the cover: words on grey, then a row of tall pictures on the same grey ---- */
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "normal",
      textPos: "middle",
      orbs: false,
      shade: false,
      title: S ? bi("Good sound,\nand a home that works", "صوت جميل\nوبيت كل ما فيه يعمل") : bi("Everything you need,\nin one place", "كل ما تحتاجه\nفي مكان واحد"),
      subtitle: S ? bi("Speakers, screens and small devices we tried before you.", "مكبرات صوت وشاشات وأجهزة صغيرة جرّبناها قبلك.") : bi("Have a look at our products and order in a few steps.", "تصفّح منتجاتنا واطلب بخطوات قليلة."),
      button: shop,
      link: "products",
      backgrounds: [{ kind: "color", color: COVER, image: "" }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      colors: { title: "#3b3b3b", subtitle: "#3b3b3b", button: MAWJA_BLUE },
      sizes: { title: 48, subtitle: 16, button: 16 },
    },
  };
  const tall = (f: string, t: Bi, line: Bi) => ({ image: photo(f), label: t, text: line, link: type(t) });
  /* on his store: his own categories, or nothing until he has some */
  const fan: SectionConfig = {
    id: "fan",
    type: "tiles",
    visible: true,
    bg: COVER,
    settings: {
      auto: true,
      title: NONE,
      columns: 5,
      style: "classic",
      nameLook: "shade",
      items: S
        ? [
            tall("fan-4", TYPES.air, bi("A quiet breeze for warm rooms", "نسمة هادئة للغرف الدافئة")),
            tall("fan-1", TYPES.headphones, bi("Your music, and nothing else", "موسيقاك ولا شيء غيرها")),
            tall("fan-2", TYPES.speakers, bi("Clear sound that fills the room", "صوت واضح يملأ الغرفة")),
            tall("fan-3", TYPES.coffee, bi("The first cup, made at home", "أول فنجان من صنع البيت")),
            tall("fan-5", TYPES.screens, bi("Colors as they should be", "ألوان كما ينبغي أن تكون")),
          ]
        : [],
    },
  };
  const line: SectionConfig = {
    id: "line",
    type: "ribbon",
    visible: true,
    settings: { items: S ? [bi("One year warranty on every device", "ضمان سنة على كل جهاز"), bi("Tried for a week before we sell it", "نجرّبه أسبوعًا قبل أن نبيعه"), bi("Return within 14 days", "إرجاع خلال ١٤ يومًا")] : [bi("Welcome to our store", "أهلًا بك في متجرنا"), bi("Order in a few steps", "اطلب بخطوات قليلة"), bi("Happy to help", "يسعدنا أن نساعدك")], background: "linear-gradient(90deg, #cab691, #80673c)", color: "#ffffff", motion: "move", speed: "slow", size: 18 },
  };

  /* ---- the categories in small grey squares. On his store the row waits for his own ---- */
  const tile = (f: string, k: TypeKey) => ({ image: photo(f), label: TYPES[k], text: count(IDS[k].length), link: type(TYPES[k]) });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    titleLook: { eyebrow: S ? bi("Eight kinds of devices", "ثمانية أنواع من الأجهزة") : bi("Start with what you need", "ابدأ بما تحتاجه") },
    settings: { auto: true, title: bi("Shop by category", "تصفّح حسب القسم"), columns: 8, style: "classic", nameLook: "under", items: S ? [tile("speaker-shelf", "speakers"), tile("headphones-black", "headphones"), tile("tv-dune", "screens"), tile("coffee-machine", "coffee"), tile("toaster", "kitchen"), tile("fan-desk", "air"), tile("lamp-desk", "lamps"), tile("power-bank", "power")] : [] },
  };

  /* ---- banners: dark words straight on a pale picture ---- */
  const banner = (image: string, title: Bi, text: Bi, to: string, position: Banner["position"], size = 30): Banner => ({ image, title, text, button: shop, link: to, variant: "photo", panel: "none", position, titleColor: "#222222", textColor: "#222222", titleSize: size, textSize: 16, buttonStyle: "filled", accent: MAWJA_BLUE });
  const row = (id: string, items: Banner[], height: "normal" | "tall" = "normal"): SectionConfig => ({ id, type: "banners", visible: true, settings: { height, items } });
  const wide = row("wide", [banner(photo(S ? "shelf" : "wide"), S ? bi("Take the music with you", "خذ موسيقاك معك") : bi("Discover what is new", "اكتشف الجديد"), S ? bi("Speakers with a handle and headphones for the road.", "مكبرات بمقبض وسماعات للطريق.") : bi("Have a look at our latest products.", "تصفّح أحدث منتجاتنا."), S ? type(TYPES.speakers) : "products", "center", 36)]);
  const wide2 = row("wide-2", [banner(photo("wide2"), bi("Slow mornings start here", "صباح هادئ يبدأ من هنا"), bi("A kettle, a radio and time for a second cup.", "غلاية وراديو ووقت لفنجان ثانٍ."), type(TYPES.coffee), "center", 36)]);
  const pair = row("pair", [banner(sided(S ? "breeze" : "half-1"), S ? bi("A cool room, quietly", "غرفة باردة بهدوء") : bi("Our products", "منتجاتنا"), S ? bi("Three speeds and a night mode.", "ثلاث سرعات ووضع ليلي.") : bi("All in one place", "كلها في مكان واحد"), S ? type(TYPES.air) : "products", "bottom-end"), banner(sided(S ? "light" : "half-2"), S ? bi("Light on your ears", "خفيفة على أذنيك") : bi("Our picks", "اختياراتنا"), S ? bi("Soft cushions for long days.", "وسائد ناعمة لأيام طويلة.") : bi("A few pieces to start with", "بعض القطع لتبدأ بها"), S ? type(TYPES.headphones) : "picks", "bottom-end")]);
  const trio = row("trio", [
    banner(sided("trio-1"), bi("A screen for\nthe whole family", "شاشة تجمع\nالعائلة"), bi("Bright by day, soft at night, with thin edges that leave room for the picture.", "ساطعة نهارًا وهادئة ليلًا، بحواف رفيعة تترك المساحة للصورة."), type(TYPES.screens), "top-start"),
    banner(sided("trio-2"), bi("Coffee as you like it", "قهوة على ذوقك"), bi("From the first press.", "من أول ضغطة."), type(TYPES.coffee), "top-start"),
    banner(sided("trio-3"), bi("Hear every detail", "اسمع كل تفصيلة"), bi("Without the noise around you.", "من دون الضجيج حولك."), type(TYPES.headphones), "top-start"),
  ]);
  const deal = row("deal", [{ ...banner(sided(S ? "evening" : "deal"), S ? bi("Offers of the week", "عروض الأسبوع") : bi("Have a question?", "لديك سؤال؟"), S ? bi("Lower prices on five devices, until they run out.", "أسعار أقل على خمسة أجهزة حتى نفاد الكمية.") : bi("Write to us and we will help you choose.", "اكتب لنا ونساعدك على الاختيار."), S ? "deals" : "contact", "bottom-start", 40), button: S ? shop : bi("Contact us", "تواصل معنا"), titleColor: "#ffffff", textColor: "#ffffff" }]);

  /* ---- the products ---- */
  const products: SectionConfig = { id: "products", type: "products", visible: true, titleLook: { eyebrow: bi("The latest in the store", "أحدث ما في المتجر") }, settings: { title: S ? bi("New on the shelf", "الجديد على الرف") : bi("Our products", "منتجاتنا"), columns: 6, phoneColumns: 2, arrange: "rows", showFilters: false, limit: 12 } };
  /* one product alone on a grey band. On his store: the first one he pinned, and nothing until he pins one */
  const solo: SectionConfig = { id: "solo", type: "featured", visible: true, bg: GREY, titleLook: { align: "center", eyebrow: bi("Worth a closer look", "يستحق نظرة أقرب") }, settings: { title: S ? bi("Meet the shelf speaker", "تعرّف على مكبر الرف") : bi("Our pick", "اختيارنا"), count: 1, ...(S ? { source: "picked" as const, productIds: [-3] } : { source: "pinned" as const }), columns: 2, arrange: "rows" } };
  /* a row of products. On his store: the ones he pinned */
  const list = (id: string, title: Bi, eyebrow: Bi, ids: number[], columns: 4 | 5 | 6, more: Partial<Extract<SectionConfig, { type: "collection" }>["settings"]> = {}, color?: string): SectionConfig => ({ id, type: "collection", visible: true, ...(eyebrow.en || color ? { titleLook: { ...(eyebrow.en ? { eyebrow } : {}), ...(color ? { color } : {}) } } : {}), settings: { title, ...(S ? {} : { source: "pinned" as const }), productIds: S ? ids : [], count: S ? ids.length : columns, columns, phoneColumns: 2, arrange: "rows", ...more } });
  const steps = list("steps", bi("For the desk and the sofa", "للمكتب والأريكة"), bi("Chosen this month", "اختيارات هذا الشهر"), [-9, -12, -20, -4, -10, -22], 6);
  const mauve = list("picks", S ? bi("Sound worth sitting down for", "صوت يستحق أن تجلس له") : bi("Picked for you", "مختارة لك"), S ? bi("From the audio shelf", "من رف الصوتيات") : NONE, [-8, -7, -1, -5, -2, -10, -6, -4], 4, { photo: photo(S ? "tall" : "mauve"), photoLink: "products" }, MAUVE);
  const deals: SectionConfig = { id: "deals", type: "discounts", visible: true, titleLook: { eyebrow: bi("While they last", "حتى نفاد الكمية") }, settings: { title: bi("Lower prices this week", "أسعار أقل هذا الأسبوع"), count: 5, columns: 5, phoneColumns: 2, arrange: "rows" } };
  const side = (id: string, f: string, small: Bi, title: Bi, ids: number[], color?: string): SectionConfig => list(id, NONE, NONE, ids, 5, { photo: photo(f), photoText: small, photoTitle: title, photoLink: "products", arrange: "slide" }, color);
  const side1 = side("side-1", "side-1", bi("For the kitchen table", "لطاولة المطبخ"), bi("Small things that make the morning", "أشياء صغيرة تصنع الصباح"), [-13, -14, -15, -16, -6], MAWJA_BLUE);
  const side2 = side("side-2", "side-2", bi("For the living room", "لغرفة الجلوس"), bi("Turn the evening up", "ارفع صوت المساء"), [-3, -2, -1, -5, -4], VIOLET);
  const side3 = side("side-3", "side-3", bi("For the desk", "للمكتب"), bi("Work late, softly lit", "عمل متأخر بضوء هادئ"), [-12, -20, -10, -22, -21], SKY);
  const blue = list("blue", S ? bi("Air and light for every room", "هواء وضوء لكل غرفة") : bi("Our picks", "اختياراتنا"), S ? bi("Quiet devices", "أجهزة هادئة") : NONE, [-17, -21, -19, -18, -20, -14], 6, { background: "#dcebfb", color: MAWJA_BLUE }, MAWJA_BLUE);

  /* ---- the store in numbers (sample only: they are made up): the words, then the four numbers on the same pale mint ---- */
  const counts: SectionConfig = { id: "counts", type: "text", visible: true, bg: MINT, settings: { title: bi("The store in numbers", "المتجر بالأرقام"), body: bi("Since we opened, from the first speaker to the last kettle.", "منذ افتتحنا، من أول مكبر صوت إلى آخر غلاية."), align: "start", tint: false, sizes: { title: 30, body: 15 } } };
  /* pictures with a word under each, not the perks element: the product page repeats the first perks of the home page as the store's promises */
  const mark = (f: string, label: Bi, text: Bi) => ({ image: icon(f), label, text, link: "" });
  const numbers: SectionConfig = {
    id: "numbers",
    type: "tiles",
    visible: true,
    bg: MINT,
    settings: {
      title: NONE,
      columns: 4,
      style: "classic",
      nameLook: "under",
      items: [
        mark("count-sold", bi("10,480", "10,480"), bi("Devices sold", "جهاز بيع حتى الآن")),
        mark("count-visits", bi("25,300", "25,300"), bi("Visitors a month", "زائر في الشهر")),
        mark("count-happy", bi("94%", "94%"), bi("Would buy from us again", "يشترون منا مرة أخرى")),
        mark("count-orders", bi("8,960", "8,960"), bi("Orders delivered", "طلب تم توصيله")),
      ],
    },
  };

  /* ---- words beside four rounded pictures, on grey ---- */
  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    bg: GREY,
    settings: {
      title: S ? bi("Devices you enjoy using,\nwithin easy reach", "أجهزة تستمتع بها\nفي متناول يديك") : bi("Chosen with care", "مختارة بعناية"),
      body: S ? bi("We keep the shelf short. If two devices do the same job, you will find the better one here.", "نُبقي الرف قصيرًا. إن أدّى جهازان العمل نفسه فستجد الأفضل هنا.") : bi("Have a question about a product? Write to us and we will help you choose.", "لديك سؤال عن منتج؟ اكتب لنا ونساعدك على الاختيار."),
      align: "start",
      tint: false,
      image: sided("collage"),
      imageSide: "end",
      button: shop,
      link: "products",
      sizes: { title: 36, body: 15 },
    },
  };

  /* ---- the black band: a dark picture, then four short words on darker boxes ---- */
  const black: SectionConfig = { id: "black", type: "banners", visible: true, bg: "#000000", settings: { height: "tall", items: [{ image: photo("black"), title: NONE, text: NONE, button: NONE, link: S ? type(TYPES.headphones) : "products", variant: "photo", panel: "none", position: "center" }] } };
  const points: SectionConfig = {
    id: "points",
    type: "tiles",
    visible: true,
    bg: "#000000",
    settings: {
      title: NONE,
      columns: 4,
      style: "classic",
      nameLook: "under",
      items: [mark("band-battery", bi("30 hours on one charge", "٣٠ ساعة بشحنة واحدة"), NONE), mark("band-sound", bi("Clear low notes", "نغمات عميقة واضحة"), NONE), mark("band-light", bi("240 grams", "٢٤٠ غرامًا"), NONE), mark("band-box", bi("Case in the box", "الحقيبة داخل العلبة"), NONE)],
    },
  };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    titleLook: { eyebrow: S ? bi("After a few weeks of use", "بعد أسابيع من الاستخدام") : bi("From our customers", "من عملائنا") },
    settings: S
      ? {
          title: bi("What our customers say", "آراء عملائنا"),
          source: "typed",
          items:
            lang === "ar"
              ? [
                  { name: "سامر ح.", text: "مكبر الرف يملأ الصالة من دون أن أرفع الصوت كثيرًا. الخشب أجمل من الصورة.", stars: 5 },
                  { name: "هبة ن.", text: "المروحة هادئة فعلًا، ننام وهي تعمل.", stars: 5 },
                  { name: "زيد م.", text: "سألتهم عن الفرق بين سماعتين ونصحوني بالأرخص. وصلت في اليوم التالي.", stars: 5 },
                  { name: "لينا ع.", text: "آلة القهوة سهلة التنظيف. كنت أتمنى خزان ماء أكبر.", stars: 4 },
                  { name: "رامي ك.", text: "مصباح المكتب ثابت ولا يتحرك من مكانه، والضوء مريح.", stars: 5 },
                  { name: "دانا س.", text: "تعطّل زر في الغلاية فاستبدلوها خلال يومين.", stars: 4 },
                  { name: "عمر ج.", text: "الراديو يشبه راديو جدي، لكنه يعمل بالبلوتوث.", stars: 5 },
                  { name: "ريم ف.", text: "السماعات خفيفة وأنسى أنني ألبسها. وصلت مغلفة جيدًا.", stars: 5 },
                ]
              : [
                  { name: "Samer H.", text: "The shelf speaker fills the living room without turning it up much. The wood looks better than in the photo.", stars: 5 },
                  { name: "Hiba N.", text: "The fan really is quiet. We sleep with it on.", stars: 5 },
                  { name: "Zaid M.", text: "I asked about two headphones and they advised the cheaper one. It came the next day.", stars: 5 },
                  { name: "Lina A.", text: "The coffee machine is easy to clean. I wish the water tank were bigger.", stars: 4 },
                  { name: "Rami K.", text: "The desk lamp stays where I put it, and the light is easy on the eyes.", stars: 5 },
                  { name: "Dana S.", text: "A button on the kettle stopped working. They replaced it in two days.", stars: 4 },
                  { name: "Omar J.", text: "The radio looks like my grandfather's, but it takes Bluetooth.", stars: 5 },
                  { name: "Reem F.", text: "The headphones are light, I forget I am wearing them. Well packed.", stars: 5 },
                ],
        }
      : { title: bi("What our customers say", "آراء عملائنا"), source: "ratings", items: [] },
  };

  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    bg: GREY,
    settings: {
      align: "center",
      cardBg: "#ffffff",
      border: "none",
      items: [
        { icon: "image", image: icon("icon-coins"), title: S ? bi("Fair prices", "أسعار عادلة") : bi("Easy to order", "طلب سهل"), desc: S ? bi("If you find the same device for less within a week, we refund the difference.", "إن وجدت الجهاز نفسه بسعر أقل خلال أسبوع نعيد لك الفرق.") : bi("Choose your products and order in a few steps.", "اختر منتجاتك واطلب بخطوات قليلة.") },
        /* on his store this one shows only while he delivers (perkLineWith reads the word in its title) */
        { icon: "image", image: icon("icon-truck"), title: S ? bi("At your door in days", "عند بابك خلال أيام") : bi("Delivery", "التوصيل"), desc: S ? bi("1 to 2 working days in Amman, and up to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، وحتى أربعة في باقي المدن.") : bi("Add your address when you order.", "أضف عنوانك عند الطلب.") },
        { icon: "image", image: icon("icon-pay"), title: bi("Secure payment", "دفع آمن"), desc: bi("Choose the way that suits you when you order.", "اختر الطريقة التي تناسبك عند الطلب.") },
      ],
    },
  };

  /* ---- questions, articles and makers (sample only: they are the sample store's own rules, pages and invented names) ---- */
  const faq: SectionConfig = {
    id: "faq",
    type: "faq",
    visible: true,
    settings: {
      title: bi("Have a question?\nWe are here to help", "لديك سؤال؟\nنحن هنا لمساعدتك"),
      firstOpen: false,
      items: [
        { q: bi("Is there a warranty on the devices?", "هل يوجد ضمان على الأجهزة؟"), a: bi("Yes, one year from the day you receive the device.", "نعم، سنة من يوم استلام الجهاز.") },
        { q: bi("How long does delivery take?", "كم يستغرق التوصيل؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
        { q: bi("How do I choose the right speaker?", "كيف أختار مكبر الصوت المناسب؟"), a: bi("Tell us the size of the room and what you listen to, and we will suggest one or two.", "أخبرنا بمساحة الغرفة وما تستمع إليه، ونقترح عليك واحدًا أو اثنين.") },
        { q: bi("Can I return a device after trying it?", "هل يمكنني إرجاع جهاز بعد تجربته؟"), a: bi("Yes, within 14 days, with its box, parts and invoice.", "نعم، خلال ١٤ يومًا، مع علبته وقطعه وفاتورته.") },
      ],
    },
  };
  const read = bi("Read more", "اقرأ المزيد");
  const articles: SectionConfig = {
    id: "articles",
    type: "tiles",
    visible: true,
    titleLook: { eyebrow: bi("Articles", "المقالات") },
    settings: {
      title: bi("Good to know before you buy", "ما يفيدك قبل الشراء"),
      columns: 4,
      style: "classic",
      nameLook: "under",
      items: [...mawjaArticles.map((a) => ({ image: photo(a.image), label: a.title, text: a.text, button: read, link: mawjaLink(a.page) })), { image: photo("photo-room"), label: bi("Try it at home first", "جرّبه في بيتك أولًا"), text: bi("A speaker sounds different in every room. What to check in the first week.", "يختلف صوت المكبر من غرفة إلى أخرى. ما الذي تفحصه في الأسبوع الأول."), button: read, link: mawjaLink("returns") }],
    },
  };
  const maker = (f: string, name: string) => ({ image: icon(`brand-${f}`), label: bi(name, name), link: "products" });
  const makers: SectionConfig = { id: "makers", type: "tiles", visible: true, titleLook: { eyebrow: bi("Names we work with", "أسماء نتعامل معها") }, settings: { title: bi("Our makers", "علاماتنا التجارية"), columns: 5, style: "logos", items: [maker("sadwa", "Sadwa"), maker("nasmo", "Nasmo"), maker("ruyat", "Ruyat"), maker("hilat", "Hilat"), maker("daywa", "Daywa")] } };

  const contact: SectionConfig = { id: "contact", type: "contact", visible: true, settings: { title: bi("Contact us", "تواصل معنا"), text: bi("Leave your message and we will write back.", "اترك رسالتك وسنرد عليك."), button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: false } };
  /* inside the footer, on every page */
  const newsletter: SectionConfig = { id: "newsletter", type: "newsletter", visible: true, settings: { inFooter: true, title: bi("Newsletter", "النشرة البريدية"), accentWord: NONE, text: bi("Leave your email and we write when something new arrives.", "اترك بريدك ونكتب لك حين يصل الجديد."), button: bi("Subscribe", "اشتراك"), placeholder: bi("Your email", "بريدك الإلكتروني"), thanks: bi("Thank you. We will write soon.", "شكرًا لك. سنكتب لك قريبًا."), background: "", accent: MAWJA_BLUE, buttonColor: MAWJA_BLUE } };

  c.sections = S ? [hero, fan, line, types, wide, products, solo, counts, numbers, steps, deal, mauve, wide2, pair, story, side1, side2, side3, deals, blue, black, points, reviews, trio, perks, faq, articles, makers, contact, newsletter] : [hero, line, types, wide, products, solo, deal, mauve, pair, story, black, reviews, perks, contact, newsletter];
  return c;
}

/** The made-up products a Mawja preview is shown with (pictures in public/demo/mawja). The makers are invented. */
export function mawjaProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  type Words = { name: Bi; short: Bi; about: Bi };
  const mk = (n: number, photo: string, k: TypeKey, brand: string, price: number, w: Words, extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(w.name),
    category: L(TYPES[k]),
    brand,
    price,
    sale: null,
    featured: true,
    quantity: 9,
    notes: L(w.short),
    description: L(w.about),
    image: `/demo/mawja/${photo}.jpg`,
    images: [`/demo/mawja/${photo}.jpg`],
    ...extra,
  });
  const fresh = { badge: L(bi("New", "جديد")) };
  return [
    mk(1, "speaker-drum", "speakers", "Sadwa", 89, { name: bi("Round speaker with a wooden top", "مكبر صوت دائري بسطح خشبي"), short: bi("20 watts, Bluetooth, mains power", "٢٠ واط، بلوتوث، يعمل على الكهرباء"), about: bi("Sound that spreads in every direction, so it can stand in the middle of the table. The brass dial turns the volume.", "صوت ينتشر في كل اتجاه، فيمكن وضعه في وسط الطاولة. المقبض النحاسي يتحكم بالصوت.") }, fresh),
    mk(2, "speaker-tower", "speakers", "Sadwa", 129, { name: bi("Tall cloth speaker for the living room", "مكبر طويل بقماش لغرفة الجلوس"), short: bi("40 watts, Bluetooth and Wi-Fi", "٤٠ واط، بلوتوث وواي فاي"), about: bi("Woven cloth on a wooden foot. Two of them can play together in one room.", "قماش منسوج على قاعدة خشبية. يمكن تشغيل اثنين معًا في غرفة واحدة.") }),
    mk(3, "speaker-shelf", "speakers", "Sadwa", 165, { name: bi("Shelf speaker in a wooden box", "مكبر رف بصندوق خشبي"), short: bi("60 watts, sold as one piece", "٦٠ واط، يُباع بالقطعة"), about: bi("A large cone for the low notes and a small one for the voices, in a box of real wood. Leave ten centimeters behind it.", "مخروط كبير للنغمات العميقة وآخر صغير للأصوات، في صندوق من الخشب الطبيعي. اترك خلفه عشرة سنتيمترات.") }, { sale: 139 }),
    mk(4, "speaker-carry", "speakers", "Sadwa", 58, { name: bi("Red speaker with a handle", "مكبر أحمر بمقبض للحمل"), short: bi("18 hours on a charge, splash proof", "١٨ ساعة بالشحنة، مقاوم للرذاذ"), about: bi("For the garden, the beach and the balcony. A little rain does it no harm.", "للحديقة والبحر والشرفة. قليل من المطر لا يضره.") }, fresh),
    mk(5, "sound-bar", "speakers", "Sadwa", 110, { name: bi("Slim sound bar for the screen", "ساوند بار نحيف للشاشة"), short: bi("90 cm, 80 watts, one cable", "٩٠ سم، ٨٠ واط، سلك واحد"), about: bi("Sits under the screen and makes voices easier to follow. Has a night mode with softer low notes.", "يوضع تحت الشاشة ويجعل الأصوات أوضح. فيه وضع ليلي يخفف النغمات العميقة.") }),
    mk(6, "radio", "speakers", "Sadwa", 72, { name: bi("Kitchen radio with a wooden case", "راديو مطبخ بهيكل خشبي"), short: bi("FM and Bluetooth, 12 watts", "إف إم وبلوتوث، ١٢ واط"), about: bi("One knob for the station, one for the volume, and a leather handle to take it to the next room.", "مقبض للمحطة وآخر للصوت، ويد جلدية لتنقله إلى الغرفة الأخرى.") }, { sale: 59 }),
    mk(7, "headphones-black", "headphones", "Sadwa", 95, { name: bi("Over-ear headphones, black", "سماعة رأس فوق الأذن، سوداء"), short: bi("30 hours, noise reduction", "٣٠ ساعة، تقليل الضجيج"), about: bi("Deep soft cushions and a band that does not press. Folds flat for the bag.", "وسائد عميقة ناعمة وطوق لا يضغط. تُطوى لتدخل الحقيبة.") }),
    mk(8, "headphones-sand", "headphones", "Sadwa", 99, { name: bi("Over-ear headphones, cream and gold", "سماعة رأس كريمي وذهبي"), short: bi("30 hours, noise reduction", "٣٠ ساعة، تقليل الضجيج"), about: bi("The same sound as the black ones, with leather-look cushions in sand. Comes with a cloth case.", "الصوت نفسه في السوداء، مع وسائد بلون الرمل. تأتي مع حقيبة قماش.") }, fresh),
    mk(9, "headphones-blue", "headphones", "Sadwa", 78, { name: bi("Light headphones, blue", "سماعة رأس خفيفة، زرقاء"), short: bi("210 grams, 40 hours", "٢١٠ غرامات، ٤٠ ساعة"), about: bi("Made for long study days. The cable in the box works when the battery is empty.", "لأيام الدراسة الطويلة. السلك المرفق يعمل حين تفرغ البطارية.") }),
    mk(10, "earbuds", "headphones", "Sadwa", 45, { name: bi("Small earbuds with a charging case", "سماعات صغيرة مع علبة شحن"), short: bi("6 hours, and 20 more in the case", "٦ ساعات و٢٠ ساعة إضافية في العلبة"), about: bi("Three sizes of tips in the box. The light on the case is green when it is full.", "ثلاثة مقاسات من الرؤوس في العلبة. الضوء أخضر حين يكتمل الشحن.") }, { sale: 36 }),
    mk(11, "tv-dune", "screens", "Ruyat", 349, { name: bi("55 inch screen with thin edges", "شاشة ٥٥ بوصة بحواف رفيعة"), short: bi("4K, three HDMI ports", "فور كي، ثلاثة منافذ HDMI"), about: bi("Bright enough for a sunny room. The feet unscrew if you hang it on the wall.", "ساطعة بما يكفي لغرفة مشمسة. تُفك الأقدام إن علّقتها على الحائط.") }, fresh),
    mk(12, "monitor-wave", "screens", "Ruyat", 185, { name: bi("27 inch desk screen", "شاشة مكتب ٢٧ بوصة"), short: bi("Sharp text, height you can set", "نص واضح وارتفاع قابل للضبط"), about: bi("One cable carries the picture and charges the laptop. The metal foot takes little of the desk.", "سلك واحد ينقل الصورة ويشحن اللابتوب. القاعدة المعدنية لا تأخذ مساحة كبيرة.") }),
    mk(13, "coffee-machine", "coffee", "Hilat", 219, { name: bi("Espresso machine with a wooden handle", "آلة إسبرسو بمقبض خشبي"), short: bi("15 bar, steam pipe, 1.2 liters", "١٥ بار، أنبوب بخار، ١٫٢ لتر"), about: bi("Ready in under a minute, with a clock that shows the pressure and a tray that lifts out for washing.", "جاهزة في أقل من دقيقة، مع عدّاد يبيّن الضغط وصينية تُخلع للغسل.") }, fresh),
    mk(14, "kettle", "coffee", "Hilat", 42, { name: bi("Narrow spout kettle", "غلاية بفوهة ضيقة"), short: bi("1 liter, stops by itself", "لتر واحد، تتوقف وحدها"), about: bi("The long spout pours slowly and exactly. The handle stays cool.", "الفوهة الطويلة تصب ببطء ودقة، والمقبض يبقى باردًا.") }),
    mk(15, "toaster", "kitchen", "Hilat", 38, { name: bi("Two slice toaster, mint", "محمصة خبز لشريحتين، نعناعي"), short: bi("Six levels, crumb tray", "ست درجات، صينية للفتات"), about: bi("Wide slots for thick bread. The tray slides out from the back.", "فتحات عريضة للخبز السميك. تُسحب الصينية من الخلف.") }, { sale: 29 }),
    mk(16, "blender", "kitchen", "Hilat", 49, { name: bi("Glass jug blender", "خلاط بإبريق زجاجي"), short: bi("700 watts, 1.5 liters", "٧٠٠ واط، ١٫٥ لتر"), about: bi("Crushes ice and makes hot soup smooth. The jug goes in the dishwasher.", "يكسر الثلج وينعّم الحساء الساخن. يُغسل الإبريق في الجلاية.") }),
    mk(17, "fan-desk", "air", "Nasmo", 34, { name: bi("Desk fan, sage green", "مروحة مكتب، أخضر هادئ"), short: bi("Three speeds, turns side to side", "ثلاث سرعات، تدور يمينًا ويسارًا"), about: bi("A metal cage, wide blades and a slow speed you can sleep next to.", "قفص معدني وشفرات عريضة وسرعة بطيئة يمكنك النوم بجانبها.") }),
    mk(18, "fan-tower", "air", "Nasmo", 68, { name: bi("Tower fan for narrow corners", "مروحة عمودية للزوايا الضيقة"), short: bi("90 cm, timer, remote", "٩٠ سم، مؤقت، جهاز تحكم"), about: bi("Takes the space of a sheet of paper on the floor and moves the air of a whole room.", "تأخذ من الأرض مساحة ورقة وتحرّك هواء غرفة كاملة.") }, { sale: 55 }),
    mk(19, "air-purifier", "air", "Nasmo", 140, { name: bi("Round air purifier", "جهاز تنقية هواء دائري"), short: bi("For rooms up to 35 m²", "لغرف حتى ٣٥ مترًا مربعًا"), about: bi("The ring of light turns white when the air is clean. The filter lasts about eight months.", "تصبح حلقة الضوء بيضاء حين يصبح الهواء نظيفًا. يدوم الفلتر نحو ثمانية أشهر.") }),
    mk(20, "lamp-desk", "lamps", "Daywa", 44, { name: bi("Desk lamp with two joints", "مصباح مكتب بمفصلين"), short: bi("Green metal, brass arms", "معدن أخضر وأذرع نحاسية"), about: bi("Stays exactly where you leave it. Takes a normal bulb, and a warm one is in the box.", "يبقى حيث تتركه تمامًا. يناسبه المصباح العادي، وفي العلبة لمبة دافئة.") }),
    mk(21, "lamp-globe", "lamps", "Daywa", 52, { name: bi("Globe lamp on a wooden base", "مصباح كروي بقاعدة خشبية"), short: bi("Soft light, touch to dim", "ضوء ناعم يخفت باللمس"), about: bi("A frosted globe that lights the corner without glare. Three levels of light.", "كرة مطفأة اللمعة تضيء الزاوية من دون وهج. ثلاث درجات للضوء.") }, fresh),
    mk(22, "power-bank", "power", "Daywa", 27, { name: bi("Slim power bank with a cable", "بطارية متنقلة نحيفة مع سلك"), short: bi("10,000 mAh, two devices at once", "١٠٬٠٠٠ مللي أمبير، جهازان معًا"), about: bi("Four small lights show how much is left. The cable is in the box.", "أربعة أضواء صغيرة تبيّن ما بقي من الشحن. السلك داخل العلبة.") }),
  ];
}
