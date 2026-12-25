import type { Lang } from "../content";
import { categoryLink } from "./categoryLinks";
import type { Banner, Bi, HeroBg, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig } from "./config";
import { souqLink } from "./souqPages";
import type { StoreProduct } from "./useStoreData";

/* "Souq" (سوق): a clothing store for the whole family, with offers all over the home page. Warm orange on white and light
   grey; a soft beige cover with one product and a big outlined word behind it; a dark moving line; the categories; products
   in outlined cards with red offers; paired banners, a mosaic of categories, cream and dark bands.
   Everything of this theme is in this file, souqPages.ts and public/demo/souq: a fix for it never touches the designer, the
   default design or another theme.

   Its pictures are real, licensed photos, cut out and graded for this theme (public/demo/souq/SOURCES.md lists each one). A
   merchant gets only the public domain ones (the bare wall, the clothes rail, folded cloth), and his own first product on the
   cover; with `samples` the clothes, offers, reviews and words of a made-up store are filled in (previews). The sample is built
   again for each language, so its covers have the product at the far side of the words in both. Every button leads to a part of
   the home page, a category of the made-up store or a page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });

export const SOUQ_ORANGE = "#e99702";
export const SOUQ_INK = "#231f1e";
export const SOUQ_RED = "#f55157";
const DARK = "#222222";
const GREY = "#f8f8f8";
const CREAM = "#fdf4e3";

/** The categories of the made-up store, in both languages */
const KINDS = {
  tops: ["T-shirts & shirts", "تيشيرتات وقمصان"],
  bottoms: ["Jeans & shorts", "جينز وشورتات"],
  shoes: ["Shoes", "أحذية"],
  jackets: ["Kids' jackets", "جاكيتات أطفال"],
  kids: ["Kids' clothes", "ملابس أطفال"],
  accessories: ["Hats & socks", "قبعات وجوارب"],
} satisfies Record<string, [string, string]>;
type Kind = keyof typeof KINDS;

