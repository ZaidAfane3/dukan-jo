import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { IndustriesPage } from "@/components/site/industries";
import { INDUSTRIES_PAGE } from "@/components/site/industriesContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/industries", "en", INDUSTRIES_PAGE.title, INDUSTRIES_PAGE.description);

export default function Page() {
  return (
    <SitePage lang="en" title={INDUSTRIES_PAGE.title} description={INDUSTRIES_PAGE.description}>
      <IndustriesPage />
    </SitePage>
  );
}
