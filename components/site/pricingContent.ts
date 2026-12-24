import { bi, type Bi } from "./words";

/* The words and prices of the pricing page (/pricing, components/site/pricing.tsx), in both languages.

   The plans, their prices and what each one holds are the split the owner approved (22 Dec 2026), shortened to five lines a
   card. (Soon) / (قريبًا): not ready in the app yet. */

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
  per: bi("/ month", "/ شهريًا"),
  free: bi("First 5 orders free", "أول 5 طلبات مجانًا"),
  popular: bi("Most popular", "الأكثر اختيارًا"),
  /* a signed-in merchant's buttons: Basic is a choice for him, not a start, and the plan he is on says so */
  goBasic: bi("Choose Basic", "اختر الأساسية"),
  current: bi("Your current plan", "باقتك الحالية"),
  zero: { title: bi("No commission on your sales", "بدون عمولة على مبيعاتك"), text: bi("Everything you sell is yours, whatever your plan.", "كل ما تبيعه لك، مهما كانت باقتك.") },
};

export type PlanIcon = "store" | "box" | "cash" | "truck" | "tag" | "mail" | "cart" | "chart" | "globe" | "headset" | "setup" | "file";
export type Plan = { id: string; name: Bi; price: number; blurb: Bi; go: Bi; listTitle: Bi; points: { icon: PlanIcon; text: Bi }[]; main?: boolean };

export const PLANS: Plan[] = [
  {
    id: "basic",
    name: bi("Basic", "الأساسية"),
    price: 9.99,
    blurb: bi("Try 5 orders for free, then subscribe.", "جرّب 5 طلبات مجانًا، ثم اشترك."),
    go: bi("Start free", "ابدأ مجانًا"),
    listTitle: bi("Basic includes:", "تشمل الأساسية:"),
    points: [
      { icon: "store", text: bi("Your store in Arabic and English", "متجرك بالعربية والإنجليزية") },
      { icon: "box", text: bi("Up to 100 products", "حتى 100 منتج") },
      { icon: "cash", text: bi("CliQ and cash on delivery", "كليك والدفع عند الاستلام") },
      { icon: "truck", text: bi("Bastah Ship or your own courier", "شحن بسطة أو شركة التوصيل الخاصة بك") },
      { icon: "tag", text: bi("Coupons and free delivery offers", "كوبونات وعروض توصيل مجاني") },
    ],
  },
  {
    id: "growth",
    name: bi("Growth", "النمو"),
    price: 19.99,
    main: true,
    blurb: bi("For a store that sells every day and wants more customers.", "لمتجر يبيع كل يوم ويريد عملاء أكثر."),
    go: bi("Choose Growth", "اختر النمو"),
    listTitle: bi("Everything in Basic, plus:", "كل ما في الأساسية، بالإضافة إلى:"),
    points: [
      { icon: "box", text: bi("Up to 1,000 products", "حتى 1,000 منتج") },
      { icon: "mail", text: bi("5,000 campaign emails a month", "5,000 رسالة حملات شهريًا") },
      { icon: "cart", text: bi("Automatic cart reminders", "تذكير تلقائي بالسلات المتروكة") },
      { icon: "chart", text: bi("Full reports, profit and files", "تقارير كاملة مع الأرباح والملفات") },
      { icon: "globe", text: bi("Your own domain (soon)", "نطاقك الخاص (قريبًا)") },
    ],
  },
  {
    id: "pro",
    name: bi("Pro", "الاحترافية"),
    price: 39.99,
    blurb: bi("For a busy store that wants Bastah's team close by.", "لمتجر نشيط يريد فريق بسطة إلى جانبه."),
    go: bi("Choose Pro", "اختر الاحترافية"),
    listTitle: bi("Everything in Growth, plus:", "كل ما في النمو، بالإضافة إلى:"),
    points: [
      { icon: "box", text: bi("Up to 2,000 products", "حتى 2,000 منتج") },
      { icon: "mail", text: bi("40,000 campaign emails a month", "40,000 رسالة حملات شهريًا") },
      { icon: "headset", text: bi("Priority support", "أولوية في الدعم") },
      { icon: "setup", text: bi("We set up your store with you (soon)", "نجهّز متجرك معك (قريبًا)") },
      { icon: "file", text: bi("A monthly review of your sales (soon)", "مراجعة شهرية لمبيعاتك (قريبًا)") },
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
