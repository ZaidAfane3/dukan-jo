import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { FaqPage } from "@/components/site/faq";
import { FAQ_META } from "@/components/site/faqContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/faq", "en", FAQ_META.title, FAQ_META.description);

export default function Page() {
  return (
    <SitePage lang="en" title={FAQ_META.title} description={FAQ_META.description}>
      <FaqPage />
    </SitePage>
  );
}
