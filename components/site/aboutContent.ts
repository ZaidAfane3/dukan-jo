import { bi } from "./words";

/* The words of the About page (/about, components/site/about.tsx), in both languages. Plain data, so the pages' server
   files read the title and description too. The words are the mock-up's, word for word (Dukkan-Dashboard-Redesign
   about.html / about-en.html), by the owner's decision of 7 Dec 2026: the site is not public yet. */

export const ABOUT_META = {
  title: bi("About", "من نحن"),
  description: bi(
    "Dukkan is a Jordanian company registered with the Ministry of Industry, Trade and Supply, registration 016703, with our team and office in Amman.",
    "دكان شركة أردنية مسجّلة لدى وزارة الصناعة والتجارة والتموين برقم سجل تجاري 016703، وفريقنا ومكتبنا في عمّان. نبني تجارة ذكية للأردن وما بعده.",
  ),
};

export const ABOUT_WORDS = {
  eyebrow: ABOUT_META.title,
  headline: { before: bi("Smart commerce for Jordan", "تجارة ذكية للأردن"), highlight: bi("and beyond", "وما بعده"), after: bi(".", ".") },
  lead: bi(
    "We believe your success shouldn't need complexity. So we built one platform for payments, shipping, inventory and marketing, in your language.",
    "نؤمن أن نجاحك لا يحتاج إلى تعقيد. لذلك بنينا منصة تجمع المدفوعات والشحن والمخزون والتسويق في مكانٍ واحد، بلغتك.",
  ),
  facts: [
    {
      title: bi("A registered company", "شركة مسجّلة"),
      body: bi(
        "Registered with the Ministry of Industry, Trade and Supply, commercial registration 016703.",
        "مسجّلة لدى وزارة الصناعة والتجارة والتموين، ورقم السجل التجاري 016703.",
      ),
    },
    {
      title: bi("Based in Jordan", "مقرّنا في الأردن"),
      body: bi(
        "Our team and our office are in Amman, so you deal with a company that is close to you, in your own language.",
        "فريقنا ومكتبنا في عمّان، فتتعامل مع شركة قريبة منك وبلغتك.",
      ),
    },
    {
      title: bi("A real team to talk to", "فريق حقيقي تتحدث معه"),
      body: bi("Write to us at any time. Our contact details are on every page.", "راسلنا في أي وقت. بيانات التواصل معنا في كل صفحة."),
    },
  ],
  registerUrl: "https://ccr.mit.gov.jo/mitq/faces/HomePage",
  check: bi("Check the registration", "تحقق من السجل"),
  email: "hello@dukkan.store",
  /* the mock-up's line, with its own "to come" note */
  founders: bi("Founder story and photos", "قصة المؤسسين وصورهم"),
  foundersPending: bi("Content to come from Dukkan", "بانتظار المحتوى من دكان"),
};
