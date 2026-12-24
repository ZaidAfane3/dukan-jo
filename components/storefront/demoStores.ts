import { atelierConfig } from "./atelierTheme";
import type { Bi, MarkKey, Review, StorefrontConfig } from "./config";

/* A made-up store for the platform tour (/demo). Everything here is invented: the names, products,
   prices, reviews and phone numbers belong to no real store or customer. The tour never reads
   or writes the browser's saved data, so it cannot show (or change) anything of a real merchant. */

type P = { name: Bi; category: Bi; price: number; sale?: number; featured?: boolean; hue: number; qty?: number };

export type DemoStore = {
  id: string;
  name: Bi;
  about: Bi;
  color: string;
  background: string;
  text: string;
  mark: MarkKey;
  /* The brand's own logo and tab icon (files in /public/demo/perfume) */
  logo: string;
  favicon: string;
  hero: { title: Bi; subtitle: Bi; button: Bi };
  announcement: { text: Bi; color: string }[];
  featured: Bi;
  products: P[];
  reviews: { name: Bi; text: Bi; stars: Review["stars"] }[];
};

const rev = (name: [string, string], text: [string, string], stars: Review["stars"] = 5) => ({ name: { en: name[0], ar: name[1] }, text: { en: text[0], ar: text[1] }, stars });
const bi = (en: string, ar: string): Bi => ({ en, ar });

export const demoStores: DemoStore[] = [
  {
    id: "perfume",
    name: bi("Perfume Store", "متجر عطور"),
    about: bi("Fine fragrances and body mists, made in small batches.", "عطور راقية ومعطّرات جسم، تُصنع بكميات صغيرة."),
    /* Bastah's own colors (the tour is Bastah's showcase): Dark store color, white page, Dark words */
    color: "#1f0433",
    background: "#ffffff",
    text: "#1f0433",
    mark: "star",
    logo: "/demo/perfume/logo.png",
    favicon: "/demo/perfume/favicon.png",
    hero: { title: bi("Noir Blanc", "Noir Blanc"), subtitle: bi("A soft, sweet scent for every hour", "عطرٌ حلوٌ ناعم لكل الأوقات"), button: bi("Shop now", "تسوّق الآن") },
    announcement: [
      { text: bi("Free gift box with every order above 40 JOD", "علبة هدية مجانية مع كل طلب فوق 40 د.أ"), color: "#1f0433" },
      { text: bi("Free delivery across Jordan on orders above 25 JOD", "توصيل مجاني لكل الأردن للطلبات فوق 25 د.أ"), color: "#3c1c54" },
      { text: bi("New: Cuir Curcuma is back in stock", "جديد: عاد كوير كركوما إلى المخزون"), color: "#6d33d6" },
    ],
    featured: bi("Best sellers", "الأكثر طلبًا"),
    products: [
      { name: bi("Rose Garden 50ml", "حديقة الورد 50 مل"), category: bi("Perfumes", "عطور"), price: 48, featured: true, hue: 345 },
      { name: bi("Noir Blanc 30ml", "نوار بلان 30 مل"), category: bi("Perfumes", "عطور"), price: 29, sale: 23, hue: 40 },
      { name: bi("Cuir Curcuma 50ml", "كوير كركوما 50 مل"), category: bi("Perfumes", "عطور"), price: 62, featured: true, hue: 30 },
      { name: bi("Golden Leather 100ml", "جولدن ليذر 100 مل"), category: bi("Perfumes", "عطور"), price: 74, featured: true, hue: 40 },
      { name: bi("Black Piano 50ml", "بلاك بيانو 50 مل"), category: bi("Perfumes", "عطور"), price: 44, featured: true, hue: 120 },
      { name: bi("Myst Oud 50ml", "مست عود 50 مل"), category: bi("Perfumes", "عطور"), price: 56, sale: 49, hue: 20 },
      { name: bi("Xanat Trio Gift Set", "طقم زانات الثلاثي"), category: bi("Gifts", "هدايا"), price: 58, sale: 49, featured: true, hue: 300 },
    ],
    reviews: [
      rev(["Lina M.", "لينا م."], ["The rose scent lasts all day and the box is beautiful.", "رائحة الورد تدوم طوال اليوم والعلبة جميلة جدًا."]),
      rev(["Hamza K.", "حمزة ك."], ["A perfect gift. Delivery was fast.", "هدية مثالية، والتوصيل كان سريعًا."]),
      rev(["Rana T.", "رنا ط."], ["Lovely scents, and the prices are fair.", "روائح رائعة وأسعار عادلة."], 4),
    ],
  },
];

