import type { Lang } from "../content";
import type { Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig } from "./config";
import type { StoreProduct } from "./useStoreData";
import { lamsaLink } from "./lamsaPages";

/* "Lamsa" (لمسة, a touch): an everyday accessories store. A short, quiet white page: one piece shown large beside its words, a
   pale band with a big title, the products as flat squares, four promises without boxes, then the newsletter and a white
   footer with everything in its middle. Black words, black square buttons, no rounded corners anywhere.
   Everything of this theme is in this file, lamsaPages.ts and public/demo/lamsa: a fix for it never touches the designer, the
   default design or another theme.

   Its pictures are real photos, listed with their photographers and licences in public/demo/lamsa/SOURCES.md. With `samples` the products and the words of a made-up accessories
   store are filled in, and its links open its sample pages (ThemeInfo opensPages). Without them one picture (flowers
   by a window, free to use) comes along for him to replace, no words name a product or promise anything, and every link leads to a part of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/* a sold theme's own colours: the merchant can change each of them in the store designer */
export const LAMSA_INK = "#000000";
const TEXT = "#231f1e";
const GREY = "#4b5563";
/** The pale band, and its small line */
const BLUSH = "#ede3e1";
const ROSE = "#ad3535";
const SALE = "#d92d2d";
/** The kinds of the sample store */
const TYPES = { earrings: bi("Earrings", "أقراط"), necklaces: bi("Necklaces", "سلاسل"), bracelets: bi("Bracelets", "أساور"), more: bi("Watches and glasses", "ساعات ونظارات") };

