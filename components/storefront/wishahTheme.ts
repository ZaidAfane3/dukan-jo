import type { Lang } from "../content";
import type { Banner, Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig } from "./config";
import { categoryLink } from "./categoryLinks";
import { wishahLink } from "./wishahPages";
import type { StoreProduct } from "./useStoreData";

/* "Wishah" (وشاح, a scarf): a calm everyday store for abayas and scarves. White page, near-black text and one olive-beige used
   for every button, a header of two rows (the name, a wide search bar and the basket, then the links under them), a dark cover,
   a thin moving line of words, portrait cards with an outlined add button, three category pictures, a tinted band of tabs, a
   band that says models are found by their number, a dark full-width picture over a dark row of promises, and an olive footer.
   Everything of this theme is in this file, wishahPages.ts and public/demo/wishah: a fix for it never touches the designer,
   the default design or another theme.

   Its pictures are made by AI or drawn for Bastah and show no real person or brand (public/demo/wishah/SOURCES.md). A merchant gets
   only the stone walls, as his store may sell anything; with `samples` the abayas, categories and words of a made-up store
   are filled in (previews), in the feminine in Arabic as such a store speaks. Every button leads to a part of the home page,
   a category of the made-up store or a page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });

/* one olive for the buttons and the footer; the words on it are white (theme.fx whiteInk) */
export const WISHAH_OLIVE = "#87806d";
const FOOTER = "#87806d";
export const WISHAH_INK = "#231f1e";
const WHITE = "#ffffff";
const RIBBON = "#806f68";
const SEARCH = "#9f947a";
const TINT = "#f7f6f5";
const DARK = "#242424";
const SALE = "#a11d1d";

/** The categories of the made-up store, in both languages */
const KINDS: Record<"black" | "color" | "winter" | "scarves", [string, string]> = {
  black: ["Black abayas", "العبايات السوداء"],
  color: ["Colored abayas", "العبايات الملونة"],
  winter: ["Winter abayas", "العبايات الشتوية"],
  scarves: ["Scarves", "الأوشحة"],
};
type Kind = keyof typeof KINDS;
/** The products of each category, in the order of the tabs (see wishahProducts) */
const KIND_IDS: Record<Kind, number[]> = { black: [-1, -2, -3, -4], color: [-5, -6, -7, -8], winter: [-9, -10], scarves: [-11, -12, -13, -14] };

