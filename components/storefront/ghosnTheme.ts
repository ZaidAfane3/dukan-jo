import type { Lang } from "../content";
import type { Bi, HeroBg, SectionConfig, StorefrontConfig, Tile } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { categoryLink } from "./categoryLinks";
import { ghosnLink } from "./ghosnPages";
import type { StoreProduct } from "./useStoreData";

/* "Ghosn" (غصن, a branch): a natural oils, balms and skin care store. Olive green on white, light paper bands with a torn
   edge, a changing cover with one big product, four reasons with line icons, the categories in a leaf shape, white product
   cards, a picture beside a sliding row, one product in focus, pictures that open under the mouse, three short lists side by
   side, reviews, journal and questions. The kind of design follows a public demo store that the owner chose; the code, words
   and names are Bastah's own, the pictures are free photos (who took each one is in public/demo/ghosn/SOURCES.md).
   Everything of this theme is in this file, ghosnPages.ts and public/demo/ghosn: a fix for it never touches the designer, the
   default design or another theme.

   A merchant gets photos of plants only, all in the public domain (CC0), with no product in them. Some photos of the sample
   store may be shown but not given away, so they stay out of his design (the test checks it). With `samples` the products, reviews and words of a made-up store are filled in (previews).
   Every button leads to a part of the home page, a category of the made-up store or a page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });

export const GHOSN = { olive: "#505e23", ink: "#292929", tan: "#a08455", paper: "#f6f6f5", mist: "#f7f9f8", sale: "#b3372f" } as const;

/** The categories of the made-up store, in both languages */
export const GHOSN_KINDS = {
  oils: ["Face and hair oils", "زيوت الوجه والشعر"],
  balms: ["Balms", "البلسم"],
  masks: ["Masks and scrubs", "الأقنعة والمقشرات"],
  gifts: ["Gift sets", "أطقم الهدايا"],
} satisfies Record<string, [string, string]>;
type Kind = keyof typeof GHOSN_KINDS;

