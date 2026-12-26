import type { Metadata } from "next";
import { blogShare, type BlogPost } from "./blogContent";
import { sitePageMeta } from "./SitePage";

/** A blog post's metadata in one language: a website page's (SitePage.tsx), shared as an article with its own cover */
export function blogPostMeta(post: BlogPost, lang: "ar" | "en"): Metadata {
  const m = sitePageMeta(`/blog/${post.slug}`, lang, post.title, post.summary);
  const images = [{ url: blogShare(post.slug), width: 1200, height: 630, alt: post.coverAlt[lang] }];
  return { ...m, openGraph: { ...m.openGraph, type: "article", publishedTime: post.date, images }, twitter: { ...m.twitter, images } };
}
