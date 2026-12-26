import type { ComponentProps } from "react";
import { LegalArticle } from "@/components/LegalPage";
import type { LegalKind } from "@/components/legalContent";
import { Nav } from "@/components/Nav";
import { PageLang } from "@/components/PageLang";
import { SITE_DEFAULTS } from "@/components/siteContent";
import { PageHero } from "./parts";
import { BySlug, W } from "./SkeletonWords";
import { ABOUT_META, ABOUT_WORDS } from "./aboutContent";
import { BLOG_META, BLOG_WORDS, blogCards } from "./blogContent";
import { CONTACT_META, CONTACT_WORDS } from "./contactContent";
import { FAQ_ITEMS, FAQ_META, FAQ_WORDS } from "./faqContent";
import { INDUSTRIES, INDUSTRIES_PAGE, INDUSTRY_ORDER, INDUSTRY_PAGE } from "./industriesContent";
import { MARKETING, MARKETING_META } from "./marketingContent";
import { PAYMENTS } from "./paymentsContent";
import { PricingSky } from "./pricing";
import { SHIPPING } from "./shippingContent";
import { STORE_DESIGN, STORE_DESIGN_META } from "./storeDesignContent";
import { THEMES_META, THEMES_PAGE } from "./themesContent";
import { BLOG_SLUGS, INDUSTRY_SLUGS, type IndustrySlug } from "./sitePages";
import type { Bi } from "./words";
import "@/components/home.css";
import "./resources.css";
import "./blog.css";
import "./siteSkeleton.css";

/* The loading screens of the website's pages (components/site/sitePages.ts), each drawn from its own page: the website's
   header (components/Nav.tsx), the page's top with its own words (parts.tsx PageHero, given what the page gives it) and
   the first part of the page in its own classes (home.css), so the title, the text and the part under them sit exactly
   where the page puts them, in either language and at any width. siteSkeleton.css turns every line of words into a bar
   and the pictures into quiet blocks. Drawn on the server (app/<page>/loading.tsx): no code of its own to wait for. */

type Hero = Omit<ComponentProps<typeof PageHero>, "children">;

const WIDE_TITLE = { fontSize: "clamp(28px,3.4vw,44px)" };
/* the screenshots' own size (Shot / Pic: 2880 x 1800 and 1600 x 1000) */
const SHOT = { aspectRatio: "1.6" };

/** The app in a browser frame under the top (solutionsAParts.tsx ShotBrowser, solutionsB.tsx BrowserShot) */
function ShotPart({ url }: { url: string }) {
  return (
    <section style={{ paddingBottom: "clamp(40px,6vw,80px)" }}>
      <div className="wrap">
        <div className="browser">
          <div className="browser__bar">
            <i />
            <i />
            <i />
            <span className="browser__url">{url}</span>
          </div>
          <div className="sk-fill" style={SHOT} />
        </div>
      </div>
    </section>
  );
}

