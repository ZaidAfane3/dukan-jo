/* The words, links and pictures of Dukkan's own landing page (the page at "/"), its nav and its footer. Since 2026-11-16
   this file is the only source of the website's copy: to change the website, edit SITE_DEFAULTS below and ship the code.
   Diwan no longer has a Website page, and the old platform_settings row 'site_content' it saved is gone (server/schema.ts),
   so nothing in the database can change what the public site says.
   Since the redesign (PR #33, Dec 2026) the page is the approved new landing: its sections, in order, are drawn by
   components/Nav.tsx (header and phone menu), Hero.tsx, and Sections.tsx (payment strip, features, buying / delivery /
   dashboard, themes, industries, the registration, FAQ, final banner, footer), styled by components/home.css.

   Plain TypeScript with no browser or server APIs, so the server and the browser draw the same page
   (components/useSiteContent.ts reads it for the landing page's sections). */

export type Bi = { en: string; ar: string };
/** A link: its words in both languages and where it goes. An empty `href` hides the link instead of a dead "#".
    `soon`: a part that does not exist yet (pricing): it gets a «قريبًا» / "Coming soon" badge (home.css a[data-pricing]). */
export type SiteLink = { label: Bi; href: string; soon?: boolean };
/** A heading with one word in the orange calligraphic hand: before, the word, after (partGap puts the spaces) */
export type Headline = { before: Bi; highlight: Bi; after: Bi };

/** A link's address that stands for Dukkan support's email as staff set it in Diwan (Platform settings > Support
    contact): the page puts in the address there is now (platformPublic.ts supportLinks), so a change in Diwan reaches
    these links too, and with no email set the link is left out like any link with no address */
export const SUPPORT_EMAIL = "support:email";
export const withSupport = (href: string, mailto: string) => (href === SUPPORT_EMAIL ? mailto : href);

/* The pictures each menu item, feature, industry and social link can have. They are drawn in code (components/Nav.tsx,
   components/Sections.tsx), and each item below picks one by name. */
export const MENU_ICONS = ["card", "truck", "brush", "megaphone", "help", "book", "building", "mail"] as const;
export type MenuIcon = (typeof MENU_ICONS)[number];
export const INDUSTRY_ICONS = ["fashion", "perfume", "jewelry", "digital", "electronics", "beauty", "home"] as const;
export type IndustryIcon = (typeof INDUSTRY_ICONS)[number];
/** The features grid's tiles; each kind has its own picture or live card (Sections.tsx Features) */
export const FEATURE_KINDS = ["launch", "design", "payments", "shipping", "marketing", "reports", "invoices"] as const;
export type FeatureKind = (typeof FEATURE_KINDS)[number];
/** Dukkan's commercial registration number: written once here, used by the hero's note and the footer and legal line */
export const REGISTRATION_NUMBER = "016703";

export const SOCIAL_KINDS = ["tiktok", "x", "youtube", "instagram", "facebook", "linkedin"] as const;
export type SocialKind = (typeof SOCIAL_KINDS)[number];
export const SOCIAL_NAMES: Record<SocialKind, Bi> = {
  tiktok: { en: "TikTok", ar: "تيك توك" },
  x: { en: "X", ar: "إكس" },
  youtube: { en: "YouTube", ar: "يوتيوب" },
  instagram: { en: "Instagram", ar: "إنستغرام" },
  facebook: { en: "Facebook", ar: "فيسبوك" },
  linkedin: { en: "LinkedIn", ar: "لينكدإن" },
};

/** A link in a header menu: its words, a short line under them and its icon */
export type MenuLink = SiteLink & { desc: Bi; icon: MenuIcon };
export type SiteIndustry = { icon: IndustryIcon; name: Bi; blurb: Bi };
/** `wide`: two columns of the grid; `tone`: the dark or the orange tile; `more`: the "More on ..." line of a small tile;
    `alt`: what its picture shows */
