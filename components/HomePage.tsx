import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { SiteMeta } from "@/components/useSiteContent";
import { homeJsonLd, JsonLd } from "@/components/jsonLd";
import { PageLang } from "@/components/PageLang";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";
import { Landing } from "@/components/landing/Landing";

/* Dukkan's landing page, at / in Arabic and at /en in English (app/page.tsx, app/en/page.tsx). Since the redesign it is
   the approved new landing (components/landing/Landing.tsx); the old sections (Hero, Sections.tsx) are no longer on it. Both addresses carry the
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
  const email = await supportEmail();
  const page = (
    <>
      <JsonLd data={homeJsonLd(email, lang ?? "ar")} />
      <SiteMeta />
      <Landing email={email} />
    </>
  );
  return lang ? <PageLang lang={lang}>{page}</PageLang> : page;
}

/* each language's address names the other (hreflang), so a search engine shows the right one; x-default: Arabic */
export const HOME_LANGUAGES = { ar: "/", en: "/en", "x-default": "/" };
