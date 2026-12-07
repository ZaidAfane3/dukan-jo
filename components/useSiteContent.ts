"use client";

import { useCallback, useEffect, useMemo } from "react";
import { inLang } from "./site/sitePages";
import { usePathname } from "next/navigation";
import type { Lang } from "./content";
import { usePrefs } from "./Prefs";
import { usePageTitle } from "./pageTitle";
import { localize, SITE_DEFAULTS, type Bi, type SiteContent, type SiteView } from "./siteContent";

/* How the landing page reads its words (components/siteContent.ts). Since 2026-11-16 they come from the code only: the
   website is changed by editing siteContent.ts, not from Diwan, so nothing is fetched from the server and nothing saved
   in the database can change what the page says. The server and the browser therefore always draw the same thing. */

/** The landing page's content in both languages */
export function useSiteContent(): SiteContent {
  return SITE_DEFAULTS;
}

/** The language the content is shown in: the visitor's */
export function useSiteLang(): Lang {
  return usePrefs().lang;
}

/** The content in the language on screen, plus that language */
export function useSite(): { s: SiteView; lang: Lang } {
  const lang = useSiteLang();
  const s = useMemo(() => localize(SITE_DEFAULTS, lang), [lang]);
  return { s, lang };
}

/** A link to a part of the landing page ("#solutions", "#industries") as the nav and the footer must give it: as it is
    on the landing page itself (/ and /en), and leading back to that part of the landing page ("/#solutions") on the
    other pages drawn with the same nav and footer (the privacy policy and the terms), where "#solutions" went nowhere. */
export function useHomeLink(): (href: string) => string {
  const path = usePathname();
  const lang = useSiteLang();
  const home = path === "/" || path === "/en";
  /* a page of the website goes to its twin in the language on screen (/solutions/payments → /en/solutions/payments) */
  return useCallback(
    (href: string) => (href.startsWith("#") ? (home ? href : `${lang === "en" ? "/en" : "/"}${href}`) : inLang(href, lang)),
    [home, lang],
  );
}

/** Puts the landing page's title and description (the `seo` part of components/siteContent.ts) on the page, in the
    language on screen, or another page's own (`page`: the privacy policy, the terms). app/layout.tsx keeps the English
    ones as what the page is first sent with. */
export function SiteMeta({ page }: { page?: { title: Bi; description: Bi } }) {
  const { s, lang } = useSite();
  const title = page ? page.title[lang] : s.seo.title;
  const description = page ? page.description[lang] : s.seo.description;
  usePageTitle(title);
  useEffect(() => {
    let m = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!m) {
      m = document.createElement("meta");
      m.name = "description";
      document.head.appendChild(m);
    }
    m.content = description;
  }, [description]);
  return null;
}
