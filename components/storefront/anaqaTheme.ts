import type { Lang } from "../content";
import type { Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { anaqaLink } from "./anaqaPages";
import type { StoreProduct } from "./useStoreData";

/* "Anaqa" (أناقة, elegance): a general clothing store for women and men. White page, one deep purple for titles, buttons and
   bands, square pictures, pill buttons, everything on a card in the middle. On a computer the logo, the icons and the menu
   stand still in a white column at the start side (theme.fx sideMenu) while the page scrolls; a phone has a plain top bar.
   Everything of this theme is in this file, anaqaPages.ts and public/demo/anaqa: a fix for it never touches the designer,
   the default design or another theme.

   Its photos are listed in public/demo/anaqa/SOURCES.md. With `samples` the products, the category pictures and the words
   of a made-up clothing store are filled in, and its menu opens its sample pages (ThemeInfo opensPages). Without them no
   words name clothes, offers or numbers, every link leads to a part of the home page, and the pictures that come with it are
   only the ones free of any credit line. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

export const ANAQA_PURPLE = "#2f1a49";
const TEXT = "#231f1e";
const SALE = "#dc2626";
/** The two quiet bands of the page */
const BAND = "#f8f8f8";
const OFFER_BAND = "#fafafa";
/** The departments of the sample store */
const TYPES = { women: bi("Women", "ملابس نسائية"), men: bi("Men", "ملابس رجالية"), bags: bi("Bags", "حقائب"), hats: bi("Hats and scarves", "قبعات وأوشحة"), shoes: bi("Shoes", "أحذية") };

export function anaqaConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/anaqa/${f}.jpg`;
  /* a link to one of the sample departments (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;

  c.theme = { ...c.theme, primary: ANAQA_PURPLE, background: "#ffffff", text: TEXT, titleColor: ANAQA_PURPLE, radius: "none", font: "cairo", headingFont: "cairo", accent: ANAQA_PURPLE, titleStyle: "light", titleAlign: "center", hairlines: false, spacing: "airy", buttonShape: "round", titleWeight: "medium", sectionTitleSize: 30, buttonColor: ANAQA_PURPLE, saleColor: SALE, fx: ["anaqa", "buyStack", "addToast", "sideMenu", "phoneMenu", "pillAdd", "stripBadge", "midLabel", "plainOffers", "flush", "pillForms", "midTabs", "evenCards", "noViewAll", "evenWords", "veilNames", "midFooter"] };
  c.texture = { pattern: "none", watermark: NONE };
  /* the sample store is written in both languages, so it has the language button; on a merchant's store the button follows
     his own store language */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, background: "#ffffff", text: "#000000" };
  c.nav = {
    style: "links",
    links: S
      ? [
          { ...bi("Home", "الرئيسية"), to: "hero" },
          { ...TYPES.women, to: type(TYPES.women) },
          { ...TYPES.men, to: type(TYPES.men) },
          {
            ...bi("Accessories", "الإكسسوارات"),
            to: type(TYPES.bags),
            menu: {
              kind: "links",
              look: "list",
              links: [
                { id: "anaqa-nav-bags", label: TYPES.bags, link: type(TYPES.bags) },
                { id: "anaqa-nav-hats", label: TYPES.hats, link: type(TYPES.hats) },
                { id: "anaqa-nav-shoes", label: TYPES.shoes, link: type(TYPES.shoes) },
              ],
            },
          },
          { ...bi("Journal", "المدونة"), to: anaqaLink("journal") },
          { ...bi("Contact us", "اتصل بنا"), to: anaqaLink("contact") },
        ]
      : [
          { ...bi("Home", "الرئيسية"), to: "hero" },
          { ...bi("Products", "المنتجات"), to: "products" },
          { ...bi("Selected", "منتجات مختارة"), to: "selected" },
          { ...bi("Contact us", "اتصل بنا"), to: "footer" },
        ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameSize: 34 };
  /* the sample menu already lists the departments, so the phone menu does not name them twice */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); a store without the offer does not show that line */
  const line = (text: Bi) => ({ text, link: "products", color: ANAQA_PURPLE, textColor: "#ffffff" });
  c.announcement = {
    show: true,
    motion: "ticker",
    speed: "normal",
    seconds: 6,
    messages: [line(S ? bi("The new coats are here", "وصلت المعاطف الجديدة") : bi("Welcome to our store", "أهلًا بك في متجرنا")), line(bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`))],
  };
  c.cards = { ...c.cards, style: "flat", image: "portrait", info: "center", add: "wide", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: false, hoverImage: false, openPage: true, priceColor: "#111827" };
  /* the basket is a page of its own */
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 30, titleAlign: "start", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: "#ffffff", text: TEXT, showLogo: true, showLinks: true, showContact: true, showSocial: true };
  c.footer.about = S ? bi("Coats, dresses and jackets for women and men, with the bags and scarves that finish the look.", "معاطف وفساتين وجاكيتات للنساء والرجال، مع الحقائب والأوشحة التي تكمل الإطلالة.") : NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "anaqa-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Important links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store "Important links" is his own pages' column */
      links: [
        { id: "anaqa-links-about", label: bi("About us", "من نحن"), link: anaqaLink("about"), visible: true },
        { id: "anaqa-links-delivery", label: bi("Delivery", "الشحن والتوصيل"), link: anaqaLink("delivery"), visible: true },
        { id: "anaqa-links-returns", label: bi("Exchanges and returns", "الاستبدال والاسترجاع"), link: anaqaLink("returns"), visible: true },
        { id: "anaqa-links-sizes", label: bi("Size guide", "دليل المقاسات"), link: anaqaLink("sizes"), visible: true },
        { id: "anaqa-links-faq", label: bi("Questions", "الأسئلة الشائعة"), link: anaqaLink("faq"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* a tall photo under a dark fade, one small name and one line in the middle, no button */
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      textPos: "middle",
      shade: true,
      orbs: false,
      eyebrow: S ? bi("ANAQA", "أناقة") : NONE,
      title: S ? bi("Dress well, every day of the season", "إطلالة أنيقة في كل يوم من الموسم") : bi("Welcome, take your time", "أهلًا بك، خذ وقتك"),
      subtitle: NONE,
      button: NONE,
      backgrounds: [{ kind: "image", color: "", image: photo("cover"), pos: { x: 0, y: 0, zoom: 1 } }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      sizes: { title: 24, eyebrow: 28 },
      colors: { title: "#ffffff" },
    },
  };

  /* the departments: a tall picture, two short ones over each other and a tall one again (theme.fx anaqa), each with its name in a white box. On his store the
     block waits for his own categories and pictures */
  const tile = (f: string, t: Bi) => ({ image: photo(f), label: t, link: type(t) });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    settings: { auto: true, title: bi("Shop by department", "تسوّق حسب القسم"), columns: 3, style: "classic", nameLook: "label", items: S ? [tile("coat-trench-close", TYPES.women), tile("bag-gold", TYPES.bags), tile("boots-black", TYPES.shoes), tile("blazer-blue", TYPES.men)] : [] },
  };

  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: {
      title: S ? NONE : bi("Our products", "منتجاتنا"),
      columns: 3,
      phoneColumns: 2,
      arrange: "rows",
      showFilters: false,
      limit: 6,
      ...(S
        ? {
            source: "picked" as const,
            productIds: [-1, -2, -3, -4, -5, -6],
            tabName: bi("Newest", "أحدث المنتجات"),
            tabs: [
              { key: "anaqa-t1", label: bi("Best sellers", "الأكثر مبيعًا"), source: "picked" as const, productIds: [-7, -1, -9, -10, -21, -5] },
              { key: "anaqa-t2", label: bi("On sale", "منتجات مخفضة"), source: "picked" as const, productIds: [-6, -11, -15, -12, -8, -17] },
            ],
          }
        : {}),
    },
  };

  const beside = (id: string, image: string, side: "start" | "end", title: Bi, body: Bi, button: Bi, link: string, more: { size?: number; center?: boolean; bg?: string } = {}): SectionConfig => ({
    id,
    type: "text",
    visible: true,
    ...(more.bg ? { bg: more.bg } : {}),
    settings: { title, body, align: more.center ? "center" : "start", tint: false, image: photo(image), imageSide: side, button, link, sizes: { title: more.size ?? 30, body: 15 } },
  });

  const season = beside(
    "season",
    "season",
    "end",
    S ? bi("Season sale", "تخفيضات الموسم") : bi("New in the store", "الجديد في المتجر"),
    S ? bi("Coats, jackets and scarves from last season at lower prices, while each size lasts.", "معاطف وجاكيتات وأوشحة من الموسم الماضي بأسعار أقل، حتى نفاد كل مقاس.") : bi("See what we added lately, all in one place.", "شاهد ما أضفناه مؤخرًا، كله في مكان واحد."),
    bi("Shop now", "تسوّق الآن"),
    S ? "offers" : "products",
    { size: 36 },
  );

  /* picked products (on his store he picks his own; until then only the designer shows it) */
  const picks = (id: string, title: Bi, productIds: number[], count: number): SectionConfig => ({ id, type: "collection", visible: true, settings: { title, productIds: S ? productIds : [], count, columns: 3, phoneColumns: 2, arrange: "rows", link: "products" } });

  const set = beside(
    "set",
    S ? "trio" : "trio-plain",
    "start",
    S ? bi("The long coat collection", "مجموعة المعاطف الطويلة") : bi("Made to go together", "قطع تكمل بعضها"),
    S ? bi("Coats cut to the knee and below, in colors that go with what you already wear.\n✓ Fully lined   ✓ Real pockets   ✓ Four sizes", "معاطف تصل إلى الركبة وما دونها، بألوان تناسب ما في خزانتك.\n✓ مبطّنة بالكامل   ✓ جيوب حقيقية   ✓ أربعة مقاسات") : bi("Choose one piece, then find what goes with it.", "اختر قطعة، ثم ابحث عمّا يناسبها."),
    bi("Shop now", "تسوّق الآن"),
    S ? type(TYPES.women) : "products",
    { center: true, bg: BAND },
  );
  const winter = beside(
    "winter",
    "hoodies-wide",
    "end",
    S ? bi("The winter collection", "مجموعة الشتاء") : bi("Browse at your own pace", "تصفّح على مهلك"),
    S ? bi("Soft cotton hoodies for cold mornings, in colors that go with denim.", "هوديات قطنية ناعمة للصباحات الباردة، بألوان تناسب الجينز.") : bi("Everything in the store, ready when you are.", "كل ما في المتجر، جاهز متى كنت جاهزًا."),
    bi("Shop now", "تسوّق الآن"),
    S ? type(TYPES.men) : "products",
  );

  /* six pictures with the names in white over a dark fade */
  const gallery: SectionConfig = {
    id: "gallery",
    type: "tiles",
    visible: true,
    settings: {
      title: NONE,
      columns: 3,
      style: "classic",
      nameLook: "shade",
      items: S ? [{ ...tile("coat-olive-close", TYPES.women), label: bi("Coats", "معاطف") }, { ...tile("dress-red-close", TYPES.women), label: bi("Dresses", "فساتين") }, { ...tile("overshirt", TYPES.men), label: bi("Shirts", "قمصان") }, tile("bag-green", TYPES.bags), tile("scarf-wool", TYPES.hats), tile("boots-black", TYPES.shoes)] : [],
    },
  };

  const why = beside(
    "why",
    S ? "arch" : "arch-plain",
    "start",
    bi("Why us?", "لماذا نحن؟"),
    S
      ? bi("✓ We try every size on before we sell it\n✓ Fabric and lining named on every piece\n✓ Small runs, so few people wear the same coat\n✓ Each order folded and wrapped by hand\n✓ A person answers your size questions", "✓ نجرّب كل مقاس قبل بيعه\n✓ نذكر القماش والبطانة لكل قطعة\n✓ كميات صغيرة فلا يتكرر المعطف كثيرًا\n✓ نطوي كل طلب ونغلّفه يدويًا\n✓ يجيبك شخص حقيقي عن أسئلة المقاس")
      : bi("✓ Clear photos and prices\n✓ Easy to order from your phone\n✓ Questions are always welcome", "✓ صور وأسعار واضحة\n✓ الطلب سهل من هاتفك\n✓ أسئلتك مرحّب بها دائمًا"),
    NONE,
    "",
  );

  /* one piece on its own (the sample only) */
  const single = beside("single", "coat-peach-close", "start", bi("Peach satin coat", "معطف ساتان خوخي"), bi("A soft peach satin that catches the light, with six jeweled buttons.", "ساتان خوخي ناعم يلمع مع الضوء، بستة أزرار مرصّعة."), bi("Shop now", "تسوّق الآن"), type(TYPES.women), { center: true, bg: BAND });

  /* his own reduced products; the store leaves the block out while none is reduced */
  const offers: SectionConfig = { id: "offers", type: "discounts", visible: true, bg: OFFER_BAND, settings: { title: S ? bi("The New Year sale", "تخفيضات العام الجديد") : bi("Reduced prices", "أسعار مخفّضة"), count: 3, columns: 3, phoneColumns: 2, arrange: "rows" } };

  /* on his store the questions wait for his own answers: the block shows once he writes them */
  const faq: SectionConfig = {
    id: "faq",
    type: "faq",
    visible: true,
    settings: {
      title: bi("Questions", "الأسئلة الشائعة"),
      firstOpen: false,
      items: S
        ? [
            { q: bi("How do I choose my size?", "كيف أختار مقاسي؟"), a: bi("Take your usual size, or compare a coat you own with our size guide.", "اختر مقاسك المعتاد، أو قارن معطفًا لديك بدليل المقاسات.") },
            { q: bi("When does my order arrive?", "متى يصل طلبي؟"), a: bi("1 to 2 working days in Amman, 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
            { q: bi("Can I exchange a piece?", "هل يمكنني استبدال قطعة؟"), a: bi("Yes, within 14 days, unworn and with its tags.", "نعم، خلال ١٤ يومًا، غير ملبوسة ومع بطاقاتها.") },
            { q: bi("How do I wash a wool coat?", "كيف أغسل معطف الصوف؟"), a: bi("Brush it and air it. Dry clean once a season.", "نظّفه بالفرشاة وهوِّه، واغسله جافًا مرة في الموسم.") },
          ]
        : [
            { q: bi("How do I order?", "كيف أطلب؟"), a: NONE },
            { q: bi("How do I reach you?", "كيف أتواصل معكم؟"), a: NONE },
          ],
    },
  };

  c.sections = [
    hero,
    types,
    products,
    season,
    picks("exclusive", bi("Exclusive products", "منتجات حصرية"), [-11, -15, -16], 3),
    set,
    winter,
    picks("selected", bi("Selected products", "منتجات مختارة"), [-18, -7, -19, -8, -20, -10], 6),
    gallery,
    why,
    ...(S ? [single] : []),
    picks("more", bi("Finish the look", "أكمل الإطلالة"), [-17, -13, -12, -16, -15, -14], 6),
    offers,
    faq,
  ];
  return c;
}

/** The made-up clothes an Anaqa preview is shown with (photos in public/demo/anaqa): named, described and sized as a shop would */
export function anaqaProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const run = (names: string[], left: number[]) => names.map((name, i) => ({ name, quantity: left[i] }));
  const letters = (...left: number[]) => run(["S", "M", "L", "XL"], left);
  const waist = (...left: number[]) => run(["30", "32", "34", "36"], left);
  type Words = { name: Bi; fabric: Bi; about: Bi };
  const mk = (n: number, photo: string, more: string[], t: Bi, price: number, w: Words, sizes: { name: string; quantity: number }[], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(w.name.en, w.name.ar),
    category: L(t.en, t.ar),
    price,
    sale: null,
    featured: true,
    quantity: sizes.length ? sizes.reduce((sum, x) => sum + x.quantity, 0) : 8,
    ...(sizes.length ? { sizes } : {}),
    notes: L(w.fabric.en, w.fabric.ar),
    description: L(w.about.en, w.about.ar),
    image: `/demo/anaqa/${photo}.jpg`,
    images: [photo, ...more].map((f) => `/demo/anaqa/${f}.jpg`),
    ...extra,
  });
  return [
    mk(1, "coat-green", ["coat-green-close"], TYPES.women, 95, { name: bi("Long green coat", "معطف أخضر طويل"), fabric: bi("Silk and wool, fully lined", "حرير وصوف، مبطّن بالكامل"), about: bi("Falls to the ankle and closes with one large button. The sleeve stops above the wrist, so a glove or a bracelet shows.", "يصل إلى الكاحل ويُغلق بزر كبير واحد. ينتهي الكم فوق المعصم ليظهر القفاز أو السوار.") }, letters(3, 5, 4, 2)),
    mk(2, "blazer-blue", [], TYPES.men, 59, { name: bi("Blue wool blazer", "بليزر صوف أزرق"), fabric: bi("Wool blend, half lined", "مزيج صوف، نصف مبطّن"), about: bi("A light blazer with two flap pockets. Smart with trousers, easy with jeans.", "بليزر خفيف بجيبين بغطاء. رسمي مع البنطلون ومريح مع الجينز.") }, letters(4, 6, 6, 3)),
    mk(3, "coat-olive", ["coat-olive-close"], TYPES.women, 79, { name: bi("Olive toggle coat", "معطف زيتي محبوك"), fabric: bi("Textured wool", "صوف محبوك"), about: bi("A knee-length coat with a small round collar and four wooden toggles down the front.", "معطف يصل إلى الركبة بياقة دائرية صغيرة وأربعة أزرار خشبية في الأمام.") }, letters(2, 4, 4, 1)),
    mk(4, "jacket-grey", [], TYPES.men, 65, { name: bi("Grey wool jacket", "جاكيت صوف رمادي"), fabric: bi("Heavy wool, no lining", "صوف سميك بلا بطانة"), about: bi("Three leather buttons, a shirt cuff and deep patch pockets. Heavy enough to go without a coat.", "ثلاثة أزرار جلدية وكم بأساور وجيوب خارجية عميقة. سميك يغنيك عن المعطف.") }, letters(3, 5, 5, 4)),
    mk(5, "dress-red", ["dress-red-close"], TYPES.women, 85, { name: bi("Red velvet dress", "فستان مخمل أحمر"), fabric: bi("Cotton velvet, trimmed", "مخمل قطني بحواف مطرّزة"), about: bi("A long dress with a high neck, trimmed cuffs and a belt of its own cloth.", "فستان طويل برقبة عالية وأساور مطرّزة وحزام من القماش نفسه.") }, letters(2, 3, 3, 1)),
    mk(6, "coat-trench", ["coat-trench-close"], TYPES.women, 89, { name: bi("Belted cream trench", "ترنش كريمي بحزام"), fabric: bi("Woven cotton and silk", "نسيج قطن وحرير"), about: bi("Double-breasted with wide lapels and a belt to tie, not buckle.", "صفّان من الأزرار وياقة عريضة وحزام يُربط بلا إبزيم.") }, letters(1, 3, 2, 2), { sale: 69 }),
    mk(7, "coat-brown", ["coat-brown-close"], TYPES.women, 82, { name: bi("Brown wool coat", "معطف صوف بني"), fabric: bi("Pure wool, fully lined", "صوف خالص، مبطّن بالكامل"), about: bi("A soft round collar, covered buttons, and pockets set in a curved seam.", "ياقة دائرية ناعمة وأزرار مغلّفة وجيوب ضمن خياطة منحنية.") }, letters(3, 4, 5, 2)),
    mk(8, "overshirt", [], TYPES.men, 49, { name: bi("Khaki cotton overshirt", "قميص قطني كاكي"), fabric: bi("100% cotton twill", "قطن تويل ١٠٠٪"), about: bi("A thick shirt with two chest pockets. Button it up on its own, or leave it open over a T-shirt.", "قميص سميك بجيبين على الصدر. يُلبس مغلقًا وحده أو مفتوحًا فوق تيشيرت.") }, letters(2, 4, 3, 2), { sale: 39 }),
    mk(9, "coat-peach", ["coat-peach-close"], TYPES.women, 92, { name: bi("Peach satin coat", "معطف ساتان خوخي"), fabric: bi("Heavy satin", "ساتان ثقيل"), about: bi("A soft peach satin with six jeweled buttons, made for weddings and long dinners.", "ساتان خوخي ناعم بستة أزرار مرصّعة، للأعراس والسهرات.") }, letters(1, 2, 2, 1)),
    mk(10, "coat-lime", ["coat-lime-close"], TYPES.women, 78, { name: bi("Lime wool coat", "معطف صوف ليموني"), fabric: bi("Double-faced wool", "صوف مزدوج الوجه"), about: bi("Two chest pockets, two side pockets and buttons dyed to match.", "جيبان على الصدر وجيبان جانبيان وأزرار باللون نفسه.") }, letters(3, 3, 4, 2)),
    mk(11, "bag-green", [], TYPES.bags, 45, { name: bi("Green satin handbag", "حقيبة ساتان خضراء"), fabric: bi("Pleated satin, gold frame", "ساتان بثنيات وإطار ذهبي"), about: bi("A soft pleated bag on a gold frame, with a handle in the same cloth. Holds a phone, keys and a small purse.", "حقيبة ناعمة بثنيات على إطار ذهبي، بمقبض من القماش نفسه. تتسع للهاتف والمفاتيح ومحفظة صغيرة.") }, [], { sale: 34, badge: L("Only a few made", "كمية محدودة") }),
    mk(12, "scarf-stripes", [], TYPES.hats, 24, { name: bi("Fringed silk scarf", "وشاح حرير بأهداب"), fabric: bi("Silk, 60 × 180 cm", "حرير، ٦٠ × ١٨٠ سم"), about: bi("A light silk scarf in blush with a coral stripe and a knotted fringe.", "وشاح حريري خفيف بلون وردي هادئ وخط مرجاني وأهداب معقودة.") }, [], { sale: 18 }),
    mk(13, "scarf-wool", ["scarf-wool-close"], TYPES.hats, 19, { name: bi("Chunky wool scarf", "وشاح صوف سميك"), fabric: bi("Undyed wool", "صوف بلونه الطبيعي"), about: bi("A long scarf in plain wool, thick enough to wrap twice.", "وشاح طويل من الصوف السادة، سميك ويُلف مرتين.") }, []),
    mk(14, "jeans-blue", [], TYPES.men, 29, { name: bi("Light blue jeans", "جينز أزرق فاتح"), fabric: bi("98% cotton denim", "دنيم، قطن ٩٨٪"), about: bi("Mid rise, straight leg and a soft faded wash. Wash inside out.", "خصر متوسط وساق مستقيمة ولون باهت ناعم. يُغسل مقلوبًا.") }, waist(4, 6, 5, 3)),
    mk(15, "hat-black", [], TYPES.hats, 32, { name: bi("Black bow hat", "قبعة سوداء بشريط"), fabric: bi("Fine straw, grosgrain bow", "قش ناعم وشريط قماشي"), about: bi("A tall crown, a turned-down brim and a wide flat bow. One size, with a soft band inside.", "قبعة عالية بحافة مائلة وشريط عريض مسطّح. مقاس واحد مع حافة داخلية ناعمة.") }, [], { sale: 25, badge: L("Shaped by hand", "مشكّلة يدويًا") }),
    mk(16, "boots-black", [], TYPES.shoes, 54, { name: bi("Black ankle boots", "بوت أسود قصير"), fabric: bi("Cloth upper, 5 cm heel", "قماش، كعب ٥ سم"), about: bi("A slim ankle boot that closes with one round button. Sits neatly under long dresses and trousers.", "بوت ضيق يصل إلى الكاحل ويُغلق بزر دائري واحد. مناسب تحت الفساتين الطويلة والبناطيل.") }, run(["37", "38", "39", "40"], [2, 4, 4, 2])),
    mk(17, "bag-gold", [], TYPES.bags, 39, { name: bi("Gold pleated clutch", "كلتش ذهبي بثنيات"), fabric: bi("Pleated satin, metal clasp", "ساتان بثنيات وقفل معدني"), about: bi("A small evening bag with a patterned clasp that shuts with a click.", "حقيبة سهرة صغيرة بقفل مزخرف محكم الإغلاق.") }, [], { sale: 29 }),
    mk(18, "set-sage", ["set-sage-close"], TYPES.women, 88, { name: bi("Sage dress set", "طقم فستان أخضر"), fabric: bi("Linen and silk", "كتان وحرير"), about: bi("A plain sleeveless dress with its own short jacket. Wear them together or apart.", "فستان سادة بلا أكمام مع جاكيت قصير. البسيهما معًا أو كل قطعة وحدها.") }, letters(2, 4, 3, 2)),
    mk(19, "set-floral", ["set-floral-close"], TYPES.women, 98, { name: bi("Long floral set", "طقم طويل مزهّر"), fabric: bi("Printed silk", "حرير مطبوع"), about: bi("A long dress and a short jacket in one watercolor print, closed with a single button.", "فستان طويل وجاكيت قصير بنقشة مائية واحدة، يُغلق بزر واحد.") }, letters(1, 3, 3, 1)),
    mk(20, "set-pink", ["set-pink-close"], TYPES.women, 105, { name: bi("Fuchsia woven set", "طقم فوشيا منسوج"), fabric: bi("Woven wool ribbon", "شرائط صوف منسوجة"), about: bi("A knee-length coat over a matching dress, both made of ribbons woven like a basket.", "معطف يصل إلى الركبة فوق فستان من القماش نفسه، من شرائط منسوجة كالسلة.") }, letters(1, 2, 3, 1)),
    mk(21, "hoodies", [], TYPES.men, 35, { name: bi("Soft cotton hoodie", "هودي قطني ناعم"), fabric: bi("Brushed cotton", "قطن مبطّن بالوبر"), about: bi("A plain hoodie, soft inside, with a deep hood and no print.", "هودي سادة ناعم من الداخل بقبعة واسعة ومن دون طباعة.") }, letters(4, 6, 6, 4)),
  ];
}
