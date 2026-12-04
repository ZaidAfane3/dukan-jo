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
   see each language at an address of its own. /en is drawn in English already on the server, its structured data too, so
   a crawler that runs no scripts reads it in English. */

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
  const page = (
    <>
      <JsonLd data={homeJsonLd(await supportEmail(), lang ?? "ar")} />
      <SiteMeta />
      <Nav />
      {/* overflow-x: clip: a safety net so no picture or glow that reaches past the screen's side can make the whole page
          scroll sideways on a phone (the known ones are fixed where they are: the hero's grid, the features' glows).
          clip, not hidden: it makes no scroll box, so nothing inside (sticky parts, swipe rows) changes. */}
      <main data-lang-fade className="[overflow-x:clip]">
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
  return lang ? <PageLang lang={lang}>{page}</PageLang> : page;
}

/* each language's address names the other (hreflang), so a search engine shows the right one; x-default: Arabic */
export const HOME_LANGUAGES = { ar: "/", en: "/en", "x-default": "/" };
