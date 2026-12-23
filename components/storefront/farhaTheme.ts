import type { Lang } from "../content";
import type { Bi, HeroBg, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig } from "./config";
import { categoryLink } from "./categoryLinks";
import { farhaLink } from "./farhaPages";
import type { StoreProduct } from "./useStoreData";

/* "Farha" (فرحة, joy): children's clothes and toys. A dark line on top, a tall cover with the header over it, a
   soft grey page with white cards and outlined "Add to cart" buttons, a sunny yellow band with small shapes, rows of products
   that slide, reasons beside a picture, a row of brands, reviews on a yellow and sky gradient, and a dark footer.
   Written only with what the store designer offers. Everything of this theme is in this file, farhaPages.ts and
   public/demo/farha: a fix for it never touches the designer, the default design or another theme.

   Its pictures are real photos under free licences, with no children in them: who took each one and under which licence is in
   public/demo/farha/SOURCES.md. A merchant gets only public domain pictures with no product in them, and rows that fill with
   his own products; with `samples` the products, reviews, brands and words of a made-up store are filled in (previews). */

const bi = (en: string, ar: string): Bi => ({ en, ar });

export const FARHA_INK = "#231f1e";
export const FARHA_PAGE = "#f2f3f5";
export const FARHA_YELLOW = "#efb12d";
const BAND = "#e2b84c";
const DEEP = "#004956";
const DARK = "#1d1f1f";
const RED = "#b3202c";
/* the reviews' band: yellow, sky, yellow */
const SKY_BAND = "linear-gradient(90deg, #fbe6ba, #60d8f5, #fbe6ba)";

/** The categories of the made-up store, in both languages */
const KINDS = {
  dresses: ["Dresses", "فساتين"],
  tops: ["Tops", "قمصان وجاكيتات"],
  trousers: ["Trousers", "بناطيل"],
  toys: ["Toys", "ألعاب"],
  baby: ["For the baby", "للمولود"],
} satisfies Record<string, [string, string]>;
type Kind = keyof typeof KINDS;

