import type { Metadata } from "next";
import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { GuidePage } from "@/components/site/guides";
import { GUIDES, guidePageTitle } from "@/components/site/guidesContent";
import { GUIDE_SLUGS, type GuideSlug } from "@/components/site/sitePages";

export const revalidate = 3600;
export const dynamicParams = false;
export function generateStaticParams() {
  return GUIDE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const slug = (await props.params).slug as GuideSlug;
  return sitePageMeta(`/guides/${slug}`, "en", guidePageTitle(slug), GUIDES[slug].description);
}

export default async function Page(props: { params: Promise<{ slug: string }> }) {
  const slug = (await props.params).slug as GuideSlug;
  return (
    <SitePage lang="en" title={guidePageTitle(slug)} description={GUIDES[slug].description}>
      <GuidePage slug={slug} />
    </SitePage>
  );
}
