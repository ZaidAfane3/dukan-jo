import type { Lang } from "../content";
import type { Banner, Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { raneenLink } from "./raneenPages";
import type { StoreProduct } from "./useStoreData";

/* "Raneen" (رنين, a ringing): a phone accessories shop (cases, cables, a charger, earphones, speakers). A black header with a wide search bar and the menu under it, the
   product types on white cards first, a cover with two smaller panels, then best sellers, a flash sale strip, the
   collections beside a big picture, wide pictures, new arrivals, colored panels, brands, reviews and the reasons to buy. Black and white, light grey
   behind every product, round black buttons, white ones on pictures, red sale prices, and calm panels in clay, teal, olive,
   amber and blue.
   Its order and its look follow the kind of big gadget shop customers know (studied on 23 Dec 2026); the code, the words, the
   pictures and the names are our own. Written only with what the store designer offers. Everything of this theme is in this
   file, raneenPages.ts and public/demo/raneen: a fix for it never touches the designer, the default design or another theme.

   Its pictures are real photos, cut out onto the theme's light grey and its colored panels; who took each one, and its licence,
   is in public/demo/raneen/SOURCES.md. A merchant gets only the free-* ones (cloth, sea and pencils: CC0, no product in them),
   as his store may sell anything; the real-* ones stay in the sample. With `samples` the products, reviews and words of a
   made-up shop are filled in (previews). Every button leads to a part of the home page or a page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });

export const RANEEN_INK = "#000000";
export const RANEEN_RED = "#cb321e";
/* the small icons beside the promises */
export const RANEEN_BLUE = "#1f5bd0";
const WHITE = "#ffffff";
/* the band behind the types, the cover and the reasons */
const GREY = "#efefef";
const AMBER = "#ffc573";
const CLAY = "#a5502f";
/* the picture of this band has the same blue behind it, so the two read as one */
const BLUE = "#5a8db3";
/** The product types of the sample shop */
const TYPES = {
  cases: bi("Cases", "أغطية"),
  cables: bi("Cables", "أسلاك"),
  chargers: bi("Chargers", "شواحن"),
  earphones: bi("Earphones", "سماعات"),
  speakers: bi("Speakers", "مكبّرات صوت"),
};

/** The invented brands of the sample shop */
const BRANDS = { tirin: bi("Tirin", "تيرين"), kavro: bi("Kavro", "كافرو"), wasla: bi("Wasla", "وصلة"), dandan: bi("Dandan", "دندن") };

export function raneenConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const NONE = bi("", "");
  const photo = (f: string) => `/demo/raneen/${f}.jpg`;
  /* a link to one of the sample types (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${L(t.en, t.ar)}`;
  const SHOP = bi("Shop now", "تسوّق الآن");

  c.theme = { ...c.theme, primary: RANEEN_INK, background: WHITE, text: RANEEN_INK, titleColor: "", radius: "md", font: "archivo", headingFont: "archivo", accent: RANEEN_BLUE, titleStyle: "bold", titleAlign: "start", hairlines: false, spacing: "normal", buttonShape: "round", saleColor: RANEEN_RED, sectionTitleSize: 32, reveal: true, fx: ["raneen", "wordPics", "tileCount", "flush", "phoneMenu", "zoom", "ownInk", "evenWords", "pillForms", "roundAdd", "cartFoot", "cartFree", "cartNoteFold", "cartYours"] };
  c.texture = { pattern: "none", watermark: NONE };
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, background: RANEEN_INK, text: WHITE };
  /* the name, the wide search bar and the icons in one row, the menu in a row of its own under them (a phone gets the menu button); the first link opens the
     store's own categories with their pictures */
  c.nav = {
    style: "button",
    cartTotal: false,
    searchLook: "bar",
    searchSize: "large",
    searchPlace: "middle",
    suggest: true,
    links: [
      { ...bi("Shop by category", "تسوّق حسب القسم"), to: "products", menu: { kind: "categories", pictures: true, counts: true } },
      ...(S ? [{ ...bi("New arrivals", "وصل حديثًا"), to: "new" }] : []),
      { ...bi("Best sellers", "الأكثر مبيعًا"), to: "best" },
      { ...bi("Deals", "العروض"), to: "deals" },
      ...(S
        ? [{ ...TYPES.cases, to: type(TYPES.cases) }, { ...TYPES.speakers, to: type(TYPES.speakers) }, { ...bi("Contact", "تواصل معنا"), to: raneenLink("contact") }]
        : [{ ...bi("Contact", "تواصل معنا"), to: "footer" }]),
    ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "start", nameSize: 30, nameColor: WHITE };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); without the offer that message is not shown */
  const line = (lead: Bi, text: Bi, link: string) => ({ lead, text, link, color: RANEEN_INK, textColor: WHITE });
  c.announcement = {
    show: true,
    motion: "fade",
    seconds: 5,
    messages: [
      line(bi("New", "جديد"), S ? bi("Three flower cases just came in", "وصلت ثلاثة أغطية بالورود") : bi("See what just came in", "شاهد ما وصل الآن"), S ? "new" : "products"),
      line(NONE, bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), "products"),
    ],
    links: S ? [{ text: bi("Help", "المساعدة"), link: raneenLink("faq") }, { text: bi("Delivery", "التوصيل"), link: raneenLink("delivery") }, { text: bi("Contact", "تواصل معنا"), link: raneenLink("contact") }] : [{ text: bi("Contact", "تواصل معنا"), link: "footer" }],
    social: true,
  };
  /* the product on light grey, its name, price and color dots; under the mouse its second picture shows and a white button
     slides up */
  c.cards = { ...c.cards, style: "flat", image: "square", info: "stack", add: "hover", addColor: WHITE, showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showBrand: false, showColours: true, hoverImage: true, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "open" };
  c.productPage = { style: "classic", buyNow: true, few: 5 };
  c.categoryPage = { ...c.categoryPage, titleSize: 40, titleAlign: "center", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: RANEEN_INK, text: WHITE, showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true };
  c.footer.about = S ? bi("Cases, cables and small speakers for the phone you already have.", "أغطية وأسلاك ومكبّرات صوت صغيرة للهاتف الذي معك.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `raneen-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "raneen-store",
      kind: "custom",
      visible: true,
      title: bi("The store", "المتجر"),
      links: [link("store-about", bi("About us", "من نحن"), raneenLink("about")), link("store-contact", bi("Contact us", "تواصل معنا"), raneenLink("contact")), link("store-faq", bi("Questions", "الأسئلة الشائعة"), raneenLink("faq")), ...(S ? [link("store-guide", bi("Which cable fits?", "أي سلك يناسبك؟"), raneenLink("guide"))] : []), link("store-terms", bi("Terms of sale", "شروط البيع"), raneenLink("terms"))],
    },
    {
      id: "raneen-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "مساعدة"),
      links: [link("help-delivery", bi("Delivery", "التوصيل"), raneenLink("delivery")), link("help-returns", bi("Exchanges and returns", "الاستبدال والإرجاع"), raneenLink("returns")), link("help-warranty", bi("Warranty", "الضمان"), raneenLink("warranty"))],
    },
    {
      id: "raneen-shop",
      kind: "custom",
      visible: true,
      title: bi("Shop", "تسوّق"),
      links: [link("shop-all", bi("All products", "كل المنتجات"), "products"), ...(S ? [link("shop-new", bi("New arrivals", "وصل حديثًا"), "new")] : []), link("shop-best", bi("Best sellers", "الأكثر مبيعًا"), "best"), link("shop-deals", bi("Deals", "العروض"), "deals")],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* the product types, first thing on the page: white cards on a grey band, the name at the bottom of each */
  const tile = (f: string, label: Bi, to: string) => ({ image: photo(f), label, link: to });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    bg: GREY,
    settings: {
      title: NONE,
      columns: S ? 6 : 4,
      style: "classic",
      nameLook: "label",
      items: S
        ? [...(Object.keys(TYPES) as (keyof typeof TYPES)[]).map((k) => tile(`real-type-${k}`, TYPES[k], type(TYPES[k]))), tile("real-type-deals", bi("Deals", "العروض"), "deals")]
        : [tile("free-card-1", bi("Everything", "كل المنتجات"), "products"), tile("free-card-2", bi("Best sellers", "الأكثر مبيعًا"), "best"), tile("free-card-3", bi("Just in", "وصل الآن"), "products"), tile("free-card-4", bi("Contact us", "تواصل معنا"), "footer")],
    },
  };

  /* the things stand in the middle of the picture, so the words are clear of them on either side (Arabic and English) */
  const at = { x: 0, y: 0, zoom: 1 };
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    bg: GREY,
    settings: {
      layout: "banner",
      box: { height: 508 },
      textPos: "center",
      shade: false,
      orbs: false,
      eyebrow: bi("New in store", "جديد في المتجر"),
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("Dress\nit up", "غطاء\nيشبهك") : bi("Good things\njust came in", "أشياء جميلة\nوصلت الآن"),
      subtitle: S ? bi("Flowers, color and glitter,\nfor the phone in your hand.", "ورد وألوان ولمعة،\nللهاتف الذي في يدك.") : bi("Find what you need,\nin a few steps.", "تجد ما تحتاجه\nبخطوات قليلة."),
      button: S ? bi("Shop cases", "تسوّق الأغطية") : SHOP,
      link: S ? type(TYPES.cases) : "products",
      backgrounds: [{ kind: "image", color: "", image: photo(S ? "real-cover" : "free-cover"), pos: at }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      sizes: { title: 56, subtitle: 15, button: 15, eyebrow: 15 },
      colors: { button: RANEEN_INK },
    },
  };
  const panel = (f: string, title: Bi, text: Bi, to: string): Banner => ({ image: photo(f), variant: "photo", panel: "none", position: "bottom-start", title, text, button: SHOP, link: to, titleColor: WHITE, textColor: WHITE, titleSize: 24, textSize: 15 });
  const sides: SectionConfig = {
    id: "sides",
    type: "banners",
    visible: true,
    bg: GREY,
    settings: {
      height: "normal",
      items: S
        ? [panel("real-side-teal", bi("Charge any phone", "شاحن لأي هاتف"), bi("9.50 JOD this week", "9.50 د.أ هذا الأسبوع"), type(TYPES.chargers)), panel("real-side-olive", bi("Dress your phone", "غيّر شكل هاتفك"), bi("Nine cases from 7.50 JOD", "9 أغطية من 7.50 د.أ"), type(TYPES.cases))]
        : [panel("free-teal", bi("Just arrived", "وصل الآن"), bi("Take a look at our latest products.", "ألقِ نظرة على أحدث منتجاتنا."), "products"), panel("free-olive", bi("Everyone's favorites", "المفضلة لدى الجميع"), bi("Not sure? Start with these.", "محتار؟ ابدأ من هنا."), "best")],
    },
  };
  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    bg: GREY,
    settings: {
      align: "start",
      border: "none",
      items: [
        { icon: "truck", title: S ? bi("Fast delivery", "توصيل سريع") : bi("Delivery", "التوصيل"), desc: S ? bi("Order before 14:00, it leaves today", "اطلب قبل 14:00 ويخرج اليوم") : bi("To your door", "حتى باب بيتك") },
        { icon: "returns", title: bi("Easy exchange", "استبدال سهل"), desc: S ? bi("14 days in the sealed box", "14 يومًا في العلبة المغلقة") : bi("Ask us how", "اسألنا كيف") },
        { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
        { icon: "shield", title: bi("Secure payment", "دفع آمن"), desc: bi("Choose what suits you", "اختر ما يناسبك") },
      ],
    },
  };

  const words: SectionConfig = {
    id: "words",
    type: "text",
    visible: true,
    settings: { style: "statement", eyebrow: NONE, title: S ? bi("A fresh case. A cable that lasts. Music in the shower.", "غطاء جديد. سلك يدوم طويلًا. وموسيقى حتى في الحمّام.") : bi("Picked with care. Easy to order. Happy to help.", "مختارة بعناية وسهلة الطلب ونحن هنا لنساعدك."), body: NONE, align: "center", tint: false, button: NONE, link: "", trust: [], sizes: { title: 40 } },
  };

  /* his picks (none: only the designer shows the block) */
  const row = (id: string, title: Bi, productIds: number[], source?: "pinned"): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, productIds, ...(source ? { source } : {}), count: 10, columns: 5, phoneColumns: 2, arrange: "slide", link: "products" } });
  const best = row("best", bi("Best sellers", "الأكثر مبيعًا"), S ? [-15, -3, -14, -1, -11, -8, -13] : [], S ? undefined : "pinned");

  const flash: SectionConfig = {
    id: "flash",
    type: "ribbon",
    visible: true,
    settings: { items: S ? [bi("Flash sale now on", "عرض سريع الآن"), bi("Up to 25% off", "خصم حتى 25%"), bi("While stock lasts", "حتى نفاد الكمية")] : [bi("Just in", "وصل الآن"), bi("Best sellers", "الأكثر مبيعًا"), bi("All products", "كل المنتجات")], background: AMBER, color: RANEEN_INK, motion: "still", size: 24 },
  };

  /* the collections as big words, a few products of the open one under them and its big picture beside them. On his store: his
     own categories, each with the photo of one of its products, until he puts pictures of his own */
  const group = (f: string, t: Bi, text: Bi) => ({ ...tile(f, t, type(t)), text, button: bi("Shop collection", "تسوّق المجموعة") });
  const collections: SectionConfig = {
    id: "collections",
    type: "tiles",
    visible: true,
    settings: {
      auto: true,
      title: bi("Collections", "المجموعات"),
      columns: 4,
      style: "showcase",
      items: S
        ? [
            group("real-case-flowers-blue", TYPES.cases, bi("Flowers, paint and glitter, with a soft edge that is easy to hold.", "ورد وألوان ولمعة، بحافة مرنة يسهل الإمساك بها.")),
            group("real-mini-yellow", TYPES.speakers, bi("Small enough for your keys, loud enough for the kitchen.", "صغيرة تعلّقها مع مفاتيحك، وصوتها يملأ المطبخ.")),
            group("real-cable-gold-b", TYPES.cables, bi("Woven sleeves and metal ends, made to be bent every day.", "غلاف منسوج وأطراف معدنية، تتحمّل الثني كل يوم.")),
          ]
        : [],
    },
  };

  /* every product, where "View all" and the menu lead */
  const products: SectionConfig = { id: "products", type: "products", visible: true, settings: { title: bi("All products", "كل المنتجات"), columns: 5, phoneColumns: 2, arrange: "rows", showFilters: !S, limit: 10 } };

  const slides: SectionConfig = {
    id: "slides",
    type: "slides",
    visible: true,
    settings: {
      autoplay: true,
      seconds: 6,
      ratio: "standard",
      slides: S
        ? [
            { key: "case", image: photo("real-slide-cases"), link: type(TYPES.cases), pos: at, title: bi("A case for every mood", "غطاء لكل مزاج"), button: bi("Shop cases", "تسوّق الأغطية") },
            { key: "sound", image: photo("real-slide-speakers"), link: type(TYPES.speakers), pos: at, title: bi("Sound for the road", "صوت يرافقك في الطريق"), button: bi("Shop speakers", "تسوّق المكبّرات") },
          ]
        : [{ key: "one", image: photo("free-slide"), link: "products", pos: at, title: bi("Something to look at", "شيء يستحق النظر"), button: SHOP }],
    },
  };

  /* the types once more, half way down the page, as round pictures */
  const again: SectionConfig = {
    id: "again",
    type: "tiles",
    visible: true,
    settings: {
      auto: true,
      title: bi("Shop by category", "تسوّق حسب القسم"),
      columns: 6,
      style: "circles",
      items: S ? [tile("real-case-flowers-red", bi("Flower cases", "أغطية بالورود"), type(TYPES.cases)), tile("real-case-gold", bi("Glitter cases", "أغطية لامعة"), type(TYPES.cases)), tile("real-cable-gold", TYPES.cables, type(TYPES.cables)), tile("real-charger", TYPES.chargers, type(TYPES.chargers)), tile("real-earphones", TYPES.earphones, type(TYPES.earphones)), tile("real-mini-yellow", TYPES.speakers, type(TYPES.speakers))] : [],
    },
  };
  const fresh = row("new", bi("New arrivals", "وصل حديثًا"), S ? [-4, -2, -14, -9, -13, -6] : []);

  const beside = (id: string, f: string, side: "start" | "end", title: Bi, body: Bi, button: Bi, to: string, bg?: string): SectionConfig => ({ id, type: "text", visible: true, ...(bg ? { bg } : {}), settings: { title, body, align: "start", tint: false, image: photo(f), imageSide: side, sizes: { title: 40, body: 16 }, button, link: to } });
  const story = S
    ? beside("story", "real-story", "start", bi("We open every box first", "نفتح كل علبة أولًا"), bi("We try each case on a phone.\nWe charge with every cable.\nWhat we would not use ourselves goes back.", "نجرّب كل غطاء على هاتف.\nونشحن بكل سلك.\nوما لا نستعمله نحن نعيده."), bi("About us", "من نحن"), raneenLink("about"))
    : beside("story", "free-story", "start", bi("Get to know us", "تعرّف علينا"), bi("We choose what we sell with care, and we are here when you need us.", "نختار ما نبيعه بعناية، ونحن هنا متى احتجت إلينا."), SHOP, "products");
  const band = beside("band", "real-band", "end", bi("Dandan Splash", "دندن سبلاش"), bi("Press it on the bathroom tiles and sing. It answers calls too.", "ثبّته على بلاط الحمّام وغنِّ. ويرد على المكالمات أيضًا."), SHOP, type(TYPES.speakers), BLUE);

  const deals: SectionConfig = { id: "deals", type: "discounts", visible: true, settings: { title: S ? bi("Save up to 25%", "وفّر حتى 25%") : bi("Deals", "العروض"), count: 5, columns: 5, phoneColumns: 2, arrange: "slide" } };

  const match = beside("match", "real-cables", "end", bi("Which cable fits your phone?", "أي سلك يناسب هاتفك؟"), bi("Look at the hole at the bottom of your phone. We show you which plug goes in.", "انظر إلى المنفذ أسفل هاتفك، ونريك أي طرف يدخل فيه."), bi("Learn more", "اعرف أكثر"), raneenLink("guide"));

  const brands: SectionConfig = { id: "brands", type: "tiles", visible: true, settings: { title: bi("Our brands", "علاماتنا"), columns: 4, style: "logos", items: (["tirin", "kavro", "wasla", "dandan"] as const).map((b) => tile(`brand-${b}`, BRANDS[b], "products")) } };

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
            { name: L("Rana K.", "رنا ك."), text: L("I bought the red flowers and my sister took it the same day. Ordered another one.", "اشتريت غطاء الورد الأحمر فأخذته أختي في اليوم نفسه. طلبت واحدًا آخر."), stars: 5 },
            { name: L("Yazan A.", "يزن ع."), text: L("The small speaker is louder than it looks. The cable is short, so the phone sits right beside it.", "المكبّر الصغير صوته أعلى من حجمه. السلك قصير، فيبقى الهاتف بجانبه."), stars: 4 },
            { name: L("Dina M.", "دينا م."), text: L("They asked me for a picture of my phone and sent the cable that fits.", "طلبوا مني صورة لهاتفي وأرسلوا السلك المناسب."), stars: 5 },
          ],
        }
      : { title: bi("What customers say", "ماذا يقول العملاء"), source: "ratings", items: [] },
  };

  const chip = (label: Bi, to: string) => ({ key: label.en.toLowerCase().replace(/[^a-z]+/g, "-"), label, color: WHITE, link: to });
  const chips: SectionConfig = {
    id: "chips",
    type: "chips",
    visible: true,
    settings: { align: "center", tilt: false, size: "sm", items: [...(S ? [chip(bi("Deals", "العروض"), "deals"), ...Object.values(TYPES).map((t) => chip(t, type(t)))] : [chip(bi("Best sellers", "الأكثر مبيعًا"), "best"), chip(bi("All products", "كل المنتجات"), "products"), chip(bi("Contact us", "تواصل معنا"), "footer")])] },
  };

  const why: SectionConfig = {
    id: "why",
    type: "text",
    visible: true,
    bg: GREY,
    settings: { title: bi("Why shop with us", "لماذا تتسوّق معنا"), body: S ? bi("A small shop with a short shelf, and every thing on it tried.", "محل صغير ورفّه قصير، وكل ما عليه مجرَّب.") : bi("Clear prices, careful packing, and a reply when you write to us.", "أسعار واضحة وتغليف بعناية ورد حين تكتب لنا."), align: "start", tint: false, sizes: { title: 40, body: 16 }, button: bi("Contact us", "تواصل معنا"), link: S ? raneenLink("contact") : "footer" },
  };
  const reasons: SectionConfig = {
    id: "reasons",
    type: "perks",
    visible: true,
    bg: GREY,
    settings: {
      align: "center",
      border: "none",
      cardBg: WHITE,
      items: S
        ? [
            { icon: "gift", title: bi("Free gift wrap", "تغليف هدية مجاني"), desc: bi("Ask for it in the order note", "اطلبه في ملاحظة الطلب") },
            { icon: "chat", title: bi("Send us a picture", "أرسل لنا صورة"), desc: bi("We tell you what fits your phone", "ونخبرك بما يناسب هاتفك") },
            { icon: "clock", title: bi("Out the same day", "يخرج في اليوم نفسه"), desc: bi("Orders before 14:00", "الطلبات قبل 14:00") },
            { icon: "shield", title: bi("6 month warranty", "ضمان 6 أشهر"), desc: bi("On cables, chargers and sound", "على الأسلاك والشواحن والصوت") },
          ]
        : [
            { icon: "gift", title: bi("Picked with care", "مختارة بعناية"), desc: bi("Every product here", "كل منتج هنا") },
            { icon: "chat", title: bi("Ask us anything", "اسألنا عن أي شيء"), desc: bi("We are a message away", "نحن على بعد رسالة") },
            { icon: "clock", title: bi("Always open", "مفتوح دائمًا"), desc: bi("Order at any hour", "اطلب في أي ساعة") },
          ],
    },
  };

  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: {
      title: bi("Join the list", "انضم إلى القائمة"),
      accentWord: NONE,
      text: bi("Be first to know when something new lands or a price drops.", "كن أول من يعرف حين يصل جديد أو ينخفض سعر."),
      button: bi("Join now", "انضم الآن"),
      placeholder: bi("Your email", "بريدك الإلكتروني"),
      thanks: bi("You are on the list.", "أصبحت في القائمة."),
      background: CLAY,
      accent: WHITE,
      buttonColor: WHITE,
      inFooter: true,
    },
  };

  /* a short clay strip with a thing at each end and the words between them */
  const promo: SectionConfig = {
    id: "promo",
    type: "hero",
    visible: true,
    settings: { layout: "banner", box: { height: 242 }, textPos: "bottom-center", shade: false, orbs: false, eyebrow: NONE, title: S ? bi("Sound week: 21% off Dandan Splash", "أسبوع الصوت: خصم 21% على دندن سبلاش") : bi("Find your next favorite", "اعثر على مفضّلتك القادمة"), subtitle: NONE, button: SHOP, link: S ? type(TYPES.speakers) : "products", backgrounds: [{ kind: "image", color: "", image: photo(S ? "real-promo" : "free-promo"), pos: at }], autoplay: false, seconds: 6, showCards: false, sizes: { title: 28, button: 15 }, colors: { button: RANEEN_INK } },
  };

  c.sections = [types, hero, sides, perks, words, best, flash, collections, slides, again, products, deals, ...(S ? [fresh] : []), story, ...(S ? [band] : []), promo, ...(S ? [match, brands] : []), reviews, chips, why, reasons, newsletter];
  return c;
}

