import type { Lang } from "../content";
import type { Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig } from "./config";
import type { StoreProduct } from "./useStoreData";
import { raqmiLink } from "./raqmiPages";

/* "Raqmi" (رقمي, digital): a store for digital cards and top-ups. A white page under an almost black header with a white row
   of links; wide pictures of the card kinds first, then a dark cover lit by light tubes, sliding rows of small cards six in a
   row, tall posters, a wide band, big centred words, questions in bars, sand boxes, a navy box of numbers and a rounded footer.
   Everything of this theme is in this file, raqmiPages.ts and public/demo/raqmi: a fix for it never touches the designer, the
   default design or another theme.

   Its pictures are our own drawings of plain cards (public/demo/raqmi/SOURCES.md): no real company, game or app. With `samples`
   the products, the kinds, the numbers, the reviews and the words of a made-up card store are filled in, and its links open its
   sample pages (ThemeInfo opensPages). Without them three pictures of blank cards come along for him to replace, no words name a
   product or promise anything, and every link leads to a part of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/* a sold theme's own colours: the merchant can change each of them in the store designer */
export const RAQMI_GREEN = "#083b23";
/** The second colour of the add buttons */
const BRONZE = "#8a6542";
/** The boxes on the dark page */
const COCOA = "#3f2823";
const SAND = "#ead8b1";
/** The header and the footer, and the words of the footer */
const COAL = "#321b06";
const STRAW = "#d5cea3";
const INK = "#231f1e";
const SALE = "#d92323";
/** The kinds of the sample store */
const KINDS = {
  game: bi("Game credit", "رصيد الألعاب"),
  gift: bi("Gift cards", "بطاقات الهدايا"),
  sub: bi("Subscriptions", "اشتراكات"),
  phone: bi("Phone credit", "رصيد الجوال"),
  data: bi("Internet data", "باقات الإنترنت"),
  app: bi("App credit", "رصيد التطبيقات"),
  soft: bi("Software", "برامج"),
  learn: bi("Learning", "تعليم"),
};
type Kind = keyof typeof KINDS;

/** The sample store shows a newer picture of these (<name>-new.jpg); a merchant's store starts with our own drawing, as pictures made by AI are for the preview only */
export const NEW_PHOTOS = new Set(["cover"]);

