/* The blog: every post is complete in both languages, its files exist, and its links lead to real pages. */
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_PAGES, isSitePage, isSlug } from "../safe";
import { blogCards, blogCover, blogPost, blogShare, readTime, type BlogPost } from "./blogContent";
import { BLOG_SLUGS, SITE_PAGES } from "./sitePages";

const post = (slug: string): BlogPost => {
  const p = blogPost(slug);
  if (!p) throw new Error(`no post ${slug}`);
  return p;
};
const file = (p: string) => existsSync(`public${p}`);

describe("the blog", () => {
  it("has its own address, which no store can take", () => {
    expect(APP_PAGES.has("blog")).toBe(true);
    expect(isSlug("blog")).toBe(false);
    expect(isSitePage("/en/blog")).toBe(true);
    expect(blogPost("no-such-post")).toBeNull();
  });

  it.each([...BLOG_SLUGS])("%s: complete in both languages, with its pictures", (slug) => {
    const p = post(slug);
    for (const x of [p.title, p.topic, p.summary, p.body, p.coverAlt]) {
      expect(x.en.trim()).not.toBe("");
      expect(x.ar).toMatch(/[\u0600-\u06FF]/);
    }
    expect(new Date(p.date).toISOString().slice(0, 10)).toBe(p.date);
    /* both languages say the same things: as many headings, lists and links */
    for (const mark of [/^## /gm, /^- /gm, /\]\(/g]) expect(p.body.ar.match(mark)?.length).toBe(p.body.en.match(mark)?.length);
    /* the format has no bold: stars would show as they are */
    expect(p.body.en + p.body.ar).not.toContain("**");
    expect([blogCover(slug, 640), blogCover(slug, 1280), blogShare(slug)].filter((f) => !file(f))).toEqual([]);
    expect(isSitePage(`/en/blog/${slug}`)).toBe(true);
  });

  it("links only to pages that exist", () => {
    const pages = new Set(["/signup", "/demo", ...SITE_PAGES.map((x) => x.path)]);
    for (const s of BLOG_SLUGS) {
      const p = post(s);
      for (const [, href] of (p.body.en + p.body.ar).matchAll(/\]\(([^)\s]+)\)/g)) expect(pages.has(href), `${s}: ${href}`).toBe(true);
    }
  });

  it("lists the newest first, without the texts", () => {
    const dates = blogCards().map((c) => c.date);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(blogCards().every((c) => !("body" in c))).toBe(true);
  });

  it("counts Arabic minutes properly", () => {
    const ar = (n: number) => readTime({ en: "a", ar: Array(n * 200).fill("كلمة").join(" ") }).ar;
    expect([1, 2, 3, 11].map(ar)).toEqual(["قراءة دقيقة", "قراءة دقيقتين", "قراءة 3 دقائق", "قراءة 11 دقيقة"]);
  });
});
