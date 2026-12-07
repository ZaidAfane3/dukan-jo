"use client";

import { Icon } from "@/components/Nav";
import { Shot } from "@/components/Sections";
import { useHomeLink, useSiteLang } from "@/components/useSiteContent";
import { INDUSTRIES, INDUSTRIES_PAGE, INDUSTRY_ORDER, INDUSTRY_PAGE, type IndustryPicture } from "./industriesContent";
import { PageCta, PageHero } from "./parts";
import type { IndustrySlug } from "./sitePages";

/* /industries (every industry, a card each) and /industries/<slug> (one industry: what a store selling it gets, a
   picture, the other industries). Words in components/site/industriesContent.ts; styles are the landing page's
   (components/home.css: phero, inds, ind, row, ticks, frame). */

/* The landing page's line icons for the industries (components/Sections.tsx industryIcons), by page */
const icons: Record<IndustrySlug, React.ReactNode> = {
  fashion: <path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" />,
  perfumes: <><path d="M10 2h4" /><path d="M10 2v4l-2 3v11a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V9l-2-3V2" /><path d="M8 13h8" /></>,
  jewelry: <><path d="M6 3h12l4 6-10 13L2 9Z" /><path d="M11 3 8 9l4 13 4-13-3-6" /><path d="M2 9h20" /></>,
  "digital-products": <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></>,
  electronics: <><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" /><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2" /></>,
  beauty: <path d="M12 3l1.9 5.8L20 10.7l-5.4 3.1L16 20l-4-3.5L8 20l1.4-6.2L4 10.7l6.1-1.9Z" />,
  home: <><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></>,
};

const tick = (
  <Icon>
    <circle cx="12" cy="12" r="10" />
    <path d="m8 12 3 3 5-6" />
  </Icon>
);

/** /industries: a card for every industry, each leading to its page */
export function IndustriesPage() {
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  const p = INDUSTRIES_PAGE;
  return (
    <>
      <PageHero crumbs={[{ label: p.title }]} eyebrow={p.title} title={p.headline} lead={p.description} actions={false} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="inds" style={{ marginTop: 0 }}>
            {INDUSTRY_ORDER.map((slug, i) => (
              <a key={slug} className="ind" href={homeLink(`/industries/${slug}`)} data-rv={i % 2 ? "l" : "r"}>
                <span className="ind__ic">
                  <Icon>{icons[slug]}</Icon>
                </span>
                <b>{INDUSTRIES[slug].name[lang]}</b>
                <span>{INDUSTRIES[slug].blurb[lang]}</span>
              </a>
            ))}
          </div>
        </div>
      </section>
      <PageCta />
    </>
  );
}

function Picture({ pic }: { pic: IndustryPicture }) {
  const lang = useSiteLang();
  if ("shot" in pic) return <Shot name={pic.shot} widths={[480, 800, 1200, 1600, 2000]} fallback={1200} sizes="(max-width: 900px) 100vw, 640px" alt={pic.alt[lang]} width={2880} height={1800} />;
  const src = pic.src[lang];
  const last = pic.widths[pic.widths.length - 1];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={last ? `${src}-${last}.webp` : src}
      srcSet={pic.widths.length ? pic.widths.map((w) => `${src}-${w}.webp ${w}w`).join(", ") : undefined}
      sizes={pic.widths.length ? "(max-width: 900px) 100vw, 640px" : undefined}
      alt={pic.alt[lang]}
      loading="lazy"
      decoding="async"
      width={pic.width}
      height={pic.height}
    />
  );
}

/** /industries/<slug>: one industry's page */
export function IndustryPage({ slug }: { slug: IndustrySlug }) {
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  const d = INDUSTRIES[slug];
  const none = { en: "", ar: "" };
  return (
    <>
      <PageHero
        crumbs={[{ label: INDUSTRIES_PAGE.title, href: "/industries" }, { label: d.name }]}
        eyebrow={d.name}
        title={{ before: d.blurb, highlight: none, after: none }}
        lead={d.lead}
      />
      <section className="sec sec--soft">
        <div className="wrap row">
          <div data-rv="r">
            <span className="eyebrow">{INDUSTRY_PAGE.listEyebrow[lang]}</span>
            <h2 className="h2" style={{ fontSize: "clamp(28px,3.4vw,44px)" }}>
              {d.listTitle[lang]}
            </h2>
            <ul className="ticks">
              {d.points.map((x, i) => (
                <li key={i}>
                  {tick}
                  {x[lang]}
                </li>
              ))}
            </ul>
          </div>
          <div className="row__media" data-rv="l">
            <div className="frame frame--crop">
              <Picture pic={d.picture} />
            </div>
          </div>
        </div>
      </section>
      <section className="sec sec--tight">
        <div className="wrap">
          <h2 className="h3">{INDUSTRY_PAGE.others[lang]}</h2>
          <div className="inds" style={{ marginTop: 22 }}>
            {INDUSTRY_ORDER.filter((s) => s !== slug).map((s) => (
              <a key={s} className="ind" href={homeLink(`/industries/${s}`)}>
                <span className="ind__ic">
                  <Icon>{icons[s]}</Icon>
                </span>
                <b>{INDUSTRIES[s].name[lang]}</b>
              </a>
            ))}
          </div>
        </div>
      </section>
      <PageCta />
    </>
  );
}