export function raqmiConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/raqmi/${S && NEW_PHOTOS.has(f) ? `${f}-new` : f}.jpg`;

  c.theme = { ...c.theme, primary: RAQMI_GREEN, background: "#ffffff", text: INK, titleColor: INK, radius: "md", font: "vazir", headingFont: "vazir", accent: BRONZE, titleStyle: "bold", titleAlign: "start", hairlines: false, spacing: "normal", buttonShape: "slight", reveal: true, fx: ["buyPair", "zoom", "ownInk", "bottomBar", "evenCards", "evenWords", "noViewAll", "photoApart", "twoLineNames", "raqmi", "cartPick", "cartCards"], sectionTitleSize: 18, buttonColor: SAND, saleColor: SALE };
  c.texture = { pattern: "none", watermark: NONE };
  /* almost black: the menu button, the search and the account at the start, the name in the middle, the basket at the end. The
     sample store is written in both languages, so it has the language button; on a merchant's store the button follows his own
     store language */
  c.header = { ...c.header, showMenu: true, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, background: COAL, text: "#ffffff" };
  /* a row of links under the name, on a phone too */
  c.nav = {
    style: "button",
    searchLook: "icon",
    links: S
      ? [
          { ...bi("All cards", "كل البطاقات"), to: "products" },
          { ...bi("How to use a card", "طريقة الاستخدام"), to: raqmiLink("use") },
          { ...bi("Journal", "المدونة"), to: raqmiLink("journal") },
        ]
      : [
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Categories", "الأقسام"), to: "shelves" },
          { ...bi("Contact us", "تواصل معنا"), to: "footer" },
        ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameSize: 30 };
  if (S)
    c.drawer = {
      items: [
        { kind: "categories", visible: true },
        { kind: "links", visible: true },
        { kind: "custom", visible: true, title: bi("More", "المزيد") },
        { kind: "pages", visible: false },
      ],
      custom: [
        { id: "raqmi-menu-about", label: bi("About us", "من نحن"), link: raqmiLink("about"), visible: true },
        { id: "raqmi-menu-faq", label: bi("Questions", "الأسئلة الشائعة"), link: raqmiLink("faq"), visible: true },
        { id: "raqmi-menu-contact", label: bi("Contact us", "تواصل معنا"), link: raqmiLink("contact"), visible: true },
      ],
    };
  /* a link to one of the sample kinds (the preview builds the sample again when its language changes) */
  const kind = (k: Kind) => `cat:${lang === "ar" ? KINDS[k].ar : KINDS[k].en}`;
  c.announcement = {
    show: true,
    motion: "ticker",
    speed: "normal",
    seconds: 6,
    messages: S
      ? [
          { text: bi("New game credit has arrived", "وصل رصيد ألعاب جديد"), link: kind("game"), color: "#121212", textColor: "#ffffff" },
          { text: bi("A gift they choose themselves", "هدية يختارونها بأنفسهم"), link: kind("gift"), color: "#121212", textColor: "#ffffff" },
        ]
      : [{ text: bi("Welcome to our store", "أهلًا بك في متجرنا"), link: "products", color: "#121212", textColor: "#ffffff" }],
  };
  /* small white cards in a dark line: a square picture, the name and the price in the middle, the add button always there */
  c.cards = { ...c.cards, style: "outline", image: "square", info: "center", add: "wide", addColor: RAQMI_GREEN, showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: true, showAdd: true, showNotes: false, showShort: false, hoverImage: false, openPage: true, priceColor: RAQMI_GREEN };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 20, titleAlign: "start", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: COAL, text: STRAW, showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true, sizes: { title: 18, text: 15, name: 30 } };
  c.footer.about = S ? bi("Gift cards, game and phone credit, data and subscriptions.", "بطاقات هدايا ورصيد ألعاب وجوال وباقات واشتراكات.") : NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    { id: "contact", kind: "contact", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "raqmi-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Important links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store "Important links" is his own pages' column */
      links: [
        { id: "raqmi-links-all", label: bi("All products", "كل المنتجات"), link: "products", visible: true },
        { id: "raqmi-links-about", label: bi("About us", "من نحن"), link: raqmiLink("about"), visible: true },
        { id: "raqmi-links-journal", label: bi("Journal", "المدونة"), link: raqmiLink("journal"), visible: true },
        { id: "raqmi-links-contact", label: bi("Contact us", "تواصل معنا"), link: raqmiLink("contact"), visible: true },
      ],
    },
    {
      id: "raqmi-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "مساعدة"),
      links: [
        { id: "raqmi-help-use", label: bi("How to use a card", "طريقة الاستخدام"), link: raqmiLink("use"), visible: true },
        { id: "raqmi-help-code", label: bi("Receiving your code", "استلام الرمز"), link: raqmiLink("code"), visible: true },
        { id: "raqmi-help-returns", label: bi("Returns", "الاستبدال والاسترجاع"), link: raqmiLink("returns"), visible: true },
        { id: "raqmi-help-terms", label: bi("Terms and privacy", "الشروط والخصوصية"), link: raqmiLink("terms"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* ---- the kinds first, as wide pictures (sample only: a square product photo would lose its top and foot in them) ---- */
  const wide = (k: Kind) => ({ image: photo(`wide-${k}`), label: KINDS[k], link: kind(k) });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    settings: { title: NONE, columns: 4, style: "classic", nameLook: "under", items: [wide("game"), wide("gift"), wide("sub"), wide("phone"), wide("data"), wide("app"), wide("soft"), wide("learn")] },
  };
  /* ---- square pictures of the kinds. On his store the row fills with his own categories and their product photos ---- */
  const one = (f: string, k: Kind) => ({ image: photo(f), label: KINDS[k], link: kind(k) });
  const shelves: SectionConfig = {
    id: "shelves",
    type: "tiles",
    visible: true,
    settings: { auto: true, title: bi("Categories", "الأقسام"), columns: 4, style: "classic", nameLook: "under", items: S ? [one("game-2", "game"), one("gift-2", "gift"), one("data-2", "data"), one("app-2", "app")] : [] },
  };

  /* ---- the wide dark cover ---- */
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      textPos: "bottom-center",
      orbs: false,
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("Digital cards", "بطاقات رقمية") : bi("Discover what is new", "اكتشف الجديد"),
      subtitle: NONE,
      button: bi("Shop now", "تسوّق الآن"),
      link: "products",
      backgrounds: [{ kind: "image", color: "", image: photo("cover"), pos: { x: 0, y: 0, zoom: 1 } }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      colors: { title: "#ffffff", button: SAND },
      sizes: { title: 60, button: 16 },
    },
  };

  /* ---- sliding rows of small cards ---- */
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: { title: S ? bi("All cards", "كل البطاقات") : bi("Our products", "منتجاتنا"), columns: 6, phoneColumns: 2, arrange: "slide", showFilters: false, limit: 12 },
  };
  const row = (id: string, title: Bi, productIds: number[]): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, productIds, count: 12, columns: 6, phoneColumns: 2, arrange: "slide" } });

  /* ---- six tall posters (sample only: they show the sample kinds), then the wide band ---- */
  const poster = (k: Kind) => ({ image: photo(`tall-${k}`), label: KINDS[k], link: kind(k) });
  const posters: SectionConfig = { id: "posters", type: "tiles", visible: true, settings: { title: NONE, columns: 3, style: "classic", nameLook: "shade", items: [poster("game"), poster("gift"), poster("sub"), poster("data"), poster("app"), poster("soft")] } };
  const band: SectionConfig = {
    id: "band",
    type: "banners",
    visible: true,
    settings: {
      height: "tall",
      items: [{ image: photo("band"), title: S ? bi("Cards of the week", "بطاقات الأسبوع") : bi("Our picks for you", "اخترنا لك"), text: NONE, button: NONE, link: S ? "latest" : "products", variant: "photo", panel: "none", position: "bottom-start", titleColor: "#ffffff", titleSize: 36 }],
    },
  };

  /* ---- big centred words, with or without a sand button ---- */
  const say = (id: string, title: Bi, body: Bi, size: { title: number; body: number }, more: { button?: Bi; link?: string; color?: string } = {}): SectionConfig => ({
    id,
    type: "text",
    visible: true,
    settings: { title, body, align: "center", tint: false, sizes: { ...size, ...(more.button ? { button: 24 } : {}) }, ...(more.color ? { colors: { title: more.color, body: more.color } } : {}), ...(more.button ? { button: more.button, link: more.link } : {}) },
  });
  const words = say("words", S ? bi("One place for all your cards", "مكان واحد لكل بطاقاتك") : bi("Everything in one place", "كل شيء في مكان واحد"), S ? bi("Games, gifts, data and subscriptions", "ألعاب وهدايا وباقات واشتراكات") : bi("Have a look around the store", "ألقِ نظرة على المتجر"), { title: 36, body: 21 });
  const why = say("why", bi("Why shop with us?", "لماذا تختارنا؟"), bi("A few good reasons", "أسباب بسيطة"), { title: 20, body: 15 }, {});
  const note = say("note", bi("Before you open the code", "قبل أن تفتح الرمز"), bi("An opened card cannot be returned, so check its kind first", "البطاقة المفتوحة لا تُسترجع، فتأكد من نوعها أولًا"), { title: 36, body: 21 }, { button: bi("Return terms", "شروط الاسترجاع"), link: raqmiLink("returns") });
  const ask = say("ask", bi("Didn't find what you had in mind?", "لم تجد ما تبحث عنه؟"), S ? bi("Look through everything we have", "تصفّح كل ما لدينا") : bi("Look through all the products", "تصفّح كل المنتجات"), { title: 24, body: 14 }, { button: bi("All products", "كل المنتجات"), link: "products" });

  /* the questions: made-up answers only in the sample; on his store the block waits, unseen, for his own */
  const faq: SectionConfig = {
    id: "faq",
    type: "faq",
    visible: true,
    settings: {
      title: bi("Common questions", "الأسئلة الشائعة"),
      firstOpen: false,
      items: S
        ? [
            { q: bi("How do I get my card?", "كيف أستلم بطاقتي؟"), a: bi("We send the code to your email after the payment is confirmed. It also stays on your order's page.", "نرسل الرمز إلى بريدك بعد تأكيد الدفع، ويبقى أيضًا في صفحة طلبك.") },
            { q: bi("Do the cards expire?", "هل للبطاقات تاريخ انتهاء؟"), a: bi("Most don't. When one does, its date is written on its page.", "أغلبها لا. وإن كان لبطاقة تاريخ انتهاء فهو مكتوب في صفحتها.") },
            { q: bi("Can I give a card to someone else?", "هل يمكنني إهداء البطاقة؟"), a: bi("Yes. Forward the message, or write their email in the order's notes.", "نعم. أعد إرسال الرسالة، أو اكتب بريد الشخص في ملاحظات الطلب.") },
          ]
        : [],
    },
  };

  /* ---- three sand boxes ---- */
  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    settings: {
      align: "center",
      cardBg: COCOA,
      border: "none",
      items: S
        ? [
            { icon: "chat", title: bi("We answer every day", "نرد كل يوم"), desc: bi("Ask us about any card before you buy", "اسألنا عن أي بطاقة قبل الشراء") },
            { icon: "gift", title: bi("Easy to give", "سهلة الإهداء"), desc: bi("Forward the message as a gift", "أعد إرسال الرسالة كهدية") },
            { icon: "shield", title: bi("Clear terms", "شروط واضحة"), desc: bi("Written on every card's page", "مكتوبة في صفحة كل بطاقة") },
          ]
        : [
            { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
            { icon: "gift", title: bi("Easy to order", "طلب سهل"), desc: bi("In a few steps", "بخطوات قليلة") },
            { icon: "shield", title: bi("Your way to pay", "ادفع كما يناسبك"), desc: bi("Choose the way that suits you", "اختر الطريقة التي تناسبك") },
          ],
    },
  };

  /* ---- the navy box of numbers (sample only: they are the sample store's own) ---- */
  const numbers: SectionConfig = {
    id: "numbers",
    type: "text",
    visible: true,
    bg: COCOA,
    settings: {
      title: bi("The cards you need, in one store", "البطاقات التي تحتاجها في متجر واحد"),
      body: bi("Buy with peace of mind", "اشترِ وأنت مطمئن"),
      align: "center",
      tint: false,
      style: "statement",
      eyebrow: bi("Raqmi", "رقمي"),
      trust: [bi("18 cards", "١٨ بطاقة"), bi("8 kinds", "٨ أقسام"), bi("4 years in the market", "٤ سنوات في السوق"), bi("7 days a week", "٧ أيام في الأسبوع")],
      sizes: { title: 20, body: 15, eyebrow: 15 },
      colors: { title: "#ffffff", body: "#ffffff", eyebrow: "#ffffff" },
    },
  };

  /* ---- three square pictures (sample only) ---- */
  const square = (k: Kind) => ({ image: photo(`square-${k}`), label: NONE, link: kind(k) });
  const squares: SectionConfig = { id: "squares", type: "tiles", visible: true, settings: { title: NONE, columns: 3, style: "classic", items: [square("gift"), square("data"), square("phone")] } };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    settings: S
      ? {
          title: bi("What our customers say", "آراء العملاء"),
          source: "typed",
          items:
            lang === "ar"
              ? [
                  { name: "نور | عمّان", text: "اشتريت رصيد ألعاب لأخي وأضافه بنفسه من أول مرة. الخطوات مكتوبة بوضوح.", stars: 5 },
                  { name: "سامي | إربد", text: "سألت عن الفرق بين الباقتين وجاءني رد واضح قبل أن أشتري.", stars: 5 },
                  { name: "هبة | الزرقاء", text: "بطاقة الهدية حلّت لي مشكلة عيد الميلاد. أتمنى لو كانت هناك قيم أكثر.", stars: 4 },
                  { name: "عمر | السلط", text: "أخطأت في كتابة الرمز فساعدوني حتى اشتغل.", stars: 5 },
                ]
              : [
                  { name: "Nour | Amman", text: "I bought game credit for my brother and he added it himself the first time. The steps are clearly written.", stars: 5 },
                  { name: "Sami | Irbid", text: "I asked about the difference between the two data packs and got a clear answer before I paid.", stars: 5 },
                  { name: "Hiba | Zarqa", text: "The gift card solved a birthday for me. I wish there were more amounts.", stars: 4 },
                  { name: "Omar | Salt", text: "I typed the code wrong and they helped me until it worked.", stars: 5 },
                ],
        }
      : { title: bi("What our customers say", "آراء العملاء"), source: "ratings", items: [] },
  };

  const latest = row("latest", bi("New cards", "أحدث البطاقات"), [-15, -9, -12, -17, -3, -6, -11, -14]);
  const longer = row("longer", bi("Subscriptions and licenses", "اشتراكات وتراخيص"), [-11, -12, -15, -16]);

  /* ---- a picture with its own words beside a sliding row. On his store the row holds the products he pinned, and waits until
     he pins some ---- */
  const beside: SectionConfig = {
    id: "beside",
    type: "collection",
    visible: true,
    settings: {
      title: NONE,
      ...(S ? {} : { source: "pinned" as const }),
      productIds: S ? [-2, -5, -8, -10, -13, -18] : [],
      count: 6,
      columns: 3,
      phoneColumns: 2,
      arrange: "slide",
      photo: photo("split"),
      photoTitle: S ? bi("A gift in one message", "هدية في رسالة واحدة") : bi("Picked for you", "مختارة لك"),
      photoText: S ? bi("Choose the amount, write a line, and forward it.", "اختر القيمة، واكتب سطرًا، ثم أرسلها.") : NONE,
      photoButton: bi("Shop now", "تسوّق الآن"),
      photoLink: "products",
    },
  };

  c.sections = S ? [types, shelves, hero, products, posters, band, words, faq, why, perks, numbers, note, squares, ask, reviews, latest, longer, beside] : [shelves, hero, products, band, words, faq, why, perks, ask, reviews, beside];
  return c;
}

/** The made-up cards a Raqmi preview is shown with (pictures in public/demo/raqmi): plain cards of no real company */
export function raqmiProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  const mk = (n: number, file: string, k: Kind, price: number, name: Bi, short: Bi, about: Bi, extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(name),
    category: L(KINDS[k]),
    price,
    sale: null,
    featured: true,
    quantity: 40,
    notes: L(short),
    description: L(about),
    image: `/demo/raqmi/${file}.jpg`,
    images: [`/demo/raqmi/${file}.jpg`, `/demo/raqmi/${file}-near.jpg`],
    ...extra,
  });
  const tag = (en: string, ar: string) => ({ badge: L(bi(en, ar)) });
  const gift = bi("Opens a balance to spend on anything in the store. Forward the message to give it to someone.", "تفتح رصيدًا يُصرف على أي شيء في المتجر. أعد إرسال الرسالة لتهديها.");
  const game = bi("Points for a player's account. Copy the code, open the game's store and paste it there.", "نقاط لحساب اللاعب. انسخ الرمز وافتح متجر اللعبة والصقه هناك.");
  const phone = bi("Credit for a prepaid line. Dial the top-up number, then enter the code.", "رصيد لخط مدفوع مسبقًا. اطلب رقم الشحن ثم أدخل الرمز.");
  const data = bi("Data for a prepaid line, counted from the moment you add it.", "بيانات لخط مدفوع مسبقًا، تُحسب من لحظة إضافتها.");
  const sub = bi("Works for one account. It does not renew by itself.", "يعمل لحساب واحد ولا يتجدد تلقائيًا.");
  const app = bi("Balance for apps, books and films on one account.", "رصيد للتطبيقات والكتب والأفلام في حساب واحد.");
  const soft = bi("A license key and the steps to add it. The program is installed from its own site.", "مفتاح ترخيص مع خطوات إضافته. يُثبَّت البرنامج من موقعه.");
  const learn = bi("Balance for recorded courses. Choose the course after you add the code.", "رصيد للدورات المسجلة. اختر الدورة بعد إضافة الرمز.");
  return [
    mk(1, "gift-1", "gift", 10, bi("Gift card, 10 JOD", "بطاقة هدية ١٠ د.أ"), bi("A small thank you", "شكر بسيط"), gift),
    mk(2, "gift-2", "gift", 25, bi("Gift card, 25 JOD", "بطاقة هدية ٢٥ د.أ"), bi("The amount most people choose", "القيمة الأكثر اختيارًا"), gift, tag("Popular", "الأكثر طلبًا")),
    mk(3, "gift-3", "gift", 50, bi("Gift card, 50 JOD", "بطاقة هدية ٥٠ د.أ"), bi("For big occasions", "للمناسبات الكبيرة"), gift),
    mk(4, "game-1", "game", 4, bi("Game credit, 500 points", "رصيد ألعاب ٥٠٠ نقطة"), bi("A light top-up", "شحن خفيف"), game),
    mk(5, "game-2", "game", 9, bi("Game credit, 1200 points", "رصيد ألعاب ١٢٠٠ نقطة"), bi("Enough for a season", "يكفي موسمًا كاملًا"), game, { sale: 7.5 }),
    mk(6, "game-3", "game", 20, bi("Game credit, 3000 points", "رصيد ألعاب ٣٠٠٠ نقطة"), bi("The best value per point", "أفضل قيمة للنقطة"), game, tag("New", "جديد")),
    mk(7, "phone-1", "phone", 5, bi("Phone credit, 5 JOD", "رصيد جوال ٥ د.أ"), bi("Prepaid lines", "للخطوط المدفوعة مسبقًا"), phone),
    mk(8, "phone-2", "phone", 10, bi("Phone credit, 10 JOD", "رصيد جوال ١٠ د.أ"), bi("Prepaid lines", "للخطوط المدفوعة مسبقًا"), phone),
    mk(9, "data-1", "data", 6, bi("Internet data, 10 GB", "باقة إنترنت ١٠ غيغابايت"), bi("Valid for 30 days", "صالحة ٣٠ يومًا"), data),
    mk(10, "data-2", "data", 18, bi("Internet data, 50 GB", "باقة إنترنت ٥٠ غيغابايت"), bi("Valid for 30 days", "صالحة ٣٠ يومًا"), data, { sale: 15 }),
    mk(11, "sub-1", "sub", 12, bi("Subscription, 3 months", "اشتراك ٣ أشهر"), bi("One account", "حساب واحد"), sub),
    mk(12, "sub-2", "sub", 39, bi("Subscription, 12 months", "اشتراك ١٢ شهرًا"), bi("One account, a whole year", "حساب واحد لسنة كاملة"), sub, tag("New", "جديد")),
    mk(13, "app-1", "app", 10, bi("App credit, 10 JOD", "رصيد تطبيقات ١٠ د.أ"), bi("Apps, books and films", "تطبيقات وكتب وأفلام"), app),
    mk(14, "app-2", "app", 25, bi("App credit, 25 JOD", "رصيد تطبيقات ٢٥ د.أ"), bi("Apps, books and films", "تطبيقات وكتب وأفلام"), app),
    mk(15, "soft-1", "soft", 28, bi("Software license, 1 device", "ترخيص برنامج لجهاز واحد"), bi("Valid for one year", "صالح لسنة واحدة"), soft, { sale: 22 }),
    mk(16, "soft-2", "soft", 55, bi("Software license, 3 devices", "ترخيص برنامج لثلاثة أجهزة"), bi("Valid for one year", "صالح لسنة واحدة"), soft),
    mk(17, "learn-1", "learn", 15, bi("Learning card, 15 JOD", "بطاقة تعليم ١٥ د.أ"), bi("One short course", "دورة قصيرة واحدة"), learn),
    mk(18, "learn-2", "learn", 30, bi("Learning card, 30 JOD", "بطاقة تعليم ٣٠ د.أ"), bi("Two courses", "دورتان"), learn, tag("New", "جديد")),
  ];
}