export type SiteFeature = { kind: FeatureKind; title: Bi; body: Bi; href: string; wide: boolean; tone: "" | "dark" | "brand"; more: Bi; alt: Bi };
/** One of the three rows under the features (buying, delivery, the dashboard) */
export type SiteRow = { eyebrow: Bi; title: Headline; points: Bi[]; link: SiteLink };
/** A theme card. `src` per language (a picture with words in it has one per language) */
export type SiteTheme = { name: Bi; href: string; src: Bi; width: number; height: number; alt: Bi };
/** One question of the FAQ section (/#faq) and its answer. `pending`: a part of the answer still to be confirmed,
    marked on the page and left out of the search engines' copy (components/jsonLd.tsx) */
export type SiteQuestion = { q: Bi; a: Bi; pending?: Bi };
export type PaymentLogo = { name: Bi; src: string; width: number; height: number };

export type SiteContent = {
  nav: {
    label: Bi;
    home: Bi;
    skip: Bi;
    solutions: Bi;
    solutionLinks: MenuLink[];
    links: SiteLink[];
    resources: Bi;
    resourceLinks: MenuLink[];
    /** the phone menu's second group */
    more: Bi;
    menu: Bi;
    close: Bi;
    /** the language link: the other language's name, and what it does */
    otherLang: Bi;
    otherLangLabel: Bi;
    darkMode: Bi;
    lightMode: Bi;
    login: SiteLink;
    start: SiteLink;
    /** what "Start free" says, and where it goes, for a merchant who is signed in */
    dashboard: Bi;
  };
  hero: {
    eyebrow: Bi;
    title: Headline;
    sub: Bi;
    cta1: SiteLink;
    cta2: SiteLink;
    /** the line under the buttons: a registered company, with the emblem */
    note: Bi;
    emblem: Bi;
    address: string;
    dashboardAlt: Bi;
    phoneAlt: Bi;
    paid: { title: Bi; sub: Bi };
    ship: { title: Bi; sub: Bi };
  };
  payments: { title: Bi; label: Bi; logos: PaymentLogo[]; cod: Bi };
  features: { eyebrow: Bi; title: Headline; sub: Bi; items: SiteFeature[] };
  experience: {
    buy: SiteRow & { phoneAlt: Bi };
    ship: SiteRow;
    dashboard: SiteRow & { alt: Bi };
    track: { title: Bi; courier: Bi; order: Bi; arrives: Bi; steps: Bi[] };
  };
  themes: { eyebrow: Bi; title: Headline; sub: Bi; items: SiteTheme[] };
  industries: { eyebrow: Bi; title: Headline; items: SiteIndustry[]; all: Bi; explore: Bi };
  faq: { eyebrow: Bi; title: Bi; items: SiteQuestion[]; all: SiteLink };
  finalCta: { title: Headline; body: Bi; cta1: SiteLink; cta2: SiteLink };
  footer: {
    tagline: Bi;
    columns: { title: Bi; links: SiteLink[] }[];
    /** the industries column lists the industries above; its place among the columns */
    industriesTitle: Bi;
    industriesAt: number;
    rights: Bi;
    made: Bi;
  };
  social: { kind: SocialKind; href: string }[];
  /* where Dukkan is. Its phone, WhatsApp and email are not here: staff set them in Diwan > Platform settings (the
     setting support_contact, components/platformPublic.ts), so the website and the suspended-store page show one live copy */
  contact: { place: Bi; whatsapp: Bi };
  legal: {
    number: string;
    url: string;
    verified: Bi;
    label: Bi;
    tag: Bi;
    title: Headline;
    sub: Bi;
    check: Bi;
    /* how to find the record on the ministry's site: its register has no address of its own for one company's record,
       so the link opens the register and this line says what to search for */
    howTo: Bi;
    /* the ministry's emblem beside the registration, for readers and search engines */
    emblem: Bi;
    cards: { title: Bi; body: Bi }[];
  };
  seo: { title: Bi; description: Bi };
};

const bi = (en: string, ar: string): Bi => ({ en, ar });
const link = (en: string, ar: string, href: string): SiteLink => ({ label: bi(en, ar), href });
const menu = (en: string, ar: string, href: string, desc: Bi, icon: MenuIcon): MenuLink => ({ label: bi(en, ar), href, desc, icon });
const head = (before: Bi, highlight: Bi, after: Bi): Headline => ({ before, highlight, after });
const none = bi("", "");

