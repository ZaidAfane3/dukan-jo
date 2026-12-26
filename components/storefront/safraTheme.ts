import type { Lang } from "../content";
import type { Banner, Bi, Perk, SectionConfig, StorefrontConfig, Tile } from "./config";
import { defaultConfig } from "./config";
import { safraFaq, safraLink } from "./safraPages";
import type { StoreProduct } from "./useStoreData";

/* "Safra" (سفرة, a trip): a shop of trips, stays and travel services. A green bar with the social accounts over a white header,
   a rounded cover whose photos change, white cards with a square photo, a line for the place and a full dark button, square
   photos of countries under an even veil, tabs in the middle, a pale band beside a photo, a green card half photo and half
   words, green opening-hours boxes, services in white cards on green, the coming trips as calendar pages, a message form on a
   pale band and a light centered footer.
   Everything of this theme is in this file, safraPages.ts and public/demo/safra: a fix for it never touches the designer, the
   default design or another theme.

   Its photos are listed in public/demo/safra/SOURCES.md (all of them CC0). With `samples` the trips, the countries, the hours,
   the dates and the words of a made-up travel shop are filled in, and its menu opens its sample pages (ThemeInfo opensPages).
   Without them the cover and two photo blocks come along for him to replace, the rest fills from his own products and
   categories, no words promise anything, and every link leads to a part of the home page. */

const bi = (en: string, ar: string): Bi => ({ en, ar });
const NONE = bi("", "");

/* a theme's own colours: the merchant can change each of them in the store designer */
export const SAFRA_INK = "#2c2c2c";
const WHITE = "#ffffff";
const TEXT = "#231f1e";
/** The bar above the header and the darkest band */
const PINE = "#314f45";
/** The green of the boxes, the half card and the services band */
const GREEN = "#4b6d63";
const PALE = "#ecf2f2";
const TEAL = "#7ac1b3";
const GREY = "#f3f4f6";
/** The kinds of trips and services of the sample shop */
const TYPES = { abroad: bi("Trips abroad", "رحلات دولية"), home: bi("Trips in Jordan", "رحلات داخلية"), stays: bi("Stays", "إقامات"), fun: bi("Activities", "أنشطة"), help: bi("Travel services", "خدمات السفر") };

/** The sample store shows a newer photo of these (<name>-new.jpg); a merchant's store starts with the free one, as made-up photos are for the preview only */
export const NEW_PHOTOS = new Set(["cover-1", "cover-2", "cover-3"]);

