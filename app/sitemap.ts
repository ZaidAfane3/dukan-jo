import type { MetadataRoute } from "next";
import { SITE_HOST } from "@/components/siteAddress";
import { db } from "@/server/db";
import { enPath, SITE_PAGES } from "@/components/site/sitePages";

/* /sitemap.xml, named in /robots.txt (app/robots.ts): Bastah's own public pages (the landing page, the website's pages in components/site/sitePages.ts, sign-up, the privacy policy, the terms and the example store address) and every store a visitor can actually shop in
   (published, not paused by its merchant, not suspended by Bastah), read from the database on each request so a store
   that opens, changes its link or closes shows here at once. A store's own products and pages are not listed yet: they
   live at ?p= and ?page= addresses inside the store (a later step, with readable product addresses). At most 50,000
   addresses, the most one sitemap file may hold. If the database can't be read, the landing page alone is given rather
   than an error, so crawlers never get a broken file. */
export const dynamic = "force-dynamic";

const MAX = 50_000;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = `https://${SITE_HOST}`;
  /* Bastah's own public pages. A new public page at the top of the site (one robots.txt leaves open) is added here. */
  const home: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1, alternates: { languages: { ar: `${base}/`, en: `${base}/en`, "x-default": `${base}/` } } },
    { url: `${base}/en`, changeFrequency: "weekly", priority: 0.9, alternates: { languages: { ar: `${base}/`, en: `${base}/en`, "x-default": `${base}/` } } },
    { url: `${base}/signup`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.3 },
    /* the page at the example store address the site shows everywhere (app/your-store) */
    { url: `${base}/your-store`, changeFrequency: "monthly", priority: 0.4 },
    /* the website's pages (components/site/sitePages.ts), each in Arabic and at its English twin under /en */
    ...SITE_PAGES.flatMap((p) => {
      /* the same three the page itself names (pageLanguages) */
      const languages = { ar: `${base}${p.path}`, en: `${base}${enPath(p.path)}`, "x-default": `${base}${p.path}` };
      return [
        { url: languages.ar, changeFrequency: "monthly" as const, priority: p.priority, alternates: { languages } },
        { url: languages.en, changeFrequency: "monthly" as const, priority: Math.round((p.priority - 0.1) * 10) / 10, alternates: { languages } },
      ];
    }),
  ];
  try {
    const { rows } = await (await db()).query(
      `SELECT slug, updated_at FROM shops
        WHERE published AND NOT paused AND status <> 'suspended' AND slug IS NOT NULL AND slug <> ''
        ORDER BY published_at DESC NULLS LAST LIMIT $1`,
      [MAX - home.length],
    );
    return [
      ...home,
      ...rows.map((r: { slug: string; updated_at: Date | null }) => ({
        url: `${base}/${encodeURIComponent(r.slug)}`,
        lastModified: r.updated_at ?? undefined,
        changeFrequency: "daily" as const,
        priority: 0.8,
      })),
    ];
  } catch (e) {
    console.error("[sitemap]", (e as Error)?.message ?? e);
    return home;
  }
}
