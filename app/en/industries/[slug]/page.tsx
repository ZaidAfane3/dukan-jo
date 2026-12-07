import { notFound } from "next/navigation";
import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { IndustryPage } from "@/components/site/industries";
import { industryMeta } from "@/components/site/industriesContent";
import { INDUSTRY_SLUGS, type IndustrySlug } from "@/components/site/sitePages";

export const revalidate = 3600;
/* only the industries in sitePages.ts; any other address is "not found" */
export const dynamicParams = false;
export const generateStaticParams = () => INDUSTRY_SLUGS.map((slug) => ({ slug }));

const industryOf = (slug: string) => (INDUSTRY_SLUGS as readonly string[]).includes(slug) ? (slug as IndustrySlug) : null;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const slug = industryOf((await params).slug);
  if (!slug) return {};
  const m = industryMeta(slug);
  return sitePageMeta(`/industries/${slug}`, "en", m.title, m.description);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const slug = industryOf((await params).slug);
  if (!slug) notFound();
  const m = industryMeta(slug);
  return (
    <SitePage lang="en" title={m.title} description={m.description}>
      <IndustryPage slug={slug} />
    </SitePage>
  );
}