export function farhaConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const NONE = bi("", "");
  /* a category of the made-up store, by its name in the page's language; his own store: all the products */
  const kind = (k: Kind) => (S ? categoryLink(L(...KINDS[k])) : "products");
  const photo = (f: string) => `/demo/farha/${f}.jpg`;

  c.theme = { ...c.theme, primary: "#000000", background: FARHA_PAGE, text: FARHA_INK, titleColor: "", radius: "md", font: "readex", headingFont: "readex", accent: DEEP, titleStyle: "bold", titleAlign: "start", hairlines: false, spacing: "normal", buttonShape: "soft", buttonColor: FARHA_YELLOW, saleColor: RED, sectionTitleSize: 18, fx: ["buyPair", "phoneMenu", "ownInk", "twoLineNames", "plainOffers", "cartInk", "farha", "evenWords"] };
  c.texture = { pattern: "none", watermark: NONE };
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, overCover: true };
  c.nav = {
    style: "links",
    searchLook: "icon",
    suggest: true,
    links: S
      ? (Object.keys(KINDS) as Kind[]).map((k) => ({ ...bi(...KINDS[k]), to: kind(k) }))
      : [{ ...bi("Categories", "الأقسام"), to: "products", menu: { kind: "categories", pictures: false, counts: false, look: "list" } }, { ...bi("New", "الجديد"), to: "latest" }, { ...bi("Shop", "تسوّق"), to: "products" }, { ...bi("Contact", "تواصل معنا"), to: "footer" }],
  };
  /* the sample's menu is its categories: the phone's side menu lists them once */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  /* his own logo shows at once; the made-up store has only its name */
  c.identity = { ...c.identity, showLogo: !S, align: "start" };
  c.announcement = {
    show: true,
    motion: "fade",
    seconds: 5,
    messages: [{ text: NONE, link: "", color: DARK, textColor: "#d1d5db" }],
    links: [
      { text: bi("Blog", "المدونة"), link: farhaLink("blog") },
      { text: bi("Privacy", "الخصوصية"), link: farhaLink("privacy") },
      { text: bi("Exchanges and returns", "الاستبدال والاسترجاع"), link: farhaLink("returns") },
      { text: bi("Contact us", "تواصل معنا"), link: S ? farhaLink("contact") : "footer" },
    ],
    social: true,
  };
  /* white cards on the grey page: picture, name, price, and an outlined button across the card */
  c.cards = { ...c.cards, style: "shadow", image: "square", info: "stack", add: "wide", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: false, showBrand: false, showColours: true, hoverImage: false, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true, few: 5 };
  c.categoryPage = { titleSize: 24, titleAlign: "start", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: DARK, text: "#ffffff", showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: true };
  c.footer.about = S ? bi("Clothes and toys for children from their first day to twelve.", "ملابس وألعاب للأطفال، من يومهم الأول حتى الثانية عشرة.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `farha-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "farha-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Useful links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store the second name is his own pages' column */
      links: [
        link("about", bi("About us", "من نحن"), farhaLink("about")),
        link("blog", bi("Blog", "المدونة"), farhaLink("blog")),
        link("privacy", bi("Privacy", "سياسة الاستخدام والخصوصية"), farhaLink("privacy")),
        link("returns", bi("Exchanges and returns", "سياسة الاستبدال والاسترجاع"), farhaLink("returns")),
      ],
    },
    {
      id: "farha-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "المساعدة"),
      links: [
        link("sizes", bi("Size guide", "دليل المقاسات"), farhaLink("sizes")),
        link("faq", bi("Questions", "الأسئلة الشائعة"), farhaLink("faq")),
        link("delivery", bi("Shipping and delivery", "الشحن والتوصيل"), farhaLink("delivery")),
        link("gifts", bi("Gift wrapping", "تغليف الهدايا"), farhaLink("gifts")),
        link("care", bi("Toys and washing", "العناية بالألعاب والملابس"), farhaLink("care")),
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* 1. the tall cover, the header over it, the words in the middle: the toys stand along its lower edge */
  const slide = (f: string): HeroBg => ({ kind: "image", color: "", image: photo(f), pos: { x: 0, y: 0, zoom: 1 } });
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: true,
      height: "tall",
      box: { height: 840 },
      textPos: "middle",
      shade: !S, /* the sample's photos are dark enough behind the words; his own photo keeps the tint */
      title: S ? bi("Easy clothes, longer play", "لبس مريح ولعب أطول") : bi("Something they will love", "شيء سيحبونه"),
      subtitle: S ? bi("Soft clothes, and toys they come back to.", "ملابس ناعمة وألعاب يعودون إليها.") : bi("Write a line here about what you sell and why families come back.", "اكتب هنا سطرًا عمّا تبيعه ولماذا تعود إليك العائلات."),
      button: S ? bi("See what's new", "شاهد الجديد") : bi("Shop now", "تسوّق الآن"),
      link: S ? "latest" : "products",
      backgrounds: S ? [slide("cover-toys")] : [slide("cover-crayons")],
      autoplay: true,
      seconds: 6,
      showCards: false,
      orbs: false,
      sizes: { title: 40, subtitle: 24, button: 17 },
      colors: { title: "#ffffff", subtitle: "#ffffff", button: DEEP },
    },
  };

  /* 2. the newest, two wide cards in a row */
  const latest: SectionConfig = {
    id: "latest",
    type: "products",
    visible: true,
    settings: { title: bi("Latest products", "أحدث المنتجات"), columns: 2, phoneColumns: 1, arrange: "rows", showFilters: false, limit: 4, ...(S ? { source: "picked" as const, productIds: [-3, -4, -2, -9] } : {}) },
  };

  /* 3. the yellow band; the picture's own background is the band's color */
  const band: SectionConfig = {
    id: "band",
    type: "text",
    visible: true,
    bg: BAND,
    settings: {
      title: S ? bi("Two shirts for every week", "قميصان لكل أسبوع") : bi("Welcome to our store", "أهلًا بك في متجرنا"),
      body: S ? bi("One in the wash and one in the playground. Our car T-shirt and our checked shirt, in sizes from 2 years up.", "واحد في الغسيل وواحد في ساحة اللعب. تيشيرت السيارات والقميص المربّع، بمقاسات تبدأ من سنتين.") : bi("Tell families what makes your store a good place for their children.", "أخبر العائلات بما يجعل متجرك مكانًا جيدًا لأطفالهم."),
      align: "start",
      tint: false,
      image: photo(S ? "band-shirts" : "band-denim"),
      imageSide: "start",
      button: bi("See more", "عرض المزيد"),
      link: kind("tops"),
      sizes: { title: 36, body: 17 },
      colors: { title: DEEP, body: DEEP },
    },
  };

  /* the rows of products: a category each in the sample; his own store shows all his products, his picks and his sales */
  const row = (id: string, title: Bi, productIds: number[]): SectionConfig => ({ id, type: "products", visible: true, settings: { title, columns: 4, phoneColumns: 2, arrange: "slide", showFilters: false, limit: 12, source: "picked", productIds } });
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: { title: S ? bi("Dresses and tops", "فساتين وقمصان") : bi("All products", "كل المنتجات"), columns: 4, phoneColumns: 2, arrange: "slide", showFilters: false, limit: 12, ...(S ? { source: "picked" as const, productIds: [-1, -3, -2, -5, -4, -6, -7] } : {}) },
  };

  /* 5. the big offer: words in the middle, and a wide picture under them */
  const promo: SectionConfig = {
    id: "promo",
    type: "text",
    visible: true,
    settings: {
      style: "statement",
      title: S ? bi("Ready for the school break", "جاهزون لعطلة المدرسة") : bi("Made for busy days", "لأيام مليئة بالحركة"),
      body: S ? bi("Things to wear, build and solve, picked for days with no school bell.", "أشياء للّبس والبناء والتركيب، اخترناها لأيام بلا جرس مدرسة.") : bi("Write a line or two about an offer or something new.", "اكتب سطرًا أو سطرين عن عرض أو شيء جديد."),
      align: "center",
      tint: false,
      button: S ? bi("Shop toys", "تسوّق الألعاب") : bi("Shop now", "تسوّق الآن"),
      link: kind("toys"),
      sizes: { title: 36, body: 20, button: 15 },
      trust: [],
    },
  };
  const promoPicture: SectionConfig = { id: "promo-picture", type: "slides", visible: true, settings: { slides: [{ image: photo(S ? "promo-toybox" : "promo-sea"), link: kind("toys") }], autoplay: false, seconds: 6, ratio: "standard" } };

  /* 7. why us, beside a picture, then four short reasons */
  const why: SectionConfig = {
    id: "why",
    type: "text",
    visible: true,
    settings: {
      title: bi("Why families choose us", "لماذا تختارنا العائلات"),
      body: S ? bi("We are parents too. We choose soft cloth, honest sizes and toys that last longer than a week, and we answer when you ask which one to buy.", "نحن أهل أيضًا. نختار القماش الناعم والمقاس الصادق واللعبة التي تعيش أكثر من أسبوع، ونجيبك حين تسأل أيها تشتري.") : bi("Write a few lines about how you choose your products and look after your customers.", "اكتب بضعة أسطر عن طريقة اختيارك لمنتجاتك واهتمامك بعملائك."),
      align: "start",
      tint: false,
      image: photo(S ? "why-rail" : "why-linen"),
      imageSide: "start",
      sizes: { title: 24, body: 18 },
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
      items: [
        { icon: "gift", title: bi("Easy to shop", "تسوّق بسهولة"), desc: bi("By category, in a few steps", "حسب القسم، بخطوات قليلة") },
        { icon: "truck", title: bi("To your door", "حتى باب بيتك"), desc: S ? bi("1 to 3 working days", "من يوم إلى ثلاثة أيام عمل") : bi("We deliver your order", "نوصل طلبك إليك") },
        { icon: "shield", title: bi("Secure payment", "دفع آمن"), desc: bi("Choose what suits you", "اختر ما يناسبك") },
        { icon: "chat", title: bi("Here to help", "جاهزون للمساعدة"), desc: bi("Ask us before you buy", "اسألنا قبل أن تشتري") },
      ],
    },
  };

  const deals: SectionConfig = { id: "deals", type: "discounts", visible: true, settings: { title: bi("On sale", "التخفيضات"), count: 8, columns: 4, phoneColumns: 2, arrange: "slide" } };

  /* 9. the brands he sells (his own logos; until he adds them the row is not shown to customers) */
  const brand = (n: number, en: string, ar: string) => ({ image: photo(`brand-${n}`), label: bi(en, ar), link: "" });
  const brands: SectionConfig = {
    id: "brands",
    type: "tiles",
    visible: true,
    settings: { title: bi("Browse by brand", "تصفّح حسب العلامة"), columns: 6, style: "logos", items: S ? [brand(1, "Bolbo", "بولبو"), brand(2, "Nunoo", "نونو"), brand(3, "Zarzo", "زرزو"), brand(4, "Tikko", "تيكو"), brand(5, "Hobba", "هوبّا"), brand(6, "Lulia", "لوليا")] : [] },
  };

  /* 10. made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    bg: SKY_BAND,
    settings: S
      ? {
          title: bi("What families say", "ماذا تقول العائلات"),
          source: "typed",
          look: "quote",
          items: [
            { name: L("Rana A.", "رنا ع."), text: L("He wears the car T-shirt every time it leaves the washing line. We ordered a second one.", "يلبس تيشيرت السيارات كلما نزل عن حبل الغسيل. طلبنا واحدًا ثانيًا."), stars: 5 },
            { name: L("Fadi K.", "فادي ك."), text: L("I sent my son's height and they told me the size. It fit the first time.", "أرسلت طول ابني فأخبروني بالمقاس، وجاء مناسبًا من أول مرة."), stars: 5 },
            { name: L("Lina S.", "لينا س."), text: L("Beautiful blocks. I wish the box were a little bigger for putting them away.", "المكعبات جميلة. ليت العلبة أكبر قليلًا لترتيبها بعد اللعب."), stars: 4 },
            { name: L("Maha D.", "مها د."), text: L("The gift arrived wrapped, with my words on the card. My sister was so happy.", "وصلت الهدية مغلّفة ومعها كلماتي على البطاقة. فرحت أختي كثيرًا."), stars: 5 },
          ],
        }
      : { title: bi("What families say", "ماذا تقول العائلات"), source: "ratings", look: "quote", items: [] },
  };

  const second = S ? row("trousers", bi(...KINDS.trousers), [-8, -9, -10, -11]) : ({ id: "picks", type: "featured", visible: true, settings: { title: bi("Our picks", "اخترنا لك"), count: 8, columns: 4, phoneColumns: 2, arrange: "slide" } } satisfies SectionConfig);
  const third = S ? row("toys", bi(...KINDS.toys), [-12, -13, -14, -15, -16]) : deals;
  /* his own categories with their pictures, filled by themselves (the sample shows its shelves as rows of products instead) */
  const kinds: SectionConfig = { id: "kinds", type: "tiles", visible: true, settings: { auto: true, title: bi("Shop by category", "تسوّق حسب القسم"), columns: 5, style: "circles", items: [] } };

  c.sections = [hero, ...(S ? [] : [kinds]), latest, band, products, promo, promoPicture, second, why, reasons, third, brands, reviews];
  return c;
}

