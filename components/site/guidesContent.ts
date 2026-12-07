import { bi, type Bi } from "./words";
import { GUIDE_SLUGS, guideTitle, type GuideSlug } from "./sitePages";

/* The words of the guides (/guides and /guides/<slug>, components/site/guides.tsx), in both languages. Plain data, so the
   pages' server files read their titles and descriptions too.

   The words are the mock-up's, word for word (Dukkan-Dashboard-Redesign guides*.html), by the owner's decision of 7 Dec 2026:
   the site is not public yet. */

/** A piece of a paragraph: words, or words that link somewhere (a page of the site, or the sign-up / demo) */
export type GuideSeg = Bi | { text: Bi; href: string };
export type GuideSection = { title: Bi; body?: GuideSeg[]; steps?: { name: Bi; text: Bi }[] };
export type Guide = {
  /* the big title with its one orange word */
  headline: { before: Bi; highlight: Bi; after: Bi };
  /* the line under the title on the guides list */
  blurb: Bi;
  /* the search engines' description */
  description: Bi;
  /* the short answer at the top */
  answer: Bi;
  sections: GuideSection[];
};

export const GUIDES_WORDS = {
  title: bi("Guides", "الأدلة"),
  description: bi(
    "Practical guides from Dukkan for merchants in Jordan: how to create an online store step by step, and how to choose between CliQ, cards and cash on delivery.",
    "أدلة عملية من دكان للتجّار في الأردن: كيف تنشئ متجرًا إلكترونيًا خطوة بخطوة، وكيف تختار بين كليك والبطاقات والدفع عند الاستلام.",
  ),
  headline: { before: bi("", "خطوات"), highlight: bi("Practical", "عملية"), after: bi("steps for selling online.", "للبيع أونلاين.") },
  eyebrow: bi("Guide", "دليل"),
  read: bi("Read the guide", "اقرأ الدليل"),
};

