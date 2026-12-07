import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { SiteMeta } from "@/components/useSiteContent";
import { homeJsonLd, JsonLd } from "@/components/jsonLd";
import { PageLang } from "@/components/PageLang";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";
import { Nav } from "@/components/Nav";
import { Hero } from "@/components/Hero";
import { Experience, Faq, Features, FinalCta, Footer, Industries, Payments, Reveals, Themes, Trust } from "@/components/Sections";
import "@/components/home.css";

/* Dukkan's landing page, at / in Arabic and at /en in English (app/page.tsx, app/en/page.tsx): the redesign approved on
   6 Dec 2026, drawn by the site's own components (Nav, Hero, Sections) with their words in components/siteContent.ts
   and their styles in components/home.css, every rule of which stays inside .lp so the rest of the app looks as
   before. Both addresses carry the same page; /en opens in English whatever language the visitor chose before
   (components/PageLang.tsx), so search engines see each language at an address of its own. /en is drawn in English
   already on the server, its structured data too, so a crawler that runs no scripts reads it in English. */

/* support's email as staff set it in Diwan, for the structured data (the page's own links read it in the browser,
   components/platformPublic.ts, so a change in Diwan reaches pages already open) */
async function supportEmail(): Promise<string> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return SETTING_DEFAULTS.support_contact.email;
  try {
    const { readSetting } = await import("@/server/settings");
    return (await readSetting("support_contact")).email;
  } catch {
    return SETTING_DEFAULTS.support_contact.email;
  }
}

export async function HomePage({ lang }: { lang?: "en" }) {
  const email = await supportEmail();
  const page = (
    <>
      <JsonLd data={homeJsonLd(email, lang ?? "ar")} />
      <SiteMeta />
      <div className="lp is-home">
        <Nav />
        <main id="main" data-lang-fade>
          <Hero />
          <Payments />
          <Features />
          <Experience />
          <Themes />
          <Industries />
          <Trust />
          <Faq />
          <FinalCta />
        </main>
        <Footer />
        <Reveals />
      </div>
    </>
  );
  return lang ? <PageLang lang={lang}>{page}</PageLang> : page;
}

/* each language's address names the other (hreflang), so a search engine shows the right one; x-default: Arabic */
export const HOME_LANGUAGES = { ar: "/", en: "/en", "x-default": "/" };