export function lamsaConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/lamsa/${f}.jpg`;

  c.theme = { ...c.theme, primary: LAMSA_INK, background: "#ffffff", text: TEXT, titleColor: LAMSA_INK, radius: "none", font: "plex", headingFont: "plex", accent: LAMSA_INK, titleStyle: "bold", titleAlign: "center", hairlines: false, spacing: "normal", buttonShape: "square", reveal: true, fx: ["buyPair", "cartFoot", "squareForms", "phoneMenu", "ownInk", "bareIcons", "barAdd", "bottomBar", "evenCards", "cartInk", "midFooter", "roundAdd", "twoLineNames", "lamsa", "cartPick", "cartCards"], sectionTitleSize: 24, buttonColor: LAMSA_INK, saleColor: SALE };
  c.texture = { pattern: "none", watermark: NONE };
  /* white, with a menu button at the start, the name in the middle and the basket at the end. The sample store is written in
     both languages, so it has the language button; on a merchant's store the button follows his own store language */
  c.header = { ...c.header, showMenu: true, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, background: "#ffffff", text: LAMSA_INK };
  c.nav = { style: "button", cartTotal: false, links: [] };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameSize: 26 };
  /* the side menu holds the store's categories, then a few pages of the sample store */
  if (S)
    c.drawer = {
      items: [
        { kind: "categories", visible: true },
        { kind: "custom", visible: true, title: bi("More", "المزيد") },
        { kind: "pages", visible: false },
        { kind: "links", visible: true },
      ],
      custom: [
        { id: "lamsa-menu-about", label: bi("About us", "من نحن"), link: lamsaLink("about"), visible: true },
        { id: "lamsa-menu-journal", label: bi("Journal", "المدونة"), link: lamsaLink("journal"), visible: true },
        { id: "lamsa-menu-contact", label: bi("Contact us", "تواصل معنا"), link: lamsaLink("contact"), visible: true },
      ],
    };
  /* the followed page has no bar above its header: it is off, with plain words ready for the day he turns it on */
  c.announcement = { ...c.announcement, show: false, messages: [{ text: bi("Welcome to our store", "أهلًا بك في متجرنا"), link: "products", color: LAMSA_INK, textColor: "#ffffff" }] };
  /* flat squares on pale grey, the words in the middle under them; the second picture and a black bar along the picture's foot
     under the mouse */
  c.cards = { ...c.cards, style: "flat", image: "square", info: "center", add: "hover", addColor: LAMSA_INK, showName: true, showCategory: true, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: true, showAdd: true, showNotes: false, showShort: false, hoverImage: true, openPage: true, priceColor: LAMSA_INK };
  c.cart = { style: "luxe", full: true, page: true, after: "open" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 24, titleAlign: "start", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: "#ffffff", text: LAMSA_INK, showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true };
  c.footer.about = S ? bi("Everyday accessories: light, simple and made to be worn.", "إكسسوارات لكل يوم: خفيفة وبسيطة وصُنعت لتُلبس.") : NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "lamsa-links",
      kind: "custom",
      visible: true,
      title: bi("Links", "روابط"),
      links: [
        { id: "lamsa-links-all", label: bi("All products", "كل المنتجات"), link: "products", visible: true },
        { id: "lamsa-links-about", label: bi("About us", "من نحن"), link: lamsaLink("about"), visible: true },
        { id: "lamsa-links-sizes", label: bi("Size guide", "دليل المقاسات"), link: lamsaLink("sizes"), visible: true },
        { id: "lamsa-links-care", label: bi("Care guide", "العناية بالقطع"), link: lamsaLink("care"), visible: true },
      ],
    },
    {
      id: "lamsa-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "مساعدة"),
      links: [
        { id: "lamsa-help-faq", label: bi("Questions", "الأسئلة الشائعة"), link: lamsaLink("faq"), visible: true },
        { id: "lamsa-help-delivery", label: bi("Delivery", "التوصيل"), link: lamsaLink("delivery"), visible: true },
        { id: "lamsa-help-returns", label: bi("Returns", "الإرجاع والاستبدال"), link: lamsaLink("returns"), visible: true },
        { id: "lamsa-help-terms", label: bi("Terms and privacy", "الشروط والخصوصية"), link: lamsaLink("terms"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* ---- one piece shown large, its words beside it. On his store: a picture with no product in it, and words that name none ---- */
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "split",
      fullWidth: false,
      orbs: false,
      photo: photo(S ? "cover" : "flowers"),
      photoSide: "start",
      panelColor: "#ffffff",
      /* words in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("Bangle with clear stones", "سوار بأحجار شفافة") : bi("Small things, every day", "أشياء صغيرة لكل يوم"),
      subtitle: S ? bi("A slim gold-colored bangle with a row of small clear stones all the way round.", "سوار رفيع بلون ذهبي يحيط به صف من الأحجار الشفافة الصغيرة.") : bi("Have a look at what we chose for the store.", "ألقِ نظرة على ما اخترناه للمتجر."),
      ...(S ? { price: "18 JOD", size: bi("Sizes S to L", "المقاسات من S إلى L") } : {}),
      button: S ? bi("See the bracelets", "شاهد الأساور") : bi("Shop now", "تسوّق الآن"),
      /* a link can name a real product only, so the sample piece leads to its kind */
      link: S ? `cat:${lang === "ar" ? TYPES.bracelets.ar : TYPES.bracelets.en}` : "products",
      ...(S ? { button2: bi("All pieces", "كل القطع"), link2: "products" } : {}),
      backgrounds: [{ kind: "color", color: "#ffffff", image: "" }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      colors: { title: LAMSA_INK, subtitle: GREY, price: LAMSA_INK, detail: TEXT },
      sizes: { title: 30, subtitle: 16, price: 24, detail: 14, button: 14 },
    },
  };

  /* ---- the pale band with big words ---- */
  const band: SectionConfig = {
    id: "band",
    type: "text",
    visible: true,
    bg: BLUSH,
    settings: {
      title: S ? bi("Selected pieces for less", "قطع مختارة بسعر أقل") : bi("Discover what is new", "اكتشف الجديد"),
      body: S ? bi("While they last", "حتى نفاد الكمية") : bi("Take your time and look around", "خذ وقتك وتصفّح المتجر"),
      align: "center",
      tint: false,
      button: bi("Shop now", "تسوّق الآن"),
      link: "products",
      sizes: { title: 36, body: 20, button: 18 },
      colors: { title: LAMSA_INK, body: ROSE },
    },
  };

  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: { title: S ? bi("All pieces", "كل القطع") : bi("Our products", "منتجاتنا"), columns: 4, phoneColumns: 2, arrange: "rows", showFilters: false, limit: 12 },
  };

  /* ---- the promises: a line icon, a title and a few words, no boxes ---- */
  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    settings: {
      align: "start",
      cardBg: "#ffffff",
      border: "none",
      items: [
        /* no line promises delivery or returns: a store without them would lose it, and the row its fourth (see perkLineWith) */
        { icon: "gift", title: S ? bi("In its own box", "في علبتها الخاصة") : bi("Packed with care", "تغليف بعناية"), desc: S ? bi("With a card on how to keep it", "ومعها بطاقة عن طريقة حفظها") : bi("Every order, big or small", "لكل طلب صغير أو كبير") },
        { icon: "clock", title: S ? bi("Ready in a day", "تجهيز خلال يوم") : bi("Easy to order", "طلب سهل"), desc: S ? bi("We prepare orders every working day", "نجهّز الطلبات كل يوم عمل") : bi("In a few steps", "بخطوات قليلة") },
        { icon: "shield", title: bi("Secure payment", "دفع آمن"), desc: bi("Choose the way that suits you", "اختر الطريقة التي تناسبك") },
        { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: S ? bi("Ask us about a size or a piece", "اسألنا عن مقاس أو قطعة") : bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
      ],
    },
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
      accent: LAMSA_INK,
      buttonColor: LAMSA_INK,
    },
  };

  c.sections = [hero, band, products, perks, newsletter];
  /* the promises again under a category of the sample store (never put on a merchant's store). The product page shows them itself */
  if (S) c.pageBlocks = { category: [{ ...perks, id: "lamsa-category-perks" } as SectionConfig] };
  return c;
}

/** The made-up pieces a Lamsa preview is shown with (photos in public/demo/lamsa): each is named and described by what its photo
    shows. What a piece is made of is said only where the photo's own page says it (leather) */
export function lamsaProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  const wrist = (...left: number[]) => ["S", "M", "L"].map((name, i) => ({ name, quantity: left[i] }));
  type Words = { name: Bi; look: Bi; about: Bi };
  const mk = (n: number, photo: string, type: Bi, price: number, w: Words, sizes: { name: string; quantity: number }[], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(w.name),
    category: L(type),
    price,
    sale: null,
    featured: true,
    quantity: sizes.length ? sizes.reduce((sum, x) => sum + x.quantity, 0) : 9,
    ...(sizes.length ? { sizes } : {}),
    notes: L(w.look),
    description: L(w.about),
    image: `/demo/lamsa/${photo}.jpg`,
    images: [`/demo/lamsa/${photo}.jpg`, `/demo/lamsa/${photo}-near.jpg`],
    ...extra,
  });
  const fresh = { badge: L(bi("New", "جديد")) };
  const T = TYPES;
  /* one of each kind first, so the first row shows the whole store */
  return [
    mk(1, "layered-necklace", T.necklaces, 19, { name: bi("Three-layer necklace", "سلسلة بثلاث طبقات"), look: bi("Gold color, bar and disc", "لون ذهبي، قضيب وقرص"), about: bi("Three thin chains on one clasp: one plain, one with a slim bar and one with a small textured disc.", "ثلاث سلاسل رفيعة بقفل واحد: الأولى سادة، والثانية بقضيب رفيع، والثالثة بقرص صغير منقوش.") }, [], fresh),
    mk(2, "elephant-earrings", T.earrings, 9, { name: bi("Elephant earrings", "أقراط الفيل"), look: bi("Gold color, pale round stone", "لون ذهبي وحجر دائري فاتح"), about: bi("Two little elephants drawn in a gold-colored line, each with a pale round stone for an ear. They sit close to the earlobe.", "فيلان صغيران بخط ذهبي اللون، ولكل منهما حجر دائري فاتح مكان الأذن. يستقران قريبًا من شحمة الأذن.") }, []),
    mk(3, "watch", T.more, 42, { name: bi("Watch with a leather strap", "ساعة بحزام جلد"), look: bi("White dial, brown strap", "ميناء أبيض وحزام بني"), about: bi("A plain white dial with thin lines and no numbers, in a rose-gold-colored case.", "ميناء أبيض بسيط بخطوط رفيعة من دون أرقام، في علبة بلون الذهب الوردي.") }, []),
    mk(4, "jewel-bangle", T.bracelets, 18, { name: bi("Bangle with clear stones", "سوار بأحجار شفافة"), look: bi("Gold color, clear stones", "لون ذهبي وأحجار شفافة"), about: bi("A slim gold-colored bangle with a row of small clear stones all the way round. Wear it alone or beside a plain one.", "سوار رفيع بلون ذهبي يحيط به صف من الأحجار الشفافة الصغيرة. البسه وحده أو بجانب سوار سادة.") }, wrist(3, 6, 4), fresh),
    mk(5, "turquoise-earrings", T.earrings, 11, { name: bi("Turquoise-blue drop earrings", "أقراط متدلية بلون فيروزي"), look: bi("Round beads on hooks", "خرز دائري بخطاف"), about: bi("One round bead on each hook, turquoise blue with fine brown veins. The veins differ from one bead to the next.", "خرزة دائرية في كل خطاف، بلون فيروزي وعروق بنية رفيعة. تختلف العروق من خرزة إلى أخرى.") }, []),
    mk(6, "purple-pendant", T.necklaces, 14, { name: bi("Purple stone pendant", "سلسلة بحجر بنفسجي"), look: bi("Silver color, pointed stone", "لون فضي وحجر مدبب"), about: bi("A six-sided purple stone that ends in a point, on a fine silver-colored chain.", "حجر بنفسجي سداسي الأوجه بطرف مدبب، على سلسلة رفيعة بلون فضي.") }, []),
    mk(7, "pattern-bangle", T.bracelets, 15, { name: bi("Patterned bangle", "سوار منقوش"), look: bi("Paisley in red and green", "نقشة بالأحمر والأخضر"), about: bi("A wide bangle with a paisley band in red, green and black outside, and a plain gold color inside.", "سوار عريض بنقشة ملونة بالأحمر والأخضر والأسود من الخارج، ولون ذهبي سادة من الداخل.") }, wrist(4, 7, 3), { sale: 11 }),
    mk(8, "blue-glasses", T.more, 16, { name: bi("Light blue sunglasses", "نظارة شمسية زرقاء"), look: bi("Clear blue frame, blue lenses", "إطار أزرق شفاف وعدسات زرقاء"), about: bi("A narrow rectangular frame you can see through, with lenses in the same blue.", "إطار مستطيل ضيق وشفاف، بعدسات من اللون الأزرق نفسه.") }, [], { sale: 12 }),
    mk(9, "link-necklace", T.necklaces, 24, { name: bi("Long-link necklace with a disc", "سلسلة حلقات طويلة بقرص"), look: bi("Warm gold color", "لون ذهبي دافئ"), about: bi("Flat, long links with an uneven, handmade look, a small plain disc in the middle and a hook to close it.", "حلقات طويلة مسطحة غير متساوية كأنها شغل يد، وقرص صغير سادة في الوسط، وتُغلق بخطاف.") }, []),
    mk(10, "gold-bangle", T.bracelets, 12, { name: bi("Plain thin bangle", "سوار رفيع سادة"), look: bi("Gold color", "لون ذهبي"), about: bi("One thin, smooth line around the wrist. Easy to wear with two or three others.", "خط رفيع أملس حول المعصم. يسهل لبسه مع سوارين أو ثلاثة.") }, wrist(5, 8, 5)),
    mk(11, "galaxy-earrings", T.earrings, 10, { name: bi("Galaxy earrings", "أقراط المجرّة"), look: bi("Silver color, blue and purple", "لون فضي مع الأزرق والبنفسجي"), about: bi("Two shiny domes with a night sky in blue and purple inside. They close at the back with a small lever.", "قبتان لامعتان بداخلهما سماء ليل بالأزرق والبنفسجي. تُغلقان من الخلف بمشبك صغير.") }, []),
    mk(12, "anchor-bracelet", T.bracelets, 16, { name: bi("Leather bracelet with an anchor", "سوار جلد بمرساة"), look: bi("Dark leather, gold-colored anchor", "جلد داكن ومرساة بلون ذهبي"), about: bi("A long, dark leather cord that wraps around the wrist and closes on a gold-colored anchor.", "حبل جلد داكن وطويل يلتف حول المعصم ويُغلق بمرساة ذهبية اللون.") }, []),
    mk(13, "crane-necklace", T.necklaces, 17, { name: bi("Paper crane necklace", "سلسلة طائر الورق"), look: bi("Silver color", "لون فضي"), about: bi("A folded paper crane drawn in thin lines, held by the chain at both wings.", "طائر من الورق المطوي مرسوم بخطوط رفيعة، تمسكه السلسلة من الجناحين.") }, []),
    mk(14, "tassel-bangle", T.bracelets, 13, { name: bi("Bangle with tassels", "سوار بشراشيب"), look: bi("Tassels and small leaves", "شراشيب وأوراق صغيرة"), about: bi("A thin gold-colored bangle with three bright thread tassels and small leaves between them.", "سوار رفيع بلون ذهبي تتدلى منه ثلاث شراشيب ملونة وبينها أوراق صغيرة.") }, wrist(2, 5, 3), { sale: 9 }),
    mk(15, "blue-pendant", T.necklaces, 14, { name: bi("Blue stone pendant", "سلسلة بحجر أزرق"), look: bi("Silver color, pointed stone", "لون فضي وحجر مدبب"), about: bi("A bright blue stone with a few dark veins that ends in a point, on a fine silver-colored chain.", "حجر أزرق زاهٍ بعروق داكنة قليلة وطرف مدبب، على سلسلة رفيعة بلون فضي.") }, []),
  ];
}
