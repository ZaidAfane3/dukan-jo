import { COST_Q, TECHNICAL_Q, TRY_Q } from "./questions";
import { bi } from "./words";

/* The words of the store design page (/solutions/store-design and /en/solutions/store-design), in both languages.
   Plain data, so the server reads the title and description for the page's metadata (components/site/storeDesign.tsx
   draws the rest). Every line is the mock-up's, word for word. */

export const STORE_DESIGN_META = {
  title: bi("Store design", "تصميم المتجر"),
  description: bi(
    "The Bastah store designer: click any element and edit it live, add a hero in picture, GIF or video, arrange your sections, or start from a ready theme.",
    "مصمّم متجر بسطة: اضغط على أي عنصر وعدّله مباشرة، وأضف غلافًا بصورة أو GIF أو فيديو، ورتّب أقسام متجرك كما تريد، أو ابدأ من ثيم جاهز.",
  ),
};

export const STORE_DESIGN = {
  hero: {
    eyebrow: bi("Design", "التصميم"),
    title: { before: bi("Your store, the way", "متجرك، بالشكل الذي"), highlight: bi("you", "تريده"), after: bi("want it.", ".") },
    lead: bi("Click any element and edit it live. No designer and no developer needed.", "اضغط على أي عنصر وعدّله مباشرة. لا تحتاج إلى مصمم ولا إلى مبرمج."),
    alt: bi("The Bastah store designer with a live preview", "مصمّم المتجر في بسطة مع معاينة مباشرة"),
  },
  designer: {
    eyebrow: bi("Store designer", "مصمّم المتجر"),
    title: bi("Change the look yourself.", "غيّر الشكل بنفسك."),
    points: [
      bi("Click any element and edit it live.", "اضغط على أي عنصر وعدّله مباشرة."),
      bi("Hero and website background in picture, GIF or video.", "غلاف وخلفية بصورة أو GIF أو فيديو."),
      bi("Arrange your sections your way.", "رتّب أقسام متجرك كما تريد."),
    ],
    alt: bi("The colourful Lamma theme", "ثيم لَمّة الملوّن"),
  },
  themes: {
    eyebrow: bi("Themes", "الثيمات"),
    title: bi("Start from a ready theme.", "ابدأ من ثيم جاهز."),
    points: [
      bi("Ready designs for your store: buy one, use it, then make it yours.", "تصاميم جاهزة لمتجرك: اشترِ واحدًا، واستخدمه، ثم اجعله لك."),
      bi("Your existing products are imported into the theme automatically.", "تُستورد منتجاتك الحالية في الثيم تلقائيًا."),
      bi("Save your current design as a theme.", "احفظ تصميمك الحالي كثيم."),
    ],
    alt: bi("The Misk theme", "ثيم مِسك"),
  },
  faq: [
    TECHNICAL_Q,
    TRY_Q,
    COST_Q,
  ],
};
