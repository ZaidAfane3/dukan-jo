import type { Lang } from "../content";
import type { Bi, HeroBg, SectionConfig, StorefrontConfig, Tile } from "./config";
import { defaultConfig } from "./config";
import { atyabLink } from "./atyabPages";
import { categoryLink } from "./categoryLinks";
import type { StoreProduct } from "./useStoreData";

/* "Atyab" (أطياب, fine scents): a perfume, oud and incense store on a white page with a deep green header. A cover
   the height of the screen, a green moving line, round categories, white product cards three wide by four high, a mosaic of
   pictures with two plain color tiles, dark photo bands, pictures on half the width beside a sliding row, and a pale footer.
   Its look follows a perfume store of the Salla themes, in its light version (stores are always light: lightPage.ts); the words, pictures, names and code are ours.
   Everything of this theme is in this file, atyabPages.ts and public/demo/atyab: a fix for it never touches the designer,
   the default design or another theme.

   Its places (cover, banners, tiles, categories) and the burners are real photos, free for any use; the perfume bottles are
   made by AI, so none shows a real brand (public/demo/atyab/SOURCES.md). A row of products is all photos or all AI pictures. A
   merchant gets the pictures with no goods in them (flowers, resin, amber, smoke); with `samples` the bottles, burners,
   reviews and words of a made-up perfume store are filled in (previews). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/* the theme's own colours: saved in the store's design, which can't read CSS variables */
export const ATYAB_GREEN = "#00582c";
export const ATYAB_INK = "#231f1e";
const RED = "#f55157";
const COAL = "#0e0f0f";
const MIST = "#f8fafc";
const WHITE = "#ffffff";

/** The categories of the made-up store, in both languages, each with its small line */
const KINDS = {
  men: ["For him", "عطور رجالية", "Wood and spice", "خشب وتوابل"],
  women: ["For her", "عطور نسائية", "Flowers and musk", "زهور ومسك"],
  oud: ["Oud", "عود", "Slow, quiet smoke", "دخان هادئ وبطيء"],
  bakhoor: ["Bakhoor", "بخور", "For the evening", "لسهرة البيت"],
  oils: ["Perfume oils", "زيوت عطرية", "A drop is enough", "قطرة تكفي"],
  burners: ["Burners", "مباخر", "Glazed, with a lid", "خزف بغطاء"],
  home: ["Home scents", "عطور المنزل", "For every room", "لكل غرفة"],
  gifts: ["Gifts", "هدايا", "Wrapped and ready", "مغلّفة وجاهزة"],
} as const;
export type AtyabKind = keyof typeof KINDS;

