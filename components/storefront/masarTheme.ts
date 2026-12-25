import type { Lang } from "../content";
import type { Banner, Bi, SectionConfig, StorefrontConfig, Tile } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { masarLink } from "./masarPages";
import type { StoreProduct } from "./useStoreData";

/* "Masar" (مَسار): a streetwear and skate store. Near-black on white with one red, light serif titles with a small line above
   them, small typewriter-like words, the name in the middle of a bar that leaves as the shopper scrolls down, full-width
   photos with centred words, picture rows and flat product cards whose dark add button shows on the picture.
   Everything of this theme is in this file, masarPages.ts and public/demo/masar: a fix for it never touches the designer,
   the default design or another theme.

   Its photos are public domain (CC0, sources in public/demo/masar/SOURCES.md). With `samples` the products, the collections,
   the stories and the words of a made-up store are filled in (previews). Without them the wide photos come along for the
   merchant to replace, the titles are plain, the product and category blocks fill from the store itself, and every button
   leads to a part of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

export const MASAR_INK = "#060606";
/* one red: the store's name */
export const MASAR_RED = "#ea1616";
const PAPER = "#fdfdfd";
/* the kinds of the sample store */
const KIND = { tops: bi("Shirts", "قمصان"), bottoms: bi("Bottoms", "بناطيل وتنانير"), shoes: bi("Shoes", "أحذية"), boards: bi("Boards", "ألواح تزلج") };

/** The sample store shows a newer photo of these (<name>-new.jpg); a merchant's store starts with the free one, as made-up photos are for the preview only */
export const NEW_PHOTOS = new Set(["bowl", "camera", "park", "wardrobe"]);

