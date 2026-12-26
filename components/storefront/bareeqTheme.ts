import type { Lang } from "../content";
import type { Bi, NavMenu, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig } from "./config";
import { bareeqLink } from "./bareeqPages";
import type { StoreProduct } from "./useStoreData";

/* "Bareeq" (بريق, a shine): a make-up store in the style of a paper collage. Product photos cut as nonagons, trapezoids,
   octagons and circles, each in a thin outline with a coloured copy behind it, white boxes with a hard shadow on patterned
   bands, bands that end in a zigzag, a slope or a wave, and moving bars of words between them.
   Everything of this theme is in this file, bareeqPages.ts and public/demo/bareeq: a fix for it never touches the designer,
   the default design or another theme.

   Its pictures are listed in public/demo/bareeq/SOURCES.md: AI pictures and two photo bands in the sample store (real-*), which never go to a
   merchant, and CC0 flowers in our own flat shapes on his (free-*). With `samples` the products, the
   words and the numbers of a made-up shop are filled in and its menu opens its sample pages (ThemeInfo opensPages). Without
   them no words name a product or promise anything, and every link leads to a part of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/* a sold theme's own colours: the merchant can change each of them in the store designer */
export const BAREEQ_DARK = "#333333";
const PAGE = "#f7f5ef";
const INK = "#231f1e";
const PLUM = "#484045";
/** The rows' outlines and the coloured copies behind the photos are all worked out from this one (globals.css) */
const ACCENT = "#5c3e62";
/** The kinds of make-up of the sample store */
const TYPES = { lips: bi("Lipsticks", "أحمر الشفاه"), gloss: bi("Lip gloss", "ملمّع الشفاه"), brushes: bi("Brushes", "الفرش"), eyes: bi("Eyes", "العيون"), nails: bi("Nails", "الأظافر"), sets: bi("Sets", "المجموعات") };

