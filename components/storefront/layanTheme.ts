import type { Lang } from "../content";
import type { Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { layanLink } from "./layanPages";
import type { StoreProduct } from "./useStoreData";

/* "Layan" (ليان, softness): a dressy store for abayas and modest wear. A dark edge-to-edge cover under a see-through header
   with the name in the middle and the links under it, a black line of moving words, a white page with bold centered titles,
   sand buttons, outlined portrait cards with the words in the middle and the button on the photo, tabs, a wall of pictures,
   round categories, boxes of reasons, and a near-black footer that opens with the sign-up. Arabic first, then English.
   Written only with what the store designer offers. Everything of this theme is in this file, layanPages.ts and
   public/demo/layan: a fix for it never touches the designer, the default design or another theme.

   Where its pictures come from: public/demo/layan/SOURCES.md. With `samples` the products, the pictures of the types, the
   reviews and the words of a made-up abaya store are filled in, and its menu opens its sample pages (ThemeInfo opensPages).
   Without them no words name clothes and the pictures are plain cloth, as his store may sell anything; the product blocks fill
   with his own products, the picture walls wait for his own pictures, and every link leads to a part of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/** The theme's colors */
export const LAYAN = { black: "#000000", sand: "#d4a574", footer: "#1d1f1f", page: "#ffffff", sale: "#c8323c", /* small words: 4.6 to 1 on white */ grey: "#757575" } as const;
/** The types the sample store sells */
export const LAYAN_TYPES = { abayas: bi("Abayas", "عبايات"), sheilas: bi("Sheilas", "شيلات"), dresses: bi("Dresses", "فساتين"), sets: bi("Sets", "أطقم"), prayer: bi("Prayer wear", "ملابس صلاة") };
const TYPES = LAYAN_TYPES;

export function layanConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/layan/${f}.jpg`;
  /* a link to one of the sample types (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;

  c.theme = { ...c.theme, primary: LAYAN.sand, background: LAYAN.page, text: LAYAN.black, titleColor: "", radius: "md", font: "plex", headingFont: "plex", accent: LAYAN.sand, titleStyle: "bold", titleAlign: "center", hairlines: false, spacing: "normal", reveal: true, fx: ["buyPair", "corners6", "flush", "squareForms", "phoneMenu", "ownInk", "bottomBar", "titleLine", "pillTabs", "twoLineNames", "cartInk", "evenWords", "layan", "cartPick", "cartRewards", "cartNoteFold"], sectionTitleSize: 36, buttonColor: LAYAN.sand, saleColor: LAYAN.sale };
  c.texture = { pattern: "none", watermark: NONE };
  /* see-through over the cover, solid once the shopper scrolls. The sample store is written in both languages, so it has the
     language button; on a merchant's store the button follows his own store language */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: true };
  c.nav = {
    style: "links",
    place: "below",
    searchLook: "icon",
    links: S
      ? [
          { ...TYPES.abayas, to: type(TYPES.abayas) },
          { ...TYPES.sheilas, to: type(TYPES.sheilas) },
          { ...TYPES.dresses, to: type(TYPES.dresses) },
          { ...TYPES.sets, to: type(TYPES.sets) },
          { ...TYPES.prayer, to: type(TYPES.prayer) },
          { ...bi("Blog", "المدونة"), to: layanLink("journal") },
        ]
      : [
          { ...bi("New in", "وصل حديثًا"), to: "new" },
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Categories", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("About us", "من نحن"), to: "about" },
          { ...bi("Contact", "تواصل معنا"), to: "write" },
        ],
  };
  /* the sample menu's links are its categories: the phone menu does not list them twice */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  c.identity = { ...c.identity, showLogo: !S, align: "center", nameSize: 34 };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); a store without the offer does not show that line */
  const strip = { link: "products", color: LAYAN.black, textColor: "#ffffff" };
  c.announcement = {
    show: true,
    motion: "ticker",
    speed: "slow",
    seconds: 6,
    messages: [
      { text: S ? bi("New abayas are here", "وصلت عبايات جديدة") : bi("Welcome to our store", "أهلًا بكم في متجرنا"), ...strip },
      { text: bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), ...strip },
    ],
  };
  /* outlined cards, the words in the middle; under the mouse the second photo and the button on it */
  c.cards = { ...c.cards, style: "outline", image: "portrait", info: "center", add: "hover", addColor: LAYAN.sand, showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: false, showColours: true, hoverImage: true, openPage: true, priceColor: LAYAN.grey };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 30, titleAlign: "center" };
  c.footer = { ...c.footer, style: "full", background: LAYAN.footer, text: "#ffffff", showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true, sizes: { title: 18, text: 16, name: 30 } };
  c.footer.about = S ? bi("Abayas, sheilas and modest wear, sewn with care and sent to your door.", "عبايات وشيلات وملابس محتشمة، نخيطها بعناية ونوصلها إلى بابك.") : NONE;
  c.footer.columns = [
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "layan-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Useful links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store the second name is his own pages' column */
      links: [
        { id: "layan-links-about", label: bi("About us", "من نحن"), link: layanLink("about"), visible: true },
        { id: "layan-links-journal", label: bi("Blog", "المدونة"), link: layanLink("journal"), visible: true },
        { id: "layan-links-sizes", label: bi("Size and length guide", "دليل المقاسات والأطوال"), link: layanLink("sizes"), visible: true },
      ],
    },
    { id: "about", kind: "about", visible: true },
    {
      id: "layan-help",
      kind: "custom",
      visible: true,
      title: bi("Customer care", "خدمة العملاء"),
      links: [
        { id: "layan-help-faq", label: bi("Questions", "الأسئلة الشائعة"), link: layanLink("faq"), visible: true },
        { id: "layan-help-delivery", label: bi("Delivery", "التوصيل"), link: layanLink("delivery"), visible: true },
        { id: "layan-help-returns", label: bi("Exchanges", "الاستبدال"), link: layanLink("returns"), visible: true },
        { id: "layan-help-contact", label: bi("Contact us", "تواصل معنا"), link: layanLink("contact"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* the cover: two pictures that change, the words in the middle. On his store it is the plain black cloth */
  const cloth = { kind: "image" as const, color: "", image: photo("band"), pos: { x: 0, y: 0, zoom: 1 } };
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      /* a line long enough to fill a phone keeps the words in its middle */
      textPos: "bottom-center",
      orbs: false,
      shade: true,
      title: S ? NONE : bi("New in store", "جديدنا بين يديك"),
      subtitle: S ? NONE : bi("Pieces we chose with care, one by one. Take your time and look around.", "قطع اخترناها بعناية واحدة واحدة، تصفّح على مهلك واختر ما يناسبك."),
      button: S ? NONE : bi("Shop now", "تسوّق الآن"),
      link: "products",
      backgrounds: S ? [{ kind: "image", color: "", image: photo("cover"), pos: { x: 0, y: 0, zoom: 1 } }, cloth] : [cloth],
      autoplay: S,
      seconds: 6,
      showCards: false,
    },
  };

  const line: SectionConfig = {
    id: "line",
    type: "ribbon",
    visible: true,
    settings: {
      items: S ? [bi("Lengths from 52 to 60", "أطوال من ٥٢ إلى ٦٠"), bi("Delivery to every city", "توصيل إلى كل المدن"), bi("Easy exchanges", "استبدال سهل")] : [bi("New in store", "وصل حديثًا"), bi("Chosen with care", "اختيار بعناية"), bi("Easy to order", "طلب سهل")],
      background: LAYAN.black,
      color: "#ffffff",
      motion: "move",
      speed: "slow",
      size: 16,
    },
  };

  /* a grey line between a title and its mark */
  const under = (en: string, ar: string) => ({ titleLook: { sub: bi(en, ar) } });
  /* four tall cards */
  const fresh: SectionConfig = { id: "new", type: "products", visible: true, ...under("Pieces to keep for years", "قطع تبقى معك سنوات"), settings: { title: S ? bi("Made for you", "صُمّمت لأجلك") : bi("New in", "وصل حديثًا"), columns: 4, phoneColumns: 2, arrange: "rows", showFilters: false, limit: 4, ...(S ? { source: "picked" as const, productIds: [-1, -3, -5, -11] } : {}) } };

  /* the store's story: a picture beside words */
  const about: SectionConfig = {
    id: "about",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("The story of Layan", "قصة ليان") : bi("About our store", "عن متجرنا"),
      body: S ? bi("We began with one sewing table and one abaya that sat right on the shoulders. Today we still cut every piece by hand, in five lengths, and check each seam before it leaves us.", "بدأنا بطاولة خياطة واحدة وعباية واحدة تستقر على الكتف كما نحب. وما زلنا اليوم نقصّ كل قطعة يدويًا بخمسة أطوال، ونراجع كل درزة قبل أن تخرج من عندنا.") : bi("Every piece here was chosen by us, one by one. Have a look around, and write to us if you need help choosing.", "كل قطعة هنا اخترناها بأنفسنا واحدة واحدة. تصفّح على مهلك، واكتب لنا إن احتجت مساعدة في الاختيار."),
      align: "start",
      tint: false,
      image: photo(S ? "rolls" : "fabric-silk"),
      imageSide: "end",
      sizes: { title: 36, eyebrow: 18 },
      eyebrow: S ? bi("About us", "من نحن؟") : NONE,
      /* the title is in the store's colour, a shade that reads (globals.css, Layan: --sf-accword) */
      colors: { eyebrow: LAYAN.grey },
      button: S ? bi("Read our story", "اقرئي قصتنا") : bi("Contact us", "تواصل معنا"),
      link: S ? layanLink("about") : "write",
    },
  };

  /* one row that slides, with tabs over it */
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: {
      /* the tabs of the sample stand in its place */
      title: S ? NONE : bi("Our products", "منتجاتنا"),
      columns: 5,
      phoneColumns: 2,
      arrange: "slide",
      showFilters: false,
      limit: 12,
      ...(S
        ? {
            tabName: bi("All", "الكل"),
            tabs: [
              { key: "layan-t1", label: TYPES.abayas, source: "picked" as const, productIds: [-1, -2, -3, -4, -5] },
              { key: "layan-t2", label: TYPES.dresses, source: "picked" as const, productIds: [-9, -8, -10, -11] },
              { key: "layan-t3", label: TYPES.prayer, source: "picked" as const, productIds: [-12, -13, -6, -7] },
            ],
          }
        : {}),
    },
  };

  /* a row of tall pictures from edge to edge (on his store it waits for his own) */
  const plain = (f: string, t: Bi) => ({ image: photo(f), label: NONE, link: type(t) });
  const looks: SectionConfig = { id: "looks", type: "tiles", visible: true, settings: { title: S ? NONE : bi("A closer look", "عن قرب"), columns: 5, style: "classic", items: S ? [plain("abaya-vine", TYPES.abayas), plain("dress-evening", TYPES.dresses), plain("sheila-sand", TYPES.sheilas), plain("abaya-wool", TYPES.abayas), plain("set-kimono", TYPES.sets)] : [] } };

  /* picked products (on his store he picks his own; until then only the designer shows it) */
  const best: SectionConfig = { id: "best", type: "collection", visible: true, settings: { title: bi("Best sellers", "الأكثر مبيعًا"), productIds: S ? [-5, -2, -6, -12] : [], count: 4, columns: 4, link: "products" } };

  const words = { variant: "photo" as const, panel: "none" as const, position: "center" as const, buttonStyle: "outline" as const, accent: "#ffffff", titleColor: "#ffffff", textColor: "#ffffff" };
  const band: SectionConfig = {
    id: "band",
    type: "banners",
    visible: true,
    settings: { height: "normal", items: [{ image: photo("band"), title: S ? bi("Which length is yours?", "أي طول يناسبك؟") : bi("Need help choosing?", "تحتاج مساعدة في الاختيار؟"), text: S ? bi("Measure once from the shoulder and order with confidence.", "قيسي مرة واحدة من الكتف واطلبي باطمئنان.") : bi("Write to us and we will help you.", "اكتب لنا وسنساعدك."), button: S ? bi("Length guide", "دليل الأطوال") : bi("Contact us", "تواصل معنا"), link: S ? layanLink("sizes") : "write", ...words, titleSize: 40 }] },
  };

  /* the wall of types: a big picture, a wide one over two small ones, and a tall one (globals.css) */
  const cell = (f: string, t: Bi, more: { big?: boolean } = {}) => ({ image: photo(f), label: t, link: type(t), ...more });
  const wall: SectionConfig = { id: "wall", type: "tiles", visible: true, settings: { title: NONE, columns: 4, style: "classic", nameLook: "shade", items: S ? [cell("abaya-farasha", TYPES.abayas, { big: true }), cell("look-day", TYPES.dresses), cell("sheila-black", TYPES.sheilas), cell("set-tunic", TYPES.sets), cell("prayer-sprig", TYPES.prayer)] : [] } };

  const round: SectionConfig = { id: "types", type: "tiles", visible: true, ...under("Something for every taste", "ما يناسب كل ذوق"), settings: { auto: true, title: S ? bi("All categories", "جميع الأقسام") : bi("Categories", "الأقسام"), columns: 5, style: "circles", items: S ? [cell("abaya-daily", TYPES.abayas), cell("sheila-black-near", TYPES.sheilas), cell("dress-linen", TYPES.dresses), cell("set-kimono", TYPES.sets), cell("prayer-set", TYPES.prayer)] : [] } };

  /* one rounded picture with its words in the middle */
  const offer: SectionConfig = {
    id: "offer",
    type: "banners",
    visible: true,
    settings: { height: "tall", items: [{ image: photo(S ? "look-evening" : "fabric-wool"), title: S ? bi("The evening collection", "تشكيلة المساء") : bi("Everything in store", "كل ما في المتجر"), text: S ? bi("Embroidery on black, ready for the season", "تطريز على الأسود، جاهز للموسم") : bi("Take your time and look around.", "تصفّح على مهلك."), button: bi("See the details", "عرض التفاصيل"), link: S ? type(TYPES.abayas) : "products", ...words, titleSize: 36 }] },
  };

  /* a dark panel with its own words beside products that slide; the second one mirrored. On his store the products are the
     ones he pinned, and the block waits until he pins some */
  const beside = (id: string, f: string, ids: number[], title: Bi, text: Bi, end: boolean): SectionConfig => ({
    id,
    type: "collection",
    visible: true,
    settings: { title: NONE, ...(S ? {} : { source: "pinned" as const }), productIds: S ? ids : [], count: S ? ids.length : 6, columns: 4, arrange: "slide", photo: photo(f), photoTitle: title, photoText: text, photoButton: bi("See more", S ? "اكتشفي المزيد" : "اكتشف المزيد"), photoLink: "products", ...(end ? { photoSide: "end" as const } : {}) },
  });
  const side1 = beside("side-1", "band", [-7, -6, -12, -13], S ? bi("Sheilas and prayer wear", "الشيلات وملابس الصلاة") : bi("Our picks", "اختياراتنا"), S ? bi("Light cloth that stays in place, in quiet colors that go with everything you wear.", "أقمشة خفيفة تثبت في مكانها، بألوان هادئة تناسب كل ما ترتدين.") : bi("The pieces we like best this season.", "القطع التي أحببناها أكثر هذا الموسم."), false);
  const side2 = beside("side-2", S ? "look-day" : "fabric-linen", [-8, -10, -11, -9], S ? bi("Dresses and sets", "الفساتين والأطقم") : bi("Worth a second look", "تستحق نظرة ثانية"), S ? bi("Washed linen and soft crepe, cut wide for warm days and long evenings.", "كتان مغسول وكريب ناعم بقصّات واسعة للأيام الدافئة والأمسيات الطويلة.") : bi("Ask us about any of them.", "اسألنا عن أي قطعة منها."), true);

  /* one open picture and narrow ones that open under the mouse (on his store it waits for his own pictures) */
  const arrived: SectionConfig = { id: "arrived", type: "tiles", visible: true, titleLook: { eyebrow: bi("A new collection", "تشكيلة جديدة") }, settings: { title: bi("Just arrived", "وصل حديثًا"), columns: 5, style: "accordion", items: S ? [cell("abaya-wool", TYPES.abayas), cell("dress-linen", TYPES.dresses), cell("sheila-sand-near", TYPES.sheilas), cell("set-kimono", TYPES.sets), cell("prayer-set", TYPES.prayer)] : [] } };

  /* the store in numbers (sample only: they are made up) */
  const mark = (f: string, label: Bi, text: Bi) => ({ image: `/demo/layan/${f}.png`, label, text, link: "" });
  const numbers: SectionConfig = {
    id: "numbers",
    type: "tiles",
    visible: true,
    settings: { title: NONE, columns: 4, style: "classic", nameLook: "under", items: [mark("count-pieces", bi("+120", "+120"), bi("Pieces in store", "قطعة في المتجر")), mark("count-customers", bi("+3,025", "+3,025"), bi("Customers", "عميلة")), mark("count-orders", bi("+8,400", "+8,400"), bi("Orders delivered", "طلب تم توصيله")), mark("count-cities", bi("+12", "+12"), bi("Cities we deliver to", "مدينة نوصل إليها"))] },
  };

  /* one product alone in a wide box. On his store: the first one he pinned, and nothing until he pins one */
  const week: SectionConfig = { id: "week", type: "featured", visible: true, settings: { title: S ? bi("Piece of the week", "قطعة الأسبوع") : bi("Our pick", "اختيارنا"), count: 1, ...(S ? { source: "picked" as const, productIds: [-1] } : { source: "pinned" as const }), columns: 2, arrange: "rows" } };

  const two: SectionConfig = {
    id: "two",
    type: "banners",
    visible: true,
    settings: {
      height: "normal",
      items: S
        ? [
            { image: photo("look-day"), title: bi("Linen for the day", "كتان للنهار"), text: NONE, button: bi("Shop dresses", "تسوّقي الفساتين"), link: type(TYPES.dresses), ...words, titleSize: 34 },
            { image: photo("look-evening"), title: bi("Embroidery for the evening", "تطريز للمساء"), text: NONE, button: bi("Shop abayas", "تسوّقي العبايات"), link: type(TYPES.abayas), ...words, titleSize: 34 },
          ]
        : [
            { image: photo("fabric-crepe"), title: bi("New in", "وصل حديثًا"), text: NONE, button: bi("Take a look", "ألقِ نظرة"), link: "new", ...words, titleSize: 34 },
            { image: photo("fabric-wool"), title: bi("Everything in store", "كل المنتجات"), text: NONE, button: bi("Shop now", "تسوّق الآن"), link: "products", ...words, titleSize: 34 },
          ],
    },
  };

  const reasons: SectionConfig = {
    id: "reasons",
    type: "perks",
    visible: true,
    settings: {
      align: "center",
      border: "thin",
      borderColor: "#e5e7eb",
      cardBg: "#ffffff",
      items: [
        { icon: "truck", title: S ? bi("Fast delivery", "توصيل سريع") : bi("To your door", "حتى باب بيتك"), desc: S ? bi("1 to 2 working days in Amman", "من يوم إلى يومي عمل في عمّان") : bi("We pack every order with care", "نجهّز كل طلب بعناية") },
        { icon: S ? "returns" : "clock", title: S ? bi("Easy exchanges", "استبدال سهل") : bi("Easy to order", "طلب سهل"), desc: S ? bi("Another length or size within 14 days", "طول أو مقاس آخر خلال ١٤ يومًا") : bi("In a few steps", "بخطوات قليلة") },
        { icon: "shield", title: bi("Secure payment", "دفع آمن"), desc: S ? bi("Choose the way that suits you", "اختاري الطريقة التي تناسبك") : bi("Choose the way that suits you", "اختر الطريقة التي تناسبك") },
        { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: S ? bi("Ask us about lengths and fabrics", "اسألينا عن الأطوال والأقمشة") : bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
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
          title: bi("Customer reviews", "آراء العملاء"),
          source: "typed",
          items:
            lang === "ar"
              ? [
                  { name: "رنا م.", text: "عباية الكريب ثقيلة بالقدر المناسب وطول ٥٦ جاء مضبوطًا تمامًا.", stars: 5 },
                  { name: "هالة س.", text: "التطريز أجمل على الطبيعة، والتغليف مرتب.", stars: 5 },
                  { name: "دانا ع.", text: "بدّلت الطول خلال يومين ومن دون أي تعقيد.", stars: 4 },
                ]
              : [
                  { name: "Rana M.", text: "The crepe has just the right weight, and length 56 fits me exactly.", stars: 5 },
                  { name: "Hala S.", text: "The embroidery is even nicer in person, and it came neatly wrapped.", stars: 5 },
                  { name: "Dana A.", text: "I changed the length within two days, with no trouble at all.", stars: 4 },
                ],
        }
      : { title: bi("Customer reviews", "آراء العملاء"), source: "ratings", items: [] },
  };

  const write: SectionConfig = { id: "write", type: "contact", visible: true, settings: { title: S ? bi("Send us a message", "أرسلي لنا رسالة") : bi("Send us a message", "أرسل لنا رسالة"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنرد عليك قريبًا."), phone: true } };

  /* at the top of the footer, on every page, in the footer's colors */
  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: { inFooter: true, title: S ? bi("Join our newsletter", "اشتركي في نشرتنا البريدية") : bi("Join our newsletter", "اشترك في نشرتنا البريدية"), accentWord: NONE, text: S ? bi("Be the first to know what is new.", "كوني أول من يعرف جديدنا.") : bi("Be the first to know what is new.", "كن أول من يعرف جديدنا."), button: S ? bi("Subscribe", "اشتركي الآن") : bi("Subscribe", "اشترك الآن"), placeholder: bi("Your email", "البريد الإلكتروني"), thanks: bi("Thank you for joining us.", "شكرًا لانضمامك إلينا."), background: "", accent: LAYAN.sand, buttonColor: LAYAN.sand },
  };

  c.sections = [hero, line, fresh, about, products, looks, best, band, wall, round, offer, side1, side2, two, arrived, ...(S ? [numbers] : []), reasons, reviews, write, week, newsletter];
  return c;
}

/** The made-up pieces a Layan preview is shown with (pictures in public/demo/layan): the whole piece first, then its cloth up close */
export function layanProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  const run = (names: string[], left: number[]) => names.map((name, i) => ({ name, quantity: left[i] }));
  const lengths = (...left: number[]) => run(["52", "54", "56", "58", "60"], left);
  const letters = (...left: number[]) => run(["S", "M", "L", "XL"], left);
  const sum = (s: { quantity: number }[]) => s.reduce((n, x) => n + x.quantity, 0);
  const pics = (f: string) => [`/demo/layan/${f}.jpg`];
  const mk = (n: number, f: string, type: Bi, price: number, name: Bi, cloth: Bi, about: Bi, sizes: { name: string; quantity: number }[], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(name),
    category: L(type),
    price,
    sale: null,
    featured: true,
    quantity: sizes.length ? sum(sizes) : 14,
    ...(sizes.length ? { sizes } : {}),
    notes: L(cloth),
    description: L(about),
    image: pics(f)[0],
    images: pics(f),
    ...extra,
  });
  const fresh = L(bi("New", "جديد"));
  const daily = [
    { id: "black", en: "Black", ar: "أسود", hex: "#1f1d1d", f: "abaya-daily", left: lengths(3, 5, 6, 4, 2) },
    { id: "navy", en: "Navy", ar: "كحلي", hex: "#26324a", f: "abaya-daily-navy", left: lengths(1, 3, 3, 2, 1) },
    { id: "mocha", en: "Mocha", ar: "موكا", hex: "#7d6250", f: "abaya-daily-mocha", left: lengths(0, 2, 4, 2, 1) },
  ];
  const all = daily[0].left.map((s, i) => ({ name: s.name, quantity: daily.reduce((n, d) => n + d.left[i].quantity, 0) }));
  return [
    mk(1, "abaya-vine", TYPES.abayas, 79, bi("Vine abaya", "عباية مفتوحة بتطريز"), bi("Black crepe, gold thread", "كريب أسود وخيط ذهبي"), bi("An open abaya with a vine of leaves down the front and around wide cuffs. Dry clean, and iron from the inside.", "عباية مفتوحة بتطريز أوراق على طول الأمام وحول الأكمام الواسعة. تنظيف جاف، وتُكوى من الداخل."), lengths(2, 4, 5, 3, 1), { badge: fresh }),
    mk(2, "abaya-linen", TYPES.abayas, 52, bi("Linen abaya", "عباية كتان بأزرار"), bi("Sand, washed linen", "رملي، كتان مغسول"), bi("Light and cool, closed with small buttons to below the waist. Machine wash cold and hang to dry.", "خفيفة وباردة، تُغلق بأزرار صغيرة حتى أسفل الخصر. تُغسل بماء بارد وتُنشر لتجف."), lengths(3, 6, 6, 4, 2)),
    mk(3, "abaya-farasha", TYPES.abayas, 68, bi("Farasha abaya", "عباية فراشة"), bi("Olive, silk touch", "زيتي، حرير ناعم"), bi("Cut in one wide piece that falls from the shoulder, with a gold neckline and a fine band at the hem.", "قصّة واحدة واسعة تنسدل من الكتف، بياقة ذهبية وشريط رفيع عند الطرف."), lengths(2, 3, 4, 3, 2), { badge: fresh }),
    mk(4, "abaya-wool", TYPES.abayas, 95, bi("Winter abaya", "عباية شتوية بحزام"), bi("Camel, wool blend", "جملي، صوف مخلوط"), bi("Warm enough to wear as a coat, with a dark edge and a belt you can take off. Dry clean only.", "دافئة تُلبس كمعطف، بحافة داكنة وحزام يمكن فكّه. تنظيف جاف فقط."), lengths(1, 3, 3, 2, 0), { sale: 76 }),
    mk(5, "abaya-daily", TYPES.abayas, 39, bi("Everyday abaya", "عباية يومية"), bi("Plain crepe, three colors", "كريب سادة بثلاثة ألوان"), bi("The one for every day: closed at the front, easy to wash and it hardly creases.", "رفيقة كل يوم: مغلقة من الأمام وسهلة الغسل ولا تتجعّد إلا قليلًا."), all, { colours: daily.map((d) => ({ id: d.id, en: d.en, ar: d.ar, hex: d.hex, quantity: sum(d.left), sizes: Object.fromEntries(d.left.map((x) => [x.name, x.quantity])), images: pics(d.f) })) }),
    mk(6, "sheila-black", TYPES.sheilas, 12, bi("Crepe sheila", "شيلة كريب"), bi("Black with a gold edge", "أسود بحافة ذهبية"), bi("200 by 75 cm. It stays in place without pins and does not show through.", "٢٠٠ × ٧٥ سم. تثبت من دون دبابيس ولا تشف."), []),
    mk(7, "sheila-sand", TYPES.sheilas, 14, bi("Silk touch sheila", "شيلة حرير ناعم"), bi("Sand, soft shine", "رملي بلمعة خفيفة"), bi("180 by 70 cm. Smooth and light, for evenings and visits.", "١٨٠ × ٧٠ سم. ناعمة وخفيفة للسهرات والزيارات."), [], { sale: 11 }),
    mk(8, "dress-linen", TYPES.dresses, 45, bi("Long linen dress", "فستان كتان طويل"), bi("Terracotta, with a belt", "طيني، بحزام"), bi("Full sleeves gathered at the wrist and a belt of the same linen. Wash cold.", "أكمام واسعة مجموعة عند الرسغ وحزام من القماش نفسه. يُغسل بماء بارد."), letters(3, 5, 4, 2)),
    mk(9, "dress-evening", TYPES.dresses, 88, bi("Evening dress", "فستان سهرة"), bi("Burgundy, silk touch", "عنابي، حرير ناعم"), bi("A gathered waist, bell sleeves and a gold neckline, lined to the hem.", "خصر مزموم وأكمام جرسية وياقة ذهبية، ومبطّن حتى الطرف."), letters(2, 3, 3, 1), { badge: fresh }),
    mk(10, "set-tunic", TYPES.sets, 49, bi("Tunic and trousers", "تونيك وبنطلون"), bi("Sage, washed linen", "أخضر فاتح، كتان مغسول"), bi("A loose tunic over wide trousers with a soft waist. Wear them together or apart.", "تونيك واسع مع بنطلون عريض بخصر مريح. يُلبسان معًا أو كلٌّ على حدة."), letters(4, 5, 5, 3)),
    mk(11, "set-kimono", TYPES.sets, 64, bi("Kimono and dress", "كيمونو وفستان"), bi("Dusty blue and cream", "أزرق رمادي وكريمي"), bi("A short open kimono over a plain cream dress, both in soft crepe.", "كيمونو قصير مفتوح فوق فستان كريمي سادة، وكلاهما من كريب ناعم."), letters(2, 4, 3, 2)),
    mk(12, "prayer-sprig", TYPES.prayer, 24, bi("Printed prayer dress", "ثوب صلاة منقوش"), bi("White cotton, small flowers", "قطن أبيض بزهور صغيرة"), bi("One wide piece that goes on in a moment. Soft cotton that washes well.", "قطعة واحدة واسعة تُلبس بلحظة. قطن ناعم يتحمّل الغسل."), []),
    mk(13, "prayer-set", TYPES.prayer, 29, bi("Two-piece prayer set", "طقم صلاة قطعتين"), bi("Pale grey cotton", "قطن رمادي فاتح"), bi("A long cover and a skirt with a soft waist. It folds small for travel.", "غطاء طويل وتنورة بخصر مريح. يُطوى صغيرًا للسفر."), []),
  ];
}
