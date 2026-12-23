import type { Lang } from "../content";
import type { Banner, Bi, SectionConfig, StorefrontConfig, Tile } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import type { StoreProduct } from "./useStoreData";
import { baytiLink, baytiReads } from "./baytiPages";

/* "Bayti" (بيتي, my home): a home supplies and kitchen store. White page, near-black words and one soft green for the buttons.
   A dark moving line on top, a see-through header over a tall photo cover, centred titles, product rows with tabs, photos of
   rooms, a grey band with a row of photos, a green band for one product, photos on half the width beside products, round
   pictures for the categories, reviews, a contact form and a white footer.
   Everything of this theme is in this file, baytiPages.ts and public/demo/bayti: a fix for it never touches the designer, the
   default design or another theme.

   Its photos are listed in public/demo/bayti/SOURCES.md. With `samples` the products, the types' pictures, the reviews and the
   words of a made-up home store are filled in, and its menu opens its sample pages (ThemeInfo opensPages). Without them the
   covers and the photo blocks come along for him to replace, no words name a product, and every link leads to a part of the
   home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/* a sold theme's own colours: the merchant can change each of them in the store designer */
export const BAYTI_GREEN = "#83bc9c";
const INK = "#231f1e";
const SALE = "#f55157";
const BAR = "#1a1a1a";
const GREY = "#f5f5f5";
const WHITE = "#ffffff";
/** The product types of the sample store */
const TYPES = {
  plates: bi("Plates and bowls", "صحون وزبديات"),
  cups: bi("Cups and teapots", "أكواب وأباريق"),
  tools: bi("Kitchen tools", "أدوات المطبخ"),
  candles: bi("Candles", "شموع"),
  vases: bi("Vases and pots", "مزهريات وأصص"),
  chairs: bi("Chairs", "كراسي"),
  sofas: bi("Sofas", "كنب"),
  tables: bi("Tables and lamps", "طاولات وإضاءة"),
};