export function ghosnConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const NONE = bi("", "");
  /* a category of the made-up store, by its name in the page's language; his own store: all the products */
  const kind = (k: Kind) => (S ? categoryLink(L(...GHOSN_KINDS[k])) : "products");
  const photo = (f: string) => `/demo/ghosn/${f}.jpg`;

  c.theme = { ...c.theme, primary: GHOSN.olive, background: "#ffffff", text: GHOSN.ink, titleColor: "", radius: "md", font: "harmattan", headingFont: "harmattan", accent: GHOSN.tan, titleStyle: "bold", titleAlign: "start", hairlines: false, spacing: "airy", buttonShape: "round", buttonColor: GHOSN.olive, saleColor: GHOSN.sale, sectionTitleSize: 35, reveal: true, fx: ["buyPair", "leafTiles", "torn", "bareIcons", "accentCover", "bottomBar", "phoneMenu", "ownInk", "pillForms", "evenWords", "flush", "zoom", "shade", "twoLineNames", "photoApart", "ghosn", "cartTable"] };
  c.texture = { pattern: "none", watermark: NONE };
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, background: GHOSN.paper, text: GHOSN.olive };
  c.nav = {
    style: "links",
    searchLook: "icon",
    suggest: true,
    links: S
      ? [
          { ...bi("Home", "الرئيسية"), to: "cover" },
          { ...bi("Offers", "تخفيضات"), to: "focus" },
          { ...bi("Blog", "المدونة"), to: ghosnLink("journal") },
          { ...bi("Categories", "التصنيفات"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("Products", "المنتجات"), to: "products" },
        ]
      : [
          { ...bi("Home", "الرئيسية"), to: "cover" },
          { ...bi("Categories", "التصنيفات"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("Products", "المنتجات"), to: "products" },
          { ...bi("Questions", "الأسئلة"), to: "questions" },
          { ...bi("Contact", "تواصل معنا"), to: "footer" },
        ],
  };
  c.identity = { ...c.identity, showLogo: !S, align: "start", nameSize: 34, nameColor: GHOSN.olive };
  /* no bar over the header; the message waits, switched off, for a merchant who wants one */
  c.announcement = { show: false, motion: "fade", seconds: 5, messages: [{ text: bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), link: "products", color: GHOSN.olive, textColor: "#ffffff" }] };
  /* white cards, the words in the middle, the price in olive; under the mouse the product among its plants */
  c.cards = { ...c.cards, style: "shadow", image: "square", info: "center", add: "hover", addColor: GHOSN.olive, showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: false, showBrand: false, showColours: false, hoverImage: true, openPage: true, priceColor: GHOSN.olive };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true, few: 5 };
  c.categoryPage = { titleSize: 35, titleAlign: "center" };
  c.footer = { ...c.footer, style: "full", background: GHOSN.paper, text: GHOSN.ink, showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true, sizes: { title: 22, text: 17, name: 34 } };
  c.footer.about = S ? bi("Oils, balms and masks from plants we know, made a little at a time.", "زيوت وبلسم وأقنعة من نباتات نعرفها، نصنعها بكميات قليلة وبعناية.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `ghosn-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "ghosn-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Useful links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store the second name is his own pages' column */
      links: [
        link("links-about", bi("About us", "من نحن"), ghosnLink("about")),
        link("links-journal", bi("Blog", "المدونة"), ghosnLink("journal")),
        link("links-ingredients", bi("Our ingredients", "مكوناتنا"), ghosnLink("ingredients")),
        link("links-use", bi("How to use", "طريقة الاستعمال"), ghosnLink("use")),
      ],
    },
    {
      id: "ghosn-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "المساعدة"),
      links: [
        link("help-contact", bi("Contact us", "تواصل معنا"), ghosnLink("contact")),
        link("help-faq", bi("Questions", "الأسئلة الشائعة"), ghosnLink("faq")),
        link("help-delivery", bi("Delivery", "الشحن والتوصيل"), ghosnLink("delivery")),
        link("help-returns", bi("Returns and exchanges", "الاستبدال والإرجاع"), ghosnLink("returns")),
        link("help-terms", bi("Terms of sale", "الشروط والأحكام"), ghosnLink("terms")),
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* the cover: one big product on paper, its lower edge torn. The product stands away from the words, so the sample has a
     picture for each language and one for a phone; on his store it is paper and leaves, the same on both sides */
  const words = [
    { title: S ? bi("From the branch to your skin", "من الغصن إلى بشرتك") : bi("Welcome to our store", "أهلًا بك في متجرنا"), subtitle: S ? bi("Olive and bay laurel oils, pressed cold in small batches.", "زيت الزيتون وزيت الغار، معصوران على البارد بكميات قليلة.") : bi("Chosen with care, and ready to send to you.", "منتجات اخترناها بعناية، وجاهزة لتصل إليك."), button: bi("Shop now", "تسوّق الآن"), link: kind("oils") },
    { title: S ? bi("A soft balm for your skin", "بلسم ناعم يرطّب بشرتك") : bi("New in our store", "الجديد في متجرنا"), subtitle: S ? bi("Shea, olive oil and beeswax in a small tin.", "زبدة الشيا وزيت الزيتون وشمع العسل في علبة صغيرة.") : bi("Take a look at our latest products.", "تصفّح أحدث منتجاتنا."), button: bi("Shop now", "تسوّق الآن"), link: kind("balms") },
    { title: S ? bi("A calm evening for your skin", "مساء هادئ يريح بشرتك") : bi("Something nice from our store", "شيء جميل من متجرنا لمن تحب"), subtitle: S ? bi("A charcoal mask, ten minutes, and warm water.", "قناع الفحم وعشر دقائق وماء دافئ.") : bi("Need help choosing? Just ask us.", "تحتاج مساعدة في الاختيار؟ اسألنا."), button: bi("Shop now", "تسوّق الآن"), link: kind("masks") },
  ];
  const cover = (id: string, showOn: "phone" | "computer" | undefined, files: string[]): SectionConfig => ({
    id,
    type: "hero",
    visible: true,
    ...(showOn ? { showOn } : {}),
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "normal",
      box: { height: showOn === "phone" ? 910 : 690 },
      ...(showOn === "phone" ? { textPos: "bottom-center" as const } : {}),
      shade: false,
      orbs: false,
      title: words[0].title,
      accentWord: S ? bi("your skin", "بشرتك") : bi("store", "متجرنا"),
      subtitle: words[0].subtitle,
      button: words[0].button,
      link: words[0].link,
      backgrounds: files.map((f, i): HeroBg => ({ kind: "image", color: "", image: photo(f), pos: { x: 0, y: 0, zoom: 1 }, ...(i ? words[i] : {}) })),
      autoplay: true,
      seconds: 6,
      showCards: false,
      colors: { title: GHOSN.ink, subtitle: "#5c5c5c" },
      sizes: { title: 52, subtitle: 21, button: 18 },
    },
  });
  const side = L("en", "ar");
  const covers = S ? [cover("cover", "computer", [`cover-oils-${side}`, `cover-balms-${side}`, `cover-mask-${side}`]), cover("cover-phone", "phone", ["cover-oils-phone", "cover-balms-phone", "cover-mask-phone"])] : [cover("cover", undefined, ["cover-leaves", "cover-leaves-two", "cover-leaves"])];

  const icon = (f: string, title: Bi, desc: Bi) => ({ icon: "image" as const, image: `/demo/ghosn/icon-${f}.png`, title, desc });
  const why: SectionConfig = {
    id: "why",
    type: "perks",
    visible: true,
    settings: {
      align: "center",
      border: "none",
      items: S
        ? [
            icon("leaf", bi("From plants", "من النباتات"), bi("Oils, butters and salts whose names you know.", "زيوت وزبدة نباتية وأملاح تعرف أسماءها.")),
            icon("heart", bi("No made perfume", "بدون عطور صناعية"), bi("The smell comes from the plant itself, soft and light.", "الرائحة من النبات نفسه، هادئة وخفيفة.")),
            icon("label", bi("Nothing hidden", "كل المكونات مكتوبة"), bi("The full list is on the page of every product.", "القائمة كاملة في صفحة كل منتج.")),
            icon("batch", bi("Small batches", "كميات قليلة"), bi("Made a little at a time, with the date on it.", "نصنع القليل في كل مرة ونكتب التاريخ عليه.")),
          ]
        : [
            { icon: "truck", title: bi("Delivery", "التوصيل"), desc: bi("To your door", "حتى باب بيتك") },
            { icon: "shield", title: bi("Chosen with care", "نختار بعناية"), desc: bi("We look at every product", "نهتم بكل منتج") },
            { icon: "gift", title: bi("Good for a gift", "تصلح هدية"), desc: bi("For the people you love", "لمن تحب") },
            { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
          ],
    },
  };

  /* the categories in a leaf shape. His own are in the menu and get their own pictures; the sample adds two pictures that open all its products */
  const leaf = (f: string, label: Bi, to: string): Tile => ({ image: photo(f), label, link: to });
  const categories: SectionConfig = {
    id: "categories",
    type: "tiles",
    visible: true,
    titleLook: { align: "center", eyebrow: bi("Our categories", "فئاتنا"), size: 30 },
    settings: {
      /* on his store: his own categories, filled by themselves */
      auto: true,
      title: bi("Shop by category", "تسوّق حسب الفئة"),
      columns: 6,
      style: "classic",
      nameLook: "under",
      items: S ? [...(Object.keys(GHOSN_KINDS) as Kind[]).map((k) => leaf(`tile-${k}`, bi(...GHOSN_KINDS[k]), kind(k))), leaf("tile-new", bi("New arrivals", "وصل حديثًا"), "products"), leaf("tile-all", bi("All products", "كل المنتجات"), "products")] : [],
    },
  };

  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    bg: GHOSN.paper,
    titleLook: { align: "center" },
    settings: { title: S ? bi("Our favorites", "منتجاتنا المميزة") : bi("Our products", "منتجاتنا"), columns: 4, phoneColumns: 2, arrange: "slide", showFilters: false },
  };

  /* a picture on half the width, the row sliding beside it; with no picks of his own the picture waits with them */
  const picks: SectionConfig = {
    id: "picks",
    type: "collection",
    visible: true,
    settings: {
      title: NONE,
      productIds: S ? [-2, -8, -4, -7, -1] : [],
      ...(S ? {} : { source: "pinned" as const }),
      count: 8,
      columns: 3,
      phoneColumns: 2,
      arrange: "slide",
      link: "products",
      background: GHOSN.mist,
      photo: photo(S ? "half-oil" : "dark-succulents"),
      photoTitle: S ? bi("A few drops are enough", "بضع قطرات تكفي") : bi("Our picks for you", "اخترنا لك"),
      photoText: S ? bi("Oils and balms that ask for a minute of your evening.", "زيوت وبلسم لا تأخذ من مسائك إلا دقيقة.") : bi("The products we would start with.", "المنتجات التي نبدأ بها نحن."),
      photoButton: bi("Discover them", "استكشف الآن"),
      photoLink: kind("oils"),
    },
  };

  const focus: SectionConfig = {
    id: "focus",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("Bay laurel oil for your hair", "زيت الغار لشعرك") : bi("Made to be used every day", "لكل يوم من أيامك"),
      body: S ? bi("The bay laurel hair oil is 7 JOD instead of 8.5 this week.\nPut a few drops on the ends, leave it for half an hour, then wash. One bottle lasts about two months.", "زيت الشعر بالغار بسعر ٧ دنانير بدل ٨٫٥ هذا الأسبوع.\nضع بضع قطرات على الأطراف واتركها نصف ساعة ثم اغسل شعرك. العبوة تكفي نحو شهرين.") : bi("Good things do not need many words. Take a look, and ask us about anything you like.", "الأشياء الجيدة لا تحتاج كلامًا كثيرًا. تصفّح على مهلك، واسألنا عن أي شيء يعجبك."),
      align: "start",
      tint: false,
      image: photo(S ? "offer-oil" : "light-branches"),
      imageSide: "end",
      button: bi("Shop now", "تسوّق الآن"),
      link: kind("oils"),
      sizes: { title: 40, body: 20, button: 17 },
    },
  };

  /* one picture open and three narrow ones, each opening under the mouse */
  const open = (f: string, label: Bi, text: Bi, to: string): Tile => ({ image: photo(f), label, text, button: bi("Shop now", "تسوّق الآن"), link: to });
  const all: SectionConfig = {
    id: "all",
    type: "tiles",
    visible: true,
    settings: {
      title: NONE,
      columns: 4,
      style: "accordion",
      items: S
        ? [
            open("dark-shelf", bi("Everything in one place", "كل ما تحتاجه في مكان واحد"), bi("Oils, balms and masks from the same plants.", "زيوت وبلسم وأقنعة من النباتات نفسها."), "products"),
            open("dark-roller", bi("New arrivals", "وصل حديثًا"), bi("A charcoal mask for a slow evening.", "قناع الفحم لمساء هادئ."), kind("masks")),
            open("dark-candles", bi("Gifts and sets", "هدايا وأطقم"), bi("Sets of three, from 13 JOD.", "أطقم من ثلاث قطع تبدأ من ١٣ دينارًا."), kind("gifts")),
            open("dark-olive", bi("Best sellers", "الأكثر مبيعًا"), bi("Olive face oil, the one people come back for.", "زيت الزيتون للوجه، أكثر ما يعود إليه الناس."), kind("oils")),
          ]
        : [
            open("dark-pots", bi("Everything in one place", "كل ما تحتاجه في مكان واحد"), bi("Browse all our products.", "تصفّح كل منتجاتنا."), "products"),
            open("dark-olive", bi("Our picks", "اخترنا لك"), bi("Products we chose for you.", "منتجات اخترناها لك."), "products"),
            open("dark-eucalyptus", bi("Every day", "لكل يوم"), bi("Things you will use often.", "أشياء تستعملها كثيرًا."), "products"),
            open("dark-lily", bi("For a gift", "للهدايا"), bi("Something nice for someone dear.", "شيء جميل لمن تحب."), "products"),
          ],
    },
  };

  /* three short lists side by side (the sample); on his store his real offers stand here, and nothing when he has none */
  const lists: SectionConfig = {
    id: "lists",
    type: "products",
    visible: true,
    bg: GHOSN.paper,
    settings: {
      title: NONE,
      columns: 4,
      showFilters: false,
      arrange: "lists",
      limit: 3,
      tabName: bi("Suggested for you", "اقتراحاتنا لك"),
      source: "picked",
      productIds: [-1, -4, -8],
      tabs: [
        { key: "season", label: bi("This season", "اختيارات الموسم"), source: "picked", productIds: [-2, -5, -9] },
        { key: "gifts", label: bi("Gift ideas", "أفكار للهدايا"), source: "picked", productIds: [-7, -6, -3] },
      ],
    },
  };

  const deals: SectionConfig = { id: "deals", type: "discounts", visible: true, bg: GHOSN.paper, titleLook: { align: "center" }, settings: { title: bi("Offers", "العروض"), count: 8, columns: 4, phoneColumns: 2, arrange: "slide" } };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    settings: S
      ? {
          title: NONE,
          source: "typed",
          look: "quote",
          items: [
            { name: L("Rania H.", "رانيا ح."), text: L("My skin is fussy and most creams bother it. This balm has no smell and no fuss, and I finished the first tin without a problem.", "بشرتي مزاجية وأغلب الكريمات تزعجها. هذا البلسم بلا رائحة، وأنهيت أول علبة منه دون أي مشكلة."), stars: 5 },
            { name: L("Samer K.", "سامر ك."), text: L("I bought the three balms for my mother and kept one tin for myself. It is always in my bag now.", "اشتريت علب البلسم الثلاث لأمي واحتفظت بواحدة لنفسي، وصارت دائمًا في حقيبتي."), stars: 5 },
            { name: L("Dana A.", "دانا ع."), text: L("The hair oil smells strong at first, then it goes after washing. My hair is easier to comb.", "رائحة زيت الشعر قوية في البداية ثم تذهب مع الغسل. صار تمشيط شعري أسهل."), stars: 4 },
          ],
        }
      : { title: bi("What customers say", "ماذا يقول العملاء"), source: "ratings", look: "quote", items: [] },
  };

  const read = (f: string, label: Bi, text: Bi, to: string, button?: Bi): Tile => ({ image: photo(f), label, text, link: to, ...(button ? { button } : {}) });
  const journal: SectionConfig = {
    id: "journal",
    type: "tiles",
    visible: S,
    bg: GHOSN.mist,
    settings: {
      title: bi("From the journal", "المقالات"),
      columns: 4,
      style: "journal",
      items: S
        ? [
            read("dark-stones", bi("A quiet evening for your skin, in four steps", "مساء هادئ لبشرتك في أربع خطوات"), bi("Fifteen minutes, warm water, and three things from the shelf.", "ربع ساعة وماء دافئ وثلاثة أشياء من الرف."), ghosnLink("article"), bi("Read more", "قراءة المزيد")),
            read("light-mortar", bi("How we make a balm", "كيف نصنع البلسم"), bi("In the workshop, 2 minutes", "في الورشة، دقيقتان"), ghosnLink("journal")),
            read("dark-olive", bi("Six ingredients, and where we use them", "ستة مكونات وأين نستعملها"), bi("Ingredients, 4 minutes", "المكونات، ٤ دقائق"), ghosnLink("ingredients")),
            read("light-bay", bi("Hair oil: how much is enough?", "زيت الشعر: كم يكفي؟"), bi("How to use, 1 minute", "طريقة الاستعمال، دقيقة"), ghosnLink("use")),
          ]
        : [],
    },
  };

  /* the answers are his to write: without samples a row with no answer is not shown to customers */
  const questions: SectionConfig = {
    id: "questions",
    type: "faq",
    visible: true,
    settings: {
      title: bi("Answers to your questions", "إجابات لأهم أسئلتكم"),
      firstOpen: true,
      items: [
        { q: S ? bi("Is it good for sensitive skin?", "هل تناسب البشرة الحساسة؟") : bi("How long does delivery take?", "كم يستغرق التوصيل؟"), a: S ? bi("Most people get along with it, as we add no made perfume. Try a little on your arm and wait a day before you use it on your face.", "تناسب معظم الناس لأننا لا نضيف عطورًا صناعية. جرّب القليل على ذراعك وانتظر يومًا قبل استعمالها على الوجه.") : NONE },
        { q: S ? bi("How do I keep the products?", "كيف أحفظ المنتجات بعد الشراء؟") : bi("How can I pay?", "كيف يمكنني الدفع؟"), a: S ? bi("In a cool, shaded place, with the lid closed. In summer the balm may go soft; an hour in the fridge brings it back.", "في مكان بارد بعيد عن الشمس مع إغلاق الغطاء. قد يلين البلسم في الصيف، وساعة في الثلاجة تعيده كما كان.") : NONE },
        { q: bi("Can I exchange or return?", "هل يمكنني الاستبدال أو الإرجاع؟"), a: S ? bi("Yes, within 14 days if it is still sealed.", "نعم، خلال ١٤ يومًا إذا كان المنتج ما زال مغلقًا.") : NONE },
      ],
    },
  };

  /* four pictures like a shop's social page; on his store the place waits for his own */
  const social: SectionConfig = {
    id: "social-photos",
    type: "tiles",
    visible: S,
    settings: { title: bi("Follow us on Instagram", "تابعنا على إنستغرام"), columns: 4, style: "classic", items: S ? ["life-mortar", "life-candles", "life-shelf", "life-jar"].map((f) => ({ image: photo(f), label: NONE, link: "" })) : [] },
  };

  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: {
      title: bi("Hear from us first", "كن أول من يعرف"),
      accentWord: NONE,
      text: bi("New products and offers by email.", "المنتجات الجديدة والعروض على بريدك."),
      button: bi("Subscribe", "اشتراك"),
      placeholder: bi("Your email", "بريدك الإلكتروني"),
      thanks: bi("You are subscribed. Thank you!", "تم اشتراكك. شكرًا لك!"),
      background: GHOSN.paper,
      accent: GHOSN.olive,
      buttonColor: GHOSN.olive,
      inFooter: true,
    },
  };

  c.sections = [...covers, why, categories, products, picks, focus, all, S ? lists : deals, reviews, journal, questions, social, newsletter];
  return c;
}