export function wishahConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const NONE = bi("", "");
  /* a category of the made-up store, by its name in the page's language; his own store: all the products */
  const kind = (k: Kind) => (S ? categoryLink(L(...KINDS[k])) : "products");
  const photo = (f: string) => `/demo/wishah/${f}.jpg`;
  const shopNow = S ? bi("Shop now", "تسوّقي الآن") : bi("Shop now", "تسوّق الآن");

  c.theme = { ...c.theme, primary: WISHAH_OLIVE, background: WHITE, text: WISHAH_INK, titleColor: "", radius: "md", font: "vazir", headingFont: "vazir", accent: WISHAH_OLIVE, titleStyle: "bold", titleAlign: "center", hairlines: false, spacing: "airy", buttonShape: "round", buttonColor: WISHAH_OLIVE, saleColor: SALE, sectionTitleSize: 36, reveal: true, fx: ["buyRow", "zoom", "shade", "phoneMenu", "ownInk", "flush", "titleLine", "pillTabs", "bottomBar", "plainOffers", "cartInk", "bareIcons", "pillAdd", "evenWords", "whiteInk", "wishah", "cartPick"] };
  c.texture = { pattern: "none", watermark: NONE };
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true };
  /* the "button" header is the one with a wide search bar in the first row and the links in a row of their own under it */
  c.nav = {
    style: "button",
    searchLook: "bar",
    searchSize: "medium",
    searchPlace: "middle",
    suggest: true,
    cartTotal: true,
    links: S
      ? [
          { ...bi("Categories", "التصنيفات"), to: "products", menu: { kind: "categories", pictures: true, counts: true } },
          { ...bi("About us", "من نحن"), to: wishahLink("about") },
          { ...bi("Size guide", "دليل المقاسات"), to: wishahLink("sizes") },
          { ...bi("Delivery", "الشحن والتوصيل"), to: wishahLink("delivery") },
          { ...bi("Customer care", "خدمة العملاء"), to: wishahLink("contact") },
        ]
      : [
          { ...bi("Categories", "التصنيفات"), to: "products", menu: { kind: "categories", pictures: true, counts: true } },
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Questions", "الأسئلة"), to: "questions" },
          { ...bi("Customer care", "خدمة العملاء"), to: "footer" },
        ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "start", nameColor: WISHAH_INK, nameSize: 28 };
  c.announcement = { ...c.announcement, show: false };
  /* a portrait picture with no box around it, the name, the price, then the wide outlined button */
  c.cards = { ...c.cards, style: "flat", image: "portrait", info: "stack", add: "wide", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: false, showColours: true, hoverImage: false, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true, few: 5 };
  c.categoryPage = { ...c.categoryPage, titleSize: 32, titleAlign: "start", rows: "start" };

  c.footer = { ...c.footer, style: "full", background: FOOTER, text: WHITE, showLogo: true, showLinks: true, showContact: true, showSocial: true, backToTop: true, sizes: { title: 20, text: 15, name: 28 } };
  c.footer.about = S ? bi("Abayas and scarves for every day, cut in small runs and shortened to your length.", "عبايات وأوشحة لكل يوم، نخيطها بكميات قليلة ونعدّلها على طولك.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `wishah-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "wishah-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Important links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store "Important links" is his own pages' column */
      links: [
        link("shop", bi("All products", "كل المنتجات"), "products"),
        link("about", bi("About us", "من نحن"), wishahLink("about")),
        link("sizes", bi("Size guide", "دليل المقاسات"), wishahLink("sizes")),
        link("tailoring", bi("Made to your length", "تعديل الطول"), wishahLink("tailoring")),
        link("care", bi("Fabrics and care", "الأقمشة والعناية"), wishahLink("care")),
      ],
    },
    {
      id: "wishah-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "المساعدة"),
      links: [
        link("faq", bi("Questions", "الأسئلة الشائعة"), wishahLink("faq")),
        link("delivery", bi("Shipping and delivery", "الشحن والتوصيل"), wishahLink("delivery")),
        link("returns", bi("Exchanges and returns", "الاستبدال والإرجاع"), wishahLink("returns")),
        link("privacy", bi("Privacy policy", "سياسة الخصوصية"), wishahLink("privacy")),
        link("terms", bi("Terms of sale", "شروط البيع"), wishahLink("terms")),
        link("contact", bi("Contact us", "تواصل معنا"), wishahLink("contact")),
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      box: { height: 742 },
      textPos: "bottom-start",
      eyebrow: S ? bi("Winter collection", "كولكشن الشتاء") : bi("New collection", "التشكيلة الجديدة"),
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("Quiet abayas\nfor busy days", "عبايات هادئة\nلأيام مزدحمة") : bi("Simple pieces\nyou will wear often", "قطع بسيطة\nستعود إليها دائمًا"),
      subtitle: S ? bi("Crepe, linen, satin and wool, in lengths from 52 to 58.", "كريب وكتان وساتان وصوف، بمقاسات من ٥٢ إلى ٥٨.") : bi("Look around at your own pace, and ask us anything before you buy.", "تصفّح على مهلك، واسألنا عن أي شيء قبل أن تشتري."),
      button: shopNow,
      link: "products",
      backgrounds: [{ kind: "image", color: "", image: photo(S ? "cover" : "cover-plain"), pos: { x: 0, y: 0, zoom: 1 } }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      shade: true,
      orbs: false,
      sizes: { title: 60, subtitle: 17, eyebrow: 16, button: 16 },
      colors: { title: WHITE, subtitle: WHITE, eyebrow: WHITE },
    },
  };

  const ribbon: SectionConfig = {
    id: "welcome",
    type: "ribbon",
    visible: true,
    settings: {
      items: S
        ? [bi("Welcome to Wishah", "أهلًا بكِ في وشاح"), bi("We shorten your abaya at no cost", "نقصّر عبايتك دون تكلفة"), bi("Exchange within 14 days", "استبدال خلال ١٤ يومًا")]
        : [bi("Welcome to our store", "أهلًا بكم في متجرنا"), bi("New arrivals", "وصل حديثًا"), bi("Something for every day", "لكل يوم ما يناسبه")],
      background: RIBBON,
      color: WHITE,
      motion: "move",
      speed: "slow",
      size: 15,
    },
  };

  /* four pieces first; on his store the products he pinned (none: only the designer shows the place) */
  const season: SectionConfig = { id: "season", type: "featured", visible: true, settings: { title: bi("New this season", "جديد الموسم"), count: 4, columns: 4, phoneColumns: 2, arrange: "rows", ...(S ? { source: "picked" as const, productIds: [-6, -4, -7, -1] } : { source: "pinned" as const }) } };

  const banner = (f: string, title: Bi, text: Bi, to: string, button = shopNow): Banner => ({ image: photo(f), variant: "photo", panel: "none", position: "bottom-start", buttonStyle: "outline", accent: WHITE, eyebrow: NONE, title, text, button, link: to, titleColor: WHITE, textColor: WHITE, titleSize: 30 });
  const kindBanner = (f: string, k: Kind, text: Bi) => banner(f, bi(...KINDS[k]), text, kind(k));
  const categories: SectionConfig = {
    id: "categories",
    type: "banners",
    visible: true,
    settings: {
      height: "normal",
      items: S
        ? [kindBanner("tile-black", "black", bi("For work and every day", "للدوام ولكل يوم")), kindBanner("tile-color", "color", bi("Sand, olive and blue-gray", "رملي وزيتي ورمادي مزرق")), kindBanner("tile-winter", "winter", bi("Warm wool, wide sleeves", "صوف دافئ وأكمام واسعة"))]
        : [
            banner("tile-plain-one", bi("New arrivals", "وصل حديثًا"), bi("Take a look at our latest products.", "ألقِ نظرة على أحدث منتجاتنا."), "products"),
            banner("tile-plain-two", bi("Best sellers", "الأكثر مبيعًا"), bi("Browse everything we have.", "تصفّح كل ما لدينا."), "products"),
            banner("tile-plain-three", bi("For every day", "لكل يوم"), bi("Find what suits you.", "اختر ما يناسبك."), "products"),
          ],
    },
  };

  const row = (id: string, title: Bi, productIds: number[], eyebrow?: Bi): SectionConfig => ({ id, type: "collection", visible: true, ...(eyebrow ? { titleLook: { align: "start" as const, eyebrow } } : {}), settings: { title, productIds: S ? productIds : [], count: 4, columns: 4, phoneColumns: 2, arrange: "rows", link: "products" } });
  const winter = row("winter", bi("Winter collection", "كولكشن الشتاء"), [-9, -10, -4, -6], S ? bi("Wool and heavy linen", "صوف وكتان ثقيل") : undefined);

  /* the kinds as tabs over the grid; his own store starts with all his products */
  const tabs = (Object.keys(KINDS) as Kind[]).map((k) => ({ key: k, label: bi(...KINDS[k]), source: "picked" as const, productIds: KIND_IDS[k] }));
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    bg: TINT,
    settings: { title: S ? NONE : bi("Our products", "منتجاتنا"), columns: 4, phoneColumns: 2, arrange: "rows", showFilters: true, limit: 8, ...(S ? { tabName: bi("All", "الكل"), tabs } : {}) },
  };

  /* a band with its own wide search bar (theme.fx wishah, sections.tsx TextBlock), which opens the store's search */
  const model: SectionConfig = {
    id: "model",
    type: "text",
    visible: true,
    bg: SEARCH,
    settings: {
      title: bi("Looking for something?", "تبحث عن شيء معيّن؟"),
      body: NONE,
      align: "center",
      tint: false,
      sizes: { title: 36, body: 17 },
      colors: { title: WHITE, body: WHITE },
    },
  };

  const more: SectionConfig = {
    id: "more",
    type: "banners",
    visible: S,
    settings: {
      height: "normal",
      items: S ? [kindBanner("tile-scarves", "scarves", bi("Cotton, crepe and satin", "قطن وكريب وساتان")), banner("tile-linen", bi("Linen", "الكتان"), bi("Light, for warm days", "خفيف للأيام الدافئة"), kind("color")), banner("tile-satin", bi("Evening", "للمساء"), bi("Black satin with a thin edge", "ساتان أسود بحافة رفيعة"), kind("black"))] : [],
    },
  };

  /* the names of the fabrics set as wordmarks, where other stores put brand logos (none: hidden) */
  const fabric = (f: string, label: Bi) => ({ image: `/demo/wishah/fabric-${f}.png`, label, link: S ? wishahLink("care") : "products" });
  const fabrics: SectionConfig = {
    id: "fabrics",
    type: "tiles",
    visible: S,
    settings: { title: NONE, columns: 6, style: "logos", items: S ? [fabric("crepe", bi("Crepe", "كريب")), fabric("linen", bi("Linen", "كتان")), fabric("satin", bi("Satin", "ساتان")), fabric("wool", bi("Wool", "صوف")), fabric("cotton", bi("Cotton", "قطن")), fabric("chiffon", bi("Chiffon", "شيفون"))] : [] },
  };

  const film: SectionConfig = {
    id: "film",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      box: { height: 900 },
      textPos: "middle",
      eyebrow: NONE,
      title: S ? bi("Made to your length", "مُفصّلة على طولك") : bi("Chosen with care", "مختارة بعناية"),
      subtitle: S ? bi("Tell us your height and we shorten the abaya by hand before it leaves for you.", "أخبرينا بطولك ونقصّر العباية يدويًا قبل أن تخرج إليك.") : bi("Pieces for every day.", "قطع تناسب كل يوم."),
      button: NONE,
      link: "",
      backgrounds: [{ kind: "image", color: "", image: photo(S ? "film" : "film-plain"), pos: { x: 0, y: 0, zoom: 1 } }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      shade: true,
      orbs: false,
      sizes: { title: 36, subtitle: 24 },
      colors: { title: WHITE, subtitle: WHITE },
    },
  };

  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    bg: DARK,
    settings: {
      align: "start",
      border: "none",
      cardBg: DARK,
      items: [
        { icon: "shield", title: S ? bi("Careful sewing", "خياطة متقنة") : bi("Chosen with care", "منتجات مختارة"), desc: S ? bi("Every seam checked", "نفحص كل درزة") : bi("Picked one by one", "قطعة قطعة") },
        { icon: "truck", title: S ? bi("Fast delivery", "توصيل سريع") : bi("Delivery", "التوصيل"), desc: S ? bi("1 working day in Amman", "يوم عمل واحد في عمّان") : bi("To your door", "حتى باب بيتك") },
        { icon: "clock", title: S ? bi("Free shortening", "تقصير مجاني") : bi("Easy to order", "طلب سهل"), desc: S ? bi("Ready in one extra day", "جاهزة بيوم إضافي") : bi("In a few steps", "بخطوات قليلة") },
        { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: S ? bi("With sizes and lengths", "في المقاسات والأطوال") : bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
      ],
    },
  };

  const scarves: SectionConfig = { id: "scarves", type: "featured", visible: S, settings: { title: bi("Scarves to go with them", "أوشحة تكمّلها"), source: "picked", productIds: S ? KIND_IDS.scarves : [], count: 4, columns: 4, phoneColumns: 2, arrange: "rows" } };
  const deals: SectionConfig = { id: "deals", type: "discounts", visible: true, titleLook: { align: "start", eyebrow: S ? bi("While they last", "حتى نفاد الكمية") : NONE }, settings: { title: bi("On sale", "منتجات مخفّضة"), count: 4, columns: 4, phoneColumns: 2, arrange: "rows" } };

  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("The everyday\ncollection", "كولكشن\nالعبايات اليومية") : bi("Our story", "قصتنا"),
      body: S ? bi("Three abayas that carry most of the week: washed linen, black with linen cuffs, and wool for cold mornings. They go with each other's scarves, so getting dressed takes a minute.", "ثلاث عبايات تكفي معظم الأسبوع: كتان مغسول، وأسود بأطراف كتان، وصوف للصباحات الباردة. تتناسق أوشحتها معًا، فلا يأخذ اللبس أكثر من دقيقة.") : bi("We choose each piece with care, and we are happy to help you choose yours. Have a question about a size or a color? Write to us before you order.", "نختار كل قطعة بعناية، ويسعدنا أن نساعدك في اختيار قطعتك. لديك سؤال عن المقاس أو اللون؟ اكتب لنا قبل الطلب."),
      align: "start",
      tint: false,
      button: shopNow,
      link: "products",
      image: photo(S ? "collection" : "tile-plain-one"),
      imageSide: "end",
      sizes: { title: 40 },
    },
  };

  /* the answers are his to write: without samples a row with no answer is not shown to customers */
  const questions: SectionConfig = {
    id: "questions",
    type: "faq",
    visible: true,
    settings: {
      title: bi("Common questions", "الأسئلة الشائعة"),
      firstOpen: false,
      items: [
        { q: bi("How long does delivery take?", "ما مدة توصيل الطلبات؟"), a: S ? bi("One working day in Amman, and 2 to 3 in the other cities.", "يوم عمل واحد في عمّان، ومن يومين إلى ثلاثة في باقي المدن.") : NONE },
        { q: bi("How can I pay?", "ما طرق الدفع المتاحة؟"), a: S ? bi("Cash when it arrives, or the ways shown at checkout.", "نقدًا عند الاستلام، أو بالطرق التي تظهر عند إتمام الطلب.") : NONE },
        { q: bi("Can I cancel my order?", "هل يمكنني إلغاء الطلب؟"), a: S ? bi("Yes, until it leaves us. After that you can exchange it within 14 days.", "نعم، قبل أن يخرج من عندنا. وبعدها يمكنك الاستبدال خلال ١٤ يومًا.") : NONE },
      ],
    },
  };

  /* his own categories with their pictures, filled by themselves (the sample has its three category banners) */
  const kinds: SectionConfig = { id: "kinds", type: "tiles", visible: true, settings: { auto: true, title: bi("Shop by category", "تسوّق حسب القسم"), columns: 4, style: "classic", nameLook: "under", items: [] } };

  c.sections = [hero, ribbon, ...(S ? [] : [kinds]), season, categories, winter, products, model, more, fabrics, film, perks, scarves, deals, story, questions];
  return c;
}

