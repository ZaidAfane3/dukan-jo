import type { SiteQuestion } from "@/components/siteContent";
import { bi } from "./words";

/* The words of the FAQ page (/faq, components/site/faq.tsx), in both languages. Plain data, so the pages' server files
   read the title and description too.

   The questions and answers are the mock-up's, word for word (Dukkan-Dashboard-Redesign faq.html / faq-en.html), by the
   owner's decision of 7 Dec 2026: the site is not public yet. The one `pending` note is the mock-up's own. */

export const FAQ_META = {
  title: bi("FAQ", "الأسئلة الشائعة"),
  description: bi(
    "Straight answers about Dukkan: cost, Visa, CliQ and cash on delivery payments, payouts, shipping, design, and the company registration in Jordan.",
    "إجابات مباشرة عن دكان: التكلفة، وطرق الدفع بفيزا وكليك والدفع عند الاستلام، وتحويل المبالغ، والشحن، والتصميم، وتسجيل الشركة في الأردن.",
  ),
};

export const FAQ_WORDS = {
  eyebrow: FAQ_META.title,
  headline: { before: bi("", "إجابات"), highlight: bi("Straight", "مباشرة"), after: bi("answers.", ".") },
  lead: bi("Everything merchants ask before they start.", "كل ما يسأل عنه التجّار قبل أن يبدؤوا."),
};

/** The questions, in order */
export const FAQ_ITEMS: SiteQuestion[] = [
  {
    q: bi("What is Dukkan?", "ما هو دكان؟"),
    a: bi(
      "Dukkan is a Jordanian platform for building online stores. You build your store in minutes and connect payments, shipping, inventory and marketing in one place, with no technical fuss.",
      "دكان منصة أردنية لإنشاء المتاجر الإلكترونية. تنشئ متجرك في دقائق، وتربط المدفوعات والشحن والمخزون والتسويق في مكانٍ واحد، بدون أي تعقيد تقني.",
    ),
  },
  {
    q: bi("How much does it cost to create a store on Dukkan?", "كم تكلفة إنشاء متجر على دكان؟"),
    a: bi(
      "You can start free, and your first 5 orders are free. Some ready made themes in the theme store are paid; for example the Misk theme is 19.99 JOD.",
      "يمكنك أن تبدأ مجانًا، وأول 5 طلبات مجانية. بعض الثيمات الجاهزة في متجر الثيمات مدفوعة، فمثلًا ثيم «مِسك» سعره 19.99 د.أ.",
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
  {
    q: bi("Do I need technical experience?", "هل أحتاج إلى خبرة تقنية؟"),
    a: bi(
      "No. Setup is guided step by step: store identity, customer service number, store link, first product, shipping method and store design. In the store designer you click any element and edit it live.",
      "لا. الإعداد موجَّه خطوة بخطوة: هوية المتجر، ورقم خدمة العملاء، ورابط المتجر، وأول منتج، وطريقة الشحن، وتصميم المتجر. وفي مصمّم المتجر تضغط على أي عنصر وتعدّله مباشرة.",
    ),
  },
  {
    q: bi("Can my customers buy without creating an account?", "هل يستطيع عملائي الشراء بدون إنشاء حساب؟"),
    a: bi(
      "Yes. Customers buy directly, with no account needed, and can sign in with their mobile number or email.",
      "نعم. الشراء مباشر دون تعقيد أو إنشاء حساب، ويمكن للعميل تسجيل الدخول برقم جواله أو ببريده الإلكتروني.",
    ),
  },
  {
    q: bi("Can I try Dukkan before signing up?", "هل أستطيع تجربة دكان قبل التسجيل؟"),
    a: bi(
      "Yes. Open the demo and choose “Continue without an account” to explore a sample dashboard and store with demo data.",
      "نعم. افتح تجربة المنصة واختر «المتابعة بدون حساب» لتتجول في لوحة تحكم ومتجر تجريبيين ببيانات وهمية.",
    ),
  },
  {
    q: bi("Is Dukkan a registered company?", "هل دكان شركة مسجّلة؟"),
    a: bi(
      "Yes. Dukkan is a Jordanian company registered with the Ministry of Industry, Trade and Supply, commercial registration 016703, based in Amman.",
      "نعم. دكان شركة أردنية مسجّلة لدى وزارة الصناعة والتجارة والتموين، ورقم السجل التجاري 016703، ومقرّها في عمّان.",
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
