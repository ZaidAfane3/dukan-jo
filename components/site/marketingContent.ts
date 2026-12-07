import { bi } from "./words";

/* The words of the marketing page (/solutions/marketing and /en/solutions/marketing), in both languages. Plain data,
   so the server reads the title and description for the page's metadata (components/site/marketing.tsx draws the rest).
   Only what the dashboard's Marketing pages really do: coupons, free delivery, abandoned cart reminders and campaigns
   go by email; WhatsApp, automatic reminders and repurchase reminders are "coming soon" there, and here. */

export const MARKETING_META = {
  title: bi("Marketing", "التسويق"),
  description: bi(
    "Discount coupons, free delivery above an amount you set, abandoned cart reminders and email campaigns to your customers, all in Dukkan.",
    "كوبونات خصم، وتوصيل مجاني فوق مبلغ تحدّده، وتذكير أصحاب السلات المتروكة، وحملات بالبريد الإلكتروني لعملائك، كلها في دكان.",
  ),
};

export const MARKETING = {
  hero: {
    eyebrow: bi("Marketing", "التسويق"),
    title: { before: bi("Sell", "بِع"), highlight: bi("more", "أكثر"), after: bi("to people who already know you.", "لمن يعرفك أصلًا.") },
    lead: bi(
      "Discount coupons, free delivery above an amount you set, reminders for abandoned carts and email campaigns to your customers.",
      "كوبونات خصم، وتوصيل مجاني فوق مبلغ تحدّده، وتذكير أصحاب السلات المتروكة، وحملات بالبريد الإلكتروني لعملائك.",
    ),
    alt: bi("The abandoned carts page in Dukkan", "صفحة السلات المتروكة في دكان"),
  },
  offers: {
    eyebrow: bi("Offers", "العروض"),
    title: bi("Coupons and offers under your control.", "كوبونات وعروض تحت سيطرتك."),
    points: [
      bi("Create and schedule discount coupons.", "أنشئ كوبونات خصم وجدولها."),
      bi("Automatic free delivery above an amount you set.", "توصيل مجاني تلقائي فوق مبلغ تحدّده."),
      bi(
        "Email campaigns: one message to everyone who ordered and every newsletter subscriber.",
        "حملات بالبريد الإلكتروني: رسالة واحدة لكل من طلب منك ولكل المشتركين في نشرتك البريدية.",
      ),
    ],
    /* the coupons card: coupons as Dukkan makes them (percent, fixed, free shipping, next order; a minimum order, an end
       date, a status and the times used), shown with made-up values */
    card: {
      title: bi("Discount coupons", "كوبونات الخصم"),
      off: bi("off", "خصم"),
      min: bi("On orders over 20 JOD", "على الطلبات فوق 20 د.أ"),
      until: bi("Until 31 December", "حتى 31 ديسمبر"),
      used: bi("Used {n} times", "استُخدم {n} مرة"),
      copy: bi("Copy", "نسخ"),
      copied: bi("Code copied", "تم نسخ الكود"),
      ship: bi("Free delivery", "توصيل مجاني"),
      next: bi("5 JOD off the next order", "5 د.أ للطلب القادم"),
      statuses: [bi("Active", "مفعّل"), bi("Scheduled", "مجدول"), bi("Disabled", "معطّل"), bi("Expired", "منتهي")],
    },
  },
  carts: {
    eyebrow: bi("Reports", "التقارير"),
    title: bi("Know who left a cart, and who to remind.", "اعرف من ترك سلته ولِمَن ترسل التذكير."),
    points: [
      bi("Abandoned carts, their recovery rate and potential lost income.", "السلات المتروكة ومعدل استعادتها والدخل المحتمل فقدانه."),
      bi("Remind a customer by email: one reminder a day, at most 3 per cart.", "ذكّر العميل بالبريد الإلكتروني: تذكير واحد في اليوم، وثلاثة على الأكثر لكل سلة."),
      bi("Sales, orders, customers, visitors, payments and inventory reports.", "تقارير المبيعات والطلبات والعملاء والزوار والمدفوعات والمخزون."),
    ],
    soon: bi("Coming soon", "قريبًا"),
    soonText: bi("Reminders by WhatsApp, automatic reminders and repurchase reminders.", "التذكير عبر واتساب، والتذكيرات التلقائية، وتذكيرات إعادة الشراء."),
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
