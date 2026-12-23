import type { Lang } from "../content";
import type { Banner, Bi, SectionConfig, StorefrontConfig, Tile } from "./config";
import { defaultConfig } from "./config";
import type { StoreProduct } from "./useStoreData";
import { jawharFaq, jawharLink } from "./jawharPages";

/* "Jawhar" (جوهر, essence, and the root of the word for jewelry): a gold and fine jewelry store. A cream page with black
   words, round thin-edged buttons and an old rose for the moving line and one card. The name stands in the middle over a grey
   row of links; then a tall cover, square pictures for the types, flat cards with the words in the middle, tall photos, a
   black banner and a dark green footer.
   Everything of this theme is in this file, jawharPages.ts and public/demo/jawhar: a fix for it never touches the designer,
   the default design or another theme.

   Its pictures are real photos under CC0, listed in public/demo/jawhar/SOURCES.md. The pieces of one row stand on one ground
   (blush, off-white, blue-grey or white), so a new sample piece belongs in the row of its own ground. With `samples` the products, the types, the numbers, the reviews
   and the words of a made-up jewelry store are filled in, and its menu opens its sample pages (ThemeInfo opensPages).
   Without them the cover and the photo blocks come along for him to replace, no words name a product, and every link leads to
   a part of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/* a sold theme's own colours: the merchant can change each of them in the store designer */
export const JAWHAR_BLACK = "#000000";
const CREAM = "#f7f5ef";
const ROSE = "#d79d9e";
const GREY = "#f3f4f6";
const GREEN = "#3c4d3f";
const SALE = "#ae0a0a";
const WHITE = "#ffffff";
/** The product types of the sample store */
const TYPES = {
  rings: bi("Rings", "خواتم"),
  earrings: bi("Earrings", "أقراط"),
  bracelets: bi("Bracelets", "أساور"),
  necklaces: bi("Necklaces", "قلائد"),
};