/* the links several parts share (header menus, phone menu, footer) */
const SOLUTIONS = [
  menu("Payments", "المدفوعات", "/solutions/payments", bi("Cards, wallets, CliQ and cash on delivery.", "بطاقات ومحافظ إلكترونية وكليك والدفع عند الاستلام."), "card"),
  menu("Shipping", "الشحن", "/solutions/shipping", bi("Dukkan Ship at a flat price per order, or your own courier.", "شحن دكان بسعر ثابت لكل طلب، أو شركة التوصيل التي تعمل معها."), "truck"),
  menu("Store design", "تصميم المتجر", "/solutions/store-design", bi("Click any element and edit it live.", "اضغط على أي عنصر وعدّله مباشرة."), "brush"),
  menu("Marketing", "التسويق", "/solutions/marketing", bi("Coupons, offers and abandoned cart recovery.", "كوبونات وعروض واسترجاع السلات المتروكة."), "megaphone"),
];
const RESOURCES = [
  menu("FAQ", "الأسئلة الشائعة", "/faq", bi("Straight answers about Dukkan.", "إجابات مباشرة عن دكان."), "help"),
  menu("Guides", "الأدلة", "/guides", bi("Practical steps for selling online in Jordan.", "خطوات عملية للبيع أونلاين في الأردن."), "book"),
  menu("About", "من نحن", "/about", bi("A registered Jordanian company in Amman.", "شركة أردنية مسجّلة في عمّان."), "building"),
  menu("Contact", "تواصل معنا", "/contact", bi("Write to us at any time.", "راسلنا في أي وقت."), "mail"),
];
const START = link("Start free", "ابدأ مجانًا", "/signup");
const LOGIN = link("Log in", "تسجيل الدخول", "/signup?tab=login");
const CREATE = link("Create your store for free", "أنشئ متجرك مجانًا", "/signup");
const DEMO = link("Try the demo", "تجربة المنصة", "/demo");
const THEMES = link("Themes", "الثيمات", "/solutions/themes");
/* no pricing page yet: the tab leads to the FAQ on the landing page and wears the "Coming soon" badge */
const PRICING: SiteLink = { ...link("Pricing", "الأسعار", "#faq"), soon: true };

/** Today's landing page, word for word. Links that pointed nowhere ("#") have an empty address, so they stay hidden until
    an address is added here. */
