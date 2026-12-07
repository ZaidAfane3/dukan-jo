import { REGISTRATION_NUMBER, SITE_DEFAULTS } from "@/components/siteContent";
import { bi } from "./words";

/* The words of the About page (/about, components/site/about.tsx), in both languages. Plain data, so the pages' server
   files read the title and description too. Only what components/siteContent.ts already says about Dukkan: a registered
   Jordanian company in Amman (its registration number and the ministry's register), a team to write to. No team size,
   dates or figures. */

export const ABOUT_META = {
  title: bi("About", "من نحن"),
  description: bi(
    `Dukkan is a registered Jordanian company in Amman, commercial registration ${REGISTRATION_NUMBER}: one platform for payments, shipping, inventory and marketing, in your language.`,
    `دكان شركة أردنية مسجّلة في عمّان، رقم السجل التجاري ${REGISTRATION_NUMBER}: منصة واحدة للمدفوعات والشحن والمخزون والتسويق، بلغتك.`,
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
        `Registered with the Ministry of Industry, Trade and Supply, commercial registration ${REGISTRATION_NUMBER}.`,
        `مسجّلة لدى وزارة الصناعة والتجارة والتموين، ورقم السجل التجاري ${REGISTRATION_NUMBER}.`,
      ),
    },
    {
      title: bi("Based in Jordan", "مقرّنا في الأردن"),
      body: bi(
        "Our team and our office are in Amman, so you deal with a company that is close to you, in your own language.",
        "فريقنا ومكتبنا في عمّان، فتتعامل مع شركة قريبة منك وبلغتك.",
      ),
    },
    { title: bi("A real team to talk to", "فريق حقيقي تتحدث معه"), body: bi("Write to us at any time.", "راسلنا في أي وقت.") },
  ],
  /* the ministry's register: it has no address for one company's record, so the line says what to search for */
  registerUrl: SITE_DEFAULTS.legal.url,
  check: SITE_DEFAULTS.legal.check,
  howTo: SITE_DEFAULTS.legal.howTo,
};