export function souqConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const NONE = bi("", "");
  /* a category of the made-up store, by its name in the page's language; his own store: all the products */
  const kind = (k: Kind) => (S ? categoryLink(L(...KINDS[k])) : "products");
  const photo = (f: string) => `/demo/souq/${f}.jpg`;
  /* a sample picture with its product at the far side of this language's words */
  const sided = (f: string) => photo(`${f}-${lang}`);
  const SHOP = bi("Shop now", "تسوّق الآن");

  c.theme = { ...c.theme, primary: SOUQ_ORANGE, background: "#ffffff", text: SOUQ_INK, titleColor: "", radius: "md", font: "vazir", headingFont: "vazir", accent: SOUQ_ORANGE, titleStyle: "bold", titleAlign: "start", hairlines: false, spacing: "normal", buttonShape: "soft", saleColor: SOUQ_RED, sectionTitleSize: 30, reveal: true, fx: ["buyPair", "phoneMenu", "ownInk", "squareForms", "twoLineNames", "plainOffers", "lineTabs", "evenWords", "tileCount", "whiteInk", "souq", "cartPick", "cartCards"] };
  c.texture = { pattern: "none", watermark: NONE };
  /* over the cover the header is see-through; it turns white once the page moves */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, background: "#ffffff", text: SOUQ_INK, overCover: true };
  c.nav = {
    style: "links",
    searchLook: "icon",
    links: [
      { ...bi("Offers", "عروض"), to: "deals" },
      { ...bi("Categories", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true, counts: true } },
      ...(S
        ? (["tops", "bottoms", "shoes", "kids", "accessories"] as const).map((k) => ({ ...bi(...KINDS[k]), to: kind(k) }))
        : [{ ...bi("Shop", "تسوّق"), to: "products" }, { ...bi("Contact", "تواصل معنا"), to: "footer" }]),
    ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "start", nameColor: "" };
  c.announcement = { ...c.announcement, show: false };
  /* outlined cards with a tall picture; the wide button fills with orange under the mouse */
  c.cards = { ...c.cards, style: "outline", image: "portrait", info: "stack", add: "wide", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: true, showBrand: false, showColours: false, hoverImage: true, openPage: true, priceColor: "" };
  /* the cart is a page of its own */
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true, few: 5 };
  c.categoryPage = { titleSize: 30, titleAlign: "start", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: GREY, text: SOUQ_INK, showLogo: true, showLinks: true, showContact: true, showSocial: true, backToTop: true, showPays: true, showLanguage: S };
  c.footer.about = S ? bi("Clothes and shoes for the whole family, with new offers through the season.", "ملابس وأحذية للعائلة كلها، مع عروض جديدة طوال الموسم.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `souq-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    { id: "contact", kind: "contact", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "souq-help",
      kind: "custom",
      visible: true,
      title: S ? bi("Useful links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store the second name is his own pages' column */
      links: [link("about", bi("About us", "من نحن"), souqLink("about")), link("news", bi("Articles", "مقالات"), souqLink("news")), link("terms", bi("Terms of sale", "شروط البيع"), souqLink("terms")), link("contact", bi("Contact us", "تواصل معنا"), souqLink("contact"))],
    },
    {
      id: "souq-orders",
      kind: "custom",
      visible: true,
      title: bi("Your order", "طلبك"),
      links: [link("delivery", bi("Shipping and delivery", "الشحن والتوصيل"), souqLink("delivery")), link("returns", bi("Exchanges and returns", "الاستبدال والإرجاع"), souqLink("returns")), link("sizes", bi("Size guide", "دليل المقاسات"), souqLink("sizes")), link("payment", bi("Ways to pay", "طرق الدفع"), souqLink("payment")), link("faq", bi("Questions", "الأسئلة الشائعة"), souqLink("faq"))],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* ---- a wide picture with dark or white words at the side the language starts from ---- */
  type Slide = { image: string; title: Bi; subtitle: Bi; button: Bi; link: string };
  const bg = (s: Slide): HeroBg => ({ kind: "image", color: "", image: s.image, pos: { x: 0, y: 0, zoom: 1 }, title: s.title, subtitle: s.subtitle, button: s.button, link: s.link });
  const cover = (id: string, slides: Slide[], look: { height: number; ink: string; size: number; full: boolean; showOn?: "phone" | "computer"; low?: boolean; cards?: boolean }): SectionConfig => ({
    id,
    type: "hero",
    visible: true,
    ...(look.showOn ? { showOn: look.showOn } : {}),
    settings: {
      layout: "banner",
      fullWidth: look.full,
      height: "normal",
      box: { height: look.height },
      textPos: look.low ? "bottom-start" : "center",
      title: slides[0].title,
      subtitle: slides[0].subtitle,
      button: slides[0].button,
      link: slides[0].link,
      /* one picture: its words are the cover's own, so what a merchant writes there shows */
      backgrounds: slides.length === 1 ? [{ ...bg(slides[0]), title: NONE, subtitle: NONE, button: NONE, link: "" }] : slides.map(bg),
      autoplay: true,
      seconds: 6,
      shade: false,
      orbs: false,
      showCards: !!look.cards,
      ...(look.cards ? { cardLook: { arrange: "single" as const, shape: "portrait" as const, showName: false } } : {}),
      colors: { title: look.ink, subtitle: look.ink, button: look.ink },
      sizes: { title: look.size, subtitle: 18, button: 16 },
    },
  });

  const MORE = bi("Discover more", "اكتشف المزيد");
  const slides = (pic: (f: string) => string): Slide[] => [
    { image: pic("ph-cover-shirt"), title: bi("The checked shirt\nis back", "قميص الكاروهات\nعاد من جديد"), subtitle: bi("Red and black checks in thick cotton, on its own or over a T-shirt.", "مربعات حمراء وسوداء من قطن سميك، يُلبس وحده أو فوق تيشيرت."), button: MORE, link: kind("tops") },
    { image: pic("ph-cover-jacket"), title: bi("A jacket for\nevery outing", "جاكيت لكل\nمشوار"), subtitle: bi("Light, hooded and easy to zip, in children's sizes from 2 to 9.", "خفيف بقبعة وسحّاب سهل، بمقاسات الأطفال من سنتين إلى ٩."), button: MORE, link: kind("jackets") },
    { image: pic("ph-cover-loafer"), title: bi("Leather that suits\nevery day", "جلد يناسب\nكل يوم"), subtitle: bi("Tan loafers for work, for visits and for the walk between them.", "لوفر عسلي للعمل وللزيارات وللمشي بينهما."), button: MORE, link: kind("shoes") },
  ];
  const mine: Slide[] = [{ image: photo("ph-wall-beige"), title: bi("What's new\nin our store", "جديدنا\nبين يديك"), subtitle: bi("Look around at your own pace, and ask us anything before you buy.", "تصفّح على مهلك، واسألنا عن أي شيء قبل أن تشتري."), button: SHOP, link: "products" }];
  /* the sample has a cover for a phone too: the product above, the words under it */
  const covers: SectionConfig[] = S
    ? [cover("hero", slides(sided), { height: 800, ink: SOUQ_INK, size: 48, full: true, showOn: "computer" }), cover("hero-phone", slides((f) => photo(`${f}-m`)), { height: 840, ink: SOUQ_INK, size: 36, full: true, showOn: "phone", low: true })]
    : [cover("hero", mine, { height: 720, ink: SOUQ_INK, size: 48, full: true, cards: true })];

  const ribbon: SectionConfig = {
    id: "line",
    type: "ribbon",
    visible: true,
    settings: {
      items: S ? [bi("Season offers have started", "بدأت عروض الموسم"), bi("Up to 25% off", "خصومات تصل إلى ٢٥٪"), bi("New pieces every week", "قطع جديدة كل أسبوع")] : [bi("New arrivals", "وصل حديثًا"), bi("Our picks", "اخترنا لك"), bi("Have a look around", "تجوّل في المتجر")],
      background: DARK,
      color: "#ffffff",
      motion: "move",
      speed: "normal",
      size: 16,
    },
  };

  /* the categories first. On his store they are in the menu and over the products; this row waits for his pictures */
  const kindTile = (k: Kind, extra: { big?: boolean } = {}) => ({ image: photo(`ph-cat-${k}`), label: bi(...KINDS[k]), link: kind(k), ...extra });
  const categories: SectionConfig = {
    id: "categories",
    type: "tiles",
    visible: true,
    titleLook: { sub: S ? bi("Pick a section and start from there.", "اختر القسم وابدأ منه.") : NONE },
    settings: { auto: true, title: bi("Browse by category", "تصفّح حسب الأقسام"), columns: S ? 6 : 5, style: "circles", items: S ? (Object.keys(KINDS) as Kind[]).map((k) => kindTile(k)) : [] },
  };

  /* the reasons to buy here: a title on a grey band, then the four of them */
  const features: SectionConfig = {
    id: "features",
    type: "text",
    visible: true,
    bg: GREY,
    settings: { title: bi("Why shop with us", "لماذا تتسوّق من عندنا"), body: S ? bi("What we keep to on every order.", "ما نلتزم به في كل طلب.") : NONE, align: "start", tint: false, sizes: { title: 40, body: 16 } },
  };
  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    bg: GREY,
    settings: {
      align: "start",
      cardBg: GREY,
      border: "none",
      items: [
        { icon: "gift", title: S ? bi("Good prices", "أسعار جيدة") : bi("Chosen with care", "مختارة بعناية"), desc: S ? bi("Offers in every section", "عروض في كل قسم") : bi("Every product we sell", "كل منتج نبيعه") },
        { icon: "truck", title: S ? bi("Fast delivery", "توصيل سريع") : bi("Delivery", "التوصيل"), desc: S ? bi("1 working day in Amman", "يوم عمل واحد في عمّان") : bi("To your door", "حتى باب بيتك") },
        { icon: "shield", title: bi("Secure payment", "دفع آمن"), desc: bi("Choose what suits you", "اختر ما يناسبك") },
        { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
      ],
    },
  };

  const season: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: { title: S ? bi("This season's collection", "تشكيلة الموسم") : bi("Our products", "منتجاتنا"), columns: 4, phoneColumns: 2, arrange: "rows", showFilters: !S, limit: 8 },
  };

  /* beige banners: the words sit on a panel of the wall's own color, so only the words show */
  const soft = (image: string, wall: string, title: Bi, text: Bi, to: string, position: Banner["position"] = "top-start"): Banner => ({ image, variant: "photo", panel: "light", panelColor: wall, position, buttonStyle: "outline", accent: SOUQ_ORANGE, title, text, button: SHOP, link: to, titleColor: DARK, textColor: DARK, titleSize: 36, textSize: 18 });
  const styles: SectionConfig = {
    id: "banners",
    type: "banners",
    visible: true,
    ...(S ? { showOn: "computer" as const } : {}),
    settings: {
      height: "normal",
      items: S
        ? [soft(sided("ph-ban-hat"), "#e2d4c0", bi("Shade included", "الظل معك"), bi("A straw hat with a wide brim.", "قبعة قش بحافة عريضة."), kind("accessories")), soft(sided("ph-ban-socks"), "#e4dece", bi("Happy feet", "أقدام مرحة"), bi("Striped socks with a cat face.", "جوارب مخططة بوجه قطة."), kind("accessories"))]
        : [soft(photo("ph-linen"), "#ece4d6", bi("New arrivals", "وصل حديثًا"), bi("Take a look at our latest products.", "ألقِ نظرة على أحدث منتجاتنا."), "products"), soft(photo("ph-rail-frame"), "#d8d2c4", bi("Our favorites", "المفضّل لدينا"), bi("The pieces we recommend.", "القطع التي ننصح بها."), "products")],
    },
  };

  const stylesPhone: SectionConfig = {
    id: "banners-phone",
    type: "banners",
    visible: true,
    showOn: "phone",
    settings: { height: "tall", items: [soft(photo("ph-ban-hat-m"), "#e2d4c0", bi("Shade included", "الظل معك"), bi("A straw hat with a wide brim.", "قبعة قش بحافة عريضة."), kind("accessories"), "bottom-start"), soft(photo("ph-ban-socks-m"), "#e4dece", bi("Happy feet", "أقدام مرحة"), bi("Striped socks with a cat face.", "جوارب مخططة بوجه قطة."), kind("accessories"), "bottom-start")] },
  };

  const deals: SectionConfig = { id: "deals", type: "discounts", visible: true, bg: GREY, titleLook: { size: 40, sub: S ? bi("While the sizes last.", "ما دامت المقاسات متوفرة.") : NONE }, settings: { title: bi("Offers on clothes", "عروض على الملابس"), count: 8, columns: 4, phoneColumns: 2, arrange: "slide" } };
  if (!S && deals.type === "discounts") deals.settings.title = bi("Offers", "العروض");

  /* a wide banner of one product; a phone gets its own, with the product above the words */
  const wide = (id: string, f: string, title: Bi, subtitle: Bi, to: string): SectionConfig[] => [
    cover(id, [{ image: sided(f), title, subtitle, button: SHOP, link: to }], { height: 480, ink: DARK, size: 36, full: false, showOn: "computer" }),
    cover(`${id}-phone`, [{ image: photo(`${f}-m`), title, subtitle, button: SHOP, link: to }], { height: 640, ink: DARK, size: 30, full: false, showOn: "phone", low: true }),
  ];
  const shoes = wide("shoes", "ph-wide-shoes", bi("Canvas shoes for\nlong walks", "أحذية قماش\nللمشي الطويل"), bi("Navy canvas, tan laces and a soft white sole.", "قماش كحلي ورباط عسلي ونعل أبيض ناعم."), kind("shoes"));

  /* two photo banners with white words */
  const bold = (image: string, title: Bi, text: Bi, to: string): Banner => ({ image, variant: "photo", panel: "none", position: "bottom-start", buttonStyle: "filled", accent: SOUQ_ORANGE, title, text, button: SHOP, link: to, titleColor: "#ffffff", textColor: "#ffffff", titleSize: 30 });
  const pair: SectionConfig = {
    id: "pair",
    type: "banners",
    visible: true,
    settings: {
      height: "normal",
      items: S
        ? [bold(photo("ph-folded-tees"), bi("Cotton, folded and ready", "قطن مطوي وجاهز"), bi("T-shirts you reach for every morning.", "تيشيرتات تمد يدك إليها كل صباح."), kind("tops")), bold(sided("ph-ban-orange"), bi("Zip up, go out", "هيا نلعب"), bi("Hoodies for children who don't sit still.", "هوديات لأطفال لا يهدؤون."), kind("jackets"))]
        : [bold(photo("ph-folded-tees"), bi("For every day", "لكل يوم"), bi("Things you will use again and again.", "أشياء تستعملها مرة بعد مرة."), "products"), bold(photo("ph-rail-close"), bi("Gift ideas", "أفكار للهدايا"), bi("Something nice for someone dear.", "شيء جميل لشخص عزيز."), "products")],
    },
  };

  const stripeSlide = (image: string): Slide[] => [{ image, title: bi("Stripes go with\neverything", "الخطوط تناسب\nكل شيء"), subtitle: bi("One T-shirt for jeans, for shorts and for under the checked shirt.", "تيشيرت واحد مع الجينز ومع الشورت وتحت قميص الكاروهات."), button: SHOP, link: kind("tops") }];
  const stripes = cover("stripes", stripeSlide(sided("ph-cover-stripe")), { height: 800, ink: SOUQ_INK, size: 48, full: true, showOn: "computer" });
  const stripesPhone = cover("stripes-phone", stripeSlide(photo("ph-cover-stripe-m")), { height: 800, ink: SOUQ_INK, size: 34, full: true, showOn: "phone", low: true });

  const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, to: string, band?: string): SectionConfig => ({ id, type: "text", visible: true, ...(band ? { bg: band } : {}), settings: { title, body, align: "start", tint: false, image: photo(image), imageSide: side, button: SHOP, link: to, sizes: { title: 36, body: 16 } } });
  const lookOne = beside("look-one", "ph-look-loafers", "start", bi("Loafers for work and for visits", "لوفر للعمل وللزيارات"), bi("Slip them on and go. The leather softens after a few days and keeps its shape for years.", "البسه وانطلق. يلين الجلد بعد أيام قليلة ويحافظ على شكله سنوات."), kind("shoes"));
  const lookTwo = beside("look-two", "ph-look-jeans", "end", bi("Every shade of blue", "كل درجات الأزرق"), bi("Light, mid and dark denim. Pick the one closest to the pair you already love.", "جينز فاتح ومتوسط وداكن. اختر الأقرب إلى البنطلون الذي تحبه."), kind("bottoms"));

  const mosaic: SectionConfig = {
    id: "mosaic",
    type: "tiles",
    visible: true,
    settings: { title: NONE, columns: 4, style: "classic", nameLook: "shade", items: [kindTile("tops", { big: true }), kindTile("shoes"), kindTile("jackets"), kindTile("accessories"), kindTile("bottoms")] },
  };

  /* products on a cream band, sliding; on his store the ones he pins */
  const cream: SectionConfig = {
    id: "picks",
    type: "collection",
    visible: true,
    settings: { title: S ? bi("Stand out this season", "تألّق هذا الموسم") : bi("Our picks", "اخترنا لك"), productIds: S ? [-3, -2, -5, -7, -11, -9] : [], ...(S ? {} : { source: "pinned" as const }), count: 8, columns: 3, phoneColumns: 2, arrange: "slide", link: "products", background: CREAM, color: DARK },
  };
  const second: SectionConfig = { id: "more", type: "collection", visible: true, settings: { title: bi("Clothes collection", "كولكشن ملابس"), productIds: [-9, -10, -11, -12, -13, -14, -15, -1], count: 8, columns: 4, phoneColumns: 2, arrange: "rows", link: "products" } };

  const rail: SectionConfig = {
    id: "rail",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "normal",
      box: { height: 500 },
      textPos: "bottom-center",
      title: bi("Offers on clothes, while they last", "عروض على الملابس لا تفوّتها"),
      subtitle: bi("Marked in red all over the store. When a size is gone, it is gone.", "تجدها بالأحمر في كل المتجر. وإذا نفد المقاس فقد نفد."),
      button: bi("See the offers", "شاهد العروض"),
      link: "deals",
      backgrounds: [{ kind: "image", color: "", image: photo("ph-rail-hangers"), pos: { x: 0, y: 0, zoom: 1 } }],
      autoplay: false,
      seconds: 6,
      shade: true,
      showCards: false,
      colors: { title: "#ffffff", subtitle: "#ffffff", button: SOUQ_INK },
      sizes: { title: 40, subtitle: 16, button: 15 },
    },
  };

  /* one big picture with its row beside it */
  const kids: SectionConfig = {
    id: "kids",
    type: "collection",
    visible: true,
    settings: { title: bi("For the little ones", "للصغار"), productIds: [-11, -6, -14, -15, -3], count: 6, columns: 3, phoneColumns: 2, arrange: "slide", link: kind("kids"), background: GREY, photo: photo("ph-kids"), photoTitle: bi("Ready for the playground", "جاهز لساحة اللعب"), photoText: bi("Clothes that take a lot of washing.", "ملابس تتحمل الغسيل الكثير."), photoButton: SHOP, photoLink: kind("kids") },
  };

  const play = wide("play", "ph-wide-play", bi("A whale of\na summer", "صيف بحجم\nالحوت"), bi("A printed T-shirt and soft trousers for long days out.", "تيشيرت مطبوع وبنطلون ناعم للأيام الطويلة في الخارج."), kind("kids"));

  const tab = (k: Kind, productIds: number[]) => ({ key: k, label: bi(...KINDS[k]), source: "picked" as const, productIds });
  const special: SectionConfig = {
    id: "special",
    type: "products",
    visible: true,
    titleLook: { sub: bi("Offers you will not see twice.", "عروض لن تتكرر.") },
    settings: { title: bi("A special selection", "مجموعة مميزة من المنتجات"), columns: 6, phoneColumns: 2, arrange: "slide", showFilters: true, limit: 8, source: "picked", productIds: [-9, -4, -10, -11, -13, -12, -2, -7], tabName: bi("Season picks", "مختارات الموسم"), tabs: [tab("tops", [-1, -2, -9]), tab("shoes", [-4, -5, -12]), tab("kids", [-6, -14, -15])] },
  };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    bg: DARK,
    titleLook: { align: "center" },
    settings: S
      ? {
          title: bi("What customers say", "قالوا عن المتجر"),
          source: "typed",
          look: "quote",
          items: [
            { name: L("Khaled S.", "خالد س."), text: L("The shirt is the same color as the picture, and the size guide was right.", "القميص بنفس لون الصورة، ودليل المقاسات كان دقيقًا."), stars: 5 },
            { name: L("Rana H.", "رنا هـ."), text: L("I ordered for the four of us and only the loafers needed a bigger size. They swapped them in two days.", "طلبت لنا نحن الأربعة، ولم يحتج مقاسًا أكبر إلا الحذاء. بدّلوه خلال يومين."), stars: 5 },
            { name: L("Yousef M.", "يوسف م."), text: L("Good cloth for the price. I would like more colors of the T-shirt.", "قماش جيد مقابل السعر. أتمنى ألوانًا أكثر من التيشيرت."), stars: 4 },
          ],
        }
      : { title: bi("What customers say", "قالوا عن المتجر"), source: "ratings", look: "quote", items: [] },
  };

  const story = (image: string, label: Bi, text: Bi, to: string) => ({ image: photo(image), label, text, link: to, button: bi("Read more", "اقرأ المزيد") });
  const articles: SectionConfig = {
    id: "articles",
    type: "tiles",
    visible: true,
    titleLook: { sub: bi("Short reads about clothes and their care.", "قراءات قصيرة عن الملابس والعناية بها.") },
    settings: {
      title: bi("Articles you may like", "مقالات قد تهمك"),
      columns: 4,
      style: "classic", nameLook: "under",
      items: [
        story("ph-rail-close", bi("How to keep a T-shirt's color", "كيف تحافظ على لون التيشيرت"), bi("Wash it inside out, and three other small habits.", "اغسله بالمقلوب، وثلاث عادات صغيرة أخرى."), souqLink("guide")),
        story("ph-look-jeans", bi("How often should you wash jeans?", "كم مرة تغسل الجينز؟"), bi("Less than you think.", "أقل مما تظن."), souqLink("news")),
        story("ph-look-loafers", bi("Leather shoes and rain", "الأحذية الجلد والمطر"), bi("What to do the same evening.", "ما الذي تفعله في المساء نفسه."), souqLink("news")),
        story("ph-page-sizes", bi("How to find your size", "كيف تعرف مقاسك"), bi("Two measurements are enough.", "قياسان يكفيان."), souqLink("sizes")),
      ],
    },
  };

  const help: SectionConfig = {
    id: "help",
    type: "contact",
    visible: true,
    bg: CREAM,
    settings: { title: bi("How can we help?", "كيف يمكننا مساعدتك؟"), text: bi("Leave us a message and we will get back to you.", "اترك لنا رسالة وسنعود إليك."), button: bi("Send", "إرسال"), thanks: bi("We got your message and will reply soon.", "وصلتنا رسالتك وسنرد عليك قريبًا."), phone: true },
  };

  const beach = wide("beach", "ph-wide-beach", bi("Packed for\nthe beach", "حقيبتك جاهزة\nللبحر"), bi("Quick-dry shorts and a hat for the sun.", "شورت سريع الجفاف وقبعة للشمس."), kind("bottoms"));

  const row6: SectionConfig = { id: "row", type: "tiles", visible: true, settings: { title: NONE, columns: 6, style: "classic", nameLook: "shade", items: (["kids", "tops", "accessories", "bottoms", "jackets", "shoes"] as const).map((k) => kindTile(k)) } };

  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: { title: bi("Join our newsletter", "اشترك في نشرتنا الإخبارية"), accentWord: NONE, text: bi("New arrivals and offers by email.", "المنتجات الجديدة والعروض على بريدك."), button: bi("Subscribe now", "اشترك الآن"), placeholder: bi("Your email", "بريدك الإلكتروني"), thanks: bi("You are subscribed. Thank you!", "تم اشتراكك. شكرًا لك!"), background: GREY, accent: SOUQ_ORANGE, buttonColor: SOUQ_ORANGE },
  };

  const outfit: SectionConfig = beside("outfit", "ph-outfit", "end", bi("Not sure what suits you?", "محتار ماذا يناسبك؟"), bi("Send us a message with your size and where you are going, and we will put an outfit together for you.", "أرسل لنا مقاسك والمناسبة، ونجهّز لك إطلالة كاملة."), souqLink("contact"), CREAM);
  if (outfit.type === "text") outfit.settings.button = bi("Ask us", "اسألنا");

  c.sections = S
    ? [...covers, ribbon, categories, features, perks, season, styles, stylesPhone, deals, ...shoes, pair, stripes, stripesPhone, lookOne, lookTwo, mosaic, cream, second, rail, kids, ...play, special, reviews, articles, help, ...beach, row6, newsletter, outfit]
    : [...covers, ribbon, categories, season, styles, deals, cream, pair, features, perks, reviews, help, newsletter];
  return c;
}

