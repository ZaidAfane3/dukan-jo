import type { Lang } from "../content";
import type { Banner, Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { hattafLink } from "./hattafPages";
import type { StoreProduct } from "./useStoreData";

/* "Hattaf" (هتاف, the crowd's chant): a football shirt and fan store, in the manner of the big sports shops: a white page,
   near-black words and square dark buttons, tall product pictures on cool grey, heavy titles in capitals, and one dark band
   for the offer. The color comes from the shirts. Its home page goes: a picture with words beside it, offers, kinds of
   products, a whole outfit, the offer band, new products, two offer panels, best sellers, reviews, journal, questions,
   reasons, a row of pictures, and the sign-up in a white footer. Written only with what the store designer offers.
   Everything of this theme is in this file, hattafPages.ts and public/demo/hattaf: a fix for it never touches the designer,
   the default design or another theme.

   Its pictures are made by AI or drawn for Bastah: plain invented kits with no club, league, team or maker marks
   (public/demo/hattaf/SOURCES.md). A merchant gets the empty ground, with no product in it; with `samples` the shirts, reviews
   and words of a made-up store are filled in (previews), and its menu opens its sample pages (ThemeInfo opensPages). */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

export const HATTAF_INK = "#232322";
export const HATTAF_BUTTON = "#2e2e2e";
const BAR = "#0c0c0b";
const PAPER = "#ffffff";
/* white words on it read well (5.4 to 1) */
const SLATE = "#5a6d7c";

/** The kinds of products of the sample store */
const TYPES = {
  shirts: bi("Home and away", "الأرض والضيف"),
  retro: bi("Retro", "كلاسيكية"),
  kids: bi("Kids", "أطفال"),
  training: bi("Training", "تدريب"),
  scarves: bi("Scarves", "أوشحة"),
  balls: bi("Balls", "كرات"),
};

export function hattafConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const L = (t: Bi) => (lang === "ar" ? t.ar : t.en);
  const photo = (f: string) => `/demo/hattaf/${f}.jpg`;
  /* a link to one kind of the sample products (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${L(t)}`;

  c.theme = { ...c.theme, primary: HATTAF_BUTTON, background: PAPER, text: HATTAF_INK, titleColor: "", radius: "none", font: "rubik", headingFont: "oswald", accent: HATTAF_INK, titleStyle: "bold", titleAlign: "start", hairlines: false, spacing: "airy", buttonShape: "square", buttonColor: "#1f1f1f", saleColor: HATTAF_INK, sectionTitleSize: 44, fx: ["hattaf", "cartTable", "squareForms", "phoneMenu", "flush", "greyLinks", "barAdd", "hideHeader", "plainOffers", "evenWords", "cartFoot", "cartWord"] };
  c.texture = { pattern: "none", watermark: NONE };
  /* the sample store is written in both languages, so it has the language button; on a merchant's store the button follows
     his own store language */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true };
  /* the links at the start of the row, the name in the middle */
  c.nav = {
    style: "links",
    place: "start",
    suggest: true,
    links: S
      ? [
          { ...bi("SHOP", "تسوّق"), to: "products", menu: { kind: "categories", pictures: true } },
          {
            ...bi("FAN HELP", "مساعدة"),
            to: hattafLink("sizes"),
            menu: {
              kind: "links",
              look: "list",
              links: [
                { id: "hattaf-nav-sizes", label: bi("Size guide", "دليل المقاسات"), link: hattafLink("sizes") },
                { id: "hattaf-nav-printing", label: bi("Names and numbers", "الأسماء والأرقام"), link: hattafLink("printing") },
                { id: "hattaf-nav-care", label: bi("Washing a shirt", "غسل القميص"), link: hattafLink("care") },
                { id: "hattaf-nav-faq", label: bi("Questions", "الأسئلة الشائعة"), link: hattafLink("faq") },
              ],
            },
          },
          { ...bi("ABOUT", "من نحن"), to: hattafLink("about") },
          { ...bi("JOURNAL", "المدونة"), to: hattafLink("journal") },
          { ...bi("CONTACT", "تواصل معنا"), to: hattafLink("contact") },
        ]
      : [
          { ...bi("SHOP", "تسوّق"), to: "products" },
          { ...bi("CATEGORIES", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("OFFERS", "العروض"), to: "deals" },
          { ...bi("QUESTIONS", "الأسئلة"), to: "questions" },
          { ...bi("CONTACT", "تواصل معنا"), to: "footer" },
        ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameSize: 28, nameColor: HATTAF_INK };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); a store without the offer does not show that line */
  const bar = { color: BAR, textColor: "#ebebeb" };
  c.announcement = {
    show: true,
    motion: "fade",
    seconds: 6,
    messages: [
      { text: S ? bi("YOUR NAME AND NUMBER, PRINTED IN ONE DAY", "اسمك ورقمك مطبوعان خلال يوم واحد") : bi("WELCOME, GOOD TO HAVE YOU WITH US", "أهلًا بك، سعداء بوجودك معنا"), link: S ? hattafLink("printing") : "products", ...bar },
      { text: bi(`FREE DELIVERY ON ORDERS OVER ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), link: "products", ...bar },
    ],
  };
  /* tall pictures; under the mouse the second one (the back of the shirt) with a dark button across its foot, always there on
     a phone; the brand in a small line over the name */
  c.cards = { ...c.cards, style: "flat", image: "portrait", info: "stack", add: "hover", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showBrand: true, hoverImage: true, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "open" };
  c.productPage = { style: "editorial", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 64, titleAlign: "start", rows: "start" };

  c.footer = { ...c.footer, style: "full", background: PAPER, text: HATTAF_INK, showLogo: true, showLinks: true, showContact: true, showSocial: true };
  c.footer.about = S ? bi("Shirts, scarves and balls for the people who sing until the last minute.", "قمصان وأوشحة وكرات لمن يغنّي حتى آخر دقيقة.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `hattaf-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    { id: "hattaf-shop", kind: "custom", visible: true, title: bi("SHOP", "تسوّق"), links: [link("shop-all", bi("Shop all", "كل المنتجات"), "products"), link("shop-deals", bi("Offers", "العروض"), "deals"), link("shop-best", bi("Favorites", "المفضّلة"), "best")] },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "hattaf-help",
      kind: "custom",
      visible: true,
      title: bi("HELP", "مساعدة"),
      links: [link("help-sizes", bi("Size guide", "دليل المقاسات"), hattafLink("sizes")), link("help-delivery", bi("Delivery", "التوصيل"), hattafLink("delivery")), link("help-returns", bi("Exchanges and returns", "الاستبدال والإرجاع"), hattafLink("returns")), link("help-faq", bi("Questions", "الأسئلة الشائعة"), hattafLink("faq"))],
    },
    {
      id: "hattaf-company",
      kind: "custom",
      visible: true,
      title: bi("COMPANY", "المتجر"),
      links: [link("company-about", bi("About us", "من نحن"), hattafLink("about")), link("company-journal", bi("Journal", "المدونة"), hattafLink("journal")), link("company-contact", bi("Contact us", "تواصل معنا"), hattafLink("contact"))],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* a picture on one side, the words on white on the other */
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "split",
      fullWidth: true,
      photo: photo(S ? "cover" : "cover-plain"),
      photoSide: "start",
      panelColor: PAPER,
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("PICK\nYOUR SHIRT", "اختر\nقميصك") : bi("READY\nFOR KICK-OFF", "جاهزون\nللبداية"),
      subtitle: S ? bi("Home, away and the ones your father wore.", "الأرض والضيف، وتلك التي كان يلبسها والدك.") : bi("Look through everything we have.", "تصفّح كل ما لدينا."),
      button: bi("SHOP ALL", "تسوّق الكل"),
      link: "products",
      backgrounds: [{ kind: "color", color: PAPER, image: "" }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      sizes: { title: 64, subtitle: 16 },
    },
  };

  const deals: SectionConfig = { id: "deals", type: "discounts", visible: true, titleLook: { eyebrow: bi("SALE", "تخفيضات") }, settings: { title: S ? bi("SEASON OFFERS", "عروض الموسم") : bi("OFFERS", "العروض"), count: 3, columns: 3, phoneColumns: 1, arrange: "slide" } };

  const tile = (f: string, t: Bi) => ({ image: photo(`type-${f}`), label: bi(t.en.toUpperCase(), t.ar), link: type(t) });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    settings: { auto: true,
      title: bi("CATEGORIES", "الأقسام"),
      columns: 3,
      style: "classic",
      nameLook: "shade",
      /* his own categories: without samples the block waits for his pictures (only the designer shows its place) */
      items: S ? [tile("shirts", TYPES.shirts), tile("retro", TYPES.retro), tile("kids", TYPES.kids), tile("training", TYPES.training), tile("scarves", TYPES.scarves), tile("balls", TYPES.balls)] : [],
    },
  };

  /* a whole outfit, with where to find each piece beside it */
  const look: SectionConfig = {
    id: "look",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("THE WINTER STAND", "مدرج الشتاء") : bi("OUR STORY", "قصتنا"),
      body: S ? bi("The long-sleeve retro shirt, green shorts, the bar scarf and a street ball for the walk home.", "القميص الكلاسيكي بأكمام طويلة، والشورت الأخضر، والوشاح المخطّط، وكرة شارع لطريق العودة.") : bi("We choose each product with care and answer your questions ourselves. Have a look around, and write to us if you need help.", "نختار كل منتج بعناية ونرد على أسئلتكم بأنفسنا. تصفّحوا على مهلكم، واكتبوا لنا إن احتجتم إلى مساعدة."),
      align: "start",
      tint: false,
      image: photo(S ? "look" : "pitch-plain"),
      imageSide: "start",
      sizes: { title: 44 },
      button: S ? bi("SHOP RETRO", "تسوّق الكلاسيكية") : bi("SHOP NOW", "تسوّق الآن"),
      link: S ? type(TYPES.retro) : "products",
    },
  };

  const banner = (f: string, words: Partial<Banner>): Banner => ({ image: photo(f), variant: "photo", panel: "none", position: "center", buttonStyle: "filled", accent: HATTAF_BUTTON, eyebrow: NONE, title: NONE, text: NONE, button: NONE, link: "", titleColor: "#ffffff", textColor: "#ebebeb", eyebrowColor: "#c9c9c7", titleSize: 48, ...words });
  /* a wide picture that ends in a dark panel, the words on the panel */
  const offer: SectionConfig = {
    id: "offer",
    type: "banners",
    visible: true,
    settings: {
      height: "tall",
      items: [
        banner(S ? "offer" : "offer-plain", {
          position: "bottom-start",
          title: S ? bi("END OF SEASON SALE", "تخفيضات نهاية الموسم") : bi("NEW SEASON", "موسم جديد"),
          text: S ? bi("Shirts, kits and scarves at a lower price while they last.", "قمصان وأطقم وأوشحة بسعر أقل حتى نفاد الكمية.") : bi("See what this season brings.", "شاهد ما يحمله هذا الموسم."),
          /* (a store with no offers yet has no offers block to lead to) */
          button: S ? bi("SHOP OFFERS", "تسوّق العروض") : bi("SHOP NOW", "تسوّق الآن"),
          link: S ? "deals" : "products",
          titleSize: 64,
        }),
      ],
    },
  };

  const products: SectionConfig = { id: "products", type: "products", visible: true, ...(S ? { titleLook: { eyebrow: bi("NEW ARRIVALS", "المنتجات الجديدة") } } : {}), settings: { title: S ? bi("CHECK THE NEW ARRIVALS", "شاهد ما وصل حديثًا") : bi("OUR PRODUCTS", "منتجاتنا"), columns: 3, phoneColumns: 2, arrange: "rows", showFilters: !S, limit: 6 } };

  /* two panels side by side: words on dark, and a picture */
  const panels: SectionConfig = {
    id: "panels",
    type: "banners",
    visible: true,
    settings: {
      height: "normal",
      items: [
        banner("ink", { eyebrow: S ? bi("From the training ground", "من ملعب التدريب") : bi("New", "جديد"), title: S ? bi("WARM-UP ESSENTIALS", "أساسيات الإحماء") : bi("NEW ARRIVALS", "وصل حديثًا"), text: S ? bi("Quarter zips, tees and shorts for the cold half hour before kick-off.", "بلوزات وقمصان وشورتات لنصف الساعة البارد قبل البداية.") : bi("Take a look at our latest products.", "ألقِ نظرة على أحدث منتجاتنا."), button: bi("SHOP NOW", "تسوّق الآن"), link: S ? type(TYPES.training) : "products", buttonStyle: "filled", accent: "#1f1f1f" }),
        banner(S ? "crowd" : "crowd-plain", { title: S ? bi("UP TO 30% OFF", "خصم حتى 30%") : bi("SHOP EVERYTHING", "تسوّق كل المنتجات"), titleSize: 56, link: S ? "deals" : "products" }),
      ],
    },
  };

  const best: SectionConfig = { id: "best", type: "collection", visible: true, ...(S ? { titleLook: { eyebrow: bi("BEST SELLERS", "الأكثر مبيعًا") } } : {}), settings: { title: S ? bi("FAN FAVORITES", "مفضّلة المشجعين") : bi("OUR PICKS", "اختياراتنا"), productIds: S ? [-1, -13, -5, -8, -15, -3] : [], count: 3, columns: 3, phoneColumns: 1, arrange: "slide", link: "products" } };

  /* the badges of eight made-up teams, only in the sample */
  const team = (f: string, en: string, ar: string) => ({ image: `/demo/hattaf/team-${f}.svg`, label: bi(en, ar), link: "" });
  const teams: SectionConfig = {
    id: "teams",
    type: "tiles",
    visible: true,
    settings: {
      title: bi("TEAMS", "الفرق"),
      columns: 4,
      style: "logos",
      items: [team("aswar", "Aswar", "أسوار"), team("mirsa", "Mirsa", "مرساة"), team("nayzak", "Nayzak", "نيزك"), team("qimma", "Qimma", "قمة"), team("rimal", "Rimal", "رمال"), team("sada", "Sada", "صدى"), team("sanawbar", "Sanawbar", "صنوبر"), team("wamda", "Wamda", "ومضة")],
    },
  };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    bg: SLATE,
    settings: S
      ? {
          title: bi("WHAT FANS SAY", "ماذا يقول المشجعون"),
          source: "typed",
          items: [
            { name: L(bi("Majd K.", "مجد ك.")), text: L(bi("Washed it nine times and the number has not moved.", "غسلته تسع مرات والرقم لم يتحرك.")), stars: 5 },
            { name: L(bi("Lana R.", "لانا ر.")), text: L(bi("My son sleeps in the kids kit. I had to order a second one.", "ابني ينام بطقم الأطفال، فاضطررت إلى طلب طقم ثانٍ.")), stars: 5 },
            { name: L(bi("Yazan H.", "يزن ح.")), text: L(bi("The retro one is heavy, good for winter, too warm for August.", "القميص الكلاسيكي ثقيل، ممتاز للشتاء وحار في آب.")), stars: 4 },
          ],
        }
      : { title: bi("WHAT CUSTOMERS SAY", "ماذا يقول العملاء"), source: "ratings", items: [] },
  };

  /* one big story and four small ones */
  const story = (f: string, label: Bi, to: string, big = false) => ({ image: photo(f), label, link: to, ...(big ? { big: true } : {}) });
  const journal: SectionConfig = {
    id: "journal",
    type: "tiles",
    visible: true,
    titleLook: { eyebrow: bi("JOURNAL", "المدونة") },
    settings: {
      title: bi("FOOTBALL AND THE STAND", "الكرة والمدرج"),
      columns: 4,
      style: "classic",
      nameLook: "shade",
      items: [
        story("crowd", bi("WHY OUR FIRST SHIRT IS NUMBER 12", "لماذا يحمل قميصنا الأول الرقم ١٢"), hattafLink("twelfth"), true),
        story("tee", bi("MAKE A SHIRT LAST THE SEASON", "ليبقى القميص طوال الموسم"), hattafLink("care")),
        story("away", bi("THREE MEASUREMENTS THAT FIT", "ثلاثة قياسات لقميص يناسبك"), hattafLink("sizes")),
        story("press", bi("YOUR NAME ON THE BACK", "اسمك على الظهر"), hattafLink("printing")),
        story("look", bi("WHO WE ARE", "من نحن"), hattafLink("about")),
      ],
    },
  };

  /* the answers are his to write: without samples a row with no answer is not shown to customers */
  const questions: SectionConfig = {
    id: "questions",
    type: "faq",
    visible: true,
    settings: {
      title: bi("QUESTIONS & ANSWERS", "أسئلة وأجوبة"),
      firstOpen: false,
      items: S
        ? [
            { q: bi("DO THE SHIRTS RUN BIG OR SMALL?", "هل القمصان واسعة أم ضيقة؟"), a: bi("True to size, with a little room. The size guide has the centimeters.", "المقاس مطابق مع مساحة بسيطة. تجد السنتيمترات في دليل المقاسات.") },
            { q: bi("HOW LONG DOES A PRINTED SHIRT TAKE?", "كم يستغرق القميص المطبوع؟"), a: bi("One day more than a plain one.", "يومًا واحدًا أكثر من القميص العادي.") },
            { q: bi("CAN I EXCHANGE IT?", "هل يمكنني استبداله؟"), a: bi("Yes, within 14 days if it was not worn, washed or printed with a name.", "نعم، خلال ١٤ يومًا إذا لم يُلبس ولم يُغسل ولم يُطبع عليه اسم.") },
          ]
        : [
            { q: bi("HOW LONG DOES DELIVERY TAKE?", "كم يستغرق التوصيل؟"), a: NONE },
            { q: bi("HOW CAN I PAY?", "كيف يمكنني الدفع؟"), a: NONE },
            { q: bi("CAN I EXCHANGE AN ITEM?", "هل يمكنني استبدال المنتج؟"), a: NONE },
          ],
    },
  };

  const perks: SectionConfig = {
    id: "perks",
    type: "perks",
    visible: true,
    settings: {
      align: "center",
      border: "none",
      items: [
        { icon: "truck", title: S ? bi("FAST DELIVERY", "توصيل سريع") : bi("DELIVERY", "التوصيل"), desc: S ? bi("Order before 14:00 and it leaves today.", "اطلب قبل 14:00 ويخرج اليوم.") : bi("To your door.", "حتى باب بيتك.") },
        { icon: "shield", title: bi("SECURE PAYMENT", "دفع آمن"), desc: bi("Choose what suits you.", "اختر ما يناسبك.") },
        { icon: "chat", title: bi("HERE TO HELP", "جاهزون للمساعدة"), desc: S ? bi("Ask us about your size.", "اسألنا عن مقاسك.") : bi("Ask us before you buy.", "اسألنا قبل أن تشتري.") },
      ],
    },
  };

  const moment = (f: string, to: string) => ({ image: photo(f), label: NONE, link: to });
  const moments: SectionConfig = {
    id: "moments",
    type: "tiles",
    visible: true,
    settings: {
      title: bi("MATCH DAY MOMENTS", "لحظات يوم المباراة"),
      columns: 4,
      style: "classic",
      items: [moment("scarf-green", type(TYPES.scarves)), moment("ball-match", type(TYPES.balls)), moment("home", type(TYPES.shirts)), moment("ball-street", type(TYPES.balls))],
    },
  };

  /* the sign-up sits in the footer of every page */
  const letter: SectionConfig = {
    id: "letter",
    type: "newsletter",
    visible: true,
    settings: {
      title: bi("JOIN OUR NEWSLETTER", "اشترك في نشرتنا"),
      accentWord: NONE,
      text: bi("Hear about new arrivals first.", "اعرف بالجديد قبل غيرك."),
      button: bi("SUBSCRIBE", "اشترك"),
      placeholder: bi("E-mail", "البريد الإلكتروني"),
      thanks: bi("You are on the list. Thank you!", "تم اشتراكك. شكرًا لك!"),
      background: "",
      accent: "",
      buttonColor: HATTAF_BUTTON,
      inFooter: true,
    },
  };

  c.sections = [hero, deals, types, look, offer, products, panels, ...(S ? [teams] : []), best, reviews, ...(S ? [journal] : []), questions, perks, ...(S ? [moments] : []), letter];

  /* under a product and a category of the sample store (these blocks are never put on a merchant's store: they stay his) */
  if (S)
    c.pageBlocks = {
      product: [
        {
          id: "hattaf-product-rows",
          type: "faq",
          visible: true,
          settings: {
            title: bi("GOOD TO KNOW", "يهمّك أن تعرف"),
            firstOpen: false,
            items: [
              { q: bi("SIZE", "المقاس"), a: bi("True to size. Between two sizes, take the bigger one. The centimeters are in our size guide.", "المقاس مطابق. وإن كنت بين مقاسين فخذ الأكبر. السنتيمترات في دليل المقاسات.") },
              { q: bi("MATERIALS AND CARE", "القماش والعناية"), a: bi("Inside out, in cold water. Never iron the number.", "مقلوبًا وبماء بارد. ولا تكوِ الرقم أبدًا.") },
              { q: bi("DELIVERY AND EXCHANGES", "التوصيل والاستبدال"), a: bi("Within 14 days, not worn and with its tag on.", "خلال ١٤ يومًا، دون لبس وعليه بطاقته.") },
            ],
          },
        },
      ],
      category: [{ id: "hattaf-category-words", type: "ribbon", visible: true, settings: { items: [bi("LOUDER", "أعلى"), bi("TOGETHER", "معًا"), bi("UNTIL THE LAST MINUTE", "حتى آخر دقيقة")], background: HATTAF_INK, color: "#ffffff", motion: "move", speed: "slow", size: 32 } }],
    };
  return c;
}

