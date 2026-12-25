import type { Lang } from "../content";
import type { Banner, Bi, HeroBg, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { categoryLink } from "./categoryLinks";
import { nabdLink } from "./nabdPages";
import type { StoreProduct } from "./useStoreData";

/* "Nabd" (نبض, a pulse): a clear, busy electronics store. Customers shop by kind first (a categories menu, six category
   cards, product filters), then by the time of their day: the cover goes from morning to noon to night, four cards ask what
   part of the day they shop for, and under the mouse a device moves into its hour, with one heartbeat line across them.
   Written only with what the store designer offers (a wide search bar, a changing cover, picture tiles, outlined product
   cards with brands and specs). White page, near-black text, blue buttons with lightly rounded corners, red sale prices, a
   dark bar on top and a dark footer.
   Everything of this theme is in this file, nabdPages.ts and public/demo/nabd: a fix for it never touches the designer, the
   default design or another theme.

   Its pictures are made by AI or drawn for Bastah and show no real brand (public/demo/nabd/SOURCES.md). A merchant gets the skies and the
   heartbeat with no product in them, as his store may sell anything; with `samples` the devices, products, reviews and words
   of a made-up electronics store are filled in (previews). Every button leads to a part of the home page, a category of the
   made-up store or a page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });

export const NABD_INK = "#121212";
export const NABD_BLUE = "#2563eb";
export const NABD_RED = "#dc2626";
const BAR = "#262626";
const MIST = "#eef4fb";

/** The categories of the made-up store, in both languages */
const KINDS = {
  phones: ["Phones", "هواتف"],
  laptops: ["Laptops", "لابتوبات"],
  audio: ["Headphones & speakers", "سماعات ومكبرات"],
  watches: ["Smart watches", "ساعات ذكية"],
  gaming: ["Gaming", "ألعاب"],
  accessories: ["Accessories", "إكسسوارات"],
} satisfies Record<string, [string, string]>;

/** The made-up devices of each kind (see nabdProducts), for the buttons over the grid */
const KIND_IDS: Record<keyof typeof KINDS, number[]> = { phones: [-1, -2], laptops: [-3, -4], audio: [-5, -6, -7, -8], watches: [-9, -10], gaming: [-11, -12, -13], accessories: [-14, -15] };

export function nabdConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const NONE = bi("", "");
  /* a category of the made-up store, by its name in the page's language; his own store: all the products */
  const kind = (k: keyof typeof KINDS) => (S ? categoryLink(L(...KINDS[k])) : "products");
  const photo = (f: string) => `/demo/nabd/${f}.jpg`;

  c.theme = { ...c.theme, primary: NABD_BLUE, background: "#ffffff", text: NABD_INK, titleColor: "", radius: "md", font: "inter", headingFont: "inter", accent: NABD_BLUE, titleStyle: "bold", titleAlign: "start", hairlines: false, spacing: "normal", buttonShape: "slight", buttonColor: NABD_BLUE, saleColor: NABD_RED, sectionTitleSize: 34, reveal: true, fx: ["nabd", "tileRail", "tileCount", "plainOffers", "cartTable", "lift", "fill", "zoom", "shrink", "gradient", "corners6", "evenWords", "phoneMenu", "cartFoot", "photoApart", "cartFree", "cartNoteFold", "cartYours"] };
  c.texture = { pattern: "none", watermark: NONE };
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true };
  /* the name at the start, the wide search bar in the middle, the links in a row under them; the first link opens the store's own categories */
  c.nav = {
    style: "button",
    searchLook: "bar",
    searchSize: "large",
    searchPlace: "middle",
    suggest: true,
    links: [
      { ...bi("Categories", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true, counts: true } },
      ...(S ? [{ ...bi("Phones", "هواتف"), to: kind("phones") }, { ...bi("Laptops", "لابتوبات"), to: kind("laptops") }] : [{ ...bi("Shop", "تسوّق"), to: "products" }]),
      { ...bi("Deals", "العروض"), to: "deals", color: NABD_RED },
      ...(S
        ? [{ ...bi("Guides", "أدلة الشراء"), to: nabdLink("news") }, { ...bi("Contact", "تواصل معنا"), to: nabdLink("contact") }]
        : [{ ...bi("Questions", "الأسئلة"), to: "questions" }, { ...bi("Contact", "تواصل معنا"), to: "footer" }]),
    ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "start", nameColor: NABD_INK };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); without the offer that message is not shown */
  c.announcement = {
    show: true,
    motion: "fade",
    seconds: 5,
    messages: [{ text: bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), link: "products", color: BAR, textColor: "#ffffff" }],
    links: [{ text: bi("Deals", "العروض"), link: "deals" }, { text: bi("Help", "المساعدة"), link: S ? nabdLink("faq") : "questions" }],
    social: true,
  };
  /* outlined cards: brand, name, short specs, color dots, price. Under the mouse the device moves into its hour of the day (its second
     picture) and the add button comes up */
  c.cards = { ...c.cards, style: "outline", image: "square", info: "stack", add: "hover", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: true, showBrand: true, showColours: true, hoverImage: true, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "open" };
  c.productPage = { style: "classic", buyNow: true, few: 5 };
  c.categoryPage = { titleSize: 32, titleAlign: "start", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: NABD_INK, text: "#e5e7eb", showLogo: true, showLinks: true, showContact: true, showSocial: true, backToTop: true };
  c.footer.about = S ? bi("Phones, laptops, sound and accessories, with a one-year warranty and people who answer.", "هواتف ولابتوبات وصوتيات وإكسسوارات، مع ضمان سنة وفريق يردّ عليك.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `nabd-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    { id: "nabd-shop", kind: "custom", visible: true, title: bi("Shop", "تسوّق"), links: [link("shop-all", bi("All products", "كل المنتجات"), "products"), link("shop-day", bi("Shop by time of day", "تسوّق حسب وقتك"), "day"), link("shop-deals", bi("Deals", "العروض"), "deals")] },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "nabd-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "مساعدة"),
      links: [
        link("help-faq", bi("Questions", "الأسئلة الشائعة"), nabdLink("faq")),
        link("help-delivery", bi("Shipping and delivery", "الشحن والتوصيل"), nabdLink("delivery")),
        link("help-returns", bi("Exchanges and returns", "الاستبدال والإرجاع"), nabdLink("returns")),
        link("help-warranty", bi("Warranty", "الضمان"), nabdLink("warranty")),
        link("help-next", bi("After you order", "بعد أن تطلب"), nabdLink("next")),
      ],
    },
    {
      id: "nabd-store",
      kind: "custom",
      visible: true,
      title: bi("The store", "المتجر"),
      links: [link("store-about", bi("About us", "من نحن"), nabdLink("about")), link("store-news", bi("Buying guides", "أدلة الشراء"), nabdLink("news")), link("store-contact", bi("Contact us", "تواصل معنا"), nabdLink("contact")), link("store-terms", bi("Terms of sale", "شروط البيع"), nabdLink("terms"))],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* the cover goes through the day: dawn, noon, night */
  const slide = (f: string, words: Partial<HeroBg> = {}): HeroBg => ({ kind: "image", color: "", image: photo(`${S ? "cover" : "plain"}-${f}`), pos: { x: 0, y: 0, zoom: 1 }, ...words });
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "normal",
      box: { height: 580 },
      /* in the middle in both languages: the devices stand at the two sides of the picture, and the middle is clear */
      textPos: "bottom-center",
      eyebrow: bi("New in the store", "جديد المتجر"),
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("Start the day\nwith a smart watch", "ابدأ يومك\nبساعة ذكية") : bi("Good mornings\nstart here", "صباحك الجميل\nيبدأ من هنا"),
      subtitle: S ? bi("A silent alarm, your steps and sleep, and a full week on one charge.", "منبّه صامت، وخطواتك ونومك في مكان واحد، وأسبوع كامل بشحنة واحدة.") : bi("Look around at your own pace, and ask us anything before you buy.", "تصفّح على مهلك، واسألنا عن أي شيء قبل أن تشتري."),
      button: S ? bi("Shop watches", "تسوّق الساعات") : bi("Shop now", "تسوّق الآن"),
      link: kind("watches"),
      button2: bi("See the deals", "شاهد العروض"),
      link2: "deals",
      backgrounds: [
        slide("07"),
        slide("13", {
          title: S ? bi("A laptop that lasts\nthe workday", "لابتوب يكفي\nيوم العمل كله") : bi("What you need\nthrough the day", "ما تحتاجه\nخلال يومك"),
          subtitle: S ? bi("Light to carry, quick to start, and up to 12 hours on one charge.", "خفيف في الحقيبة وسريع التشغيل، ويعمل حتى ١٢ ساعة بشحنة واحدة.") : bi("Everything we have, in one place.", "كل ما لدينا في مكان واحد."),
          button: S ? bi("Shop laptops", "تسوّق اللابتوبات") : bi("Shop now", "تسوّق الآن"),
          link: kind("laptops"),
        }),
        slide("21", {
          title: S ? bi("Game night,\nsorted", "سهرة الألعاب\nجاهزة") : bi("Something nice\nfor the evening", "شيء جميل\nلمسائك"),
          subtitle: S ? bi("Controllers, headsets and keyboards that stay comfortable for hours.", "أيدي تحكم وسماعات ولوحات مفاتيح تبقى مريحة لساعات طويلة.") : bi("Have a question? Write to us and we will help you choose.", "لديك سؤال؟ اكتب لنا ونساعدك في الاختيار."),
          button: S ? bi("Shop gaming", "تسوّق الألعاب") : bi("Shop now", "تسوّق الآن"),
          link: kind("gaming"),
        }),
      ],
      autoplay: true,
      seconds: 6,
      showCards: false,
    },
  };

  /* the kinds first: a card for each category. His own categories are in the menu and over the products; this row waits for
     his pictures (only the designer shows its place) */
  const kindCard = (k: keyof typeof KINDS) => ({ image: photo(`cat-${k}`), label: bi(...KINDS[k]), link: kind(k) });
  const categories: SectionConfig = {
    id: "categories",
    type: "tiles",
    visible: true,
    settings: { auto: true, title: bi("Shop by category", "تسوّق حسب القسم"), columns: 4, style: "classic", nameLook: "shade", items: S ? (Object.keys(KINDS) as (keyof typeof KINDS)[]).map(kindCard) : [] },
  };

  const ribbon: SectionConfig = {
    id: "beat",
    type: "ribbon",
    visible: true,
    settings: {
      items: S ? [bi("One-year warranty", "ضمان سنة"), bi("Tested before it reaches you", "نفحصه قبل أن يصلك"), bi("Help with setup", "مساعدة في الإعداد"), bi("New arrivals every week", "جديد كل أسبوع")] : [bi("New arrivals", "وصل حديثًا"), bi("Best sellers", "الأكثر مبيعًا"), bi("Deals", "العروض")],
      background: NABD_INK,
      color: "#ffffff",
      motion: "move",
      speed: "slow",
      size: 18,
    },
  };

  /* the four hours: the heartbeat line crosses all four pictures at the same height */
  const hour = (h: string, label: Bi, to: string) => ({ image: photo(`${S ? "hour" : "sky"}-${h}`), label, link: to });
  const day: SectionConfig = {
    id: "day",
    type: "tiles",
    visible: true,
    settings: {
      title: bi("Shop by time of day", "تسوّق حسب وقتك"),
      columns: 4,
      style: "classic",
      nameLook: "shade",
      items: S
        ? [hour("07", bi("Morning", "الصباح"), kind("watches")), hour("09", bi("Work", "العمل"), kind("laptops")), hour("18", bi("On the move", "في الطريق"), kind("audio")), hour("22", bi("Evening", "المساء"), kind("gaming"))]
        : [hour("07", bi("Morning", "الصباح"), "products"), hour("09", bi("Midday", "الظهيرة"), "products"), hour("18", bi("Evening", "المساء"), "products"), hour("22", bi("Night", "الليل"), "products")],
    },
  };

  /* the kinds again as buttons over the grid, each with its devices; his own store starts with all his products */
  const KIND_TABS = (Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => ({ key: k, label: bi(...KINDS[k]), source: "picked" as const, productIds: KIND_IDS[k] }));
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: { title: S ? bi("Popular right now", "الأكثر طلبًا الآن") : bi("Our products", "منتجاتنا"), columns: 4, phoneColumns: 2, arrange: "rows", showFilters: true, limit: 8, ...(S ? { tabName: bi("All", "الكل"), tabs: KIND_TABS } : {}) },
  };

  const banner = (f: string, eyebrow: Bi, title: Bi, text: Bi, to: string, button = bi("Shop now", "تسوّق الآن")): Banner => ({ image: photo(f), variant: "photo", panel: "none", position: "bottom-start", buttonStyle: "filled", accent: NABD_BLUE, eyebrow, title, text, button, link: to, titleColor: "#ffffff", textColor: "#ffffff", eyebrowColor: "#ffffff", titleSize: 30 });
  const banners: SectionConfig = {
    id: "banners",
    type: "banners",
    visible: true,
    settings: {
      height: "normal",
      items: S
        ? [
            banner("banner-09", NONE, bi("For work and study", "للعمل والدراسة"), bi("Laptops from 14 to 16 inches.", "لابتوبات من ١٤ إلى ١٦ بوصة."), kind("laptops"), bi("Shop laptops", "تسوّق اللابتوبات")),
            banner("banner-21", NONE, bi("Sound for every room", "صوت لكل غرفة"), bi("Speakers and headphones from 19 JOD.", "مكبرات وسماعات تبدأ من ١٩ دينارًا."), kind("audio"), bi("Shop audio", "تسوّق الصوتيات")),
          ]
        : [
            banner("sky-09", NONE, bi("New arrivals", "وصل حديثًا"), bi("Take a look at our latest products.", "ألقِ نظرة على أحدث منتجاتنا."), "products"),
            banner("sky-22", NONE, bi("Deals", "العروض"), S ? bi("Good prices, for a while.", "أسعار جيدة لفترة.") : bi("Take a look at our offers.", "ألقِ نظرة على عروضنا."), "deals", bi("See the deals", "شاهد العروض")),
          ],
    },
  };

  const deals: SectionConfig = { id: "deals", type: "discounts", visible: true, settings: { title: bi("Deals", "العروض"), count: 4, columns: 4, phoneColumns: 2, arrange: "slide" } };

  /* one sliding row that runs off the page's edge: his picks (none: only the designer shows it) */
  const picks: SectionConfig = { id: "picks", type: "collection", visible: true, settings: { title: bi("New arrivals", "وصل حديثًا"), productIds: S ? [-9, -2, -4, -8, -12, -15, -6] : [], count: 8, columns: 4, phoneColumns: 2, arrange: "slide", edge: true, link: "products" } };

  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    settings: {
      style: "statement",
      eyebrow: NONE,
      title: S ? bi("We use it for a day before we sell it", "نستعمله يومًا كاملًا قبل أن نبيعه") : bi("Here for every part of your day", "معك في كل جزء من يومك"),
      body: S ? bi("Battery, sound, screen and comfort, from morning to night. What disappoints us never reaches the store.", "البطارية والصوت والشاشة والراحة، من الصباح إلى الليل. وما لا يعجبنا لا يصل إلى المتجر.") : bi("We choose what we sell with care, and we are here when you need us.", "نختار ما نبيعه بعناية، ونحن هنا متى احتجت إلينا."),
      align: "center",
      tint: false,
      button: S ? bi("How we test", "كيف نجرّب") : bi("Shop now", "تسوّق الآن"),
      link: S ? nabdLink("about") : "products",
      trust: [],
    },
  };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    settings: S
      ? {
          title: bi("What customers say", "ماذا يقول العملاء"),
          source: "typed",
          items: [
            { name: L("Omar T.", "عمر ت."), text: L("I asked which laptop to buy for university. They suggested the cheaper one, and it is enough.", "سألت عن لابتوب للجامعة فنصحوني بالأرخص، وهو يكفيني فعلًا."), stars: 5 },
            { name: L("Hala S.", "هلا س."), text: L("The watch wakes me and not my sister. Worth it for that alone.", "الساعة توقظني ولا توقظ أختي. تستحق لهذا وحده."), stars: 5 },
            { name: L("Zaid M.", "زيد م."), text: L("Good sound for the price. The case scratches easily.", "صوت جيد مقابل السعر، لكن العلبة تُخدش بسهولة."), stars: 4 },
          ],
        }
      : { title: bi("What customers say", "ماذا يقول العملاء"), source: "ratings", items: [] },
  };

  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    settings: {
      align: "start",
      border: "none",
      items: [
        { icon: "truck", title: S ? bi("Fast delivery", "توصيل سريع") : bi("Delivery", "التوصيل"), desc: S ? bi("1 working day in Amman", "يوم عمل واحد في عمّان") : bi("To your door", "حتى باب بيتك") },
        { icon: "shield", title: S ? bi("One-year warranty", "ضمان سنة") : bi("Secure payment", "دفع آمن"), desc: S ? bi("On every device", "على كل جهاز") : bi("Choose what suits you", "اختر ما يناسبك") },
        { icon: "clock", title: S ? bi("Help with setup", "مساعدة في الإعداد") : bi("Easy to order", "طلب سهل"), desc: S ? bi("By chat, until it works", "بالمحادثة، حتى يعمل") : bi("In a few steps", "بخطوات قليلة") },
        { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
      ],
    },
  };

  /* the answers are his to write: without samples a row with no answer is not shown to customers */
  const questions: SectionConfig = {
    id: "questions",
    type: "faq",
    visible: true,
    settings: {
      title: bi("Before you buy", "قبل أن تشتري"),
      firstOpen: false,
      items: [
        { q: bi("How long does delivery take?", "كم يستغرق التوصيل؟"), a: S ? bi("One working day in Amman, and 2 to 3 in the other cities.", "يوم عمل واحد في عمّان، ومن يومين إلى ثلاثة في باقي المدن.") : NONE },
        { q: bi("Is there a warranty?", "هل يوجد ضمان؟"), a: S ? bi("One year on every device, from the day you receive it.", "سنة على كل جهاز من يوم استلامه.") : NONE },
        { q: bi("Can I exchange it?", "هل يمكنني استبداله؟"), a: S ? bi("Yes, within 14 days in its sealed box.", "نعم، خلال ١٤ يومًا في صندوقه المغلق.") : NONE },
      ],
    },
  };

  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: {
      title: bi("Be first to hear about deals", "كن أول من يعرف بالعروض"),
      accentWord: NONE,
      text: bi("New arrivals and offers by email.", "المنتجات الجديدة والعروض على بريدك."),
      button: bi("Subscribe", "اشتراك"),
      placeholder: bi("Your email", "بريدك الإلكتروني"),
      thanks: bi("You are subscribed. Thank you!", "تم اشتراكك. شكرًا لك!"),
      background: MIST,
      accent: NABD_BLUE,
      buttonColor: NABD_BLUE,
    },
  };

  /* ---- more of the sample store: a photo beside a row of devices (once at each side), one large picture across the page and the guides ---- */
  const choice = (id: string, f: string, title: Bi, ids: number[], side: "start" | "end"): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, productIds: ids, count: ids.length, columns: 3, phoneColumns: 2, arrange: "slide", photo: photo(f), photoTitle: NONE, photoText: NONE, photoButton: NONE, photoLink: "products", photoSide: side } });
  const phonesRow = choice("choice-1", "cat-phones", bi("Phones we recommend", "هواتف ننصح بها"), KIND_IDS.phones.concat(KIND_IDS.accessories), "start");
  const workRow = choice("choice-2", "cat-laptops", bi("For the desk", "لمكتبك"), KIND_IDS.laptops.concat(-13, -14), "end");
  const wide: SectionConfig = { id: "wide", type: "hero", visible: true, settings: { layout: "banner", fullWidth: true, box: { height: 640 }, textPos: "middle", orbs: false, title: bi("Everything for your desk", "كل ما يحتاجه مكتبك"), subtitle: bi("A laptop, a keyboard and sound, chosen to work together.", "لابتوب ولوحة مفاتيح وصوت، اخترناها لتعمل معًا."), button: bi("Shop now", "تسوّق الآن"), link: kind("laptops"), backgrounds: [{ kind: "image", color: "", image: photo("banner-09"), pos: { x: 0, y: 0, zoom: 1 } }], autoplay: false, seconds: 6, showCards: false, colors: { title: "#ffffff", subtitle: "#ffffff", button: NABD_BLUE }, sizes: { title: 52, subtitle: 16, button: 16 } } };
  const guide = (f: string, label: Bi, to: Parameters<typeof nabdLink>[0]) => ({ image: photo(f), label, link: nabdLink(to) });
  const guides: SectionConfig = { id: "guides", type: "tiles", visible: true, settings: { title: bi("Buying guides", "أدلة الشراء"), columns: 3, style: "classic", nameLook: "shade", items: [guide("hour-09", bi("What we check before we sell a device", "ما نفحصه قبل أن نبيع الجهاز"), "about"), guide("hour-18", bi("The first day with a new device", "اليوم الأول مع جهاز جديد"), "next"), guide("cat-audio", bi("What the warranty covers", "ما الذي يغطيه الضمان"), "warranty")] } };

  c.sections = S ? [hero, categories, products, phonesRow, day, workRow, wide, ribbon, perks, deals, banners, picks, story, reviews, guides, questions, newsletter] : [hero, categories, products, perks, deals, banners, day, ribbon, picks, story, reviews, questions, newsletter];
  return c;
}

