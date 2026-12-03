import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { Hero } from "@/components/Hero";
import { Nav } from "@/components/Nav";
import { Experience, Faq, Features, FinalCta, Footer, Industries, Testimonials, Trust } from "@/components/Sections";
import { SiteMeta } from "@/components/useSiteContent";
import { homeJsonLd, JsonLd } from "@/components/jsonLd";
import { PageLang } from "@/components/PageLang";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

/* Dukkan's landing page, at / in Arabic and at /en in English (app/page.tsx, app/en/page.tsx). Both addresses carry the
   same page; /en opens in English whatever language the visitor chose before (components/PageLang.tsx), so search engines
   see each language at an address of its own. */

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
  return (
    <>
      {lang && <PageLang lang={lang} />}
      <JsonLd data={homeJsonLd(await supportEmail())} />
      <SiteMeta />
      <Nav />
      <main data-lang-fade>
        <Hero />
        <Trust />
        <Industries />
        <Experience />
        <Features />
        <Testimonials />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}

/* each language's address names the other (hreflang), so a search engine shows the right one; x-default: Arabic */
export const HOME_LANGUAGES = { ar: "/", en: "/en", "x-default": "/" };