export function baytiConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/bayti/${f}.jpg`;

  c.theme = { ...c.theme, primary: BAYTI_GREEN, background: WHITE, text: INK, titleColor: INK, radius: "none", font: "rubik", headingFont: "rubik", accent: BAYTI_GREEN, titleStyle: "bold", titleAlign: "center", hairlines: false, spacing: "normal", buttonShape: "slight", reveal: true, fx: ["bayti", "phoneMenu", "bottomBar", "zoom", "ownInk", "lineTabs", "evenCards", "twoLineNames", "bareIcons", "plainOffers", "squareForms", "evenWords", "cartInk", "photoApart", "buyPair"], sectionTitleSize: 24, buttonColor: BAYTI_GREEN, saleColor: SALE };
  c.texture = { pattern: "none", watermark: NONE };
  /* see-through over the cover, solid white once the shopper scrolls and on the other pages. The sample store is written in
     both languages, so it has the language button; on a merchant's store the button follows his own store language */
  c.header = { ...c.header, showMenu: true, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: true, background: WHITE, text: INK };
  /* a link to one of the sample types (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;
  const list = (id: string, ...types: Bi[]) => ({ kind: "links" as const, look: "list" as const, links: types.map((t, i) => ({ id: `bayti-nav-${id}-${i}`, label: t, link: type(t) })) });
  c.nav = {
    style: "links",
    /* the links begin beside the name, the icons stand at the far end */
    place: "start",
    links: S
      ? [
          { ...bi("Table and kitchen", "المائدة والمطبخ"), to: type(TYPES.plates), menu: list("table", TYPES.plates, TYPES.cups, TYPES.tools) },
          { ...bi("Furniture", "أثاث"), to: type(TYPES.sofas), menu: list("furniture", TYPES.sofas, TYPES.chairs, TYPES.tables) },
          { ...bi("Decor", "ديكور"), to: type(TYPES.vases), menu: list("decor", TYPES.vases, TYPES.candles) },
          { ...bi("Rooms", "الغرف"), to: "rooms" },
          { ...bi("Offers", "تخفيضات"), to: "offers" },
          { ...bi("Journal", "المدونة"), to: baytiLink("journal") },
        ]
      : [
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("New", "الجديد"), to: "latest" },
          { ...bi("Contact us", "تواصل معنا"), to: "contact" },
        ],
  };
  /* the sample menu's links are its categories: the phone menu does not list them twice */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  c.identity = { ...c.identity, showLogo: false, align: "start", nameSize: 34 };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); a store without the offer does not show that line */
  const line = (text: Bi, link = "products") => ({ text, link, color: BAR, textColor: WHITE });
  c.announcement = {
    show: true,
    motion: "ticker",
    speed: "slow",
    seconds: 6,
    messages: [
      line(S ? bi("New pieces for the table", "قطع جديدة للمائدة") : bi("Welcome to our store", "أهلًا بك في متجرنا")),
      ...(S ? [line(bi("Return within 14 days", "استرجاع خلال ١٤ يومًا"), baytiLink("returns")), line(bi("Not sure about a size? Ask us", "محتار في القياس؟ اسألنا"), baytiLink("contact"))] : []),
      line(bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`)),
    ],
  };
  /* flat cards: a square photo with the badge on it, the name and the price in the middle, the button always under them; the
     second photo fades in under the mouse */
  c.cards = { ...c.cards, style: "flat", image: "square", info: "center", add: "wide", addColor: BAYTI_GREEN, showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: true, showAdd: true, showNotes: false, showShort: false, hoverImage: true, openPage: true, priceColor: INK };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 48, titleAlign: "center" };
  c.footer = { ...c.footer, style: "full", background: WHITE, text: INK, showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true, sizes: { title: 18, text: 15, name: 30 } };
  c.footer.about = S ? bi("Plates, candles, chairs and lamps for a home that is lived in, at prices for every day.", "صحون وشموع وكراسي وإضاءة لبيت نعيش فيه، بأسعار تناسب كل يوم.") : NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    { id: "contact", kind: "contact", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "bayti-links",
      kind: "custom",
      visible: true,
      title: bi("The store", "المتجر"),
      links: [
        { id: "bayti-links-about", label: bi("About the store", "عن المتجر"), link: baytiLink("about"), visible: true },
        { id: "bayti-links-journal", label: bi("Journal", "المدونة"), link: baytiLink("journal"), visible: true },
        { id: "bayti-links-faq", label: bi("Questions", "الأسئلة الشائعة"), link: baytiLink("faq"), visible: true },
        { id: "bayti-links-contact", label: bi("Contact us", "تواصل معنا"), link: baytiLink("contact"), visible: true },
      ],
    },
    {
      id: "bayti-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "مساعدة"),
      links: [
        { id: "bayti-help-terms", label: bi("Terms of use", "سياسة الاستخدام"), link: baytiLink("terms"), visible: true },
        { id: "bayti-help-delivery", label: bi("Delivery", "التوصيل"), link: baytiLink("delivery"), visible: true },
        { id: "bayti-help-returns", label: bi("Returns", "الاسترجاع"), link: baytiLink("returns"), visible: true },
        { id: "bayti-help-care", label: bi("Care guide", "العناية بالقطع"), link: baytiLink("care"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  const shop = S ? bi("Shop now", "تسوّق الآن") : bi("See the products", "شاهد المنتجات");
  const cover = (f: string) => ({ kind: "image" as const, color: "", image: photo(f), pos: { x: 0, y: 0, zoom: 1 } });

  /* ---- the cover: two photos one after the other, their words in the middle ---- */
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      textPos: "middle",
      orbs: false,
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("A home that feels like you", "بيت يشبهك") : bi("Everything in one place", "كل ما تحتاجه في مكان واحد"),
      subtitle: S ? bi("From the first cup in the morning to the lamp you turn off last.", "من أول فنجان في الصباح إلى آخر مصباح تطفئه في الليل.") : bi("Pieces we chose with care for every day.", "قطع اخترناها بعناية لكل يوم."),
      button: S ? bi("See the collection", "اكتشف التشكيلة") : bi("Shop now", "تسوّق الآن"),
      link: "products",
      backgrounds: [cover("cover"), { ...cover("cover-2"), title: S ? bi("One quiet corner", "ركن هادئ واحد") : bi("Take your time", "خذ وقتك"), subtitle: S ? bi("Chairs, lamps and small tables for the end of the day.", "كراسي وإضاءة وطاولات صغيرة لآخر النهار.") : bi("Look around, and ask us before you buy.", "تصفّح على مهل، واسألنا قبل أن تشتري.") }],
      autoplay: true,
      seconds: 6,
      showCards: false,
      colors: { title: WHITE, subtitle: WHITE, button: INK },
      sizes: { title: 48, subtitle: 20, button: 15 },
    },
  };

  /* ---- the product types: small square pictures. On his store the row shows his own categories, each with a photo of one of its products ---- */
  const tile = (f: string, t: Bi): Tile => ({ image: photo(f), label: t, link: type(t) });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    titleLook: { eyebrow: S ? bi("What we sell", "أقسام المتجر") : NONE, sub: S ? bi("Start with the kind of piece you need.", "ابدأ بنوع القطعة التي تحتاجها.") : bi("Start with what you need.", "ابدأ بما تحتاجه.") },
    settings: { title: bi("Shop by category", "تسوّق حسب القسم"), columns: 8, style: "classic", nameLook: "under", auto: true, items: S ? [tile("kind-plates", TYPES.plates), tile("kind-cups", TYPES.cups), tile("kind-tools", TYPES.tools), tile("kind-candles", TYPES.candles), tile("kind-vases", TYPES.vases), tile("kind-chairs", TYPES.chairs), tile("kind-sofas", TYPES.sofas), tile("kind-tables", TYPES.tables)] : [] },
  };

  /* ---- a sliding row of products; in the sample with tabs ---- */
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    titleLook: { ...(S ? { eyebrow: bi("Used every day", "نستعملها كل يوم") } : {}), sub: S ? bi("The pieces our customers come back for.", "القطع التي يعود إليها عملاؤنا.") : bi("All in one row.", "كلها في صف واحد.") },
    settings: {
      title: S ? bi("Featured products", "منتجاتنا المميزة") : bi("Our products", "منتجاتنا"),
      columns: 5,
      phoneColumns: 2,
      arrange: "slide",
      showFilters: false,
      limit: 10,
      ...(S
        ? {
            source: "picked" as const,
            productIds: [-1, -4, -23, -24, -7, -3, -5],
            tabName: bi("For the table", "للمائدة"),
            tabs: [
              { key: "bayti-t1", label: bi("Chairs and sofas", "كراسي وكنب"), source: "picked" as const, productIds: [-14, -17, -15, -18, -16] },
              { key: "bayti-t2", label: bi("Candles and vases", "شموع ومزهريات"), source: "picked" as const, productIds: [-8, -13, -19, -10, -12, -11, -9] },
            ],
          }
        : {}),
    },
  };

  /* ---- four tall photos with a few words under each (sample only) ---- */
  const way = (f: string, label: Bi, text: Bi, link: string): Tile => ({ image: photo(f), label, text, link });
  const ways: SectionConfig = {
    id: "ways",
    type: "tiles",
    visible: true,
    titleLook: { eyebrow: bi("From order to shelf", "من الطلب إلى الرف"), sub: bi("What happens after you press the button.", "ما الذي يحدث بعد أن تضغط الزر.") },
    settings: {
      title: bi("How we work", "كيف نعمل"),
      columns: 4,
      style: "classic",
      nameLook: "under",
      items: [
        way("way-1", bi("We answer quickly", "نرد بسرعة"), bi("Ask about a size or a color and we answer the same day.", "اسأل عن قياس أو لون ونرد في اليوم نفسه."), baytiLink("contact")),
        way("way-2", bi("We bring it in", "نوصلها إلى الداخل"), bi("Large pieces go to the room you choose, not only to the door.", "القطع الكبيرة تصل إلى الغرفة التي تختارها، لا إلى الباب فقط."), baytiLink("delivery")),
        way("way-3", bi("Easy to use", "سهلة الاستعمال"), bi("Pieces you can wash, move and use every day.", "قطع تغسلها وتنقلها وتستعملها كل يوم."), baytiLink("care")),
        way("way-4", bi("It stays with you", "تبقى معك"), bi("Pieces that can be cleaned and repaired, not thrown away.", "قطع يمكن تنظيفها وإصلاحها بدل رميها."), baytiLink("care")),
      ],
    },
  };

  /* ---- one wide photo across the content ---- */
  const strip = (id: string, f: string, title: Bi, text: Bi, link: string): SectionConfig => ({ id, type: "slides", visible: true, settings: { slides: [{ image: photo(f), link, title, text, button: shop }], autoplay: false, seconds: 6, ratio: "wide" } });
  const strip1 = strip("strip-1", "strip-1", S ? bi("Make room for guests", "جهّز بيتك للضيوف") : bi("Chosen with care", "مختارة بعناية"), S ? bi("Extra chairs, a side table and a warm lamp.", "كراسي إضافية وطاولة جانبية وإضاءة دافئة.") : bi("A few pieces to start with.", "بعض القطع لتبدأ بها."), S ? type(TYPES.chairs) : "products");
  const strip2 = strip("strip-2", "strip-2", bi("Everything on one rug", "كل شيء على سجادة واحدة"), bi("Mix wood, wool and clay in the same room.", "اجمع الخشب والصوف والفخار في غرفة واحدة."), type(TYPES.tables));

  /* ---- the reasons: three white boxes ---- */
  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    settings: {
      align: "center",
      cardBg: WHITE,
      border: "thin",
      borderColor: "#f0f0f0",
      items: [
        { icon: "gift", title: bi("Packed with care", "تغليف بعناية"), desc: S ? bi("Every plate and cup is wrapped on its own, so nothing arrives chipped.", "نغلّف كل صحن وكوب وحده، فلا يصل شيء مكسورًا.") : bi("We pack every order with care.", "نجهّز كل طلب بعناية.") },
        /* on his store this one shows only while he delivers (perkLineWith in sections.tsx) */
        S ? { icon: "chat", title: bi("Help with sizes", "نساعدك في القياس"), desc: bi("Send us your room's measurements and we tell you what fits.", "أرسل لنا قياسات غرفتك ونخبرك بما يناسبها.") } : { icon: "truck", title: bi("To your door", "حتى باب بيتك"), desc: bi("Order in a few steps and we bring it to you.", "اطلب بخطوات قليلة ونوصله إليك.") },
        { icon: "shield", title: bi("Secure payment", "دفع آمن"), desc: bi("Pay the way that suits you.", "ادفع بالطريقة التي تناسبك.") },
      ],
    },
  };

  /* ---- five small squares, each on a pale ground of its own (sample only) ---- */
  const quick: SectionConfig = {
    id: "quick",
    type: "perks",
    visible: true,
    settings: {
      align: "center",
      border: "none",
      items: [
        { icon: "gift", title: bi("Gifts", "هدايا"), desc: NONE },
        { icon: "chat", title: bi("Advice", "استشارة"), desc: NONE },
        { icon: "truck", title: bi("Delivery", "توصيل"), desc: NONE },
        { icon: "clock", title: bi("Hours", "مواعيدنا"), desc: NONE },
        { icon: "shield", title: bi("Safe payment", "دفع آمن"), desc: NONE },
      ],
    },
  };

  /* ---- three photos side by side with a big word (sample only) ---- */
  const word = (f: string, title: Bi, link: string, position: Banner["position"] = "center"): Banner => ({ image: photo(f), title, text: NONE, button: NONE, link, variant: "photo", panel: "none", position, titleColor: WHITE, titleSize: 28 });
  const trio: SectionConfig = { id: "trio", type: "banners", visible: true, settings: { height: "normal", items: [word("trio-1", bi("Vases", "تسوّق المزهريات"), type(TYPES.vases)), word("trio-2", bi("Lamps", "تسوّق الإضاءة"), type(TYPES.tables)), word("trio-3", bi("Chairs", "تسوّق الكراسي"), type(TYPES.chairs))] } };

  /* ---- a grey band: a small line, big words, and a row of photos under them ---- */
  const band: SectionConfig = {
    id: "band",
    type: "text",
    visible: true,
    bg: GREY,
    settings: {
      /* the statement look ends right under its button, for a row on the same band; on his store the band stands alone */
      ...(S ? { style: "statement" as const } : {}),
      align: "center",
      tint: false,
      eyebrow: S ? bi("For every corner", "لكل ركن") : bi("Take a look", "ألقِ نظرة"),
      title: S ? bi("Small changes, a new room", "تغيير بسيط، غرفة جديدة") : bi("Good things for every day", "أشياء جميلة لكل يوم"),
      body: S ? bi("Move one chair, add one lamp, put away the rest.", "حرّك كرسيًا، وأضف مصباحًا، ورتّب الباقي.") : bi("Look around and choose what suits you.", "تصفّح واختر ما يناسبك."),
      button: bi("Start now", "ابدأ الآن"),
      link: "products",
      sizes: { title: 48, body: 15, eyebrow: 14, button: 15 },
      colors: { eyebrow: INK },
    },
  };
  const rowTile = (f: string, label: Bi, t: Bi): Tile => ({ image: photo(f), label, link: type(t) });
  const row: SectionConfig = {
    id: "row",
    type: "tiles",
    visible: true,
    bg: GREY,
    settings: { title: NONE, columns: 5, style: "classic", items: [rowTile("row-1", bi("Long evenings", "سهرات طويلة"), TYPES.sofas), rowTile("row-2", bi("A second cup", "فنجان ثانٍ"), TYPES.cups), rowTile("row-3", bi("On the floor", "جلسة أرضية"), TYPES.tables), rowTile("row-4", bi("Soft light", "ضوء هادئ"), TYPES.candles), rowTile("row-5", bi("An old favorite", "قطعة قديمة"), TYPES.chairs)] },
  };

  /* ---- a full row of products under tabs (sample only: his own products are in the row above) ---- */
  const best: SectionConfig = {
    id: "best",
    type: "products",
    visible: true,
    titleLook: { sub: bi("Everything the house needs, from the shelf to the sofa.", "كل ما يحتاجه البيت، من الرف إلى الكنبة.") },
    settings: {
      title: bi("Most loved this year", "الأكثر طلبًا هذا العام"),
      columns: 5,
      phoneColumns: 2,
      arrange: "rows",
      showFilters: false,
      limit: 5,
      source: "picked",
      productIds: [-2, -20, -6, -13, -18],
      tabName: bi("Picked for you", "اخترناها لك"),
      tabs: [
        { key: "bayti-b1", label: bi("New", "الجديد"), source: "picked", productIds: [-19, -24, -1, -22, -5] },
        { key: "bayti-b2", label: bi("Furniture", "الأثاث"), source: "picked", productIds: [-14, -15, -17, -16, -20] },
      ],
    },
  };

  /* ---- three wide spaces with the name at the bottom (sample only) ---- */
  const spaces: SectionConfig = {
    id: "spaces",
    type: "tiles",
    visible: true,
    titleLook: { eyebrow: bi("Inside and outside", "داخل البيت وخارجه"), sub: bi("Ideas for the places you use most.", "أفكار للأماكن التي تستعملها أكثر.") },
    settings: { title: bi("Choose by place", "اختر حسب المكان"), columns: 3, style: "classic", items: [{ image: photo("space-1"), label: bi("The kitchen bar", "ركن المطبخ"), link: type(TYPES.tools) }, { image: photo("space-2"), label: bi("By the window", "قرب النافذة"), link: type(TYPES.chairs) }, { image: photo("space-3"), label: bi("The balcony", "الشرفة"), link: type(TYPES.tables) }] },
  };

  /* ---- big words beside a group of photos ---- */
  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("Pieces we use at home first", "قطع نستعملها في بيوتنا أولًا") : bi("Chosen one by one", "نختارها قطعة قطعة"),
      body: S ? bi("Before we sell a plate we wash it many times. Before we sell a chair we sit on it for a week. What we would not keep, we do not sell.", "قبل أن نبيع الصحن نغسله مرات كثيرة، وقبل أن نبيع الكرسي نجلس عليه أسبوعًا. وما لا نحتفظ به لا نبيعه.") : bi("Have a question about a piece? Write to us and we will help you choose.", "لديك سؤال عن قطعة؟ اكتب لنا ونساعدك على الاختيار."),
      align: "start",
      tint: false,
      image: photo("collage"),
      imageSide: "end",
      sizes: { title: 60, body: 18 },
      button: S ? bi("About the store", "عن المتجر") : shop,
      link: S ? baytiLink("about") : "products",
    },
  };

  /* ---- one product on a green band (sample only), and the moving bar under it ---- */
  const deal: SectionConfig = {
    id: "deal",
    type: "hero",
    visible: true,
    settings: {
      layout: "split",
      fullWidth: true,
      photo: photo("deal"),
      photoSide: "start",
      panelColor: BAYTI_GREEN,
      eyebrow: bi("Piece of the week", "قطعة الأسبوع"),
      title: bi("Patterned armchair", "كرسي مفرد منقوش"),
      subtitle: bi("Thick woven fabric over a beech frame, with a seat deep enough to read in for hours.", "قماش سميك منسوج على هيكل من خشب الزان، ومقعد عميق يكفي لساعات من القراءة."),
      price: "185 JOD",
      button: bi("See the chairs", "شاهد الكراسي"),
      link: type(TYPES.chairs),
      backgrounds: [{ kind: "color", color: BAYTI_GREEN, image: "" }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      sizes: { eyebrow: 14, title: 48, subtitle: 16, price: 22, button: 15 },
    },
  };
  const bar = (id: string, background: string, items: Bi[]): SectionConfig => ({ id, type: "ribbon", visible: true, settings: { items, background, color: WHITE, motion: "move", speed: "slow", size: 16 } });
  const bar1 = bar("bar-1", BAYTI_GREEN, S ? [bi("Woven fabric you can clean", "قماش منسوج يسهل تنظيفه"), bi("A frame of solid beech", "هيكل من خشب الزان"), bi("Comes ready to use", "يصل جاهزًا للاستعمال")] : [bi("New in", "وصل حديثًا"), bi("Chosen with care", "مختارة بعناية"), bi("Happy to help", "يسعدنا أن نساعدك")]);
  const bar2 = bar("bar-2", "#78877e", [bi("New plates on the shelf", "صحون جديدة على الرف"), bi("Candles for quiet evenings", "شموع لأمسيات هادئة"), bi("Ask us about sizes", "اسألنا عن القياسات")]);

  /* ---- a photo beside products. On his store the rows hold the products he pinned, and wait until he pins some ---- */
  const side = (id: string, f: string, photoSide: "start" | "end", title: Bi, text: Bi, ids: number[], link: string, more: { heading?: Bi; columns: 2 | 3; count: number; rows?: boolean }): SectionConfig => ({
    id,
    type: "collection",
    visible: true,
    settings: { title: more.heading ?? NONE, ...(S ? {} : { source: "pinned" as const }), productIds: S ? ids : [], count: more.count, columns: more.columns, phoneColumns: 2, arrange: more.rows ? "rows" : "slide", photo: photo(f), photoTitle: title, photoText: text, photoButton: S ? bi("View all", "عرض الكل") : shop, photoLink: link, photoSide },
  });
  const room = side("room", "room", "start", S ? bi("What an evening room needs", "ما تحتاجه غرفة المساء") : bi("Picked for you", "مختارة لك"), S ? bi("Low light, soft seats and something warm to drink.", "إضاءة خافتة ومقاعد مريحة ومشروب دافئ.") : NONE, [-22, -17, -5, -16, -8, -20], S ? type(TYPES.sofas) : "products", { columns: S ? 3 : 2, count: S ? 6 : 4, rows: true });
  const half1 = side("half-1", "half-1", "end", bi("The reading corner", "ركن القراءة"), bi("A chair, a lamp and a small table, all you need.", "كرسي ومصباح وطاولة صغيرة، وهذا يكفي."), [-15, -20], type(TYPES.chairs), { heading: bi("Good for reading", "تناسب القراءة"), columns: 2, count: 2, rows: true });
  const half2 = side("half-2", "half-2", "start", bi("The living room", "غرفة الجلوس"), bi("Seats that stay comfortable after the guests leave.", "مقاعد تبقى مريحة بعد أن يذهب الضيوف."), [-18, -16, -14, -17], type(TYPES.sofas), { heading: bi("For the whole family", "للعائلة كلها"), columns: 2, count: 4 });

  /* ---- a photo with a soft panel of words beside it (sample only) ---- */
  const split: SectionConfig = {
    id: "split",
    type: "hero",
    visible: true,
    settings: {
      layout: "split",
      photo: photo("split"),
      photoSide: "start",
      panelColor: "#c9baa9",
      title: bi("A sofa for the whole family", "كنبة تتسع للعائلة"),
      subtitle: bi("Three seats, a high back and covers that come off to wash.", "ثلاثة مقاعد وظهر مرتفع وأغطية تُنزع للغسل."),
      price: "420 JOD",
      button: shop,
      link: type(TYPES.sofas),
      backgrounds: [{ kind: "color", color: "#c9baa9", image: "" }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      sizes: { title: 36, subtitle: 15, price: 20, button: 15 },
    },
  };

  /* ---- the rooms: tall pictures with the name under them (sample only) ---- */
  const roomTile = (f: string, label: Bi, text: Bi, t: Bi): Tile => ({ image: photo(f), label, text, link: type(t) });
  const rooms: SectionConfig = {
    id: "rooms",
    type: "tiles",
    visible: true,
    titleLook: { eyebrow: bi("Setting up a room?", "تجهّز غرفة؟"), sub: bi("Start with the room, then the piece.", "ابدأ بالغرفة ثم القطعة.") },
    settings: {
      title: bi("Shop by room", "تسوّق حسب الغرفة"),
      columns: 5,
      style: "classic",
      nameLook: "under",
      items: [
        roomTile("room-living", bi("Living room", "غرفة الجلوس"), bi("Sofas and cushions", "كنب ووسائد"), TYPES.sofas),
        roomTile("room-dining", bi("Dining room", "غرفة الطعام"), bi("Plates and bowls", "صحون وزبديات"), TYPES.plates),
        roomTile("room-kitchen", bi("Kitchen", "المطبخ"), bi("Tools and shelves", "أدوات ورفوف"), TYPES.tools),
        roomTile("room-reading", bi("Reading corner", "ركن القراءة"), bi("Chairs with a high back", "كراسي بظهر مرتفع"), TYPES.chairs),
        roomTile("room-balcony", bi("Balcony and garden", "الشرفة والحديقة"), bi("Tables for outside", "طاولات خارجية"), TYPES.tables),
      ],
    },
  };
  const pair: SectionConfig = { id: "pair", type: "banners", visible: true, settings: { height: "normal", items: [word("pair-1", bi("Small tables, many uses", "طاولات صغيرة لأشياء كثيرة"), type(TYPES.tables), "bottom-start"), word("pair-2", bi("One flower is enough", "وردة واحدة تكفي"), type(TYPES.vases), "bottom-start")] } };

  /* ---- a wall of photos, one large and four small (sample only) ---- */
  const wall = (f: string, label: Bi, t: Bi, big = false): Tile => ({ image: photo(f), label, link: type(t), ...(big ? { big: true } : {}) });
  const sets: SectionConfig = {
    id: "sets",
    type: "tiles",
    visible: true,
    titleLook: { eyebrow: bi("Tidy and easy to reach", "مرتبة وقريبة من اليد"), sub: bi("Groups of pieces that look right together.", "مجموعات من القطع التي تليق ببعضها.") },
    settings: { title: bi("Sets and groups", "مجموعات متنوعة"), columns: 4, style: "editorial", items: [wall("set-1", bi("The long table", "المائدة الطويلة"), TYPES.plates, true), wall("set-2", bi("Open shelves", "رفوف مفتوحة"), TYPES.cups), wall("set-3", bi("Plain white", "الأبيض السادة"), TYPES.cups), wall("set-4", bi("Blue flowers", "الزهور الزرقاء"), TYPES.plates), wall("set-5", bi("One bold chair", "كرسي لافت"), TYPES.chairs)] },
  };

  /* ---- the same types once more as round pictures (sample only) ---- */
  const ring: SectionConfig = {
    id: "ring",
    type: "tiles",
    visible: true,
    titleLook: { eyebrow: bi("Most visited", "الأكثر زيارة"), sub: bi("Every section of the store in one row.", "كل أقسام المتجر في صف واحد.") },
    settings: { title: bi("Popular sections", "أشهر الأقسام"), columns: 8, style: "circles", items: [tile("yellow-sofa-near", TYPES.sofas), tile("green-vases", TYPES.vases), tile("blue-bowls-near", TYPES.plates), tile("tin-candle", TYPES.candles), tile("folding-set-near", TYPES.tables), tile("wood-spoons-near", TYPES.tools), tile("white-mugs-near", TYPES.cups), tile("wood-chair-near", TYPES.chairs)] },
  };

  /* ---- products with a lower price: on his store the block shows only while he has some ---- */
  const offers: SectionConfig = { id: "offers", type: "discounts", visible: true, titleLook: { ...(S ? { eyebrow: bi("While they last", "حتى نفاد الكمية") } : {}), sub: bi("Good pieces at a lower price.", "قطع جيدة بسعر أقل.") }, settings: { title: bi("Offers", "تخفيضات"), count: 10, columns: 5, phoneColumns: 2, arrange: "slide" } };

  /* ---- a second cover further down, its words low ---- */
  const calm: SectionConfig = {
    id: "calm",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      textPos: "bottom-center",
      orbs: false,
      title: S ? bi("Sit down, you are home", "اجلس، أنت في بيتك") : bi("Made for slow days", "لأيام هادئة"),
      subtitle: S ? bi("Chairs, tables and light for the hour you keep for yourself.", "كراسي وطاولات وإضاءة للساعة التي تتركها لنفسك.") : bi("Take a look at what is new.", "ألقِ نظرة على الجديد."),
      button: S ? bi("See the furniture", "شاهد الأثاث") : shop,
      link: S ? type(TYPES.chairs) : "products",
      backgrounds: [cover("cover-3")],
      autoplay: false,
      seconds: 6,
      showCards: false,
      colors: { title: WHITE, subtitle: WHITE, button: INK },
      sizes: { title: 48, subtitle: 20, button: 15 },
    },
  };

  /* ---- the journal's cards and three photos in the store's green (sample only) ---- */
  const journal: SectionConfig = {
    id: "journal",
    type: "tiles",
    visible: true,
    titleLook: { eyebrow: bi("Good to know", "مفيد أن تعرف"), sub: bi("Short notes on arranging and looking after a home.", "ملاحظات قصيرة عن ترتيب البيت والعناية به.") },
    settings: { title: bi("From the journal", "من المدونة"), columns: 3, style: "classic", nameLook: "under", items: baytiReads },
  };
  const greens: SectionConfig = { id: "greens", type: "banners", visible: true, settings: { height: "normal", items: [word("green-1", bi("For those who cook every day", "لمن يطبخ كل يوم"), type(TYPES.tools)), word("green-2", bi("For the smallest corner", "لأصغر ركن في البيت"), type(TYPES.tables)), word("green-3", bi("For those who love guests", "لمن يحب الضيوف"), type(TYPES.plates))] } };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const said = (name: Bi, text: Bi, stars: 4 | 5) => ({ name: lang === "ar" ? name.ar : name.en, text: lang === "ar" ? text.ar : text.en, stars });
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    settings: S
      ? {
          title: bi("What our customers say", "آراء عملائنا"),
          source: "typed",
          items: [
            said(bi("Huda S.", "هدى س."), bi("The bowls arrived wrapped one by one. The blue is as deep as in the photo.", "وصلت الزبديات ملفوفة واحدة واحدة، والأزرق عميق كما في الصورة."), 5),
            said(bi("Omar T.", "عمر ت."), bi("I asked if the sofa goes through my door and they checked the size with me first.", "سألت إن كانت الكنبة تمر من الباب، فراجعوا القياس معي قبل الشراء."), 5),
            said(bi("Lina M.", "لينا م."), bi("A simple side table that does not move. It took ten minutes to put together.", "طاولة جانبية بسيطة وثابتة. تركيبها أخذ عشر دقائق."), 4),
            said(bi("Sami H.", "سامي ح."), bi("The lamp gives a warm light, just right over the dining table.", "ضوء المصباح دافئ ومناسب تمامًا فوق طاولة الطعام."), 5),
          ],
        }
      : { title: bi("What our customers say", "آراء عملائنا"), source: "ratings", items: [] },
  };

  const latest: SectionConfig = {
    id: "latest",
    type: "products",
    visible: true,
    settings: { title: S ? bi("Latest products", "أحدث المنتجات") : bi("Take another look", "تصفّح كل المنتجات"), columns: 4, phoneColumns: 2, arrange: "rows", showFilters: false, limit: S ? 4 : 8, ...(S ? { source: "picked" as const, productIds: [-19, -3, -13, -10] } : {}) },
  };
  const contact: SectionConfig = {
    id: "contact",
    type: "contact",
    visible: true,
    settings: { title: bi("Contact us", "تواصل معنا"), text: bi("Ask us anything, before or after you buy.", "اسألنا عن أي شيء، قبل الشراء أو بعده."), button: bi("Send the message", "إرسال الرسالة"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true },
  };

  c.sections = S
    ? [hero, types, products, ways, strip1, perks, quick, trio, band, row, best, spaces, story, deal, bar1, room, strip2, split, rooms, pair, sets, ring, bar2, offers, half1, half2, calm, journal, greens, reviews, latest, contact]
    : [hero, types, products, strip1, perks, story, band, room, offers, bar1, calm, reviews, contact];
  if (!S) c.nav.links = c.nav.links.filter((l) => l.to !== "latest");
  return c;
}

