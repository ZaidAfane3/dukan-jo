import { isUnlimited, money, salePrice, sellableStock } from "./safeOrder";
import { SITE_DEFAULTS } from "./siteContent";
import { SITE_HOST } from "./siteAddress";
import { blogShare, BLOG_META, type BlogPost } from "./site/blogContent";
import { enPath } from "./site/sitePages";
import { keptMoney } from "./moneyText";

/* Structured data (schema.org JSON-LD) that search engines and AI tools read from a page's server HTML:
   - the landing page: Bastah as an Organization, the app as a SoftwareApplication, and the FAQ section as an FAQPage
     (in the page's language: Arabic at /, English at /en, so the words match what a crawler sees);
   - a store's product address (/<link>?p=<id>): the Product, its Offer (the price a customer pays now, in JOD, and
     whether it can be bought) and a BreadcrumbList (store > category > product);
   - a store's category address (/<link>?category=<name>): a BreadcrumbList (store > category).
   - a post of the website's blog (/blog/<slug>): the BlogPosting and a BreadcrumbList (blog > post).
   No React hooks and no browser APIs: drawn by server components (app/page.tsx, app/[slug]/page.tsx). Addresses are
   absolute, on the site's address (components/siteAddress.ts). Bastah's own prices are never given (it shows none). */

const SITE_URL = `https://${SITE_HOST}`;

type Json = Record<string, unknown>;

/** The <script> that carries the data. "<" is written as < so no text in it (a product name, say) can end the
    script early. */
export function JsonLd({ data }: { data: Json }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** Bastah, its app and its FAQ, for the landing page. `email`: support's address as staff set it in Diwan. `lang`: the
    language of the address it is on (/ or /en), the FAQ's questions and answers are given in it */
export function homeJsonLd(email: string, lang: "ar" | "en" = "ar"): Json {
  const s = SITE_DEFAULTS;
  const org = `${SITE_URL}/#organization`;
  const sameAs = s.social.map((x) => x.href).filter((h) => /^https?:\/\//.test(h));
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": org,
        name: "Bastah",
        alternateName: "بسطة",
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/icon.svg`,
        ...(email ? { email } : {}),
        address: { "@type": "PostalAddress", addressLocality: "Amman", addressCountry: "JO" },
        ...(s.legal.number
          ? { identifier: { "@type": "PropertyValue", propertyID: "Jordan commercial registration number", value: s.legal.number } }
          : {}),
        ...(sameAs.length ? { sameAs } : {}),
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}/#app`,
        name: "Bastah",
        alternateName: "بسطة",
        url: `${SITE_URL}/`,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        inLanguage: ["ar", "en"],
        description: s.seo.description.en,
        publisher: { "@id": org },
      },
      ...(s.faq.items.length
        ? [
            {
              "@type": "FAQPage",
              "@id": `${SITE_URL}${lang === "en" ? "/en" : "/"}#faq`,
              inLanguage: lang,
              /* an answer with a part still to be confirmed is left out */
              mainEntity: s.faq.items.filter((x) => !x.pending).map((x) => ({ "@type": "Question", name: x.q[lang], acceptedAnswer: { "@type": "Answer", text: x.a[lang] } })),
            },
          ]
        : []),
    ],
  };
}

/** A post of the website's blog, in the language of the address it is on */
export function blogPostJsonLd(post: BlogPost, lang: "ar" | "en"): Json {
  const at = (path: string) => `${SITE_URL}${lang === "en" ? enPath(path) : path}`;
  const url = at(`/blog/${post.slug}`);
  const org = { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: lang === "ar" ? "بسطة" : "Bastah", url: `${SITE_URL}/`, logo: `${SITE_URL}/icon.svg` };
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${url}#post`,
        headline: post.title[lang],
        description: post.summary[lang],
        image: abs(blogShare(post.slug)),
        datePublished: post.date,
        inLanguage: lang,
        mainEntityOfPage: url,
        author: org,
        publisher: org,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: BLOG_META.title[lang], item: at("/blog") },
          { "@type": "ListItem", position: 2, name: post.title[lang], item: url },
        ],
      },
    ],
  };
}

const abs = (src: string) => (/^https?:\/\//.test(src) ? src : `${SITE_URL}${src.startsWith("/") ? "" : "/"}${src}`);

/* a category's own address in the store (StorefrontTheme: ?category=<name>; an old ?q=<name> search still works) */
const categoryUrl = (storeUrl: string, category: string) => `${storeUrl}?category=${encodeURIComponent(category)}`;

/** A category of an open store, as its own address shows it: where it sits in the store */
export function categoryJsonLd(store: { slug: string; name: string }, category: string): Json {
  const storeUrl = `${SITE_URL}/${encodeURIComponent(store.slug)}`;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: store.name || store.slug, item: storeUrl },
      { "@type": "ListItem", position: 2, name: category, item: categoryUrl(storeUrl, category) },
    ],
  };
}

/** One product of an open store, as its own address shows it (null when it has no name or no real price). `category`: its
    main category's name as the page shows it, "" for none */
export function productJsonLd(store: { slug: string; name: string }, p: Record<string, unknown>, category: string): Json | null {
  const name = typeof p.name === "string" ? p.name.trim() : "";
  const price = money(p.price);
  if (!name || price === null || price <= 0) return null;
  const pays = salePrice(price, p.sale) ?? price;
  const storeUrl = `${SITE_URL}/${encodeURIComponent(store.slug)}`;
  const url = `${storeUrl}?p=${encodeURIComponent(String(p.id))}`;
  const images = Array.isArray(p.images) ? p.images.filter((x): x is string => typeof x === "string" && !!x).map(abs) : [];
  const inStock = isUnlimited(p) || sellableStock(p) > 0;
  const crumbs = [
    { name: store.name || store.slug, item: storeUrl },
    ...(category ? [{ name: category, item: categoryUrl(storeUrl, category) }] : []),
    { name, item: url },
  ];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Product",
        "@id": `${url}#product`,
        name,
        url,
        ...(images.length ? { image: images } : {}),
        ...(typeof p.description === "string" && p.description ? { description: p.description.slice(0, 5000) } : {}),
        ...(typeof p.brand === "string" && p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}),
        ...(category ? { category } : {}),
        offers: {
          "@type": "Offer",
          url,
          price: keptMoney(pays),
          priceCurrency: "JOD",
          availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          seller: { "@type": "Organization", name: store.name || store.slug, url: storeUrl },
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.item })),
      },
    ],
  };
}