/** A row's words (solutionsB.tsx RowText, solutionsAParts.tsx TextRow, the industry page's list) */
function RowWords({ eyebrow, title, lead, points }: { eyebrow: Bi; title: Bi; lead?: Bi; points?: Bi[] }) {
  return (
    <div>
      <span className="eyebrow">
        <W t={eyebrow} />
      </span>
      <h2 className="h2" style={WIDE_TITLE}>
        <W t={title} />
      </h2>
      {lead && (
        <p className="lead">
          <W t={lead} />
        </p>
      )}
      {points && (
        <ul className="ticks">
          {points.map((p, i) => (
            <li key={i}>
              <svg />
              <W t={p} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const Picture = () => (
  <div className="row__media">
    <div className="frame frame--crop sk-fill" />
  </div>
);

/** /solutions/themes: the first theme's row, straight under the top (themes.tsx) */
function ThemesPart() {
  const c = THEMES_PAGE.lamma;
  return (
    <section className="sec" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div className="row">
          <div>
            <RowWords eyebrow={c.eyebrow} title={c.title} lead={c.lead} />
            <p className="muted" style={{ marginTop: 14 }}>
              <W t={c.price.label} />
            </p>
          </div>
          <Picture />
        </div>
      </div>
    </section>
  );
}

/** /industries: a card for every industry (industries.tsx IndustriesPage) */
function CardsPart() {
  return (
    <section className="sec" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div className="inds" style={{ marginTop: 0 }}>
          {INDUSTRY_ORDER.map((slug) => (
            <div key={slug} className="ind">
              <span className="ind__ic" />
              <b>
                <W t={INDUSTRIES[slug].name} />
              </b>
              <span>
                <W t={INDUSTRIES[slug].blurb} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** /industries/<slug>: the soft band with what a store of it gets, and its picture (industries.tsx IndustryPage) */
function IndustryPart({ slug }: { slug: IndustrySlug }) {
  const d = INDUSTRIES[slug];
  return (
    <section className="sec sec--soft">
      <div className="wrap row">
        <RowWords eyebrow={INDUSTRY_PAGE.listEyebrow} title={d.listTitle} points={d.points} />
        <Picture />
      </div>
    </section>
  );
}

/** /faq: every question, straight under the top (faq.tsx, Sections.tsx Faq) */
function FaqPart() {
  return (
    <div className="rs-faq">
      <section className="sec">
        <div className="wrap" style={{ maxWidth: 980 }}>
          <div className="faq">
            {FAQ_ITEMS.map((x, i) => (
              <details key={i}>
                <summary>
                  <W t={x.q} />
                  <svg />
                </summary>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

/** /about: the three facts on the soft band (about.tsx) */
function FactsPart() {
  const w = ABOUT_WORDS;
  return (
    <section className="sec sec--soft">
      <div className="wrap">
        <div className="facts" style={{ marginTop: 0 }}>
          {w.facts.map((f, i) => (
            <div key={i} className="fact">
              <b>
                <W t={f.title} />
              </b>
              <span>
                <W t={f.body} />
              </span>
            </div>
          ))}
        </div>
        <div className="actions">
          <span className="btn btn--ghost">
            <W t={w.check} />
          </span>
          <span className="btn btn--ink" dir="ltr">
            {w.email}
          </span>
        </div>
      </div>
    </section>
  );
}

/** /contact: the ways to reach Bastah beside the form, on the soft band (contact.tsx) */
function ContactPart() {
  const w = CONTACT_WORDS;
  const write = SITE_DEFAULTS.nav.resourceLinks.find((l) => l.href === "/contact");
  const ways: [Bi, Bi | string][] = [
    [w.form.email, w.email],
    [w.phone, w.phonePending],
    [ABOUT_WORDS.facts[1].title, w.place],
    [SITE_DEFAULTS.legal.label, SITE_DEFAULTS.legal.number],
  ];
  return (
    <section className="sec sec--soft sec--tight pattern ct">
      <div className="wrap ct__grid">
        <div className="ct__panel">
          <h2 className="ct__title">
            <W t={ABOUT_WORDS.facts[2].title} />
          </h2>
          <ul className="ct__ways">
            {ways.map(([label, value], i) => (
              <li key={i} className="ct-way">
                <svg className="ct-ic" />
                <span className="ct-way__txt">
                  <span className="ct-way__label">
                    <W t={label} />
                  </span>
                  <span className="ct-way__val">{typeof value === "string" ? value : <W t={value} />}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="form ct__form">
          {write && (
            <h2 className="ct__title">
              <W t={write.desc} />
            </h2>
          )}
          {[w.form.name, w.form.email].map((l, i) => (
            <label key={i}>
              <W t={l} />
              <input tabIndex={-1} readOnly />
            </label>
          ))}
          <label>
            <W t={w.form.message} />
            <textarea tabIndex={-1} readOnly rows={5} />
          </label>
        </div>
      </div>
    </section>
  );
}

const none = { en: "", ar: "" };

/** /blog: the newest post, its cover beside its words (blog.tsx PostCard) */
function BlogPart() {
  const p = blogCards()[0];
  return (
    <section className="sec" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div className="bl bl--big">
          <div className="bl__pic sk-fill" />
          <div className="bl__txt">
            <span className="bl__topic">
              <W t={p.topic} />
            </span>
            <h2 className="bl__title">
              <W t={p.title} />
            </h2>
            <p className="bl__sum">
              <W t={p.summary} />
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** /blog/<slug>: the post's cover (blog.tsx BlogPostPage) */
const BlogPostPart = () => (
  <section className="sec bl-post">
    <div className="wrap">
      <div className="bl-post__cover sk-fill" />
    </div>
  </section>
);

/** Each page: what its PageHero is given (the same words as the page's own .tsx) and the part under it */
const PAGES: Record<string, { hero: Hero; part: React.ReactNode }> = {
  "/solutions/payments": {
    hero: { crumbs: [{ label: PAYMENTS.crumb }], eyebrow: PAYMENTS.eyebrow, title: PAYMENTS.title, lead: PAYMENTS.lead },
    part: <ShotPart url="bastah.co" />,
  },
  "/solutions/shipping": {
    hero: { crumbs: [{ label: SHIPPING.crumb }], eyebrow: SHIPPING.eyebrow, title: SHIPPING.title, lead: SHIPPING.lead },
    part: <ShotPart url="bastah.co" />,
  },
  "/solutions/store-design": {
    hero: { crumbs: [{ label: STORE_DESIGN_META.title }], eyebrow: STORE_DESIGN.hero.eyebrow, title: STORE_DESIGN.hero.title, lead: STORE_DESIGN.hero.lead },
    part: <ShotPart url="bastah.co/design" />,
  },
  "/solutions/marketing": {
    hero: { crumbs: [{ label: MARKETING_META.title }], eyebrow: MARKETING.hero.eyebrow, title: MARKETING.hero.title, lead: MARKETING.hero.lead },
    part: <ShotPart url="bastah.co/marketing" />,
  },
  "/solutions/themes": {
    hero: { crumbs: [{ label: THEMES_META.title }], eyebrow: THEMES_PAGE.hero.eyebrow, title: THEMES_PAGE.hero.title, lead: THEMES_PAGE.hero.lead, actions: false },
    part: <ThemesPart />,
  },
  "/industries": {
    hero: { crumbs: [{ label: INDUSTRIES_PAGE.title }], eyebrow: INDUSTRIES_PAGE.title, title: INDUSTRIES_PAGE.headline, lead: INDUSTRIES_PAGE.description, actions: false },
    part: <CardsPart />,
  },
  ...Object.fromEntries(
    INDUSTRY_SLUGS.map((slug) => {
      const d = INDUSTRIES[slug];
      return [
        `/industries/${slug}`,
        {
          hero: { crumbs: [{ label: INDUSTRIES_PAGE.title, href: "/industries" }, { label: d.name }], eyebrow: d.name, title: { before: d.blurb, highlight: none, after: none }, lead: d.lead },
          part: <IndustryPart slug={slug} />,
        },
      ];
    }),
  ),
  "/blog": {
    hero: { crumbs: [{ label: BLOG_META.title }], eyebrow: BLOG_META.title, title: BLOG_WORDS.headline, lead: BLOG_WORDS.lead, actions: false },
    part: <BlogPart />,
  },
  ...Object.fromEntries(
    blogCards().map((p) => [
      `/blog/${p.slug}`,
      {
        hero: { crumbs: [{ label: BLOG_META.title, href: "/blog" }, { label: p.title }], eyebrow: p.topic, title: { before: p.title, highlight: none, after: none }, lead: p.summary, actions: false },
        part: <BlogPostPart />,
      },
    ]),
  ),
  "/faq": {
    hero: { crumbs: [{ label: FAQ_META.title }], eyebrow: FAQ_WORDS.eyebrow, title: FAQ_WORDS.headline, lead: FAQ_WORDS.lead, actions: false },
    part: <FaqPart />,
  },
  "/about": {
    hero: { crumbs: [{ label: ABOUT_META.title }], eyebrow: ABOUT_WORDS.eyebrow, title: ABOUT_WORDS.headline, lead: ABOUT_WORDS.lead, actions: false },
    part: <FactsPart />,
  },
  "/contact": {
    hero: { crumbs: [{ label: CONTACT_META.title }], eyebrow: CONTACT_WORDS.eyebrow, title: CONTACT_WORDS.headline, lead: CONTACT_WORDS.lead, actions: false },
    part: <ContactPart />,
  },
};

/** The frame of a website loading screen: the header and `children` in the page's own frame (SitePage.tsx), held back
    from readers and the keyboard; `lang="en"` for the English twins under /en, drawn in English from the server on */
function SkeletonFrame({ lang, children }: { lang?: "en"; children: React.ReactNode }) {
  const screen = (
    <div role="status" aria-label="Loading" data-site-skeleton className="lp lp--page">
      <div aria-hidden inert>
        <Nav />
        <main>{children}</main>
      </div>
    </div>
  );
  return lang ? <PageLang lang={lang}>{screen}</PageLang> : screen;
}

/** The loading screen of a website page, by its Arabic address ("/solutions/payments"); `lang="en"` for its /en twin */
export function SiteSkeleton({ page, lang }: { page: string; lang?: "en" }) {
  /* /pricing has a top of its own (pricing.tsx): the same sky and cards, as bars */
  if (page === "/pricing") return <SkeletonFrame lang={lang}><PricingSky /></SkeletonFrame>;
  const p = PAGES[page];
  if (!p) return <SkeletonFrame lang={lang}>{null}</SkeletonFrame>;
  return (
    <SkeletonFrame lang={lang}>
      {/* a blog post's title stands in the post's own column (blog.css) */}
      <div className={page.startsWith("/blog/") ? "bl-page" : undefined}>
        <PageHero {...p.hero} />
        {p.part}
      </div>
    </SkeletonFrame>
  );
}

/** /privacy and /terms (components/LegalPage.tsx): the header and the column of text on the app's page colour, as bars
    (only the first screen of it is kept) */
export function LegalSkeleton({ kind }: { kind: LegalKind }) {
  return (
    <div role="status" aria-label="Loading" data-site-skeleton className="sk-on-page h-screen overflow-hidden">
      <div aria-hidden inert>
        <Nav />
        <main>
          <LegalArticle kind={kind} />
        </main>
      </div>
    </div>
  );
}

/** /industries/<slug> and its /en twin: one loading screen per industry, the one opened picked in the browser */
export function IndustrySkeleton({ lang }: { lang?: "en" }) {
  return <BySlug views={Object.fromEntries(INDUSTRY_SLUGS.map((s) => [s, <SiteSkeleton key={s} page={`/industries/${s}`} lang={lang} />]))} />;
}

/** /blog/<slug> and its /en twin: the same, one loading screen per post */
export function BlogSkeleton({ lang }: { lang?: "en" }) {
  return <BySlug views={Object.fromEntries(BLOG_SLUGS.map((s) => [s, <SiteSkeleton key={s} page={`/blog/${s}`} lang={lang} />]))} />;
}

/** The same, picked by address in app/loading.tsx (components/Skeleton.tsx RouteSkeleton): a website page by its Arabic
    address, or "/privacy" / "/terms" */
export function RouteSiteSkeleton({ page, lang }: { page: string; lang?: "en" }) {
  if (page === "/privacy" || page === "/terms") return <LegalSkeleton kind={page.slice(1) as LegalKind} />;
  return <SiteSkeleton page={page} lang={lang} />;
}