export function safraConfig(lang: Lang, o: { samples: boolean; storeName?: string }): StorefrontConfig {
  const c = JSON.parse(JSON.stringify(defaultConfig)) as StorefrontConfig;
  const S = o.samples;
  const photo = (f: string) => `/demo/safra/${S && NEW_PHOTOS.has(f) ? `${f}-new` : f}.jpg`;
  const drawn = (f: string) => `/demo/safra/${f}.png`;
  /* a link to one of the sample kinds (the preview builds the sample again when its language changes) */
  const type = (t: Bi) => `cat:${lang === "ar" ? t.ar : t.en}`;

  c.theme = { ...c.theme, primary: SAFRA_INK, background: WHITE, text: TEXT, titleColor: TEXT, radius: "md", font: "plex", headingFont: "plex", accent: GREEN, titleStyle: "bold", titleWeight: "medium", titleAlign: "center", hairlines: true, spacing: "normal", reveal: false, fx: ["buyStack", "addToast", "phoneMenu", "ownInk", "zoom", "corners6", "squareForms", "midTabs", "veilNames", "noViewAll", "midFooter", "flush", "plainOffers", "cartInk", "twoLineNames", "evenWords", "safra", "cartTable", "cartPick"], sectionTitleSize: 30, saleColor: TEXT };
  c.texture = { pattern: "none", watermark: NONE };
  /* white, and it stays in view; its menu button is on phones only (fx phoneMenu). The sample shop is written in both languages, so it has the language button; on a merchant's
     store the button follows his own store language */
  c.header = { ...c.header, showMenu: false, showSearch: true, showUser: true, showCart: true, showLanguage: S, ...(S ? { storeLanguage: "both" as const } : {}), sticky: true, background: WHITE, text: "#000000" };
  c.nav = {
    style: "links",
    searchLook: "icon",
    links: S
      ? [
          { ...TYPES.abroad, to: type(TYPES.abroad) },
          { ...TYPES.home, to: type(TYPES.home) },
          { ...TYPES.stays, to: type(TYPES.stays) },
          { ...TYPES.fun, to: type(TYPES.fun) },
          { ...TYPES.help, to: type(TYPES.help) },
        ]
      : [
          { ...bi("Shop", "تسوّق"), to: "products" },
          { ...bi("Categories", "الأقسام"), to: "products", menu: { kind: "categories", pictures: true } },
          { ...bi("Our picks", "اختياراتنا"), to: "latest" },
          { ...bi("Contact us", "تواصل معنا"), to: "contact" },
        ],
  };
  /* the sample's menu links are its categories, so its side menu does not list them twice */
  if (S) c.drawer = { ...c.drawer, items: c.drawer.items.map((x) => (x.kind === "categories" ? { ...x, visible: false } : x)) };
  c.identity = { ...c.identity, showLogo: false, align: "start", nameSize: 28 };
  c.announcement = { show: true, motion: "fade", seconds: 5, social: true, messages: [{ text: S ? bi("Trips and stays, planned with you", "رحلات وإقامات نرتّبها معك") : bi("Welcome to our store", "أهلًا بك في متجرنا"), link: "", color: PINE, textColor: WHITE }] };
  /* white cards with a soft shadow: a square photo, the name, the short line (here the place and the time), the price and a
     wide button */
  c.cards = { ...c.cards, style: "shadow", image: "square", info: "stack", add: "wide", addColor: SAFRA_INK, showName: true, showCategory: false, showPrice: true, showOldPrice: true, showBadge: true, showStock: false, showHeart: false, showAdd: true, showNotes: false, showShort: true, hoverImage: false, openPage: true, priceColor: TEXT };
  /* the basket is a page of its own; adding shows a small box */
  c.cart = { style: "luxe", full: true, page: true, after: "box" };
  /* the sample's product page has "Buy it now" and no opening hours (they are for the home page) */
  c.productPage = { style: "classic", buyNow: true, ...(S ? { off: ["perks" as const] } : {}) };
  c.categoryPage = { ...c.categoryPage, titleSize: 24, titleAlign: "start", rows: "start", ...(S ? { filters: false } : {}) };
  c.footer = { ...c.footer, style: "full", background: "#fbfbfb", text: "#666666", showLogo: true, showLinks: true, showContact: true, showSocial: true, showPays: true, backToTop: false, sizes: { title: 18, text: 16 } };
  c.footer.about = S ? bi("Trips in Jordan and abroad, stays and travel services.", "رحلات داخل الأردن وخارجه، وإقامات، وخدمات سفر.") : NONE;
  c.footer.columns = [
    { id: "about", kind: "about", visible: true },
    {
      id: "safra-shop",
      kind: "custom",
      visible: !S,
      title: bi("Shop", "تسوّق"),
      links: [
        { id: "safra-shop-all", label: bi("All products", "كل المنتجات"), link: "products", visible: true },
        { id: "safra-shop-contact", label: bi("Contact us", "تواصل معنا"), link: "contact", visible: true },
      ],
    },
    /* sample pages: on his store each goes to his own page of the same kind, or is left out (see mergeFooter in themes.ts) */
    {
      id: "safra-links",
      kind: "custom",
      visible: true,
      title: S ? bi("Important links", "روابط مهمة") : bi("Store links", "روابط المتجر"), /* on his store "Important links" is his own pages' column */
      links: [
        { id: "safra-links-journal", label: bi("Journal", "المدونة"), link: safraLink("journal"), visible: true },
        { id: "safra-links-about", label: bi("About us", "من نحن"), link: safraLink("about"), visible: true },
        { id: "safra-links-booking", label: bi("How to book", "طريقة الحجز"), link: safraLink("booking"), visible: true },
        { id: "safra-links-changes", label: bi("Changes and refunds", "التعديل والاسترجاع"), link: safraLink("changes"), visible: true },
        { id: "safra-links-faq", label: bi("Questions", "الأسئلة الشائعة"), link: safraLink("faq"), visible: true },
        { id: "safra-links-contact", label: bi("Contact us", "تواصل معنا"), link: safraLink("contact"), visible: true },
      ],
    },
    { id: "pages", kind: "pages", visible: false },
    { id: "contact", kind: "contact", visible: true },
    { id: "social", kind: "social", visible: true },
    { id: "licenses", kind: "licenses", visible: true },
  ];

  /* ---- the cover: a rounded picture that changes, each with its own words ---- */
  const hero: SectionConfig = {
    id: "hero",
    type: "hero",
    visible: true,
    settings: {
      layout: "banner",
      textPos: "middle",
      box: { height: 440 },
      orbs: false,
      /* a title in both languages, never a copy of the store name (that would stay behind when he renames the store) */
      title: S ? bi("Your next trip starts here", "رحلتك القادمة تبدأ من هنا") : bi("Discover what is new", "اكتشف الجديد"),
      subtitle: S ? bi("Choose the place, and we take care of the road, the stay and the guide.", "اختر المكان، وعلينا الطريق والإقامة والمرشد.") : bi("Take a look at what we have.", "ألقِ نظرة على ما لدينا."),
      button: S ? bi("See the trips", "شاهد الرحلات") : bi("Shop now", "تسوّق الآن"),
      link: "products",
      backgrounds: [
        { kind: "image", color: "", image: photo("cover-1"), pos: { x: 0, y: 0, zoom: 1 } },
        { kind: "image", color: "", image: photo("cover-2"), pos: { x: 0, y: 0, zoom: 1 }, ...(S ? { title: bi("Days in the desert", "تجارب الصحراء"), subtitle: bi("Red sand, tea on the fire and a quiet night.", "رمل أحمر وشاي على النار وليلة هادئة."), button: bi("Book now", "احجز الآن"), link: type(TYPES.home) } : {}) },
        { kind: "image", color: "", image: photo("cover-3"), pos: { x: 0, y: 0, zoom: 1 }, ...(S ? { title: bi("Among the lakes", "بين البحيرات"), subtitle: bi("Nine days of walks, forests and clear water.", "تسعة أيام من المشي والغابات والماء الصافي."), button: bi("See the trips abroad", "شاهد الرحلات الدولية"), link: type(TYPES.abroad) } : {}) },
      ],
      autoplay: true,
      seconds: 5,
      showCards: false,
      colors: { title: WHITE, subtitle: WHITE, button: "#013b2c" },
      sizes: { title: 44, subtitle: 18, button: 15 },
    },
  };

  /* ---- three cards side by side. On his store: the products he pinned (it waits until he pins some) ---- */
  const latest: SectionConfig = {
    id: "latest",
    type: "collection",
    visible: true,
    settings: { title: S ? bi("Latest destinations", "أحدث الوجهات") : bi("Picked for you", "مختارة لك"), ...(S ? {} : { source: "pinned" as const }), productIds: S ? [-20, -5, -7] : [], count: S ? 3 : 6, columns: 3, phoneColumns: 1, arrange: "rows" },
  };

  /* ---- square photos with the name in the middle of an even veil. On his store: his own categories ---- */
  const place = (f: string, label: Bi, text: Bi, t: Bi): Tile => ({ image: photo(f), label, text, link: type(t) });
  const places: SectionConfig = {
    id: "places",
    type: "tiles",
    visible: true,
    settings: {
      auto: true,
      title: S ? NONE : bi("Shop by category", "تسوّق حسب القسم"),
      columns: 3,
      style: "classic",
      nameLook: "shade",
      items: S
        ? [
            place("tile-jordan", bi("Jordan", "الأردن"), bi("Day trips and camps", "رحلات يومية ومخيمات"), TYPES.home),
            place("tile-canada", bi("Canada", "كندا"), bi("9 days", "٩ أيام"), TYPES.abroad),
            place("tile-iceland", bi("Iceland", "آيسلندا"), bi("8 days", "٨ أيام"), TYPES.abroad),
            place("tile-greece", bi("Greece", "اليونان"), bi("6 days", "٦ أيام"), TYPES.abroad),
            place("tile-spain", bi("Spain", "إسبانيا"), bi("7 days", "٧ أيام"), TYPES.abroad),
            place("tile-namibia", bi("Namibia", "ناميبيا"), bi("10 days", "١٠ أيام"), TYPES.abroad),
          ]
        : [],
    },
  };

  /* ---- his products in rows; in the sample with tabs in the middle ---- */
  const products: SectionConfig = {
    id: "products",
    type: "products",
    visible: true,
    settings: {
      title: S ? NONE : bi("Our products", "منتجاتنا"),
      columns: 3,
      phoneColumns: 1,
      arrange: "rows",
      showFilters: false,
      ...(S
        ? {
            limit: 6,
            source: "picked" as const,
            productIds: [-10, -11, -12, -1, -14, -15],
            tabName: bi("Most booked", "الأكثر حجزًا"),
            tabs: [
              { key: "safra-t1", label: bi("In nature", "وسط الطبيعة"), source: "picked" as const, productIds: [-3, -4, -5, -6, -8, -17] },
              { key: "safra-t2", label: bi("Adventure", "مغامرات"), source: "picked" as const, productIds: [-14, -15, -16, -2, -1, -9] },
            ],
          }
        : { limit: 12 }),
    },
  };

  /* ---- a photo beside a few words on a pale band ---- */
  const night: SectionConfig = {
    id: "night",
    type: "text",
    visible: true,
    bg: PALE,
    settings: {
      title: S ? bi("A camp night under the stars", "ليلة تخييم تحت النجوم") : bi("Need help choosing?", "تحتاج مساعدة في الاختيار؟"),
      body: S ? bi("Tents, dinner and a fire, every Thursday.", "خيام وعشاء وجلسة نار، كل خميس.") : bi("Write to us and tell us what you are looking for.", "اكتب لنا وأخبرنا عمّا تبحث عنه."),
      align: "center",
      tint: false,
      image: photo("night"),
      imageSide: "start",
      button: S ? bi("Book now", "احجز الآن") : bi("Write to us", "اكتب لنا"),
      link: S ? type(TYPES.home) : "contact",
      sizes: { title: 30, body: 18 },
    },
  };

  /* ---- a light box about paying (sample only: it is the sample shop's own rule) ---- */
  const parts: SectionConfig = {
    id: "parts",
    type: "text",
    visible: true,
    settings: { title: bi("Pay in two parts", "ادفع على دفعتين"), body: bi("Half when you book, and half a week before you travel.", "نصف المبلغ عند الحجز، والنصف الآخر قبل السفر بأسبوع."), align: "start", tint: true, width: "full", sizes: { title: 26, body: 20 } },
  };

  const stays: SectionConfig = { id: "stays", type: "collection", visible: true, settings: { title: bi("Places to stay", "إقامات مختارة"), productIds: [-10, -13, -11], count: 3, columns: 3, phoneColumns: 1, arrange: "rows", link: type(TYPES.stays) } };

  /* ---- a green card, half words and half photo ---- */
  const season: SectionConfig = {
    id: "season",
    type: "hero",
    visible: true,
    settings: {
      layout: "split",
      photo: photo("lake"),
      photoSide: "end",
      photoPos: { x: 0, y: 0, zoom: 1 },
      panelColor: GREEN,
      orbs: false,
      title: S ? bi("Summer destinations", "وجهات الصيف") : bi("Something for every season", "لكل موسم ما يناسبه"),
      subtitle: S
        ? bi("When the heat reaches Amman, the mountain lakes are at their best. Walk in the morning, swim at noon if you do not mind cold water, and sit by the fire at night. We travel in small groups and leave time to do nothing.", "حين يشتد الحر في عمّان تكون بحيرات الجبال في أجمل أوقاتها. مشي في الصباح، وسباحة عند الظهر لمن لا يخاف الماء البارد، وجلسة حول النار ليلًا. نسافر في مجموعات صغيرة ونترك وقتًا للراحة.")
        : bi("See what we have now, all in one place.", "شاهد ما لدينا الآن، في مكان واحد."),
      button: S ? bi("See the destinations", "عرض الوجهات") : bi("See the products", "شاهد المنتجات"),
      link: S ? type(TYPES.abroad) : "products",
      backgrounds: [{ kind: "color", color: GREEN, image: "" }],
      autoplay: false,
      seconds: 5,
      showCards: false,
      colors: { title: WHITE, subtitle: WHITE, button: "#013b2c" },
      sizes: { title: 30, subtitle: 16, button: 16 },
    },
  };

  /* ---- three photos with a word on each (sample only) ---- */
  const word = (n: number, title: Bi, t: Bi): Banner => ({ image: photo(`strip-${n}`), title, text: NONE, button: NONE, link: type(t), variant: "photo", panel: "none", position: "center", titleColor: WHITE, titleSize: 30 });
  const moods: SectionConfig = { id: "moods", type: "banners", visible: true, settings: { height: "normal", items: [word(1, bi("Adventure", "مغامرات"), TYPES.fun), word(2, bi("Rest", "راحة واستجمام"), TYPES.stays), word(3, bi("Discovery", "اكتشاف"), TYPES.abroad)] } };

  /* ---- a band's title, its boxes and its last line: three blocks of one colour (sample only) ---- */
  const head = (id: string, bg: string, title: Bi): SectionConfig => ({ id, type: "text", visible: true, bg, settings: { title, body: NONE, align: "center", tint: false, sizes: { title: 30 } } });
  const tail = (id: string, bg: string, body: Bi): SectionConfig => ({ id, type: "text", visible: true, bg, settings: { title: NONE, body, align: "center", tint: false, sizes: { body: 16 } } });
  const box = (icon: string, title: Bi, desc: Bi): Perk => ({ icon: "image", image: drawn(icon), title, desc });
  const boxes = (id: string, bg: string, cardBg: string, align: "start" | "center", items: Perk[]): SectionConfig => ({ id, type: "perks", visible: true, bg, settings: { align, cardBg, border: "none", items } });

  const hours = [
    head("hours", PALE, bi("Opening hours", "أوقات العمل")),
    boxes("hours-boxes", PALE, GREEN, "center", [
      box("time-desk", bi("Booking desk", "مكتب الحجز"), bi("10 am to 6 pm", "١٠ صباحًا إلى ٦ مساءً")),
      box("time-chat", bi("Messages", "الرسائل"), bi("9 am to 10 pm", "٩ صباحًا إلى ١٠ مساءً")),
      box("time-bag", bi("Visas", "قسم التأشيرات"), bi("10 am to 3 pm", "١٠ صباحًا إلى ٣ مساءً")),
    ]),
    tail("hours-line", PALE, bi("Closed on Fridays and public holidays.", "نغلق يوم الجمعة وفي العطل الرسمية.")),
  ];

  /* ---- one trip on its own band ---- */
  const special: SectionConfig = {
    id: "special",
    type: "text",
    visible: true,
    bg: TEAL,
    settings: { title: bi("Trip of the month", "رحلة الشهر"), body: bi("Iceland by road\n8 days, 1,450 dinars per person\nLeaving on 12 June", "آيسلندا برًّا\n٨ أيام، ١٤٥٠ دينارًا للشخص\nالانطلاق في ١٢ حزيران"), align: "center", tint: false, button: bi("Details", "التفاصيل"), link: type(TYPES.abroad), sizes: { title: 30, body: 18 } },
  };

  const letter: SectionConfig = {
    id: "letter",
    type: "text",
    visible: true,
    settings: {
      title: bi("A word from us", "رسالة من الإدارة"),
      body: bi("We began with one bus and a road to Wadi Rum. Today we plan longer trips, but the question is still the same: would we take our own family on it? If the answer is no, we do not sell it.\nThank you for travelling with us.\nThe Safra team", "بدأنا بحافلة واحدة وطريق إلى وادي رم. صرنا اليوم نرتّب رحلات أطول، والسؤال ما زال نفسه: هل نأخذ عائلاتنا إليها؟ إن كان الجواب لا، فلا نبيعها.\nشكرًا لأنكم تسافرون معنا.\nفريق سفرة"),
      align: "start",
      tint: false,
      image: photo("still"),
      imageSide: "end",
      sizes: { title: 30, body: 16 },
    },
  };

  const services = [
    head("services", GREEN, bi("Our services", "خدماتنا")),
    boxes("services-1", GREEN, WHITE, "start", [
      box("icon-ticket", bi("Flights", "حجز الطيران"), bi("We compare the times and book the one you choose.", "نقارن المواعيد ونحجز ما تختاره.")),
      box("icon-bed", bi("Hotels", "حجز الفنادق"), bi("Rooms we have seen ourselves, near what you came for.", "غرف زرناها بأنفسنا، قريبة مما جئت لأجله.")),
      box("icon-route", bi("Trip planning", "تنظيم الرحلات"), bi("A day by day plan, with time to rest.", "خطة لكل يوم، مع وقت للراحة.")),
    ]),
    boxes("services-2", GREEN, WHITE, "start", [
      box("icon-sun", bi("Private trips", "الرحلات الخاصة"), bi("Your own group, date and pace.", "مجموعتك وموعدك وعلى راحتك.")),
      box("icon-boat", bi("On the water", "الرحلات البحرية"), bi("Short sails and days by the sea.", "جولات قصيرة بالقارب وأيام على البحر.")),
      box("icon-tent", bi("Camps", "التخييم"), bi("Tents, dinner and a fire, ready when you arrive.", "خيام وعشاء ونار، جاهزة عند وصولك.")),
    ]),
    tail("services-line", GREEN, bi("Looking for something else? Write to us.", "تبحث عن شيء آخر؟ اكتب لنا.")),
  ];

  /* ---- the coming trips as calendar pages: the day is in the picture ---- */
  const dates = [
    head("dates", GREY, bi("Coming trips", "الرحلات القادمة")),
    boxes("dates-boxes", GREY, WHITE, "center", [
      box("day-07", bi("May", "أيار"), bi("Wadi Rum", "وادي رم")),
      box("day-14", bi("May", "أيار"), bi("The Dead Sea", "البحر الميت")),
      box("day-21", bi("May", "أيار"), bi("Samos, Greece", "ساموس، اليونان")),
      box("day-28", bi("May", "أيار"), bi("The Jordan Valley", "غور الأردن")),
      box("day-12", bi("June", "حزيران"), bi("Iceland", "آيسلندا")),
      box("day-25", bi("June", "حزيران"), bi("Guadalest, Spain", "غواداليست، إسبانيا")),
      box("day-09", bi("July", "تموز"), bi("Lakes of Canada", "بحيرات كندا")),
      box("day-30", bi("July", "تموز"), bi("Dunes of Namibia", "كثبان ناميبيا")),
    ]),
    tail("dates-line", GREY, bi("We confirm your date before you pay.", "نؤكد لك الموعد قبل الدفع.")),
  ];

  const why: SectionConfig = {
    id: "why",
    type: "text",
    visible: true,
    bg: PINE,
    settings: {
      title: bi("Why Safra?", "لماذا سفرة؟"),
      body: bi("We go before you do: we try the road, the room and the food, and write down what to expect.\nSmall groups of 14 at most\nA guide who speaks your language\nOne number to call, day and night", "نسبقك إلى المكان: نجرّب الطريق والغرفة والطعام، ونكتب لك ما تتوقعه.\nمجموعات صغيرة لا تزيد على ١٤ شخصًا\nمرشد يتحدث لغتك\nرقم واحد تتصل به ليلًا ونهارًا"),
      align: "start",
      tint: false,
      image: photo("hand"),
      imageSide: "start",
      sizes: { title: 30, body: 16 },
    },
  };

  const contact: SectionConfig = { id: "contact", type: "contact", visible: true, bg: PALE, settings: { title: bi("Write to us", "راسلنا"), text: NONE, button: bi("Send", "إرسال"), thanks: bi("Thank you. We will write back soon.", "شكرًا لك. سنكتب إليك قريبًا."), phone: true } };
  const faq: SectionConfig = { id: "faq", type: "faq", visible: true, settings: { title: bi("Common questions", "الأسئلة الشائعة"), firstOpen: false, items: safraFaq.slice(0, 4) } };

  c.sections = S ? [hero, latest, places, products, night, parts, stays, season, moods, ...hours, special, letter, ...services, ...dates, why, contact, faq] : [hero, latest, places, season, products, night, contact];
  return c;
}

