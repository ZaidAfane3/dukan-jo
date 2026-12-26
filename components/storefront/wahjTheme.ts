import type { Lang } from "../content";
import type { Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { wahjLink } from "./wahjPages";
import type { StoreProduct } from "./useStoreData";

/* "Wahj" (وهج, a glow): the page is one day. It starts at sunrise on a cream page and gets darker as the shopper scrolls:
   morning, golden hour, dusk, and night in the footer, each stop with its own color (HOURS), hour and pieces. Only the categories under the cover stand on the dusk color. A street-style
   look for clothes and everyday things: an edge-to-edge cover under a see-through header, big plain sans-serif titles in
   capitals, tall photos, square corners, near-black green buttons. Written only with what the store designer offers (each stop
   is a block with its «خلفية القسم» / "Section background").
   Everything of this theme is in this file, wahjPages.ts and public/demo/wahj: a fix for it never touches the designer, the
   default design or another theme.

   Its photos are listed in public/demo/wahj/SOURCES.md. The cover and the photo banners come with it on a merchant's store too,
   as Mada's do: he replaces them with his own. With `samples` the products, the hours' pictures, the reviews and the words of a
   made-up clothing store are filled in, and its menu opens its sample pages (ThemeInfo opensPages). Without them no words
   name clothes, as his store may sell anything (a day fits any store), and every link leads to a part of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });

export const WAHJ_INK = "#35382e";
export const WAHJ_GREEN = "#35382e";
/** The colors of the day, from the top of the page to its end */
export const HOURS = { sunrise: "#fbf8ef", morning: "#efe5cb", golden: "#dccb9f", dusk: "#5a5645", night: "#1c1f19" } as const;
const SALE = "#97331d";
/** The clothing types of the sample store */
const TYPES = { shirts: bi("Shirts", "قمصان"), trousers: bi("Trousers", "بناطيل"), jeans: bi("Jeans", "جينز"), knitwear: bi("Knitwear", "كنزات"), shoes: bi("Shoes", "أحذية"), bags: bi("Bags", "حقائب") };

/* the moving strip above the header */
const STRIP = "#b0a480";

/** The sample store shows a newer photo of these (<name>-new.jpg); a merchant's store starts with the free one, as made-up photos are for the preview only */
export const NEW_PHOTOS = new Set(["cover", "golden", "night", "noon"]);

export function wahjConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/wahj/${S && NEW_PHOTOS.has(f) ? `${f}-new` : f}.jpg`;

  c.theme = { ...c.theme, primary: WAHJ_GREEN, background: HOURS.sunrise, text: WAHJ_INK, titleColor: "", radius: "none", font: "geist", headingFont: "geist", accent: HOURS.dusk, titleStyle: "light", titleAlign: "start", hairlines: false, spacing: "airy", buttonShape: "square", buttonText: "spaced", titleWeight: "medium", reveal: true, fx: ["wahj", "tileRail", "cartTable", "flush", "squareForms", "phoneMenu", "zoom", "shrink", "shade", "greyLinks", "evenWords", "cartFoot", "cartNote"], sectionTitleSize: 44, buttonColor: WAHJ_GREEN, saleColor: SALE };
  c.texture = { pattern: "none", watermark: bi("", "") };
  /* see-through over the cover, solid once the shopper scrolls. The sample store is written in both languages, so it has the
     language button; on a merchant's store the button follows his own store language */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: true };
  /* the links at the start of the row, the name in the middle */
  c.nav = {
    style: "links",
    place: "start",
    links: S
      ? [
          { ...bi("New in", "وصل حديثًا"), to: "products" },
          { ...bi("Clothes", "الملابس"), to: "types" },
          { ...bi("Journal", "المدونة"), to: wahjLink("journal") },
          { ...bi("About", "من نحن"), to: wahjLink("about") },
          { ...bi("Contact", "تواصل معنا"), to: wahjLink("contact") },
        ]
      : [
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Categories", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("Evening picks", "اختيارات المساء"), to: "evening" },
          { ...bi("Contact", "تواصل معنا"), to: "footer" },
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
      { text: S ? bi("New pieces every Thursday", "قطع جديدة كل خميس") : bi("Good day, and welcome", "نهارك سعيد، وأهلًا بك"), link: "products", color: STRIP, textColor: WAHJ_INK },
      { text: bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), link: "products", color: STRIP, textColor: WAHJ_INK },
    ],
  };
  /* tall photos, the fabric in a short line under the name, and under the cursor the second photo: in the sample, the same
     piece at night */
  c.cards = { ...c.cards, style: "flat", image: "portrait", info: "stack", add: "plus", addColor: WAHJ_GREEN, showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: true, hoverImage: true, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "open" };
  c.productPage = { style: "editorial", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 40, titleAlign: "center", rows: "start" };
  /* the day ends in the footer */
  c.footer = { ...c.footer, style: "full", background: HOURS.night, text: "#f3ead2", showLogo: true, showLinks: true, showContact: true, showSocial: true };
  c.footer.about = S ? bi("Everyday shirts, trousers, knitwear, shoes and bags, made to go from morning to night.", "قمصان وبناطيل وكنزات وأحذية وحقائب لكل يوم، من الصباح إلى الليل.") : bi("", "");
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    {
      id: "wahj-shop",
      kind: "custom",
      visible: true,
      title: bi("Shop", "تسوّق"),
      links: [
        { id: "wahj-shop-all", label: bi("Everything", "كل المنتجات"), link: "products", visible: true },
        { id: "wahj-shop-evening", label: bi("Evening picks", "اختيارات المساء"), link: "evening", visible: true },
      ],
    },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "wahj-company",
      kind: "custom",
      visible: true,
      title: bi("The store", "المتجر"),
      links: [
        { id: "wahj-company-about", label: bi("About us", "من نحن"), link: wahjLink("about"), visible: true },
        { id: "wahj-company-journal", label: bi("Journal", "المدونة"), link: wahjLink("journal"), visible: true },
        { id: "wahj-company-contact", label: bi("Contact us", "تواصل معنا"), link: wahjLink("contact"), visible: true },
      ],
    },
    {
      id: "wahj-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "مساعدة"),
      links: [
        { id: "wahj-help-faq", label: bi("Questions", "الأسئلة الشائعة"), link: wahjLink("faq"), visible: true },
        { id: "wahj-help-sizes", label: bi("Size guide", "دليل المقاسات"), link: wahjLink("sizes"), visible: true },
        { id: "wahj-help-delivery", label: bi("Delivery", "التوصيل"), link: wahjLink("delivery"), visible: true },
        { id: "wahj-help-returns", label: bi("Exchanges", "الاستبدال"), link: wahjLink("returns"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* ---- sunrise ---- */
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      textPos: "center",
      eyebrow: bi("06:00 · SUNRISE", "٠٦:٠٠ · الشروق"),
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("EVERYDAY CLOTHES,\nMORNING TO NIGHT", "ملابس كل يوم،\nمن الصباح إلى الليل") : bi("FROM FIRST LIGHT\nTO LAST", "من أول ضوء\nإلى آخره"),
      subtitle: S ? bi("Shirts, trousers, knitwear, shoes and bags in colors that look right in any light.", "قمصان وبناطيل وكنزات وأحذية وحقائب بألوان تناسب كل ضوء.") : bi("Something for every hour of the day. Scroll down and the day goes by.", "شيء لكل ساعة من اليوم. مرّر للأسفل ويمضي النهار."),
      button: S ? bi("SHOP NEW IN", "تسوّق الجديد") : bi("START THE DAY", "ابدأ يومك"),
      link: "products",
      sizes: { title: 70 },
      backgrounds: [{ kind: "image", color: "", image: photo("cover"), pos: { x: 0, y: 0, zoom: 1 } }],
      autoplay: false,
      seconds: 6,
      showCards: false,
    },
  };

  /* the clothing types, the first thing to shop by. On his store the row waits for his own categories and pictures */
  const tile = (f: string, t: Bi) => ({ image: photo(f), label: t, link: type(t) });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    bg: HOURS.dusk,
    settings: { auto: true, title: bi("SHOP BY TYPE", "تسوّق حسب النوع"), columns: 4, style: "classic", nameLook: "shade", items: S ? [tile("overshirt", TYPES.shirts), tile("chinos", TYPES.trousers), tile("denim", TYPES.jeans), tile("knit", TYPES.knitwear), tile("shoes", TYPES.shoes), tile("bag", TYPES.bags)] : [] },
  };

  /* the day in one line */
  const clock: SectionConfig = {
    id: "clock",
    type: "ribbon",
    visible: true,
    settings: { items: [bi("06:00 SUNRISE", "٠٦:٠٠ الشروق"), bi("12:30 NOON", "١٢:٣٠ الظهيرة"), bi("17:45 GOLDEN HOUR", "١٧:٤٥ الغروب"), bi("21:00 NIGHT", "٢١:٠٠ الليل")], background: HOURS.sunrise, color: WAHJ_INK, motion: "move", speed: "slow", size: 20 },
  };

  /* ---- morning: the products; in the sample a tab for each part of the day ---- */
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    bg: HOURS.morning,
    settings: {
      title: S ? bi("NEW THIS WEEK", "جديد هذا الأسبوع") : bi("WHAT TIME IS IT?", "كم الساعة الآن؟"),
      columns: 4,
      phoneColumns: 2,
      arrange: "slide",
      edge: true,
      showFilters: false,
      limit: 8,
      ...(S
        ? {
            tabName: bi("ALL", "الكل"),
            tabs: [
              { key: "wahj-t1", label: bi("MORNING", "الصباح"), source: "picked" as const, productIds: [-3, -4, -5, -1] },
              { key: "wahj-t2", label: bi("NOON", "الظهيرة"), source: "picked" as const, productIds: [-6, -10, -4, -5] },
              { key: "wahj-t3", label: bi("GOLDEN HOUR", "الغروب"), source: "picked" as const, productIds: [-1, -8, -9, -5] },
              { key: "wahj-t4", label: bi("NIGHT", "الليل"), source: "picked" as const, productIds: [-7, -2, -9, -1] },
            ],
          }
        : {}),
    },
  };

  /* ---- golden hour ---- */
  const pic = (f: string, eyebrow: Bi, title: Bi, button: Bi, position: "top-start" | "bottom-end", link = "products") => ({ image: photo(f), eyebrow, title, text: bi("", ""), button, link, variant: "photo" as const, panel: "none" as const, position, buttonStyle: "filled" as const, accent: WAHJ_GREEN, titleColor: "#ffffff", eyebrowColor: "#ffffff", titleSize: 40 });
  const pair: SectionConfig = {
    id: "pair",
    type: "banners",
    visible: true,
    bg: HOURS.golden,
    settings: {
      height: "tall",
      items: [
        pic("noon", bi("12:30 · NOON", "١٢:٣٠ · الظهيرة"), S ? bi("LIGHT SHIRTS", "قمصان خفيفة") : bi("MADE FOR BUSY HOURS", "لساعات الزحمة"), S ? bi("SHOP SHIRTS", "تسوّق القمصان") : bi("SHOP NOON", "تسوّق الظهيرة"), "top-start", S ? type(TYPES.shirts) : "products"),
        pic("golden", bi("17:45 · GOLDEN HOUR", "١٧:٤٥ · الغروب"), S ? bi("TROUSERS IN OLIVE", "بناطيل زيتية") : bi("TIME FOR YOURSELF", "وقتك أنت"), S ? bi("SHOP TROUSERS", "تسوّق البناطيل") : bi("SHOP GOLDEN HOUR", "تسوّق الغروب"), "bottom-end", S ? type(TYPES.trousers) : "products"),
      ],
    },
  };

  /* ---- dusk: four picked products (on his store he picks his own; until then only the designer shows it) ---- */
  const evening: SectionConfig = { id: "evening", type: "collection", visible: true, bg: HOURS.dusk, settings: { title: S ? bi("FOR THE EVENING", "لإطلالة المساء") : bi("LIGHTS ON", "أضيئت الأنوار"), productIds: S ? [-7, -9, -2, -1] : [], count: 4, columns: 4, link: "products" } };

  /* ---- night ---- */
  const late: SectionConfig = {
    id: "late",
    type: "banners",
    visible: true,
    bg: HOURS.night,
    settings: {
      height: "normal",
      items: [
        {
          image: photo("night"),
          eyebrow: bi("21:00 · NIGHT", "٢١:٠٠ · الليل"),
          title: S ? bi("STILL RIGHT AT MIDNIGHT", "مناسب حتى منتصف الليل") : bi("STILL OPEN", "ما زلنا هنا"),
          text: S ? bi("We check every color under a street lamp before we sew it.", "نجرّب كل لون تحت ضوء الشارع قبل أن نخيطه.") : bi("Order tonight and leave the rest to us.", "اطلب الليلة واترك الباقي علينا."),
          button: S ? bi("READ OUR STORY", "اقرأ قصتنا") : bi("SHOP NOW", "تسوّق الآن"),
          link: S ? wahjLink("about") : "products",
          variant: "photo",
          panel: "none",
          position: "center",
          buttonStyle: "filled",
          accent: HOURS.dusk,
          titleColor: "#ffffff",
          eyebrowColor: HOURS.golden,
          textColor: "#ffffff",
          titleSize: 56,
        },
      ],
    },
  };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    bg: HOURS.night,
    settings: S
      ? {
          title: bi("WHAT CUSTOMERS SAY", "آراء العملاء"),
          source: "typed",
          items:
            lang === "ar"
              ? [
                  { name: "ليث م.", text: "لبست قميص الكتان في الدوام ثم مباشرة إلى عشاء العائلة.", stars: 5 },
                  { name: "تالا س.", text: "البنطلون الزيتي مقاسه مضبوط وقطنه سميك.", stars: 5 },
                  { name: "كرم ع.", text: "الحقيبة تتسع للابتوب ١٤ بوصة، ووصلت خلال يومين.", stars: 4 },
                ]
              : [
                  { name: "Laith M.", text: "Wore the linen shirt to work, then straight to a family dinner.", stars: 5 },
                  { name: "Tala S.", text: "The olive trousers fit true to size and the cotton is thick.", stars: 5 },
                  { name: "Karam A.", text: "The bag fits a 14 inch laptop. It came in two days.", stars: 4 },
                ],
        }
      : { title: bi("WHAT CUSTOMERS SAY", "آراء العملاء"), source: "ratings", items: [] },
  };

  /* inside the footer, on every page, in the footer's night colors */
  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: {
      inFooter: true,
      title: bi("SEE YOU TOMORROW", "نراك غدًا"),
      accentWord: bi("", ""),
      text: bi("Leave your email and we write when something new sees the light.", "اترك بريدك ونكتب لك حين يرى الجديد النور."),
      button: bi("SIGN UP", "اشتراك"),
      placeholder: bi("Your email", "بريدك الإلكتروني"),
      thanks: bi("Good night! We will write soon.", "تصبح على خير! سنكتب لك قريبًا."),
      background: "",
      accent: HOURS.golden,
      buttonColor: HOURS.golden,
    },
  };

  /* ---- more of the sample store: a wide picture with big words in its middle, four pictures with a button-like name, and
     four with the name under them ---- */
  const NONE = bi("", "");
  const wide: SectionConfig = { id: "wide", type: "banners", visible: true, bg: HOURS.sunrise, settings: { height: "tall", items: [{ image: photo("band"), title: bi("SIX COLORS,\nONE WARDROBE", "ستة ألوان،\nخزانة واحدة"), text: bi("Pick the piece, then the color. They all go together.", "اختر القطعة ثم اللون، وكلها تناسب بعضها."), button: NONE, link: "products", variant: "photo", panel: "none", position: "center", titleColor: "#ffffff", textColor: "#ffffff", titleSize: 64 }] } };
  const fit = (f: string, label: Bi, t: Bi) => ({ image: photo(f), label, link: type(t) });
  const fits: SectionConfig = { id: "fits", type: "tiles", visible: true, bg: "#ffffff", settings: { title: NONE, columns: 4, style: "classic", nameLook: "label", items: [fit("shirt", bi("LINEN SHIRTS", "قمصان كتان"), TYPES.shirts), fit("jeans", bi("STRAIGHT JEANS", "جينز مستقيم"), TYPES.jeans), fit("lamp", bi("EVENING SHIRTS", "قمصان المساء"), TYPES.shirts), fit("shoes", bi("LOW SHOES", "أحذية خفيفة"), TYPES.shoes)] } };
  const names: SectionConfig = { id: "names", type: "tiles", visible: true, bg: "#ffffff", settings: { title: NONE, columns: 4, style: "classic", nameLook: "under", items: [tile("overshirt", TYPES.shirts), tile("chinos", TYPES.trousers), tile("knit", TYPES.knitwear), tile("bag", TYPES.bags)] } };

  c.sections = S ? [hero, types, clock, pair, wide, fits, products, names, evening, reviews, late, newsletter] : [hero, types, clock, products, pair, evening, late, reviews, newsletter];
  return c;
}

/** The made-up clothes a Wahj preview is shown with (photos in public/demo/wahj): named, described and sized as a shop would */
export function wahjProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const run = (names: string[], left: number[]) => names.map((name, i) => ({ name, quantity: left[i] }));
  const letters = (...left: number[]) => run(["S", "M", "L", "XL"], left);
  const waist = (...left: number[]) => run(["30", "32", "34", "36"], left);
  const feet = (...left: number[]) => run(["39", "40", "41", "42", "43"], left);
  type Words = { name: Bi; fabric: Bi; about: Bi };
  const mk = (n: number, photo: string, type: Bi, price: number, w: Words, sizes: { name: string; quantity: number }[], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(w.name.en, w.name.ar),
    category: L(type.en, type.ar),
    price,
    sale: null,
    featured: true,
    quantity: sizes.length ? sizes.reduce((sum, x) => sum + x.quantity, 0) : 9,
    ...(sizes.length ? { sizes } : {}),
    notes: L(w.fabric.en, w.fabric.ar),
    description: L(w.about.en, w.about.ar),
    image: `/demo/wahj/${NEW_PHOTOS.has(photo) ? `${photo}-new` : photo}.jpg`,
    images: [`/demo/wahj/${NEW_PHOTOS.has(photo) ? `${photo}-new` : photo}.jpg`, `/demo/wahj/${photo}-late.jpg`],
    ...extra,
  });
  const fresh = L("New", "جديد");
  return [
    mk(1, "overshirt", TYPES.shirts, 29, { name: bi("Twill overshirt", "قميص تويل"), fabric: bi("Khaki, 100% cotton", "كاكي، قطن ١٠٠٪"), about: bi("A loose shirt with two chest pockets, heavy enough to wear as a light jacket. Wash at 30° and hang to dry.", "قميص واسع بجيبين على الصدر، سميك يكفي ليُلبس كجاكيت خفيف. يُغسل على ٣٠° ويُنشر ليجف.") }, letters(4, 7, 6, 3), { badge: fresh }),
    mk(2, "jeans", TYPES.jeans, 27, { name: bi("Straight jeans", "جينز مستقيم"), fabric: bi("Dark blue, 98% cotton", "أزرق داكن، قطن ٩٨٪"), about: bi("Mid rise and straight from hip to hem, with a little stretch. Wash inside out so the blue stays dark.", "خصر متوسط وقصّة مستقيمة حتى الأسفل، مع مرونة خفيفة. اغسله مقلوبًا ليبقى لونه داكنًا.") }, waist(3, 6, 5, 2)),
    mk(3, "knit", TYPES.knitwear, 32, { name: bi("Chunky jumper", "كنزة سميكة"), fabric: bi("Brown, 60% wool", "بني، صوف ٦٠٪"), about: bi("A thick knit with a ribbed neck and hem, warm on its own on cold mornings. Dry it flat.", "حياكة سميكة برقبة وأطراف مضلّعة، تدفئ وحدها في الصباح البارد. تُجفف مفرودة.") }, letters(2, 5, 4, 0), { sale: 25 }),
    mk(4, "shoes", TYPES.shoes, 35, { name: bi("Low sneakers", "حذاء رياضي"), fabric: bi("Off-white, rubber sole", "أوف وايت، نعل مطاطي"), about: bi("Plain sneakers with a padded collar that go with everything here. Wipe clean with a damp cloth.", "حذاء بسيط بحافة مبطّنة يناسب كل ما هنا. يُمسح بقطعة قماش رطبة.") }, feet(2, 4, 5, 4, 2), { badge: fresh }),
    mk(5, "chinos", TYPES.trousers, 24, { name: bi("Relaxed trousers", "بنطلون مريح"), fabric: bi("Beige, linen and cotton", "بيج، كتان وقطن"), about: bi("Smart from the front, with a drawstring waist for long days. Iron while slightly damp.", "مظهر مرتب مع خصر برباط لليوم الطويل. يُكوى وهو رطب قليلًا.") }, waist(5, 8, 6, 4)),
    mk(6, "shirt", TYPES.shirts, 19, { name: bi("Striped top", "بلوزة مخططة"), fabric: bi("Cream, cotton and linen", "كريمي، قطن وكتان"), about: bi("A short, wide top with fine stripes and an open neck. The coolest piece we have for noon.", "بلوزة قصيرة وواسعة بخطوط رفيعة ورقبة مفتوحة. أخف قطعة لدينا وقت الظهيرة.") }, letters(6, 6, 4, 2)),
    mk(7, "lamp", TYPES.shirts, 26, { name: bi("Linen shirt", "قميص كتان"), fabric: bi("Charcoal, washed linen", "فحمي، كتان مغسول"), about: bi("Soft linen with a one-button neck and a hidden placket. Smart enough for dinner, no tie needed.", "كتان ناعم بزر واحد عند الرقبة. أنيق للعشاء ومن دون ربطة عنق.") }, letters(3, 6, 5, 2), { badge: fresh }),
    mk(8, "golden", TYPES.trousers, 28, { name: bi("Tapered trousers", "بنطلون ضيق"), fabric: bi("Olive, 100% cotton", "زيتي، قطن ١٠٠٪"), about: bi("Roomy at the top and narrow at the ankle, made to be worn with the hem turned up.", "واسع من الأعلى وضيق عند الكاحل، ويُلبس بطرف مثني.") }, waist(1, 2, 1, 0)),
    mk(9, "bag", TYPES.bags, 65, { name: bi("Leather work bag", "حقيبة عمل"), fabric: bi("Tan, grained cowhide", "عسلي، جلد بقري"), about: bi("Holds a 14 inch laptop, a charger and a book, and closes with a zip. The leather darkens with use.", "تتسع للابتوب ١٤ بوصة وشاحن وكتاب، وتُغلق بسحاب. يغمق جلدها مع الاستعمال.") }, []),
    mk(10, "denim", TYPES.jeans, 25, { name: bi("Classic jeans", "جينز كلاسيكي"), fabric: bi("Light blue, 100% cotton", "أزرق فاتح، قطن ١٠٠٪"), about: bi("Five pockets, a regular leg and a soft wash that already feels worn in.", "خمسة جيوب وقصّة عادية وغسلة ناعمة كأنك لبسته من قبل.") }, waist(4, 5, 3, 3), { sale: 19 }),
  ];
}
