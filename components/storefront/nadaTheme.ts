import type { Lang } from "../content";
import type { Banner, Bi, HeroBg, SectionConfig, StorefrontConfig, Tile } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { nadaLink } from "./nadaPages";
import type { StoreProduct } from "./useStoreData";

/* "Nada" (ندى, dew): a bright bath and body store. White page, black words and black or white pill buttons, light grey product
   cards, and soft lilac, pink, lime, yellow and sky bands between them (BANDS). It follows the order of a public beauty demo,
   looked at on 23 Dec 2026 for its kinds of sections, colors and shapes (Purevea, in the Shopify theme store): product tabs
   first, three stories, a big picture beside the kinds, three tall banners, offers, reviews, picks beside a picture,
   questions, and a black footer with the newsletter in it. Code, words, pictures, products and names are not from the demo.
   Written only with what the store designer offers. Everything of this theme is in this file, nadaPages.ts and
   public/demo/nada: a fix for it never touches the designer, the default design or another theme.

   Its pictures are real photos, graded to the theme's colors (public/demo/nada/SOURCES.md: each with its author and licence).
   A merchant gets only `free-*` ones: CC0 photos of flowers, sky, sea and sand, with no product in them, and words that fit any
   store. The others are for the sample store only (some have a licence that does not allow handing them on). With `samples` the
   products, reviews and words of a made-up store are filled in (previews). No word promises a result for skin or lips. */

const bi = (en: string, ar: string): Bi => ({ en, ar });

export const NADA_INK = "#000000";
/** The soft bands between the white sections (a saved design holds a fade as its colors only, with no percentages) */
export const BANDS = {
  lilac: "#dcc9ff",
  pink: "#ffd2f9",
  sky: "#dcf3ff",
  lemon: "#f9f3bb",
  mist: "#f2f2f2",
  dawn: "linear-gradient(141deg, #fbfecb, #ffd1d7)",
  /* the same soft fade over three blocks in a row, each going on where the one above it ends */
  dawn1: "linear-gradient(180deg, #ffffff, #fff7ec)",
  dawn2: "linear-gradient(180deg, #fff7ec, #ffeee6)",
  dawn3: "linear-gradient(180deg, #ffeee6, #ffffff)",
  day: "linear-gradient(323deg, #fff5c3, #bbdcff)",
  dusk: "linear-gradient(307deg, #eae3ff, #eae3ff, #ffd1d7, #ffd1d7)",
} as const;
const LIME = "#cee497";
const WHITE = "#ffffff";

/** The kinds of the sample store */
const KINDS = { bath: bi("Bath bombs", "كرات الاستحمام"), soap: bi("Soap", "صابون"), lips: bi("Lip care", "العناية بالشفاه"), sets: bi("Sets", "مجموعات") };

