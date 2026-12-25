import type { Lang } from "../content";
import type { Bi, SectionConfig, StorefrontConfig, Tile } from "./config";
import { defaultConfig } from "./config";
import { majlisLink } from "./majlisPages";
import type { StoreProduct } from "./useStoreData";

/* "Majlis" (مجلس): a furniture store. It follows the order, colors, type and shapes of its reference demo: a black bar, a
   full-width dark cover with the header over it, a moving line, the rooms as pictures with white name labels, a picture beside
   words on grey, rows of products, a wide picture, pictures with words, two banners, products in tabs, two pictures with a
   white card, reviews, promises, reads, a row of pictures, a dark sign-up band and a black footer. Prompt, black on white,
   square corners, thin buttons that fill dark under the mouse, a red for sales. The words, photos, names and code are ours.

   Everything of this theme is in this file, majlisPages.ts and public/demo/majlis (public domain photos, see SOURCES.md there):
   a fix for it never touches the designer, the default design or another theme. With `samples` the made-up furniture store is
   filled in, and its menu opens its sample pages (ThemeInfo opensPages). Without them the titles are plain, the rooms row fills
   with his own categories, the product rows with his products, and what only the sample can fill is left out. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

export const MAJLIS_BLACK = "#000000";
export const MAJLIS_RED = "#b31b1b";
const WHITE = "#ffffff";
const GREY = "#f9f9f9";

/* the categories of the sample store */
const ROOMS = {
  living: bi("Living room", "غرفة المعيشة"),
  bedroom: bi("Bedroom", "غرفة النوم"),
  dining: bi("Dining room", "غرفة السفرة"),
  office: bi("Home office", "المكتب المنزلي"),
  outdoor: bi("Outdoor", "الجلسات الخارجية"),
  lights: bi("Lighting", "الإضاءة"),
};

/** The sample store shows a newer photo of these (<name>-new.jpg); a merchant's store starts with the free one, as made-up photos are for the preview only */
export const NEW_PHOTOS = new Set(["cover"]);