export const SITE_DEFAULTS: SiteContent = {
  nav: {
    label: bi("Main", "القائمة الرئيسية"),
    home: bi("Dukkan home", "دكان، الصفحة الرئيسية"),
    skip: bi("Skip to content", "تخطَّ إلى المحتوى"),
    solutions: bi("Solutions", "الحلول"),
    solutionLinks: SOLUTIONS,
    links: [link("Industries", "القطاعات", "/industries"), THEMES, PRICING],
    resources: bi("Resources", "الموارد"),
    resourceLinks: RESOURCES,
    more: bi("More", "المزيد"),
    menu: bi("Menu", "القائمة"),
    close: bi("Close menu", "إغلاق القائمة"),
    otherLang: bi("العربية", "English"),
    otherLangLabel: bi("التبديل إلى العربية", "Switch to English"),
    darkMode: bi("Dark mode", "الوضع الداكن"),
    lightMode: bi("Light mode", "الوضع الفاتح"),
    login: LOGIN,
    start: START,
    dashboard: bi("Dashboard", "لوحة التحكم"),
  },
  hero: {
    eyebrow: bi("Built for merchants in Jordan", "مُصمّم للتجّار في الأردن"),
    title: head(bi("Commerce, made", "التِّجارة، بشكلٍ"), bi("simple", "بسيطٍ"), bi("and smart.", "وذكيٍّ.")),
    sub: bi(
      "Build your store in minutes and connect payments, shipping, inventory and marketing in one place. Your success shouldn't need complexity.",
      "أنشئ متجرك الإلكتروني في دقائق، واربط المدفوعات والشحن والمخزون والتسويق في مكانٍ واحد. نجاحك لا يحتاج إلى تعقيد.",
    ),
    cta1: CREATE,
    cta2: DEMO,
    note: bi(`Registered Jordanian company · Registration ${REGISTRATION_NUMBER}`, `شركة أردنية مسجّلة · السجل التجاري ${REGISTRATION_NUMBER}`),
    emblem: bi("Emblem of Jordan", "شعار المملكة الأردنية الهاشمية"),
    address: "dukkan.store/dashboard",
    dashboardAlt: bi("Dukkan dashboard: sales, visits and orders summary", "لوحة تحكم دكان: ملخص المبيعات والزيارات والطلبات"),
    phoneAlt: bi("A demo fashion store on Dukkan, on a phone", "متجر أزياء تجريبي على دكان كما يظهر على الجوال"),
    paid: { title: bi("Paid with CliQ", "تم الدفع عبر كليك"), sub: bi("Order #1025 · 23 JOD", "طلب #1025 · 23 د.أ") },
    ship: { title: bi("Dukkan Ship", "شحن دكان"), sub: bi("Or your own courier", "أو شركة التوصيل الخاصة بك") },
  },
  payments: {
    title: bi("Payment methods", "طرق الدفع"),
    label: bi("Familiar payment methods your customers already trust", "طرق دفع مألوفة يثق بها عملاؤك"),
    logos: [
      { name: bi("Visa", "Visa"), src: "/landing/logos/visa-t.png", width: 92, height: 30 },
      { name: bi("Apple Pay", "Apple Pay"), src: "/landing/logos/applepay-t.png", width: 73, height: 30 },
      { name: bi("CliQ", "كليك"), src: "/landing/logos/cliq-t.png", width: 67, height: 30 },
    ],
    cod: bi("Cash on delivery", "الدفع عند الاستلام"),
  },
  features: {
    eyebrow: bi("One platform", "منصة واحدة"),
    title: head(bi("Everything you need to sell online, in", "كل ما تحتاجه لتبيع أونلاين، في"), bi("one place", "مكانٍ واحد"), bi(".", ".")),
    sub: bi(
      "Dukkan supports every step of your journey, from your first product to the customer’s doorstep.",
      "يدعمك دكان في كل خطوة من رحلتك، من أول منتج حتى باب بيت العميل.",
    ),
    items: [
      {
        kind: "launch",
        title: bi("Launch", "الانطلاق"),
        body: bi("Guided setup that gets you live fast, with orders, products and reports in one dashboard.", "إعداد موجَّه يجعل متجرك جاهزًا بسرعة، والطلبات والمنتجات والتقارير في لوحة واحدة."),
        href: "/guides/start-online-store-jordan",
        wide: true,
        tone: "",
        more: none,
        alt: bi("The orders page in Dukkan", "صفحة إدارة الطلبات في دكان"),
      },
      {
        kind: "design",
        title: bi("Design", "التصميم"),
        body: bi("Click any element and edit it live, and arrange your sections your way.", "اضغط على أي عنصر وعدّله مباشرة، ورتّب أقسام متجرك كما تريد."),
        href: "/solutions/store-design",
        wide: true,
        tone: "dark",
        more: none,
        alt: bi("The Dukkan store designer with the Dukkan Founders theme", "مصمّم المتجر في دكان بثيم مؤسسو دكان"),
      },
      {
        kind: "payments",
        title: bi("Payments", "المدفوعات"),
        body: bi("Cards, wallets and local payment methods. Activate payments within a day.", "بطاقات ومحافظ إلكترونية ووسائل دفع محلية. فعّل المدفوعات خلال يوم واحد."),
        href: "/solutions/payments",
        wide: false,
        tone: "brand",
        more: bi("More on payments", "المزيد عن المدفوعات"),
        alt: none,
      },
      {
        kind: "shipping",
        title: bi("Shipping", "الشحن"),
        body: bi("Dukkan Ship: our own delivery at a flat price per order. Or add the courier you already use.", "شحن دكان: توصيلنا الخاص بسعر ثابت لكل طلب. أو أضف شركة التوصيل التي تعمل معها."),
        href: "/solutions/shipping",
        wide: false,
        tone: "",
        more: bi("More on shipping", "المزيد عن الشحن"),
        alt: none,
      },
      {
        kind: "marketing",
        title: bi("Marketing", "التسويق"),
        body: bi("Discount coupons, full control of offers, abandoned cart recovery and ad management.", "كوبونات خصم، وتحكم كامل في العروض، واسترجاع السلات المتروكة وإدارة الإعلانات."),
        href: "/solutions/marketing",
        wide: false,
        tone: "",
        more: bi("More on marketing", "المزيد عن التسويق"),
        alt: none,
      },
      {
        kind: "reports",
        title: bi("Reports", "التقارير"),
        body: bi("Sales, orders, customers, visitors, abandoned carts, payments and inventory, in clear reports.", "المبيعات والطلبات والعملاء والزوار والسلات المتروكة والمدفوعات والمخزون، في تقارير واضحة."),
        href: "",
        wide: true,
        tone: "",
        more: none,
        alt: bi("The store performance page in Dukkan", "صفحة أداء المتجر في دكان"),
      },
      {
        kind: "invoices",
        title: bi("Invoices in your brand", "فواتير بهويتك"),
        body: bi(
          "Set the invoice title and language, Arabic or English, and add your tax number and your brand design.",
          "خصّص عنوان الفاتورة ولغتها، بالعربية أو الإنجليزية، وأضف رقمك الضريبي وتصميم علامتك التجارية.",
        ),
        href: "",
        wide: true,
        tone: "",
        more: none,
        alt: none,
      },
    ],
  },
  experience: {
    buy: {
      eyebrow: bi("Checkout", "تجربة الشراء"),
      title: head(bi("Delight your customers with an", "أسعد عملاءك بتجربة شراء"), bi("easy", "سهلة"), bi("buying experience.", ".")),
      points: [
        bi("Buy directly, with no account needed.", "شراء مباشر دون تعقيد أو إنشاء حساب."),
        bi("Sign in with a mobile number or email.", "تسجيل دخول برقم الجوال أو بالبريد الإلكتروني."),
        bi("Visa, Apple Pay, CliQ and cash on delivery.", "فيزا وابل باي وكليك والدفع عند الاستلام."),
      ],
      link: link("Explore payments", "تعرّف على المدفوعات", "#payments"),
      phoneAlt: bi("Buying from your store on Dukkan, step by step", "شراء من متجرك على دكان خطوة بخطوة"),
    },
    ship: {
      eyebrow: bi("Delivery", "التوصيل"),
      title: head(bi("Track every order, step by step, to the doorstep.", "تتبّع كل طلب خطوة بخطوة حتى باب البيت."), none, none),
      points: [
        bi("Dukkan Ship: our own delivery at a flat price per order.", "شحن دكان: توصيلنا الخاص بسعر ثابت لكل طلب."),
        bi("Already have a courier? Add them and keep working together.", "لديك شركة توصيل؟ أضفها وواصل العمل معها."),
        bi("Track every order from pickup to the doorstep.", "تتبّع كل طلب من الاستلام حتى باب البيت."),
      ],
      link: link("Explore shipping", "تعرّف على الشحن", "#shipping"),
    },
    dashboard: {
      eyebrow: bi("Dashboard", "لوحة التحكم"),
      title: head(bi("Orders, products and reports in one dashboard.", "الطلبات والمنتجات والتقارير في لوحة واحدة."), none, none),
      points: [
        bi("See discounted products, and what is sold out or running low.", "تابع المنتجات المخفّضة والتي نفدت أو قاربت على النفاد."),
        bi("Every order’s status: new, awaiting review, processing, out for delivery.", "حالة كل طلب: جديد، بانتظار المراجعة، قيد التنفيذ، جاري التوصيل."),
        bi("Explore a ready demo store before you start.", "جرّب متجرًا تجريبيًا جاهزًا قبل أن تبدأ."),
      ],
      link: link("Open the demo dashboard", "افتح لوحة التحكم التجريبية", "/demo"),
      alt: bi("Product management in Dukkan", "إدارة المنتجات في دكان"),
    },
    track: {
      title: bi("Your order is on its way", "طلبك في الطريق"),
      courier: bi("Dukkan Ship", "شحن دكان"),
      order: bi("Order #1042", "طلب #1042"),
      arrives: bi("Arrives today", "يصل اليوم"),
      steps: [bi("Confirmed", "تم التأكيد"), bi("Preparing", "قيد التجهيز"), bi("Shipped", "تم الشحن"), bi("Delivered", "تم التسليم")],
    },
  },
  themes: {
    eyebrow: bi("Themes", "الثيمات"),
    title: head(bi("Ready designs that become", "تصاميم جاهزة، تصبح"), bi("yours", "لك"), bi("in minutes.", "في دقائق.")),
    sub: bi(
      "Pick a theme and use it, then make it yours in the store designer: change every text, image and colour, and your existing products are imported automatically.",
      "اختر ثيمًا واستخدمه، ثم اجعله لك في مصمّم المتجر: غيّر كل نص وكل صورة وكل لون، وتُستورد منتجاتك الحالية فيه تلقائيًا.",
    ),
    items: [
      { name: bi("Dukkan Founders", "مؤسسو دكان"), href: "/store?theme=mada", src: bi("/landing/themes/mada-card.jpg", "/landing/themes/mada-card.jpg"), width: 1440, height: 1440, alt: bi("The Dukkan Founders theme on Dukkan", "ثيم مؤسسو دكان على دكان") },
      { name: bi("Lamma", "لَمّة"), href: "/store?theme=lamma", src: bi("/landing/themes/lamma-store-en.jpg", "/landing/themes/lamma-store-ar.jpg"), width: 2360, height: 1622, alt: bi("The Lamma theme on Dukkan", "ثيم لَمّة على دكان") },
      { name: bi("Misk", "مِسك"), href: "/store?theme=atelier", src: bi("/landing/themes/atelier-card.jpg", "/landing/themes/atelier-card.jpg"), width: 1440, height: 900, alt: bi("The Misk theme on Dukkan", "ثيم مِسك على دكان") },
    ],
  },
  industries: {
    eyebrow: bi("Industries", "القطاعات"),
    title: head(bi("Launch in", "انطلق بتجارتك مهما كان"), bi("any", "قطاعك"), bi("industry.", ".")),
    items: [
      { icon: "fashion", name: bi("Fashion", "أزياء"), blurb: bi("A clothing store that looks like you.", "متجر ملابس يشبه ذوقك.") },
      { icon: "perfume", name: bi("Perfumes", "العطور"), blurb: bi("Smart tools for selling your perfumes.", "حلول ذكية لبيع عطورك.") },
      { icon: "jewelry", name: bi("Jewelry", "المجوهرات"), blurb: bi("Premium presentation with secure checkout.", "عرض فاخر مع دفع آمن.") },
      { icon: "digital", name: bi("Digital products", "المنتجات الرقمية"), blurb: bi("Instant delivery for downloads, courses and licenses.", "تسليم فوري للملفات والدورات والتراخيص.") },
      { icon: "electronics", name: bi("Electronics", "الإلكترونيات"), blurb: bi("Warranty, serial tracking and fast fulfilment.", "ضمان وتتبع للأرقام التسلسلية وتجهيز سريع للطلبات.") },
      { icon: "beauty", name: bi("Beauty", "العناية والتجميل"), blurb: bi("Routines, bundles and loyalty rewards.", "روتين وباقات ومكافآت ولاء لعملائك.") },
      { icon: "home", name: bi("Home", "مستلزمات المنزل"), blurb: bi("Large catalogs with flexible shipping.", "كتالوجات كبيرة مع خيارات شحن مرنة.") },
    ],
    all: bi("All industries", "كل القطاعات"),
    explore: bi("Explore", "استكشف"),
  },
  /* The FAQ section near the end of the page (/#faq), opened from the Resources menu and the footer */
  faq: {
    eyebrow: bi("FAQ", "الأسئلة الشائعة"),
    title: bi("Straight answers before you start.", "إجابات مباشرة قبل أن تبدأ."),
    items: [
      {
        q: bi("What is Dukkan?", "ما هو دكان؟"),
        a: bi(
          "Dukkan is a Jordanian platform for building online stores. You build your store in minutes and connect payments, shipping, inventory and marketing in one place, with no technical fuss.",
          "دكان منصة أردنية لإنشاء المتاجر الإلكترونية. تنشئ متجرك في دقائق، وتربط المدفوعات والشحن والمخزون والتسويق في مكانٍ واحد، بدون أي تعقيد تقني.",
        ),
      },
      {
        q: bi("Do I need technical skills?", "هل أحتاج إلى خبرة تقنية؟"),
        a: bi(
          "No. Pick a theme, then click any part of your store in the designer to change its words, pictures, colours and order of sections.",
          "لا. اختر ثيمًا، ثم اضغط على أي جزء من متجرك في المصمم لتغيير نصوصه وصوره وألوانه وترتيب أقسامه.",
        ),
      },
      {
        q: bi("How much does it cost to create a store on Dukkan?", "كم تكلفة إنشاء متجر على دكان؟"),
        a: bi(
          "You can start free, and your first 5 orders are free. Some ready made themes in the theme store are paid.",
          "يمكنك أن تبدأ مجانًا، وأول 5 طلبات مجانية. بعض الثيمات الجاهزة في متجر الثيمات مدفوعة.",
        ),
      },
      {
        q: bi("Which payment methods can my customers use?", "ما طرق الدفع التي يستطيع عملائي استخدامها؟"),
        a: bi(
          "Visa, Apple Pay, CliQ and cash on delivery: cards, wallets and local payment methods your customers already know and trust.",
          "فيزا وابل باي وكليك والدفع عند الاستلام، أي بطاقات ومحافظ إلكترونية ووسائل دفع محلية يعرفها عملاؤك ويثقون بها.",
        ),
      },
      {
        q: bi("When do I get my sales money?", "متى تصلني المبيعات؟"),
        a: bi("After the customer’s return period ends, or after one day.", "بعد انتهاء فترة الإرجاع لدى الزبون، أو بعد يوم واحد."),
      },
      {
        q: bi("How are orders delivered?", "كيف يتم توصيل الطلبات؟"),
        a: bi(
          "Dukkan Ship is our own delivery at a flat price per order. Already have a courier? Add them and keep working together. Every order is tracked from pickup to the doorstep. The flat price and the cities covered",
          "شحن دكان هو توصيلنا الخاص بسعر ثابت لكل طلب. وإذا كانت لديك شركة توصيل، أضفها وواصل العمل معها. وتتبّع كل طلب من الاستلام حتى باب البيت. سعر الشحن الثابت والمدن المشمولة",
        ),
        pending: bi("To confirm with Dukkan", "بانتظار التأكيد من دكان"),
      },
    ],
    all: link("All questions", "كل الأسئلة", "/faq"),
  },
  finalCta: {
    title: head(bi("Own a", "امتلك متجرًا"), bi("professional", "احترافيًا"), bi("store on Dukkan", "مع دكان")),
    body: bi("Build your store in minutes, or explore a ready demo store before you start.", "أنشئ متجرك في دقائق، أو جرّب متجرًا تجريبيًا جاهزًا قبل أن تبدأ."),
    cta1: CREATE,
    cta2: DEMO,
  },
  footer: {
    tagline: bi("Smart commerce for Jordan and beyond.", "تجارة ذكية للأردن وما بعده."),
    columns: [
      { title: bi("Solutions", "الحلول"), links: [...SOLUTIONS.map(({ label, href }) => ({ label, href })), THEMES] },
      { title: bi("Resources", "الموارد"), links: RESOURCES.map(({ label, href }) => ({ label, href })) },
      {
        title: bi("Your account", "حسابك"),
        links: [START, LOGIN, DEMO, link("Privacy policy", "سياسة الخصوصية", "/privacy"), link("Terms of service", "الشروط والأحكام", "/terms")],
      },
    ],
    industriesTitle: bi("Industries", "القطاعات"),
    industriesAt: 1,
    rights: bi("© 2026 Dukkan. All rights reserved.", "© 2026 جميع الحقوق محفوظة لدكان"),
    made: bi("Made in Jordan", "صُنع في الأردن"),
  },
  social: [
    { kind: "tiktok", href: "" },
    { kind: "x", href: "" },
    { kind: "youtube", href: "" },
    { kind: "instagram", href: "" },
  ],
  contact: { place: bi("Amman, Jordan", "عمّان، الأردن"), whatsapp: bi("WhatsApp", "واتساب") },
  legal: {
    number: REGISTRATION_NUMBER,
    url: "https://ccr.mit.gov.jo/mitq/faces/HomePage",
    verified: bi("Verified with a commercial registration", "موثق بسجل تجاري"),
    label: bi("Commercial registration number", "رقم السجل التجاري"),
    tag: bi("Reliability", "موثوقية"),
    title: head(bi("A registered company you can", "شركة"), bi("check", "مسجّلة"), bi(".", "يمكنك التحقق منها.")),
    sub: bi(
      "Dukkan is a registered Jordanian company. Our commercial registration is public, and you can look it up yourself.",
      "دكان شركة أردنية مسجّلة. سجلنا التجاري معلن، ويمكنك التحقق منه بنفسك.",
    ),
    check: bi("Check the registration", "تحقق من السجل"),
    howTo: bi("Search the number on the ministry register to check it.", "ابحث عن الرقم في سجل الوزارة للتحقق."),
    emblem: bi("Emblem of the Ministry of Industry, Trade and Supply", "شعار وزارة الصناعة والتجارة والتموين"),
    cards: [
      { title: bi("Commercial registration", "سجل تجاري"), body: bi("Registered with the Ministry of Industry, Trade and Supply.", "مسجّلة لدى وزارة الصناعة والتجارة والتموين.") },
      { title: bi("Based in Jordan", "مقرّنا في الأردن"), body: bi("Our team and office are in Amman, in your language.", "فريقنا ومكتبنا في عمّان، بلغتك.") },
      { title: bi("A real team", "فريق حقيقي"), body: bi("Write to us at any time.", "راسلنا في أي وقت.") },
    ],
  },
  seo: {
    title: bi("Dukkan | Launch your online store in minutes", "دكان | أطلق متجرك الإلكتروني في دقائق"),
    description: bi(
      "Dukkan is the all-in-one e-commerce platform: store builder, payments, shipping, marketing and more.",
      "دكان منصة التجارة الإلكترونية المتكاملة: إنشاء المتجر والمدفوعات والشحن والتسويق والمزيد.",
    ),
  },
};

