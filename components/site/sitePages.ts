/* Bastah's own public website pages beside the landing page (/ and /en): every address the site's menus, footer,
   sitemap (app/sitemap.ts) and llms.txt lead to. Each page has an Arabic address and an English twin under /en
   (/solutions/payments and /en/solutions/payments), like the landing page, so search engines see each language at an
   address of its own. A new page is added here (and its folders in app/ and app/en/); its first part ("solutions",
   "industries"...) must be in components/safe.ts (PAGES_ADDED_LATER and APP_PAGES) so no store can take that name. */

type Bi = { en: string; ar: string };
const bi = (en: string, ar: string): Bi => ({ en, ar });

export type SitePage = { path: string; title: Bi; priority: number };

export const INDUSTRY_SLUGS = ["fashion", "perfumes", "jewelry", "beauty", "electronics", "home", "digital-products"] as const;
export type IndustrySlug = (typeof INDUSTRY_SLUGS)[number];

const INDUSTRY_TITLES: Record<IndustrySlug, Bi> = {
  fashion: bi("Fashion", "الأزياء"),
  perfumes: bi("Perfumes", "العطور"),
  jewelry: bi("Jewelry", "المجوهرات"),
  beauty: bi("Beauty", "العناية والتجميل"),
  electronics: bi("Electronics", "الإلكترونيات"),
  home: bi("Home", "المنزل"),
  "digital-products": bi("Digital products", "المنتجات الرقمية"),
};

/* the blog's posts, in the order they are listed when published on one day (their words: blogContent.ts) */
export const BLOG_SLUGS = ["ramadan-store-checklist", "instagram-to-online-store", "cliq-or-cash-on-delivery"] as const;
export type BlogSlug = (typeof BLOG_SLUGS)[number];

const BLOG_TITLES: Record<BlogSlug, Bi> = {
  "ramadan-store-checklist": bi("Get your online store ready for Ramadan", "جهّز متجرك الإلكتروني لرمضان"),
  "instagram-to-online-store": bi("From Instagram to your own online store", "من إنستغرام إلى متجرك الإلكتروني"),
  "cliq-or-cash-on-delivery": bi("CliQ or cash on delivery?", "كليك أم الدفع عند الاستلام؟"),
};

export const SITE_PAGES: SitePage[] = [
  { path: "/solutions/payments", title: bi("Payments", "المدفوعات"), priority: 0.8 },
  { path: "/solutions/shipping", title: bi("Shipping", "الشحن"), priority: 0.8 },
  { path: "/solutions/store-design", title: bi("Store design", "تصميم المتجر"), priority: 0.8 },
  { path: "/solutions/marketing", title: bi("Marketing", "التسويق"), priority: 0.8 },
  { path: "/solutions/themes", title: bi("Themes", "الثيمات"), priority: 0.7 },
  { path: "/industries", title: bi("Industries", "القطاعات"), priority: 0.7 },
  ...INDUSTRY_SLUGS.map((s) => ({ path: `/industries/${s}`, title: INDUSTRY_TITLES[s], priority: 0.6 })),
  { path: "/pricing", title: bi("Pricing", "الأسعار"), priority: 0.8 },
  { path: "/blog", title: bi("Blog", "المدونة"), priority: 0.7 },
  ...BLOG_SLUGS.map((s) => ({ path: `/blog/${s}`, title: BLOG_TITLES[s], priority: 0.6 })),
  { path: "/faq", title: bi("FAQ", "الأسئلة الشائعة"), priority: 0.7 },
  { path: "/about", title: bi("About", "من نحن"), priority: 0.5 },
  { path: "/contact", title: bi("Contact", "تواصل معنا"), priority: 0.5 },
];

const PATHS = new Set(SITE_PAGES.map((p) => p.path));
export const industryTitle = (s: IndustrySlug) => INDUSTRY_TITLES[s];
export const blogTitle = (s: BlogSlug) => BLOG_TITLES[s];

/** "/solutions/payments" → "/en/solutions/payments"; "/" → "/en" */
export const enPath = (path: string) => (path === "/" ? "/en" : `/en${path}`);

/** A page of the website (the landing page or one above), by its Arabic address, with or without "/en" in front.
    Gives its Arabic address, or null for any other page. */
export function sitePageOf(pathname: string): string | null {
  const p = pathname.replace(/(.)\/+$/, "$1");
  const ar = p === "/en" ? "/" : p.startsWith("/en/") ? p.slice(3) : p;
  return ar === "/" || PATHS.has(ar) ? ar : null;
}

/** The same page in the other language: /x ↔ /en/x, or null when the page has no twin */
export function twinPath(pathname: string, to: "ar" | "en"): string | null {
  const ar = sitePageOf(pathname);
  if (!ar) return null;
  return to === "en" ? enPath(ar) : ar;
}

/* Bastah's privacy policy and terms are one page each in both languages, with no /en twin (components/LegalPage.tsx):
   in English they are linked with ?lang=en (app/layout.tsx and Prefs.tsx read it), so they open in English even for a
   visitor whose saved choice is Arabic. A guessed /en/privacy or /en/terms is sent there too (next.config.mjs). */
const LEGAL_PATHS = new Set(["/privacy", "/terms"]);

/** The address of a page in the language on screen ("/solutions/payments" on an English page → "/en/solutions/payments";
    "/privacy" → "/privacy?lang=en"). Other links (sign-up, a store, "#faq") are given back as they are. */
export function inLang(href: string, lang: "ar" | "en"): string {
  if (lang !== "en") return href;
  const [path, rest = ""] = href.split(/(?=[?#])/);
  if (LEGAL_PATHS.has(path)) return rest.startsWith("?") ? `${path}?lang=en&${rest.slice(1)}` : `${path}?lang=en${rest}`;
  return path === "/" || PATHS.has(path) ? enPath(path) + rest : href;
}

/** Search engines' language twins for a page's metadata (alternates.languages) */
export const pageLanguages = (path: string) => ({ ar: path, en: enPath(path), "x-default": path });
