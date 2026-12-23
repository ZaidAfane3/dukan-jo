import type { Lang } from "../content";
import type { Bi, NavLink, SectionConfig, StorefrontConfig } from "./config";
import { defaultConfig } from "./config";
import { hadiyaLink } from "./hadiyaPages";
import type { StoreProduct } from "./useStoreData";

/* "Hadiya" (هدية, a gift): flowers and gifts, designed in Arabic first. A calm page in white, blush and dusty rose: a cover that is
   only a picture, a moving line of words, the categories, rows of products broken by blush bands, the occasions, a story beside
   a picture, tabs, one offer at a time, reasons to order, questions, and a light grey footer. Written only with what the store
   designer offers. Everything of this theme is in this file, hadiyaPages.ts and public/demo/hadiya: a fix for it never touches the
   designer, the default design or another theme.

   The sample shop's photos are free ones (CC0), chosen and graded to one mood: soft grey, off-white and greige walls, and a muted,
   warm cover (public/demo/hadiya/SOURCES.md). A merchant starts with a cover (cover-plain) and a story picture made by us, and
   replaces them with his own. With `samples` the made-up flower shop is filled in, and its menu opens its
   sample pages (ThemeInfo opensPages). Without them no words name flowers or promise an offer, and every link leads to a part
   of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

export const HADIYA_INK = "#231f1e";
/** The dusty rose of its bars, buttons and category cards, as in the reference (a hair deeper, so white words pass 3:1 on it) */
export const HADIYA_ROSE = "#b9877c";
export const HADIYA_BLUSH = "#fbf4f2";
const SALE = "#991b1b";
const FOOTER = "#f7f7f7";

/** What the sample shop sells, and the occasions it is given for: both are its categories */
const TYPES = { bouquets: bi("Bouquets", "باقات"), vases: bi("Vases", "مزهريات"), tulips: bi("Tulips", "توليب"), gifts: bi("Gifts", "هدايا"), plants: bi("Plants", "نباتات") };
const DAYS = { birthday: bi("Birthday", "عيد ميلاد"), wedding: bi("Wedding", "خطوبة وزواج"), baby: bi("New baby", "مولود جديد"), well: bi("Get well", "سلامات"), grad: bi("Graduation", "تخرّج"), thanks: bi("Thank you", "شكر") };
type Type = keyof typeof TYPES;
type Day = keyof typeof DAYS;