/** The made-up products a Farha preview is shown with (photos in public/demo/farha). */
export function farhaProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const pic = (f: string) => `/demo/farha/${f}.jpg`;
  const mk = (n: number, photo: string, name: [string, string], notes: [string, string], price: number, k: Kind, description: [string, string], extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(...name),
    notes: L(...notes),
    description: L(...description),
    category: L(...KINDS[k]),
    price,
    sale: null,
    featured: true,
    quantity: 24,
    hue: 200,
    image: pic(photo),
    images: [pic(photo), pic(`${photo}-near`)],
    ...extra,
  });
  const isNew = { badge: L("New", "جديد") };
  const loved = { badge: L("Best seller", "الأكثر مبيعًا") };
  return [
    mk(1, "wear-dress-stripe", ["Striped dress with a bow", "فستان مخطط بشريط"], ["Sleeveless, 2 to 8 years", "بلا أكمام، من سنتين إلى ٨ سنوات"], 15, "dresses", ["Wide blue and white stripes, a satin bow at the waist and a skirt that spins. For a visit, and for the garden after it.", "خطوط عريضة بيضاء وزرقاء وشريط ساتان عند الخصر وتنورة تدور. للزيارة، وللحديقة بعدها."], loved),
    mk(2, "wear-dress-mouse", ["Mouse dress with long sleeves", "فستان الفأر بأكمام طويلة"], ["Soft jersey, 1 to 5 years", "قماش ناعم، من سنة إلى ٥ سنوات"], 16, "dresses", ["Thin stripes on top and a blue mouse below, with two ears that stand up. Goes over the head with no buttons.", "خطوط رفيعة في الأعلى وفأر أزرق في الأسفل بأذنين واقفتين. يُلبس من الرأس دون أزرار."], { sale: 13 }),
    mk(3, "wear-shirt-check", ["Red checked shirt", "قميص مربّعات أحمر"], ["Buttons, 2 to 12 years", "بأزرار، من سنتين إلى ١٢ سنة"], 14, "tops", ["A red and black checked shirt with a pocket on the chest. Closed for a visit, open over a T-shirt for the park.", "قميص بمربّعات حمراء وسوداء وجيب على الصدر. مغلقًا للزيارات، ومفتوحًا فوق تيشيرت للحديقة."], loved),
    mk(4, "wear-tee-cars", ["Car T-shirt", "تيشيرت السيارات"], ["Short sleeves, 2 to 8 years", "أكمام قصيرة، من سنتين إلى ٨ سنوات"], 7, "tops", ["Blue, full of cars drawn like a child draws them, some of them yellow. Wash it inside out and the cars stay bright.", "أزرق مليء بسيارات مرسومة كما يرسمها الأطفال، وبعضها أصفر. اغسله مقلوبًا لتبقى السيارات زاهية."], isNew),
    mk(5, "wear-shirt-anchor", ["Navy shirt with small anchors", "قميص كحلي بمراسٍ صغيرة"], ["Turned cuffs, 2 to 10 years", "أكمام تُثنى، من سنتين إلى ١٠ سنوات"], 15, "tops", ["White anchors on navy, with striped cuffs that show when you turn the sleeves up.", "مراسٍ بيضاء على لون كحلي، وأطراف مخططة تظهر حين تثني الأكمام."]),
    mk(6, "wear-top-pocket", ["Grey top with a yellow pocket", "بلوزة رمادية بجيب أصفر"], ["Long sleeves, 3 to 12 years", "أكمام طويلة، من ٣ إلى ١٢ سنة"], 10, "tops", ["A dark grey top for every day, and one yellow pocket that makes it easy to find in the drawer.", "بلوزة رمادية داكنة لكل يوم، وجيب أصفر واحد يجعلها سهلة الإيجاد في الدرج."]),
    mk(7, "wear-hoodie", ["Light grey zip hoodie", "هودي رمادي فاتح بسحّاب"], ["Two pockets, 3 to 12 years", "جيبان، من ٣ إلى ١٢ سنة"], 18, "tops", ["A light hoodie with a full zip and two pockets, for the hour when the sun goes down. The black shirt is not included.", "هودي خفيف بسحّاب كامل وجيبين، للساعة التي تغيب فيها الشمس. القميص الأسود غير مشمول."], { sale: 15 }),
    mk(8, "wear-jeans-light", ["Worn-look jeans", "جينز بمظهر مستعمل"], ["Turned hems, 3 to 10 years", "أطراف مثنية، من ٣ إلى ١٠ سنوات"], 17, "trousers", ["Light blue jeans with an elastic waist and hems you can turn down as the legs grow.", "جينز أزرق فاتح بخصر مطاطي وأطراف مثنية تُفرد كلما طالت الساقان."], isNew),
    mk(9, "wear-jeans-soft", ["Soft jeans with a cord", "جينز ناعم بحبل"], ["Elastic waist, 1 to 6 years", "خصر مطاطي، من سنة إلى ٦ سنوات"], 16, "trousers", ["They look like jeans and pull on like joggers: a soft waist, a cord and gathered hems.", "شكلها جينز وتُلبس كبنطال رياضي: خصر ناعم وحبل وأطراف مزمومة."], loved),
    mk(10, "wear-joggers", ["Grey joggers", "بنطال رياضي رمادي"], ["Two pockets, 3 to 12 years", "جيبان، من ٣ إلى ١٢ سنة"], 11, "trousers", ["A soft waist and cuffs that stay down while running.", "خصر ناعم وأطراف تبقى مكانها أثناء الجري."]),
    mk(11, "wear-shorts", ["Striped summer shorts", "شورت صيفي مخطط"], ["Elastic waist, 2 to 8 years", "خصر مطاطي، من سنتين إلى ٨ سنوات"], 8, "trousers", ["Light shorts with thin navy stripes, for the sea and for the hottest week at home.", "شورت خفيف بخطوط كحلية رفيعة، للبحر ولأحرّ أسبوع في البيت."], { sale: 6 }),
    mk(12, "toy-caterpillar", ["Wooden caterpillar", "دودة خشبية"], ["Bends and stays, from 3 years", "تنثني وتثبت، من عمر ٣ سنوات"], 9, "toys", ["Round painted beads joined together: twist it, stand it up, or make it look around the corner.", "كرات ملوّنة موصولة ببعضها: لفّها أو أوقفها أو اجعلها تنظر من خلف الزاوية."], loved),
    mk(13, "toy-train", ["Wooden train with a track", "قطار خشبي مع سكة"], ["Engine and two wagons, from 3 years", "قاطرة وعربتان، من عمر ٣ سنوات"], 24, "toys", ["A red engine, two yellow wagons and wooden track. It moves by hand and needs no batteries.", "قاطرة حمراء وعربتان صفراوان وسكة خشبية. يُحرَّك باليد ولا يحتاج إلى بطاريات."]),
    mk(14, "toy-puzzle", ["Wooden shapes puzzle", "أحجية الأشكال الخشبية"], ["Seven pieces in a frame, from 4 years", "سبع قطع في إطار، من عمر ٤ سنوات"], 7, "toys", ["Seven colored shapes that fill the frame, and hundreds of other pictures once they are out of it.", "سبعة أشكال ملوّنة تملأ الإطار، ومئات الصور الأخرى حين تخرج منه."], { sale: 6 }),
    mk(15, "toy-robot", ["Tin wind-up robot", "روبوت معدني بمفتاح"], ["For the shelf, from 8 years", "للرف، من عمر ٨ سنوات"], 15, "toys", ["A tin robot with a key at its side, drawn dials on its chest and red feet. More for a collection than for rough play.", "روبوت معدني بمفتاح على جانبه وعدّادات مرسومة على صدره وقدمين حمراوين. للمقتنيات أكثر منه للعب العنيف."], isNew),
    mk(16, "toy-blocks", ["Big foam blocks", "مكعبات إسفنجية كبيرة"], ["Light and quiet, from 2 years", "خفيفة وهادئة، من عمر سنتين"], 19, "toys", ["Arches, cubes and columns in bright foam. When the tower falls, nobody downstairs hears it.", "أقواس ومكعبات وأعمدة من إسفنج زاهٍ. وحين يقع البرج لا يسمعه الجيران."]),
    mk(17, "baby-shoes", ["Soft shoes with a heart", "حذاء ناعم بقلب"], ["Soft sole, 3 to 12 months", "نعل ناعم، من ٣ إلى ١٢ شهرًا"], 9, "baby", ["Cream shoes with a gold heart and a tie at the back, for the first steps at home. The cloths under them are not included.", "حذاء كريمي بقلب ذهبي ورباط من الخلف، لأول الخطوات في البيت. الأقمشة تحته غير مشمولة."], loved),
    mk(18, "baby-cloths", ["Five printed baby cloths", "خمس قطع قماش للمولود"], ["Set of five, washable", "طقم من خمس قطع، قابلة للغسل"], 12, "baby", ["Five folded cloths in soft prints, for the shoulder, the stroller and everything in between.", "خمس قطع مطوية بنقشات هادئة، للكتف والعربة وكل ما بينهما."]),
  ];
}