/** The made-up products a Raneen preview is shown with (pictures in public/demo/raneen). The brands are invented. */
export function raneenProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const pic = (f: string) => `/demo/raneen/${f}.jpg`;
  const brands = { tirin: L(BRANDS.tirin.en, BRANDS.tirin.ar), kavro: L(BRANDS.kavro.en, BRANDS.kavro.ar), wasla: L(BRANDS.wasla.en, BRANDS.wasla.ar), dandan: L(BRANDS.dandan.en, BRANDS.dandan.ar) };
  /* each has two pictures: the whole thing, and the same one seen closer or in use (shown while the mouse is over its card) */
  const mk = (n: number, photo: string, other: string, en: string, ar: string, price: number, cat: Bi, brand: string, description: string, extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(en, ar),
    category: L(cat.en, cat.ar),
    price,
    sale: null,
    featured: true,
    quantity: 20,
    hue: 16,
    brand,
    description,
    image: pic(photo),
    images: [pic(photo), pic(other)],
    ...extra,
  });
  const colour = (id: string, en: string, ar: string, hex: string, ...photos: string[]) => ({ id, en, ar, hex, quantity: 10, images: photos.map(pic) });
  /* a case: its picture and its print seen closer */
  const kase = (n: number, f: string, en: string, ar: string, price: number, brand: string, description: string, extra: Partial<StoreProduct> = {}) => mk(n, `real-case-${f}`, `real-case-${f}-b`, en, ar, price, TYPES.cases, brand, description, extra);
  return [
    kase(1, "ocean", "Ocean paint case", "غطاء ألوان البحر", 12, brands.tirin, L("Thick swirls of blue and green, printed so well you want to touch the paint. Soft clear edge. Fits 4.7 inch phones.", "دوّامات سميكة من الأزرق والأخضر، مطبوعة حتى تظنها ألوانًا حقيقية. حافة شفافة مرنة. يناسب الهواتف بحجم 4.7 إنش."), { badge: L("New", "جديد") }),
    kase(2, "leaves", "Garden leaves case", "غطاء أوراق الحديقة", 11, brands.tirin, L("Dark leaves and small berries on white. Fits 4.7 inch phones.", "أوراق داكنة وتوت صغير على أبيض. يناسب الهواتف بحجم 4.7 إنش.")),
    kase(3, "flowers-red", "Red garden case", "غطاء الحديقة الحمراء", 11, brands.tirin, L("The loud one: red, orange and yellow flowers from edge to edge. Fits 4.7 inch phones.", "الأكثر جرأة: ورود حمراء وبرتقالية وصفراء من الحافة إلى الحافة. يناسب الهواتف بحجم 4.7 إنش.")),
    kase(4, "flowers-blue", "Night flowers case", "غطاء ورود الليل", 11, brands.tirin, L("White flowers on deep blue. Fits 4.7 inch phones.", "ورود بيضاء على أزرق داكن. يناسب الهواتف بحجم 4.7 إنش.")),
    kase(5, "pink-check", "Pink triangles case", "غطاء المثلثات الوردية", 10, brands.tirin, L("Small triangles from pale pink to purple. Fits 4.7 inch phones.", "مثلثات صغيرة من الوردي الفاتح إلى البنفسجي. يناسب الهواتف بحجم 4.7 إنش."), { sale: 7.5 }),
    kase(6, "pink-paint", "Pink brush case", "غطاء الفرشاة الوردية", 12, brands.tirin, L("Broad strokes of bright pink on white. Fits 5.5 inch phones.", "ضربات فرشاة عريضة بوردي قوي على أبيض. يناسب الهواتف بحجم 5.5 إنش.")),
    kase(7, "dots", "Blue tiles case", "غطاء البلاط الأزرق", 10, brands.tirin, L("Little blue tiles scattered over white. The calm one. Fits 4.7 inch phones.", "قطع بلاط زرقاء صغيرة على أبيض. الأهدأ بينها. يناسب الهواتف بحجم 4.7 إنش.")),
    kase(8, "gold", "Gold glitter case", "غطاء ذهبي لامع", 14, brands.kavro, L("Fine gold glitter under a clear layer, so none of it ends up on your hands. Fits 4.7 inch phones.", "لمعة ذهبية ناعمة تحت طبقة شفافة، فلا تعلق بيديك. يناسب الهواتف بحجم 4.7 إنش."), { sale: 11 }),
    kase(9, "geometric", "Dusk glitter case", "غطاء لامع بلون الغروب", 14, brands.kavro, L("Plum glitter with silver lines. It changes color as you turn it. Fits 4.7 inch phones.", "لمعة بلون البرقوق مع خطوط فضية، ويتغيّر لونه حين تديره. يناسب الهواتف بحجم 4.7 إنش.")),
    mk(10, "real-cable-black", "real-cable-black-b", "Braided cable, small plug", "سلك مجدول بطرف صغير", 5.5, TYPES.cables, brands.wasla, L("For older phones, speakers and power banks with the small plug. 1 m, with a strap to keep it tidy.", "للهواتف الأقدم والمكبّرات والبطاريات ذات المنفذ الصغير. طوله متر، وله رباط يبقيه مرتبًا.")),
    mk(11, "real-cable-gold", "real-cable-gold-b", "Braided cable, flat plug", "سلك مجدول بطرف مسطّح", 7, TYPES.cables, brands.wasla, L("The thin flat plug goes in either way up. Woven sleeve, metal ends, 1 m.", "طرفه الرفيع المسطّح يدخل من الجهتين. غلاف منسوج وأطراف معدنية، وطوله متر."), {
      colours: [colour("gold", "Gold", "ذهبي", "#d9bf8c", "real-cable-gold", "real-cable-gold-b"), colour("white", "White", "أبيض", "#e6e8f2", "real-cable-white", "real-cable-white-b")],
    }),
    mk(12, "real-charger", "real-charger-b", "Wall charger", "شاحن حائط", 12, TYPES.chargers, brands.wasla, L("Small enough for a pocket, with a socket for any of our cables. Two round pins.", "صغير يدخل الجيب، وفيه منفذ لأي سلك من أسلاكنا. له دبوسان مستديران."), { sale: 9.5 }),
    mk(13, "real-earphones", "real-earphones-b", "Dandan Run earphones", "سماعات دندن رن", 24, TYPES.earphones, brands.dandan, L("Hooks that stay on your ears while you run. No wire to the phone, and the buttons are on the cord.", "خطّافات تثبت على أذنيك وأنت تركض. بلا سلك إلى الهاتف، والأزرار على الحبل.")),
    mk(14, "real-shower-pink", "real-shower-pair", "Dandan Splash speaker", "مكبّر دندن سبلاش", 19, TYPES.speakers, brands.dandan, L("For the shower: a strong cup holds it to the tiles. Water does not bother it, and big buttons work with wet hands.", "للحمّام: كأس لاصقة قوية تثبّته على البلاط. لا يضرّه الماء، وأزراره الكبيرة تعمل بيد مبللة."), {
      sale: 15,
      colours: [colour("pink", "Pink", "وردي", "#d94c86", "real-shower-pink", "real-shower-pair"), colour("blue", "Blue", "أزرق", "#5fb0f0", "real-shower-blue", "real-shower-pair")],
    }),
    mk(15, "real-mini-yellow", "real-mini-yellow-b", "Dandan Mini speaker", "مكبّر دندن ميني", 9, TYPES.speakers, brands.dandan, L("The size of a lemon. Its cord hides in the base, and the loop hangs from your keys.", "بحجم ليمونة. سلكه يختبئ في قاعدته، وحلقته تعلّق بالمفاتيح."), {
      quantity: 30,
      colours: [colour("yellow", "Yellow", "أصفر", "#f4d95a", "real-mini-yellow", "real-mini-yellow-b"), colour("orange", "Orange", "برتقالي", "#f5a552", "real-mini-orange", "real-mini-orange-b"), colour("green", "Green", "أخضر", "#22b24c", "real-mini-green")],
    }),
  ];
}
