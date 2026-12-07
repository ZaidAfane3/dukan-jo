import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { StoreDesignPage } from "@/components/site/storeDesign";
import { STORE_DESIGN_META } from "@/components/site/storeDesignContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/solutions/store-design", "en", STORE_DESIGN_META.title, STORE_DESIGN_META.description);

export default function Page() {
  return (
    <SitePage lang="en" title={STORE_DESIGN_META.title} description={STORE_DESIGN_META.description}>
      <StoreDesignPage />
    </SitePage>
  );
}
