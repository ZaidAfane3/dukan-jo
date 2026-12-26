import { notFound } from "next/navigation";
import { blogPostJsonLd, JsonLd } from "@/components/jsonLd";
import { SitePage } from "@/components/site/SitePage";
import { BlogPostPage } from "@/components/site/blog";
import { blogCards, blogPost, readTime } from "@/components/site/blogContent";
import { blogPostMeta } from "@/components/site/blogMeta";
import { BLOG_SLUGS } from "@/components/site/sitePages";

export const revalidate = 3600;
/* only the posts there are; any other address is "not found" */
export const dynamicParams = false;
export const generateStaticParams = () => BLOG_SLUGS.map((slug) => ({ slug }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const post = blogPost((await params).slug);
  return post ? blogPostMeta(post, "en") : {};
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const post = blogPost((await params).slug);
  if (!post) notFound();
  return (
    <SitePage lang="en" title={post.title} description={post.summary}>
      <JsonLd data={blogPostJsonLd(post, "en")} />
      <BlogPostPage post={post} minutes={readTime(post.body)} others={blogCards().filter((p) => p.slug !== post.slug).slice(0, 2)} />
    </SitePage>
  );
}
