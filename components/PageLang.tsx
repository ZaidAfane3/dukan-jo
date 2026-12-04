"use client";

import { useEffect } from "react";
import { PageLangContext, usePrefs } from "@/components/Prefs";

/* A page with a language of its own in its address (/en): shown in that language without changing the visitor's saved
   choice. Everything inside is drawn in it from the start, on the server too (PageLangContext in components/Prefs.tsx),
   so the HTML sent for /en is English. On a first load the rest of the page (the <html> element's language and direction)
   is set before the first paint (app/layout.tsx and components/Prefs.tsx read the address); the effect below covers
   arriving here from another page of the site. */
export function PageLang({ lang, children }: { lang: "en" | "ar"; children: React.ReactNode }) {
  const { setLang } = usePrefs();
  useEffect(() => {
    setLang(lang, { quiet: true, firstChoice: true });
  }, [lang, setLang]);
  return <PageLangContext.Provider value={lang}>{children}</PageLangContext.Provider>;
}
