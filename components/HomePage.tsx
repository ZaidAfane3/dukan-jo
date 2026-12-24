import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { SiteMeta } from "@/components/useSiteContent";
import { homeJsonLd, JsonLd } from "@/components/jsonLd";
import { SupportSeed } from "@/components/SupportSeed";
import { PageLang } from "@/components/PageLang";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";
import { Nav } from "@/components/Nav";
import { Story } from "@/components/story/Story";
import { StoryAsk } from "@/components/story/StoryAsk";
import { StoryJordan } from "@/components/story/StoryJordan";
import { Experience, Faq, Features, FinalCta, Footer, Industries, Reveals, Themes, Trust } from "@/components/Sections";
import "@/components/home.css";
import "@/components/story/story.css";

/* Bastah's landing page, at / in Arabic and at /en in English (app/page.tsx, app/en/page.tsx): the redesign approved on
   6 Dec 2026, drawn by the site's own components (Nav, Hero, Sections) with their words in components/siteContent.ts
   and their styles in components/home.css, every rule of which stays inside .lp so the rest of the app looks as
   before. It opens with the story (components/story, 23 Dec 2026): the visitor names his store, the same store follows him
   down the page as he gives it a link, products, a colour and ways to pay, its orders spread over Jordan, and what he
   entered goes with him into his account. Both addresses carry the same page; /en opens in English whatever language the visitor chose before
   (components/PageLang.tsx), so search engines see each language at an address of its own. /en is drawn in English
   already on the server, its structured data too, so a crawler that runs no scripts reads it in English. */

/* support's contact as staff set it in Diwan: for the structured data, and drawn into the page's links from the start
   (components/SupportSeed.tsx), so a visitor never sees an older copy first. Saving it in Diwan rebuilds this page at
   once (app/api/diwan/settings); the page's links still ask the browser's way too, so a change reaches pages already open. */
export async function supportContact() {
  /* while the app is built there is no database: no contact is handed down (the page's links then use the browser's
     copy as before), so the starting one is never shown as if it were Diwan's */
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return null;
  try {
    const { readSetting } = await import("@/server/settings");
    return await readSetting("support_contact");
  } catch {
    return null;
  }
}

export async function HomePage({ lang }: { lang?: "en" }) {
  const contact = await supportContact();
  const email = contact?.email ?? SETTING_DEFAULTS.support_contact.email;
  const page = (
    <SupportSeed value={contact}>
      <JsonLd data={homeJsonLd(email, lang ?? "ar")} />
      <SiteMeta />
      <div className="lp is-home">
        <Nav />
        <main id="main" data-lang-fade>
          <Story />
          <StoryJordan />
          <StoryAsk />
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
    </SupportSeed>
  );
  return lang ? <PageLang lang={lang}>{page}</PageLang> : page;
}

/* each language's address names the other (hreflang), so a search engine shows the right one; x-default: Arabic */
export const HOME_LANGUAGES = { ar: "/", en: "/en", "x-default": "/" };