/** The made-up kits a Hattaf preview is shown with (pictures in public/demo/hattaf). The designs and names are invented. */
export function hattafProducts(lang: Lang): StoreProduct[] {
  const L = (t: Bi) => (lang === "ar" ? t.ar : t.en);
  const pic = (f: string) => `/demo/hattaf/${f}.jpg`;
  const ADULT = ["S", "M", "L", "XL", "2XL"];
  const AGES = ["4-5", "6-7", "8-9", "10-11"];
  /* `stock`: how many of each size, in the order of `names` (none: a product with no sizes) */
  const mk = (n: number, photo: string, name: Bi, price: number, cat: Bi, words: Bi, stock: number[] | null, extra: Partial<StoreProduct> = {}, names = ADULT): StoreProduct => {
    const sizes = stock?.map((quantity, i) => ({ name: names[i], quantity }));
    return {
      id: -n,
      name: L(name),
      category: L(cat),
      price,
      sale: null,
      featured: true,
      quantity: sizes ? sizes.reduce((a, s) => a + s.quantity, 0) : 18,
      ...(sizes ? { sizes } : {}),
      hue: 150,
      brand: "Hattaf",
      image: pic(photo),
      images: [pic(photo)],
      description: L(words),
      ...extra,
    };
  };
  return [
    mk(1, "home", bi("ECHO HOME SHIRT", "قميص الصدى للأرض"), 28, TYPES.shirts, bi("Green rings that spread from the hip like a song through a stand. Light mesh, ribbed collar.", "حلقات خضراء تنتشر من الخصر كما تنتشر الأهزوجة في المدرج. قماش شبكي خفيف وياقة مضلّعة."), [5, 8, 7, 4, 2]),
    mk(2, "away", bi("SOUND WAVE AWAY SHIRT", "قميص الموجة للضيف"), 28, TYPES.shirts, bi("Cream, with one loud moment drawn across the chest. V-neck.", "كريمي، وعلى صدره لحظة صاخبة مرسومة. ياقة على شكل V."), [3, 6, 9, 5, 0]),
    mk(5, "mustard", bi("MUSTARD COLLAR SHIRT", "قميص الخردل بياقة"), 34, TYPES.retro, bi("Heavy cotton with a wide brown collar and three buttons. Number 5 on the back.", "قطن ثقيل بياقة بنية عريضة وثلاثة أزرار، والرقم 5 على الظهر."), [2, 4, 4, 0, 0]),
    mk(3, "night", bi("FLOODLIGHT THIRD SHIRT", "قميص الأضواء الثالث"), 30, TYPES.shirts, bi("Night blue with gold lights fading down from the shoulders.", "كحلي ليلي بأضواء ذهبية تخفت من الكتفين إلى الأسفل."), [4, 0, 3, 6, 3]),
    mk(10, "zip", bi("WARM-UP QUARTER ZIP", "بلوزة الإحماء بسحّاب"), 32, TYPES.training, bi("For the cold half hour before kick-off. Brushed inside.", "لنصف الساعة البارد قبل البداية. مبطّنة بنعومة."), [4, 5, 6, 3, 2]),
    mk(8, "kid", bi("ECHO KIDS SET", "طقم الصدى للأطفال"), 24, TYPES.kids, bi("Shirt and shorts, with a number 8 on the back and room to grow.", "قميص وشورت، والرقم 8 على الظهر ومساحة للنمو."), [3, 6, 5, 4], {}, AGES),
    mk(7, "brick", bi("BRICK PINSTRIPE SHIRT", "القميص القرميدي المقلّم"), 34, TYPES.retro, bi("Brick red with thin sand lines and a dark V-neck.", "أحمر قرميدي بخطوط رملية رفيعة وياقة داكنة على شكل V."), [3, 5, 2, 2, 0], { sale: 26 }),
    mk(11, "tee", bi("RED TRAINING TEE", "قميص التدريب الأحمر"), 15, TYPES.training, bi("Dries fast, survives everything. The one you will actually wear out.", "يجف بسرعة ويتحمّل كل شيء. هو الذي ستلبسه حتى يبلى."), [6, 7, 8, 6, 4], { sale: 10.5 }),
    mk(9, "kid-away", bi("SOUND WAVE KIDS SET", "طقم الموجة للأطفال"), 24, TYPES.kids, bi("Cream shirt and red shorts, easy to spot from the bench.", "قميص كريمي وشورت أحمر، تراه بسهولة من المقعد."), [0, 4, 6, 3], { sale: 19 }, AGES),
    mk(14, "scarf-red", bi("BAR SCARF, RED AND CREAM", "الوشاح المخطّط الأحمر"), 9, TYPES.scarves, bi("The old bar pattern on one side, two words on the other.", "الخطوط القديمة على وجه، وكلمتان على الوجه الآخر."), null, { sale: 7 }),
    mk(6, "petrol", bi("LONG-SLEEVE WINTER SHIRT", "قميص الشتاء بأكمام طويلة"), 38, TYPES.retro, bi("Petrol cotton, cream collar and thin lines at the waist.", "قطن بلون البترول وياقة كريمية وخطوط رفيعة عند الخصر."), [0, 3, 5, 4, 1]),
    mk(4, "keeper", bi("KEEPER SHIRT, LONG SLEEVES", "قميص الحارس بأكمام طويلة"), 32, TYPES.shirts, bi("Sky blue with sharp navy pieces, and soft pads at the elbows.", "أزرق سماوي بقطع كحلية حادة، وبطانة ناعمة عند المرفقين."), [0, 2, 4, 5, 2]),
    mk(12, "shorts", bi("GREEN MATCH SHORTS", "شورت المباراة الأخضر"), 14, TYPES.training, bi("Elastic waist with a cord, cream side panels, no pockets.", "خصر مطاطي برباط وجوانب كريمية، دون جيوب."), [5, 6, 6, 3, 2]),
    mk(13, "scarf-green", bi("TERRACE SCARF, GREEN", "وشاح المدرج الأخضر"), 9, TYPES.scarves, bi("Double knit, 150 cm, long enough to hold up with both hands.", "نسيج مزدوج بطول 150 سم، يكفي لترفعه بكلتا يديك."), null),
    mk(15, "ball-match", bi("MATCH BALL, SIZE 5", "كرة المباراة، مقاس 5"), 22, TYPES.balls, bi("Stitched panels and a true bounce on grass.", "ألواح مخيطة وارتداد ثابت على العشب."), null),
    mk(16, "ball-street", bi("STREET BALL, SIZE 5", "كرة الشارع، مقاس 5"), 16, TYPES.balls, bi("A thick skin for asphalt and concrete.", "غلاف سميك للأسفلت والباطون."), null, { quantity: 4 }),
  ];
}
