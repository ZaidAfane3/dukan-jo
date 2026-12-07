import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { ShippingPage } from "@/components/site/shipping";
import { SHIPPING_META } from "@/components/site/shippingContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/solutions/shipping", "en", SHIPPING_META.title, SHIPPING_META.description);

export default function Page() {
  return (
    <SitePage lang="en" title={SHIPPING_META.title} description={SHIPPING_META.description}>
      <ShippingPage />
    </SitePage>
  );
}