/** The made-up devices a Nabd preview is shown with (pictures in public/demo/nabd). The brands are invented. */
export function nabdProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const pic = (f: string) => `/demo/nabd/${f}.jpg`;
  const mk = (n: number, photo: string, name: [string, string], notes: [string, string], price: number, kind: keyof typeof KINDS, brand: string, description: [string, string], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(...name),
    notes: L(...notes),
    description: L(...description),
    category: L(...KINDS[kind]),
    price,
    sale: null,
    featured: true,
    quantity: 20,
    hue: 215,
    brand,
    image: pic(photo),
    images: [pic(photo)],
    ...extra,
  });
  const colour = (id: string, en: string, ar: string, hex: string, ...photos: string[]) => ({ id, en, ar, hex, quantity: 10, images: photos.map(pic) });
  const isNew = { badge: L("New", "جديد") };
  const loved = { badge: L("Best seller", "الأكثر مبيعًا") };
  /* one of each kind first, so the home page shows what the store sells */
  return [
    mk(1, "phone-coral", ["Everyday phone", "هاتف يومي"], ["128 GB, 6.1 in screen", "١٢٨ جيجا، شاشة ٦٫١ بوصة"], 139, "phones", "Zellio", ["A comfortable size with a bright 6.1 inch screen, two cameras and a battery that lasts a full day. Charger cable in the box.", "حجم مريح بشاشة ساطعة ٦٫١ بوصة وكاميرتين وبطارية تكفي يومًا كاملًا. كابل الشحن في العلبة."], { ...loved, colours: [colour("coral", "Coral", "مرجاني", "#e07a5f", "phone-coral"), colour("mint", "Mint", "نعناعي", "#7cc4ae", "phone-mint")] }),
    mk(3, "laptop", ["14-inch laptop", "لابتوب ١٤ بوصة"], ["16 GB, 512 GB, 1.3 kg", "١٦ جيجا، ٥١٢ جيجا، ١٫٣ كغم"], 449, "laptops", "Tamrin", ["A light 14 inch laptop for work and study. Weighs 1.3 kg, starts in seconds and runs up to 12 hours on one charge.", "لابتوب خفيف ١٤ بوصة للعمل والدراسة. يزن ١٫٣ كغم ويعمل حتى ١٢ ساعة بشحنة واحدة."], { sale: 399 }),
    mk(5, "headphones-ink", ["Wireless headphones", "سماعات رأس لاسلكية"], ["Bluetooth, 40-hour battery", "بلوتوث وبطارية ٤٠ ساعة"], 49, "audio", "Orvik", ["Soft closed cups that quiet a busy office. 40 hours of music on one charge, and a cable for when it runs out.", "وسائد ناعمة مغلقة تخفف ضجيج المكتب. ٤٠ ساعة من الموسيقى بشحنة واحدة، ومعها كابل للطوارئ."], { sale: 39, colours: [colour("ink", "Dark gray", "رمادي داكن", "#2b313c", "headphones-ink"), colour("sand", "Sand", "رملي", "#d6bfa3", "headphones-sand")] }),
    mk(9, "watch-ink", ["Smart watch 2", "ساعة ذكية 2"], ["Sleep and heart rate, 7 days", "نوم ونبض وبطارية ٧ أيام"], 65, "watches", "Zellio", ["Follows your steps, sleep and heart rate, shows your messages and wakes you with a silent alarm. Seven days on one charge.", "تتابع خطواتك ونومك ونبضك، وتعرض رسائلك وتوقظك بمنبّه صامت. سبعة أيام بشحنة واحدة."], { ...isNew, colours: [colour("ink", "Black", "أسود", "#262b35", "watch-ink"), colour("coral", "Coral", "مرجاني", "#f0683f", "watch-coral")] }),
    mk(11, "gamepad", ["Wireless controller", "يد تحكم لاسلكية"], ["For PC and phone, 20 hours", "للكمبيوتر والهاتف، ٢٠ ساعة"], 24, "gaming", "Orvik", ["Connects to a computer or a phone in seconds. Soft grips, quiet buttons and 20 hours of play on one charge.", "تتصل بالكمبيوتر أو الهاتف في ثوانٍ. مقابض ناعمة وأزرار هادئة و٢٠ ساعة لعب بشحنة واحدة."], { colours: [colour("yellow", "Yellow", "أصفر", "#e6b04c", "gamepad"), colour("gray", "Gray", "رمادي", "#6b7a90", "gamepad-ink")] }),
    mk(15, "powerbank", ["Power bank", "شاحن متنقل"], ["10,000 mAh, two ports", "١٠٬٠٠٠ مللي أمبير، منفذان"], 15, "accessories", "Tamrin", ["Fills most phones twice and charges two devices at the same time. Small enough for a pocket.", "يشحن معظم الهواتف مرتين ويشحن جهازين في الوقت نفسه. صغير بحجم الجيب."], loved),
    mk(6, "earbuds", ["Wireless earbuds", "سماعات أذن لاسلكية"], ["24 hours with the case", "٢٤ ساعة مع العلبة"], 25, "audio", "Orvik", ["They stay in place on a run and handle light rain. Six hours in the ear, and 24 with the charging case.", "تثبت أثناء الجري وتتحمل المطر الخفيف. ست ساعات في الأذن و٢٤ ساعة مع علبة الشحن."], { ...loved, colours: [colour("teal", "Teal", "أزرق مخضر", "#4f93a8", "earbuds"), colour("ink", "Dark gray", "رمادي داكن", "#3b4350", "earbuds-ink")] }),
    mk(13, "keyboard", ["Mechanical keyboard", "لوحة مفاتيح ميكانيكية"], ["Wireless or cable, quiet keys", "لاسلكية أو بكابل، أزرار هادئة"], 32, "gaming", "Tamrin", ["A small layout that leaves room for the mouse. Quiet keys, and it works by Bluetooth or cable.", "حجم صغير يترك مكانًا للماوس. أزرار هادئة، وتعمل بالبلوتوث أو بالكابل."]),
    mk(2, "phone-pro", ["Large-screen phone", "هاتف بشاشة كبيرة"], ["256 GB, 6.7 in screen", "٢٥٦ جيجا، شاشة ٦٫٧ بوصة"], 229, "phones", "Zellio", ["A large 6.7 inch screen, a sharper camera at night and half a battery in 25 minutes.", "شاشة كبيرة ٦٫٧ بوصة وكاميرا أوضح ليلًا ونصف البطارية في ٢٥ دقيقة."], { sale: 205 }),
    mk(4, "laptop-pro", ["16-inch laptop", "لابتوب ١٦ بوصة"], ["16 GB, 1 TB", "١٦ جيجا، ١ تيرا"], 629, "laptops", "Tamrin", ["A big 16 inch screen for design, spreadsheets and films, with room for all your files.", "شاشة كبيرة ١٦ بوصة للتصميم والجداول والأفلام، مع مساحة لكل ملفاتك."], isNew),
    mk(7, "speaker", ["Home speaker", "مكبر صوت منزلي"], ["Room-filling sound, Wi-Fi", "صوت يملأ الغرفة، واي فاي"], 45, "audio", "Orvik", ["Clear sound for a living room, over Wi-Fi or Bluetooth. Pair two for stereo.", "صوت واضح لغرفة الجلوس عبر الواي فاي أو البلوتوث. اربط اثنين لصوت أوسع."], { quantity: 3 }),
    mk(8, "speaker-mini", ["Mini speaker", "مكبر صوت صغير"], ["Water resistant, 10 hours", "مقاوم للماء، ١٠ ساعات"], 19, "audio", "Orvik", ["Fits in a bag, handles splashes and plays for 10 hours. For the kitchen, the balcony or a picnic.", "يناسب الحقيبة ويتحمل رذاذ الماء ويعمل ١٠ ساعات. للمطبخ أو الشرفة أو الرحلة."], isNew),
    mk(10, "watch-green", ["Fitness watch", "ساعة رياضية"], ["Steps and sport, 10 days", "خطوات ورياضة، ١٠ أيام"], 39, "watches", "Zellio", ["A light watch for walking, running and swimming, with ten days between charges.", "ساعة خفيفة للمشي والجري والسباحة، وعشرة أيام بين الشحنات."], { sale: 32 }),
    mk(12, "headset", ["Gaming headset", "سماعة ألعاب"], ["Clear mic, soft ear cups", "ميكروفون واضح ووسائد ناعمة"], 35, "gaming", "Orvik", ["Your team hears you clearly, and the soft cups stay comfortable through a long evening. Cable of 2 meters.", "يسمعك فريقك بوضوح، والوسائد الناعمة تبقى مريحة طوال السهرة. كابل بطول مترين."], { sale: 29 }),
    mk(14, "charger", ["Wireless charger", "شاحن لاسلكي"], ["15 W, works with most phones", "١٥ واط، لمعظم الهواتف"], 12, "accessories", "Tamrin", ["Put the phone down and it charges. Works through most cases; cable in the box.", "ضع الهاتف فيبدأ الشحن. يعمل مع معظم الأغطية، والكابل في العلبة."]),
  ];
}
