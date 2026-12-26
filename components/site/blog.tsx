"use client";

import { PageBody } from "@/components/bastahPages";
import { dateLocale } from "@/components/content";
import { Arrow } from "@/components/Nav";
import { useHomeLink, useSiteLang } from "@/components/useSiteContent";
import { BLOG_META, BLOG_WORDS, blogCover, type BlogCard, type BlogPost } from "./blogContent";
import { PageCta, PageHero, type Bi } from "./parts";
import { inLang } from "./sitePages";
import "./resources.css";
import "./blog.css";

/* The blog: /blog (the newest post large, the others as cards) and /blog/<slug> (one post, then others to read). The
   pages' server files give the posts (components/site/blogContent.ts); nothing here knows where they are kept. */

const none = { en: "", ar: "" };

function Cover({ slug, alt, sizes, first }: { slug: string; alt: string; sizes: string; first?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="bl__img"
      src={blogCover(slug, 1280)}
      srcSet={`${blogCover(slug, 640)} 640w, ${blogCover(slug, 1280)} 1280w`}
      sizes={sizes}
      alt={alt}
      width={1280}
      height={800}
      loading={first ? "eager" : "lazy"}
      fetchPriority={first ? "high" : undefined}
      decoding="async"
    />
  );
}

/** "24 December 2026 · 3 min read". The day is read in UTC, so it is the same on the server and in any browser. */
function Facts({ date, minutes }: { date: string; minutes: Bi }) {
  const lang = useSiteLang();
  return (
    <span className="bl__facts">
      <time dateTime={date}>{new Date(date).toLocaleDateString(dateLocale(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</time>
      <span aria-hidden="true">·</span>
      <span>{minutes[lang]}</span>
    </span>
  );
}

function PostCard({ post, big, level: H = "h2" }: { post: BlogCard; big?: boolean; level?: "h2" | "h3" }) {
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  return (
    <article className={big ? "bl bl--big" : "bl"}>
      <div className="bl__pic">
        <Cover slug={post.slug} alt="" sizes={big ? "(max-width: 900px) 100vw, 660px" : "(max-width: 760px) 100vw, 600px"} first={big} />
      </div>
      <div className="bl__txt">
        <span className="bl__topic">{post.topic[lang]}</span>
        <H className="bl__title">
          {/* the link covers the whole card */}
          <a href={homeLink(`/blog/${post.slug}`)}>{post.title[lang]}</a>
        </H>
        <p className="bl__sum">{post.summary[lang]}</p>
        <Facts date={post.date} minutes={post.minutes} />
        {big && (
          <span className="tile__more" aria-hidden="true">
            {BLOG_WORDS.read[lang]}
            <Arrow />
          </span>
        )}
      </div>
    </article>
  );
}

/** /blog: every post, the newest first */
export function BlogPage({ posts }: { posts: BlogCard[] }) {
  const [newest, ...others] = posts;
  return (
    <>
      <PageHero crumbs={[{ label: BLOG_META.title }]} eyebrow={BLOG_META.title} title={BLOG_WORDS.headline} lead={BLOG_WORDS.lead} actions={false} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          {newest && <PostCard post={newest} big />}
          {others.length > 0 && (
            <div className="bl__grid">
              {others.map((p) => (
                <PostCard key={p.slug} post={p} />
              ))}
            </div>
          )}
        </div>
      </section>
      <PageCta />
    </>
  );
}

/** /blog/<slug>: one post, then up to two others */
export function BlogPostPage({ post, minutes, others }: { post: BlogPost; minutes: Bi; others: BlogCard[] }) {
  const lang = useSiteLang();
  /* the text's links to pages of the site lead to them in the language on screen */
  const text = post.body[lang].replace(/\]\((\/[^)\s]*)\)/g, (_, href: string) => `](${inLang(href, lang)})`);
  return (
    <div className="bl-page">
      <PageHero
        crumbs={[{ label: BLOG_META.title, href: "/blog" }, { label: post.title }]}
        eyebrow={post.topic}
        title={{ before: post.title, highlight: none, after: none }}
        lead={post.summary}
        actions={false}
      >
        <div className="bl__byline">
          <Facts date={post.date} minutes={minutes} />
        </div>
      </PageHero>
      <section className="sec bl-post">
        <div className="wrap">
          <div className="bl-post__cover">
            <Cover slug={post.slug} alt={post.coverAlt[lang]} sizes="(max-width: 860px) 100vw, 812px" first />
          </div>
          <article className="prose bl-post__text">
            <PageBody text={text} />
          </article>
        </div>
      </section>
      {others.length > 0 && (
        <section className="sec sec--tight sec--soft">
          <div className="wrap">
            <h2 className="h3">{BLOG_WORDS.more[lang]}</h2>
            <div className="bl__grid">
              {others.map((p) => (
                <PostCard key={p.slug} post={p} level="h3" />
              ))}
            </div>
          </div>
        </section>
      )}
      <PageCta />
    </div>
  );
}
