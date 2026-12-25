import type { Lang } from "../content";
import type { Bi, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig, FREE_DELIVERY_AMOUNT } from "./config";
import { riwaqLink } from "./riwaqPages";
import type { StoreProduct } from "./useStoreData";

/* "Riwaq" (رِواق, an arcade or gallery): a calm, photo-led home page for home, craft and gift stores, written only with what
   the store designer offers (a framed cover, picture tiles with the name under them, centered product cards, one wide photo
   band, a story beside a picture, questions that open and close). White page, near-black text, beige panels, sharp corners, serif titles, red buttons and thin dark outlines.
   Everything of this theme is in this file, riwaqPages.ts and public/demo/riwaq: a fix for it never touches the designer,
   the default design or another theme.

   Its photos are public domain (CC0, sources in public/demo/riwaq/SOURCES.md). The cover, the photo band and the story picture
   come with it on a merchant's store too, as Mada's do: he replaces them with his own. With `samples` the products, the
   categories, the reviews and the words of a made-up ceramics store are filled in (previews). Without them no words name
   ceramics, as his store may sell anything, and every button leads to a part of the home page, so nothing is dead. */

const bi = (en: string, ar: string): Bi => ({ en, ar });

export const RIWAQ_INK = "#1f1d1a";
/* the button and sale color: white words on it read well (3.6 to 1, with the white words kept by theme.fx whiteInk) */
export const RIWAQ_RED = "#f84225";
const PAPER = "#ffffff";
const SAND = "#e6e2d9";

/** The sample store shows a newer photo of these (<name>-new.jpg); a merchant's store starts with the free one, as made-up photos are for the preview only */
export const NEW_PHOTOS = new Set(["cover", "story"]);

