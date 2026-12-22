import { bi, type Bi } from "./words";

/* The words and prices of the pricing page (/pricing, components/site/pricing.tsx), in both languages.

   SAMPLE: the plans, their prices and what each one holds are examples (owner, 22 Dec 2026: "just make it up"). They must be
   decided before launch (docs/ON-LAUNCH.md). Nothing in the app limits a store by its plan yet. */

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
  currency: bi("JOD", "د.أ"),
  per: bi("per month", "شهريًا"),
  popular: bi("Most popular", "الأكثر اختيارًا"),
  zero: { title: bi("No commission on your sales", "بدون عمولة على مبيعاتك"), text: bi("Everything you sell is yours, whatever your plan.", "كل ما تبيعه لك، مهما كانت باقتك.") },
};

export type PlanIcon = "store" | "box" | "cash" | "truck" | "chart" | "tag" | "cart" | "mail" | "globe" | "courier" | "palette" | "headset" | "setup" | "users" | "file";
export type Plan = { id: string; name: Bi; price: number; blurb: Bi; go: Bi; listTitle: Bi; points: { icon: PlanIcon; text: Bi }[]; main?: boolean };

export const PLANS: Plan[] = [
  {
    id: "basic",
    name: bi("Basic", "الأساسية"),
    price: 9.99,
    blurb: bi("For a new store that wants to start selling online.", "لمتجر جديد يريد أن يبدأ البيع عبر الإنترنت."),
    go: bi("Get started", "ابدأ الآن"),
    listTitle: bi("Basic includes:", "تشمل الأساسية:"),
    points: [
      { icon: "store", text: bi("Your store with its own link", "متجرك برابط خاص به") },
      { icon: "box", text: bi("Products, stock and orders", "المنتجات والمخزون والطلبات") },
      { icon: "cash", text: bi("CliQ and cash on delivery", "كليك والدفع عند الاستلام") },
      { icon: "truck", text: bi("Delivery with Bastah Ship", "التوصيل مع شحن بسطة") },
      { icon: "chart", text: bi("Sales reports", "تقارير المبيعات") },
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
      { icon: "tag", text: bi("Coupons and free delivery offers", "كوبونات وعروض توصيل مجاني") },
      { icon: "cart", text: bi("Abandoned cart reminders", "تذكير السلات المتروكة") },
      { icon: "mail", text: bi("Email campaigns", "حملات البريد الإلكتروني") },
      { icon: "globe", text: bi("Your store in Arabic and English", "متجرك بالعربية والإنجليزية") },
      { icon: "courier", text: bi("Your own courier", "شركة التوصيل الخاصة بك") },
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
      { icon: "headset", text: bi("Priority support", "أولوية في الدعم") },
      { icon: "setup", text: bi("We set up your store with you", "نجهّز متجرك معك") },
      { icon: "palette", text: bi("Help with your store design", "مساعدة في تصميم متجرك") },
      { icon: "users", text: bi("Help moving your products", "مساعدة في نقل منتجاتك") },
      { icon: "file", text: bi("A monthly review of your sales", "مراجعة شهرية لمبيعاتك") },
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