/* ---------------- links and pictures ---------------- */

/** Whether a link leaves Dukkan's site, so it opens in a new tab */
export const isOutside = (href: string) => /^https?:\/\//i.test(href);

/** The attributes of a link: one that leaves the site opens in a new tab, without giving that site a hold on this page */
export const linkAttrs = (href: string) => (isOutside(href) ? { href, target: "_blank", rel: "noreferrer" } : { href });

/** The headline is three parts (before, the highlighted words, after) with a space between two parts; a part that starts
    with a punctuation mark (a full stop, a comma, "!") sticks to the part before it. Gives the space to put between a and b. */
export function partGap(a: string, b: string): string {
  if (!a || !b) return "";
  return /^[.,!?؟،؛:;)»]/.test(b) ? "" : " ";
}

/* ---------------- one language ---------------- */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/** The same shape with every { en, ar } pair turned into the text of one language */
export type Localized<T> = T extends Bi ? string : T extends (infer U)[] ? Localized<U>[] : T extends object ? { [K in keyof T]: Localized<T[K]> } : T;

const isBi = (v: unknown): v is Bi => isObj(v) && typeof v.en === "string" && typeof v.ar === "string" && Object.keys(v).length === 2;

export function localize<T>(v: T, lang: "en" | "ar"): Localized<T> {
  if (isBi(v)) return v[lang] as Localized<T>;
  if (Array.isArray(v)) return v.map((x) => localize(x, lang)) as Localized<T>;
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, localize(x, lang)])) as Localized<T>;
  return v as Localized<T>;
}
export type SiteView = Localized<SiteContent>;