export function jawharConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/jawhar/${f}.jpg`;
  /* where a picture's words sit at the start of the line, the picture is turned round for the other language */
  const sided = (f: string) => photo(`${f}-${lang}`);

  c.theme = { ...c.theme, primary: JAWHAR_BLACK, background: CREAM, text: JAWHAR_BLACK, titleColor: JAWHAR_BLACK, radius: "none", font: "almarai", headingFont: "almarai", accent: JAWHAR_BLACK, titleStyle: "bold", titleAlign: "center", titleWeight: "regular", hairlines: false, spacing: "normal", buttonShape: "round", reveal: true, fx: ["buyPair", "phoneMenu", "bottomBar", "pillAdd", "midTabs", "pillForms", "bareIcons", "veilNames", "ownInk", "evenWords", "cartInk", "plainOffers", "greyLinks", "flush", "twoLineNames", "noViewAll", "lowBanner", "jawhar"], sectionTitleSize: 36, buttonColor: JAWHAR_BLACK, saleColor: SALE };
  c.texture = { pattern: "none", watermark: NONE };
  /* The sample store is written in both languages, so it has the language button; on a merchant's store the button follows his
     own store language */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: false, background: WHITE, text: JAWHAR_BLACK };
  /* a link to one of the sample types (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;
  c.nav = {
    style: "links",
    place: "below",
    links: S
      ? [
          { ...bi("Home", "الرئيسية"), to: "hero" },
          { ...bi("Categories", "الأقسام"), to: "types", menu: { kind: "links", look: "list", links: Object.values(TYPES).map((t, i) => ({ id: `jawhar-nav-${i}`, label: t, link: type(t) })) } },
          { ...bi("Offers", "العروض"), to: "offers" },
          { ...bi("Journal", "المدونة"), to: jawharLink("journal") },
          { ...bi("Contact us", "تواصل معنا"), to: jawharLink("contact") },
        ]
      : [
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Our picks", "اختياراتنا"), to: "picks" },
          { ...bi("Contact us", "تواصل معنا"), to: "footer" },
        ],
  };
  /* the sample menu opens the categories itself: the phone menu does not list them twice */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameSize: 30 };
  /* the moving line is the page's first block, under the header, on the home page only */
  c.announcement = { ...c.announcement, show: false };
  /* flat cards: a square photo, the name, the price and an outlined round button in the middle */
  c.cards = { ...c.cards, style: "flat", image: "square", info: "center", add: "wide", addColor: "", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: true, showAdd: true, showNotes: false, showShort: false, hoverImage: false, openPage: true, priceColor: JAWHAR_BLACK };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 24, titleAlign: "center" };
  c.footer = { ...c.footer, style: "full", background: GREEN, text: CREAM, showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true, sizes: { title: 22, text: 17, name: 30 } };
  c.footer.about = S ? bi("Rings, earrings, necklaces and bracelets for the days you remember, and for the ones in between.", "خواتم وأقراط وقلائد وأساور للأيام التي نتذكرها، ولما بينها من أيام.") : NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    { id: "social", kind: "social", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "jawhar-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Important links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store "Important links" is his own pages' column */
      links: [
        { id: "jawhar-links-about", label: bi("About us", "من نحن"), link: jawharLink("about"), visible: true },
        { id: "jawhar-links-sizes", label: bi("Ring sizes", "مقاسات الخواتم"), link: jawharLink("sizes"), visible: true },
        { id: "jawhar-links-delivery", label: bi("Delivery", "التوصيل"), link: jawharLink("delivery"), visible: true },
        { id: "jawhar-links-returns", label: bi("Returns", "الاسترجاع"), link: jawharLink("returns"), visible: true },
        { id: "jawhar-links-care", label: bi("Care", "العناية بالقطع"), link: jawharLink("care"), visible: true },
        { id: "jawhar-links-faq", label: bi("Questions", "الأسئلة الشائعة"), link: jawharLink("faq"), visible: true },
      ],
    },
    { id: "contact", kind: "contact", visible: true },
    { id: "pages", kind: "pages", visible: false },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  const shop = bi("Shop now", "تسوّق الآن");
  const see = bi("See the products", "شاهد المنتجات");

  /* ---- the moving line ---- */
  const line: SectionConfig = {
    id: "line",
    type: "ribbon",
    visible: true,
    settings: {
      items: S ? [bi("New pieces every month", "قطع جديدة كل شهر"), bi("A box and a card with every order", "علبة وبطاقة مع كل طلب"), bi("One free size exchange", "تبديل المقاس مرة واحدة مجانًا"), bi("Karat and weight on every card", "العيار والوزن على كل بطاقة")] : [bi("Welcome to our store", "أهلًا بك في متجرنا"), bi("Chosen with care", "مختارة بعناية"), bi("Happy to help", "يسعدنا أن نساعدك")],
      background: ROSE,
      color: JAWHAR_BLACK,
      motion: "move",
      speed: "slow",
      size: 14,
    },
  };

  /* ---- a full-width photo with its words in the middle (or at mid height in the start half) and one outlined button ---- */
  const cover = (id: string, image: string, title: Bi, subtitle: Bi, button: Bi, link: string, textPos: "middle" | "center"): SectionConfig => ({
    id,
    type: "hero",
    visible: true,
    settings: { layout: "banner", fullWidth: true, height: "tall", textPos, orbs: false, title, subtitle, button: NONE, button2: button, link2: link, backgrounds: [{ kind: "image", color: "", image, pos: { x: 0, y: 0, zoom: 1 } }], autoplay: false, seconds: 6, showCards: false, colors: { title: WHITE, subtitle: WHITE, button: WHITE }, sizes: { title: 32, subtitle: 16, button: 15 } },
  });
  /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
  const hero = cover("hero", photo("cover-hand"), S ? bi("A piece that stays with you", "قطعة تبقى معك") : bi("Pieces chosen with care", "قطع مختارة بعناية"), S ? bi("Light pieces for every day, and one for the big day.", "قطع خفيفة لكل يوم، وقطعة لليوم الكبير.") : bi("Take your time and look around.", "تصفّح على مهل."), S ? bi("See the collection", "شاهد المجموعة") : see, "products", "middle");
  const day = cover("day", sided("lace-hand"), S ? bi("A ring for the big day", "خاتم لليوم الكبير") : bi("For the days you remember", "للأيام التي نتذكرها"), S ? bi("Come and choose it together. We help you with the size.", "اختاراه معًا، ونساعدكما في المقاس.") : bi("Have a question? Write to us.", "لديك سؤال؟ اكتب لنا."), S ? bi("See the rings", "شاهد الخواتم") : see, S ? type(TYPES.rings) : "products", "center");

  /* ---- square pictures for the types. On his store the row shows his own categories, each with a photo of one of its products ---- */
  const tile = (f: string, t: Bi): Tile => ({ image: photo(f), label: t, link: type(t) });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    titleLook: { align: "start" },
    settings: { title: bi("Categories", "الأقسام"), columns: S ? 3 : 4, style: "classic", nameLook: "label", auto: true, items: S ? [tile("rings-hand", TYPES.rings), tile("earrings-brown", TYPES.earrings), tile("bracelets-brown", TYPES.bracelets)] : [] },
  };
  /* every type as a word (sample only) */
  const words: SectionConfig = { id: "words", type: "chips", visible: true, settings: { align: "center", tilt: false, size: "lg", items: Object.values(TYPES).map((t, i) => ({ key: `jawhar-word-${i}`, label: t, color: CREAM, link: type(t) })) } };

  /* our own line icons, for the sample's reasons and numbers */
  const mark = (f: string, title: Bi, desc: Bi) => ({ icon: "image" as const, image: `/demo/jawhar/${f}.svg`, title, desc });
  /* ---- a sentence, then the reasons with bare icons ---- */
  const saying: SectionConfig = {
    id: "saying",
    type: "text",
    visible: true,
    settings: { title: NONE, body: S ? bi("We choose each stone in daylight and finish each piece by hand, so it stays with you for years.", "نختار كل حجر في ضوء النهار وننهي كل قطعة باليد، لتبقى معك سنوات.") : bi("We choose what we sell with care, and we are here when you need us.", "نختار ما نبيعه بعناية، ونحن هنا متى احتجت إلينا."), align: "center", tint: false, sizes: { body: 24 } },
  };
  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    settings: {
      align: "center",
      cardBg: CREAM,
      border: "none",
      items: S
        ? [
            mark("icon-box", bi("A plain box outside", "علبة عادية من الخارج"), bi("Nothing on it says what is inside", "لا شيء عليها يدل على ما فيها")),
            mark("icon-card", bi("A card with every piece", "بطاقة مع كل قطعة"), bi("Karat, weight and stones", "العيار والوزن والأحجار")),
            mark("icon-gift", bi("Ready to give", "جاهزة للإهداء"), bi("In its box, with your words", "في علبتها ومعها كلماتك")),
          ]
        : [
            /* on his store the first one shows only while he delivers (perkLineWith in sections.tsx) */
            { icon: "truck", title: bi("To your door", "حتى باب بيتك"), desc: bi("Order in a few steps and we bring it to you", "اطلب بخطوات قليلة ونوصله إليك") },
            { icon: "shield", title: bi("Secure payment", "دفع آمن"), desc: bi("Pay the way that suits you", "ادفع بالطريقة التي تناسبك") },
            { icon: "gift", title: bi("Packed with care", "تغليف بعناية"), desc: bi("We prepare every order with care", "نجهّز كل طلب بعناية") },
          ],
    },
  };

  /* ---- products under round tabs, with no title in the sample ---- */
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: {
      title: S ? NONE : bi("Our products", "منتجاتنا"),
      columns: 4,
      phoneColumns: 2,
      arrange: "rows",
      showFilters: false,
      limit: S ? 4 : 12,
      ...(S
        ? {
            source: "picked" as const,
            productIds: [-1, -2, -3, -4],
            tabName: bi("New in", "وصل حديثًا"),
            tabs: [
              { key: "jawhar-t1", label: TYPES.rings, source: "picked" as const, productIds: [-26, -11, -27, -30] },
              { key: "jawhar-t2", label: TYPES.earrings, source: "picked" as const, productIds: [-6, -8, -3, -7] },
              { key: "jawhar-t3", label: TYPES.necklaces, source: "picked" as const, productIds: [-10, -5, -16, -17] },
            ],
          }
        : {}),
    },
  };
  /* a row of products: his own picks while he has pinned some */
  const row = (id: string, title: Bi, ids: number[]): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, ...(S ? {} : { source: "pinned" as const }), productIds: S ? ids : [], count: S ? ids.length : 8, columns: 4, phoneColumns: 2, arrange: S ? "rows" : "slide" } });
  const picks = S ? row("picks", bi("Gold and green", "ذهب وأخضر"), [-10, -13, -12, -14]) : row("picks", bi("Our picks", "اختياراتنا"), []);
  const colors = row("colors", bi("Silver and color", "فضة وألوان"), [-20, -21, -22, -23]);
  const white = row("white", bi("Rings", "خواتم"), [-26, -24, -30, -27, -11, -28, -25, -29]);
  const classics = row("classics", bi("Pieces that stay", "قطع تبقى"), [-5, -9, -16, -15, -17, -19, -14, -18]);

  /* ---- four tall photos with a line and a link under each (sample only) ---- */
  const look = (f: string, label: Bi, t: Bi): Tile => ({ image: photo(f), label, button: shop, link: type(t) });
  const looks: SectionConfig = {
    id: "looks",
    type: "tiles",
    visible: true,
    titleLook: { size: 28 },
    settings: { title: bi("Look closer, every part is finished by hand", "انظر عن قرب، كل جزء نُنهيه باليد"), columns: 4, style: "classic", nameLook: "under", items: [look("look-necklace", bi("Green stones on a gold chain", "أحجار خضراء على سلسلة ذهب"), TYPES.necklaces), look("look-bracelet", bi("Twisted gold and one warm stone", "ذهب مجدول وحجر دافئ"), TYPES.bracelets), look("look-ring", bi("One ring that says it all", "خاتم واحد يكفي"), TYPES.rings), look("look-earrings", bi("Long earrings with pearls", "أقراط طويلة باللؤلؤ"), TYPES.earrings)] },
  };

  /* ---- a wide black photo, its words at the start on a panel of the same black, with a white outlined button (the store
     buttons are black and would not be seen on it, and a banner without a button is no link) ---- */
  const black: SectionConfig = {
    id: "black",
    type: "banners",
    visible: true,
    settings: { height: "normal", items: [{ image: sided("night"), title: S ? bi("For a long evening", "لسهرة طويلة") : bi("Something for the evening", "قطع للمساء"), text: S ? bi("Necklaces that need nothing beside them.", "قلائد لا تحتاج شيئًا بجانبها.") : bi("Take a look at what we have.", "ألقِ نظرة على ما لدينا."), button: S ? shop : see, link: S ? type(TYPES.necklaces) : "products", variant: "photo", panel: "dark", panelColor: "#0d0d0e", position: "bottom-start", titleColor: WHITE, titleSize: 34, textSize: 16, accent: WHITE, buttonStyle: "outline" }] },
  };

  /* ---- the makers he sells (sample only: names made up for this store) ---- */
  const maker = (n: number, en: string, ar: string): Tile => ({ image: `/demo/jawhar/maker-${n}.png`, label: bi(en, ar), link: "products" });
  const makers: SectionConfig = { id: "makers", type: "tiles", visible: true, titleLook: { align: "start" }, settings: { title: bi("Workshops we work with", "ورش نعمل معها"), columns: 5, style: "logos", items: [maker(1, "Nadia Workshop", "ورشة نادية"), maker(2, "Old Lane", "الزقاق القديم"), maker(3, "Two Hands", "يدان"), maker(4, "The Small Hammer", "المطرقة الصغيرة"), maker(5, "Bench 9", "طاولة ٩")] } };

  /* ---- numbers of the made-up store (sample only) ---- */
  const numbers: SectionConfig = { id: "numbers", type: "perks", visible: true, settings: { align: "center", cardBg: CREAM, border: "none", items: [mark("icon-star", bi("4.8", "٤٫٨"), bi("Average rating", "متوسط التقييم")), mark("icon-medal", bi("12", "١٢"), bi("Years at the bench", "سنة في الصنعة")), mark("icon-pin", bi("9", "٩"), bi("Cities we deliver to", "مدن نوصل إليها"))] } };

  /* ---- one rose card with a group of photos ---- */
  const card: Banner = { image: photo("gift-links"), images: [photo("gift-hoops"), photo("gift-ring")], title: S ? bi("A gift she will wear", "هدية ستلبسها") : bi("Looking for a gift?", "تبحث عن هدية؟"), text: S ? bi("Small pieces under 150 dinars.", "قطع صغيرة بأقل من ١٥٠ دينارًا.") : bi("Tell us who it is for and we will help you choose.", "أخبرنا لمن الهدية ونساعدك في الاختيار."), button: shop, link: "products", variant: "card", bg: "#d69d9d", titleSize: 34, textSize: 16 };
  const gift: SectionConfig = { id: "gift", type: "banners", visible: true, settings: { height: "normal", items: [card] } };

  /* ---- the types once more, the name in the middle of a dark veil (sample only) ---- */
  const kinds: SectionConfig = { id: "kinds", type: "tiles", visible: true, settings: { title: bi("Browse by type", "تصفّح حسب النوع"), columns: 4, style: "classic", nameLook: "shade", items: [tile("kind-necklaces", TYPES.necklaces), tile("kind-rings", TYPES.rings), tile("kind-bracelets", TYPES.bracelets), tile("kind-earrings", TYPES.earrings)] } };
  /* photos of pieces at their owners' homes (sample only) */
  const mine: SectionConfig = { id: "mine", type: "tiles", visible: true, settings: { title: bi("From our customers", "من عملائنا"), columns: 4, style: "classic", items: ["hand", "lace", "bands", "pendant"].map((f) => ({ image: photo(`own-${f}`), label: NONE, link: "products" })) } };

  /* ---- made-up reviews only in the sample; on his store the block shows his customers' real ratings ---- */
  const said = (name: Bi, text: Bi, stars: 4 | 5) => ({ name: lang === "ar" ? name.ar : name.en, text: lang === "ar" ? text.ar : text.en, stars });
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    titleLook: { align: "start" },
    settings: S
      ? {
          title: bi("What our customers say", "آراء عملائنا"),
          source: "typed",
          look: "quote",
          items: [
            said(bi("Dana R.", "دانا ر."), bi("I wear the green stone necklace to work and to weddings. It is lighter than it looks.", "ألبس القلادة بالأحجار الخضراء في العمل وفي الأعراس. أخف مما تبدو."), 5),
            said(bi("Khaled M.", "خالد م."), bi("The ring was one size small. They exchanged it within three days.", "كان الخاتم أصغر بمقاس، فبدّلوه خلال ثلاثة أيام."), 5),
            said(bi("Salma H.", "سلمى ه."), bi("The pearl earrings are beautiful. They are long, so I keep them for evenings.", "قرطا اللؤلؤ جميلان جدًا. طويلان قليلًا، فأتركهما للسهرات."), 4),
            said(bi("Yousef A.", "يوسف ع."), bi("I bought the bangle with the birds for my mother. The box was ready to give.", "اشتريت إسوارة الطيور لأمي، والعلبة كانت جاهزة للإهداء."), 5),
          ],
        }
      : { title: bi("What our customers say", "آراء عملائنا"), source: "ratings", look: "quote", items: [] },
  };
  const faq: SectionConfig = { id: "faq", type: "faq", visible: true, settings: { title: bi("Common questions", "أسئلة شائعة"), firstOpen: false, items: jawharFaq.slice(0, 4) } };

  /* ---- three tall photos of old museum pieces, each opening a page (sample only) ---- */
  const old = (f: string, title: Bi, text: Bi, link: string): Banner => ({ image: photo(f), title, text, button: bi("Read", "اقرأ"), link, variant: "photo", panel: "none", position: "center", titleColor: WHITE, titleSize: 22, textSize: 15, accent: WHITE, buttonStyle: "outline" });
  const past: SectionConfig = { id: "past", type: "banners", visible: true, bg: GREY, settings: { height: "tall", items: [old("old-brooch", bi("From another time", "من زمن آخر"), bi("Old pieces we love", "قطع قديمة نحبها"), jawharLink("old")), old("old-stone", bi("Stones and light", "الحجر والضوء"), bi("How to choose a stone", "كيف تختار الحجر"), jawharLink("stones")), old("old-earring", bi("Made to last", "صُنعت لتدوم"), bi("How to look after gold", "كيف تعتني بالذهب"), jawharLink("care"))] } };

  /* ---- products with a lower price: on his store the block shows only while he has some ---- */
  const offers: SectionConfig = { id: "offers", type: "discounts", visible: true, settings: { title: bi("Offers", "العروض"), count: 8, columns: 4, phoneColumns: 2, arrange: "slide" } };
  const latest: SectionConfig = { id: "latest", type: "products", visible: true, titleLook: { size: 18, align: "start" }, settings: { title: bi("Latest products", "أحدث المنتجات"), columns: 4, phoneColumns: 2, arrange: "slide", showFilters: false, limit: 8, source: "picked", productIds: [-23, -1, -26, -13, -2, -30, -22, -3] } };

  c.sections = S ? [line, hero, types, words, saying, perks, products, looks, picks, black, colors, makers, white, day, numbers, gift, classics, kinds, mine, reviews, faq, past, offers, latest] : [line, hero, types, saying, perks, products, black, picks, day, offers, gift, reviews];
  return c;
}

/** The made-up pieces a Jawhar preview is shown with (pictures in public/demo/jawhar): named, described and priced as a shop would */
export function jawharProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  const T = TYPES;
  const mk = (n: number, photo: string, type: Bi, price: number, name: Bi, made: Bi, about: Bi, extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(name),
    category: L(type),
    price,
    sale: null,
    featured: true,
    quantity: 6,
    notes: L(made),
    description: L(about),
    image: `/demo/jawhar/${photo}.jpg`,
    images: [`/demo/jawhar/${photo}.jpg`, `/demo/jawhar/${photo}-2.jpg`],
    ...extra,
  });
  const fresh = { badge: L(bi("New", "جديد")) };
  /* the sizes of a ring; its stock is their sum */
  const ring = (a: number, b: number, c: number, d: number, extra: Partial<StoreProduct> = {}): Partial<StoreProduct> => ({ quantity: a + b + c + d, sizes: [12, 14, 16, 18].map((s, i) => ({ name: String(s), quantity: [a, b, c, d][i] })), ...extra });
  return [
    /* on blush */
    mk(1, "long-links", T.necklaces, 620, bi("Long link chain", "سلسلة الحلقات الطويلة"), bi("Gold", "ذهب"), bi("Flat oval links with a small round disc in the middle. 41 cm, with a hook clasp.", "حلقات بيضوية مسطحة في وسطها قرص دائري صغير. الطول ٤١ سم وتُغلق بخطّاف."), fresh),
    mk(2, "twist-bangle", T.bracelets, 890, bi("Twisted bangle with a red stone", "إسوارة مجدولة بحجر أحمر"), bi("Gold, carnelian", "ذهب وعقيق أحمر"), bi("A thick twist of gold that closes on an oval stone. The pin at the side opens it.", "جديلة ذهب سميكة تُغلق عند حجر بيضوي. تُفتح بمسمار صغير على الجانب."), fresh),
    mk(3, "red-hoops", T.earrings, 260, bi("Hoops with red stones", "حلقتان بأحجار حمراء"), bi("Gold, garnet", "ذهب وعقيق ناري"), bi("Round hoops, each ending in a small cut ball set with red stones. 3.5 cm across.", "حلقتان دائريتان تنتهي كل منهما بكرة صغيرة مرصّعة بأحجار حمراء. القطر ٣٫٥ سم."), fresh),
    mk(4, "fringe", T.necklaces, 740, bi("Fringe necklace", "قلادة الشراشيب"), bi("Gold", "ذهب"), bi("A soft band of gold with a row of tiny drops that move when you do.", "شريط ذهب ليّن تتدلى منه قطرات صغيرة تتحرك معك.")),
    /* on off-white */
    mk(5, "spike-collar", T.necklaces, 1150, bi("Golden petals necklace", "قلادة البتلات الذهبية"), bi("Gold", "ذهب"), bi("Small pointed petals side by side, all the way around. 50 cm.", "بتلات صغيرة مدببة متجاورة على طول القلادة. الطول ٥٠ سم.")),
    /* on blush */
    mk(6, "fine-hoops", T.earrings, 140, bi("Small twisted hoops", "حلقتان صغيرتان مجدولتان"), bi("Gold", "ذهب"), bi("Little hoops wound like rope on the lower half. 2 cm across, light enough for every day.", "حلقتان صغيرتان ملفوفتان كالحبل في نصفهما السفلي. القطر ٢ سم، خفيفتان لكل يوم."), { sale: 119 }),
    mk(7, "plain-hoops", T.earrings, 195, bi("Plain gold hoops", "حلقتان ذهب سادة"), bi("Gold", "ذهب"), bi("Round, smooth and nothing more. 3 cm across.", "دائريتان ناعمتان ولا شيء أكثر. القطر ٣ سم.")),
    mk(8, "lace-earrings", T.earrings, 430, bi("Gold lace earrings", "قرطا الدانتيل الذهبي"), bi("Gold", "ذهب"), bi("Fine wire and tiny beads of gold laid out like lace, with a small fan on top. 3.5 cm long.", "أسلاك رفيعة وحبيبات ذهب مرتبة كالدانتيل، وفوقها مروحة صغيرة. الطول ٣٫٥ سم.")),
    /* on off-white */
    mk(9, "wrap-bangle", T.bracelets, 980, bi("Open gold bangle", "إسوارة ذهب مفتوحة"), bi("Gold", "ذهب"), bi("One round bar of gold, its two ends passing each other. A line of old signs is cut into the inside.", "قضيب ذهب دائري واحد يلتف طرفاه أحدهما فوق الآخر. في الداخل سطر من رموز قديمة محفورة.")),
    mk(10, "green-beads", T.necklaces, 690, bi("Green stone necklace", "قلادة الأحجار الخضراء"), bi("Gold, emerald", "ذهب وزمرد"), bi("Green stones left close to their natural shape, one by one along a fine gold chain. It sits high on the neck.", "أحجار خضراء قريبة من شكلها الطبيعي، موزعة على سلسلة ذهب رفيعة. تستقر عاليًا على العنق."), fresh),
    /* on white */
    mk(11, "green-gold", T.rings, 520, bi("Green stone ring in gold", "خاتم ذهب بحجر أخضر"), bi("Gold, emerald, enamel", "ذهب وزمرد ومينا"), bi("A flat eight-sided stone in a wide gold frame, with a small pale stone on the shoulder.", "حجر مسطح بثمانية أضلاع في إطار ذهبي عريض، وعلى جانب الخاتم حجر صغير فاتح."), ring(1, 2, 2, 1)),
    /* on off-white */
    mk(12, "green-leaf", T.bracelets, 1350, bi("Two leaves bracelet", "إسوارة الورقتين"), bi("Gold, emerald, diamond, enamel", "ذهب وزمرد وألماس ومينا"), bi("Two green stones carved like leaves meet at a third one, on a narrow jeweled band.", "حجران أخضران منحوتان كورقتين يلتقيان عند حجر ثالث، على سوار ضيق مرصّع.")),
    mk(13, "chandeliers", T.earrings, 640, bi("Pearl chandelier earrings", "قرطا ثريا باللؤلؤ"), bi("Gold, pearl, emerald", "ذهب ولؤلؤ وزمرد"), bi("Six pearls in a gold triangle, with small drops of pearl and green stone below. 10 cm long.", "ست لآلئ في مثلث من الذهب، تحته قطرات صغيرة من اللؤلؤ والحجر الأخضر. الطول ١٠ سم."), fresh),
    mk(14, "lace-cuff", T.bracelets, 1120, bi("Openwork cuff", "إسوارة عريضة مفرّغة"), bi("Gold", "ذهب"), bi("A wide cuff of leaves and curls, cut through so the skin shows between them.", "إسوارة عريضة من أوراق ولفائف مفرّغة تظهر البشرة بينها.")),
    mk(15, "crescents", T.earrings, 480, bi("Crescent earrings", "قرطا الهلال"), bi("Gold", "ذهب"), bi("Two crescents edged with little gold beads. 3 cm across.", "هلالان تحيط بهما حبيبات ذهب صغيرة. القطر ٣ سم.")),
    mk(16, "fine-chain", T.necklaces, 320, bi("Fine gold chain", "سلسلة ذهب رفيعة"), bi("Gold", "ذهب"), bi("Thin enough to wear on its own, or under another necklace. 45 cm.", "رفيعة تلبسها وحدها أو تحت قلادة أخرى. الطول ٤٥ سم."), { sale: 285 }),
    mk(17, "blue-beads", T.necklaces, 38, bi("Blue bead necklace", "قلادة الخرز الأزرق"), bi("Glazed ceramic beads", "خرز خزفي مزجّج"), bi("Small discs in blues and greens, no two quite alike.", "أقراص صغيرة بدرجات الأزرق والأخضر، لا تتشابه اثنتان منها تمامًا.")),
    mk(18, "night-beads", T.necklaces, 45, bi("Night and amber beads", "قلادة الليل والكهرمان"), bi("Glass and coral beads", "خرز زجاج ومرجان"), bi("Dark blue beads between warm orange ones, on one strand.", "حبات زرقاء داكنة بين حبات برتقالية دافئة في خيط واحد."), { quantity: 0 }),
    mk(19, "tube-bracelet", T.bracelets, 360, bi("Gold bars bracelet", "إسوارة القضبان الذهبية"), bi("Gold, shell", "ذهب وصدف"), bi("Thin gold tubes side by side, strung top and bottom with tiny beads. It bends with the wrist.", "أنابيب ذهب رفيعة متجاورة، تربطها حبيبات صغيرة من الأعلى والأسفل. تنثني مع المعصم."), { sale: 315 }),
    /* on blue-grey */
    mk(20, "drop-beads", T.necklaces, 95, bi("Silver drops necklace", "قلادة القطرات الفضية"), bi("Silver alloy", "سبيكة فضة"), bi("Silver beads on a dark cord, with a row of small drops along the front.", "حبات فضية على خيط داكن، وفي الأمام صف من القطرات الصغيرة.")),
    mk(21, "ball-bangle", T.bracelets, 85, bi("Silver bangle with four balls", "إسوارة فضة بأربع كرات"), bi("Silver", "فضة"), bi("A round bangle with four hollow silver balls that hang from it and move with your hand.", "إسوارة دائرية تتدلى منها أربع كرات فضية مجوفة تتحرك مع يدك."), { sale: 72 }),
    mk(22, "flower-links", T.necklaces, 1240, bi("Twelve flowers necklace", "قلادة الأزهار الاثنتي عشرة"), bi("Gold, enamel, stones, pearl", "ذهب ومينا وأحجار ولؤلؤ"), bi("Twelve small flowers of stones and pearls, joined by two fine chains.", "اثنتا عشرة زهرة صغيرة من الأحجار واللؤلؤ تربطها سلسلتان رفيعتان.")),
    mk(23, "bird-bangle", T.bracelets, 870, bi("Bangle with white birds", "إسوارة الطيور البيضاء"), bi("Gold, glass mosaic", "ذهب وفسيفساء زجاج"), bi("White birds on blue between white flowers on red, all made of tiny pieces of glass.", "طيور بيضاء على أزرق وأزهار بيضاء على أحمر، كلها من قطع زجاج دقيقة."), fresh),
    /* on white */
    mk(24, "green-octagon", T.rings, 460, bi("Eight-sided green ring", "خاتم أخضر بثمانية أضلاع"), bi("Gold, green glass, red stones", "ذهب وزجاج أخضر وأحجار حمراء"), bi("A deep green step-cut stone with a small red one on each side.", "حجر أخضر عميق بقصّة متدرجة، وعلى كل جانب حجر أحمر صغير."), ring(1, 2, 2, 1)),
    mk(25, "green-square", T.rings, 440, bi("Green pyramid ring", "خاتم الهرم الأخضر"), bi("Gold, green glass, enamel", "ذهب وزجاج أخضر ومينا"), bi("A wide green stone cut like a low pyramid, so it catches light from every side.", "حجر أخضر عريض مقصوص كهرم منخفض، يلتقط الضوء من كل جهة."), ring(1, 1, 2, 1)),
    mk(26, "clear-dome", T.rings, 510, bi("Moonstone ring", "خاتم حجر القمر"), bi("Gold, moonstone, ruby", "ذهب وحجر القمر وياقوت"), bi("A clear round stone with a soft glow, held by gold leaves and small red flowers.", "حجر دائري صافٍ بلمعة هادئة، تحمله أوراق ذهبية وأزهار حمراء صغيرة."), ring(1, 2, 1, 1, fresh)),
    mk(27, "flower-band", T.rings, 380, bi("Flower band", "محبس الأزهار"), bi("Gold, garnet, enamel", "ذهب وعقيق ناري ومينا"), bi("A band with a flower of red stones and a pale blue leaf, joined by curling gold stems.", "محبس عليه زهرة من أحجار حمراء وورقة زرقاء فاتحة، تصل بينهما سيقان ذهبية ملتفة."), ring(2, 2, 2, 1)),
    mk(28, "round-top", T.rings, 410, bi("Wide gold ring", "خاتم ذهب عريض"), bi("Gold", "ذهب"), bi("A heavy ring with a raised shape on its oval face, made of gold and nothing else.", "خاتم ثقيل على وجهه البيضوي نقش بارز، من الذهب وحده."), ring(1, 2, 2, 2)),
    mk(29, "honey-ring", T.rings, 35, bi("Honey glass ring", "خاتم زجاج عسلي"), bi("Glass", "زجاج"), bi("Clear honey-colored glass with pale swirls and a round green top.", "زجاج شفاف بلون العسل فيه خطوط فاتحة، وفوقه فص أخضر دائري."), ring(2, 3, 2, 1, { sale: 28 })),
    mk(30, "three-finger", T.rings, 590, bi("Three-finger ring", "خاتم لثلاث أصابع"), bi("Gold, glass", "ذهب وزجاج"), bi("Three rings joined side by side, with green, blue and clear stones along the top. 6 cm wide.", "ثلاث حلقات متصلة جنبًا إلى جنب، فوقها أحجار خضراء وزرقاء وشفافة. العرض ٦ سم."), { quantity: 2 }),
  ];
}
