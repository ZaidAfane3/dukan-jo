import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { ContactPage } from "@/components/site/contact";
import { CONTACT_META } from "@/components/site/contactContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/contact", "en", CONTACT_META.title, CONTACT_META.description);

export default function Page() {
  return (
    <SitePage lang="en" title={CONTACT_META.title} description={CONTACT_META.description}>
      <ContactPage />
    </SitePage>
  );
}