export function riwaqConfig(_lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/riwaq/${S && NEW_PHOTOS.has(f) ? `${f}-new` : f}.jpg`;

  c.theme = { ...c.theme, primary: RIWAQ_RED, background: PAPER, text: RIWAQ_INK, titleColor: "", radius: "none", font: "instrument", headingFont: "fraunces", accent: "#6b655b", titleStyle: "light", titleAlign: "center", hairlines: false, spacing: "airy", buttonShape: "slight", buttonText: "spaced", titleWeight: "regular", reveal: true, fx: ["riwaq", "whiteInk", "phoneMenu", "evenWords", "cartTable", "cartTitle", "cartNote", "cartWord"], buttonColor: RIWAQ_RED, saleColor: RIWAQ_RED };
  c.texture = { pattern: "none", watermark: bi("", "") };
  /* the sample store is written in both languages, so it has the language button; on a merchant's store the button follows
     his own store language */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true };
  /* the name in the middle, the links in a row under it */
  c.nav = {
    style: "links",
    place: "below",
    links: S
      ? [
          { ...bi("SHOP", "تسوّق"), to: "products" },
          { ...bi("COLLECTIONS", "المجموعات"), to: "collections" },
          { ...bi("ABOUT US", "قصتنا"), to: riwaqLink("about") },
          { ...bi("JOURNAL", "المدونة"), to: riwaqLink("journal") },
          { ...bi("CONTACT", "تواصل معنا"), to: riwaqLink("contact") },
        ]
      : [
          { ...bi("SHOP", "تسوّق"), to: "products" },
          { ...bi("CATEGORIES", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("OUR STORY", "قصتنا"), to: "story" },
          { ...bi("QUESTIONS", "الأسئلة"), to: "questions" },
          { ...bi("CONTACT", "تواصل معنا"), to: "footer" },
        ],
  };
  c.identity = { ...c.identity, showLogo: false, align: "center", nameColor: RIWAQ_RED };
  /* the amount is the store's own free delivery setting (FREE_DELIVERY_AMOUNT); a store without the offer shows no bar */
  c.announcement = { show: true, motion: "fade", seconds: 6, messages: [{ text: S ? bi("Order before 3 pm and it leaves the same day", "اطلب قبل ٣ مساءً ويخرج طلبك في اليوم نفسه") : bi(`Free delivery on orders over ${FREE_DELIVERY_AMOUNT}`, `توصيل مجاني للطلبات فوق ${FREE_DELIVERY_AMOUNT}`), link: "products", color: SAND, textColor: RIWAQ_INK }] };
  c.cards = { ...c.cards, style: "flat", image: "square", info: "center", add: "hover", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, hoverImage: true, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true };
  c.categoryPage = { ...c.categoryPage, titleAlign: "center", rows: "center" };
  c.productPage = { style: "classic" };
  c.footer = { ...c.footer, style: "full", background: PAPER, text: RIWAQ_INK, showLogo: true, showLinks: true, showContact: true, showSocial: true };
  c.footer.about = S ? bi("Pieces for the home, made slowly and used every day.", "قطع للمنزل، تُصنع على مهل وتُستعمل كل يوم.") : bi("", "");
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    {
      id: "riwaq-shop",
      kind: "custom",
      visible: true,
      title: bi("Shop", "تسوّق"),
      links: [
        { id: "riwaq-shop-all", label: bi("All products", "كل المنتجات"), link: "products", visible: true },
        { id: "riwaq-shop-new", label: bi("Our picks", "اختياراتنا"), link: "picks", visible: true },
      ],
    },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "riwaq-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "مساعدة"),
      links: [
        { id: "riwaq-help-faq", label: bi("Questions", "الأسئلة الشائعة"), link: riwaqLink("faq"), visible: true },
        { id: "riwaq-help-returns", label: bi("Exchanges", "الاستبدال"), link: riwaqLink("returns"), visible: true },
        { id: "riwaq-help-wholesale", label: bi("Wholesale", "البيع بالجملة"), link: riwaqLink("wholesale"), visible: true },
        { id: "riwaq-help-hours", label: bi("Store hours", "ساعات العمل"), link: riwaqLink("hours"), visible: true },
        { id: "riwaq-help-care", label: bi("Care guide", "دليل العناية"), link: riwaqLink("care"), visible: true },
        { id: "riwaq-help-contact", label: bi("Contact us", "تواصل معنا"), link: riwaqLink("contact"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      fullWidth: false,
      height: "normal",
      box: { height: 560 },
      textPos: "middle",
      eyebrow: bi("", ""),
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("Made slowly,\nused daily", "تصنع على مهل\nوتستعمل كل يوم") : bi("Good things,\nwell chosen", "أشياء جميلة\nمختارة بعناية"),
      subtitle: S ? bi("", "") : bi("New pieces, ready to order", "قطع جديدة جاهزة للطلب"),
      button: bi("SHOP NOW", "تسوّق الآن"),
      sizes: { title: 40 },
      link: "products",
      button2: bi("", ""),
      link2: "",
      backgrounds: [{ kind: "image", color: "", image: photo("cover"), pos: { x: 0, y: 0, zoom: 1 } }],
      autoplay: false,
      seconds: 6,
      showCards: false,
      orbs: false,
    },
  };

  const tile = (f: string, en: string, ar: string) => ({ image: photo(f), label: bi(en, ar), link: "products" });
  const collections: SectionConfig = {
    id: "collections",
    type: "tiles",
    visible: true,
    settings: { auto: true,
      title: bi("Collections", "المجموعات"),
      columns: 4,
      style: "classic",
      nameLook: "under",
      /* his own categories: without samples the row waits for his pictures (only the designer shows its place) */
      items: S ? [tile("cat-vases", "Vases", "مزهريات"), tile("cat-bowls", "Bowls", "أوعية"), tile("cat-cups", "Cups", "أكواب"), tile("cat-candles", "Candles", "شموع")] : [],
    },
  };

  const products: SectionConfig = { id: "products", type: "products", visible: true, settings: { title: S ? bi("On the shelf now", "على الرف الآن") : bi("Our products", "منتجاتنا"), columns: 3, phoneColumns: 2, arrange: "rows", showFilters: true, limit: 6 } };

  const craft: SectionConfig = {
    id: "craft",
    type: "banners",
    visible: true,
    settings: {
      height: "normal",
      items: [
        {
          image: photo("craft"),
          eyebrow: bi("How we work", "كيف نعمل"),
          title: bi("Care in every detail", "عناية في كل تفصيل"),
          text: S ? bi("From wet clay to the last glaze, one maker per piece.", "من الطين الرطب حتى آخر طبقة تزجيج، صانع واحد لكل قطعة.") : bi("Every product here is one we chose ourselves.", "كل منتج هنا اخترناه بأنفسنا."),
          button: bi("SHOP NOW", "تسوّق الآن"),
          link: "products",
          variant: "photo",
          panel: "none",
          position: "center",
          buttonStyle: "filled",
          accent: RIWAQ_RED,
          titleColor: "#ffffff",
          eyebrowColor: SAND,
          textColor: "#ffffff",
          titleSize: 48,
        },
      ],
    },
  };

  /* three picked products (on his store he picks his own; until then only the designer shows it) */
  const picks: SectionConfig = { id: "picks", type: "collection", visible: true, settings: { title: bi("Our picks", "اختياراتنا"), productIds: S ? [-7, -8, -9] : [], count: 3, columns: 3, link: "products" } };

  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("One shelf and a kiln", "رفّ واحد وفرن فخار") : bi("Our story", "قصتنا"),
      body: S ? bi("That is how we started. Today we work with small workshops across the country, and we still try every piece at our own table first.", "هكذا بدأنا. واليوم نعمل مع ورش صغيرة في أنحاء البلاد، وما زلنا نجرّب كل قطعة على مائدتنا أولًا.") : bi("We choose each product with care and answer your questions ourselves. Have a look around, and write to us if you need help.", "نختار كل منتج بعناية ونرد على أسئلتكم بأنفسنا. تصفّحوا على مهلكم، واكتبوا لنا إن احتجتم إلى مساعدة."),
      align: "start",
      tint: false,
      image: photo("story"),
      imageSide: "end",
      sizes: { title: 32 },
      button: S ? bi("READ MORE", "اقرأ المزيد") : bi("SHOP NOW", "تسوّق الآن"),
      link: S ? riwaqLink("about") : "products",
    },
  };

  /* made-up reviews only in the sample; on his store the block shows his customers' real ratings */
  const reviews: SectionConfig = {
    id: "reviews",
    type: "reviews",
    visible: true,
    settings: S
      ? {
          title: bi("Kind words", "كلمات طيبة"),
          source: "typed",
          items:
            _lang === "ar"
              ? [
                  { name: "دانا ر.", text: "الأوعية أجمل من الصور، ووصلت مغلّفة بعناية.", stars: 5 },
                  { name: "يزن ح.", text: "صار فنجاني المفضل كل صباح.", stars: 5 },
                  { name: "سمر أ.", text: "أهديت أختي مزهرية وأحبّتها كثيرًا.", stars: 4 },
                ]
              : [
                  { name: "Dana R.", text: "The bowls are lovelier than the photos, and they came carefully wrapped.", stars: 5 },
                  { name: "Yazan H.", text: "It has become my cup every single morning.", stars: 5 },
                  { name: "Samar A.", text: "I gave my sister a vase and she loves it.", stars: 4 },
                ],
        }
      : { title: bi("Kind words", "كلمات طيبة"), source: "ratings", items: [] },
  };

  /* the answers are his to write: without samples a row with no answer is not shown to customers */
  const questions: SectionConfig = {
    id: "questions",
    type: "faq",
    visible: true,
    settings: {
      title: bi("Good to know", "معلومات تهمّك"),
      firstOpen: false,
      items: S
        ? [
            { q: bi("How long does delivery take?", "كم يستغرق التوصيل؟"), a: bi("1 to 2 working days in Amman, and 2 to 4 in the other cities.", "من يوم إلى يومي عمل في عمّان، ومن يومين إلى أربعة في باقي المدن.") },
            { q: bi("Can I exchange a piece?", "هل يمكنني استبدال قطعة؟"), a: bi("Yes, within 14 days if it is unused and in its packaging.", "نعم، خلال ١٤ يومًا إذا كانت غير مستعملة وفي تغليفها.") },
            { q: bi("Do you wrap gifts?", "هل تغلّفون الهدايا؟"), a: bi("Yes. Write it in the order notes.", "نعم. اكتب ذلك في ملاحظات الطلب.") },
          ]
        : [
            { q: bi("How long does delivery take?", "كم يستغرق التوصيل؟"), a: bi("", "") },
            { q: bi("How can I pay?", "كيف يمكنني الدفع؟"), a: bi("", "") },
            { q: bi("How do I reach you?", "كيف أتواصل معكم؟"), a: bi("", "") },
          ],
    },
  };

  const newsletter: SectionConfig = {
    id: "newsletter",
    type: "newsletter",
    visible: true,
    settings: {
      title: bi("Letters from the store", "رسائل من المتجر"),
      accentWord: bi("", ""),
      text: bi("New pieces and quiet offers, now and then.", "قطع جديدة وعروض هادئة، من حين لآخر."),
      button: bi("SIGN ME UP", "سجّلني"),
      placeholder: bi("Your email", "بريدك الإلكتروني"),
      thanks: bi("Thank you! Talk to you soon.", "شكرًا لك! نراك قريبًا."),
      background: SAND,
      accent: RIWAQ_RED,
      buttonColor: RIWAQ_RED,
    },
  };

  c.sections = [hero, products, picks, craft, collections, story, reviews, questions, newsletter];
  return c;
}

const CLOSE = new Set(["vase-white", "cups-rustic", "bowls-blue", "mug-black", "vase-ribbed", "cups-white"]);

/** The made-up pieces a Riwaq preview is shown with (photos in public/demo/riwaq). 7 to 10 are the picks. */
export function riwaqProducts(lang: Lang): StoreProduct[] {
  const L = (en: string, ar: string) => (lang === "ar" ? ar : en);
  const vases: [string, string] = ["Vases", "مزهريات"];
  const bowls: [string, string] = ["Bowls", "أوعية"];
  const cups: [string, string] = ["Cups", "أكواب"];
  const candles: [string, string] = ["Candles", "شموع"];
  const mk = (n: number, photo: string, en: string, ar: string, price: number, cat: [string, string], hue: number, extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(en, ar),
    category: L(...cat),
    price,
    sale: null,
    featured: true,
    quantity: 14,
    hue,
    image: `/demo/riwaq/${photo}.jpg`,
    /* a closer look, shown under the mouse and on the product page */
    ...(CLOSE.has(photo) ? { images: [`/demo/riwaq/${photo}.jpg`, `/demo/riwaq/${photo}-close.jpg`] } : {}),
    ...extra,
  });
  return [
    mk(1, "vase-white", "Garden vase", "مزهرية الحديقة", 18, vases, 90, { badge: L("New", "جديد") }),
    mk(2, "cups-rustic", "Rustic cup set", "طقم أكواب ريفي", 22, cups, 30),
    mk(3, "bowls-blue", "Blue blossom bowl", "وعاء الزهر الأزرق", 12, bowls, 220, { sale: 9 }),
    mk(4, "candle-tin", "Wood wick candle", "شمعة بفتيل خشبي", 9.5, candles, 35),
    mk(5, "mug-black", "Night mug", "كوب الليل", 7, cups, 20),
    mk(6, "vase-ribbed", "Ribbed vase", "مزهرية مضلّعة", 16, vases, 210),
    mk(7, "cups-white", "White cup pair", "كوبان أبيضان", 14, cups, 50),
    mk(8, "cup-saucer", "Coffee cup and saucer", "فنجان قهوة مع صحن", 8, cups, 30),
    mk(9, "candle-jar", "Reading candle", "شمعة القراءة", 11, candles, 120, { badge: L("New", "جديد") }),
    mk(10, "spoons-wood", "Olive wood spoons", "ملاعق خشب الزيتون", 6.5, bowls, 30, { quantity: 3 }),
    mk(11, "cat-bowls", "Patterned bowl trio", "ثلاثية الأوعية المنقوشة", 26, bowls, 340, { sale: 21 }),
    mk(12, "cat-candles", "Pillar candle set", "طقم شموع أسطوانية", 15, candles, 25),
  ];
}