export function atyabConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  /* a category of the made-up store, by its name in the page's language; his own store: all the products */
  const kind = (k: AtyabKind) => (S ? categoryLink(L(KINDS[k][0], KINDS[k][1])) : "products");
  const photo = (f: string) => `/demo/atyab/${f}.jpg`;
  const SHOP = bi("Shop now", "تسوّق الآن");

  c.theme = { ...c.theme, primary: ATYAB_GREEN, background: WHITE, text: ATYAB_INK, titleColor: "", radius: "md", font: "vazir", headingFont: "vazir", accent: ATYAB_GREEN, titleStyle: "bold", titleAlign: "center", hairlines: false, spacing: "normal", buttonShape: "slight", buttonColor: ATYAB_GREEN, saleColor: RED, sectionTitleSize: 36, fx: ["buyPair", "zoom", "corners6", "squareForms", "phoneMenu", "flush", "plainOffers", "bareIcons", "barAdd", "ownInk", "evenWords", "photoApart", "barBrand", "lightNames", "atyab", "cartPick", "cartCards"] };
  c.texture = { pattern: "none", watermark: NONE };
  /* see-through over the cover, then a solid green bar that stays */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: true, background: ATYAB_GREEN, text: WHITE };
  c.nav = {
    style: "links",
    place: "start",
    searchLook: "icon",
    suggest: true,
    links: [
      { ...bi("Home", "الرئيسية"), to: "hero" },
      { ...bi("Perfumes", "العطور"), to: "products", menu: { kind: "categories", pictures: true, counts: false } },
      ...(S ? [{ ...bi("Perfume oils", "الزيوت العطرية"), to: kind("oils") }, { ...bi("Home scents", "عطور المنزل"), to: kind("home") }] : []),
      { ...bi("Offers", "العروض"), to: "offers" },
      ...(S ? [] : [{ ...bi("Contact", "تواصل معنا"), to: "footer" }]),
    ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameColor: WHITE, nameSize: 30 };
  c.announcement = { ...c.announcement, show: false };
  /* a white picture three by four, a round heart, the name in light letters, a grey line, the price; the green button comes
     over the picture under the mouse */
  c.cards = { ...c.cards, style: "flat", image: "portrait", info: "stack", add: "hover", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: true, showAdd: true, showNotes: false, showShort: true, showBrand: false, showColours: false, hoverImage: true, openPage: true, priceColor: "" };
  /* a page of its own, with the summary beside the products */
  // the menu links already hold every category: the phone menu lists them once
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true, few: 5 };
  c.categoryPage = { titleSize: 20, titleAlign: "start", rows: "start" };

  c.footer = { ...c.footer, style: "full", background: MIST, text: ATYAB_INK, showLogo: true, showLinks: true, showContact: true, showSocial: true, backToTop: true, showPays: true, ...(S ? { showLanguage: true } : {}) };
  c.footer.about = S ? bi("Perfume, oud and bakhoor, in small batches.", "عطور وعود وبخور، بكميات صغيرة.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `atyab-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "atyab-store",
      kind: "custom",
      visible: true,
      title: bi("The store", "المتجر"),
      links: [link("about", bi("About us", "من نحن"), atyabLink("about")), link("contact", bi("Contact us", "تواصل معنا"), atyabLink("contact")), link("gifts", bi("Gift service", "خدمة الهدايا"), atyabLink("gifts")), link("notes", bi("Scent guide", "دليل الروائح"), atyabLink("notes"))],
    },
    {
      id: "atyab-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "مساعدة"),
      links: [link("faq", bi("Questions", "الأسئلة الشائعة"), atyabLink("faq")), link("delivery", bi("Delivery", "التوصيل"), atyabLink("delivery")), link("returns", bi("Exchanges and returns", "الاستبدال والإرجاع"), atyabLink("returns")), link("burn", bi("How to burn bakhoor", "كيف تبخّر"), atyabLink("burn"))],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  const pic = (f: string, words: Partial<HeroBg> = {}): HeroBg => ({ kind: "image", color: "", image: photo(f), pos: { x: 0, y: 0, zoom: 1 }, ...words });
  const cover = (id: string, height: number, full: boolean, at: "center" | "middle", backgrounds: HeroBg[], title: Bi, subtitle: Bi, more: { button?: Bi; link?: string; outline?: Bi; size?: number } = {}): SectionConfig => ({
    id,
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: full,
      height: "normal",
      box: { height },
      textPos: at,
      orbs: false,
      title,
      subtitle,
      button: more.button ?? NONE,
      link: more.link ?? "products",
      /* the banners' buttons are white outlines: the cover's second button draws one */
      button2: more.outline ?? NONE,
      link2: more.link ?? "products",
      sizes: { title: more.size ?? 48, subtitle: 20 },
      backgrounds,
      autoplay: backgrounds.length > 1,
      seconds: 6,
      showCards: false,
    },
  });

  /* 1. the cover: the height of a computer's screen, words at the start side */
  const hero = cover(
    "hero",
    900,
    true,
    "center",
    [
      pic("cover-smoke"),
      S
        ? pic("cover-night", { title: bi("Cedar, oud\nand a quiet night", "أرز وعود\nوليلة هادئة"), subtitle: bi("Our deepest perfumes, for the colder months.", "أعمق عطورنا، لأيام البرد.") })
        : pic("cover-night", { title: bi("Scents for\nevery evening", "رائحة\nلكل مساء"), subtitle: bi("Find the one that feels like you.", "اختر الرائحة التي تشبهك.") }),
    ],
    S ? bi("A scent that\nstays with you", "عطر يبقى معك\nأينما ذهبت") : bi("Welcome to\na world of scent", "أهلًا بك\nفي عالم العطور"),
    S ? bi("Perfumes for him and for her, oud and bakhoor, blended in small batches.", "عطور رجالية ونسائية وعود وبخور، نمزجها بكميات صغيرة.") : bi("Look around at your own pace, and ask us anything before you buy.", "تصفّح على مهلك، واسألنا عن أي شيء قبل أن تشتري."),
  );

  /* 2. the moving line on green */
  const ribbon: SectionConfig = {
    id: "ribbon",
    type: "ribbon",
    visible: true,
    settings: {
      items: S ? [bi("Offers on chosen perfumes", "عروض على عطور مختارة"), bi("A sample with every order", "عيّنة مع كل طلب"), bi("Free gift wrapping", "تغليف الهدايا مجانًا")] : [bi("New arrivals", "وصل حديثًا"), bi("Best sellers", "الأكثر مبيعًا"), bi("Offers", "العروض")],
      background: ATYAB_GREEN,
      color: WHITE,
      motion: "move",
      speed: "normal",
      size: 16,
    },
  };

  /* 3. eight round categories. His own are in the menu; this row waits for his pictures (only the designer shows its place) */
  const KIND_PIC: Record<AtyabKind, string> = { men: "c-men", women: "c-women", oud: "c-oud", bakhoor: "c-bakhoor", oils: "c-oils", burners: "c-burners", home: "c-home", gifts: "c-gifts" };
  const categories: SectionConfig = {
    id: "categories",
    type: "tiles",
    visible: true,
    settings: { auto: true, title: NONE, columns: 8, style: "circles", items: S ? (Object.keys(KINDS) as AtyabKind[]).map((k) => ({ image: photo(KIND_PIC[k]), label: bi(KINDS[k][0], KINDS[k][1]), text: bi(KINDS[k][2], KINDS[k][3]), link: kind(k) })) : [] },
  };

  /* 4. a wide banner */
  const banner = cover("banner", 417, false, "center", [pic("banner-peony")], S ? bi("Up to 25% off", "خصم حتى 25%") : bi("New in the store", "جديد المتجر"), S ? bi("On chosen perfumes, while they last.", "على عطور مختارة، حتى نفاد الكمية.") : bi("Take a look at our latest products.", "ألقِ نظرة على أحدث منتجاتنا."), { link: S ? "offers" : "products", outline: S ? bi("See the offers", "شاهد العروض") : SHOP, size: 48 });

  const row = (id: string, title: Bi, ids: number[], to: string): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, productIds: S ? ids : [], ...(S ? {} : { source: "pinned" as const }), count: 8, columns: 4, phoneColumns: 2, arrange: "slide", link: to } });

  /* 5. four perfumes */
  const nature = row("nature", S ? bi("Scents from nature", "عطور من الطبيعة") : bi("Picked for you", "مختارة لك"), [-1, -2, -3, -5], "products");

  /* 6. the mosaic: five columns of pictures, a small line on each, and two short tiles of one color (the CSS of "atyab") */
  const tile = (f: string, label: Bi, text: Bi, to: string, big = false): Tile => ({ image: photo(f), label, text, link: to, ...(big ? { big } : {}) });
  const mosaic: SectionConfig = {
    id: "mosaic",
    type: "tiles",
    visible: true,
    settings: {
      title: NONE,
      columns: 4,
      style: "classic",
      nameLook: "shade",
      items: S
        ? [
            tile("t-amber", bi("Amber", "العنبر"), bi("Warm and slow", "دافئ وهادئ"), kind("men")),
            tile("c-women", bi("For her", "لها"), bi("Petals and musk", "بتلات ومسك"), kind("women")),
            tile("green", bi("Offers", "العروض"), bi("On chosen perfumes", "على عطور مختارة"), "offers"),
            tile("t-rose", bi("Rose", "الورد"), bi("Picked at dawn", "يُقطف عند الفجر"), kind("women")),
            tile("t-citrus", bi("Citrus", "الحمضيات"), bi("Orange, lemon, grapefruit", "برتقال وليمون وغريب فروت"), kind("women")),
            tile("c-burners", bi("Burners", "المباخر"), bi("Glazed, with a lid", "خزف بغطاء"), kind("burners")),
            tile("t-lavender", bi("Lavender", "الخزامى"), bi("For open windows", "لنوافذ مفتوحة"), kind("home")),
            tile("mint", bi("Gifts", "الهدايا"), bi("Wrapped, with your card", "مغلّفة ومعها بطاقتك"), kind("gifts")),
            tile("c-oud", bi("Oud", "العود"), bi("Slow smoke, dark wood", "دخان بطيء وخشب داكن"), kind("oud")),
            tile("c-oils", bi("Oils", "الزيوت"), bi("A drop is enough", "قطرة تكفي"), kind("oils")),
          ]
        : [
            tile("t-rose", bi("New arrivals", "وصل حديثًا"), NONE, "products", true),
            tile("green", bi("Offers", "العروض"), NONE, "offers"),
            tile("t-amber", bi("Best sellers", "الأكثر مبيعًا"), NONE, "products"),
            tile("t-citrus", bi("Everyday scents", "عطور كل يوم"), NONE, "products"),
            tile("mint", bi("Gifts", "الهدايا"), NONE, "products"),
          ],
    },
  };

  /* 7. what is on sale now */
  const offers: SectionConfig = { id: "offers", type: "discounts", visible: true, settings: { title: bi("Offers", "العروض"), count: 8, columns: 4, phoneColumns: 2, arrange: "slide" } };

  /* 8. a dark photo band, then four pictures on the same dark */
  const band = cover("band", 700, true, "middle", [pic("band-frankincense")], S ? bi("An old craft,\nstill by hand", "حرفة قديمة\nما زالت باليد") : bi("Chosen with\npatience", "نختارها\nبصبر"), S ? bi("We still sort the resin, grind it and wait, the way it was always done.", "ما زلنا ننتقي اللبان ونطحنه وننتظر، كما كان يُصنع دائمًا.") : bi("One scent at a time, until each one is right.", "رائحة بعد رائحة، حتى نرضى عن كل واحدة."), { outline: S ? bi("Read our story", "اقرأ حكايتنا") : SHOP, link: S ? atyabLink("about") : "products" });
  const bandCards: SectionConfig = {
    id: "band-cards",
    type: "tiles",
    visible: true,
    bg: COAL,
    settings: {
      title: NONE,
      columns: 4,
      style: "classic",
      nameLook: "shade",
      items: S
        ? [tile("t-frankincense", bi("Frankincense", "اللبان"), bi("Sorted by hand", "ننتقيه باليد"), kind("bakhoor")), tile("t-incense", bi("Incense", "البخور"), bi("One stick, slow smoke", "عود واحد ودخان بطيء"), kind("bakhoor")), tile("t-orange", bi("Dried orange", "البرتقال المجفف"), bi("Sweet, with a dry end", "حلو ونهايته جافة"), kind("women")), tile("t-petals", bi("Rose petals", "بتلات الورد"), bi("Dried, then soaked", "تُجفف ثم تُنقع"), kind("women"))]
        : [],
    },
  };

  /* 9. words beside a picture */
  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("One rose, from morning to night", "وردة واحدة من الصباح إلى المساء") : bi("Let us help you choose", "دعنا نساعدك في الاختيار"),
      body: S ? bi("It opens fresh, turns soft by noon and leaves a warm trace in the evening. We kept the blend simple so you notice each part.", "تبدأ منعشة، وتهدأ عند الظهر، وتترك أثرًا دافئًا في المساء. أبقينا المزيج بسيطًا لتلاحظ كل جزء منه.") : bi("We care about what we sell, and about the people who wear it. Write to us and we will help you choose your scent.", "نهتم بما نبيعه وبمن يضعه. اكتب لنا ونساعدك في اختيار رائحتك."),
      align: "start",
      tint: false,
      image: photo(S ? "beside-rose" : "t-petals"),
      imageSide: "start",
      button: SHOP,
      link: kind("women"),
      sizes: { title: 52, body: 18 },
    },
  };

  /* 10, 13. pictures across the page with a title in the middle */
  const soft = cover("soft", 528, true, "middle", [pic("soft-hydrangea")], S ? bi("Perfumes for her,\nmade of petals", "عطور نسائية\nمن بتلات الزهور") : bi("A gift they\nwill remember", "هدية\nتبقى في الذاكرة"), NONE, { outline: SHOP, link: kind("women") });
  const smoke = cover("smoke", 528, true, "middle", [pic("smoke-sticks")], bi("The evening smells\nof incense", "المساء\nبرائحة البخور"), NONE, { outline: SHOP, link: kind("bakhoor") });

  /* 11. the thin one */
  const strip = cover("strip", 192, false, "center", [pic("strip-sand")], bi("Warm as sand", "دافئ كالرمل"), NONE, { link: "products", size: 34 });

  /* 12. everything */
  const products: SectionConfig = { id: "products", type: "products", visible: true, settings: { title: S ? bi("Latest products", "أحدث المنتجات") : bi("Our products", "منتجاتنا"), columns: 4, phoneColumns: 2, arrange: "rows", showFilters: false, limit: 8 } };

  /* 14 to 16. a dark picture on half the width, products sliding beside it; the picture changes sides */
  const half = (id: string, f: string, side: "start" | "end", title: Bi, text: Bi, ids: number[], to: string): SectionConfig => ({ id, type: "collection", visible: true, settings: { title: NONE, productIds: S ? ids : [], ...(S ? {} : { source: "pinned" as const }), count: 6, columns: 2, phoneColumns: 2, arrange: "slide", photo: photo(f), photoSide: side, photoTitle: title, photoText: text, photoButton: SHOP, photoLink: to } });
  const night = half("night", S ? "half-amber" : "t-incense", "end", S ? bi("A touch of the night", "لمسة من الليل") : bi("Picked for you", "مختارة لك"), S ? bi("A little amber on the coal, and the house goes quiet. Pick the burner for it.", "قليل من العنبر على الجمر ويهدأ البيت. اختر له مبخرته.") : bi("What we like most right now.", "أكثر ما نحبه هذه الأيام."), [-12, -14, -17, -18], kind("men"));
  const oils = half("oils", "half-eucalyptus", "start", bi("Oils that last the day", "زيوت تدوم طوال اليوم"), bi("On the wrist and behind the ear. No alcohol.", "على المعصم وخلف الأذن. بلا كحول."), [-7, -8, -9, -15], kind("oils"));
  const gifts = half("gifts", "half-gift", "end", bi("A gift for someone close", "هدية لمن تحب"), bi("We wrap it, write your card and deliver it to the door.", "نغلّفها ونكتب بطاقتك ونوصلها إلى الباب."), [-13, -16, -10, -3], kind("gifts"));

  /* 17. the store's reasons */
  const why: SectionConfig = {
    id: "why",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("Here you will find your scent", "هنا تجد عطرك المفضّل") : bi("Why shop with us", "لماذا تتسوّق معنا"),
      body: S ? bi("Tell us what you like and what you don't. We suggest three, and send samples first.", "أخبرنا بما تحب وما لا تحب. نقترح عليك ثلاثة، ونرسل العيّنات أولًا.") : bi("Clear prices, careful packing, and a reply when you write to us.", "أسعار واضحة وتغليف بعناية ورد حين تكتب لنا."),
      align: "start",
      tint: false,
      image: photo(S ? "half-candle" : "t-orange"),
      imageSide: "start",
      sizes: { title: 44, body: 16 },
    },
  };
  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    settings: {
      align: "start",
      border: "none",
      cardBg: WHITE,
      items: [
        { icon: "shield", title: S ? bi("Original, always", "أصلي دائمًا") : bi("Secure payment", "دفع آمن"), desc: S ? bi("Batch number on every bottle", "رقم الدفعة على كل زجاجة") : bi("Choose what suits you", "اختر ما يناسبك") },
        { icon: "truck", title: S ? bi("Fast delivery", "توصيل سريع") : bi("Delivery", "التوصيل"), desc: S ? bi("Next day in Amman", "في اليوم التالي في عمّان") : bi("To your door", "حتى باب بيتك") },
        { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: S ? bi("We help you choose", "نساعدك في الاختيار") : bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
      ],
    },
  };

  /* 19. a second cover near the end */
  const fresh = cover("fresh", 800, true, "middle", [pic("fresh-lavender")], S ? bi("Fresh, from field\nto bottle", "انتعاش من الحقل\nإلى الزجاجة") : bi("Something fresh\nfor the day", "انتعاش ليومك"), S ? bi("Our lightest home scents, for open windows and long mornings.", "أخفّ عطور المنزل، لنوافذ مفتوحة وصباحات طويلة.") : bi("A few of the ones we love.", "بعض مما نحب."), { outline: SHOP, link: kind("home") });

  /* 20. made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    settings: S
      ? {
          title: bi("What customers say", "ماذا يقول العملاء"),
          source: "typed",
          look: "quote",
          items: [
            { name: L("Rania K., Amman", "رانيا ك.، عمّان"), text: L("I asked for something that isn't sweet. They sent three samples and the second one was mine.", "طلبت عطرًا غير حلو، فأرسلوا لي ثلاث عيّنات وكانت الثانية عطري."), stars: 5 },
            { name: L("Sami H., Irbid", "سامي ح.، إربد"), text: L("The oud is honest: what they describe is what you smell. Good weight too.", "العود كما وصفوه تمامًا، والوزن مضبوط."), stars: 5 },
            { name: L("Dina M., Salt", "دينا م.، السلط"), text: L("The gift box arrived neat, with the card written by hand.", "وصلت علبة الهدية مرتّبة والبطاقة مكتوبة بخط اليد."), stars: 5 },
          ],
        }
      : { title: bi("What customers say", "ماذا يقول العملاء"), source: "ratings", look: "quote", items: [] },
  };

  c.sections = S
    ? [hero, ribbon, categories, banner, nature, mosaic, offers, band, bandCards, story, soft, strip, products, smoke, night, oils, gifts, why, perks, fresh, reviews]
    : [hero, ribbon, categories, banner, products, mosaic, offers, band, story, soft, night, why, perks, fresh, reviews];
  return c;
}

/** The made-up scents an Atyab preview is shown with (pictures in public/demo/atyab). No brand is named. The five burners
    are photos, the rest are made by AI, and every picked row holds only one of the two. */
