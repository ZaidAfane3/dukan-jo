import type { Lang } from "../content";
import type { Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { haqibaLink, haqibaQuestions } from "./haqibaPages";
import type { StoreProduct } from "./useStoreData";

/* "Haqiba" (حقيبة, a bag): a bag store. A near-black header with the name in its middle, a pale grey page
   with the products standing straight on it, square shapes, light centred titles, product tabs, one big and two small
   category pictures, wide pictures of the craft and calm, wide spacing.
   Everything of this theme is in this file, haqibaPages.ts and public/demo/haqiba: a fix for it never touches the designer,
   the default design or another theme.

   Its pictures are photos; public/demo/haqiba/SOURCES.md names each one's author, page and licence. Only the ones marked CC0
   there come along to a merchant's store: the others are for the preview (a test holds this). With `samples` the products, the categories' pictures and
   the words of a made-up store are filled in, and its menu opens its sample pages (ThemeInfo opensPages). Without them the wide
   pictures come along for him to replace, no words name a product, and every link leads to a part of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/* a sold theme's own colours: the merchant can change each of them in the store designer */
export const HAQIBA_PAGE = "#efefef";
const BAR = "#242424";
const HEADER = "#1c1c1c";
const BUTTON = "#1c1e1d";
const INK = "#292929";
const SALE = "#b35d4c";
const WHITE = "#ffffff";

/** The categories of the sample store */
const KINDS = {
  back: bi("Backpacks", "حقائب ظهر"),
  hand: bi("Handbags", "حقائب يد"),
  shoulder: bi("Shoulder bags", "حقائب كتف"),
  clutch: bi("Clutches", "كلتش"),
};

export function haqibaConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/haqiba/${f}.jpg`;
  /* a link to one of the sample categories (the preview builds the sample again when its language changes) */
  const kind = (k: Bi) => `cat:${lang === "ar" ? k.ar : k.en}`;

  c.theme = { ...c.theme, primary: BUTTON, background: HAQIBA_PAGE, text: INK, titleColor: "", radius: "none", font: "tajawal", headingFont: "tajawal", accent: BUTTON, titleStyle: "bold", titleWeight: "regular", titleAlign: "center", hairlines: false, spacing: "normal", reveal: true, buttonShape: "square", buttonColor: BUTTON, saleColor: SALE, sectionTitleSize: 28, fx: ["buyStack", "addToast", "squareForms", "phoneMenu", "ownInk", "bareIcons", "lineTabs", "wideBanners", "lowBanner", "veilNames", "iconAdd", "evenWords", "haqiba", "noViewAll", "cartPick", "cartCards", "cartNoteFold"] };
  c.texture = { pattern: "none", watermark: NONE, area: "all", strength: "light", fade: false };
  /* The sample store is written in both languages, so it has the language button; on a merchant's store the button follows his
     own store language */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, background: HEADER, text: WHITE };
  c.nav = {
    style: "links",
    place: "start",
    links: S
      ? [
          { ...KINDS.back, to: kind(KINDS.back) },
          { ...KINDS.hand, to: kind(KINDS.hand) },
          { ...KINDS.shoulder, to: kind(KINDS.shoulder) },
          { ...KINDS.clutch, to: kind(KINDS.clutch) },
        ]
      : [
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Categories", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("About us", "من نحن"), to: "story" },
          { ...bi("Contact us", "تواصل معنا"), to: "footer" },
        ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameSize: 28 };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); a store without the offer does not show that line */
  c.announcement = {
    show: true,
    motion: "fade",
    seconds: 6,
    messages: [
      { text: S ? bi("The new collection is here", "وصلت التشكيلة الجديدة") : bi("Welcome to our store", "أهلًا بك في متجرنا"), link: "products", color: BAR, textColor: WHITE },
      { text: bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), link: "products", color: BAR, textColor: WHITE },
    ],
  };
  /* no box around a product: its picture stands on the page's own grey, with the name, a small line and the price under it,
     and a small white basket square on the picture under the mouse (iconAdd) */
  c.cards = { ...c.cards, style: "flat", image: "square", info: "center", add: "hover", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: true, showAdd: true, showNotes: false, showShort: true, hoverImage: true, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 28, titleAlign: "center" };
  c.footer = { ...c.footer, style: "full", background: "#fafafa", text: "#363636", showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true };
  c.footer.about = S ? bi("Backpacks, handbags, shoulder bags and clutches for every day.", "حقائب ظهر ويد وكتف وكلتش لكل يوم.") : NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "haqiba-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Important links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store "Important links" is his own pages' column */
      links: [
        { id: "haqiba-links-all", label: bi("All products", "كل المنتجات"), link: "products", visible: true },
        { id: "haqiba-links-about", label: bi("About us", "من نحن"), link: haqibaLink("about"), visible: true },
        { id: "haqiba-links-details", label: bi("Up close", "عن قرب"), link: haqibaLink("details"), visible: true },
        { id: "haqiba-links-care", label: bi("Bag care", "العناية بالحقيبة"), link: haqibaLink("care"), visible: true },
      ],
    },
    {
      id: "haqiba-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "مساعدة"),
      links: [
        { id: "haqiba-help-sizes", label: bi("Size guide", "دليل المقاسات"), link: haqibaLink("sizes"), visible: true },
        { id: "haqiba-help-delivery", label: bi("Delivery", "التوصيل"), link: haqibaLink("delivery"), visible: true },
        { id: "haqiba-help-returns", label: bi("Returns", "الإرجاع"), link: haqibaLink("returns"), visible: true },
        { id: "haqiba-help-faq", label: bi("Questions", "الأسئلة الشائعة"), link: haqibaLink("faq"), visible: true },
        { id: "haqiba-help-contact", label: bi("Contact us", "تواصل معنا"), link: haqibaLink("contact"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  const shop = bi("Shop now", "تسوّق الآن");
  type Words = { eyebrow: Bi; title: Bi; subtitle?: Bi; button: Bi; link: string };
  /* a cover nearly as tall as the screen: its words in the middle, or at the side */
  const cover = (id: string, pictures: string[], w: Words, at: "middle" | "center"): SectionConfig => ({
    id,
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      box: { height: 860 },
      textPos: at,
      orbs: false,
      eyebrow: w.eyebrow,
      title: w.title,
      subtitle: w.subtitle ?? NONE,
      button: w.button,
      link: w.link,
      backgrounds: pictures.map((f) => ({ kind: "image" as const, color: "", image: photo(f), pos: { x: 0, y: 0, zoom: 1 } })),
      autoplay: pictures.length > 1,
      seconds: 6,
      showCards: false,
      colors: { title: "#fcfcfc", subtitle: "#fcfcfc", eyebrow: "#fcfcfc", button: WHITE },
      sizes: { title: 28, subtitle: 15, eyebrow: 16, button: 15 },
    },
  });
  /* a picture from edge to edge with a small line, a title and a dark button low in its middle (wideBanners, lowBanner) */
  const band = (id: string, picture: string, w: Words): SectionConfig => ({
    id,
    type: "banners",
    visible: true,
    settings: { height: "tall", items: [{ image: photo(picture), eyebrow: w.eyebrow, title: w.title, text: NONE, button: w.button, link: w.link, variant: "photo", panel: "none", position: "center", titleColor: "#fcfcfc", eyebrowColor: "#fcfcfc", titleSize: 28, eyebrowSize: 16 }] },
  });

  /* ---- the cover ---- */
  const hero = cover("hero", [S ? "cover-look" : "cover"], S ? { eyebrow: bi("Made for every day", "صُنعت لكل يوم"), title: bi("The new collection", "التشكيلة الجديدة"), button: shop, link: "products" } : { eyebrow: bi("Welcome", "أهلًا بك"), title: bi("Discover what is new", "اكتشف الجديد"), button: shop, link: "products" }, "middle");

  /* ---- the products, in rows of four; in the sample one row, with tabs ---- */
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
      limit: S ? 4 : 8,
      ...(S
        ? {
            tabName: bi("New in", "أحدث المنتجات"),
            tabs: [{ key: "haqiba-t1", label: bi("Our picks", "منتجات مميزة"), source: "picked" as const, productIds: [-5, -6, -2, -3] }],
          }
        : {}),
    },
  };

  const start = band("start", S ? "band-soft" : "cloth-linen", S ? { eyebrow: bi("Bags that keep up with your day", "حقائب ترافقك طوال يومك"), title: bi("It starts here", "البداية من هنا"), button: shop, link: kind(KINDS.shoulder) } : { eyebrow: bi("Take your time", "خذ وقتك"), title: bi("Something for everyone", "لكل ذوق ما يناسبه"), button: shop, link: "products" });

  /* ---- one big and two small categories (on his store the block waits for his own) ---- */
  const tile = (f: string, k: Bi, big = false) => ({ image: photo(f), label: k, link: kind(k), ...(big ? { big: true } : {}) });
  const kinds: SectionConfig = { id: "kinds", type: "tiles", visible: true, settings: { auto: true, title: NONE, columns: 3, style: "classic", items: S ? [tile("kind-back", KINDS.back, true), tile("kind-hand", KINDS.hand), tile("kind-clutch", KINDS.clutch)] : [] } };

  /* ---- a sliding row (one: a shop of six bags does not need three) ---- */
  const row = (id: string, title: Bi, ids: number[]): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, productIds: ids, count: ids.length, columns: 4, phoneColumns: 2, arrange: "slide" } });
  const best = row("best", bi("Best sellers", "الأكثر مبيعًا"), [-2, -6, -4, -1]);
  /* on his store: the products he pinned (none pinned: the row is not shown) */
  const picks: SectionConfig = { id: "picks", type: "featured", visible: true, settings: { title: bi("Our picks", "اختياراتنا"), count: 8, source: "pinned", columns: 4, phoneColumns: 2, arrange: "slide" } };

  /* ---- the craft ---- */
  const craft = band("craft", S ? "detail" : "cloth-taupe", S ? { eyebrow: bi("Seams, buckles and straps", "خياطة وأبازيم وأحزمة"), title: bi("Look closer", "انظر عن قرب"), button: bi("See the details", "شاهد التفاصيل"), link: haqibaLink("details") } : { eyebrow: bi("Every detail counts", "كل تفصيل يهم"), title: bi("Made to be used", "صُنعت لتُستعمل"), button: shop, link: "products" });
  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("A bag for every day", "حقيبة لكل يوم") : bi("Chosen with care", "مختارة بعناية"),
      body: S ? bi("Backpacks, handbags, shoulder bags and clutches. A small choice, so each one is easy to compare: its shape, its strap and its fittings.", "حقائب ظهر ويد وكتف وكلتش. تشكيلة صغيرة تسهّل المقارنة بينها: الشكل والحزام والتفاصيل المعدنية.") : bi("Have a question about a product? Write to us and we will help you choose.", "لديك سؤال عن منتج؟ اكتب لنا ونساعدك على الاختيار."),
      align: "start",
      tint: false,
      image: photo(S ? "tote-blue" : "story"),
      imageSide: "start",
      button: S ? bi("Read more", "اكتشف المزيد") : bi("See the products", "شاهد المنتجات"),
      link: S ? haqibaLink("about") : "products",
      sizes: { title: 28, body: 15, button: 15 },
    },
  };
  /* ---- a dark picture with a white card low in its middle ---- */
  const card: SectionConfig = {
    id: "card",
    type: "banners",
    visible: true,
    settings: {
      height: "tall",
      items: [
        {
          image: photo("cloth-dark"),
          title: S ? bi("Quality in every detail", "الجودة في كل تفصيلة") : bi("Here to help", "يسعدنا أن نساعدك"),
          text: S ? bi("See how to clean your bag and keep its shape.", "تعرّف كيف تنظف حقيبتك وتحافظ على شكلها.") : bi("Ask us anything before you order.", "اسألنا عما تريد قبل أن تطلب."),
          button: S ? bi("More", "المزيد") : bi("Contact us", "تواصل معنا"),
          link: S ? haqibaLink("care") : "footer",
          variant: "photo",
          panel: "light",
          panelColor: WHITE,
          position: "center",
          titleSize: 20,
          textSize: 15,
          titleColor: INK,
          textColor: INK,
        },
      ],
    },
  };
  /* ---- a wide picture with its words at the side (a cover: a banner's words sit in a corner or the middle) ---- */
  const offer = cover("offer", [lang === "ar" ? "side-satchel-ar" : "side-satchel"], { eyebrow: bi("For the road", "رفيقة الطريق"), title: bi("Out all day", "خارج البيت طوال اليوم"), subtitle: bi("Bags to carry in the hand, on the shoulder or on the back.", "حقائب تحملها باليد أو على الكتف أو على الظهر."), button: shop, link: "products" }, "center");

  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    titleLook: { sub: bi("Find the piece that suits you", "اختر القطعة التي تناسبك") },
    settings: { title: bi("Everything we offer", "اكتشف كل ما نقدمه"), columns: 4, style: "classic", items: [tile("type-shoulder", KINDS.shoulder), tile("type-back", KINDS.back), tile("type-clutch", KINDS.clutch), tile("type-hand", KINDS.hand)] },
  };
  /* ---- three collections, each a framed picture on its own blurred one ---- */
  const set = (f: string, title: Bi, text: Bi, k: Bi) => ({ key: `haqiba-${f}`, image: photo(f), title, text, button: shop, link: kind(k) });
  const sets: SectionConfig = {
    id: "sets",
    type: "slides",
    visible: true,
    settings: { autoplay: true, seconds: 6, ratio: "standard", slides: [set("set-evening", bi("For the evening", "للمساء"), bi("Small bags for the shoulder", "حقائب صغيرة على الكتف"), KINDS.shoulder), set("set-city", bi("For the city", "للمدينة"), bi("Both hands free", "ويداك حرتان"), KINDS.back), set("set-light", bi("For light days", "للأيام الخفيفة"), bi("In the hand, or on its strap", "في اليد أو بحزامها"), KINDS.clutch)] },
  };
  /* ---- the promises: thin icons straight on the page ---- */
  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    settings: {
      align: "center",
      cardBg: HAQIBA_PAGE,
      border: "none",
      items: [
        { icon: S ? "returns" : "truck", title: S ? bi("Easy returns", "إرجاع سهل") : bi("To your door", "حتى باب بيتك"), desc: S ? bi("Within 14 days", "خلال ١٤ يومًا") : bi("We pack every order with care", "نجهّز كل طلب بعناية") },
        { icon: S ? "gift" : "clock", title: S ? bi("Gift wrapping", "تغليف هدايا") : bi("Easy to order", "طلب سهل"), desc: S ? bi("In a cloth bag and a firm box", "في كيس قماشي وعلبة متينة") : bi("In a few steps", "بخطوات قليلة") },
        { icon: "shield", title: bi("Secure payment", "دفع آمن"), desc: bi("Choose the way that suits you", "اختر الطريقة التي تناسبك") },
        { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
      ],
    },
  };
  const faq: SectionConfig = { id: "faq", type: "faq", visible: true, settings: { title: bi("Common questions", "الأسئلة الشائعة"), firstOpen: false, items: haqibaQuestions.slice(0, 4) } };

  const latest = row("latest", bi("New in", "أحدث المنتجات"), [-5, -3, -1, -6, -2]);

  c.sections = S ? [hero, products, start, kinds, latest, craft, story, card, best, offer, types, sets, perks, faq] : [hero, products, start, kinds, picks, craft, story, card, perks];
  return c;
}

/** The bags a Haqiba preview is shown with (photos in public/demo/haqiba): described by what each photo shows, priced as a shop would */
export function haqibaProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  const mk = (n: number, file: string, k: Bi, price: number, name: Bi, line: Bi, about: Bi, extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(name),
    category: L(k),
    price,
    sale: null,
    featured: true,
    quantity: 8,
    notes: L(line),
    description: L(about),
    image: `/demo/haqiba/${file}.jpg`,
    images: [`/demo/haqiba/${file}.jpg`],
    ...extra,
  });
  const K = KINDS;
  return [
    mk(1, "p-pack", K.back, 85, bi("Black backpack", "حقيبة ظهر سوداء"), bi("Both hands free", "ويداك حرتان"), bi("A grained black backpack with a zipped pocket in front and padded straps.", "حقيبة ظهر سوداء بسطح محبب، وجيب أمامي بسحاب وحزامان مبطنان.")),
    mk(2, "p-zip", K.back, 95, bi("Gold zip backpack", "حقيبة بسحاب ذهبي"), bi("A flap and gold-tone zips", "غطاء وسحابات ذهبية اللون"), bi("A black backpack with a wide flap, a gold-tone zip down each side and two cords with metal tips.", "حقيبة ظهر سوداء بغطاء عريض وسحاب ذهبي اللون على كل جانب وحبلين بطرفين معدنيين.")),
    mk(3, "p-black", K.hand, 110, bi("Black handbag", "حقيبة يد سوداء"), bi("Soft and roomy", "لينة وواسعة"), bi("Two round handles, soft sides and room for a whole day.", "مقبضان مستديران وجوانب لينة ومساحة تكفي ليوم كامل."), { sale: 89 }),
    mk(4, "p-wine", K.shoulder, 65, bi("Burgundy bag", "حقيبة كتف عنابية"), bi("With a dark square clasp", "بقفل مربع داكن"), bi("A small flap bag with a crackled surface and a strap in the same color.", "حقيبة صغيرة بغطاء وسطح بتشققات ناعمة وحزام باللون نفسه.")),
    mk(5, "p-tan", K.clutch, 48, bi("Tan clutch", "كلتش عسلي"), bi("With or without its strap", "بحزام أو بدونه"), bi("A slim envelope shape with a stitched flap. Carry it in the hand, or add the strap.", "شكل رفيع كالمغلف بغطاء مخيط. احمله بيدك أو أضف إليه الحزام.")),
    mk(6, "p-pink", K.shoulder, 55, bi("Pink bag", "حقيبة كتف وردية"), bi("With a chain and a tassel", "بسلسلة وشرّابة"), bi("A small bag with a rounded base, a wavy flap and a tassel on a gold-tone chain.", "حقيبة صغيرة بقاعدة مستديرة وغطاء متموج وشرّابة على سلسلة ذهبية اللون."), { quantity: 4 }),
  ];
}