export function hadiyaConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/hadiya/${f}.jpg`;
  /* a link to a category of the sample shop (the preview builds the sample again when its language changes) */
  const cat = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;
  /* the quiet line under a section's title */
  const under = (en: string, ar: string) => ({ titleLook: { sub: bi(en, ar) } });

  c.theme = { ...c.theme, primary: HADIYA_ROSE, background: "#ffffff", text: HADIYA_INK, titleColor: "", radius: "none", font: "plex", headingFont: "plex", accent: HADIYA_ROSE, titleStyle: "bold", titleAlign: "start", hairlines: false, spacing: "airy", buttonShape: "slight", titleWeight: "medium", reveal: true, fx: ["buyStack", "phoneMenu", "ownInk", "flush", "plainOffers", "cartInk", "midTabs", "evenWords", "hadiya", "whiteInk"], sectionTitleSize: 40, buttonColor: HADIYA_ROSE, saleColor: SALE };
  c.texture = { pattern: "none", watermark: NONE };
  /* a blush bar with the name, the search, the account and the basket; the links in a row of their own under it */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, background: HADIYA_BLUSH };
  const list = (id: string, all: Record<string, Bi>): NavLink["menu"] => ({ kind: "links", look: "list", links: Object.entries(all).map(([k, t]) => ({ id: `${id}-${k}`, label: t, link: cat(t) })) });
  c.nav = {
    style: "button",
    searchLook: "icon",
    links: S
      ? [
          { ...bi("Flowers", "الورد والباقات"), to: "products", menu: list("hadiya-type", { bouquets: TYPES.bouquets, vases: TYPES.vases, tulips: TYPES.tulips }) },
          { ...bi("Occasions", "المناسبات"), to: "occasions", menu: list("hadiya-day", DAYS) },
          { ...TYPES.gifts, to: cat(TYPES.gifts) },
          { ...TYPES.plants, to: cat(TYPES.plants) },
          { ...bi("Journal", "المدونة"), to: hadiyaLink("journal") },
          { ...bi("Contact us", "اتصل بنا"), to: hadiyaLink("contact") },
        ]
      : [
          { ...bi("Categories", "الأقسام"), to: "products", menu: { kind: "categories", look: "list" } },
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Contact us", "اتصل بنا"), to: "footer" },
        ],
  };
  /* the phone menu lists the header's links, which already hold every category of the sample shop */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  /* his own logo shows as soon as he puts the theme on; the sample shop has none, so its name stands alone */
  c.identity = { ...c.identity, showLogo: !S, align: "start", nameSize: 30, nameColor: HADIYA_INK };
  c.announcement = { ...c.announcement, show: false };
  /* plain square photos, the name and the price under them; under the mouse the second photo fades in */
  c.cards = { ...c.cards, style: "flat", image: "square", info: "stack", add: "hover", showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: false, hoverImage: true, openPage: true, priceColor: "" };
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  c.productPage = { style: "classic", buyNow: true };
  c.categoryPage = { ...c.categoryPage, titleSize: 40, titleAlign: "start", rows: "start" };
  c.footer = { ...c.footer, style: "full", background: FOOTER, text: HADIYA_INK, showLogo: true, showLinks: true, showContact: true, showSocial: true, backToTop: true };
  c.footer.about = S ? bi("Flowers and gifts tied by hand, for every occasion.", "ورد وهدايا نربطها باليد، لكل مناسبة.") : NONE;
  const link = (id: string, label: Bi, to: string) => ({ id: `hadiya-${id}`, label, link: to, visible: true });
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "hadiya-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Useful links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store the second name is his own pages' column */
      links: [
        link("journal", bi("Journal", "المدونة"), hadiyaLink("journal")),
        link("about", bi("About us", "من نحن"), hadiyaLink("about")),
        link("contact", bi("Contact us", "اتصل بنا"), hadiyaLink("contact")),
        link("terms", bi("Terms", "الشروط والأحكام"), hadiyaLink("terms")),
        link("privacy", bi("Privacy", "سياسة الخصوصية"), hadiyaLink("privacy")),
      ],
    },
    {
      id: "hadiya-help",
      kind: "custom",
      visible: true,
      title: bi("Help", "المساعدة"),
      links: [
        link("faq", bi("Common questions", "الأسئلة الشائعة"), hadiyaLink("faq")),
        link("delivery", bi("Delivery", "التوصيل"), hadiyaLink("delivery")),
        link("returns", bi("Exchanges and returns", "الاستبدال والإرجاع"), hadiyaLink("returns")),
        link("care", bi("Flower care", "العناية بالورد"), hadiyaLink("care")),
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* only a picture, from edge to edge */
  const cover: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: { layout: "banner", fullWidth: true, height: "tall", textPos: "center", title: NONE, subtitle: NONE, button: NONE, link: "products", backgrounds: [{ kind: "image", color: "", image: photo(S ? "cover" : "cover-plain"), pos: { x: 0, y: 0, zoom: 1 } }], autoplay: false, seconds: 6, showCards: false, shade: false, orbs: false },
  };
  const line: SectionConfig = {
    id: "line",
    type: "ribbon",
    visible: true,
    settings: { items: S ? [bi("Tied by hand on the day it leaves", "نربطها باليد في يوم خروجها"), bi("Flowers for every occasion", "ورد لكل مناسبة"), bi("Delivered fresh to the door", "تصل نضرة حتى الباب")] : [bi("Welcome", "أهلًا بك"), bi("Chosen with care", "مختارة بعناية"), bi("New pieces are waiting for you", "الجديد بانتظارك")], background: HADIYA_ROSE, color: "#ffffff", motion: "move", speed: "slow", size: 16 },
  };
  /* on his store the first row fills from his own categories (auto); the occasions wait for his pictures */
  const tile = (f: string, t: Bi) => ({ image: photo(f), label: t, link: cat(t) });
  const types: SectionConfig = {
    id: "types",
    type: "tiles",
    visible: true,
    ...under("Everything we make, by kind", "كل ما نقدمه حسب النوع"),
    settings: { auto: true, title: bi("Categories", "التصنيفات"), columns: 5, style: "classic", nameLook: "label", items: S ? [tile("bridal", TYPES.bouquets), tile("peony-jug", TYPES.vases), tile("tulips-white", TYPES.tulips), tile("macarons", TYPES.gifts), tile("succulent", TYPES.plants)] : [] },
  };
  const fresh: SectionConfig = { id: "products", type: "products", visible: true, ...under("The newest pieces in the shop", "آخر ما وصل إلى المتجر"), settings: { title: bi("Latest products", "أحدث المنتجات"), columns: 4, phoneColumns: 2, arrange: "rows", showFilters: false, limit: 8 } };
  /* a pale rose band; on his store it shows the products he pins on the Products page */
  const pick = (id: string, title: Bi, sub: Bi, ids: number[], count: number, band: boolean, arrange: "rows" | "slide" = "rows"): SectionConfig => ({ id, type: "collection", visible: true, titleLook: { sub }, ...(band ? { bg: HADIYA_BLUSH } : {}), settings: { title, productIds: S ? ids : [], source: S ? "picked" : "pinned", count, columns: 4, phoneColumns: 2, arrange, link: "products" } });
  const loved = pick("loved", S ? bi("Quiet colours", "ألوان هادئة") : bi("Our picks for you", "اختياراتنا لك"), S ? bi("White, blush and soft green", "أبيض ووردي فاتح وأخضر هادئ") : bi("Pieces we like and recommend", "قطع نحبها وننصح بها"), [-2, -12, -6, -5], 4, true);
  const occasions: SectionConfig = {
    id: "occasions",
    type: "tiles",
    visible: true,
    ...under("Pick the day and we show you what suits it", "اختر المناسبة لترى ما يليق بها"),
    settings: { title: bi("What is the occasion?", "ما المناسبة؟"), columns: 6, style: "classic", nameLook: "shade", items: S ? (Object.keys(DAYS) as Day[]).map((k) => tile(`day-${k}`, DAYS[k])) : [] },
  };
  const story: SectionConfig = {
    id: "story",
    type: "text",
    visible: true,
    settings: {
      title: S ? bi("A bouquet says it for you", "باقة تقول ما تريد قوله") : bi("Chosen with care", "مختارة بعناية"),
      body: S
        ? bi("Our flowers arrive in the morning and are tied the same day. We mix open blooms with closed ones, so the bouquet keeps changing on the table for days.", "يصل وردنا صباحًا ونربطه في اليوم نفسه. نجمع الأزهار المتفتحة مع المغلقة، فتتغيّر الباقة على الطاولة يومًا بعد يوم.")
        : bi("We look at every piece ourselves before it goes on the shelf. Take your time, and ask us about anything.", "نعاين كل قطعة بأنفسنا قبل أن نعرضها. خذ وقتك، واسألنا عن أي شيء."),
      align: "start",
      tint: false,
      image: photo(S ? "story-jug" : "story"),
      imageSide: "start",
      ...(S ? { button: bi("About us", "من نحن"), link: hadiyaLink("about") } : {}),
    },
  };
  const tabs: SectionConfig = S
    ? {
        id: "tabs",
        type: "products",
        visible: true,
        settings: {
          title: NONE,
          columns: 4,
          phoneColumns: 2,
          arrange: "rows",
          showFilters: false,
          limit: 8,
          tabName: bi("Best sellers", "الأكثر مبيعًا"),
          source: "picked",
          productIds: [-3, -1, -9, -8, -10, -2, -4, -7],
          tabs: [
            { key: "hadiya-t1", label: bi("On sale", "منتجات مخفضة"), source: "picked", productIds: [-14, -15, -16, -17] },
            { key: "hadiya-t2", label: bi("Newest", "أحدث المنتجات"), source: "picked", productIds: [-4, -12, -13, -6] },
          ],
        },
      }
    : { id: "tabs", type: "discounts", visible: true, settings: { title: bi("On sale", "منتجات مخفضة"), count: 8, columns: 4, phoneColumns: 2, arrange: "rows" } };
  /* one product on a pale rose band */
  const offer = (id: string, f: string, side: "start" | "end", title: Bi, body: Bi, button: Bi, to: Bi): SectionConfig => ({ id, type: "text", visible: true, bg: HADIYA_BLUSH, settings: { title, body, align: "start", tint: false, image: photo(f), imageSide: side, button, link: cat(to) } });
  const offer1 = offer("offer-wrapped", "wrapped-2", "end", bi("Offer of the week", "عرض الأسبوع"), bi("Orange roses and pale carnations in soft brown paper. 32 JOD instead of 38.", "ورد برتقالي وقرنفل فاتح بورق بنّي هادئ. بـ ٣٢ دينارًا بدل ٣٨."), bi("See the bouquets", "شاهد الباقات"), TYPES.bouquets);
  const team = pick("team", bi("The team's favourites", "ما يحبه فريقنا"), bi("What we would take home ourselves", "ما نختاره لبيوتنا"), [-11, -5, -9, -3, -12, -1, -13, -10], 8, false);
  const offer2 = offer("offer-clay", "peony-clay-2", "start", bi("Vase and flowers together", "المزهرية مع وردها"), bi("Pink peonies in a clay vase that stays after them. 29 JOD instead of 34.", "فاوانيا وردية في مزهرية فخار تبقى بعدها. بـ ٢٩ دينارًا بدل ٣٤."), bi("See the vases", "شاهد المزهريات"), TYPES.vases);
  const collection: SectionConfig = {
    id: "little-gifts",
    type: "text",
    visible: true,
    settings: { title: bi("Little gifts", "هدايا صغيرة"), body: bi("Dried stems in a jar, a plant under glass or a few macarons, for a day that needs something light.", "أغصان مجففة في مرطبان، أو نبتة تحت الزجاج، أو حبات ماكرون، ليوم يكفيه شيء خفيف."), align: "start", tint: false, image: photo("small-gifts"), imageSide: "end", button: bi("Shop the gifts", "تسوّق الهدايا"), link: cat(TYPES.gifts) },
  };
  /* one question and a button, on the pale band */
  const ask: SectionConfig = { id: "ask", type: "text", visible: true, settings: { title: bi("Do you have a question? Write to us", "عندك سؤال؟ راسلنا الآن"), body: NONE, align: "center", tint: false, button: bi("Contact us", "اتصل بنا"), link: S ? hadiyaLink("contact") : "footer", styles: { body: { align: "center" } }, sizes: { title: 28 } } };
  const only = pick("only", bi("Only at our shop", "تجدها عندنا فقط"), bi("Arranged by us, piece by piece", "ننسّقها بأيدينا قطعة قطعة"), [-14, -15, -18, -16, -17, -7], 6, false, "slide");
  const reasons: SectionConfig = {
    id: "reasons",
    type: "perks",
    visible: true,
    settings: {
      align: "center",
      border: "none",
      cardBg: "#ffffff",
      items: S
        ? [
            { icon: "clock", title: bi("Tied the same day", "تُربط في يومها"), desc: NONE },
            { icon: "gift", title: bi("Wrapped as a gift", "مغلّفة كهدية"), desc: NONE },
            { icon: "shield", title: bi("Fresh or replaced", "نضرة أو نستبدلها"), desc: NONE },
            { icon: "chat", title: bi("We help you choose", "نساعدك في الاختيار"), desc: NONE },
          ]
        : [
            { icon: "gift", title: bi("Packed with care", "تغليف بعناية"), desc: NONE },
            { icon: "clock", title: bi("Easy to order", "طلب سهل"), desc: NONE },
            { icon: "chat", title: bi("We answer you", "نرد على أسئلتك"), desc: NONE },
          ],
    },
  };
  /* the title over the reasons, as the other sections have one */
  const why: SectionConfig = { id: "why", type: "text", visible: true, settings: { title: bi("Why order from us", "لماذا تطلب منا؟"), body: S ? bi("From the flower table to the door", "من طاولة الورد حتى الباب") : bi("What you can count on", "ما يمكنك الاعتماد عليه"), align: "start", tint: false, sizes: { title: 40 } } };
  /* the sample shop only: a merchant writes his own answers */
  const questions: SectionConfig = {
    id: "questions",
    type: "faq",
    visible: true,
    settings: {
      title: bi("Common questions", "الأسئلة الشائعة"),
      firstOpen: false,
      items: [
        { q: bi("How long does delivery take?", "كم يستغرق التوصيل؟"), a: bi("The same day inside the city if you order before 4 pm, and the next day elsewhere.", "في اليوم نفسه داخل المدينة إن طلبت قبل ٤ مساءً، وفي اليوم التالي لغيرها.") },
        { q: bi("Can you change the colours of a bouquet?", "هل يمكن تغيير ألوان الباقة؟"), a: bi("Yes, if the flowers are in season. Write the colour in the note for the store.", "نعم إن كان الورد في موسمه. اكتب اللون في ملاحظة المتجر.") },
        { q: bi("How long do the flowers last?", "كم يومًا يبقى الورد نضرًا؟"), a: bi("Five to eight days with clean water every two days.", "من خمسة إلى ثمانية أيام مع تبديل الماء كل يومين.") },
        { q: bi("Can I cancel my order?", "هل يمكنني إلغاء الطلب؟"), a: bi("Yes, until we start tying the bouquet.", "نعم، قبل أن نبدأ بربط الباقة.") },
      ],
    },
  };

  c.sections = S ? [cover, line, types, fresh, loved, occasions, story, tabs, offer1, team, offer2, collection, only, why, reasons, questions, ask] : [cover, line, types, fresh, loved, occasions, story, tabs, why, reasons, ask];
  return c;
}

/** The made-up flowers and gifts a Hadiya preview is shown with (pictures in public/demo/hadiya) */
export function hadiyaProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  const fresh = bi("New", "جديد");
  const mk = (n: number, f: string, types: Type[], days: Day[], price: number, name: Bi, notes: Bi, about: Bi, extra: Partial<StoreProduct> = {}): StoreProduct => {
    const cats = [...types.map((t) => L(TYPES[t])), ...days.map((d) => L(DAYS[d]))];
    return { id: -n, name: L(name), category: cats[0], categories: cats, price, sale: null, featured: true, quantity: 12, notes: L(notes), description: L(about), image: `/demo/hadiya/${f}.jpg`, images: [`/demo/hadiya/${f}.jpg`, `/demo/hadiya/${f}-2.jpg`], ...extra };
  };
  return [
    mk(1, "peony-jug", ["vases"], ["birthday", "wedding", "thanks"], 42, bi("Peonies in a green jug", "فاوانيا في إبريق أخضر"), bi("With the jug and a card to write on", "مع الإبريق وبطاقة تكتب عليها"), bi("Pink peonies, white flowers and small striped roses, tied with twine and set in a pale green metal jug. The card on the handle is blank, for your own words.", "فاوانيا وردية مع أزهار بيضاء وورد صغير مخطّط، مربوطة بخيط طبيعي في إبريق معدني أخضر فاتح. والبطاقة على المقبض فارغة لكلماتك.")),
    mk(2, "tulips-white", ["tulips", "bouquets"], ["wedding", "baby", "thanks"], 27, bi("White tulips", "توليب أبيض"), bi("A full bunch, still closed", "باقة ممتلئة قبل أن تتفتّح"), bi("White tulips cut while they are closed, so they open at your place. Keep them in a little cool water, away from the sun.", "توليب أبيض نقطفه وهو مغلق ليتفتّح عندك. ضعه في قليل من الماء البارد بعيدًا عن الشمس.")),
    mk(3, "roses-orange", ["bouquets"], ["birthday", "thanks", "grad"], 24, bi("Orange spray roses", "ورد برتقالي صغير"), bi("Several roses on each stem", "عدة وردات على كل ساق"), bi("Small orange roses, some open and some still buds, on branching stems. A bright bunch for a table by the window.", "ورد برتقالي صغير بعضه متفتّح وبعضه براعم على سيقان متفرّعة. باقة مشرقة لطاولة قرب النافذة.")),
    mk(4, "daisy-jar", ["vases"], ["well", "thanks"], 18, bi("Yellow daisies in a jar", "أقحوان أصفر في مرطبان"), bi("With a few lilac flowers", "مع أزهار ليلكية صغيرة"), bi("Yellow daisies and small lilac flowers in a plain glass jar. It needs little room and suits a kitchen or a desk.", "أقحوان أصفر مع أزهار ليلكية صغيرة في مرطبان زجاجي بسيط. لا يحتاج مكانًا كبيرًا ويناسب المطبخ أو المكتب."), { badge: L(fresh) }),
    mk(5, "rose-pot", ["plants"], ["thanks", "baby"], 16, bi("Little rose bush", "شجيرة ورد صغيرة"), bi("Pale pink buds, in its pot", "براعم وردية فاتحة في أصيصها"), bi("A small rose bush with pale pink buds. Give it a bright window and water it when the top of the soil is dry.", "شجيرة ورد صغيرة ببراعم وردية فاتحة. ضعها قرب نافذة مضيئة واسقها حين يجف سطح التربة.")),
    mk(6, "eucalyptus", ["vases"], ["grad", "well"], 14, bi("Eucalyptus with a card", "أوكالبتوس مع بطاقة"), bi("Green branches, blank card", "أغصان خضراء وبطاقة فارغة"), bi("A full bunch of eucalyptus in a glass, with a blank card clipped on. It dries well and stays green-grey for weeks.", "حزمة ممتلئة من أغصان الأوكالبتوس في كأس زجاجية، ومعها بطاقة فارغة بمشبك. تجفّ جيدًا وتبقى خضراء رمادية أسابيع.")),
    mk(7, "bridal", ["bouquets"], ["wedding"], 55, bi("Round bridal bouquet", "باقة عروس دائرية"), bi("Small pink roses, violet and white", "ورد وردي صغير مع بنفسجي وأبيض"), bi("Small pink roses, white buds and a few violet flowers with silver berries, tied in a tight round shape that is light to carry.", "ورد وردي صغير وبراعم بيضاء وبضع أزهار بنفسجية مع حبات فضية، مربوطة بشكل دائري متماسك وخفيف في اليد.")),
    mk(8, "tulips-pink", ["tulips"], ["birthday", "thanks"], 9, bi("Three pink tulips", "ثلاث زهرات توليب وردية"), bi("Sold as three stems", "تُباع ثلاث سيقان معًا"), bi("Three deep pink tulips with their leaves. A small thank you that fits in any glass you have at home.", "ثلاث زهرات توليب بلون وردي غامق مع أوراقها. شكر صغير يتسع له أي كأس في البيت.")),
    mk(9, "glass-yellow", ["vases"], ["birthday", "well", "grad"], 26, bi("Yellow bouquet in glass", "باقة صفراء في زجاجة طويلة"), bi("With its glass vase", "مع مزهريتها الزجاجية"), bi("Yellow chrysanthemums with coral-pink alstroemeria and green leaves, in a tall square glass vase.", "أقحوان أصفر كبير مع ألستروميريا بلون وردي مرجاني وأوراق خضراء، في مزهرية زجاجية مربعة وطويلة.")),
    mk(10, "succulent", ["plants"], ["grad", "well"], 12, bi("Green succulent", "نبتة عصارية خضراء"), bi("In a grey pot", "في أصيص رمادي"), bi("Thick pointed leaves in a plain grey pot. It asks for a bright window and very little water.", "أوراق سميكة مدببة في أصيص رمادي بسيط. تكفيها نافذة مضيئة وقليل جدًا من الماء.")),
    mk(11, "macarons", ["gifts"], ["birthday", "baby", "thanks"], 6, bi("Three macarons", "ثلاث حبات ماكرون"), bi("Yellow, coral and green", "صفراء ومرجانية وخضراء"), bi("Three soft macarons to send with a bouquet. Best eaten within three days.", "ثلاث حبات ماكرون طرية ترسلها مع الباقة. الأفضل أكلها خلال ثلاثة أيام.")),
    mk(12, "dried-stems", ["gifts"], ["thanks", "well"], 8, bi("Dried stems in a jar", "أغصان مجففة في مرطبان"), bi("Two stems and the jar", "غصنان مع المرطبان"), bi("Two dried flower heads in a small clear jar. Nothing to water: dust them gently now and then.", "زهرتان مجففتان في مرطبان شفاف صغير. لا تحتاجان إلى سقاية، ويكفي مسح الغبار بلطف من وقت لآخر."), { badge: L(fresh) }),
    mk(13, "glass-dome", ["plants", "gifts"], ["grad", "baby"], 22, bi("Little plant under glass", "نبتة صغيرة تحت الزجاج"), bi("Grey pot, glass dome, wooden base", "أصيص رمادي وغطاء زجاجي وقاعدة خشبية"), bi("A small green plant in a grey faceted pot, under a glass dome with a wooden base. Lift the dome for a while every week.", "نبتة خضراء صغيرة في أصيص رمادي مضلّع، تحت غطاء زجاجي على قاعدة خشبية. ارفع الغطاء قليلًا كل أسبوع.")),
    mk(14, "wrapped", ["bouquets"], ["birthday", "thanks"], 38, bi("Roses and carnations", "ورد برتقالي وقرنفل"), bi("Wrapped in soft brown paper", "بورق بنّي هادئ"), bi("Orange roses and pale carnations with long dark leaves, wrapped in soft brown paper and tied with a thin cord.", "ورد برتقالي وقرنفل فاتح مع أوراق طويلة داكنة، بورق بنّي هادئ مربوط بخيط رفيع."), { sale: 32 }),
    mk(15, "peony-clay", ["vases"], ["wedding", "thanks"], 34, bi("Pink peonies in clay", "فاوانيا وردية في فخار"), bi("With the clay vase", "مع مزهرية الفخار"), bi("Large pink peonies in a round clay vase that stays after them. They open wide within a day or two.", "فاوانيا وردية كبيرة في مزهرية فخار مستديرة تبقى بعدها. تتفتّح كاملة خلال يوم أو يومين."), { sale: 29 }),
    mk(16, "wild-jar", ["vases"], ["well", "birthday"], 19, bi("Garden flowers in a jar", "أزهار حديقة في مرطبان"), bi("Jar dressed in burlap and lace", "مرطبان بخيش ودانتيل"), bi("Pink and white cosmos, small yellow flowers and blue cornflowers in a jar dressed in burlap and a strip of lace.", "كوزموس وردي وأبيض مع أزهار صفراء صغيرة وعنبر أزرق، في مرطبان ملفوف بالخيش وشريط دانتيل."), { sale: 16 }),
    mk(17, "tulips-mixed", ["tulips", "bouquets"], ["birthday", "grad"], 30, bi("Mixed tulips in brown paper", "توليب ملوّن بورق بنّي"), bi("A big bunch in many colours", "باقة كبيرة بألوان كثيرة"), bi("Pink, white, purple, red and yellow tulips in one big bunch, wrapped in brown paper.", "توليب وردي وأبيض وبنفسجي وأحمر وأصفر في باقة كبيرة واحدة ملفوفة بورق بنّي."), { sale: 25 }),
    mk(18, "rose-macarons", ["gifts"], ["wedding", "baby"], 14, bi("Macarons with rose petals", "ماكرون ببتلات الورد"), bi("A bowl to share", "وعاء للمشاركة"), bi("Pale pink macarons sprinkled with dried petals, for the table on the day. Best eaten within three days.", "ماكرون وردي فاتح مرشوش ببتلات مجففة، لطاولة المناسبة. الأفضل أكله خلال ثلاثة أيام.")),
  ];
}