export const GUIDES: Record<GuideSlug, Guide> = {
  "start-online-store-jordan": {
    headline: { before: bi("How do you create an online store in", "كيف تنشئ متجرًا إلكترونيًا في"), highlight: bi("Jordan", "الأردن"), after: bi("?", "؟") },
    blurb: bi("Six steps from idea to first order.", "ست خطوات من الفكرة حتى أول طلب."),
    description: bi(
      "A practical guide to creating an online store in Jordan: store identity, service number, store link, first product, shipping and design. Start free on Dukkan.",
      "دليل عملي لإنشاء متجر إلكتروني في الأردن: هوية المتجر، ورقم خدمة العملاء، ورابط المتجر، وأول منتج، وطريقة الشحن، والتصميم. ابدأ مجانًا على دكان.",
    ),
    answer: bi(
      "You create an online store in Jordan in six steps: choose your store identity, add a customer service number, claim your store link, add your first product, pick a shipping method, then design your store. On Dukkan you start free and setup is guided step by step.",
      "تنشئ متجرًا إلكترونيًا في الأردن في ست خطوات: اختر هوية متجرك، وأضف رقم خدمة العملاء، واحجز رابط متجرك، وأضف أول منتج، واختر طريقة الشحن، ثم صمّم متجرك. على دكان تبدأ مجانًا، والإعداد موجَّه خطوة بخطوة.",
    ),
    sections: [
      {
        title: bi("Before you start: try a ready store", "قبل أن تبدأ: جرّب متجرًا جاهزًا"),
        body: [
          bi("Open the ", "افتح "),
          { text: bi("demo", "تجربة المنصة"), href: "/demo" },
          bi(
            " and choose “Continue without an account”. You will explore a sample dashboard and store with demo data, so you see what your store will look like before adding anything.",
            " واختر «المتابعة بدون حساب». ستتجول في لوحة تحكم ومتجر تجريبيين ببيانات وهمية، فتعرف شكل متجرك قبل أن تضيف أي شيء.",
          ),
        ],
      },
      {
        title: bi("The six steps", "الخطوات الست"),
        steps: [
          { name: bi("Store identity.", "هوية المتجر."), text: bi("Your store name and logo. This is what customers see first.", "اسم متجرك وشعاره. هذا ما يراه عميلك أولًا.") },
          { name: bi("Customer service number.", "رقم خدمة العملاء."), text: bi("The number your customers reach you on.", "الرقم الذي يتواصل معك عليه عملاؤك.") },
          { name: bi("Store link.", "رابط المتجر."), text: bi("The address visitors use to reach your store, and the one you share on your accounts.", "العنوان الذي يصل منه الزوار إلى متجرك، وتشاركه على حساباتك.") },
          {
            name: bi("Your first product.", "إضافة أول منتج."),
            text: bi("A clear photo, a name, a price and a short description that answers the customer’s questions.", "صورة واضحة، واسم، وسعر، ووصف قصير يجيب عن أسئلة العميل."),
          },
          {
            name: bi("Shipping method.", "طريقة الشحن."),
            text: bi("Dukkan Ship at a flat price per order, the courier you already use, or pick up from the store.", "شحن دكان بسعر ثابت لكل طلب، أو شركة التوصيل التي تعمل معها، أو الاستلام من المتجر."),
          },
          { name: bi("Store design.", "تصميم المتجر."), text: bi("Pick a ready theme, then click any element and edit it live.", "اختر ثيمًا جاهزًا، ثم اضغط على أي عنصر وعدّله مباشرة.") },
        ],
      },
      {
        title: bi("After launch", "بعد الإطلاق"),
        body: [
          bi(
            "Activate payments (within a day) so customers can pay by Visa, Apple Pay, CliQ or on delivery, with payouts after the customer’s return period ends, or after one day. Then use coupons and abandoned cart recovery to turn visitors into buyers. Also read ",
            "فعّل المدفوعات (خلال يوم واحد) ليدفع عملاؤك بفيزا أو ابل باي أو كليك أو عند الاستلام، وتصلك المبالغ بعد انتهاء فترة الإرجاع لدى الزبون أو بعد يوم واحد. ثم استخدم الكوبونات واسترجاع السلات المتروكة لتحويل الزوار إلى مشترين. اقرأ أيضًا ",
          ),
          { text: bi("CliQ or cash on delivery?", "كليك أم الدفع عند الاستلام؟"), href: "/guides/cliq-cash-on-delivery" },
        ],
      },
      {
        title: bi("How much does an online store cost?", "كم تكلفة إنشاء متجر إلكتروني؟"),
        body: [bi("On Dukkan you start free. Some ready themes are paid, such as the Misk theme at 19.99 JOD.", "على دكان تبدأ مجانًا. بعض الثيمات الجاهزة مدفوعة، مثل ثيم «مِسك» بسعر 19.99 د.أ.")],
      },
    ],
  },
  "cliq-cash-on-delivery": {
    headline: { before: bi("CliQ or", "كليك أم"), highlight: bi("cash on delivery", "الدفع عند الاستلام"), after: bi("?", "؟") },
    blurb: bi("The payment methods your customers in Jordan expect, and when each one fits.", "طرق الدفع التي يتوقعها عملاؤك في الأردن، ومتى تناسب كل واحدة."),
    description: bi(
      "Which payment methods should your online store in Jordan offer? A simple comparison of CliQ, cards, Apple Pay and cash on delivery, and when each one fits.",
      "أي طرق الدفع تقدّم في متجرك الإلكتروني في الأردن؟ مقارنة بسيطة بين كليك والبطاقات وابل باي والدفع عند الاستلام، ومتى تناسب كل واحدة.",
    ),
    answer: bi(
      "Do not pick just one. Successful stores offer more than one payment method: cards and Apple Pay for people who want to pay fast, CliQ for people who transfer from their bank app, and cash on delivery for people who have not tried you yet. On Dukkan you offer all four in one store.",
      "لا تختر واحدة فقط. المتاجر الناجحة تقدّم أكثر من طريقة دفع: البطاقات وابل باي لمن يريد الدفع بسرعة، وكليك لمن يحوّل من تطبيق البنك، والدفع عند الاستلام لمن لم يجرّبك بعد. على دكان تقدّم الأربعة في متجر واحد.",
    ),
    sections: [
      {
        title: bi("Cards and Apple Pay", "البطاقات وابل باي"),
        body: [
          bi(
            "The fastest way to check out on a phone. A good fit for people used to buying online who want to finish in seconds.",
            "أسرع طريقة لإتمام الشراء على الجوال. مناسبة لمن اعتاد الشراء أونلاين ويريد إنهاء الطلب في ثوانٍ.",
          ),
        ],
      },
      {
        title: bi("CliQ", "كليك"),
        body: [
          bi(
            "An instant transfer from a bank or wallet app. A good fit for people who prefer paying from their own account without typing card details.",
            "تحويل فوري من تطبيق البنك أو المحفظة. مناسب لمن يفضّل الدفع من حسابه مباشرة بدون إدخال بيانات بطاقة.",
          ),
        ],
      },
      {
        title: bi("Cash on delivery", "الدفع عند الاستلام"),
        body: [
          bi(
            "Reassures a customer buying from you for the first time, because they pay when the order arrives. Handle these orders carefully and confirm the customer’s number and address before shipping.",
            "يطمئن العميل الذي يشتري منك لأول مرة، لأنه يدفع عندما يستلم طلبه. تابع هذه الطلبات بعناية، وتأكد من رقم العميل وعنوانه قبل الشحن.",
          ),
        ],
      },
      {
        title: bi("How to combine them", "كيف تجمع بينها؟"),
        body: [
          bi(
            "Show every method at checkout and let the customer choose. On Dukkan, payouts arrive after the customer’s return period ends, or after one day, and you see paid and cash on delivery orders in one place. More on the ",
            "اعرض كل الطرق في صفحة الدفع، واترك العميل يختار. في دكان تصلك المبالغ بعد انتهاء فترة الإرجاع لدى الزبون أو بعد يوم واحد، وترى المدفوع والدفع عند الاستلام في مكان واحد. المزيد في ",
          ),
          { text: bi("payments page", "صفحة المدفوعات"), href: "/solutions/payments" },
          bi(".", "."),
        ],
      },
    ],
  },
};

export const guideList = () => GUIDE_SLUGS.map((slug) => ({ slug, title: guideTitle(slug), ...GUIDES[slug] }));

/** A guide's page title (the browser tab, the search engines): its question */
export const guidePageTitle = (slug: GuideSlug): Bi => {
  const h = GUIDES[slug].headline;
  const join = (l: "en" | "ar") => `${h.before[l]} ${h.highlight[l]}${h.after[l]}`.trim();
  return { en: join("en"), ar: join("ar") };
};