/** The made-up clothes a Souq preview is shown with (pictures in public/demo/souq) */
export function souqProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const pic = (f: string) => `/demo/souq/${f}.jpg`;
  const sizes = (list: string[], stock: number[]) => ({ sizes: list.map((name, i) => ({ name, quantity: stock[i] ?? 4 })), quantity: list.reduce((n, _, i) => n + (stock[i] ?? 4), 0) });
  const ADULT = ["S", "M", "L", "XL"];
  /* each piece has two pictures: alone on light grey, and a nearer look (shown while the mouse is over its card) */
  const mk = (n: number, photo: string, name: [string, string], notes: [string, string], price: number, kind: Kind, description: [string, string], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(...name),
    notes: L(...notes),
    description: L(...description),
    category: L(...KINDS[kind]),
    price,
    sale: null,
    featured: true,
    quantity: 18,
    hue: 38,
    image: pic(photo),
    images: [pic(photo), pic(`${photo}-near`)],
    ...extra,
  });
  const isNew = { badge: L("New", "جديد") };
  const fits = (...stock: number[]) => sizes(ADULT, stock);
  const kidFits = (...stock: number[]) => sizes(["2-3", "4-5", "6-7", "8-9"], stock);
  const shoeFits = (...stock: number[]) => sizes(["40", "41", "42", "43"], stock);
  /* the T-shirt comes in two colors, each with its own pictures and its own stock of every size */
  const shade = (id: string, en: string, ar: string, hex: string, photo: string, stock: number[]) => ({ id, en, ar, hex, quantity: stock.reduce((a, b) => a + b, 0), sizes: Object.fromEntries(ADULT.map((s, i) => [s, stock[i]])), images: [pic(photo), pic(`${photo}-near`)] });
  return [
    mk(1, "ph-tee-blue", ["Plain T-shirt", "تيشيرت سادة"], ["Soft cotton, two colors", "قطن ناعم بلونين"], 9, "tops", ["The T-shirt you reach for first: soft cotton, a round neck and a regular fit. Wash inside out.", "التيشيرت الذي تختاره أولًا: قطن ناعم وياقة دائرية وقصّة عادية. يُغسل بالمقلوب."], { ...fits(9, 14, 13, 7), colours: [shade("blue", "Blue", "أزرق", "#4f6483", "ph-tee-blue", [5, 7, 7, 3]), shade("green", "Green", "أخضر", "#2f8168", "ph-tee-teal", [4, 7, 6, 4])] }),
    mk(2, "ph-shirt", ["Checked shirt", "قميص كاروهات"], ["Thick cotton, red and black", "قطن سميك، أحمر وأسود"], 24, "tops", ["Red and black checks in thick, soft cotton, with a chest pocket. Wear it buttoned, or open over a T-shirt.", "مربعات حمراء وسوداء من قطن سميك وناعم، بجيب على الصدر. يُلبس مغلقًا أو مفتوحًا فوق تيشيرت."], { sale: 19, ...fits(4, 6, 7, 3) }),
    mk(3, "ph-kid-jacket", ["Kids' hooded jacket", "جاكيت أطفال بقبعة"], ["Light, with a bright zip", "خفيف بسحّاب فاقع"], 28, "jackets", ["A light jacket with a hood, two pockets and a bright zip that small hands can manage.", "جاكيت خفيف بقبعة وجيبين وسحّاب فاقع تغلقه الأيدي الصغيرة بسهولة."], { sale: 22, ...kidFits(4, 6, 6, 4) }),
    mk(4, "ph-navy", ["Navy canvas shoes", "حذاء قماش كحلي"], ["Tan laces, white sole", "رباط عسلي ونعل أبيض"], 22, "shoes", ["Light canvas shoes with tan laces and a soft white sole. Wipe the sole with a damp cloth.", "حذاء قماش خفيف برباط عسلي ونعل أبيض ناعم. يُمسح النعل بقطعة رطبة."], { ...isNew, ...shoeFits(3, 5, 6, 3) }),
    mk(5, "ph-loafer-tan", ["Tan leather loafers", "لوفر جلد عسلي"], ["Low heel, stitched sole", "كعب منخفض ونعل مخيط"], 45, "shoes", ["Smooth tan leather with a stitched sole and a low heel. It softens after a few days.", "جلد عسلي ناعم بنعل مخيط وكعب منخفض. يلين بعد أيام قليلة."], { sale: 36, ...shoeFits(2, 4, 5, 3) }),
    mk(6, "ph-kid-whale", ["Kids' whale T-shirt", "تيشيرت الحوت للأطفال"], ["Buttons at the shoulder", "بأزرار على الكتف"], 8, "kids", ["A whale with a sun hat on navy cotton. Buttons at the shoulder make it easy to pull on.", "حوت بقبعة شمس على قطن كحلي. أزرار الكتف تسهّل اللبس."], kidFits(5, 6, 6, 4)),
    mk(7, "ph-hat", ["Straw sun hat", "قبعة قش للشمس"], ["Wide brim, one size", "حافة عريضة، مقاس واحد"], 12, "accessories", ["Woven straw with a wide brim that keeps the sun off your face and neck.", "قش منسوج بحافة عريضة تحمي وجهك ورقبتك من الشمس."], isNew),
    mk(8, "ph-shorts", ["Teal swim shorts", "شورت سباحة أخضر"], ["Quick-dry, elastic waist", "سريع الجفاف بخصر مطاطي"], 14, "bottoms", ["Light swim shorts with an elastic waist, a cord and side pockets. They dry quickly.", "شورت سباحة خفيف بخصر مطاطي ورباط وجيوب جانبية. يجف بسرعة."], { sale: 11, ...fits(4, 7, 7, 3) }),
    mk(9, "ph-tee-stripe", ["Striped T-shirt", "تيشيرت مخطط"], ["Black and white, straight cut", "أسود وأبيض بقصّة مستقيمة"], 12, "tops", ["Black and white stripes with a round neck and a straight cut. Goes with jeans and shorts.", "خطوط سوداء وبيضاء بياقة دائرية وقصّة مستقيمة. يناسب الجينز والشورت."], { sale: 9, ...fits(6, 9, 9, 5) }),
    mk(10, "ph-jeans", ["Blue jeans", "جينز أزرق"], ["Light, mid and dark wash", "فاتح ومتوسط وداكن"], 25, "bottoms", ["Sturdy denim with a straight leg. Tell us the shade you want in the order note.", "دنيم متين بساق مستقيمة. اكتب لنا الدرجة التي تريدها في ملاحظة الطلب."], sizes(["30", "32", "34", "36"], [4, 7, 7, 3])),
    mk(11, "ph-kid-hoodie", ["Kids' zip hoodie", "هودي أطفال بسحّاب"], ["Blue and grey, two pockets", "أزرق ورمادي بجيبين"], 18, "jackets", ["A soft hoodie in blue and grey with a full zip and two deep pockets.", "هودي ناعم بالأزرق والرمادي، بسحّاب كامل وجيبين عميقين."], { ...isNew, ...kidFits(4, 6, 6, 4) }),
    mk(12, "ph-loafer-black", ["Black leather loafers", "لوفر جلد أسود"], ["Matte leather, low heel", "جلد غير لامع وكعب منخفض"], 45, "shoes", ["Matte black leather on a thin stitched sole. Neat enough for work, easy enough for every day.", "جلد أسود غير لامع على نعل رفيع مخيط. مرتب للعمل ومريح لكل يوم."], shoeFits(3, 4, 5, 2)),
    mk(13, "ph-socks", ["Cat socks", "جوارب القطة"], ["Grey stripes, soft cotton", "خطوط رمادية وقطن ناعم"], 3, "accessories", ["Striped socks with a small cat on each one. Soft cotton with a stretchy top.", "جوارب مخططة على كل واحدة منها قطة صغيرة. قطن ناعم بحافة مرنة."]),
    mk(14, "ph-kid-trousers", ["Kids' loose trousers", "بنطلون أطفال واسع"], ["Black, with a cord", "أسود برباط"], 11, "kids", ["Loose, soft trousers with a cord at the waist, two pockets and snug cuffs.", "بنطلون واسع وناعم برباط عند الخصر وجيبين وأطراف مشدودة."], { sale: 9, ...kidFits(5, 6, 5, 4) }),
    mk(15, "ph-playsuit", ["Baby bow tie playsuit", "أفرول بيبي بربطة عنق"], ["One piece, snaps at the legs", "قطعة واحدة بكبسات"], 15, "kids", ["A one-piece with a printed jacket and red bow tie, for visits and photos. Snaps at the legs for quick changes.", "قطعة واحدة عليها رسمة جاكيت وربطة عنق حمراء للزيارات والصور. كبسات عند الساقين لتغيير سريع."], sizes(["3-6", "6-9", "9-12", "12-18"], [4, 5, 5, 3])),
  ];
}