/** The made-up abayas and scarves a Wishah preview is shown with (pictures in public/demo/wishah). */
export function wishahProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const pic = (f: string) => `/demo/wishah/${f}.jpg`;
  const mk = (n: number, f: string, kind: Kind, name: [string, string], notes: [string, string], price: number, description: [string, string], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(...name),
    notes: L(...notes),
    description: L(...description),
    category: L(...KINDS[kind]),
    price,
    sale: null,
    featured: false,
    quantity: 24,
    hue: 40,
    image: pic(f),
    images: [pic(f)],
    /* an abaya's size is its length in inches; a scarf has one size */
    ...(kind === "scarves" ? {} : { sizes: ["52", "54", "56", "58"].map((s) => ({ name: s, quantity: 6 })) }),
    ...extra,
  });
  const isNew = { badge: L("New", "جديد") };
  return [
    mk(1, "abaya-black-diamond", "black", ["Diamond cuff abaya", "عباية مطرّزة"], ["Black crepe, embroidered cuffs", "كريب أسود بأكمام مطرّزة"], 58, ["Soft black crepe with a wide band of diamonds on each cuff and a thin zigzag down the front. The embroidery is on the fabric, not printed.", "كريب أسود ناعم مع شريط عريض من المعيّنات على كل كم وخط متعرّج رفيع على الواجهة. التطريز على القماش وليس طباعة."], isNew),
    mk(2, "abaya-black-plain", "black", ["Satin evening abaya", "عباية ساتان"], ["Black satin, thin beige edge", "ساتان أسود بحافة بيج رفيعة"], 64, ["Heavy satin that falls straight and catches the light. A thin beige edge runs down the front and around the cuffs.", "ساتان ثقيل ينسدل باستقامة ويعكس الضوء. حافة بيج رفيعة على الواجهة وحول الأكمام."]),
    mk(3, "abaya-black-olive", "black", ["Olive sleeve abaya", "عباية بكم زيتي"], ["Black crepe with olive sleeves", "كريب أسود بأكمام زيتية"], 49, ["A black body with olive sleeves, finished with a beige band at the wrist.", "جسم أسود وأكمام زيتية، تنتهي بشريط بيج عند المعصم."], { sale: 42 }),
    mk(4, "abaya-black-stitch", "black", ["Linen cuff abaya", "عباية بطرف كتان"], ["Black linen blend, hand stitch", "مزيج كتان أسود بغرزة يدوية"], 55, ["A black linen blend with washed linen cuffs and a line of white hand stitching from the neck to the hem.", "مزيج كتان أسود بأطراف من الكتان المغسول وخط من الغرز البيضاء اليدوية من الرقبة إلى الأسفل."]),
    mk(5, "abaya-sand-linen", "color", ["Sand linen abaya", "عباية كتان رملي"], ["Washed linen, leaf embroidery", "كتان مغسول بتطريز أوراق"], 52, ["Washed linen in a warm sand color, with small leaves embroidered along the front and the cuffs. Light on hot days.", "كتان مغسول بلون رملي دافئ، مع أوراق صغيرة مطرّزة على الواجهة والأكمام. خفيف في الأيام الحارة."], isNew),
    mk(6, "abaya-mocha-band", "color", ["Mocha band abaya", "عباية موكا"], ["Mocha linen, white sleeve band", "كتان موكا بشريط أبيض"], 48, ["Mocha linen with one white band across each sleeve and a row of white stitches beside the opening.", "كتان بلون الموكا مع شريط أبيض على كل كم وصف من الغرز البيضاء بجانب الفتحة."]),
    mk(7, "abaya-olive", "color", ["Olive crepe abaya", "عباية زيتية"], ["Olive crepe, zigzag cuffs", "كريب زيتي بأكمام متعرّجة"], 45, ["Muted olive crepe with a light zigzag at the cuffs. Hardly needs an iron.", "كريب زيتي هادئ بتطريز متعرّج فاتح عند الأكمام. نادرًا ما يحتاج كيًّا."], { sale: 38 }),
    mk(8, "abaya-blue-gray", "color", ["Blue-gray crepe abaya", "عباية رمادية"], ["Blue-gray crepe, cream edge", "كريب رمادي مزرق بحافة كريمية"], 45, ["A soft blue-gray with a cream edge all the way around. It goes with black and with white.", "رمادي مزرق ناعم بحافة كريمية من كل جانب. يناسب الأسود والأبيض."]),
    mk(9, "abaya-wool-charcoal", "winter", ["Charcoal wool abaya", "عباية صوف فحمي"], ["Wool blend, cream cuffs", "مزيج صوف بأكمام كريمية"], 78, ["A warm wool blend in charcoal, with cream cuffs and a cream band down the front. Wide enough for a sweater under it.", "مزيج صوف دافئ بلون الفحم، بأكمام كريمية وشريط كريمي على الواجهة. واسعة تكفي لكنزة تحتها."], isNew),
    mk(10, "abaya-wool-brown", "winter", ["Brown wool abaya", "عباية صوف بني"], ["Wool blend, embroidered cuffs", "مزيج صوف بأكمام مطرّزة"], 82, ["Warm brown wool blend with cream diamonds at the cuffs and a line of stitching down the front.", "مزيج صوف بني دافئ مع معيّنات كريمية عند الأكمام وخط من الغرز على الواجهة."], { sale: 69, quantity: 4, sizes: ["52", "54", "56", "58"].map((s) => ({ name: s, quantity: 1 })) }),
    mk(11, "scarf-beige", "scarves", ["Beige cotton scarf", "وشاح قطن بيج"], ["Soft cotton, 180 x 75 cm", "قطن ناعم، ١٨٠ × ٧٥ سم"], 9, ["Soft cotton that stays in place without pins. 180 by 75 cm.", "قطن ناعم يثبت دون دبابيس. ١٨٠ × ٧٥ سم."]),
    mk(12, "scarf-black", "scarves", ["Black crepe scarf", "وشاح كريب أسود"], ["Matte crepe, 180 x 75 cm", "كريب مطفي، ١٨٠ × ٧٥ سم"], 8, ["The black one you reach for every morning: matte crepe that does not slip. 180 by 75 cm.", "الأسود الذي تختارينه كل صباح: كريب مطفي لا ينزلق. ١٨٠ × ٧٥ سم."]),
    mk(13, "scarf-olive", "scarves", ["Olive cotton scarf", "وشاح قطن زيتي"], ["Soft cotton, 180 x 75 cm", "قطن ناعم، ١٨٠ × ٧٥ سم"], 9, ["The same soft cotton in olive, made to go with the olive crepe abaya. 180 by 75 cm.", "القطن الناعم نفسه بلون زيتي، ليتناسق مع العباية الزيتية. ١٨٠ × ٧٥ سم."], { sale: 7 }),
    mk(14, "scarf-print", "scarves", ["Striped satin scarf", "وشاح ساتان مخطط"], ["Light satin, 180 x 75 cm", "ساتان خفيف، ١٨٠ × ٧٥ سم"], 12, ["Light satin with olive and sand stripes, for a plain black abaya. 180 by 75 cm.", "ساتان خفيف بخطوط زيتية ورملية، لعباية سوداء سادة. ١٨٠ × ٧٥ سم."]),
  ];
}