export const perfumeStore = demoStores[0];

/** The design of a demo store: the "Misk" theme's layout (atelier) with the made-up store's pictures, logo and texts, in
    Bastah's brand colors (named «بسطة (الأساسي)», as in My themes). Misk itself, in the theme store, keeps its own warm colors. */
export function demoConfig(d: DemoStore, lang: "en" | "ar"): StorefrontConfig {
  const c = brandColors(atelierConfig(lang, { samples: true }), d);
  c.identity.logo = { kind: "image", sample: d.mark, image: d.logo };
  c.identity.favicon = d.favicon;
  c.footer.about = d.about;
  /* A made-up registration number, only for the tour */
  c.footer.certificate = { ...c.footer.certificate, kind: "commercial", number: "1058742" };
  c.sections = c.sections.map((x) =>
    x.type === "reviews"
      ? { ...x, settings: { ...x.settings, items: demoReviews(d, lang) } }
      : /* the picture tiles and the footer's "Collections" are the tour store's own categories (demoData.ts), each opening
           its products as a real store's do (sectionBase.tsx linkCategory), not Misk's sample words */
        x.type === "tiles"
        ? { ...x, settings: { ...x.settings, items: demoCategories.map((k, i) => ({ image: k.image, label: k.name, link: "products", chip: i === 1 ? ("dark" as const) : ("light" as const) })) } }
        : x,
  );
  c.footer.columns = c.footer.columns?.map((col) => (col.id === "shop" ? { ...col, links: demoCategories.map((k) => ({ id: `shop-${k.name.en.toLowerCase().replace(/\W+/g, "-")}`, label: k.name, link: "products", visible: true })) } : col));
  return c;
}

/* Misk's warm colors (cream page, near-black and gold) swapped for Bastah's palette by role: page White, words and headings
   Dark #1f0433, the small coloured lines Purple #6d33d6, Dark strips with Lavender tint #dcc6ff words, soft panels
   Lavender wash #f3ecff, Dark buttons with white words (the store color is Dark). */
function brandColors(c: StorefrontConfig, d: DemoStore): StorefrontConfig {
  c.theme = { ...c.theme, background: d.background, text: d.text, titleColor: "#1f0433", accent: "#6d33d6" };
  c.footer = { ...c.footer, background: "#1f0433", text: "#ffffff" };
  c.sections = c.sections.map((x) => {
    if (x.type === "hero") return { ...x, settings: { ...x.settings, backgrounds: x.settings.backgrounds.map((b) => ({ ...b, color: "#f3ecff" })), panelColor: "#f3ecff" } };
    if (x.type === "ribbon") return { ...x, settings: { ...x.settings, background: "#1f0433", color: "#dcc6ff" } };
    if (x.type === "banners")
      return {
        ...x,
        settings: {
          ...x.settings,
          items: x.settings.items.map((b) =>
            b.panel === "dark"
              ? { ...b, panelColor: "#1f0433", titleColor: "#dcc6ff", eyebrowColor: "#dcc6ff", textColor: "#ffffff", accent: "#ae72ff" }
              : { ...b, panelColor: "#ffffff", titleColor: "#6d33d6", eyebrowColor: "#6d33d6", textColor: "#1f0433", accent: "#1f0433" },
          ),
        },
      };
    return x;
  });
  return c;
}

/* The tour store's categories, as its products have them (demoData.ts), each with one of its products' photos */
const demoCategories: { name: Bi; image: string }[] = [
  { name: bi("Perfumes", "عطور"), image: "/demo/perfume/p3.jpg" },
  { name: bi("Oils", "دهون"), image: "/demo/perfume/p8.jpg" },
  { name: bi("Body mists", "معطّرات جسم"), image: "/demo/perfume/p10.jpg" },
  { name: bi("Gifts", "هدايا"), image: "/demo/perfume/p11.jpg" },
];

export const demoReviews = (d: DemoStore, lang: "en" | "ar"): Review[] => d.reviews.map((r) => ({ name: r.name[lang], text: r.text[lang], stars: r.stars }));
