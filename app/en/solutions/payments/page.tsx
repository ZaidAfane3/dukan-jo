import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { PaymentsPage } from "@/components/site/payments";
import { PAYMENTS_META } from "@/components/site/paymentsContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/solutions/payments", "en", PAYMENTS_META.title, PAYMENTS_META.description);

export default function Page() {
  return (
    <SitePage lang="en" title={PAYMENTS_META.title} description={PAYMENTS_META.description}>
      <PaymentsPage />
    </SitePage>
  );
}