export function nadaConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const NONE = bi("", "");
  const photo = (f: string) => `/demo/nada/${f}.jpg`;
  /* a link to one kind of the sample store (the preview builds the sample again when its language changes) */
  const kind = (k: keyof typeof KINDS) => `cat:${KINDS[k][lang]}`;

  c.theme = { ...c.theme, primary: NADA_INK, background: WHITE, text: NADA_INK, titleColor: "", radius: "md", font: "instrument", headingFont: "work", accent: NADA_INK, titleStyle: "bold", titleAlign: "start", hairlines: false, spacing: "normal", buttonShape: "round", saleColor: LIME, sectionTitleSize: 32, reveal: true, titleWeight: "medium", fx: ["nada", "wordPics", "cartTable", "pillTabs", "zoom", "flush", "phoneMenu", "ownInk", "plainOffers", "cartInk", "evenWords", "pillForms", "photoApart", "cartFoot"] };
  c.texture = { pattern: "none", watermark: NONE };
  /* see-through over the cover, white once the shopper scrolls */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: true };
  c.nav = {
    style: "links",
    place: "start",
    links: [
      { ...bi("Shop", "تسوّق"), to: "products", menu: { kind: "categories", pictures: true, counts: true } },
      { ...bi("Offers", "العروض"), to: "offers" },
      ...(S
        ? [{ ...bi("Journal", "المدونة"), to: nadaLink("journal") }, { ...bi("About", "من نحن"), to: nadaLink("about") }, { ...bi("Contact", "تواصل معنا"), to: nadaLink("contact") }]
        : [{ ...bi("Questions", "الأسئلة"), to: "questions" }, { ...bi("Contact", "تواصل معنا"), to: "footer" }]),
    ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameSize: 32, nameFont: "work" };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); a store without the offer does not show that line */
  const say = (text: Bi, link = "products") => ({ text, link, color: BANDS.lilac, textColor: NADA_INK });
  c.announcement = {
    show: true,
    motion: "ticker",
    speed: "slow",
    seconds: 6,
    messages: [say(S ? bi("EVERY INGREDIENT IS LISTED", "كل المكوّنات مكتوبة") : bi("WELCOME", "أهلًا بك")), say(bi(`FREE DELIVERY ON ORDERS OVER ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`)), say(S ? bi("GIFT WRAP IF YOU ASK", "تغليف هدايا إن طلبت") : bi("HAVE A LOOK AROUND", "تجوّل في المتجر"))],
  };
  /* light grey cards: the kind, the name, the price. Under the mouse the second picture shows, with a white button on it */
  c.cards = { ...c.cards, style: "flat", image: "portrait", info: "stack", add: "hover", showName: true, showCategory: true, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showColours: false, hoverImage: true, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "open" };
  c.productPage = { style: "classic", buyNow: true, few: 5 };
  c.theme.buttonColor = WHITE;
  c.categoryPage = { ...c.categoryPage, titleSize: 40, titleAlign: "center", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: NADA_INK, text: WHITE, showLogo: true, showLinks: true, showContact: true, showSocial: true, backToTop: true };
  c.footer.about = S ? bi("Bath bombs, soap and lip balm, with every ingredient listed.", "كرات استحمام وصابون ومرطّب شفاه، وكل المكوّنات مكتوبة.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `nada-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    { id: "nada-quick", kind: "custom", visible: true, title: bi("Quick links", "روابط سريعة"), links: [link("quick-all", bi("All products", "كل المنتجات"), "products"), link("quick-offers", bi("Offers", "العروض"), "offers"), link("quick-picks", bi("Our picks", "اختياراتنا"), "picks")] },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    { id: "nada-company", kind: "custom", visible: true, title: bi("The store", "المتجر"), links: [link("company-about", bi("About us", "من نحن"), nadaLink("about")), link("company-contact", bi("Contact us", "تواصل معنا"), nadaLink("contact")), link("company-journal", bi("Journal", "المدونة"), nadaLink("journal")), link("company-stores", bi("Visit the shop", "زورونا"), nadaLink("stores"))] },
    {
      id: "nada-care",
      kind: "custom",
      visible: true,
      title: bi("Customer care", "خدمة العملاء"),
      links: [link("care-delivery", bi("Shipping and delivery", "الشحن والتوصيل"), nadaLink("delivery")), link("care-returns", bi("Exchanges and returns", "الاستبدال والإرجاع"), nadaLink("returns")), link("care-faq", bi("Questions", "الأسئلة الشائعة"), nadaLink("faq")), link("care-ingredients", bi("Ingredients guide", "دليل المكوّنات"), nadaLink("ingredients")), link("care-terms", bi("Terms of sale", "شروط البيع"), nadaLink("terms"))],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  const shop = bi("Shop now", "تسوّق الآن");

  /* three bright covers, the words low at the start and a white button. A merchant's keep both lower corners clear, so the words
     sit well in either language; the sample's are mirrored with the language, the things always across from the words */
  const slide = (f: string, words: Partial<HeroBg> = {}): HeroBg => ({ kind: "image", color: "", image: photo(f), pos: { x: 0, y: 0, zoom: 1 }, ...words });
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      box: { height: 820 },
      textPos: "bottom-start",
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("Run the bath,\nstay a while", "املأ الحوض\nوخذ وقتك") : bi("Good things,\nall in one place", "أشياء جميلة\nفي مكان واحد"),
      subtitle: NONE,
      button: shop,
      link: "products",
      sizes: { title: 48 },
      backgrounds: [
        slide(S ? `cover-sky-${lang}` : "free-sky"),
        slide(S ? `cover-hands-${lang}` : "free-lilac", { title: S ? bi("Drop one in,\nwatch it turn", "أسقط واحدة\nوراقبها تدور") : bi("Something new\nto look at", "جديد\nيستحق النظر"), button: S ? bi("Shop bath bombs", "تسوّق كرات الاستحمام") : shop, link: S ? kind("bath") : "products" }),
        slide(S ? `cover-pink-${lang}` : "free-pink", { title: S ? bi("A little pink\nfor your lips", "لمسة وردية\nلشفتيك") : bi("Picked\nwith care", "اختيار\nبعناية"), button: S ? bi("Shop lip care", "تسوّق للشفاه") : shop, link: S ? kind("lips") : "products" }),
      ],
      autoplay: true,
      seconds: 5,
      showCards: false,
    },
  };

  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: {
      title: S ? bi("Loved this week", "الأكثر حبًّا هذا الأسبوع") : bi("Our products", "منتجاتنا"),
      columns: 4,
      phoneColumns: 2,
      arrange: "slide",
      edge: true,
      showFilters: false,
      limit: 8,
      ...(S
        ? {
            source: "picked" as const,
            productIds: [-1, -5, -2, -4, -3],
            tabName: bi("Best sellers", "الأكثر مبيعًا"),
            tabs: [{ key: "nada-new", label: bi("New in", "وصل حديثًا"), source: "picked" as const, productIds: [-8, -6, -7, -9] }],
          }
        : {}),
    },
  };

  const lines: SectionConfig = { id: "lines", type: "text", visible: true, settings: { title: S ? bi("Soft colors in the water, clear words on the label", "ألوان هادئة في الماء وكلمات واضحة على العبوة") : bi("A few good things, chosen well", "أشياء قليلة جميلة، مختارة بعناية"), body: NONE, align: "center", tint: false, width: "full", sizes: { title: 40 } } };
  const above = (id: string, title: Bi): SectionConfig => ({ id, type: "text", visible: true, settings: { title, body: NONE, align: "center", tint: false, width: "full", sizes: { title: 40 } } });

  /* three stories on a very soft peach fade: a white card with a picture, a title, a line and a black button */
  const beside = (id: string, bg: string, image: string, title: Bi, body: Bi, button: Bi, to: string): SectionConfig => ({ id, type: "text", visible: true, ...(bg ? { bg } : {}), settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: "start", button, link: to, sizes: { title: 24 } } });
  const stories: SectionConfig[] = S
    ? [
        beside("story-1", BANDS.dawn1, "story-soap", bi("A bar for the sink, a bar for the shower", "صابونة للمغسلة وأخرى للاستحمام"), bi("Three colors, one easy shape to hold.", "ثلاثة ألوان وشكل واحد مريح في اليد."), bi("Shop soap", "تسوّق الصابون"), kind("soap")),
        beside("story-2", BANDS.dawn2, "story-bath", bi("Keep them by the bath", "ضعها قرب الحوض"), bi("They look good in a bowl until you need one.", "شكلها جميل في وعاء إلى أن تحتاج واحدة."), bi("Shop sets", "تسوّق المجموعات"), kind("sets")),
        beside("story-3", BANDS.dawn3, "story-evening", bi("One for a slow evening", "واحدة لمساء هادئ"), bi("Warm water first, then the bath bomb.", "الماء الدافئ أولًا ثم كرة الاستحمام."), bi("Shop bath bombs", "تسوّق كرات الاستحمام"), kind("bath")),
      ]
    : [
        beside("story-1", BANDS.dawn1, "free-peonies", bi("What just came in", "ما وصل حديثًا"), bi("The newest things in the store, all together.", "أحدث ما في المتجر في مكان واحد."), shop, "products"),
        beside("story-2", BANDS.dawn2, "free-dune", bi("Something for a gift", "شيء للهدية"), bi("Not sure what to pick? Ask us and we will help.", "محتار ماذا تختار؟ اسألنا ونساعدك."), shop, "products"),
        beside("story-3", BANDS.dawn3, "free-sea", bi("Something for every day", "شيء لكل يوم"), bi("Small things you will reach for often.", "أشياء صغيرة ستستعملها كثيرًا."), shop, "products"),
      ];

  const words = (id: string, items: Bi[], background: string, size: number): SectionConfig => ({ id, type: "ribbon", visible: true, settings: { items, background, color: NADA_INK, motion: "move", speed: "slow", size } });
  const kindWords = words("kind-words", S ? [KINDS.bath, KINDS.soap, KINDS.lips, KINDS.sets] : [bi("Welcome", "أهلًا بك"), bi("Take your time", "خذ وقتك"), bi("Ask us anything", "اسألنا عن أي شيء")], WHITE, 20);

  /* a big picture beside the kinds. On his store the block waits for his own categories and pictures */
  const type = (k: keyof typeof KINDS, f: string): Tile => ({ image: photo(f), label: KINDS[k], link: kind(k) });
  const kinds: SectionConfig = {
    id: "kinds",
    type: "tiles",
    visible: true,
    bg: BANDS.day,
    settings: {
      title: bi("Find what suits you", "اعثر على ما يناسبك"),
      auto: true,
      columns: 6,
      style: "classic",
      nameLook: "label",
      items: S ? [{ image: photo("soap-plate"), label: bi("Everything on the shelf", "كل ما على الرف"), button: shop, link: "products", big: true }, type("bath", "bomb-green"), type("lips", "lip-balm"), type("soap", "soap-white"), type("sets", "bomb-three-side"), { image: photo("soap-three"), label: bi("Gifts", "هدايا"), link: kind("sets") }, { image: photo("soap-orange"), label: bi("Our picks", "اختياراتنا"), link: "picks" }, { image: photo("soap-yellow"), label: bi("New in", "وصل حديثًا"), link: "products" }, { image: photo("bomb-yellow"), label: bi("Offers", "العروض"), link: "offers" }] : [],
    },
  };

  /* three tall banners: the small line, the title and a white button at the bottom of the picture */
  const banner = (f: string, eyebrow: Bi, title: Bi, to: string, button: Bi = shop): Banner => ({ image: photo(f), variant: "photo", panel: "none", position: "bottom-start", buttonStyle: "filled", accent: WHITE, eyebrow, title, text: NONE, button, link: to, titleColor: WHITE, eyebrowColor: WHITE, textColor: WHITE, titleSize: 32 });
  const banners: SectionConfig = {
    id: "banners",
    type: "banners",
    visible: true,
    settings: {
      height: "normal",
      items: S
        ? [banner("banner-lips", bi("Every day", "لكل يوم"), bi("Pink lip balm", "مرطّب شفاه وردي"), kind("lips")), banner("banner-soap", bi("By the sink", "قرب المغسلة"), bi("Bars that last", "صابون يدوم"), kind("soap")), banner("banner-gift", bi("For a gift", "للهدايا"), bi("Three in a set", "ثلاث في مجموعة"), kind("sets"))]
        : [banner("free-roses", bi("New", "جديد"), bi("Just arrived", "وصل حديثًا"), "products"), banner("free-tulips", bi("Every day", "لكل يوم"), bi("Simple and good", "بسيط وجميل"), "products"), banner("free-leaves", bi("Our picks", "اختياراتنا"), bi("Good for gifts", "مناسبة للهدايا"), "products")],
    },
  };

  const bannersTitle = above("banners-title", S ? bi("Pick your color of the day", "اختر لون يومك") : bi("New here?", "أول مرة هنا؟"));
  const perksTitle = above("perks-title", S ? bi("What you can count on", "ما يمكنك الاعتماد عليه") : bi("Shopping here is easy", "التسوّق هنا سهل"));

  const offers: SectionConfig = { id: "offers", type: "discounts", visible: true, settings: { title: bi("Good prices, for a while", "أسعار جميلة لفترة"), count: 8, columns: 4, phoneColumns: 2, arrange: "slide" } };
  const offerWords = words("offer-words", S ? [bi("LAST PIECES", "آخر القطع"), bi("GOOD PRICES", "أسعار جميلة"), bi("WHILE THEY LAST", "حتى نفاد الكمية")] : [bi("HAVE A LOOK", "ألقِ نظرة"), bi("PICK A FAVORITE", "اختر ما يعجبك"), bi("ASK US", "اسألنا")], BANDS.pink, 15);
  /* the light blue box: three pictures (one picture file, on the band's own blue), a title and a black button */
  const sale = beside("sale", BANDS.sky, S ? "sale-photos" : "free-three", S ? bi("Bath things for less", "أغراض الاستحمام بأسعار أقل") : bi("All of it, in one look", "كل شيء في نظرة واحدة"), NONE, S ? bi("See the offers", "شاهد العروض") : shop, S ? "offers" : "products");

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    bg: BANDS.dusk,
    titleLook: { align: "center", size: 40, ...(S ? { eyebrow: bi("After the first week", "بعد الأسبوع الأول") } : {}) },
    settings: S
      ? {
          title: bi("Said by customers", "قالوا عنا"),
          source: "typed",
          items: [
            { name: L("Rana K.", "رنا ك."), text: L("The blue one turned the water pale blue and left no ring in the tub.", "الزرقاء لوّنت الماء بأزرق فاتح ولم تترك أثرًا في الحوض."), stars: 5 },
            { name: L("Dina A.", "دينا ع."), text: L("The lip balm is thin, not sticky, and the pink hardly shows.", "مرطّب الشفاه خفيف ولا يلتصق، ولونه الوردي بالكاد يظهر."), stars: 5 },
            { name: L("Sami H.", "سامي ح."), text: L("Bought the three soaps as a gift. Well wrapped, though it came a day late.", "اشتريت الصابونات الثلاث هدية. التغليف مرتب، لكنها تأخرت يومًا."), stars: 4 },
          ],
        }
      : { title: bi("What customers say", "ماذا يقول العملاء"), source: "ratings", items: [] },
  };

  /* a few picks beside a big picture. His own are his to choose (none: only the designer shows the block) */
  const picks: SectionConfig = { id: "picks", type: "collection", visible: true, settings: { title: bi("Picked by hand", "اختيارات بأيدينا"), productIds: S ? [-6, -7, -8, -9] : [], count: 8, columns: 2, phoneColumns: 2, arrange: "slide", link: "products", photo: photo(S ? "picks" : "free-flower"), photoTitle: S ? bi("Good soap, simply made", "صابون جيد وبسيط") : bi("Our favorites", "المفضّل لدينا"), photoButton: shop, photoLink: S ? kind("soap") : "products" } };

  const quote: SectionConfig = { id: "quote", type: "text", visible: true, bg: BANDS.lemon, settings: { title: S ? bi("“I only meant to stay ten minutes.”", "«كنت أنوي البقاء عشر دقائق فقط.»") : bi("Take your time and look around", "خذ وقتك وتجوّل في المتجر"), body: S ? bi("Rana, about the blue bath bomb", "رنا، عن كرة الاستحمام الزرقاء") : bi("A question? We are one message away.", "لديك سؤال؟ راسلنا ونرد عليك."), align: "center", tint: false, width: "full", sizes: { title: 32 } } };

  const community: SectionConfig = {
    id: "community",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("A quiet evening, three steps", "مساء هادئ في ثلاث خطوات") : bi("Good to have you here", "سعداء بوجودك هنا"),
      body: S ? bi("Run the bath warm, not hot.\nDrop one in and wait for the color.\nStay until the water cools.", "املأ الحوض بماء دافئ لا حار.\nأسقط واحدة وانتظر اللون.\nابقَ حتى يبرد الماء.") : bi("If you cannot find something, ask us and we will help you look.", "إن لم تجد ما تبحث عنه فاسألنا ونساعدك في إيجاده."),
      align: "start",
      tint: false,
      image: photo(S ? "evening" : "free-vase"),
      imageSide: "end",
      button: S ? bi("Shop bath bombs", "تسوّق كرات الاستحمام") : shop,
      link: S ? kind("bath") : "products",
      sizes: { title: 40 },
    },
  };

  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    settings: {
      align: "start",
      border: "none",
      cardBg: "#e9ddff",
      items: [
        { icon: "shield", title: S ? bi("Every ingredient listed", "كل المكوّنات مكتوبة") : bi("Secure payment", "دفع آمن"), desc: S ? bi("On the page and on the pack", "في الصفحة وعلى العبوة") : bi("Choose what suits you", "اختر ما يناسبك") },
        { icon: "chat", title: S ? bi("Help choosing", "نساعدك في الاختيار") : bi("Here to help", "جاهزون للمساعدة"), desc: S ? bi("Send a message, we answer", "أرسل رسالة ونرد عليك") : bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
        { icon: "gift", title: bi("Wrapped with care", "تغليف بعناية"), desc: S ? bi("With a card, if it is a gift", "مع بطاقة إن كان هدية") : bi("Every order, every time", "كل طلب، في كل مرة") },
        S ? { icon: "clock", title: bi("Open six days a week", "نفتح ستة أيام في الأسبوع"), desc: bi("From 10:00 to 20:00", "من 10:00 حتى 20:00") } : { icon: "truck", title: bi("Fast delivery", "توصيل سريع"), desc: bi("To your door", "حتى باب بيتك") },
      ],
    },
  };

  /* the sets of the sample store; a merchant fills this block with his own (none: only the designer shows it) */
  const sets: SectionConfig = {
    id: "sets",
    type: "tiles",
    visible: true,
    bg: BANDS.dawn,
    settings: {
      title: bi("Shop by mood", "تسوّق حسب مزاجك"),
      columns: 4,
      style: "journal",
      items: S
        ? [
            { image: photo("mood-bath"), label: bi("A slow bath", "حمّام هادئ"), text: bi("A candle, a towel, warm water", "شمعة ومنشفة وماء دافئ"), button: shop, link: kind("bath") },
            { image: photo("mood-sink"), label: bi("By the sink", "قرب المغسلة"), text: KINDS.soap, link: kind("soap") },
            { image: photo("mood-gift"), label: bi("For a gift", "للهدايا"), text: KINDS.sets, link: kind("sets") },
            { image: photo("mood-lips"), label: bi("In your bag", "في حقيبتك"), text: KINDS.lips, link: kind("lips") },
          ]
        : [],
    },
  };
  const setWords = words("set-words", S ? [bi("SHOP BY MOOD", "حسب مزاجك"), bi("GIFTS", "هدايا"), bi("EVERY DAY", "كل يوم")] : [bi("THANK YOU FOR STOPPING BY", "شكرًا لزيارتك"), bi("COME BACK SOON", "ننتظرك مرة أخرى")], BANDS.pink, 15);

  /* the answers are his to write: without samples a row with no answer is not shown to customers */
  const questions: SectionConfig = {
    id: "questions",
    type: "faq",
    visible: true,
    bg: BANDS.mist,
    settings: {
      title: bi("Ask us anything", "اسألنا عن أي شيء"),
      firstOpen: true,
      items: [
        { q: bi("How long does delivery take?", "كم يستغرق التوصيل؟"), a: S ? bi("One working day in Amman, and 2 to 3 in the other cities.", "يوم عمل واحد في عمّان، ومن يومين إلى ثلاثة في باقي المدن.") : NONE },
        { q: bi("How do I choose?", "كيف أختار؟"), a: S ? bi("Tell us the colors and scents you like, or start with a set of three.", "أخبرنا بالألوان والروائح التي تحبها، أو ابدأ بمجموعة من ثلاث.") : NONE },
        { q: bi("Can I return it?", "هل يمكنني إرجاعه؟"), a: S ? bi("Yes, within 14 days if it is still sealed.", "نعم، خلال ١٤ يومًا إذا كان ما زال مغلقًا.") : NONE },
        { q: bi("How can I pay?", "كيف أدفع؟"), a: S ? bi("You see the ways to pay at checkout, before you confirm.", "تظهر لك طرق الدفع عند إتمام الطلب قبل التأكيد.") : NONE },
      ],
    },
  };

  /* the way into the info pages: only the sample has them */
  const read: SectionConfig = {
    id: "read",
    type: "tiles",
    visible: true,
    settings: {
      title: bi("Our story, shop and journal", "قصتنا ومتجرنا ومدونتنا"),
      columns: 4,
      style: "classic",
      nameLook: "under",
      items: S ? [{ image: photo("read-story"), label: bi("Why our shelf is short", "لماذا رفّنا قصير"), text: bi("Our story", "قصتنا"), link: nadaLink("about") }, { image: photo("read-journal"), label: bi("How to use a bath bomb", "كيف تستعمل كرة الاستحمام"), text: bi("Journal", "المدونة"), link: nadaLink("article") }, { image: photo("in-bomb-green"), label: bi("Come and smell the soaps", "تعال واشتمّ الصابون"), text: bi("Visit the shop", "زورونا"), link: nadaLink("stores") }, { image: photo("read-ingredients"), label: bi("What is in the bar", "ماذا في الصابونة"), text: bi("Ingredients guide", "دليل المكوّنات"), link: nadaLink("ingredients") }] : [],
    },
  };

  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: { title: bi("New things and good prices, by email", "الجديد والأسعار الجميلة على بريدك"), accentWord: NONE, text: NONE, button: bi("Subscribe", "اشتراك"), placeholder: bi("Your email", "بريدك الإلكتروني"), thanks: bi("Thank you, you are on the list.", "شكرًا، أضفناك إلى القائمة."), background: "", accent: WHITE, buttonColor: WHITE, inFooter: true },
  };

  /* the promises come before the evening picture (after it in the demo): the block has no room of its own under it, so a band would touch it */
  c.sections = [hero, products, lines, ...stories, kindWords, kinds, bannersTitle, banners, offers, offerWords, sale, reviews, picks, quote, perksTitle, perks, community, setWords, sets, questions, read, newsletter];
  return c;
}

