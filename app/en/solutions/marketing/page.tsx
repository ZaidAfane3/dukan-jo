import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { MarketingPage } from "@/components/site/marketing";
import { MARKETING_META } from "@/components/site/marketingContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/solutions/marketing", "en", MARKETING_META.title, MARKETING_META.description);

export default function Page() {
  return (
    <SitePage lang="en" title={MARKETING_META.title} description={MARKETING_META.description}>
      <MarketingPage />
    </SitePage>
  );
}
