import { bi } from "./words";

/* The words of the store design page (/solutions/store-design and /en/solutions/store-design), in both languages.
   Plain data, so the server reads the title and description for the page's metadata (components/site/storeDesign.tsx
   draws the rest). Every line is what the store designer (/design) really does today. */

export const STORE_DESIGN_META = {
  title: bi("Store design", "تصميم المتجر"),
  description: bi(
    "Click any part of your store and edit it live in Dukkan's store designer, or start from a ready theme. No designer and no developer needed.",
    "اضغط على أي جزء من متجرك وعدّله مباشرة في مصمّم المتجر في دكان، أو ابدأ من ثيم جاهز. لا تحتاج إلى مصمم ولا إلى مبرمج.",
  ),
};

export const STORE_DESIGN = {
  hero: {
    eyebrow: bi("Design", "التصميم"),
    title: { before: bi("Your store, the way", "متجرك، بالشكل الذي"), highlight: bi("you", "تريده"), after: bi("want it.", ".") },
    lead: bi("Click any element and edit it live. No designer and no developer needed.", "اضغط على أي عنصر وعدّله مباشرة. لا تحتاج إلى مصمم ولا إلى مبرمج."),
    alt: bi("The Dukkan store designer with a live preview", "مصمّم المتجر في دكان مع معاينة مباشرة"),
  },
  designer: {
    eyebrow: bi("Store designer", "مصمّم المتجر"),
    title: bi("Change the look yourself.", "غيّر الشكل بنفسك."),
    points: [
      bi("Click any element and edit it live.", "اضغط على أي عنصر وعدّله مباشرة."),
      bi(
        "A cover of pictures or colours, and a website background in a picture, a GIF or a short looping video.",
        "غلاف بالصور أو الألوان، وخلفية للموقع بصورة أو GIF أو فيديو قصير متكرر.",
      ),
      bi("Arrange your sections your way.", "رتّب أقسام متجرك كما تريد."),
    ],
    alt: bi("The colourful Lamma theme", "ثيم لَمّة الملوّن"),
  },
  themes: {
    eyebrow: bi("Themes", "الثيمات"),
    title: bi("Start from a ready theme.", "ابدأ من ثيم جاهز."),
    points: [
      bi("Ready designs for your store: pick one, use it, then make it yours.", "تصاميم جاهزة لمتجرك: اختر واحدًا، واستخدمه، ثم اجعله لك."),
      bi("Your existing products are imported into the theme automatically.", "تُستورد منتجاتك الحالية في الثيم تلقائيًا."),
      bi("Save your current design as a theme.", "احفظ تصميمك الحالي كثيم."),
    ],
    link: { label: bi("See the themes", "تصفّح الثيمات"), href: "/solutions/themes" },
    alt: bi("The Misk theme", "ثيم مِسك"),
  },
  faq: [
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
    {
      q: bi("How much does it cost to create a store on Dukkan?", "كم تكلفة إنشاء متجر على دكان؟"),
      a: bi("You can start free. Some ready made themes in the theme store are paid.", "يمكنك أن تبدأ مجانًا. بعض الثيمات الجاهزة في متجر الثيمات مدفوعة."),
    },
  ],
};
