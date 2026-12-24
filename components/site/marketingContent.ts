import { WHAT_Q } from "@/components/siteContent";
import { TECHNICAL_Q, TRY_Q } from "./questions";
import { bi } from "./words";

/* The words of the marketing page (/solutions/marketing and /en/solutions/marketing), in both languages. Plain data,
   so the server reads the title and description for the page's metadata (components/site/marketing.tsx draws the rest).
   Every line is the mock-up's, word for word. */

export const MARKETING_META = {
  title: bi("Marketing", "التسويق"),
  description: bi(
    "Bastah marketing tools: discount coupons, full control of offers, abandoned cart recovery, customer campaigns and reports that show what happens in your store.",
    "أدوات التسويق في بسطة: كوبونات خصم، وتحكم كامل في العروض، واسترجاع السلات المتروكة، وحملات لعملائك، وتقارير تُريك ما يحدث في متجرك.",
  ),
};

export const MARKETING = {
  hero: {
    eyebrow: bi("Marketing", "التسويق"),
    title: { before: bi("Sell", "بِع"), highlight: bi("more", "أكثر"), after: bi("to people who already know you.", "لمن يعرفك أصلًا.") },
    lead: bi(
      "Discount coupons that close the sale, full control of offers and promotions, abandoned cart recovery and ad management.",
      "كوبونات خصم تساعد على إتمام الشراء، وتحكم كامل في العروض والخصومات، واسترجاع السلات المتروكة وإدارة الإعلانات.",
    ),
    alt: bi("The abandoned carts report in Bastah", "تقرير السلات المتروكة في بسطة"),
  },
  offers: {
    eyebrow: bi("Offers", "العروض"),
    title: bi("Coupons and offers under your control.", "كوبونات وعروض تحت سيطرتك."),
    points: [
      bi("Create and schedule discount coupons.", "أنشئ كوبونات خصم وجدولها."),
      bi("Automatic free delivery above an amount you set.", "توصيل مجاني تلقائي فوق مبلغ تحدّده."),
      bi(
        "Campaigns: one message to everyone who ordered and every newsletter subscriber.",
        "حملات تسويقية: رسالة واحدة لكل من طلب منك ولكل المشتركين في نشرتك البريدية.",
      ),
    ],
    /* the coupons card, as the mock-up has it */
    card: {
      title: bi("Discount coupons", "كوبونات الخصم"),
      active: bi("Active", "مفعّل"),
      others: bi("Scheduled, disabled, expired", "مجدول، معطّل، منتهي الصلاحية"),
      export: bi("Export coupons", "تصدير الكوبونات"),
    },
  },
  carts: {
    eyebrow: bi("Reports", "التقارير"),
    title: bi("Know who left a cart, and who to remind.", "اعرف من ترك سلته ولِمَن ترسل التذكير."),
    points: [
      bi("Sales, orders, customers and visitors reports.", "تقارير المبيعات والطلبات والعملاء والزوار."),
      bi("Abandoned carts, their recovery rate and potential lost income.", "السلات المتروكة ومعدل استعادتها والدخل المحتمل فقدانه."),
      bi("Payments and inventory in one report.", "المدفوعات والمخزون في تقرير واحد."),
    ],
    alt: bi("The abandoned carts page in Bastah: who left a cart and whether a reminder was sent", "صفحة السلات المتروكة في بسطة: من ترك سلته وحالة التذكير"),
  },
  faq: [
    WHAT_Q,
    TECHNICAL_Q,
    TRY_Q,
  ],
};
