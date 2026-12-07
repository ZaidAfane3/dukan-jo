import { bi } from "./words";

/* The words of the marketing page (/solutions/marketing and /en/solutions/marketing), in both languages. Plain data,
   so the server reads the title and description for the page's metadata (components/site/marketing.tsx draws the rest).
   Every line is the mock-up's, word for word. */

export const MARKETING_META = {
  title: bi("Marketing", "التسويق"),
  description: bi(
    "Dukkan marketing tools: discount coupons, full control of offers, abandoned cart recovery, customer campaigns and reports that show what happens in your store.",
    "أدوات التسويق في دكان: كوبونات خصم، وتحكم كامل في العروض، واسترجاع السلات المتروكة، وحملات لعملائك، وتقارير تُريك ما يحدث في متجرك.",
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
    alt: bi("The abandoned carts report in Dukkan", "تقرير السلات المتروكة في دكان"),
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
    alt: bi("The abandoned carts page in Dukkan: who left a cart and whether a reminder was sent", "صفحة السلات المتروكة في دكان: من ترك سلته وحالة التذكير"),
  },
  faq: [
    {
      q: bi("What is Dukkan?", "ما هو دكان؟"),
      a: bi(
        "Dukkan is a Jordanian platform for building online stores. You build your store in minutes and connect payments, shipping, inventory and marketing in one place, with no technical fuss.",
        "دكان منصة أردنية لإنشاء المتاجر الإلكترونية. تنشئ متجرك في دقائق، وتربط المدفوعات والشحن والمخزون والتسويق في مكانٍ واحد، بدون أي تعقيد تقني.",
      ),
    },
    {
      q: bi("Do I need technical experience?", "هل أحتاج إلى خبرة تقنية؟"),
      a: bi(
        "No. Setup is guided step by step: store identity, customer service number, store link, first product, shipping method and store design. In the store designer you click any element and edit it live.",
        "لا. الإعداد موجَّه خطوة بخطوة: هوية المتجر، ورقم خدمة العملاء، ورابط المتجر، وأول منتج، وطريقة الشحن، وتصميم المتجر. وفي مصمّم المتجر تضغط على أي عنصر وتعدّله مباشرة.",
      ),
    },
    {
      q: bi("Can I try Dukkan before signing up?", "هل أستطيع تجربة دكان قبل التسجيل؟"),
      a: bi(
        "Yes. Open the demo and choose “Continue without an account” to explore a sample dashboard and store with demo data.",
        "نعم. افتح تجربة المنصة واختر «المتابعة بدون حساب» لتتجول في لوحة تحكم ومتجر تجريبيين ببيانات وهمية.",
      ),
    },
  ],
};
