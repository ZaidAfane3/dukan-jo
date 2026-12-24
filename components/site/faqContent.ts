import { WHAT_Q, PAY_Q, MONEY_Q, DELIVERY_Q, type SiteQuestion } from "@/components/siteContent";
import { COST_Q, TECHNICAL_Q, NO_ACCOUNT_Q, TRY_Q } from "./questions";
import { bi } from "./words";

/* The words of the FAQ page (/faq, components/site/faq.tsx), in both languages. Plain data, so the pages' server files
   read the title and description too.

   The questions and answers are the mock-up's, word for word (Dukkan-Dashboard-Redesign faq.html / faq-en.html), by the
   owner's decision of 7 Dec 2026: the site is not public yet. The one `pending` note is the mock-up's own. */

export const FAQ_META = {
  title: bi("FAQ", "الأسئلة الشائعة"),
  description: bi(
    "Straight answers about Bastah: cost, Visa, CliQ and cash on delivery payments, when your money arrives, shipping, design, and the company registration in Jordan.",
    "إجابات مباشرة عن بسطة: التكلفة، وطرق الدفع بفيزا وكليك والدفع عند الاستلام، وموعد وصول أموالك، والشحن، والتصميم، وتسجيل الشركة في الأردن.",
  ),
};

export const FAQ_WORDS = {
  eyebrow: FAQ_META.title,
  headline: { before: bi("", "إجابات"), highlight: bi("Straight", "مباشرة"), after: bi("answers.", ".") },
  lead: bi("Everything merchants ask before they start.", "كل ما يسأل عنه التجّار قبل أن يبدؤوا."),
};

/** The questions, in order */
export const FAQ_ITEMS: SiteQuestion[] = [
  WHAT_Q,
  COST_Q,
  PAY_Q,
  MONEY_Q,
  DELIVERY_Q,
  TECHNICAL_Q,
  NO_ACCOUNT_Q,
  TRY_Q,
  {
    q: bi("Is Bastah a registered company?", "هل بسطة شركة مسجّلة؟"),
    a: bi(
      "Yes. Bastah is a Jordanian company registered with the Ministry of Industry, Trade and Supply, commercial registration 016703, based in Amman.",
      "نعم. بسطة شركة أردنية مسجّلة لدى وزارة الصناعة والتجارة والتموين، ورقم السجل التجاري 016703، ومقرّها في عمّان.",
    ),
  },
  {
    q: bi("Which industries is Bastah for?", "لأي القطاعات تناسب بسطة؟"),
    a: bi(
      "Fashion, perfumes, jewelry, digital products, electronics, beauty, home goods and more.",
      "الأزياء، والعطور، والمجوهرات، والمنتجات الرقمية، والإلكترونيات، والعناية والتجميل، ومستلزمات المنزل، وغيرها.",
    ),
  },
];