export function masarConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/masar/${S && NEW_PHOTOS.has(f) ? `${f}-new` : f}.jpg`;
  const kind = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;

  c.theme = { ...c.theme, primary: MASAR_INK, background: PAPER, text: MASAR_INK, titleColor: "", radius: "none", font: "mono", headingFont: "newsreader", accent: MASAR_RED, titleStyle: "light", titleAlign: "start", titleWeight: "regular", sectionTitleSize: 36, hairlines: true, spacing: "airy", buttonShape: "slight", buttonText: "spaced", buttonColor: "#f5f5f5", reveal: true, fx: ["cartFoot", "cartTable", "masar", "phoneMenu", "ownInk", "evenWords", "hideHeader", "wideBanners", "lowBanner", "squareForms", "veilNames", "barAdd", "twoLineNames", "cartFree", "cartClear"], saleColor: MASAR_INK };
  c.texture = { pattern: "none", watermark: NONE };
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, background: PAPER };
  c.texts = { ...c.texts, search: bi("Search", "بحث") };
  /* the links at the start, the name in the middle, the cart as a word */
  c.nav = {
    style: "links",
    place: "start",
    cartLook: "text",
    links: S
      ? [
          {
            ...bi("SHOP", "تسوّق"),
            to: "products",
            menu: {
              kind: "links",
              links: [
                { id: "masar-nav-kinds", label: bi("Shop by category", "تسوّق حسب القسم"), link: "collections", links: Object.entries(KIND).map(([k, t]) => ({ id: `masar-nav-${k}`, label: t, link: kind(t) })) },
                { id: "masar-nav-picks", label: bi("Featured", "مختارات"), link: "bestsellers", links: [{ id: "masar-nav-new", label: bi("New arrivals", "وصل حديثًا"), link: "products" }, { id: "masar-nav-best", label: bi("Bestsellers", "الأكثر مبيعًا"), link: "bestsellers" }, { id: "masar-nav-limited", label: bi("Limited edition", "إصدار محدود"), link: "limited" }] },
              ],
              cards: [{ id: "masar-nav-look", image: photo("rail"), label: bi("Lookbook", "دفتر الإطلالات"), link: masarLink("lookbook") }],
            },
          },
          { ...bi("COLLECTIONS", "المجموعات"), to: "collections" },
          {
            ...bi("ABOUT", "من نحن"),
            to: masarLink("about"),
            menu: {
              kind: "links",
              look: "list",
              links: [
                { id: "masar-nav-about", label: bi("About us", "من نحن"), link: masarLink("about") },
                { id: "masar-nav-lookbook", label: bi("Lookbook", "دفتر الإطلالات"), link: masarLink("lookbook") },
                { id: "masar-nav-stories", label: bi("Stories", "المدونة"), link: masarLink("stories") },
                { id: "masar-nav-stores", label: bi("Our stores", "فروعنا"), link: masarLink("stores") },
                { id: "masar-nav-contact", label: bi("Contact us", "تواصل معنا"), link: masarLink("contact") },
              ],
            },
          },
        ]
      : [
          { ...bi("SHOP", "تسوّق"), to: "products" },
          { ...bi("CATEGORIES", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("ABOUT", "من نحن"), to: "story" },
          { ...bi("CONTACT", "تواصل معنا"), to: "footer" },
        ],
  };
  /* the sample menu already lists the kinds, so the phone menu does not name them twice */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameColor: MASAR_RED, nameFont: "newsreader", nameSize: 40 };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); a store without the offer does not show that line */
  c.announcement = {
    show: true,
    motion: "fade",
    seconds: 5,
    messages: [
      { text: bi("Sale: selected pieces at lower prices", "تنزيلات: قطع مختارة بأسعار أقل"), link: "products", color: MASAR_INK, textColor: "#ffffff" },
      { text: bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), link: "products", color: MASAR_INK, textColor: "#ffffff" },
    ].slice(S ? 0 : 1),
  };
  c.cards = { ...c.cards, style: "flat", image: "portrait", info: "row", add: "hover", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "open" };
  c.productPage = { style: "editorial" };
  c.categoryPage = { ...c.categoryPage, titleSize: 36, titleAlign: "start", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: PAPER, text: MASAR_INK, showLogo: true, showLinks: true, showContact: true, showSocial: true, showLanguage: S, backToTop: true, sizes: { title: 12, text: 13, name: 40 } };
  c.footer.about = S ? bi("Street clothes, shoes and boards.", "ملابس شارع وأحذية وألواح تزلج.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `masar-foot-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    {
      id: "masar-shop",
      kind: "custom",
      visible: true,
      title: bi("SHOP", "تسوّق"),
      links: [
        link("all", bi("All products", "كل المنتجات"), "products"),
        ...(S ? Object.entries(KIND).map(([k, t]) => link(k, t, kind(t))) : [link("picks", bi("Featured", "منتجات مختارة"), "bestsellers"), link("story", bi("Our story", "قصتنا"), "story")]),
      ],
    },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "masar-info",
      kind: "custom",
      visible: true,
      title: bi("INFORMATION", "معلومات"),
      links: [
        link("returns", bi("Return policy", "سياسة الإرجاع"), masarLink("returns")),
        link("privacy", bi("Privacy policy", "سياسة الخصوصية"), masarLink("privacy")),
        link("terms", bi("Terms of service", "الشروط والأحكام"), masarLink("terms")),
        link("faq", bi("Questions", "الأسئلة الشائعة"), masarLink("faq")),
        link("contact", bi("Contact us", "تواصل معنا"), masarLink("contact")),
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  const slide = (f: string, title?: Bi, subtitle?: Bi, x = 0) => ({ kind: "image" as const, color: "", image: photo(f), pos: { x, y: 0, zoom: 1 }, ...(S && title ? { title, subtitle } : {}) });
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      textPos: "bottom-start",
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("Loose fits for\nthe street", "قصّات واسعة\nللشارع") : bi("Find your\nnext one", "اختر\nقطعتك القادمة"),
      subtitle: S ? bi("Shirts, jeans and shoes that are easy to wear every day.", "قمصان وجينزات وأحذية مريحة لكل يوم.") : bi("New pieces, ready to order", "قطع جديدة جاهزة للطلب"),
      button: bi("SHOP ALL", "تسوّق الكل"),
      link: "products",
      backgrounds: [
        slide("camera", undefined, undefined, -18),
        slide("bowl", bi("Boards for\nbeginners and up", "ألواح للمبتدئين\nوالمحترفين"), bi("Longboards and cruisers, ready to ride.", "ألواح طويلة وقصيرة جاهزة للركوب.")),
        slide("park", bi("Shoes with\na strong sole", "أحذية\nبنعل متين"), bi("Canvas shoes in simple colours.", "أحذية قماشية بألوان بسيطة.")),
      ],
      sizes: { title: 52, subtitle: 14, button: 12 },
      autoplay: true,
      seconds: 6,
      showCards: false,
    },
  };

  const row = { columns: 4, phoneColumns: 2, arrange: "slide" } as const;
  const products: SectionConfig = { id: "products", type: "products", visible: true, titleLook: { eyebrow: bi("LATEST ARRIVALS", "وصل حديثًا") }, settings: { title: S ? bi("Matching pieces", "قطع متناسقة") : bi("Our products", "منتجاتنا"), ...row, showFilters: false, limit: S ? 6 : 8 } };

  /* a photo across the page with its words low in the middle */
  const wide = (id: string, b: Pick<Banner, "image" | "title" | "text" | "button" | "link"> & Partial<Banner>): SectionConfig => ({
    id,
    type: "banners",
    visible: true,
    settings: { height: "tall", items: [{ eyebrow: NONE, variant: "photo", panel: "none", position: "center", buttonStyle: "filled", accent: "#f5f5f5", titleColor: "#ffffff", textColor: "#ffffff", eyebrowColor: "#ffffff", eyebrowSize: 12, titleSize: 36, textSize: 14, ...b }] },
  });
  const campaign = wide("campaign", {
    image: photo("road"),
    title: S ? bi("The longboard edit", "مجموعة الألواح الطويلة") : bi("New in", "وصل حديثًا"),
    text: S ? bi("Long boards and the clothes that go with them.", "ألواح طويلة والملابس التي تناسبها.") : bi("Take a look at our latest products.", "ألقِ نظرة على أحدث منتجاتنا."),
    button: bi("EXPLORE", "اكتشف"),
    link: "products",
    titleSize: 52,
  });

  const tiles = (id: string, title: Bi, eyebrow: Bi, items: Tile[], columns: 3 | 4, extra: { auto?: boolean; nameLook?: "under" | "shade" } = {}): SectionConfig => ({ id, type: "tiles", visible: true, titleLook: { eyebrow }, settings: { title, columns, style: "classic", nameLook: "under", items, ...extra } });
  /* on his store the row shows his own categories */
  const collections = tiles(
    "collections",
    bi("Shop by category", "تسوّق حسب القسم"),
    bi("COLLECTIONS", "الأقسام"),
    S
      ? [
          { image: photo("rack"), label: KIND.tops, text: bi("Printed shirts and plain tees in light cotton.", "قمصان مطبوعة وتيشيرتات سادة من القطن الخفيف."), button: bi("SHOP SHIRTS", "تسوّق القمصان"), link: kind(KIND.tops) },
          { image: photo("denim"), label: KIND.bottoms, text: bi("Jeans, camo trousers and skirts.", "جينزات وبناطيل مموّهة وتنانير."), button: bi("SHOP BOTTOMS", "تسوّق البناطيل"), link: kind(KIND.bottoms) },
          { image: photo("puddle"), label: KIND.shoes, text: bi("Canvas shoes for every day.", "أحذية قماشية لكل يوم."), button: bi("SHOP SHOES", "تسوّق الأحذية"), link: kind(KIND.shoes) },
          { image: photo("board-evening"), label: KIND.boards, text: bi("Longboards and cruisers, ready to ride.", "ألواح طويلة وقصيرة جاهزة للركوب."), button: bi("SHOP BOARDS", "تسوّق الألواح"), link: kind(KIND.boards) },
        ]
      : [],
    /* three: this theme draws the categories as wide rows (sections.tsx Tiles, "widerows") */
    3,
    { auto: true },
  );

  /* his own pictures: until he adds them only the designer shows this row */
  const limited = tiles(
    "limited",
    S ? bi("Shop limited edition", "تسوّق الإصدار المحدود") : bi("Our picks", "اختياراتنا"),
    S ? bi("SMALL RUNS", "كميات قليلة") : NONE,
    S
      ? [
          { image: photo("shirt"), label: bi("Printed shirts", "قمصان مطبوعة"), text: bi("One print, made in a small number.", "رسمة واحدة بكمية قليلة."), link: kind(KIND.tops) },
          { image: photo("board-flower"), label: bi("Painted boards", "ألواح مرسومة"), text: bi("Bright colours under your feet.", "ألوان زاهية تحت قدميك."), link: kind(KIND.boards) },
          { image: photo("tee-stripe"), label: bi("Striped tees", "تيشيرتات مخططة"), text: bi("Thin lines on soft cotton.", "خطوط رفيعة على قطن ناعم."), link: kind(KIND.tops) },
        ]
      : [],
    3,
  );

  const bestsellers: SectionConfig = { id: "bestsellers", type: "featured", visible: true, titleLook: { eyebrow: S ? bi("BESTSELLERS", "الأكثر مبيعًا") : NONE }, settings: { title: S ? bi("What people buy most", "ما يشتريه الناس أكثر") : bi("Featured products", "منتجات مختارة"), count: S ? 6 : 8, ...(S ? { source: "picked" as const, productIds: [-6, -8, -4, -3, -2, -5, -1, -7] } : { source: "pinned" as const }), ...row } };

  /* a wide photo with a dark panel beside it */
  const offer: SectionConfig = {
    id: "offer",
    type: "hero",
    visible: true,
    settings: {
      layout: "split",
      fullWidth: true,
      photo: photo("city"),
      photoSide: "start",
      panelColor: MASAR_INK,
      title: S ? bi("Lower prices on selected pieces", "أسعار أقل على قطع مختارة") : bi("Have a look around", "تصفّح على مهلك"),
      subtitle: S ? bi("See what is on sale now.", "شاهد القطع المخفّضة الآن.") : bi("Pick what suits you, and ask us about anything.", "اختر ما يناسبك، واسألنا عن أي شيء."),
      button: S ? bi("SHOP SALE", "تسوّق التنزيلات") : bi("SHOP NOW", "تسوّق الآن"),
      link: "products",
      backgrounds: [{ kind: "color", color: MASAR_INK, image: "" }],
      sizes: { title: 36, subtitle: 14, button: 12 },
      autoplay: false,
      seconds: 6,
      showCards: false,
    },
  };

  const trending = tiles(
    "trending",
    S ? bi("Trending street style", "الرائج في ملابس الشارع") : bi("Our collections", "مجموعاتنا"),
    S ? bi("FEATURED COLLECTIONS", "مجموعات مختارة") : NONE,
    S
      ? [
          { image: photo("rail"), label: bi("Layers", "طبقات"), text: bi("Shirts and jackets to wear over each other.", "قمصان وسترات تُلبس فوق بعضها."), link: kind(KIND.tops) },
          { image: photo("wire"), label: bi("Everyday shoes", "أحذية كل يوم"), text: bi("Simple pairs that go with everything.", "أحذية بسيطة تناسب كل شيء."), link: kind(KIND.shoes) },
        ]
      : [],
    3,
    { nameLook: "shade" },
  );

  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    settings: {
      eyebrow: bi("OUR STORY", "قصتنا"),
      title: S ? bi("A small store that started with one rail of shirts", "متجر صغير بدأ بعلّاقة قمصان واحدة") : bi("Our story", "قصتنا"),
      body: S ? bi("We choose clothes, shoes and boards that last, and we wear them ourselves first.", "نختار ملابس وأحذية وألواحًا تدوم، ونجرّبها بأنفسنا أولًا.") : bi("We choose each product with care and answer your questions ourselves. Have a look around, and write to us if you need help.", "نختار كل منتج بعناية ونرد على أسئلتكم بأنفسنا. تصفّحوا على مهلكم، واكتبوا لنا إن احتجتم إلى مساعدة."),
      align: "start",
      tint: false,
      image: photo("wardrobe"),
      imageSide: "start",
      sizes: { title: 36, body: 14, button: 12 },
      button: S ? bi("READ ABOUT US", "اقرأ عنّا") : bi("SHOP NOW", "تسوّق الآن"),
      link: S ? masarLink("about") : "products",
    },
  };

  const season = wide("season", {
    image: photo("pier"),
    eyebrow: S ? bi("SEASONAL LOOKS", "إطلالات الموسم") : NONE,
    title: S ? bi("The warm season", "الموسم الدافئ") : bi("For every day", "لكل يوم"),
    text: S ? bi("Light pieces for long days outside.", "قطع خفيفة للأيام الطويلة في الخارج.") : bi("Simple pieces you will come back to.", "قطع بسيطة تعود إليها دائمًا."),
    button: bi("SHOP NOW", "تسوّق الآن"),
    link: "products",
  });

  const stories = tiles(
    "stories",
    bi("From our blog", "من مدونتنا"),
    bi("STORIES", "المدونة"),
    [
      { image: photo("board-green"), label: bi("How to choose your first board", "كيف تختار لوحك الأول"), text: bi("Soft wheels or hard ones, long or short.", "عجلات لينة أم صلبة، طويل أم قصير."), link: masarLink("stories") },
      { image: photo("jeans-cuffed"), label: bi("Three ways to cuff jeans", "ثلاث طرق لثني الجينز"), text: bi("One fold, two folds, or none.", "ثنية واحدة أو اثنتان أو بلا ثني."), link: masarLink("stories") },
      { image: photo("street"), label: bi("Keep canvas shoes clean", "حافظ على حذائك القماشي نظيفًا"), text: bi("Cold water, a brush and some time.", "ماء بارد وفرشاة وبعض الوقت."), link: masarLink("stories") },
      { image: photo("trousers"), label: bi("What to wear with camo", "ماذا تلبس مع المموّه"), text: bi("Keep everything else plain.", "اجعل بقية القطع سادة."), link: masarLink("stories") },
    ],
    4,
  );

  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: {
      title: bi("Newsletter", "النشرة البريدية"),
      accentWord: NONE,
      text: bi("Hear about new products first.", "اعرف عن المنتجات الجديدة أولًا."),
      button: bi("SUBSCRIBE", "اشتراك"),
      placeholder: bi("E-mail", "البريد الإلكتروني"),
      thanks: bi("You are subscribed. Thank you.", "تم اشتراكك. شكرًا لك."),
      background: "",
      accent: "",
      buttonColor: MASAR_INK,
      inFooter: true,
    },
  };

  c.sections = [hero, products, campaign, collections, limited, bestsellers, offer, trending, story, season, ...(S ? [stories] : []), newsletter];

  /* under a product and a category of the sample store (these blocks are never put on a merchant's store: they stay his) */
  if (S)
    c.pageBlocks = {
      product: [
        { ...story, id: "masar-product-story" } as SectionConfig,
        { ...limited, id: "masar-product-limited" } as SectionConfig,
        { ...season, id: "masar-product-season" } as SectionConfig,
      ],
      category: [{ id: "masar-category-words", type: "text", visible: true, settings: { title: NONE, body: bi("Clothes, shoes and boards for every day in the city.", "ملابس وأحذية وألواح لكل يوم في المدينة."), align: "center", tint: false } }],
    };
  return c;
}

