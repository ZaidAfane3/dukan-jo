import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { GuidesPage } from "@/components/site/guides";
import { GUIDES_WORDS } from "@/components/site/guidesContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/guides", "en", GUIDES_WORDS.title, GUIDES_WORDS.description);

export default function Page() {
  return (
    <SitePage lang="en" title={GUIDES_WORDS.title} description={GUIDES_WORDS.description}>
      <GuidesPage />
    </SitePage>
  );
}