export function majlisConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/majlis/${S && NEW_PHOTOS.has(f) ? `${f}-new` : f}.jpg`;
  const room = (r: Bi) => `cat:${lang === "ar" ? r.ar : r.en}`;

  c.theme = { ...c.theme, primary: MAJLIS_BLACK, background: WHITE, text: MAJLIS_BLACK, titleColor: "", radius: "none", font: "prompt", headingFont: "prompt", accent: MAJLIS_BLACK, titleStyle: "light", titleAlign: "start", sectionTitleSize: 26, hairlines: false, spacing: "airy", buttonShape: "square", saleColor: MAJLIS_RED, titleWeight: "regular", reveal: true, fx: ["cartFoot", "cartTable", "majlis", "sweep", "fill", "zoom", "squareForms", "phoneMenu", "ownInk", "evenWords", "midLabel", "iconAdd", "wideBanners", "flush", "cartFree", "cartNote"] };
  c.texture = { pattern: "none", watermark: NONE };
  /* on the home page the header sits over the dark cover, and turns white once the shopper scrolls */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: true };
  c.nav = {
    style: "links",
    place: "below",
    links: S
      ? [
          { ...bi("Rooms", "الغرف"), to: majlisLink("rooms"), menu: { kind: "links", look: "list", links: Object.entries(ROOMS).map(([k, r]) => ({ id: `majlis-nav-${k}`, label: r, link: room(r) })) } },
          { ...bi("All furniture", "كل الأثاث"), to: "products" },
          {
            ...bi("Journal", "المدوّنة"),
            to: majlisLink("journal"),
            menu: {
              kind: "links",
              look: "list",
              links: [
                { id: "majlis-nav-wood", label: bi("How to read a piece of wood", "كيف تقرأ قطعة خشب"), link: majlisLink("wood") },
                { id: "majlis-nav-corner", label: bi("A reading corner in two metres", "ركن قراءة في مترين"), link: majlisLink("corner") },
                { id: "majlis-nav-care", label: bi("Looking after leather", "العناية بالجلد"), link: majlisLink("care") },
              ],
            },
          },
          { ...bi("About us", "من نحن"), to: majlisLink("about") },
          { ...bi("Contact us", "تواصل معنا"), to: majlisLink("contact") },
        ]
      : [
          { ...bi("Home", "الرئيسية"), to: "hero" },
          { ...bi("Products", "المنتجات"), to: "products" },
          { ...bi("Categories", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("Contact us", "تواصل معنا"), to: "footer" },
        ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameSize: 30 };
  /* the sample menu already lists the rooms, so the phone menu does not name them twice */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  /* the news are the sample store's own, so a merchant's store starts with no bar */
  c.announcement = {
    show: S,
    motion: "fade",
    seconds: 5,
    social: true,
    messages: S ? [{ text: bi("New pieces for every room are in", "وصلت قطع جديدة لكل غرفة"), link: "products", color: MAJLIS_BLACK, textColor: WHITE }] : [],
  };
  c.cards = { ...c.cards, style: "flat", image: "square", info: "stack", add: "hover", showName: true, showCategory: true, showPrice: true, showOldPrice: true, showBadge: true, showStock: true, showHeart: false, showAdd: true, showNotes: false, hoverImage: true, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "open" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 28, titleAlign: "start", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: MAJLIS_BLACK, text: WHITE, showLogo: true, showLinks: true, showContact: true, showSocial: true, backToTop: true, sizes: { title: 22, text: 16 } };
  c.footer.about = S ? bi("Sofas, tables, beds and lamps for the rooms you live in every day.", "كنب وطاولات وأسرّة ومصابيح للغرف التي تعيش فيها كل يوم.") : NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    ...(S
      ? [
          {
            id: "majlis-rooms",
            kind: "custom" as const,
            visible: true,
            title: bi("Shop", "تسوّق"),
            links: [{ id: "majlis-rooms-all", label: bi("All furniture", "كل الأثاث"), link: "products", visible: true }, ...Object.entries(ROOMS).map(([k, r]) => ({ id: `majlis-rooms-${k}`, label: r, link: room(r), visible: true }))],
          },
        ]
      : []),
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "majlis-more",
      kind: "custom",
      visible: true,
      title: bi("Information", "معلومات"),
      links: [
        { id: "majlis-more-about", label: bi("About us", "من نحن"), link: majlisLink("about"), visible: true },
        { id: "majlis-more-faq", label: bi("Questions", "الأسئلة الشائعة"), link: majlisLink("faq"), visible: true },
        { id: "majlis-more-delivery", label: bi("Delivery", "التوصيل"), link: majlisLink("delivery"), visible: true },
        { id: "majlis-more-returns", label: bi("Returns", "الإرجاع"), link: majlisLink("returns"), visible: true },
        { id: "majlis-more-contact", label: bi("Contact us", "تواصل معنا"), link: majlisLink("contact"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* three pictures one after the other, the words low at the start side, one thin white button */
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      textPos: "bottom-start",
      eyebrow: S ? bi("New this season", "جديد هذا الموسم") : NONE,
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("Rooms you want to stay in", "غرف تحب البقاء فيها") : bi("Welcome to our store", "أهلًا بك في متجرنا"),
      subtitle: S ? bi("Sofas, tables and lamps that go together.", "كنب وطاولات ومصابيح ينسجم بعضها مع بعض.") : NONE,
      button: NONE,
      link: "products",
      button2: bi("Shop now", "تسوّق الآن"),
      link2: "products",
      backgrounds: S
        ? [
            { kind: "image", color: "", image: photo("cover") },
            { kind: "image", color: "", image: photo("one"), title: bi("An armchair with some history", "كرسي له حكاية"), subtitle: bi("Curved wooden arms and a deep, firm seat.", "ذراعان من الخشب المنحني ومقعد عميق ثابت.") },
            { kind: "image", color: "", image: photo("cover-everyone"), title: bi("A sofa for the long evenings", "كنبة للسهرات الطويلة"), subtitle: bi("Low, soft and easy to rearrange.", "منخفضة وناعمة ويسهل تغيير ترتيبها.") },
          ]
        : [{ kind: "image", color: "", image: photo("cover") }],
      autoplay: S,
      seconds: 5,
      showCards: false,
      sizes: { title: 40, subtitle: 18, eyebrow: 16, button: 14 },
    },
  };

  const names: SectionConfig = { id: "names", type: "ribbon", visible: true, settings: { items: Object.values(ROOMS), background: GREY, color: MAJLIS_BLACK, motion: "move", speed: "slow", size: 16 } };

  const tile = (image: string, r: Bi): Tile => ({ image: photo(image), label: r, link: room(r) });
  const rooms: SectionConfig = {
    id: "rooms",
    type: "tiles",
    visible: true,
    titleLook: { sub: S ? bi("Start with the room you are working on", "ابدأ بالغرفة التي ترتّبها") : NONE },
    settings: {
      /* on his store: his own categories, each with the photo of one of its products */
      auto: true,
      title: S ? bi("Shop by room", "تسوّق حسب الغرفة") : bi("Categories", "التصنيفات"),
      columns: 6,
      style: "classic",
      nameLook: "label",
      items: S ? [tile("cat-living", ROOMS.living), tile("cat-bedroom", ROOMS.bedroom), tile("table-dining", ROOMS.dining), tile("cat-office", ROOMS.office), tile("balcony-set", ROOMS.outdoor), tile("lamp-pendant", ROOMS.lights)] : [],
    },
  };

  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    bg: GREY,
    settings: {
      eyebrow: S ? bi("The armchairs", "الكراسي بذراعين") : NONE,
      title: S ? bi("A pair of armchairs by the window", "كرسيان بذراعين عند النافذة") : bi("About us", "من نحن"),
      body: S
        ? bi("Firm seats, a straight back and dark wooden legs. They are small enough for a corner and strong enough for every day, and the cover wipes clean with a damp cloth.", "مقاعد ثابتة وظهر مستقيم وأرجل من الخشب الداكن. حجمها يناسب الأركان، وتتحمّل الاستعمال اليومي، ويُنظّف قماشها بقطعة مبلّلة.")
        : bi("Have a question about a product? Write to us and we will help you choose.", "لديك سؤال عن منتج؟ اكتب لنا ونساعدك على الاختيار."),
      align: "start",
      tint: false,
      sizes: { title: 40, body: 16, button: 14, eyebrow: 16 },
      ...(S ? { image: photo("two"), imageSide: "start" as const } : {}),
      button: S ? bi("See the armchairs", "شاهد الكراسي") : bi("Contact us", "تواصل معنا"),
      link: S ? room(ROOMS.living) : "footer",
    },
  };

  const picks: SectionConfig = {
    id: "picks",
    type: "featured",
    visible: true,
    titleLook: { sub: S ? bi("The pieces people ask about most", "القطع التي يسأل عنها الناس أكثر من غيرها") : NONE },
    settings: { title: S ? bi("Made for sitting longer", "لجلسات أطول") : bi("Featured products", "منتجات مختارة"), count: 8, columns: 4, phoneColumns: 2, arrange: "slide", ...(S ? { productIds: [-4, -2, -8, -12, -9, -1, -5], source: "picked" as const } : { source: "pinned" as const }) },
  };

  /* one wide picture with nothing on it */
  const still: SectionConfig = { id: "still", type: "banners", visible: true, settings: { items: [{ image: photo("wide"), title: NONE, text: NONE, button: NONE, link: "", variant: "photo", panel: "none" }] } };

  const looks: SectionConfig = {
    id: "looks",
    type: "tiles",
    visible: true,
    settings: {
      title: NONE,
      columns: 3,
      style: "classic",
      nameLook: "under",
      items: [
        { image: photo("cat-bedroom"), label: bi("A quiet bedroom", "غرفة نوم هادئة"), text: bi("One warm lamp, light curtains and nothing else on the floor.", "مصباح دافئ واحد وستائر خفيفة ولا شيء آخر على الأرض."), link: room(ROOMS.bedroom) },
        { image: photo("room-blue"), label: bi("A living room for reading", "غرفة معيشة للقراءة"), text: bi("Shelves on one side, a deep sofa on the other.", "رفوف في جهة وكنبة عميقة في الجهة الأخرى."), link: room(ROOMS.living) },
        { image: photo("six"), label: bi("A table everyone fits around", "طاولة تتّسع للجميع"), text: bi("Solid wood, thin metal legs and a low light above.", "خشب صلب وأرجل معدنية رفيعة وضوء منخفض فوقها."), link: room(ROOMS.dining) },
      ],
    },
  };

  const wide = (image: string, eyebrow: Bi, title: Bi, button: Bi, link: string) => ({ image: photo(image), eyebrow, title, text: NONE, button, link, variant: "photo" as const, panel: "none" as const, position: "center" as const, buttonStyle: "filled" as const, accent: WHITE, titleColor: WHITE, eyebrowColor: WHITE, titleSize: 32 });
  const pair: SectionConfig = {
    id: "pair",
    type: "banners",
    visible: true,
    settings: {
      items: [
        wide("banner-sofa", bi("Soft things", "أشياء ناعمة"), bi("Cushions and throws for cold nights", "وسائد وأغطية لليالي الباردة"), bi("Shop now", "تسوّق الآن"), room(ROOMS.living)),
        wide("banner-desk", bi("Around the table", "حول الطاولة"), bi("Seats that stay comfortable after dinner", "مقاعد مريحة حتى بعد العشاء"), bi("Shop now", "تسوّق الآن"), room(ROOMS.dining)),
      ],
    },
  };

  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    titleLook: { sub: S ? bi("Just arrived", "وصلت حديثًا") : NONE },
    settings: S
      ? {
          title: bi("New for the season", "جديد الموسم"),
          columns: 4,
          phoneColumns: 2,
          arrange: "rows",
          showFilters: false,
          limit: 8,
          tabName: bi("All", "الكل"),
          tabs: [ROOMS.living, ROOMS.dining, ROOMS.outdoor].map((r, n) => ({ key: `majlis-tab-${n}`, label: r, source: "categories" as const, categories: [lang === "ar" ? r.ar : r.en] })),
        }
      : { title: bi("Products", "المنتجات"), columns: 4, phoneColumns: 2, arrange: "rows", showFilters: false, limit: 8 },
  };

  const words: SectionConfig = { id: "words", type: "ribbon", visible: true, settings: { items: [bi("Furniture for every day", "أثاث لكل يوم"), bi("Wood, leather and cotton", "خشب وجلد وقطن"), bi("Rooms that feel like yours", "غرف تشبهك")], background: WHITE, color: MAJLIS_BLACK, motion: "move", speed: "slow", size: 18 } };

  /* two pictures, each with a white card in its top corner */
  const card = (image: string, title: Bi, text: Bi, link: string) => ({ image: photo(image), title, text, button: bi("See the details", "شاهد التفاصيل"), link, variant: "photo" as const, panel: "light" as const, panelColor: WHITE, position: "top-start" as const, buttonStyle: "outline" as const, accent: MAJLIS_BLACK, titleColor: MAJLIS_BLACK, textColor: MAJLIS_BLACK, titleSize: 18, textSize: 16 });
  const cards: SectionConfig = {
    id: "cards",
    type: "banners",
    visible: true,
    settings: { items: [card("room-light", bi("Dark wood bed", "سرير خشب داكن"), bi("640 JOD", "٦٤٠ د.أ"), room(ROOMS.bedroom)), card("story", bi("Leather sofas", "كنب جلد"), bi("From 310 JOD", "من ٣١٠ د.أ"), room(ROOMS.living))] },
  };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    titleLook: { sub: S ? bi("From people who live with our furniture", "من أشخاص يعيشون مع أثاثنا") : NONE },
    settings: S
      ? {
          title: bi("What our customers say", "ماذا يقول عملاؤنا"),
          source: "typed",
          items:
            lang === "ar"
              ? [
                  { name: "هالة ن.", text: "الكنبة أجمل من الصورة، وقماشها سهل التنظيف.", stars: 5 },
                  { name: "فادي ص.", text: "حملوها إلى الطابق الثالث وركّبوها وأخذوا الكرتون معهم.", stars: 5 },
                  { name: "رنيم ك.", text: "أرسلت صورة الغرفة فاقترحوا مقاسًا أصغر، وكانوا على حق.", stars: 5 },
                ]
              : [
                  { name: "Hala N.", text: "The sofa looks better than its photo, and the fabric is easy to clean.", stars: 5 },
                  { name: "Fadi S.", text: "They carried it up three floors, put it together and took the boxes away.", stars: 5 },
                  { name: "Raneem K.", text: "I sent a photo of the room and they suggested a smaller size. They were right.", stars: 5 },
                ],
        }
      : { title: bi("Customer reviews", "آراء العملاء"), source: "ratings", items: [] },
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
        { icon: "clock", title: bi("Pick your day", "اختر اليوم المناسب"), desc: bi("We come when you are home", "نأتي وأنت في البيت") },
        { icon: "shield", title: bi("Put together for you", "نركّبها لك"), desc: bi("On the day it arrives", "يوم وصولها") },
        { icon: "gift", title: bi("Fabric samples", "عيّنات قماش"), desc: bi("See the color at home", "شاهد اللون في بيتك") },
        { icon: "chat", title: bi("Help with sizes", "مساعدة في المقاسات"), desc: bi("Send a photo of the room", "أرسل صورة الغرفة") },
      ],
    },
  };

  const read = (image: string, label: Bi, text: Bi, link: string): Tile => ({ image: photo(image), label, text, button: bi("Read more", "اقرأ المزيد"), link });
  const journal: SectionConfig = {
    id: "journal",
    type: "tiles",
    visible: true,
    titleLook: { sub: bi("Short reads about rooms and furniture", "قراءات قصيرة عن الغرف والأثاث") },
    settings: {
      title: bi("From the journal", "من المدوّنة"),
      columns: 4,
      style: "classic",
      nameLook: "under",
      items: [
        read("craft", bi("How to read a piece of wood", "كيف تقرأ قطعة خشب"), bi("Tables", "طاولات"), majlisLink("wood")),
        read("corner", bi("A reading corner in two metres", "ركن قراءة في مترين"), bi("Chairs", "كراسي"), majlisLink("corner")),
        read("leather", bi("Looking after leather", "العناية بالجلد"), bi("Sofas", "كنب"), majlisLink("care")),
        read("showroom", bi("A look at each room", "نظرة على كل غرفة"), bi("Rooms", "الغرف"), majlisLink("rooms")),
      ],
    },
  };

  const gallery: SectionConfig = {
    id: "gallery",
    type: "tiles",
    visible: true,
    bg: GREY,
    titleLook: { sub: bi("Small details from around the house", "تفاصيل صغيرة من أنحاء البيت") },
    settings: { title: bi("A closer look", "نظرة أقرب"), columns: 6, style: "classic", nameLook: "under", items: ["chair-leather-2", "bed", "chair-wood", "coffee-table", "plants", "table-side"].map((f) => ({ image: photo(f), label: NONE, link: "products" })) },
  };

  /* at the top of the footer, so it is on every page */
  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: {
      title: S ? bi("Be the first to see what is new", "كن أول من يرى الجديد") : bi("Join our newsletter", "اشترك في نشرتنا البريدية"),
      accentWord: NONE,
      text: NONE,
      button: bi("Subscribe", "اشترك"),
      placeholder: bi("Your email", "بريدك الإلكتروني"),
      thanks: bi("Thank you for subscribing.", "شكرًا لاشتراكك."),
      background: "#2a211b",
      accent: WHITE,
      buttonColor: WHITE,
      inFooter: true,
    },
  };

  c.sections = S ? [hero, names, rooms, story, picks, still, looks, pair, products, words, cards, reviews, perks, journal, gallery, newsletter] : [hero, rooms, picks, story, products, reviews, newsletter];
  return c;
}

/** The made-up furniture a Majlis preview is shown with (photos in public/demo/majlis) */
export function majlisProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  /* `close`: a second picture, shown when the mouse is on the card */
  const mk = (n: number, file: string, r: Bi, price: number, name: Bi, description: Bi, o: { sale?: number; close?: true; quantity?: number } = {}): StoreProduct => {
    const image = `/demo/majlis/${file}.jpg`;
    return { id: -n, name: L(name), category: L(r), price, sale: o.sale ?? null, featured: true, quantity: o.quantity ?? 9, hue: 30, image, ...(o.close ? { images: [image, `/demo/majlis/${file}-2.jpg`] } : {}), description: L(description) };
  };
  return [
    mk(1, "chair-pattern", ROOMS.living, 165, bi("Patterned armchair", "كرسي منقوش بذراعين"), bi("A deep seat in a woven pattern, on four slim wooden legs.", "مقعد عميق بقماش منقوش على أربع أرجل خشبية رفيعة."), { close: true }),
    mk(2, "chair-leather", ROOMS.living, 240, bi("Buttoned leather armchair", "كرسي جلد مزرّر"), bi("Soft brown leather over a firm frame.", "جلد بني ناعم فوق هيكل ثابت."), { sale: 199, close: true }),
    mk(6, "table-long", ROOMS.outdoor, 390, bi("Long plank table", "طاولة ألواح طويلة"), bi("Thick planks on a steel frame, for indoors or under a roof.", "ألواح سميكة على هيكل من الحديد، للداخل أو تحت سقف."), { quantity: 3 }),
    mk(12, "bed", ROOMS.bedroom, 640, bi("Dark wood bed", "سرير خشب داكن"), bi("A wide headboard with a clear grain.", "لوح رأس عريض بعروق خشب واضحة.")),
    mk(4, "loveseat", ROOMS.living, 310, bi("Ribbed two-seat sofa", "كنبة مضلّعة لشخصين"), bi("A high ribbed back in soft velvet.", "ظهر عالٍ مضلّع بمخمل ناعم."), { close: true }),
    mk(3, "chair-wood", ROOMS.dining, 58, bi("Curved back chair", "كرسي بظهر منحنٍ"), bi("Dark wood, light enough to move with one hand.", "خشب داكن، خفيف بما يكفي لتحريكه بيد واحدة.")),
    mk(5, "balcony-set", ROOMS.outdoor, 95, bi("Folding balcony set", "طقم شرفة قابل للطي"), bi("A table and two chairs that fold flat.", "طاولة وكرسيان تُطوى بالكامل."), { sale: 79 }),
    mk(8, "sofa-grey", ROOMS.living, 520, bi("Grey three-seat sofa", "كنبة رمادية لثلاثة"), bi("Wide seats and a buttoned back.", "مقاعد واسعة وظهر مزرّر."), { sale: 449, close: true }),
    mk(9, "sofa-yellow", ROOMS.living, 610, bi("Yellow curved sofa", "كنبة صفراء منحنية"), bi("Rounded arms and a thick wool cover.", "ذراعان مستديرتان وغطاء صوف سميك.")),
    mk(7, "table-dining", ROOMS.dining, 430, bi("Pale wood dining table", "طاولة سفرة خشب فاتح"), bi("A wide top in pale wood.", "سطح عريض من الخشب الفاتح.")),
    mk(13, "coffee-table", ROOMS.living, 120, bi("Pair of coffee tables", "طاولتا قهوة"), bi("Two heights, so one slides under the other.", "بارتفاعين مختلفين، فتدخل إحداهما تحت الأخرى."), { sale: 99 }),
    mk(10, "table-side", ROOMS.living, 65, bi("Round side table", "طاولة جانبية مستديرة"), bi("A dark top on thin metal legs.", "سطح داكن على أرجل معدنية رفيعة.")),
    mk(14, "desk-lamp", ROOMS.office, 42, bi("Bendable desk lamp", "مصباح مكتب مرن"), bi("Turn the neck to put the light where you need it.", "حرّك عنقه لتضع الضوء حيث تحتاجه.")),
    mk(11, "lamp-pendant", ROOMS.lights, 48, bi("Metal pendant lamp", "مصباح معدني معلّق"), bi("A wide shade for over the table.", "غطاء عريض يناسب فوق الطاولة."), { sale: 39 }),
  ];
}