/** The made-up trips and services a Safra preview is shown with (photos in public/demo/safra): named, described and priced as a
    travel shop would. A trip is named after a place only when its photo was taken there (SOURCES.md). */
export function safraProducts(lang: Lang): StoreProduct[] {
  const L = (b: Bi) => (lang === "ar" ? b.ar : b.en);
  const T = TYPES;
  const mk = (n: number, photos: string[], type: Bi, price: number, name: Bi, place: Bi, about: Bi, extra: Partial<StoreProduct> = {}): StoreProduct => ({
    id: -n,
    name: L(name),
    category: L(type),
    price,
    sale: null,
    featured: true,
    quantity: 14,
    notes: L(place),
    description: L(about),
    image: `/demo/safra/${photos[0]}.jpg`,
    images: photos.map((f) => `/demo/safra/${f}.jpg`),
    ...extra,
  });
  return [
    mk(1, ["wadi-rum", "tile-jordan"], T.home, 45, bi("A day in Wadi Rum", "يوم في وادي رم"), bi("Wadi Rum, 1 day", "وادي رم، يوم واحد"), bi("We leave Amman at 6 am and are back by 10 pm. Two hours in an open car, a short walk between the rocks and lunch from the sand oven.", "ننطلق من عمّان السادسة صباحًا ونعود قرابة العاشرة ليلًا. ساعتان في سيارة مكشوفة، ومشي قصير بين الصخور، وغداء زرب.")),
    mk(20, ["petra"], T.home, 140, bi("Petra in two days", "البترا في يومين"), bi("Petra, 2 days", "البترا، يومان"), bi("The Treasury early in the morning, the steps up to the Monastery in the afternoon, and a night in Wadi Musa. The entry ticket is included.", "الخزنة في الصباح الباكر، ودرج الدير بعد الظهر، وليلة في وادي موسى. يشمل السعر تذكرة الدخول.")),
    mk(2, ["camp"], T.home, 85, bi("A camp night in the desert", "ليلة تخييم في الصحراء"), bi("From Amman, 2 days", "من عمّان، يومان"), bi("Thursday to Friday. A tent for two, dinner, breakfast and a fire. Bring a warm jacket, even in summer.", "من الخميس إلى الجمعة. خيمة لشخصين وعشاء وفطور وجلسة نار. أحضر سترة دافئة حتى في الصيف.")),
    mk(3, ["dead-sea"], T.home, 35, bi("A slow day at the Dead Sea", "يوم هادئ على البحر الميت"), bi("The Dead Sea, 1 day", "البحر الميت، يوم واحد"), bi("Entry to the beach, towels, showers and lunch. The bus leaves Amman at 9 am and comes back after sunset.", "دخول الشاطئ والمناشف والدوش والغداء. تنطلق الحافلة من عمّان التاسعة صباحًا وتعود بعد الغروب.")),
    mk(4, ["valley"], T.home, 28, bi("A walk in the valley", "مسير في الغور"), bi("The Jordan Valley, 6 hours", "غور الأردن، ٦ ساعات"), bi("Nine kilometers, mostly downhill, with two stops for tea. Good shoes are a must. Not in July or August.", "تسعة كيلومترات أغلبها نزول، مع استراحتين للشاي. الحذاء المناسب ضروري. لا ننظّمه في تموز وآب.")),
    mk(5, ["canada", "canada-2"], T.abroad, 1690, bi("Lakes and mountains of Canada", "بحيرات كندا وجبالها"), bi("Canada, 9 days", "كندا، ٩ أيام"), bi("Moraine Lake at sunrise, easy forest walks and a day in a canoe. Rooms, breakfast, transport and a guide are included. Flights are not.", "بحيرة مورين عند الشروق، ومشي سهل في الغابات، ويوم في زورق. يشمل السعر الإقامة والفطور والتنقل والمرشد، ولا يشمل الطيران.")),
    mk(6, ["spain"], T.abroad, 980, bi("Mountain villages of Spain", "قرى الجبال في إسبانيا"), bi("Guadalest, Spain, 7 days", "غواداليست، إسبانيا، ٧ أيام"), bi("Small villages, a blue lake and long lunches. Up to two hours of walking a day.", "قرى صغيرة وبحيرة زرقاء ووجبات غداء طويلة. لا يزيد المشي على ساعتين في اليوم."), { sale: 890 }),
    mk(7, ["greece"], T.abroad, 740, bi("An island in the Aegean", "جزيرة في بحر إيجه"), bi("Samos, Greece, 6 days", "ساموس، اليونان، ٦ أيام"), bi("A house a few steps from the beach in Kokkari, a boat day and two free days to do as you like.", "بيت على بعد خطوات من الشاطئ في كوكاري، ويوم بالقارب، ويومان على راحتك.")),
    mk(8, ["namibia"], T.abroad, 1790, bi("The dunes of Namibia", "كثبان ناميبيا"), bi("Gobabeb, Namibia, 10 days", "غوبابيب، ناميبيا، ١٠ أيام"), bi("Two camps in the desert, a night by the ocean and a guide who knows every track.", "مخيمان في الصحراء وليلة قرب المحيط، ومرشد يعرف كل أثر.")),
    mk(9, ["iceland", "tile-iceland"], T.abroad, 1450, bi("Iceland by road", "آيسلندا برًّا"), bi("Iceland, 8 days", "آيسلندا، ٨ أيام"), bi("One van, eight days and the road around the island. We drive in the morning and stop often. Warm clothes are on our packing list.", "حافلة صغيرة وثمانية أيام والطريق حول الجزيرة. نقود صباحًا ونتوقف كثيرًا. ستجد الملابس الدافئة في قائمة الأمتعة."), { badge: L(bi("New", "جديد")) }),
    mk(10, ["resort"], T.stays, 290, bi("A resort on the water", "منتجع على الماء"), bi("3 nights, breakfast", "٣ ليالٍ، مع الفطور"), bi("A room for two with a balcony over the water. Late checkout when the room is free.", "غرفة لشخصين بشرفة على الماء. خروج متأخر إن كانت الغرفة متاحة.")),
    mk(11, ["villa"], T.stays, 520, bi("A villa with a pool", "فيلا ببركة خاصة"), bi("4 nights, up to 6 people", "٤ ليالٍ، حتى ٦ أشخاص"), bi("Three bedrooms, a kitchen and a pool that looks over the bay.", "ثلاث غرف نوم ومطبخ وبركة تطل على الخليج.")),
    mk(12, ["palms"], T.stays, 340, bi("Among the palms", "بين النخيل"), bi("3 nights, breakfast and dinner", "٣ ليالٍ، فطور وعشاء"), bi("A quiet garden hotel. The pool stays open until 10 pm.", "فندق هادئ وسط حديقة. تبقى البركة مفتوحة حتى العاشرة ليلًا."), { sale: 295 }),
    mk(13, ["room"], T.stays, 75, bi("A room in the old town", "غرفة في البلدة القديمة"), bi("1 night, for two", "ليلة واحدة، لشخصين"), bi("A corner room with a tall window, ten minutes on foot from the market.", "غرفة بزاوية المبنى ونافذة عالية، على بعد عشر دقائق مشيًا من السوق.")),
    mk(14, ["balloon"], T.fun, 95, bi("A balloon ride at sunrise", "منطاد عند الشروق"), bi("1 hour in the air", "ساعة في الجو"), bi("We meet before sunrise. If the wind is strong we move your ride to another day.", "نلتقي قبل الشروق. إن اشتدت الرياح ننقل موعدك إلى يوم آخر.")),
    mk(15, ["sail"], T.fun, 22, bi("A sail at sunset", "إبحار عند الغروب"), bi("2 hours, up to 8 people", "ساعتان، حتى ٨ أشخاص"), bi("A small sailing boat, cold drinks and life jackets for everyone.", "قارب شراعي صغير ومشروبات باردة وسترات نجاة للجميع.")),
    mk(16, ["cars"], T.fun, 40, bi("Desert by car", "جولة صحراوية بالسيارة"), bi("Half a day, 4 in each car", "نصف يوم، ٤ في كل سيارة"), bi("Off the road with a driver who knows the sand. Not for a bad back.", "خارج الطريق مع سائق يعرف الرمل. لا تناسب من يعاني آلام الظهر.")),
    mk(17, ["forest"], T.fun, 15, bi("A walk under the trees", "مشي تحت الأشجار"), bi("3 hours, easy", "٣ ساعات، سهل"), bi("A flat path that suits all ages, with a picnic at the end.", "طريق مستوٍ يناسب كل الأعمار، وفي آخره جلسة على العشب.")),
    mk(18, ["transfer"], T.help, 18, bi("Airport transfer", "توصيل من المطار وإليه"), bi("One way, up to 4 people", "اتجاه واحد، حتى ٤ أشخاص"), bi("The driver waits with your name on a sign, and follows your flight if it is late.", "ينتظرك السائق بلافتة عليها اسمك، ويتابع رحلتك إن تأخرت."), { quantity: 40 }),
    mk(19, ["guide"], T.help, 55, bi("A guide for the day", "مرشد ليوم كامل"), bi("8 hours, Arabic or English", "٨ ساعات، بالعربية أو الإنجليزية"), bi("Someone who knows the place, plans the day with you and answers every question.", "شخص يعرف المكان، يرتّب اليوم معك ويجيب عن كل سؤال."), { quantity: 10 }),
  ];
}