export function bareeqConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/bareeq/${f}.jpg`;
  const mark = (f: string) => `/demo/bareeq/${f}.svg`;
  /* a link to one of the sample kinds (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;

  c.theme = { ...c.theme, primary: BAREEQ_DARK, background: PAGE, text: INK, titleColor: "#000000", radius: "md", font: "vazir", headingFont: "vazir", accent: ACCENT, titleStyle: "bold", titleWeight: "regular", titleAlign: "center", hairlines: false, spacing: "normal", buttonShape: "soft", reveal: false, fx: ["buyStack", "addToast", "phoneMenu", "ownInk", "squareForms", "twoLineNames", "lightNames", "veilNames", "noViewAll", "midFooter", "cartInk", "plainOffers", "bareeq", "cartTable", "cartPick"], sectionTitleSize: 30, buttonColor: BAREEQ_DARK, saleColor: "#c22a41" };
  c.texture = { pattern: "none", watermark: NONE };
  /* a white bar between two thin lines. The sample store is written in both languages, so it has the language
     button; on a merchant's store the button follows his own store language */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: false, background: "#ffffff", text: "#000000" };
  const kinds: NavMenu = { kind: "categories", pictures: false, counts: false, look: "list" };
  /* the links at the start, the name in the middle, the buttons at the end */
  c.nav = {
    style: "links",
    place: "start",
    links: S
      ? [
          { ...bi("Home", "الرئيسية"), to: "slides" },
          { ...bi("Categories", "التصنيفات"), to: "types", menu: kinds },
          { ...bi("Journal", "المدونة"), to: bareeqLink("journal") },
          { ...bi("Contact us", "تواصلي معنا"), to: bareeqLink("contact") },
        ]
      : [
          { ...bi("Home", "الرئيسية"), to: "slides" },
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Categories", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("Contact us", "تواصل معنا"), to: "footer" },
        ],
  };
  /* the kinds are already in the menu's own list, so the phone's menu does not name them twice */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameSize: 34 };
  c.announcement = { ...c.announcement, show: false, messages: [] };
  /* no frame around the card: the cut photo, then the name and the price in the middle */
  c.cards = { ...c.cards, style: "flat", image: "square", info: "center", add: "wide", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: false, hoverImage: true, openPage: true, priceColor: "#4f4f4f" };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 20, titleAlign: "start" };
  c.footer = { ...c.footer, style: "full", background: "#fbfbfb", text: "#4b4b4b", showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true, sizes: { title: 18, name: 40 } };
  c.footer.about = S ? bi("Make-up, brushes and nail polish, tried in our shop before they reach the shelf.", "مكياج وفرش وطلاء أظافر، نجرّبها في متجرنا قبل أن تصل إلى الرف.") : NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "bareeq-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Important links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store "Important links" is his own pages' column */
      links: [
        { id: "bareeq-links-about", label: bi("About us", "من نحن"), link: bareeqLink("about"), visible: true },
        { id: "bareeq-links-journal", label: bi("Journal", "المدونة"), link: bareeqLink("journal"), visible: true },
        { id: "bareeq-links-contact", label: bi("Contact us", "تواصل معنا"), link: bareeqLink("contact"), visible: true },
        { id: "bareeq-links-faq", label: bi("Questions", "الأسئلة الشائعة"), link: bareeqLink("faq"), visible: true },
        { id: "bareeq-links-delivery", label: bi("Delivery", "التوصيل"), link: bareeqLink("delivery"), visible: true },
        { id: "bareeq-links-returns", label: bi("Exchanges", "الاستبدال"), link: bareeqLink("returns"), visible: true },
        { id: "bareeq-links-shades", label: bi("Find your shade", "اختاري درجتك"), link: bareeqLink("shades"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* ---- the moving bars between the blocks ---- */
  const bar = (id: string, background: string, color: string, items: Bi[]): SectionConfig => ({ id, type: "ribbon", visible: true, settings: { items, background, color, motion: "move", speed: "slow", size: 24 } });
  const bar1 = bar("bar-1", BAREEQ_DARK, "#ffffff", S ? [bi("New lipstick shades are here", "وصلت درجات جديدة من أحمر الشفاه"), bi("Not sure about a shade? Ask us", "محتارة في الدرجة؟ اسألينا"), bi("A small gift card with every present", "بطاقة صغيرة مع كل هدية")] : [bi("Welcome to our store", "أهلًا بك في متجرنا"), bi("Discover what is new", "اكتشف الجديد")]);
  const bar2 = bar("bar-2", "#474747", "#ffffff", S ? [bi("Lipsticks", "أحمر شفاه"), bi("Gloss", "ملمّع"), bi("Eyes", "عيون"), bi("Nails", "أظافر"), bi("Brushes", "فرش")] : [bi("Chosen with care", "مختارة بعناية"), bi("Happy to help", "يسعدنا أن نساعدك")]);
  const bar3 = bar("bar-3", "#f5d332", PLUM, [bi("Gifts wrapped by hand", "هدايا نغلّفها يدويًا"), bi("Write your words, we add the card", "اكتبي كلماتك ونضيف البطاقة")]);

  /* ---- the pictures at the top: geometric shapes, a photo in a circle and the words beside it ---- */
  const slide = (n: number, title: Bi, text: Bi, link = "products") => ({ key: `bareeq-s${n}`, image: photo(`${S ? "real" : "free"}-slide-${n}`), link, title, text });
  const slides: SectionConfig = {
    id: "slides",
    type: "slides",
    visible: true,
    settings: {
      autoplay: true,
      seconds: 6,
      ratio: "wide",
      slides: S
        ? [
            slide(1, bi("The red you reach for", "أحمر يليق بكل يوم"), bi("Coral, burgundy, a deep red or a soft peach. Six shades, from quiet to loud.", "مرجاني أو عنابي أو أحمر داكن أو خوخي ناعم. ست درجات، من الهادئ إلى الجريء."), "lips"),
            slide(2, bi("Two coats and you are ready", "طبقتان وأنتِ جاهزة"), bi("Glossy nail colors in red, magenta and plum, in heavy glass bottles.", "ألوان أظافر لامعة بالأحمر والفوشيا والبرقوقي، في عبوات زجاجية ثقيلة."), "nails"),
            slide(3, bi("Shine that stays light", "لمعة خفيفة على شفتيك"), bi("Pink and rose gloss to wear alone or over your lipstick.", "ملمّع وردي وآخر بلون الورد، وحده أو فوق أحمر الشفاه."), "face"),
          ]
        : [
            slide(1, bi("Discover what is new", "اكتشف الجديد"), bi("Pieces we chose with care, all in one place.", "قطع اخترناها بعناية، في مكان واحد.")),
            slide(2, bi("Color for every mood", "لون لكل مزاج"), bi("Look around and take your time.", "تصفّح على مهلك.")),
            slide(3, bi("Start with what you love", "ابدأ بما تحب"), bi("Every product is one press away.", "كل المنتجات على بُعد ضغطة.")),
          ],
    },
  };

  /* ---- a white box on a patterned band ---- */
  const welcome: SectionConfig = {
    id: "welcome",
    type: "text",
    visible: true,
    bg: "#fbded3",
    settings: {
      title: S ? bi("Welcome to Bareeq", "أهلًا بك في بريق") : bi("Welcome to our store", "أهلًا بك في متجرنا"),
      body: S
        ? bi("We are a small make-up shop with a short list: a few good lipsticks, a light gloss, brushes that last, and nail colors we wear ourselves.\nEach product is described the way we would tell a friend, with what it does well and what it does not.", "متجر مكياج صغير بقائمة قصيرة: أحمر شفاه جيد، وملمّع خفيف، وفرش تعيش طويلًا، وألوان أظافر نضعها نحن.\nنصف كل منتج كما نصفه لصديقة: ما يجيده وما لا يجيده.")
        : bi("Look through our products, and write to us if you need help choosing.", "تصفّح منتجاتنا، واكتب لنا إن احتجت إلى مساعدة في الاختيار."),
      align: "center",
      tint: false,
      width: "full",
      sizes: { title: 30, body: 18 },
    },
  };

  /* ---- the rows of products, one for each kind, each with a cut of its own (globals.css, by the block's id) ---- */
  const row = (id: string, arrange: "slide" | "rows", title: Bi, sub: Bi, productIds: number[], extra: { source?: "pinned" } = {}): SectionConfig => ({ id, type: "collection", visible: true, titleLook: { sub }, settings: { title, productIds, count: Math.max(6, productIds.length), /* (two wide ones in a sliding row; three products stand still) */ columns: arrange === "slide" && productIds.length !== 3 ? 2 : 3, phoneColumns: 1, arrange, ...extra } });
  /* the ids are the ones the cuts are drawn by, so "face" stays the name of the second row whatever it holds */
  const lips = row("lips", "slide", bi("Lipsticks", "أحمر الشفاه"), bi("Six shades, from soft peach to deep violet", "ست درجات، من الخوخي الناعم إلى البنفسجي الداكن"), [-1, -2, -3, -4, -5, -6]);
  const face = row("face", "rows", bi("Lip gloss", "ملمّع الشفاه"), bi("Alone, or over your lipstick", "وحده أو فوق أحمر الشفاه"), [-7, -8, -9]);
  const brushes = row("brushes", "rows", bi("Brushes and sponges", "الفرش والإسفنج"), bi("Soft hair, firm handles, easy to wash", "شعر ناعم ومقابض ثابتة وغسل سهل"), [-11, -12, -14]);
  const eyes = row("eyes", "slide", bi("Eyes", "مكياج العيون"), bi("A palette, a mascara and two small brushes", "علبة ظلال وماسكارا وفرشاتان صغيرتان"), [-15, -16, -17]);
  const nails = row("nails", "slide", bi("Nail polish", "طلاء الأظافر"), bi("Two coats, a few minutes, no streaks", "طبقتان وبضع دقائق من دون خطوط"), [-18, -19, -20, -21, -22]);
  const gifts = row("gifts", "slide", bi("Sets", "المجموعات"), bi("Pieces that go well together, ready to give", "قطع متناسقة وجاهزة للإهداء"), [-23, -24, -25, -26]);

  /* on his store: all his products, then the ones he pinned, then what is on offer */
  const products: SectionConfig = { id: "products", type: "products", visible: true, titleLook: { sub: bi("Everything we have now", "كل ما لدينا الآن") }, settings: { title: bi("Our products", "منتجاتنا"), columns: 2, phoneColumns: 1, arrange: "slide", showFilters: false, limit: 12 } };
  const picks = row("picks", "rows", bi("Our picks", "اختياراتنا"), bi("A few pieces to start with", "بعض القطع لتبدأ بها"), [], { source: "pinned" });
  const deals: SectionConfig = { id: "deals", type: "discounts", visible: true, titleLook: { sub: bi("While they last", "حتى نفاد الكمية") }, settings: { title: bi("On offer", "عروض"), count: 6, columns: 3, phoneColumns: 1, arrange: "rows" } };

  /* ---- the kinds of make-up in small dark squares. On his store: his own categories with their products' photos ---- */
  const tile = (f: string, t: Bi) => ({ image: photo(f), label: t, link: type(t) });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    titleLook: { sub: S ? bi("Start with what you need today", "ابدئي بما تحتاجينه اليوم") : bi("Start with what you need", "ابدأ بما تحتاجه") },
    settings: { auto: true, title: bi("Store categories", "أقسام المتجر"), columns: 6, style: "classic", nameLook: "shade", items: S ? [tile("real-lip-coral-near", TYPES.lips), tile("real-gloss-pink-near", TYPES.gloss), tile("real-brush-wood-near", TYPES.brushes), tile("real-palette-near", TYPES.eyes), tile("real-nail-red-near", TYPES.nails), tile("real-set-lips-near", TYPES.sets)] : [] },
  };

  /* ---- one product with a large photo on slanted stripes (sample only) ---- */
  const special: SectionConfig = {
    id: "special",
    type: "text",
    visible: true,
    bg: "#ffffff",
    settings: {
      title: bi("Deep red lipstick", "أحمر شفاه أحمر داكن"),
      body: bi("One swipe gives full color with a soft shine. It feels like a balm for the first hour, then settles into a stain that fades evenly. Start from the middle of the lip and work outward.", "مسحة واحدة تعطي لونًا كاملًا بلمعة هادئة. ملمسه كالبلسم في الساعة الأولى، ثم يثبت ويخف بالتساوي. ابدئي من وسط الشفة نحو الأطراف."),
      align: "start",
      tint: false,
      image: photo("real-lip-red"),
      imageSide: "start",
      button: bi("Shop lipsticks", "تسوّقي أحمر الشفاه"),
      link: type(TYPES.lips),
      sizes: { title: 36, body: 16, button: 14 },
      colors: { title: BAREEQ_DARK, body: BAREEQ_DARK },
    },
  };

  /* ---- what the shop is about: line icons in rings on a pink band that ends in a slope ---- */
  const ring = (f: string, label: Bi) => ({ image: mark(f), label, link: "" });
  const perks: SectionConfig = {
    id: "perks",
    type: "tiles",
    visible: true,
    bg: "#fdcfd2",
    titleLook: { size: 36, color: BAREEQ_DARK },
    settings: {
      title: S ? bi("Why shop with us", "مميزات المتجر") : bi("Shopping with us", "التسوّق معنا"),
      columns: 4,
      style: "circles",
      items: S
        ? [ring("icon-star", bi("Tried by us first", "نجرّبها أولًا")), ring("icon-truck", bi("To your door", "حتى باب بيتك")), ring("icon-burst", bi("A short, chosen list", "قائمة قصيرة مختارة")), ring("icon-card", bi("Pay as you like", "ادفعي كما يناسبك"))]
        : [ring("icon-star", bi("Chosen with care", "مختارة بعناية")), ring("icon-truck", bi("Packed for you", "نجهّز طلبك")), ring("icon-burst", bi("New pieces", "قطع جديدة")), ring("icon-card", bi("Easy to order", "طلب سهل"))],
    },
  };

  /* ---- three numbers of the made-up shop (sample only) ---- */
  const count = (f: string, label: Bi, text: Bi) => ({ image: mark(f), label, text, link: "" });
  const numbers: SectionConfig = { id: "numbers", type: "tiles", visible: true, settings: { title: NONE, columns: 3, style: "circles", items: [count("count-heart", bi("3200+", "3200+"), bi("Happy customers", "عميلة سعيدة")), count("count-box", bi("140+", "140+"), bi("Products", "منتج")), count("count-parcel", bi("900+", "900+"), bi("Gifts sent", "هدية أرسلناها"))] } };

  /* ---- the season's offer in a white box with a dark shadow, over a wave (sample only) ---- */
  const sale: SectionConfig = {
    id: "sale",
    type: "text",
    visible: true,
    bg: "#fcd1c9",
    settings: { title: bi("Winter offers", "عروض الشتاء"), body: bi("Lower prices on a lipstick, a gloss, a mascara and a nail color until the end of the month.", "أسعار أقل على أحمر شفاه وملمّع وماسكارا وطلاء أظافر حتى نهاية الشهر."), align: "center", tint: false, width: "full", button: bi("Shop now", "تسوّقي الآن"), link: "lips", sizes: { title: 36, body: 18, button: 14 }, colors: { title: PLUM, body: PLUM } },
  };
  const news: SectionConfig = {
    id: "news",
    type: "tiles",
    visible: true,
    bg: "#ff6c84",
    settings: {
      title: NONE,
      columns: 3,
      style: "classic",
      nameLook: "under",
      items: [
        { image: photo("real-card-1"), label: bi("Three lipsticks in one set", "ثلاثة ألوان في مجموعة"), text: bi("For less than buying them apart", "بسعر أقل من شرائها منفردة"), link: type(TYPES.sets) },
        { image: photo("real-card-2"), label: bi("Brushes in a linen bag", "فرش في كيس من الكتان"), text: bi("Wooden handles, soft hair", "مقابض خشبية وشعر ناعم"), link: type(TYPES.sets) },
        { image: photo("real-card-3"), label: bi("New gloss on the shelf", "ملمّع جديد على الرف"), text: bi("Bright fuchsia, not sticky", "فوشيا زاهٍ لا يلتصق"), link: type(TYPES.gloss) },
      ],
    },
  };

  /* ---- a short list in a white box on a dotted mint band with a torn edge (sample only) ---- */
  const reasons: SectionConfig = {
    id: "reasons",
    type: "text",
    visible: true,
    bg: "#cff7ee",
    settings: { title: bi("5 things we do for every order", "٥ أشياء نفعلها مع كل طلب"), body: bi("1. We check the date and the seal of every product.\n2. We test each shade on skin and write what we saw.\n3. We wrap glass bottles one by one.\n4. We answer shade questions with a photo in daylight.\n5. We add a card with your words when it is a gift.", "١. نتفحص تاريخ كل منتج وغلافه.\n٢. نجرّب كل درجة على البشرة ونكتب ما رأيناه.\n٣. نلف العبوات الزجاجية واحدة واحدة.\n٤. نجيب عن أسئلة الدرجات بصورة في ضوء النهار.\n٥. نضيف بطاقة بكلماتك حين يكون الطلب هدية."), align: "start", tint: false, width: "full", sizes: { title: 30, body: 18 } },
  };

  /* ---- the two wide dark banners ---- */
  const wide = (id: string, f: string, title: Bi, text: Bi, link: string, button: Bi = NONE, accent?: string): SectionConfig => ({ id, type: "banners", visible: true, settings: { height: "normal", items: [{ image: photo(f), title, text, button, link, variant: "photo", panel: "none", position: "center", titleColor: "#ffffff", textColor: "#ffffff", titleSize: 44, textSize: 24, ...(accent ? { accent } : {}) }] } });
  const wide1 = wide("wide-1", S ? "real-wide-1" : "free-wide", S ? bi("A full look, five pieces", "إطلالة كاملة بخمس قطع") : bi("Choose with ease", "اختر براحتك"), S ? bi("Two lipsticks, a gloss, a brush and a polish", "أحمرا شفاه وملمّع وفرشاة وطلاء") : bi("All our products in one place", "كل منتجاتنا في مكان واحد"), S ? bareeqLink("journal") : "products");
  const wide2 = wide("wide-2", "real-wide-2", bi("Not sure which shade?", "محتارة أي درجة تختارين؟"), NONE, bareeqLink("shades"), bi("Press here", "اضغطي هنا"), "#f6cf3e");

  /* ---- words beside an octagon photo in a wide white box ---- */
  const gift: SectionConfig = {
    id: "gift",
    type: "text",
    visible: true,
    bg: "#f1f1f1",
    settings: {
      title: S ? bi("Looking for the right gift?", "تبحثين عن هدية مناسبة؟") : bi("Need help choosing?", "تحتاج مساعدة في الاختيار؟"),
      body: S ? bi("Tell us what she usually wears and your budget. We choose the shades, wrap them by hand and add a card with your words.", "أخبرينا بما تضعه عادة وبميزانيتك. نختار الدرجات، ونغلفها يدويًا، ونضيف بطاقة بكلماتك.") : bi("Write to us and we will help you find what suits you.", "اكتب لنا ونساعدك على إيجاد ما يناسبك."),
      align: "center",
      tint: false,
      image: photo(S ? "real-set-lips" : "free-bottle"),
      imageSide: "end",
      button: S ? bi("See the sets", "شاهدي المجموعات") : bi("Contact us", "تواصل معنا"),
      link: S ? "gifts" : "footer",
      sizes: { title: 36, body: 18, button: 14 },
    },
  };

  /* ---- made-up makers' marks, and a pale box about paying (sample only) ---- */
  const maker = (n: number, name: Bi) => ({ image: photo(`maker-${n}`), label: name, link: "" });
  const makers: SectionConfig = { id: "makers", type: "tiles", visible: true, bg: "#ffffff", settings: { title: bi("Browse by maker", "تصفّحي حسب العلامة"), columns: 4, style: "logos", items: [maker(1, bi("Zahwan", "زهوان")), maker(2, bi("Nadwa", "ندوة")), maker(3, bi("Talnoor", "تالنور")), maker(4, bi("Dovelin", "دوفلين"))] } };
  const pay: SectionConfig = {
    id: "pay",
    type: "text",
    visible: true,
    bg: "#ffffff",
    settings: { title: bi("Pay when it reaches you", "ادفعي عند الاستلام"), body: bi("Open the box, check the shades, then pay the driver in cash or by card.", "افتحي العلبة وتفقدي الدرجات، ثم ادفعي للمندوب نقدًا أو بالبطاقة."), align: "start", tint: false, image: photo("real-nail-plum"), imageSide: "end", button: bi("Read more", "اقرئي المزيد"), link: bareeqLink("delivery"), sizes: { title: 28, body: 16, button: 14 } },
  };

  c.sections = S ? [bar1, slides, welcome, lips, types, special, face, perks, numbers, sale, news, brushes, reasons, wide1, eyes, bar2, nails, gift, gifts, bar3, makers, pay, wide2] : [bar1, slides, welcome, products, types, picks, perks, wide1, deals, bar2, gift];
  return c;
}

/** The made-up products a Bareeq preview is shown with (the real photos in public/demo/bareeq): named, described and priced as a shop would */
export function bareeqProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  const T = TYPES;
  const mk = (n: number, file: string, type: Bi, price: number, quantity: number, name: Bi, notes: Bi, about: Bi, extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(name),
    category: L(type),
    price,
    sale: null,
    featured: true,
    quantity,
    notes: L(notes),
    description: L(about),
    image: `/demo/bareeq/real-${file}.jpg`,
    images: [`/demo/bareeq/real-${file}.jpg`],
    ...extra,
  });
  const fresh = { badge: L(bi("New", "جديد")) };
  return [
    mk(1, "lip-red", T.lips, 12, 18, bi("Deep red lipstick", "أحمر شفاه أحمر داكن"), bi("Classic red, 3.5 g", "أحمر كلاسيكي، ٣٫٥ غ"), bi("Full color in one swipe with a soft shine. It fades evenly, so you can touch it up without a mirror.", "لون كامل بمسحة واحدة ولمعة هادئة. يخف بالتساوي، فتجددينه من دون مرآة.")),
    mk(2, "lip-coral", T.lips, 12, 14, bi("Coral lipstick", "أحمر شفاه مرجاني"), bi("Bright coral, 3.5 g", "مرجاني زاهٍ، ٣٫٥ غ"), bi("A lively coral that lifts the whole face in daylight. One coat is enough for work, two for the evening.", "مرجاني حيوي يضيء الوجه في ضوء النهار. طبقة واحدة تكفي للعمل، واثنتان للمساء."), fresh),
    mk(3, "lip-burgundy", T.lips, 12, 9, bi("Burgundy lipstick", "أحمر شفاه عنابي"), bi("Dark wine, 3.5 g", "خمري داكن، ٣٫٥ غ"), bi("Dark and creamy. Start from the middle of the lip, because the first touch holds the most color.", "داكن وكريمي الملمس. ابدئي من وسط الشفة، فاللمسة الأولى تحمل أكثر اللون.")),
    mk(4, "lip-orange", T.lips, 11, 16, bi("Orange shimmer lipstick", "أحمر شفاه برتقالي لامع"), bi("Warm orange, 3.5 g", "برتقالي دافئ، ٣٫٥ غ"), bi("A fine shimmer that shows most in the sun. It looks best with bare eyes and a little mascara.", "لمعة ناعمة تظهر أكثر تحت الشمس. يناسبه مكياج عيون خفيف مع قليل من الماسكارا.")),
    mk(5, "lip-violet", T.lips, 13, 7, bi("Violet shimmer lipstick", "أحمر شفاه بنفسجي لامع"), bi("Deep violet, 3.5 g", "بنفسجي داكن، ٣٫٥ غ"), bi("The boldest shade we have. Dab it on with a finger first if you want it softer.", "أجرأ درجة لدينا. ربّتي عليها بإصبعك أولًا إن أردتها أخف."), { sale: 10 }),
    mk(6, "lip-peach", T.lips, 11, 20, bi("Peach lipstick", "أحمر شفاه خوخي"), bi("Soft peach, 3.5 g", "خوخي ناعم، ٣٫٥ غ"), bi("Close to the lips' own color, only warmer. Easy to put on without a mirror.", "قريب من لون الشفاه الطبيعي لكنه أدفأ. سهل الاستخدام من دون مرآة.")),
    mk(7, "gloss-pink", T.gloss, 8, 22, bi("Pink lip gloss", "ملمّع شفاه وردي"), bi("Milky pink, 5 ml", "وردي حليبي، ٥ مل"), bi("A soft pink that does not stick to your hair. Wear it alone or over lipstick.", "وردي ناعم لا يلتصق بالشعر. ضعيه وحده أو فوق أحمر الشفاه.")),
    mk(8, "gloss-rose", T.gloss, 9, 13, bi("Rose lip gloss", "ملمّع شفاه بلون الورد"), bi("Dusty rose, 5 ml", "وردي هادئ، ٥ مل"), bi("A little more color than a clear gloss and just as light.", "لونه أوضح قليلًا من الملمّع الشفاف وخفيف مثله."), { sale: 7 }),
    mk(9, "gloss-fuchsia", T.gloss, 9, 17, bi("Fuchsia lip gloss", "ملمّع شفاه فوشيا"), bi("Bright fuchsia, 6 ml", "فوشيا زاهٍ، ٦ مل"), bi("Strong color in a square tube with a soft tip. A thin layer goes a long way.", "لون قوي في عبوة مربعة برأس ناعم. طبقة رقيقة منه تكفي."), fresh),
    mk(10, "gloss-bubble", T.gloss, 9, 15, bi("Shimmer pink gloss", "ملمّع شفاه وردي لامع"), bi("Pearl pink, 6 ml", "وردي لؤلؤي، ٦ مل"), bi("A pearly pink that catches the light. Put it on the middle of the lips only for a fuller look.", "وردي لؤلؤي يعكس الضوء. ضعيه في وسط الشفاه فقط لتبدو أكثر امتلاء.")),
    mk(11, "brush-wood", T.brushes, 14, 13, bi("Bamboo powder brush", "فرشاة بودرة من الخيزران"), bi("Soft synthetic hair, 18 cm", "شعر صناعي ناعم، ١٨ سم"), bi("Round and full, for powder over the whole face. Wash it once a week with mild soap and dry it flat.", "مستديرة وكثيفة، للبودرة على الوجه كله. اغسليها أسبوعيًا بصابون لطيف وجففيها مستلقية.")),
    mk(12, "brush-glitter", T.brushes, 16, 8, bi("Gold glitter brush", "فرشاة بمقبض ذهبي لامع"), bi("Dense black hair, clear handle", "شعر أسود كثيف ومقبض شفاف"), bi("A wide head for cheeks and powder. The gold flecks are sealed inside the handle, so they never come off.", "رأس عريض للخدود والبودرة. الحبيبات الذهبية داخل المقبض نفسه فلا تتساقط."), fresh),
    mk(13, "brush-liner", T.brushes, 6, 21, bi("Fine liner brush", "فرشاة تحديد رفيعة"), bi("Bamboo handle, 15 cm", "مقبض خيزران، ١٥ سم"), bi("A pointed tip for a thin line along the lashes. Wipe it after each use to keep the point.", "رأس مدبب لخط رفيع بمحاذاة الرموش. امسحيها بعد كل استخدام ليبقى رأسها حادًا.")),
    mk(14, "sponge", T.brushes, 5, 26, bi("Pink blending sponge", "إسفنجة مكياج وردية"), bi("One piece, washable", "قطعة واحدة قابلة للغسل"), bi("Wet it, squeeze it out, then tap. It grows when wet and leaves no lines.", "بلليها واعصريها ثم ربّتي. يكبر حجمها حين تبتل ولا تترك خطوطًا.")),
    mk(15, "palette", T.eyes, 28, 11, bi("Large eyeshadow palette", "علبة ظلال كبيرة"), bi("Browns, corals and cool shades", "بنيات ومرجاني ودرجات باردة"), bi("Quiet browns for the day and stronger colors for the evening, all in one box. The brushes are sold separately.", "بنيات هادئة للنهار وألوان أقوى للمساء في علبة واحدة. الفرش تُباع منفصلة."), fresh),
    mk(16, "mascara", T.eyes, 13, 19, bi("Black mascara", "ماسكارا سوداء"), bi("Full brush, 9 ml", "فرشاة كثيفة، ٩ مل"), bi("Separates the lashes first, then adds body with a second coat. Comes off with warm water.", "تفصل الرموش أولًا، ثم تكثفها في الطبقة الثانية. تُزال بالماء الدافئ."), { sale: 10 }),
    mk(17, "brush-eyes", T.eyes, 15, 12, bi("Two eyeshadow brushes", "فرشاتا ظلال للعيون"), bi("White hair, black handles", "شعر أبيض ومقابض سوداء"), bi("A rounded one to blend and a flat one to press the color on the lid.", "واحدة مستديرة للدمج، وأخرى مسطحة لتثبيت اللون على الجفن.")),
    mk(18, "nail-red", T.nails, 6, 28, bi("Red nail polish", "طلاء أظافر أحمر"), bi("Glossy cherry, 11 ml", "كرزي لامع، ١١ مل"), bi("Covers in two coats and dries in about five minutes.", "يغطي بطبقتين ويجف خلال خمس دقائق تقريبًا.")),
    mk(19, "nail-blush", T.nails, 6, 21, bi("Coral pink polish", "طلاء أظافر وردي مرجاني"), bi("Warm pink, 13 ml", "وردي دافئ، ١٣ مل"), bi("Clean and quiet, for every day. Small chips hardly show.", "نظيف وهادئ لكل يوم. والخدوش الصغيرة بالكاد تظهر.")),
    mk(20, "nail-magenta", T.nails, 6, 17, bi("Magenta nail polish", "طلاء أظافر فوشيا"), bi("Bright and glossy, 11 ml", "زاهٍ ولامع، ١١ مل"), bi("A strong pink that suits short nails too. Finish with a clear coat to keep its shine.", "وردي قوي يناسب الأظافر القصيرة أيضًا. ضعي فوقه طبقة شفافة لتبقى لمعته."), fresh),
    mk(21, "nail-plum", T.nails, 6, 10, bi("Plum nail polish", "طلاء أظافر برقوقي"), bi("Dark plum, 11 ml", "برقوقي داكن، ١١ مل"), bi("Nearly black indoors, purple in the sun. Use a base coat so it does not stain.", "يكاد يكون أسود في الداخل وأرجوانيًا تحت الشمس. ضعي طبقة أساس حتى لا يصبغ الظفر.")),
    mk(22, "nail-rose", T.nails, 6, 15, bi("Berry rose polish", "طلاء أظافر توتي"), bi("Deep rose, 13 ml", "وردي داكن، ١٣ مل"), bi("Between red and pink, and easy to wear with any color.", "بين الأحمر والوردي، ويتناسق مع كل الألوان."), { sale: 5 }),
    mk(23, "set-lips", T.sets, 32, 9, bi("Three lipsticks set", "مجموعة ثلاثة ألوان للشفاه"), bi("Burgundy, red and coral", "عنابي وأحمر ومرجاني"), bi("One for the evening, one for every day and one for a change. Cheaper than buying them apart.", "واحد للمساء وواحد لكل يوم وواحد للتغيير. أوفر من شرائها منفردة."), fresh),
    mk(24, "set-gloss", T.sets, 15, 12, bi("Two glosses set", "مجموعة ملمّعين للشفاه"), bi("Pink and rose, 5 ml each", "وردي وبلون الورد، ٥ مل لكل منهما"), bi("The light one for the day and the deeper one for the evening.", "الفاتح للنهار والأغمق للمساء.")),
    mk(25, "set-nails", T.sets, 15, 8, bi("Three polishes set", "مجموعة ثلاثة ألوان للأظافر"), bi("Red, plum and magenta, 11 ml each", "أحمر وبرقوقي وفوشيا، ١١ مل لكل منها"), bi("Three strong colors in heavy glass, made to stand on the table.", "ثلاثة ألوان قوية في زجاج ثقيل يزيّن الطاولة.")),
    mk(26, "set-brushes", T.sets, 34, 7, bi("Brushes in a linen bag", "فرش في كيس من الكتان"), bi("Wooden handles, face and eyes", "مقابض خشبية، للوجه والعيون"), bi("The brushes for a full look, with a drawstring bag that keeps them clean in a drawer or a suitcase.", "فرش لإطلالة كاملة، مع كيس برباط يحفظها نظيفة في الدرج أو الحقيبة."), fresh),
  ];
}