/** The made-up pieces a Masar preview is shown with (photos in public/demo/masar) */
export function masarProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const mk = (n: number, file: string, en: string, ar: string, price: number, cat: Bi, hue: number, extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(en, ar),
    category: L(cat.en, cat.ar),
    price,
    sale: null,
    featured: true,
    quantity: 10,
    hue,
    image: `/demo/masar/${file}.jpg`,
    ...extra,
  });
  return [
    mk(1, "board-long", "Longboard", "لوح طويل", 58, KIND.boards, 40),
    mk(2, "shoes-blue", "Canvas shoes", "حذاء قماشي", 24, KIND.shoes, 215),
    mk(3, "trousers-camo", "Camo trousers", "بنطلون مموّه", 26, KIND.bottoms, 350, { sale: 19 }),
    mk(4, "board-green", "Cruiser board", "لوح قصير", 46, KIND.boards, 130),
    mk(5, "tee-stripe", "Striped tee", "تيشيرت مخطط", 14, KIND.tops, 0),
    mk(6, "jeans-blue", "Blue jeans", "جينز أزرق", 28, KIND.bottoms, 215),
    mk(7, "skirt-black", "Black skirt", "تنورة سوداء", 18, KIND.bottoms, 160),
    mk(8, "shirt-print", "Printed shirt", "قميص مطبوع", 22, KIND.tops, 230, { quantity: 3 }),
  ];
}
