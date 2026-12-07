import { bi } from "./words";

/* The words of the themes page (/solutions/themes and /en/solutions/themes), in both languages. Plain data, so the
   server reads the title and description for the page's metadata (components/site/themes.tsx draws the rest). The
   themes are the code's own (components/themes.ts): Lamma ("lamma"), Misk ("atelier") and Dukkan Founders ("mada",
   free); each opens its demo store at /store?theme=<id>. No prices on the website. */

export const THEMES_META = {
  title: bi("Themes", "الثيمات"),
  description: bi(
    "Ready designs for your Dukkan store: pick a theme, use it, then make it yours in the store designer. See Lamma, Misk and Dukkan Founders.",
    "تصاميم جاهزة لمتجرك على دكان: اختر ثيمًا، واستخدمه، ثم اجعله لك في مصمّم المتجر. تعرّف على لَمّة ومِسك ومؤسسو دكان.",
  ),
};

export const THEMES_PAGE = {
  hero: {
    eyebrow: bi("Themes", "الثيمات"),
    title: { before: bi("Ready designs that become", "تصاميم جاهزة، تصبح"), highlight: bi("yours", "لك"), after: bi(".", ".") },
    lead: bi(
      "Ready designs for your store. Pick one, use it, then make it yours in the store designer.",
      "تصاميم جاهزة لمتجرك. اختر واحدًا، واستخدمه، ثم اجعله لك في مصمّم المتجر.",
    ),
  },
  lamma: {
    eyebrow: bi("Lamma", "لَمّة"),
    title: bi("A playful, colourful homepage for clothing and youth stores.", "صفحة رئيسية مرحة وملوّنة للملابس ومتاجر الشباب."),
    lead: bi(
      "A bright page with a bold headline, a photo collage, colourful quick buttons and rounded product cards.",
      "صفحة مشرقة بعنوان عريض، وكولاج من الصور، وأزرار سريعة ملوّنة، وبطاقات منتجات بحواف دائرية.",
    ),
    link: { label: bi("Preview Lamma", "معاينة لَمّة"), href: "/store?theme=lamma" },
    alt: bi("The Lamma theme on desktop", "ثيم لَمّة على الكمبيوتر"),
    phoneAlt: bi("The Lamma theme on a phone", "ثيم لَمّة على الجوال"),
  },
  misk: {
    eyebrow: bi("Misk", "مِسك"),
    title: bi("A luxury homepage for any store.", "صفحة رئيسية فاخرة لأي متجر."),
    points: [
      bi("A large picture beside the headline with price and size.", "صورة كبيرة بجانب العنوان مع السعر والحجم."),
      bi("A dark strip for short words: sections, materials, features.", "شريط داكن لكلمات قصيرة: أقسام، خامات، مزايا."),
      bi("Glass style collections and large banners with expressive display type.", "مجموعات بشكل زجاجي وبنرات كبيرة بخطوط عرض معبّرة."),
      bi("Light headings, generous spacing and a faint star pattern.", "عناوين خفيفة ومسافات واسعة ونقش نجوم خافت."),
    ],
    link: { label: bi("Preview Misk", "معاينة مِسك"), href: "/store?theme=atelier" },
    alt: bi("The Misk theme", "ثيم مِسك"),
  },
  founders: {
    eyebrow: bi("Dukkan Founders", "مؤسسو دكان"),
    title: bi("Try a live fashion store now.", "جرّب متجر أزياء حيًّا الآن."),
    lead: bi(
      "A clean home page, free for every store. Browse its demo store with sample products.",
      "صفحة رئيسية نظيفة ومجانية لكل متجر. تصفّح متجره التجريبي بمنتجات تجريبية.",
    ),
    link: { label: bi("Open the demo store", "افتح المتجر التجريبي"), href: "/store?theme=mada" },
    alt: bi("The Dukkan Founders theme on desktop", "ثيم مؤسسو دكان على الكمبيوتر"),
    phoneAlt: bi("The Dukkan Founders theme on a phone", "ثيم مؤسسو دكان على الجوال"),
  },
};