/** The made-up pieces a Bayti preview is shown with (photos in public/demo/bayti): named, described and priced as a shop would */
export function baytiProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  const mk = (n: number, photo: string, type: Bi, price: number, name: Bi, made: Bi, about: Bi, extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(name),
    category: L(type),
    price,
    sale: null,
    featured: true,
    quantity: 9,
    notes: L(made),
    description: L(about),
    image: `/demo/bayti/${photo}.jpg`,
    images: [`/demo/bayti/${photo}.jpg`, `/demo/bayti/${photo}-near.jpg`],
    ...extra,
  });
  const fresh = { badge: L(bi("New", "جديد")) };
  const T = TYPES;
  return [
    mk(1, "white-plates", T.plates, 34, bi("White set, 8 pieces", "طقم أبيض، ٨ قطع"), bi("Glazed porcelain", "بورسلان مزجج"), bi("Four large plates, two small ones and two bowls with a wavy edge. Safe in the dishwasher and the microwave.", "أربعة صحون كبيرة وصحنان صغيران وزبديتان بحافة متموجة. آمنة في الجلاية والميكروويف."), { sale: 27 }),
    mk(2, "pattern-bowls", T.plates, 18, bi("Three patterned bowls", "ثلاث زبديات مزخرفة"), bi("Painted stoneware", "خزف مرسوم"), bi("Yellow, rose and blue, one inside the other. The largest holds a salad for four.", "أصفر ووردي وأزرق، واحدة داخل الأخرى. أكبرها تتسع لسلطة تكفي أربعة."), fresh),
    mk(3, "blue-bowls", T.plates, 22, bi("Four blue bowls", "أربع زبديات بزهور زرقاء"), bi("White porcelain, blue print", "بورسلان أبيض بنقشة زرقاء"), bi("Deep bowls for soup, rice and breakfast. 16 cm wide, and they stack.", "زبديات عميقة للشوربة والأرز والفطور. قطرها ١٦ سم ويمكن رصّها.")),
    mk(4, "coffee-cup", T.cups, 9, bi("Coffee cup and saucer", "فنجان قهوة مع صحنه"), bi("Porcelain, 90 ml", "بورسلان، ٩٠ مل"), bi("A thin rim and a pattern that goes around the cup and its saucer.", "حافة رقيقة ونقشة تلف الفنجان وصحنه.")),
    mk(5, "bamboo-teapot", T.cups, 28, bi("Bamboo teapot", "إبريق الخيزران"), bi("White porcelain, metal handle", "بورسلان أبيض بيد معدنية"), bi("Holds five cups. The bamboo leaves are drawn in blue under the glaze, so they do not wash away.", "يكفي خمسة أكواب. أوراق الخيزران مرسومة بالأزرق تحت الطلاء، فلا تزول بالغسل."), fresh),
    mk(6, "cream-teapot", T.cups, 21, bi("Small cream teapot", "إبريق صغير كريمي"), bi("Porcelain, no handle", "بورسلان بلا يد"), bi("For one or two cups. A strainer is cut into the spout, so no leaves reach the cup.", "لكوب أو كوبين. المصفاة داخل فوهته، فلا تصل الأوراق إلى الكوب."), { quantity: 0 }),
    mk(7, "wood-spoons", T.tools, 11, bi("Wooden spoons, pair", "ملعقتان من الخشب"), bi("Olive wood", "خشب الزيتون"), bi("For salt, spices and stirring. Wash them by hand and dry them standing up.", "للملح والبهارات والتحريك. تُغسل باليد وتُجفف واقفة.")),
    mk(8, "pillar-candles", T.candles, 16, bi("Pillar candles, set of 4", "أربع شموع أسطوانية"), bi("Unscented wax", "شمع بلا رائحة"), bi("Four heights with their stands. The tallest burns for about 40 hours.", "أربعة ارتفاعات مع قواعدها. أطولها تدوم نحو ٤٠ ساعة."), { sale: 13 }),
    mk(9, "jar-candle", T.candles, 9.5, bi("Jar candle", "شمعة في مرطبان"), bi("Soy wax, wooden wick", "شمع صويا وفتيل خشبي"), bi("A light cotton scent and a lid that keeps the dust out.", "رائحة قطن خفيفة وغطاء يحميها من الغبار.")),
    mk(10, "plant-pot", T.vases, 14, bi("Round black pot", "أصيص أسود دائري"), bi("Matte ceramic, 14 cm", "سيراميك مطفي، ١٤ سم"), bi("For a small plant on the desk or the shelf. The plant is sold separately.", "لنبتة صغيرة على المكتب أو الرف. النبتة تُباع منفصلة.")),
    mk(11, "white-vase", T.vases, 19, bi("White ribbed vase", "مزهرية بيضاء مضلّعة"), bi("Matte ceramic, 24 cm", "سيراميك مطفي، ٢٤ سم"), bi("Fine lines around it and a narrow neck that holds a small bunch upright.", "خطوط رفيعة حولها ورقبة ضيقة تثبّت باقة صغيرة."), fresh),
    mk(12, "lilac-vase", T.vases, 38, bi("Lilac vase", "مزهرية ليلكية"), bi("Carved porcelain, 28 cm", "بورسلان محفور، ٢٨ سم"), bi("One soft color with a carved drawing that shows when the light moves.", "لون هادئ واحد ورسم محفور يظهر مع حركة الضوء."), { sale: 29 }),
    mk(13, "sky-vase", T.vases, 44, bi("Sky blue vase", "مزهرية سماوية"), bi("Carved porcelain, 30 cm", "بورسلان محفور، ٣٠ سم"), bi("Small blossoms carved all around it. They show best in side light.", "أزهار صغيرة محفورة حولها كلها، وتظهر أجمل في الضوء الجانبي.")),
    mk(14, "pattern-chair", T.chairs, 185, bi("Patterned armchair", "كرسي مفرد منقوش"), bi("Woven fabric, beech legs", "قماش منسوج وأرجل زان"), bi("A high back and a deep seat. 72 cm wide. The cushion is sold separately.", "ظهر مرتفع ومقعد عميق. عرضه ٧٢ سم. الوسادة تُباع منفصلة."), fresh),
    mk(15, "wood-chair", T.chairs, 62, bi("Dark wood chair", "كرسي خشب داكن"), bi("Stained ash", "خشب دردار مصبوغ"), bi("A curved back that suits long dinners. 46 cm seat height.", "ظهر منحنٍ يناسب العشاء الطويل. ارتفاع المقعد ٤٦ سم."), { sale: 49 }),
    mk(16, "leather-chair", T.chairs, 240, bi("Leather armchair", "كرسي جلد مفرد"), bi("Tan leather, buttoned", "جلد عسلي بأزرار"), bi("The leather softens and darkens with time. Wipe it with a dry cloth.", "يلين الجلد ويغمق مع الوقت. يُمسح بقطعة جافة.")),
    mk(17, "grey-sofa", T.sofas, 420, bi("Three seat sofa", "كنبة ثلاثة مقاعد"), bi("Grey fabric, wooden legs", "قماش رمادي وأرجل خشب"), bi("205 cm wide, with covers that come off to wash. Cushions are sold separately.", "عرضها ٢٠٥ سم، وأغطيتها تُنزع للغسل. الوسائد تُباع منفصلة."), { sale: 365 }),
    mk(18, "yellow-sofa", T.sofas, 390, bi("Rounded yellow sofa", "كنبة صفراء دائرية"), bi("Wool blend fabric", "قماش مخلوط بالصوف"), bi("A rounded back that looks good in the middle of the room. 190 cm wide.", "ظهر دائري جميل حتى في وسط الغرفة. عرضها ١٩٠ سم.")),
    mk(19, "flower-vase", T.vases, 39, bi("Blue flower vase", "مزهرية بزهور زرقاء"), bi("Hand painted ceramic", "سيراميك مرسوم باليد"), bi("Wide shoulders and a loose blue drawing. It stands well on its own, with no flowers.", "أكتاف عريضة ورسم أزرق حر. جميلة وحدها حتى من دون ورد."), fresh),
    mk(20, "side-table", T.tables, 48, bi("Round wood side table", "طاولة جانبية من الخشب"), bi("A slice of a trunk, metal legs", "قطعة من جذع وأرجل معدنية"), bi("35 cm across, with the bark left on its edge, so each one is a little different.", "قطرها ٣٥ سم، والقشرة باقية على حافتها، فتختلف كل قطعة قليلًا عن الأخرى.")),
    mk(21, "folding-set", T.tables, 89, bi("Folding balcony set", "طقم شرفة قابل للطي"), bi("Acacia wood", "خشب الأكاسيا"), bi("One table and two chairs that fold flat for the winter.", "طاولة وكرسيان تُطوى وتُحفظ في الشتاء."), { sale: 75 }),
    mk(23, "flower-teapot", T.cups, 32, bi("Garden teapot", "إبريق الحديقة"), bi("Porcelain, side handle", "بورسلان بيد جانبية"), bi("Daisies and purple asters around the body, and a short handle at the side that stays cool.", "أقحوان وزهور بنفسجية حول الإبريق، ويد جانبية قصيرة تبقى باردة."), fresh),
    mk(24, "green-bowl", T.plates, 26, bi("Green serving bowl", "زبدية تقديم خضراء"), bi("Crackle glaze stoneware", "خزف بطلاء متشقق"), bi("Fine lines run through the glaze. 22 cm wide, enough for a family salad.", "خطوط دقيقة داخل الطلاء. قطرها ٢٢ سم، وتكفي سلطة لعائلة.")),
    mk(22, "pendant-lamp", T.tables, 36, bi("Hanging metal lamp", "مصباح معدني معلّق"), bi("Enameled steel, 36 cm", "فولاذ مطلي، ٣٦ سم"), bi("Throws a wide warm light on the table. The bulb is included.", "يرسل ضوءًا دافئًا واسعًا على الطاولة. اللمبة مرفقة.")),
  ];
}
