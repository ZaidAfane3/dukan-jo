import { bi, type Bi } from "./words";
import { GUIDE_SLUGS, guideTitle, type GuideSlug } from "./sitePages";

/* The words of the guides (/guides and /guides/<slug>, components/site/guides.tsx), in both languages. Plain data, so the
   pages' server files read their titles and descriptions too.

   Every sentence must stay true for the app as it is. The facts behind them, so a later edit can check them again:
   - the six setup steps and their names: components/content.ts onboarding.tasks (safeOrder.ts SETUP_STEPS); the customer
     service number is WhatsApp, a phone for calls, or both; the first product asks for a photo, a name and a price
   - the shipping step: Dukkan Ship, the merchant's own courier, or pickup from the store (content.ts onboarding.shipping)
   - ways to pay at a store: CliQ, cash on delivery and card, each one on or off in Diwan and chosen by the merchant
     (components/safeOrder.ts orderPays). CliQ and card take no money online: the order waits until the merchant marks
     the payment received (components/Orders.tsx payLine)
   - abandoned cart reminders are emails (server/storeCarts.ts); paid themes exist; no prices or fees are written here */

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
    "Practical guides for selling online in Jordan: how to start an online store, and which ways to pay fit your customers.",
    "أدلة عملية للبيع أونلاين في الأردن: كيف تنشئ متجرًا إلكترونيًا، وأي طرق الدفع تناسب عملاءك.",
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
      "How to create an online store in Jordan in six steps: store identity, customer service number, store link, first product, shipping method and store design.",
      "كيف تنشئ متجرًا إلكترونيًا في الأردن في ست خطوات: هوية المتجر، ورقم خدمة العملاء، ورابط المتجر، وأول منتج، وطريقة الشحن، وتصميم المتجر.",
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
            " to explore a sample store and its dashboard with demo data, so you see how a store is run before you add anything.",
            " لتتجول في متجر تجريبي ولوحة تحكمه ببيانات وهمية، فتعرف كيف يُدار المتجر قبل أن تضيف أي شيء.",
          ),
        ],
      },
      {
        title: bi("The six steps", "الخطوات الست"),
        steps: [
          { name: bi("Store identity.", "هوية المتجر."), text: bi("Your store name and logo. This is what customers see first.", "اسم متجرك وشعاره. هذا ما يراه عميلك أولًا.") },
          { name: bi("Customer service number.", "رقم خدمة العملاء."), text: bi("The WhatsApp or phone number your customers reach you on.", "رقم الواتساب أو الهاتف الذي يتواصل معك عليه عملاؤك.") },
          { name: bi("Store link.", "رابط المتجر."), text: bi("The address visitors use to reach your store, and the one you share on your accounts.", "العنوان الذي يصل منه الزوار إلى متجرك، وتشاركه على حساباتك.") },
          { name: bi("Your first product.", "إضافة أول منتج."), text: bi("A clear photo, a name and a price.", "صورة واضحة، واسم، وسعر.") },
          {
            name: bi("Shipping method.", "طريقة الشحن."),
            text: bi("Dukkan Ship at a flat price per order, the courier you already use, or pickup from your store.", "شحن دكان بسعر ثابت لكل طلب، أو شركة التوصيل التي تعمل معها، أو الاستلام من المتجر."),
          },
          { name: bi("Store design.", "تصميم المتجر."), text: bi("Pick a ready theme, then click any element and edit it live.", "اختر ثيمًا جاهزًا، ثم اضغط على أي عنصر وعدّله مباشرة.") },
        ],
      },
      {
        title: bi("After launch", "بعد الإطلاق"),
        body: [
          bi(
            "Choose the ways your customers can pay, such as CliQ or cash on delivery. Then use discount coupons, and abandoned cart reminders by email, to turn visitors into buyers. Also read ",
            "اختر طرق الدفع التي يستخدمها عملاؤك، مثل كليك أو الدفع عند الاستلام. ثم استخدم كوبونات الخصم، وتذكير السلات المتروكة عبر البريد الإلكتروني، لتحويل الزوار إلى مشترين. اقرأ أيضًا ",
          ),
          { text: bi("CliQ or cash on delivery?", "كليك أم الدفع عند الاستلام؟"), href: "/guides/cliq-cash-on-delivery" },
        ],
      },
      {
        title: bi("How much does an online store cost?", "كم تكلفة إنشاء متجر إلكتروني؟"),
        body: [bi("On Dukkan you start free. Some ready themes in the theme store are paid.", "على دكان تبدأ مجانًا. بعض الثيمات الجاهزة في متجر الثيمات مدفوعة.")],
      },
    ],
  },
  "cliq-cash-on-delivery": {
    headline: { before: bi("CliQ or", "كليك أم"), highlight: bi("cash on delivery", "الدفع عند الاستلام"), after: bi("?", "؟") },
    blurb: bi("The ways to pay your customers in Jordan expect, and when each one fits.", "طرق الدفع التي يتوقعها عملاؤك في الأردن، ومتى تناسب كل واحدة."),
    description: bi(
      "CliQ or cash on delivery? When each way to pay fits your customers in Jordan, and how to offer both in one store.",
      "كليك أم الدفع عند الاستلام؟ متى تناسب كل طريقة دفع عملاءك في الأردن، وكيف تقدّم الاثنتين في متجر واحد.",
    ),
    answer: bi(
      "You don't have to pick just one. Offering more than one way to pay lets each customer pay the way they trust: CliQ for people who transfer from their bank app, and cash on delivery for people who haven't bought from you before. On Dukkan your checkout can offer both, and the customer chooses.",
      "لا داعي لأن تختار واحدة فقط. حين تقدّم أكثر من طريقة دفع يدفع كل عميل بالطريقة التي يثق بها: كليك لمن يحوّل من تطبيق البنك، والدفع عند الاستلام لمن لم يشترِ منك بعد. على دكان تستطيع صفحة الدفع في متجرك تقديم الاثنتين، والعميل يختار.",
    ),
    sections: [
      {
        title: bi("CliQ", "كليك"),
        body: [
          bi(
            "An instant transfer from a bank or wallet app in Jordan. A good fit for people who prefer paying from their own account without typing card details. On Dukkan, a CliQ order waits as awaiting payment until you mark the payment received in your dashboard.",
            "تحويل فوري من تطبيق البنك أو المحفظة في الأردن. مناسب لمن يفضّل الدفع من حسابه مباشرة بدون إدخال بيانات بطاقة. على دكان، يبقى طلب كليك بانتظار الدفع حتى تؤكد استلام المبلغ من لوحة التحكم.",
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
            "Show both at checkout and let the customer choose. On Dukkan you choose which ways to pay your store offers, and you see every order in one place with its payment status. More on the ",
            "اعرض الطريقتين في صفحة الدفع، واترك العميل يختار. على دكان تختار طرق الدفع التي يقدّمها متجرك، وترى كل الطلبات في مكان واحد مع حالة الدفع لكل طلب. المزيد في ",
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