export function atyabProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const pic = (f: string) => `/demo/atyab/${f}.jpg`;
  /* one picture each; a burner has a closer second one (shown while the mouse is over its card) */
  const mk = (n: number, photo: string, name: [string, string], notes: [string, string], price: number, kind: AtyabKind, description: [string, string], extra: Partial<StoreProduct> = {}, second = photo.startsWith("burner") ? `${photo}-2` : ""): StoreProduct => ({
    id: -n,
    name: L(...name),
    notes: L(...notes),
    description: L(...description),
    category: L(KINDS[kind][0], KINDS[kind][1]),
    price,
    sale: null,
    featured: n <= 4,
    quantity: 12,
    image: pic(photo),
    images: second ? [pic(photo), pic(second)] : [pic(photo)],
    hue: 0,
    ...extra,
  });
  const ml = (small: number, large: number) => ({ sizes: [{ name: L("50 ml", "50 مل"), quantity: small }, { name: L("100 ml", "100 مل"), quantity: large }], quantity: small + large });
  const TOP = L("Best seller", "الأكثر مبيعًا"), NEW = L("New", "جديد");
  return [
    mk(1, "cedar", ["Cedar Breeze", "نسيم الأرز"], ["Cedar, sage, light musk", "أرز ومريمية ومسك خفيف"], 45, "men", ["A walk among trees after rain. Dry and green at first, then clean wood. Lasts about eight hours.", "مشوار بين الأشجار بعد المطر. جاف وأخضر في البداية ثم خشب نظيف. يدوم نحو ثماني ساعات."], { ...ml(7, 6), badge: TOP }),
    mk(2, "rose", ["Morning Rose", "وردة الصباح"], ["Rose, pear, white musk", "ورد وكمثرى ومسك أبيض"], 42, "women", ["Rose as it smells in the garden, not in the drawer. Soft enough for work.", "ورد كما تشمّه في الحديقة. هادئ ويناسب العمل."], { ...ml(8, 5) }),
    mk(3, "lilac", ["Lilac Evening", "مساء الليلك"], ["Lilac, iris, vanilla", "ليلك وسوسن وفانيلا"], 39, "women", ["Powdery flowers that warm up on the skin. Made for the hour after sunset.", "زهور ناعمة تدفأ على البشرة. لساعة ما بعد الغروب."], ml(6, 4)),
    mk(4, "night", ["Mountain Night", "ليل الجبل"], ["Oud, leather, black pepper", "عود وجلد وفلفل أسود"], 56, "men", ["Deep and quiet. One spray on the coat stays until morning.", "عميق وهادئ. رشّة واحدة على المعطف تبقى حتى الصباح."], { ...ml(5, 4), sale: 44 }),
    mk(5, "blossom", ["Orange Blossom", "زهر البرتقال"], ["Orange blossom, neroli, honey", "زهر برتقال ونيرولي وعسل"], 44, "women", ["A balcony in April. Bright, a little sweet, and easy to wear every day.", "شرفة في نيسان. منعش وفيه قليل من الحلاوة، ويناسب كل يوم."], ml(6, 6)),
    mk(6, "amber", ["Old Amber", "عنبر قديم"], ["Amber, tobacco, sandalwood", "عنبر وتبغ وصندل"], 52, "men", ["Warm and slow, with a dry end. For winter and long evenings.", "دافئ وبطيء ونهايته جافة. للشتاء والسهرات الطويلة."], { ...ml(4, 5), sale: 42 }),
    mk(7, "oudoil", ["Aged Oud Oil", "دهن عود معتّق"], ["3 ml, no alcohol", "3 مل، بلا كحول"], 65, "oils", ["Aged for two years in glass. Put a drop on the wrist and leave it, without rubbing.", "معتّق سنتين في الزجاج. ضع قطرة على المعصم واتركها دون فرك."], { quantity: 6, badge: TOP }),
    mk(8, "musk", ["White Musk Roll-on", "مسك أبيض رول"], ["10 ml, for the bag", "10 مل، للحقيبة"], 12, "oils", ["Clean and close to the skin, in a small bottle that closes tight.", "نظيف وقريب من البشرة، في زجاجة صغيرة تُغلق بإحكام."], { quantity: 30 }),
    mk(9, "oud", ["Oud Wood Chips", "كسر عود"], ["50 g, sorted by hand", "50 غ، منتقى باليد"], 90, "oud", ["Dark, heavy pieces with a sweet smoke. A small one is enough for a room.", "قطع داكنة ثقيلة ودخانها حلو. تكفي قطعة صغيرة لغرفة."], { quantity: 8 }),
    mk(10, "bakhoor", ["Evening Bakhoor", "بخور المساء"], ["Pressed discs, 40 g", "أقراص مضغوطة، 40 غ"], 16, "bakhoor", ["Oud, sugar and rose, pressed into discs. Each burns for about half an hour.", "عود وسكر وورد، مضغوطة في أقراص. يدوم كل قرص نحو نصف ساعة."], { quantity: 24, sale: 12 }),
    mk(11, "maamoul", ["Bakhoor Maamoul", "معمول بخور"], ["Soft balls in a jar, 60 g", "كرات طرية في مرطبان، 60 غ"], 18, "bakhoor", ["Soft bakhoor kneaded with amber and musk. Keep the jar closed so it stays moist.", "بخور طري معجون بالعنبر والمسك. أبقِ المرطبان مغلقًا ليبقى رطبًا."], { quantity: 15 }),
    mk(12, "burner-red", ["Red Glazed Burner", "مبخرة خزف حمراء"], ["Pierced lid, three feet", "غطاء مخرّم وثلاث أرجل"], 38, "burners", ["A round burner in deep red glaze. The smoke leaves through the lid; lift it to add a piece.", "مبخرة مستديرة بطلاء أحمر داكن. يخرج الدخان من الغطاء، وارفعه لتضيف قطعة."], { quantity: 9 }, "burner-red-open"),
    mk(13, "gift", ["The Green Box", "العلبة الخضراء"], ["A perfume, an oil and two samples", "عطر وزيت وعيّنتان"], 75, "gifts", ["Choose the perfume, and we fill the rest. The card is written by hand.", "اختر العطر ونحن نكمل الباقي. تُكتب البطاقة بخط اليد."], { quantity: 7, badge: NEW }),
    mk(14, "burner-white", ["White Footed Burner", "مبخرة بيضاء بأرجل"], ["Straight sides, dark lid", "جوانب مستقيمة وغطاء داكن"], 42, "burners", ["Plain white sides on small curled feet, under a dark lid cut like leaves.", "جوانب بيضاء سادة على أرجل صغيرة ملتفّة، وفوقها غطاء داكن مخرّم كأوراق الشجر."], { quantity: 6 }, "burner-white-open"),
    mk(15, "home", ["Fig House Oil", "زيت التين للمنزل"], ["30 ml, for a diffuser", "30 مل، للفوّاحة"], 14, "home", ["Green fig and a little wood. Five drops in water fill a room.", "تين أخضر وقليل من الخشب. تكفي خمس قطرات في الماء لغرفة."], { quantity: 20, sale: 11 }),
    mk(16, "vials", ["Five Samples", "خمس عيّنات"], ["2 ml each", "2 مل لكل عيّنة"], 9, "gifts", ["Try five of our perfumes at home before you choose a full bottle.", "جرّب خمسة من عطورنا في البيت قبل أن تختار زجاجة كاملة."], { quantity: 40 }),
    mk(17, "burner-peony", ["Peony Burner", "مبخرة الفاوانيا"], ["Cream glaze, carved flowers", "طلاء كريمي وزهور محفورة"], 46, "burners", ["Look closely: peonies are carved under the cream glaze, and again in the lid.", "انظر عن قرب: زهور الفاوانيا محفورة تحت الطلاء الكريمي، ومرة أخرى في الغطاء."], { quantity: 5 }, "burner-peony-open"),
    mk(18, "burner-olive", ["Olive Burner", "مبخرة زيتونية"], ["Olive glaze, lattice lid", "طلاء زيتوني وغطاء مشبّك"], 40, "burners", ["Heavy and steady, in a dark olive glaze that hides the ash.", "ثقيلة وثابتة، بطلاء زيتوني داكن لا يُظهر الرماد."], { quantity: 7 }),
    mk(19, "burner-ribbed", ["Ribbed White Burner", "مبخرة بيضاء مضلّعة"], ["Raised bands, open lid", "حلقات بارزة وغطاء مفتوح"], 44, "burners", ["Raised bands around a white body, with small flowers between them. The wide openings in the lid let the smoke out fast.", "حلقات بارزة حول جسم أبيض وبينها زهور صغيرة. فتحات الغطاء الواسعة تُخرج الدخان بسرعة."], { quantity: 4 }),
  ];
}