/** The made-up products a Ghosn preview is shown with (pictures in public/demo/ghosn) */
export function ghosnProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const pic = (f: string) => `/demo/ghosn/${f}.jpg`;
  /* each product has two pictures: alone on white, and another photo or a closer look (shown while the mouse is over its card) */
  const mk = (n: number, photo: string, second: string, name: [string, string], notes: [string, string], price: number, kind: Kind, description: [string, string], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(...name),
    notes: L(...notes),
    description: L(...description),
    category: L(...GHOSN_KINDS[kind]),
    price,
    sale: null,
    featured: true,
    quantity: 20,
    hue: 80,
    image: pic(photo),
    images: [pic(photo), pic(second)],
    ...extra,
  });
  const isNew = { badge: L("New", "جديد") };
  /* one of each kind first, so the home page shows what the store sells */
  return [
    mk(1, "oil-amber", "oil-amber-near", ["Olive face oil", "زيت الزيتون للوجه"], ["30 ml, with a dropper", "٣٠ مل، بقطارة"], 9, "oils", ["Three drops in the evening on damp skin. Olive oil pressed cold and filtered twice, in a dark glass bottle that keeps the light out.\nIngredients: olive oil, vitamin E.", "ثلاث قطرات مساءً على بشرة رطبة. زيت زيتون معصور على البارد ومصفّى مرتين، في زجاجة داكنة تحميه من الضوء.\nالمكونات: زيت زيتون، فيتامين هـ."]),
    mk(4, "balm-open", "balm-open-near", ["Shea hand balm", "بلسم اليدين بالشيا"], ["60 g tin", "علبة ٦٠ غم"], 5, "balms", ["A thick balm in a flat tin for the bag or the desk. Rub it until it melts.\nIngredients: shea butter, olive oil, beeswax.", "بلسم كثيف في علبة مسطحة للحقيبة أو المكتب. افركه حتى يذوب.\nالمكونات: زبدة الشيا، زيت زيتون، شمع العسل."]),
    mk(8, "charcoal-jar", "charcoal-jar-near", ["Charcoal face mask", "قناع الوجه بالفحم"], ["100 g glass jar", "عبوة زجاجية ١٠٠ غم"], 8, "masks", ["A black mask for once a week. Spread a thin layer, wait ten minutes, then rinse with warm water. Keep it away from white towels.\nIngredients: water, clay, charcoal powder, olive oil.", "قناع أسود لمرة واحدة في الأسبوع. ضع طبقة رقيقة وانتظر عشر دقائق ثم اشطفه بماء دافئ. أبعده عن المناشف البيضاء.\nالمكونات: ماء، طين، مسحوق الفحم، زيت زيتون."], isNew),
    mk(3, "oil-three", "oil-three-near", ["Set of three oils", "طقم الزيوت الثلاثة"], ["3 × 30 ml, for a gift", "٣ × ٣٠ مل، للإهداء"], 24, "gifts", ["One oil for the face, one for the hair and one for the hands, each with its dropper. Tell us the words for the card.\nIngredients: olive oil, bay laurel oil, vitamin E.", "زيت للوجه وزيت للشعر وزيت لليدين، لكل واحد قطارته. اكتب لنا كلمات البطاقة.\nالمكونات: زيت زيتون، زيت الغار، فيتامين هـ."]),
    mk(2, "oil-kraft", "oil-kraft-near", ["Bay laurel hair oil", "زيت الشعر بالغار"], ["30 ml, with a dropper", "٣٠ مل، بقطارة"], 8.5, "oils", ["For the ends and the scalp. Leave it for half an hour, then wash with shampoo twice. It smells strong at first and goes with the water.\nIngredients: olive oil, bay laurel oil.", "للأطراف وفروة الرأس. اتركه نصف ساعة ثم اغسله بالشامبو مرتين. رائحته قوية في البداية ثم تذهب مع الماء.\nالمكونات: زيت زيتون، زيت الغار."], { sale: 7 }),
    mk(6, "balm-lid", "balm-lid-near", ["Plain balm, no scent", "بلسم بلا رائحة"], ["60 g tin", "علبة ٦٠ غم"], 5, "balms", ["Three things and nothing to smell. For lips, elbows and small dry spots.\nIngredients: olive oil, shea butter, beeswax.", "ثلاثة مكونات وبلا أي رائحة. للشفاه والكوعين والأماكن الجافة الصغيرة.\nالمكونات: زيت زيتون، زبدة الشيا، شمع العسل."]),
    mk(9, "charcoal-top", "charcoal-top-near", ["Charcoal and salt scrub", "مقشر الفحم والملح"], ["120 g glass jar", "عبوة زجاجية ١٢٠ غم"], 8, "masks", ["Coarse and dark, for heels, knees and elbows in the shower. Not for the face. Rinse the tub after it.\nIngredients: sea salt, olive oil, charcoal powder.", "خشن وداكن، للكعبين والركبتين والكوعين أثناء الاستحمام. لا يناسب الوجه. اشطف الحوض بعده.\nالمكونات: ملح بحري، زيت زيتون، مسحوق الفحم."]),
    mk(7, "balm-three", "balm-stack", ["Set of three balms", "طقم البلسم الثلاثي"], ["3 × 60 g", "٣ × ٦٠ غم"], 13, "gifts", ["Shea, eucalyptus and one with no scent. One for the bag, one for the bed, one to give away.\nIngredients: shea butter, olive oil, beeswax, eucalyptus oil.", "بالشيا وبالأوكالبتوس وواحد بلا رائحة. علبة للحقيبة وعلبة قرب السرير وعلبة تهديها.\nالمكونات: زبدة الشيا، زيت زيتون، شمع العسل، زيت الأوكالبتوس."]),
    mk(5, "balm-stand", "balm-stand-near", ["Eucalyptus foot balm", "بلسم القدمين بالأوكالبتوس"], ["60 g tin", "علبة ٦٠ غم"], 5.5, "balms", ["Before bed, then cotton socks. It feels cool for a few minutes and the heels are softer in the morning.\nIngredients: shea butter, olive oil, beeswax, eucalyptus oil.", "قبل النوم ثم جوارب قطنية. تشعر ببرودة خفيفة لدقائق، ويصبح الكعبان أنعم في الصباح.\nالمكونات: زبدة الشيا، زيت زيتون، شمع العسل، زيت الأوكالبتوس."], { sale: 4.5 }),
  ];
}
