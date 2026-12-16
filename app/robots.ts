import type { MetadataRoute } from "next";
import { SITE_HOST } from "@/components/siteAddress";

/* /robots.txt for search engines and AI crawlers. Before this, /robots.txt fell through to the store-link page and came
   back as a "store not found" web page, which crawlers (and Lighthouse) read as a broken robots file.

   Open to crawlers: the landing page and the website's pages (components/site/sitePages.ts: /solutions/..., /industries,
   /faq, /about, /contact, and their English twins under /en), every store at /<link name> (with its products ?p= and pages ?page=), the store
   pictures under /media, the sign-up page and the example store
   address's page (/your-store). A new store needs no change here: only the platform's own private pages
   are listed, everything else is allowed.
   Closed: the API, Diwan, the merchant dashboard and its pages, onboarding, previews, the demo and the theme samples
   (sample data, not real stores), Bastah's pages for merchants (signed in only), the suspended/unsubscribe/invoice pages,
   and a shopper's account pages inside a store (?account=).
   Keep this list in step with the platform's pages in components/safe.ts (RESERVED_SLUGS, PAGES_ADDED_LATER) when a new
   private page is added at the top of the site.

   AI crawlers (OpenAI, Perplexity, Anthropic, Google's AI training) get the same access as everyone, named on purpose so
   a later change for them is one line. The sitemap lists the live stores (app/sitemap.ts). */
const PAGES = [
  "/api",
  "/diwan",
  "/dashboard",
  "/onboarding",
  /* with its pages under it: /orders/invoices and the order archive, /orders/archive */
  "/orders",
  "/products",
  "/reports",
  /* also /wallet/objection (the commission objection): a prefix covers the pages under it */
  "/wallet",
  "/settings",
  "/design",
  "/store-design",
  "/themes",
  "/pages",
  "/marketing",
  "/delivery",
  "/store-link",
  "/support",
  "/preview",
  "/store",
  "/demo",
  "/from-bastah",
  /* the old address of the same pages (it sends on to /from-bastah) */
  "/from-dukkan",
  "/suspended",
  "/unsubscribe",
  /* a store's invoice for one customer, opened from his invoice email */
  "/invoice",
];
/* A Disallow line matches by its start: "/store" alone would also close a merchant's store at "/store-ahmad" or
   "/demo-perfumes". So each page is closed as itself ("$": the address ends there; Google and Bing read it), with its query
   ("?") and with anything under it ("/"), never a store whose link only starts with the same letters. */
const PRIVATE = [
  ...PAGES.flatMap((p) => [`${p}$`, `${p}?`, `${p}/`]),
  /* a shopper's own account pages inside any store (/<store>?account=<tab>, components/storefront/ShopperAccount.tsx):
     signed-in pages, nothing for a search engine (the store's own address and its products and pages stay open) */
  "/*?account=",
  "/*&account=",
];

const AI_CRAWLERS = ["GPTBot", "PerplexityBot", "ClaudeBot", "Google-Extended"];

/* Only the real, launched site may be crawled. Any other copy (the demo at dukkan-demo.afaneh.dev today, a test server,
   a preview) answers "Disallow: /" for every crawler, so search engines never list a site that will move or close. The
   launched server sets SEARCH_INDEXING=on in its environment (docs/ON-LAUNCH.md). Read when asked, not when the app is
   built, so turning it on needs only that setting and a restart. */
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  if (process.env.SEARCH_INDEXING !== "on") return { rules: [{ userAgent: "*", disallow: "/" }] };
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      { userAgent: AI_CRAWLERS, allow: "/", disallow: PRIVATE },
    ],
    sitemap: `https://${SITE_HOST}/sitemap.xml`,
  };
}
