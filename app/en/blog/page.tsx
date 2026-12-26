import { SitePage, sitePageMeta } from "@/components/site/SitePage";
import { BlogPage } from "@/components/site/blog";
import { BLOG_META, blogCards } from "@/components/site/blogContent";

export const revalidate = 3600;
export const metadata = sitePageMeta("/blog", "en", BLOG_META.title, BLOG_META.description);

export default function Page() {
  return (
    <SitePage lang="en" title={BLOG_META.title} description={BLOG_META.description}>
      <BlogPage posts={blogCards()} />
    </SitePage>
  );
}
