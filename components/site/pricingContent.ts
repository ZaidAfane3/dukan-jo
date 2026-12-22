import { bi, type Bi } from "./words";

/* The words and prices of the pricing page (/pricing, components/site/pricing.tsx), in both languages.

   The prices and what each plan holds (FEATURE_GROUPS below) are the split the owner approved (22 Dec 2026). They must be decided before launch (docs/ON-LAUNCH.md). Nothing in the app limits a store by its plan yet. */

export const PRICING_META = {
  title: bi("Pricing", "الأسعار"),
  description: bi(
    "Bastah's plans for online stores in Jordan: a fixed monthly subscription and no commission on your sales.",
    "باقات بسطة للمتاجر الإلكترونية في الأردن: اشتراك شهري ثابت، بدون عمولة على مبيعاتك.",
  ),
};

export const PRICING_WORDS = {
  title: [bi("Choose the plan", "اختر الباقة"), bi("that fits your store.", "التي تناسب متجرك.")],
  lead: bi("One fixed monthly price, with no surprises.", "اشتراك شهري ثابت، بدون مفاجآت."),
  start: bi("Start free. Your first 5 orders are free.", "ابدأ مجانًا، وأول 5 طلبات مجانية."),
  currency: bi("JOD", "د.أ"),
  per: bi("per month", "شهريًا"),
  popular: bi("Most popular", "الأكثر اختيارًا"),
  /* the comparison table */
  compare: bi("Compare the plans", "قارن بين الباقات"),
  feature: bi("Feature", "الميزة"),
  pick: bi("Show a plan", "اعرض باقة"),
  yes: bi("Included", "مشمولة"),
  no: bi("Not included", "غير مشمولة"),
  soon: bi("Soon", "قريبًا"),
  ship: bi("Bastah Ship is paid per delivery in every plan.", "شحن بسطة يُدفع لكل توصيلة في كل الباقات."),
  zero: { title: bi("No commission on your sales", "بدون عمولة على مبيعاتك"), text: bi("Everything you sell is yours, whatever your plan.", "كل ما تبيعه لك، مهما كانت باقتك.") },
};

export type Plan = { id: string; name: Bi; price: number; blurb: Bi; main?: boolean };

export const PLANS: [Plan, Plan, Plan] = [
  {
    id: "basic",
    name: bi("Basic", "الأساسية"),
    price: 9.99,
    blurb: bi("Everything you need to sell.", "كل ما تحتاجه للبيع."),
  },
  {
    id: "growth",
    name: bi("Growth", "النمو"),
    price: 19.99,
    main: true,
    blurb: bi("Bring your customers back.", "ليعود إليك عملاؤك."),
  },
  {
    id: "pro",
    name: bi("Pro", "الاحترافية"),
    price: 39.99,
    blurb: bi("Bigger limits, and our help.", "حدود أكبر ومساعدة من فريقنا."),
  },
];

/* What each plan holds: one line for each feature, its name and then Basic, Growth and Pro. YES = a check, NO = not in the
   plan, bi(...) = a short value. "soon" at the end of a line puts «قريبًا» / "Soon" beside the name: the feature is not
   ready in the app yet. Move, add or remove a line here and the table follows. */
export type Cell = boolean | Bi;
export type Feature = { name: Bi; plans: [Cell, Cell, Cell]; soon: boolean };
const YES = true;
const NO = false;
const row = (name: Bi, basic: Cell, growth: Cell, pro: Cell, soon?: "soon"): Feature => ({ name, plans: [basic, growth, pro], soon: soon === "soon" });
const PER_DELIVERY = bi("Per delivery", "لكل توصيلة");
const ALL_TIME = bi("All of it", "كاملًا");

