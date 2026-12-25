import type { Lang } from "../content";
import type { Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import type { StoreProduct } from "./useStoreData";
import { zayyLink } from "./zayyPages";

/* "Zayy" (زِيّ, an outfit): a women's clothing store. A see-through header over a photo cover that turns solid deep teal, moving
   teal bars between the blocks, the clothing types in small rounded cards, tall photos, a mosaic of photos, centred titles with
   a thin line and ornament under them, and outlined product cards with everything in their middle. Cream boxes for the promises and a teal footer.
   Everything of this theme is in this file, zayyPages.ts and public/demo/zayy: a fix for it never touches the designer, the
   default design or another theme.

   Its photos are listed in public/demo/zayy/SOURCES.md. With `samples` the products, the types' pictures, the reviews and the
   words of a made-up clothing store are filled in, and its menu opens its sample pages (ThemeInfo opensPages). Without them the
   cover and the photo blocks come along for him to replace, no words name a product, and every link leads to a part of the
   home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/* a sold theme's own colours: the merchant can change each of them in the store designer */
export const ZAYY_TEAL = "#164e61";
/** The words on teal */
const CREAM = "#f8f7f4";
const INK = "#231f1e";
const SALE = "#940000";
/** The clothing types of the sample store */
const TYPES = { dresses: bi("Dresses", "فساتين"), jackets: bi("Jackets", "جاكيتات"), tops: bi("Blouses", "بلوزات"), trousers: bi("Trousers", "بناطيل"), bags: bi("Bags", "حقائب"), shoes: bi("Shoes", "أحذية") };

/** The sample store shows a newer photo of these (<name>-new.jpg); a merchant's store starts with the free one, as made-up photos are for the preview only */
export const NEW_PHOTOS = new Set(["cover", "deal", "rail", "story", "mosaic-1", "mosaic-2", "mosaic-3", "mosaic-4", "mosaic-5"]);

export function zayyConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/zayy/${S && NEW_PHOTOS.has(f) ? `${f}-new` : f}.jpg`;

  c.theme = { ...c.theme, primary: ZAYY_TEAL, background: "#ffffff", text: INK, titleColor: "#000000", radius: "md", font: "tajawal", headingFont: "tajawal", accent: ZAYY_TEAL, titleStyle: "bold", titleAlign: "center", hairlines: false, spacing: "normal", buttonShape: "soft", reveal: true, fx: ["phoneMenu", "zoom", "ownInk", "titleLine", "bottomBar", "barAdd", "squareForms", "twoLineNames", "zayy", "evenWords", "cartFoot", "tileCount", "tileRail", "buyPair", "cartPick"], sectionTitleSize: 30, buttonColor: ZAYY_TEAL, saleColor: SALE };
  c.texture = { pattern: "none", watermark: NONE };
  /* see-through over the cover, solid teal once the shopper scrolls and on the other pages. The sample store is written in both
     languages, so it has the language button; on a merchant's store the button follows his own store language */
  c.header = { ...c.header, showMenu: true, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: true, background: ZAYY_TEAL, text: "#ffffff" };
  /* the name in the middle, the links in a row under it */
  c.nav = {
    style: "links",
    place: "below",
    links: S
      ? [
          { ...bi("New in", "وصل حديثًا"), to: "products" },
          { ...bi("Categories", "الأقسام"), to: "types" },
          { ...bi("Journal", "المدونة"), to: zayyLink("journal") },
          { ...bi("About us", "من نحن"), to: zayyLink("about") },
          { ...bi("Contact us", "تواصلي معنا"), to: zayyLink("contact") },
        ]
      : [
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Our picks", "اختياراتنا"), to: "picks" },
          { ...bi("Contact us", "تواصل معنا"), to: "footer" },
        ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameSize: 28 };
  /* a link to one of the sample clothing types (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); a store without the offer does not show that line */
  c.announcement = {
    show: true,
    motion: "ticker",
    speed: "slow",
    seconds: 6,
    messages: [
      { text: S ? bi("The new collection is here", "وصلت التشكيلة الجديدة") : bi("Welcome to our store", "أهلًا بك في متجرنا"), link: "products", color: "#ffffff", textColor: ZAYY_TEAL },
      ...(S ? [{ text: bi("Not sure about your size? Ask us", "محتارة في المقاس؟ اسألينا"), link: zayyLink("contact"), color: "#ffffff", textColor: ZAYY_TEAL }] : []),
      { text: bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), link: "products", color: "#ffffff", textColor: ZAYY_TEAL },
    ],
  };
  /* white cards in a thin teal line: a square photo, the name and the price in the middle, the second photo and a dark
     button bar along the photo's foot under the mouse */
  c.cards = { ...c.cards, style: "outline", image: "square", info: "center", add: "hover", addColor: ZAYY_TEAL, showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: true, showAdd: true, showNotes: false, showShort: false, hoverImage: true, openPage: true, priceColor: "#000000" };
  c.cart = { style: "luxe", full: true, page: true, after: "open" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 30, titleAlign: "center" };
  c.footer = { ...c.footer, style: "full", background: ZAYY_TEAL, text: CREAM, showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true };
  c.footer.about = S ? bi("Dresses, blouses, jackets, bags and shoes, chosen piece by piece.", "فساتين وبلوزات وجاكيتات وحقائب وأحذية، نختارها قطعة قطعة.") : NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    {
      id: "zayy-shop",
      kind: "custom",
      visible: true,
      title: bi("Shop", "تسوّق"),
      links: [
        { id: "zayy-shop-all", label: bi("All products", "كل المنتجات"), link: "products", visible: true },
        { id: "zayy-shop-picks", label: bi("Our picks", "اختياراتنا"), link: "picks", visible: true },
      ],
    },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "zayy-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Important links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store "Important links" is his own pages' column */
      links: [
        { id: "zayy-links-about", label: bi("About us", "من نحن"), link: zayyLink("about"), visible: true },
        { id: "zayy-links-journal", label: bi("Journal", "المدونة"), link: zayyLink("journal"), visible: true },
        { id: "zayy-links-faq", label: bi("Questions", "الأسئلة الشائعة"), link: zayyLink("faq"), visible: true },
        { id: "zayy-links-contact", label: bi("Contact us", "تواصل معنا"), link: zayyLink("contact"), visible: true },
      ],
    },
    {
      id: "zayy-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "مساعدة"),
      links: [
        { id: "zayy-help-sizes", label: bi("Size guide", "دليل المقاسات"), link: zayyLink("sizes"), visible: true },
        { id: "zayy-help-delivery", label: bi("Delivery", "التوصيل"), link: zayyLink("delivery"), visible: true },
        { id: "zayy-help-returns", label: bi("Exchanges", "الاستبدال"), link: zayyLink("returns"), visible: true },
        { id: "zayy-help-care", label: bi("Care guide", "العناية بالقطع"), link: zayyLink("care"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* ---- the cover ---- */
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
      title: S ? bi("The new collection", "التشكيلة الجديدة") : bi("Discover what is new", "اكتشف الجديد"),
      subtitle: S ? bi("Dresses, blouses and jackets for every day and every occasion.", "فساتين وبلوزات وجاكيتات لكل يوم ولكل مناسبة.") : bi("Pieces we chose with care, all in one place.", "قطع اخترناها بعناية، في مكان واحد."),
      button: S ? bi("Shop now", "تسوّقي الآن") : bi("Shop now", "تسوّق الآن"),
      link: "products",
      backgrounds: [{ kind: "image", color: "", image: photo("cover"), pos: { x: 0, y: 0, zoom: 1 } }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      colors: { title: "#ffffff", subtitle: "#ffffff", button: ZAYY_TEAL },
      sizes: { title: 48, subtitle: 16, button: 14 },
    },
  };

  /* ---- the moving teal bars between the blocks ---- */
  const bar = (id: string, items: Bi[]): SectionConfig => ({ id, type: "ribbon", visible: true, settings: { items, background: ZAYY_TEAL, color: "#ffffff", motion: "move", speed: "slow", size: 14 } });
  const bar1 = bar("bar-1", S ? [bi("New pieces every week", "قطع جديدة كل أسبوع"), bi("Exchange within 14 days", "استبدال خلال ١٤ يومًا"), bi("Sizes S to XL", "مقاسات من S إلى XL")] : [bi("Discover what is new", "اكتشف الجديد"), bi("Chosen with care", "مختارة بعناية"), bi("Happy to help", "يسعدنا أن نساعدك")]);
  const bar2 = bar("bar-2", S ? [bi("Dresses", "فساتين"), bi("Jackets", "جاكيتات"), bi("Blouses", "بلوزات"), bi("Trousers", "بناطيل"), bi("Bags", "حقائب"), bi("Shoes", "أحذية")] : [bi("New in", "وصل حديثًا"), bi("Our picks", "اختياراتنا"), bi("Order in a few steps", "اطلب بخطوات قليلة")]);

  /* ---- the clothing types. On his store the row waits for his own categories and pictures ---- */
  const tile = (f: string, t: Bi) => ({ image: photo(f), label: t, link: type(t) });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true, titleLook: { sub: S ? bi("Start with the kind of piece you need.", "ابدئي بنوع القطعة التي تحتاجينها.") : bi("Start with what you need.", "ابدأ بما تحتاجه.") },
    settings: { auto: true, title: bi("Shop by category", "تسوّق حسب القسم"), columns: 6, style: "classic", nameLook: "under", items: S ? [tile("ivory-dress", TYPES.dresses), tile("rose-blazer", TYPES.jackets), tile("white-shirt", TYPES.tops), tile("jeans", TYPES.trousers), tile("stone-bag", TYPES.bags), tile("rose-shoes", TYPES.shoes)] : [] },
  };

  /* ---- four tall photos (sample only: they are photos of the sample clothes) ---- */
  const shot = (f: string, t: Bi) => ({ image: photo(f), label: NONE, link: type(t) });
  const tall: SectionConfig = { id: "tall", type: "tiles", visible: true, settings: { title: bi("Seen up close", "جمال القطعة في لقطة"), columns: 4, style: "classic", items: [shot("tall-1", TYPES.tops), shot("tall-2", TYPES.jackets), shot("tall-3", TYPES.trousers), shot("tall-4", TYPES.dresses)] } };

  /* ---- a sliding row of products; in the sample with tabs ---- */
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true, titleLook: { sub: bi("The latest pieces, all in one row.", "أحدث القطع في صف واحد.") },
    settings: {
      title: S ? bi("New in", "وصل حديثًا") : bi("Our products", "منتجاتنا"),
      columns: 5,
      phoneColumns: 2,
      arrange: "slide",
      showFilters: false,
      limit: 10,
      ...(S
        ? {
            tabName: bi("All", "الكل"),
            tabs: [
              { key: "zayy-t1", label: TYPES.dresses, source: "picked" as const, productIds: [-1, -2, -3] },
              { key: "zayy-t2", label: TYPES.jackets, source: "picked" as const, productIds: [-4, -5] },
              { key: "zayy-t3", label: TYPES.tops, source: "picked" as const, productIds: [-6, -7, -8, -9, -10, -11] },
              { key: "zayy-t4", label: bi("Bags and shoes", "حقائب وأحذية"), source: "picked" as const, productIds: [-15, -16, -17, -18] },
            ],
          }
        : {}),
    },
  };

  /* ---- a photo with its own words beside a sliding row. On his store the row holds the products he pinned, and waits until he pins some ---- */
  const beside: SectionConfig = {
    id: "beside",
    type: "collection",
    visible: true,
    settings: {
      title: NONE,
      ...(S ? {} : { source: "pinned" as const }),
      productIds: S ? [-11, -5, -8, -4, -10, -15] : [],
      count: 6,
      columns: 4,
      arrange: "slide",
      photo: photo("rail"),
      photoTitle: S ? bi("Layers for cool evenings", "طبقات للمساء البارد") : bi("Picked for you", "مختارة لك"),
      photoText: S ? bi("Knits, overshirts and blazers to wear over almost anything.", "كنزات وقمصان خارجية وبليزرات تُلبس فوق كل شيء تقريبًا.") : NONE,
      photoButton: bi("View all", "عرض الكل"),
      photoLink: "products",
    },
  };

  /* ---- the mosaic: one large photo and four small ones ---- */
  const piece = (f: string, label: Bi, t: Bi, big = false) => ({ image: photo(f), label: S ? label : NONE, link: S ? type(t) : "products", ...(big ? { big: true } : {}) });
  const mosaic: SectionConfig = {
    id: "mosaic",
    type: "tiles",
    visible: true,
    settings: {
      title: NONE,
      columns: 4,
      style: "editorial",
      items: [
        piece("mosaic-1", bi("The rose blazer", "البليزر الوردي"), TYPES.jackets, true),
        piece("mosaic-2", bi("Leather bags", "حقائب جلد"), TYPES.bags),
        piece("mosaic-3", bi("For occasions", "للمناسبات"), TYPES.dresses),
        piece("mosaic-4", bi("Every day", "لكل يوم"), TYPES.shoes),
        piece("mosaic-5", bi("Stripes", "مخططة"), TYPES.tops),
      ],
    },
  };

  /* ---- two photos side by side (sample only) ---- */
  const pair: SectionConfig = {
    id: "pair",
    type: "banners",
    visible: true,
    settings: {
      height: "normal",
      items: [
        { image: photo("pair-1"), title: bi("Trousers for long days", "بناطيل لليوم الطويل"), text: NONE, button: NONE, link: type(TYPES.trousers), variant: "photo", panel: "none", position: "bottom-start", titleColor: "#ffffff", titleSize: 28 },
        { image: photo("pair-2"), title: bi("Shoes in pale rose", "أحذية وردية"), text: NONE, button: NONE, link: type(TYPES.shoes), variant: "photo", panel: "none", position: "bottom-start", titleColor: "#ffffff", titleSize: 28 },
      ],
    },
  };

  /* ---- a dark photo with words beside a row of products (on his store: his own products) ---- */
  const picks: SectionConfig = {
    id: "picks",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      orbs: false,
      title: S ? bi("Picks of the week", "اختيارات الأسبوع") : bi("Our picks", "اختياراتنا"),
      subtitle: S ? bi("Three pieces that go together, and with what you already own.", "ثلاث قطع تناسب بعضها، وتناسب ما في خزانتك.") : bi("A few pieces to start with.", "بعض القطع لتبدأ بها."),
      button: S ? bi("Shop now", "تسوّقي الآن") : bi("Shop now", "تسوّق الآن"),
      link: "products",
      backgrounds: [{ kind: "image", color: "", image: photo("deal"), pos: { x: 0, y: 0, zoom: 1 } }],
      autoplay: false,
      seconds: 6,
      showCards: true,
      ...(S ? { cardIds: [-5, -10, -17] } : {}),
      cardLook: { arrange: "row", frame: "card", shape: "square", showName: true },
      colors: { title: "#ffffff", subtitle: "#ffffff", button: ZAYY_TEAL },
      sizes: { title: 40, subtitle: 16, button: 14 },
    },
  };

  /* ---- three tall photos with big words in their middle (sample only) ---- */
  const word = (f: string, title: Bi, t: Bi) => ({ image: photo(f), title, text: NONE, button: NONE, link: type(t), variant: "photo" as const, panel: "none" as const, position: "center" as const, titleColor: "#ffffff", titleSize: 36 });
  const words: SectionConfig = { id: "words", type: "banners", visible: true, settings: { height: "normal", items: [word("word-1", bi("Light blouses", "بلوزات خفيفة"), TYPES.tops), word("word-2", bi("Denim", "جينز"), TYPES.trousers), word("word-3", bi("Bags", "حقائب"), TYPES.bags)] } };

  /* ---- a photo beside a few words, on cream ---- */
  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    bg: CREAM,
    settings: {
      title: S ? bi("Every piece, tried on first", "نجرّب كل قطعة أولًا") : bi("Chosen with care", "مختارة بعناية"),
      body: S ? bi("We check the fabric in daylight, the seams from the inside, and how it sits after a full day. What we would not wear, we do not sell.", "نتفحص القماش في ضوء النهار، والخياطة من الداخل، وشكل القطعة بعد يوم كامل. وما لا نلبسه لا نبيعه.") : bi("Have a question about a piece? Write to us and we will help you choose.", "لديك سؤال عن قطعة؟ اكتب لنا ونساعدك على الاختيار."),
      align: "start",
      tint: false,
      image: photo("story"),
      imageSide: "start",
      button: S ? bi("About us", "من نحن") : bi("See the products", "شاهد المنتجات"),
      link: S ? zayyLink("about") : "products",
    },
  };

  /* ---- the promises: four cream boxes in a thin line ---- */
  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    settings: {
      align: "center",
      cardBg: CREAM,
      border: "thin",
      borderColor: ZAYY_TEAL,
      items: [
        { icon: "truck", title: bi("To your door", "حتى باب بيتك"), desc: S ? bi("1 to 2 working days in Amman", "من يوم إلى يومي عمل في عمّان") : bi("We pack every order with care", "نجهّز كل طلب بعناية") },
        { icon: S ? "returns" : "clock", title: S ? bi("Easy exchanges", "استبدال سهل") : bi("Easy to order", "طلب سهل"), desc: S ? bi("Another size within 14 days", "مقاس آخر خلال ١٤ يومًا") : bi("In a few steps", "بخطوات قليلة") },
        { icon: "shield", title: bi("Secure payment", "دفع آمن"), desc: S ? bi("Choose the way that suits you", "اختاري الطريقة التي تناسبك") : bi("Choose the way that suits you", "اختر الطريقة التي تناسبك") },
        { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: S ? bi("Ask us about sizes and fabrics", "اسألينا عن المقاسات والأقمشة") : bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
      ],
    },
  };

  /* ---- the journal's cards and the questions (sample only: they are the sample store's own pages and rules) ---- */
  const read = bi("Read more", "اقرئي المزيد");
  const journal: SectionConfig = {
    id: "journal",
    type: "tiles",
    visible: true, titleLook: { sub: bi("Short notes on choosing and combining.", "ملاحظات قصيرة عن الاختيار والتنسيق.") },
    settings: {
      title: bi("From the journal", "من المدونة"),
      columns: 3,
      style: "classic",
      nameLook: "under",
      items: [
        { image: photo("look-1"), label: bi("One bag for the whole week", "حقيبة واحدة للأسبوع كله"), text: bi("What to look for before the color.", "ما الذي تنظرين إليه قبل اللون."), button: read, link: zayyLink("bag") },
        { image: photo("look-2"), label: bi("Three colors are enough", "ثلاثة ألوان تكفي"), text: bi("An easy way to combine pieces.", "طريقة سهلة لتنسيق القطع."), button: read, link: zayyLink("colors") },
        { image: photo("look-3"), label: bi("Keep knits in shape", "حافظي على شكل الكنزات"), text: bi("Washing, drying and folding.", "الغسل والتجفيف والطيّ."), button: read, link: zayyLink("care") },
      ],
    },
  };
  const faq: SectionConfig = {
    id: "faq",
    type: "faq",
    visible: true,
    settings: {
      title: bi("Have a question?", "لديك سؤال؟"),
      firstOpen: false,
      items: [
        { q: bi("How do I know my size?", "كيف أعرف مقاسي؟"), a: bi("Compare your measurements with the size guide. Between two sizes, take the larger one.", "قارني قياساتك بدليل المقاسات. وإن كنت بين مقاسين فاختاري الأكبر.") },
        { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
        { q: bi("Can I exchange a piece?", "هل يمكنني استبدال قطعة؟"), a: bi("Yes, within 14 days, unworn and with its tags.", "نعم، خلال ١٤ يومًا، غير ملبوسة ومع بطاقاتها.") },
      ],
    },
  };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    settings: S
      ? {
          title: bi("What our customers say", "آراء العميلات"),
          source: "typed",
          items:
            lang === "ar"
              ? [
                  { name: "رنا ح.", text: "الفستان خفيف وطوله مناسب، ولبسته في خطوبة أختي.", stars: 5 },
                  { name: "ديما ك.", text: "سألت عن المقاس وجاءني الرد بسرعة، والبليزر على قياسي تمامًا.", stars: 5 },
                  { name: "سلمى ع.", text: "لون الحقيبة مثل الصورة. التغليف مرتب.", stars: 4 },
                ]
              : [
                  { name: "Rana H.", text: "The dress is light and the length is right. I wore it to my sister's engagement.", stars: 5 },
                  { name: "Dima K.", text: "I asked about the size and got a quick answer. The blazer fits perfectly.", stars: 5 },
                  { name: "Salma A.", text: "The bag has the same color as the photo. Neatly wrapped.", stars: 4 },
                ],
        }
      : { title: bi("What our customers say", "آراء العملاء"), source: "ratings", items: [] },
  };

  /* inside the footer, on every page */
  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: {
      inFooter: true,
      title: bi("Newsletter", "النشرة البريدية"),
      accentWord: NONE,
      text: bi("Leave your email and we write when something new arrives.", "اترك بريدك ونكتب لك حين يصل الجديد."),
      button: bi("Subscribe", "اشتراك"),
      placeholder: bi("Your email", "بريدك الإلكتروني"),
      thanks: bi("Thank you. We will write soon.", "شكرًا لك. سنكتب لك قريبًا."),
      background: "",
      accent: "#ffffff",
      buttonColor: CREAM,
    },
  };

  /* ---- more of the sample store, block by block: a second photo beside a row (at the other side), a few big words, a wide
     cover, another row with tabs, an offer, a wall of photos and the types again as big pictures ---- */
  const bags: SectionConfig = { ...beside, id: "bags", settings: { ...(beside.settings as Extract<SectionConfig, { type: "collection" }>["settings"]), productIds: [-15, -16, -17, -18, -2, -13], photo: photo("tan-bag"), photoTitle: bi("Bags that finish the look", "حقائب تكمل الإطلالة"), photoText: bi("Leather in calm colors, for work and for the evening.", "جلد بألوان هادئة، للعمل وللمساء."), photoLink: type(TYPES.bags), photoSide: "end" } } as SectionConfig;
  const bar3 = bar("bar-3", [bi("Discover our latest offers", "اكتشفي أحدث العروض"), bi("Exchange within 14 days", "استبدال خلال ١٤ يومًا"), bi("Pay when it arrives", "الدفع عند الاستلام")]);
  const season: SectionConfig = { id: "season", type: "text", visible: true, bg: CREAM, settings: { style: "statement", eyebrow: bi("For a short time", "لفترة محدودة"), title: bi("The season's best offers", "أقوى عروض الموسم"), body: bi("Pieces for every day at lower prices, while they last.", "قطع لكل يوم بأسعار أقل، حتى نفاد الكمية."), align: "center", tint: false, button: bi("Shop now", "تسوّقي الآن"), link: "products", trust: [], sizes: { title: 30, body: 14 } } };
  const banner = (id: string, f: string, title: Bi, subtitle: Bi, full: boolean): SectionConfig => ({ id, type: "hero", visible: true, settings: { layout: "banner", fullWidth: full, box: { height: full ? 640 : 520 }, textPos: "middle", orbs: false, title, subtitle, button: bi("Shop now", "تسوّقي الآن"), link: "products", backgrounds: [{ kind: "image", color: "", image: photo(f), pos: { x: 0, y: 0, zoom: 1 } }], autoplay: false, seconds: 6, showCards: false, colors: { title: "#ffffff", subtitle: "#ffffff", button: full ? ZAYY_TEAL : CREAM }, sizes: { title: 36, subtitle: 16, button: 16 } } });
  const wide = banner("wide", "cover", bi("A new season, no limits", "موسم جديد، شغف بلا حدود"), bi("Dresses and blouses in colors for every day.", "فساتين وبلوزات بألوان تناسب كل يوم."), true);
  const offer = banner("offer", "deal", bi("A special offer, for a short time", "عرض خاص لفترة محدودة"), bi("Choose your pieces before the sizes run out.", "اختاري قطعك قبل أن تنفد المقاسات."), false);
  const steps: SectionConfig = { id: "steps", type: "products", visible: true, settings: { title: bi("Do not miss them", "لا تفوّتي الفرصة"), columns: 5, phoneColumns: 2, arrange: "slide", showFilters: false, source: "picked", productIds: [-17, -18, -14, -13, -12, -9], tabName: bi("Shoes and trousers", "أحذية وبناطيل"), tabs: [{ key: "zayy-s1", label: bi("Dresses and blouses", "فساتين وبلوزات"), source: "picked", productIds: [-2, -3, -7, -6, -10] }] } };
  const wall: SectionConfig = { id: "wall", type: "tiles", visible: true, settings: { title: NONE, columns: 4, style: "classic", items: [shot("look-2", TYPES.jackets), shot("satin-set", TYPES.dresses), shot("linen-tunic", TYPES.tops), shot("word-3", TYPES.bags), shot("look-3", TYPES.tops), shot("word-2", TYPES.trousers), shot("rose-blazer", TYPES.jackets), shot("tall-3", TYPES.trousers)] } };
  const basic = (f: string, label: Bi, t: Bi) => ({ image: photo(f), label, link: type(t) });
  const basics: SectionConfig = { id: "basics", type: "tiles", visible: true, settings: { title: NONE, columns: 4, style: "classic", nameLook: "shade", items: [basic("tall-1", bi("Blouse basics", "أساسيات البلوزات"), TYPES.tops), basic("tall-4", bi("Skirts and dresses", "تنانير وفساتين"), TYPES.dresses), basic("tall-2", bi("Light jackets", "جاكيتات خفيفة"), TYPES.jackets), basic("word-2", bi("Everyday denim", "جينز لكل يوم"), TYPES.trousers)] } };

  c.sections = S ? [hero, bar1, types, tall, bar2, beside, bags, bar3, pair, season, products, mosaic, wide, steps, words, offer, wall, picks, basics, perks, story, journal, faq, reviews, newsletter] : [hero, bar1, types, beside, products, mosaic, bar2, picks, story, perks, reviews, newsletter];
  return c;
}

/** The made-up clothes a Zayy preview is shown with (photos in public/demo/zayy): named, described and sized as a shop would */
export function zayyProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  const run = (names: string[], left: number[]) => names.map((name, i) => ({ name, quantity: left[i] }));
  const letters = (...left: number[]) => run(["S", "M", "L", "XL"], left);
  const feet = (...left: number[]) => run(["36", "37", "38", "39", "40"], left);
  type Words = { name: Bi; fabric: Bi; about: Bi };
  const mk = (n: number, photo: string, type: Bi, price: number, w: Words, sizes: { name: string; quantity: number }[], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(w.name),
    category: L(type),
    price,
    sale: null,
    featured: true,
    quantity: sizes.length ? sizes.reduce((sum, x) => sum + x.quantity, 0) : 8,
    ...(sizes.length ? { sizes } : {}),
    notes: L(w.fabric),
    description: L(w.about),
    image: `/demo/zayy/${photo}.jpg`,
    images: [`/demo/zayy/${photo}.jpg`, `/demo/zayy/${photo}-near.jpg`],
    ...extra,
  });
  const fresh = { badge: L(bi("New", "جديد")) };
  const T = TYPES;
  return [
    mk(1, "ivory-dress", T.dresses, 85, { name: bi("Puff sleeve dress", "فستان بأكمام منفوخة"), fabric: bi("Ivory, lined crepe", "عاجي، كريب مبطّن"), about: bi("A square neck, full sleeves gathered at the elbow and a long straight skirt. Closes with a zip at the back.", "ياقة مربعة وأكمام واسعة مزمومة عند المرفق وتنورة طويلة مستقيمة. يُغلق بسحاب من الخلف.") }, letters(2, 4, 3, 1), fresh),
    mk(2, "pleat-dress", T.dresses, 58, { name: bi("Pleated skirt outfit", "طقم تنورة كسرات"), fabric: bi("White and grey, light viscose", "أبيض ورمادي، فيسكوز خفيف"), about: bi("A loose top with a tie at the neck and a pleated midi skirt. The waist is elastic at the back.", "جزء علوي واسع بربطة عند الرقبة وتنورة كسرات متوسطة الطول. الخصر مطاطي من الخلف.") }, letters(3, 5, 4, 2)),
    mk(3, "satin-set", T.dresses, 92, { name: bi("Two piece satin set", "طقم ساتان قطعتان"), fabric: bi("Off-white, heavy satin", "أوف وايت، ساتان ثقيل"), about: bi("A long-sleeved top and a long full skirt with a draped waist. Wear them together or apart.", "بلوزة بأكمام طويلة وتنورة طويلة واسعة بخصر مثني. يمكن لبسهما معًا أو منفصلتين.") }, letters(1, 3, 2, 1), { sale: 74 }),
    mk(4, "cream-blazer", T.jackets, 64, { name: bi("Linen blazer", "بليزر كتان"), fabric: bi("Cream, linen and cotton", "كريمي، كتان وقطن"), about: bi("A single button and three pockets, half lined so it stays light. Steam it instead of ironing.", "زر واحد وثلاثة جيوب، مبطّن إلى النصف ليبقى خفيفًا. يُكوى بالبخار.") }, letters(2, 4, 4, 2)),
    mk(5, "rose-blazer", T.jackets, 69, { name: bi("Relaxed blazer", "بليزر واسع"), fabric: bi("Pale rose, soft twill", "وردي فاتح، تويل ناعم"), about: bi("A loose shoulder and a longer cut that covers the hips, with two buttons. The bag is sold separately.", "كتف واسع وقصّة طويلة تغطي الأرداف، بزرين. الحقيبة تُباع منفصلة.") }, letters(3, 6, 4, 2), fresh),
    mk(6, "stripe-shirt", T.tops, 29, { name: bi("Striped shirt", "قميص مخطط"), fabric: bi("White and pale pink, cotton and linen", "أبيض ووردي فاتح، قطن وكتان"), about: bi("A classic collar and a straight cut. Wash it inside out so the stripes keep their color.", "ياقة كلاسيكية وقصّة مستقيمة. اغسليه مقلوبًا لتحافظ الخطوط على لونها.") }, letters(5, 7, 5, 3)),
    mk(7, "crop-top", T.tops, 24, { name: bi("Wide linen top", "بلوزة كتان واسعة"), fabric: bi("Cream, thin linen", "كريمي، كتان رقيق"), about: bi("Short and wide, made for high waists. The lightest piece we have.", "قصيرة وواسعة، تناسب الخصر العالي. أخف قطعة لدينا.") }, letters(4, 5, 5, 2), { sale: 18 }),
    mk(8, "overshirt", T.tops, 34, { name: bi("Twill overshirt", "قميص تويل خارجي"), fabric: bi("Olive brown, 100% cotton", "بني زيتي، قطن ١٠٠٪"), about: bi("Two chest pockets and sleeves that stay rolled. Heavy enough to wear as a light jacket.", "جيبان على الصدر وأكمام تبقى مثنية. سميك يكفي ليُلبس كجاكيت خفيف.") }, letters(3, 6, 6, 4)),
    mk(9, "linen-tunic", T.tops, 32, { name: bi("One button tunic", "بلوزة بزر واحد"), fabric: bi("Charcoal, washed linen", "فحمي، كتان مغسول"), about: bi("A long straight tunic with an open neck and one wooden button. Softer with every wash.", "بلوزة طويلة مستقيمة برقبة مفتوحة وزر خشبي واحد. تزداد نعومة مع كل غسلة.") }, letters(2, 5, 4, 2)),
    mk(10, "white-shirt", T.tops, 36, { name: bi("Pintuck linen shirt", "قميص كتان بثنيات"), fabric: bi("Natural white, linen", "أبيض طبيعي، كتان"), about: bi("A small stand-up collar and fine tucks along the front. Iron it while slightly damp.", "ياقة صغيرة واقفة وثنيات رفيعة على الصدر. يُكوى وهو رطب قليلًا.") }, letters(4, 6, 5, 3), fresh),
    mk(11, "knit", T.tops, 38, { name: bi("Chunky jumper", "كنزة سميكة"), fabric: bi("Rust, wool blend", "قرميدي، خليط صوف"), about: bi("Thick wool with a ribbed neck and hem. Dry it flat so it keeps its shape.", "صوف سميك برقبة وأطراف مضلّعة. تُجفف مفرودة لتحافظ على شكلها.") }, letters(2, 4, 3, 0)),
    mk(12, "olive-trousers", T.trousers, 33, { name: bi("Tapered trousers", "بنطلون ضيق من الأسفل"), fabric: bi("Olive, cotton twill", "زيتي، تويل قطن"), about: bi("Roomy at the hip and narrow at the ankle, with a hem to turn up. The bag and scarf are sold separately.", "واسع عند الأرداف وضيق عند الكاحل، بطرف يُثنى. الحقيبة والشال يُباعان منفصلين.") }, letters(3, 5, 4, 2)),
    mk(13, "beige-trousers", T.trousers, 31, { name: bi("Drawstring trousers", "بنطلون برباط"), fabric: bi("Beige, linen and cotton", "بيج، كتان وقطن"), about: bi("Neat from the front, with a drawstring waist for long days.", "مظهر مرتب مع خصر برباط لليوم الطويل.") }, letters(5, 8, 6, 4)),
    mk(14, "jeans", T.trousers, 35, { name: bi("Straight jeans", "جينز مستقيم"), fabric: bi("Dark blue, 98% cotton", "أزرق داكن، قطن ٩٨٪"), about: bi("Mid rise and straight from hip to hem, with a little stretch.", "خصر متوسط وقصّة مستقيمة حتى الأسفل، مع مرونة خفيفة.") }, letters(4, 6, 5, 2), { sale: 28 }),
    mk(15, "tan-bag", T.bags, 79, { name: bi("Leather work bag", "حقيبة عمل جلد"), fabric: bi("Tan, grained leather", "عسلي، جلد محبّب"), about: bi("Holds a 14 inch laptop, a charger and a book, and closes with a zip.", "تتسع للابتوب ١٤ بوصة وشاحن وكتاب، وتُغلق بسحاب.") }, []),
    mk(16, "stone-bag", T.bags, 54, { name: bi("Small top handle bag", "حقيبة يد صغيرة"), fabric: bi("Stone, textured leather", "حجري، جلد منقوش"), about: bi("A firm shape with a turn lock, a top handle and a longer strap inside.", "شكل ثابت بقفل دوّار ومقبض علوي، وبداخلها حزام أطول.") }, [], fresh),
    mk(17, "rose-shoes", T.shoes, 57, { name: bi("Rose brogues", "حذاء بروغ وردي"), fabric: bi("Pale rose leather", "جلد وردي فاتح"), about: bi("Lace-up shoes with a light sole and a thin gold line around it. They run true to size.", "حذاء برباط ونعل خفيف يحيط به خط ذهبي رفيع. مقاسه مطابق.") }, feet(1, 3, 4, 3, 1)),
    mk(18, "sneakers", T.shoes, 39, { name: bi("Plain sneakers", "حذاء رياضي سادة"), fabric: bi("Off-white, rubber sole", "أوف وايت، نعل مطاطي"), about: bi("A round toe and a padded collar. Wipe clean with a damp cloth.", "مقدمة مستديرة وحافة مبطّنة. يُمسح بقطعة قماش رطبة.") }, feet(2, 4, 5, 4, 2)),
  ];
}
