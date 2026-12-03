"use client";

import { useEffect } from "react";
import { usePrefs } from "@/components/Prefs";

/* A page with a language of its own in its address (/en): shown in that language without changing the visitor's saved
   choice. On a first load the language is already set before the first paint (app/layout.tsx and components/Prefs.tsx
   read the address); this covers arriving here from another page of the site. */
export function PageLang({ lang }: { lang: "en" | "ar" }) {
  const { setLang } = usePrefs();
  useEffect(() => {
    setLang(lang, { quiet: true });
  }, [lang, setLang]);
  return null;
}
