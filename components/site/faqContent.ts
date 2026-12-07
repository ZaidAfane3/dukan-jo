import { REGISTRATION_NUMBER, SITE_DEFAULTS, type SiteQuestion } from "@/components/siteContent";
import { bi } from "./words";

/* The words of the FAQ page (/faq, components/site/faq.tsx), in both languages. Plain data, so the pages' server files
   read the title and description too.

   Every answer must stay true for the app as it is. Where the landing page (components/siteContent.ts faq) asks the same
   question, its checked answer is used as it is; its `pending` note ("to confirm") is kept and shown. The facts behind
   the others, so a later edit can check them again:
   - the ways to pay are drawn live from Diwan's settings (faq.tsx, platformPublic.ts storePays), never written here;
     card and CliQ take no money online (components/Orders.tsx payLine, storefront/Cart.tsx cardNote)
   - the six setup steps: components/content.ts onboarding.tasks; the designer edits any element live
   - checkout needs no account (components/safeOrder.ts: name, phone, address, a way to pay)
   - the demo: /demo, a sample store's dashboard with demo data (app/demo/page.tsx) */

const landing = (q: string) => SITE_DEFAULTS.faq.items.find((x) => x.q.en === q)!;
const LANDING_WHAT = landing("What is Dukkan?");
const LANDING_DELIVERY = landing("How are orders delivered?");

export const FAQ_META = {
  title: bi("FAQ", "الأسئلة الشائعة"),
  description: bi(
    "Straight answers about Dukkan: what it costs to start, the ways your customers pay, delivery, setup and the company behind it.",
    "إجابات مباشرة عن دكان: تكلفة البدء، وطرق الدفع لعملائك، والتوصيل، والإعداد، والشركة التي تقف خلفه.",
  ),
};

export const FAQ_WORDS = {
  eyebrow: FAQ_META.title,
  headline: { before: bi("", "إجابات"), highlight: bi("Straight", "مباشرة"), after: bi("answers.", ".") },
  lead: bi("Everything merchants ask before they start.", "كل ما يسأل عنه التجّار قبل أن يبدؤوا."),
  /* the question on the ways to pay: its answer is made on the page from the ways Diwan has on */
  pay: {
    q: bi("Which payment methods can my customers use?", "ما طرق الدفع التي يستطيع عملائي استخدامها؟"),
    names: { cliq: bi("CliQ", "كليك"), cash: bi("cash on delivery", "الدفع عند الاستلام"), card: bi("card", "البطاقة") },
    /* {list}: the ways, joined */
    answer: bi("Your store’s checkout can offer {list}. You choose which of them your store takes.", "يمكن لصفحة الدفع في متجرك أن تقدّم {list}. وأنت تختار ما يقبله متجرك منها."),
    card: bi(
      "With card, no card details are asked at checkout and nothing is charged online: the store arranges the payment with the customer.",
      "عند اختيار البطاقة لا تُطلب بيانات البطاقة في صفحة الدفع ولا يُخصم أي مبلغ أونلاين: يتفق المتجر مع العميل على الدفع.",
    ),
  },
};

/** The questions, in order; `pay` marks where the ways-to-pay question goes */
export const FAQ_ITEMS: (SiteQuestion | "pay")[] = [
  LANDING_WHAT,
  {
    q: bi("How much does it cost to create a store on Dukkan?", "كم تكلفة إنشاء متجر على دكان؟"),
    a: bi("You can start free. Some ready made themes in the theme store are paid.", "يمكنك أن تبدأ مجانًا. بعض الثيمات الجاهزة في متجر الثيمات مدفوعة."),
  },
  "pay",
  LANDING_DELIVERY,
  {
    q: bi("Do I need technical experience?", "هل أحتاج إلى خبرة تقنية؟"),
    a: bi(
      "No. Setup is guided step by step: store identity, customer service number, store link, first product, shipping method and store design. In the store designer you click any element and edit it live.",
      "لا. الإعداد موجَّه خطوة بخطوة: هوية المتجر، ورقم خدمة العملاء، ورابط المتجر، وأول منتج، وطريقة الشحن، وتصميم المتجر. وفي مصمّم المتجر تضغط على أي عنصر وتعدّله مباشرة.",
    ),
  },
  {
    q: bi("Can my customers buy without creating an account?", "هل يستطيع عملائي الشراء بدون إنشاء حساب؟"),
    a: bi("Yes. Customers buy directly, with no account needed.", "نعم. الشراء مباشر دون تعقيد أو إنشاء حساب."),
  },
  {
    q: bi("Can I see Dukkan before I start?", "هل أستطيع رؤية دكان قبل أن أبدأ؟"),
    a: bi("Yes. Try the demo to explore a sample store’s dashboard with demo data.", "نعم. افتح تجربة المنصة لتتجول في لوحة تحكم متجر تجريبي ببيانات وهمية."),
  },
  {
    q: bi("Is Dukkan a registered company?", "هل دكان شركة مسجّلة؟"),
    a: bi(
      `Yes. Dukkan is a Jordanian company registered with the Ministry of Industry, Trade and Supply, commercial registration ${REGISTRATION_NUMBER}, based in Amman.`,
      `نعم. دكان شركة أردنية مسجّلة لدى وزارة الصناعة والتجارة والتموين، ورقم السجل التجاري ${REGISTRATION_NUMBER}، ومقرّها في عمّان.`,
    ),
  },
  {
    q: bi("Which industries is Dukkan for?", "لأي القطاعات يناسب دكان؟"),
    a: bi(
      "Fashion, perfumes, jewelry, digital products, electronics, beauty, home goods and more.",
      "الأزياء، والعطور، والمجوهرات، والمنتجات الرقمية، والإلكترونيات، والعناية والتجميل، ومستلزمات المنزل، وغيرها.",
    ),
  },
];
