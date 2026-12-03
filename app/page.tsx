import type { Metadata } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { Hero } from "@/components/Hero";
import { Nav } from "@/components/Nav";
import { Experience, Faq, Features, FinalCta, Footer, Industries, Testimonials, Trust } from "@/components/Sections";
import { SiteMeta } from "@/components/useSiteContent";
import { homeJsonLd, JsonLd } from "@/components/jsonLd";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

/* The page is made again at most once an hour, so the support email in its structured data (set by staff in Diwan >
   Platform settings) follows a change within the hour without asking the database on every visit. While the app is
   being built there is no database to ask: that first copy carries the starting email and is replaced on the first
   visit after the hour. */
export const revalidate = 3600;

/* the one address search engines should keep for this page (also when it is opened as /?ref=... or /#faq) */
export const metadata: Metadata = { alternates: { canonical: "/" } };

async function supportEmail(): Promise<string> {
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return SETTING_DEFAULTS.support_contact.email;
  try {
    const { readSetting } = await import("@/server/settings");
    return (await readSetting("support_contact")).email;
  } catch {
    return SETTING_DEFAULTS.support_contact.email;
  }
}

export default async function Home() {
  return (
    <>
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