/** The made-up products a Nada preview is shown with (pictures in public/demo/nada). They carry no brand. */
export function nadaProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const pic = (f: string) => `/demo/nada/${f}.jpg`;
  /* each product has two photos: alone on the light tile, and in use (shown while the mouse is over its card) */
  const mk = (n: number, photo: string, scene: string, k: keyof typeof KINDS, name: [string, string], price: number, about: [string, string], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(...name),
    category: KINDS[k][lang],
    price,
    sale: null,
    featured: true,
    quantity: 24,
    hue: 270,
    image: pic(photo),
    images: [pic(photo), pic(scene)],
    description: L(...about),
    ...extra,
  });
  const NEW = L("New", "جديد");
  return [
    mk(1, "bomb-blue", "in-bomb-blue", "bath", ["Blue and white bath bomb", "كرة استحمام زرقاء وبيضاء"], 4.5, ["Drop it into a warm bath and it fizzes for a few minutes, turning the water a pale blue. One bath each. 120 g.", "أسقطها في حوض ماء دافئ فتفور لدقائق ويصير الماء أزرق فاتحًا. تكفي لحمّام واحد. ١٢٠ غ."]),
    mk(2, "bomb-green", "in-bomb-green", "bath", ["Peach and green bath bomb", "كرة استحمام خوخية وخضراء"], 4.5, ["Two colors that meet in the water. Rinse the tub after you use it. One bath each. 120 g.", "لونان يلتقيان في الماء. اشطف الحوض بعد الاستعمال. تكفي لحمّام واحد. ١٢٠ غ."], { sale: 3.5 }),
    mk(3, "bomb-yellow", "in-bomb-yellow", "bath", ["Yellow and white bath bomb", "كرة استحمام صفراء وبيضاء"], 4.5, ["The softest color of the three. Keep it dry until you need it. One bath each. 120 g.", "ألطف الألوان الثلاثة. احفظها جافة إلى أن تحتاجها. تكفي لحمّام واحد. ١٢٠ غ."], { sale: 3.5, quantity: 4 }),
    mk(4, "bomb-three", "bomb-three-side", "sets", ["Three bath bombs", "ثلاث كرات استحمام"], 12, ["The blue, the green and the yellow together, for three baths or one gift. 3 × 120 g.", "الزرقاء والخضراء والصفراء معًا، لثلاثة حمّامات أو لهدية واحدة. ٣ × ١٢٠ غ."], { sale: 10 }),
    mk(5, "lip-balm", "in-lip-balm", "lips", ["Pink lip balm", "مرطّب شفاه وردي"], 5, ["A thin pink balm in a small white jar. Take a little on your fingertip. 10 g.", "بلسم وردي خفيف في عبوة بيضاء صغيرة. خذ القليل على طرف إصبعك. ١٠ غ."], { sale: 4 }),
    mk(6, "soap-orange", "in-soap-orange", "soap", ["Orange soap bar", "صابونة برتقالية"], 4, ["A deep orange bar with round edges, easy to hold when wet. Let it dry between uses. 130 g.", "صابونة برتقالية غامقة بحواف مدوّرة، سهلة الإمساك وهي مبللة. دعها تجف بين كل استعمال وآخر. ١٣٠ غ."]),
    mk(7, "soap-white", "in-soap-white", "soap", ["White soap bar with green flecks", "صابونة بيضاء بنقاط خضراء"], 4, ["A white bar with small green flecks all through it. Let it dry between uses. 130 g.", "صابونة بيضاء تتوزع فيها نقاط خضراء صغيرة. دعها تجف بين كل استعمال وآخر. ١٣٠ غ."]),
    mk(8, "soap-yellow", "in-soap-yellow", "soap", ["Yellow soap bar", "صابونة صفراء"], 4, ["A bright yellow bar for the sink or the shower. Let it dry between uses. 130 g.", "صابونة صفراء زاهية للمغسلة أو للاستحمام. دعها تجف بين كل استعمال وآخر. ١٣٠ غ."], { badge: NEW }),
    mk(9, "soap-three", "in-soap-three", "sets", ["Three soap bars", "ثلاث صابونات"], 11, ["The orange, the white and the yellow together. 3 × 130 g.", "البرتقالية والبيضاء والصفراء معًا. ٣ × ١٣٠ غ."], { badge: NEW }),
  ];
}
