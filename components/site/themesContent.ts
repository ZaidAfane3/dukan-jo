import { bi } from "./words";

/* The words of the themes page (/solutions/themes and /en/solutions/themes), in both languages. Plain data, so the
   server reads the title and description for the page's metadata (components/site/themes.tsx draws the rest). The
   themes are the code's own (components/themes.ts): Lamma ("lamma"), Misk ("atelier") and Dukkan Founders ("mada",
   free). Every line is the mock-up's, word for word, prices included. */

export const THEMES_META = {
  title: bi("Themes", "الثيمات"),
  description: bi(
    "Ready designs for your Dukkan store: buy a theme, use it, then make it yours. Change every text, image and colour, and your products import automatically.",
    "تصاميم جاهزة لمتجرك على دكان: اشترِ ثيمًا واستخدمه، ثم اجعله لك في مصمّم المتجر. غيّر كل نص وكل صورة وكل لون، وتُستورد منتجاتك تلقائيًا.",
  ),
};

export const THEMES_PAGE = {
  hero: {
    eyebrow: bi("Themes", "الثيمات"),
    title: { before: bi("Ready designs that become", "تصاميم جاهزة، تصبح"), highlight: bi("yours", "لك"), after: bi(".", ".") },
    lead: bi(
      "Ready designs for your store. Buy one, use it, then make it yours in the store designer.",
      "تصاميم جاهزة لمتجرك. اشترِ واحدًا، واستخدمه، ثم اجعله لك في مصمّم المتجر.",
    ),
  },
  lamma: {
    eyebrow: bi("Lamma", "لَمّة"),
    title: bi("A playful, colourful homepage for clothing and youth stores.", "صفحة رئيسية مرحة وملوّنة للملابس ومتاجر الشباب."),
    lead: bi(
      "A bright page with a bold headline, a photo collage, colourful quick buttons and rounded product cards.",
      "صفحة مشرقة بعنوان عريض، وكولاج من الصور، وأزرار سريعة ملوّنة، وبطاقات منتجات بحواف دائرية.",
    ),
    price: { label: bi("Price:", "السعر:"), value: bi("To confirm", "بانتظار التأكيد") },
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
    price: bi("19.99 JOD", "السعر 19.99 د.أ"),
    alt: bi("The Misk theme", "ثيم مِسك"),
  },
  founders: {
    eyebrow: bi("Demo store", "متجر تجريبي"),
    title: bi("Try a live fashion store now.", "جرّب متجر أزياء حيًّا الآن."),
    lead: bi("Browse, add to cart and try checkout, with demo data.", "تصفّح، أضف إلى السلة، وجرّب صفحة الدفع، ببيانات وهمية."),
    link: { label: bi("Open the demo store", "افتح المتجر التجريبي"), href: "/store?theme=mada" },
    alt: bi("Demo fashion store on desktop", "متجر أزياء تجريبي على الكمبيوتر"),
    phoneAlt: bi("Demo fashion store on a phone", "متجر أزياء تجريبي على الجوال"),
  },
};
