import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { AboutPage } from "@/components/site/about";
import { ABOUT_META } from "@/components/site/aboutContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/about", "en", ABOUT_META.title, ABOUT_META.description);

export default function Page() {
  return (
    <SitePage lang="en" title={ABOUT_META.title} description={ABOUT_META.description}>
      <AboutPage />
    </SitePage>
  );
}