export const FEATURE_GROUPS: { id: string; title: Bi; features: Feature[] }[] = [
  {
    id: "store",
    title: bi("Your store", "متجرك"),
    features: [
      row(bi("Store page and link", "صفحة المتجر ورابطه"), YES, YES, YES),
      row(bi("Arabic and English", "العربية والإنجليزية"), YES, YES, YES),
      row(bi("Store designer", "مصمّم المتجر"), YES, YES, YES),
      row(bi("Free themes and saved designs", "ثيمات مجانية وتصاميم محفوظة"), YES, YES, YES),
      row(bi("Info pages and policies", "صفحات المعلومات والسياسات"), YES, YES, YES),
      row(bi("Search and filters", "البحث والفلاتر"), YES, YES, YES),
      row(bi("QR code and share menu", "رمز QR وقائمة المشاركة"), YES, YES, YES),
      row(bi("Background video", "فيديو الخلفية"), NO, YES, YES),
      row(bi("Own domain", "نطاقك الخاص"), NO, YES, YES, "soon"),
    ],
  },
  {
    id: "products",
    title: bi("Products", "المنتجات"),
    features: [
      row(bi("Products", "عدد المنتجات"), bi("100", "100"), bi("1,000", "1,000"), bi("2,000", "2,000")),
      row(bi("Picture space", "مساحة الصور"), bi("250 MB", "250 ميغابايت"), bi("1 GB", "1 غيغابايت"), bi("3 GB", "3 غيغابايت")),
      row(bi("Sizes, colours, categories and stock", "المقاسات والألوان والتصنيفات والمخزون"), YES, YES, YES),
      row(bi("Low stock emails", "تنبيه المخزون المنخفض بالبريد"), YES, YES, YES),
      row(bi("Instagram import", "الاستيراد من إنستغرام"), NO, YES, YES),
      row(bi("Back-in-stock emails", "إشعار العملاء عند توفر المنتج"), NO, YES, YES),
    ],
  },
  {
    id: "orders",
    title: bi("Orders and invoices", "الطلبات والفواتير"),
    features: [
      row(bi("Orders, statuses and printing", "الطلبات وحالاتها وطباعتها"), YES, YES, YES),
      row(bi("Orders taken by hand", "الطلبات اليدوية"), YES, YES, YES),
      row(bi("Order emails to the customer", "رسائل الطلب للعميل"), YES, YES, YES),
      row(bi("Invoices with your logo and colours", "فواتير بشعارك وألوانك"), YES, YES, YES),
      row(bi("Invoice by email", "الفاتورة بالبريد"), YES, YES, YES),
      row(bi("Messages to customers", "رسائلك إلى العملاء"), YES, YES, YES),
    ],
  },
  {
    id: "delivery",
    title: bi("Delivery and payment", "التوصيل والدفع"),
    features: [
      row(bi("Cash on delivery and CliQ", "الدفع عند الاستلام وكليك"), YES, YES, YES),
      row(bi("Bastah Ship", "شحن بسطة"), PER_DELIVERY, PER_DELIVERY, PER_DELIVERY),
      row(bi("Own courier", "شركة التوصيل الخاصة بك"), YES, YES, YES),
      row(bi("Pickup from the store", "الاستلام من المتجر"), YES, YES, YES),
      row(bi("Wallet and Bastah Card", "المحفظة وبطاقة بسطة"), YES, YES, YES),
    ],
  },
  {
    id: "marketing",
    title: bi("Marketing", "التسويق"),
    features: [
      row(bi("Coupons and discounts", "الكوبونات والخصومات"), YES, YES, YES),
      row(bi("Free delivery offers", "عروض التوصيل المجاني"), YES, YES, YES),
      row(bi("Newsletter sign-up", "الاشتراك في النشرة البريدية"), YES, YES, YES),
      row(bi("List of abandoned carts", "قائمة السلات المتروكة"), YES, YES, YES),
      row(bi("Automatic cart reminders", "تذكير تلقائي بالسلات المتروكة"), NO, bi("1 per cart", "1 لكل سلة"), bi("3 per cart", "3 لكل سلة")),
      row(bi("Email campaigns", "حملات البريد الإلكتروني"), NO, bi("5,000 emails a month", "5,000 رسالة شهريًا"), bi("40,000 emails a month", "40,000 رسالة شهريًا")),
      row(bi("Code for the next order", "كوبون الطلب القادم"), NO, YES, YES),
    ],
  },
  {
    id: "reports",
    title: bi("Reports", "التقارير"),
    features: [
      row(bi("Sales overview and visits", "نظرة على المبيعات والزيارات"), YES, YES, YES),
      row(bi("Report history", "سجل التقارير"), bi("Last 3 months", "آخر 3 أشهر"), ALL_TIME, ALL_TIME),
      row(bi("Profit and busiest times", "الربح وأوقات الذروة"), NO, YES, YES),
      row(bi("Report files (CSV, PDF)", "ملفات التقارير (CSV وPDF)"), NO, YES, YES),
    ],
  },
  {
    id: "help",
    title: bi("Help", "المساعدة"),
    features: [
      row(bi("Support tickets", "تذاكر الدعم"), YES, YES, bi("Answered first", "أولوية في الرد")),
      row(bi("Store setup with you", "تجهيز متجرك معك"), NO, NO, bi("Once, up to 3 hours", "مرة واحدة، حتى 3 ساعات"), "soon"),
      row(bi("Design help and moving products", "المساعدة في التصميم ونقل المنتجات"), NO, NO, bi("Up to 1 hour a month", "حتى ساعة شهريًا"), "soon"),
      row(bi("Monthly review of sales", "مراجعة شهرية للمبيعات"), NO, NO, YES, "soon"),
    ],
  },
];

export const PRICING_FAQ: { q: Bi; a: Bi }[] = [
  {
    q: bi("Do you take a commission on my sales?", "هل تأخذون عمولة على مبيعاتي؟"),
    a: bi("No. You pay your plan's fixed price, whatever you sell.", "لا. تدفع سعر باقتك الثابت مهما بلغت مبيعاتك."),
  },
  {
    q: bi("Can I change my plan later?", "هل يمكنني تغيير الباقة لاحقًا؟"),
    a: bi("Yes, you can move to a bigger or smaller plan whenever your store needs it.", "نعم، يمكنك الانتقال إلى باقة أكبر أو أصغر متى احتاج متجرك إلى ذلك."),
  },
  {
    q: bi("Are the themes included?", "هل الثيمات مشمولة؟"),
    a: bi("Every plan has free themes. Some themes in the theme store are paid, once.", "في كل باقة ثيمات مجانية. وبعض الثيمات في متجر الثيمات مدفوعة، تدفع ثمنها مرة واحدة."),
  },
];
