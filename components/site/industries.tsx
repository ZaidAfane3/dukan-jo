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
  fashion: <path d="M15 2L19.649 3.6905C20.1899 3.8872 20.6199 4.3074 20.8289 4.8437L21.9316 7.672C22.1156 8.1442 21.9173 8.6795 21.47 8.9178L19.0041 10.2315C18.6917 10.3979 18.4906 10.717 18.4752 11.0706L18.0832 20.0869C18.0367 21.1566 17.1558 22 16.0851 22L7.9149 22C6.8442 22 5.9633 21.1566 5.9168 20.0869L5.5248 11.0706C5.5094 10.717 5.3083 10.3979 4.9959 10.2315L2.53 8.9178C2.0827 8.6795 1.8844 8.1442 2.0684 7.672L3.1711 4.8437C3.3801 4.3074 3.8101 3.8872 4.351 3.6905L9 2C9 3.6569 10.3431 5 12 5C13.6569 5 15 3.6569 15 2Z" />,
  perfumes: <><path d="M15 9L19 9C20.6569 9 22 10.3431 22 12L22 19C22 20.6569 20.6569 22 19 22L15 22C13.3431 22 12 20.6569 12 19L12 12C12 10.3431 13.3431 9 15 9ZM15 9L15 4.6404C15 4.3151 15.3057 4.0764 15.6213 4.1553L18.2425 4.8106C18.6877 4.9219 19 5.3219 19 5.7808L19 9" fill="none" /><path d="M3 2C3 2.5523 2.5523 3 2 3C1.4477 3 1 2.5523 1 2C1 1.4477 1.4477 1 2 1C2.5523 1 3 1.4477 3 2ZM3 6C3 6.5523 2.5523 7 2 7C1.4477 7 1 6.5523 1 6C1 5.4477 1.4477 5 2 5C2.5523 5 3 5.4477 3 6ZM3 10C3 10.5523 2.5523 11 2 11C1.4477 11 1 10.5523 1 10C1 9.4477 1.4477 9 2 9C2.5523 9 3 9.4477 3 10ZM7 4C7 4.5523 6.5523 5 6 5C5.4477 5 5 4.5523 5 4C5 3.4477 5.4477 3 6 3C6.5523 3 7 3.4477 7 4ZM7 8C7 8.5523 6.5523 9 6 9C5.4477 9 5 8.5523 5 8C5 7.4477 5.4477 7 6 7C6.5523 7 7 7.4477 7 8ZM11 6C11 6.5523 10.5523 7 10 7C9.4477 7 9 6.5523 9 6C9 5.4477 9.4477 5 10 5C10.5523 5 11 5.4477 11 6Z" fill="currentColor" fillRule="evenodd" clipRule="evenodd" stroke="none" /></>,
  jewelry: <><path d="M8.4458 3L15.5542 3C16.1529 3 16.7202 3.2683 17.1001 3.7311L21.5459 9.1475C21.8395 9.5052 22 9.9536 22 10.4164C22 10.9225 21.8081 11.4098 21.4631 11.78L13.4631 20.3636C13.0848 20.7695 12.5549 21 12 21C11.4451 21 10.9152 20.7695 10.5369 20.3636L2.5369 11.78C2.1919 11.4098 2 10.9225 2 10.4164C2 9.9536 2.1605 9.5052 2.4541 9.1475L6.8999 3.7311C7.2798 3.2683 7.8471 3 8.4458 3ZM2 10.4164L22 10.4164M7.5908 3.192L12 10.4164L16.4092 3.192" /></>,
  "digital-products": <><path d="M12 3V14M8 10L12 14L16 10M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18" /></>,
  electronics: <><path d="M7 4L17 4C18.6569 4 20 5.3431 20 7L20 17C20 18.6569 18.6569 20 17 20L7 20C5.3431 20 4 18.6569 4 17L4 7C4 5.3431 5.3431 4 7 4ZM9 8L15 8C15.5523 8 16 8.4477 16 9L16 15C16 15.5523 15.5523 16 15 16L9 16C8.4477 16 8 15.5523 8 15L8 9C8 8.4477 8.4477 8 9 8ZM9 4L9 2M9 20L9 22M4 9L2 9M20 9L22 9M15 4L15 2M15 20L15 22M4 15L2 15M20 15L22 15" fill="none" /></>,
  beauty: <path d="M15.4651 9.1794L16.7409 12.4141C16.8933 12.8006 17.1994 13.1067 17.5859 13.2591L20.8206 14.5349C21.0117 14.6102 21.1372 14.7947 21.1372 15C21.1372 15.2053 21.0117 15.3898 20.8206 15.4651L17.5859 16.7409C17.1994 16.8933 16.8933 17.1994 16.7409 17.5859L15.4651 20.8206C15.3898 21.0117 15.2053 21.1372 15 21.1372C14.7947 21.1372 14.6102 21.0117 14.5349 20.8206L13.2591 17.5859C13.1067 17.1994 12.8006 16.8933 12.4141 16.7409L9.1794 15.4651C8.9883 15.3898 8.8628 15.2053 8.8628 15C8.8628 14.7947 8.9883 14.6102 9.1794 14.5349L12.4141 13.2591C12.8006 13.1067 13.1067 12.8006 13.2591 12.4141L14.5349 9.1794C14.6102 8.9883 14.7947 8.8628 15 8.8628C15.2053 8.8628 15.3898 8.9883 15.4651 9.1794ZM6.7151 3.1794L7.2131 4.4419C7.3655 4.8285 7.6715 5.1345 8.0581 5.2869L9.3206 5.7849C9.5117 5.8602 9.6372 6.0447 9.6372 6.25C9.6372 6.4553 9.5117 6.6398 9.3206 6.7151L8.0581 7.2131C7.6715 7.3655 7.3655 7.6715 7.2131 8.0581L6.7151 9.3206C6.6398 9.5117 6.4553 9.6372 6.25 9.6372C6.0447 9.6372 5.8602 9.5117 5.7849 9.3206L5.2869 8.0581C5.1345 7.6715 4.8285 7.3655 4.4419 7.2131L3.1794 6.7151C2.9883 6.6398 2.8628 6.4553 2.8628 6.25C2.8628 6.0447 2.9883 5.8602 3.1794 5.7849L4.4419 5.2869C4.8285 5.1345 5.1345 4.8285 5.2869 4.4419L5.7849 3.1794C5.8602 2.9883 6.0447 2.8628 6.25 2.8628C6.4553 2.8628 6.6398 2.9883 6.7151 3.1794Z" fill="none" />,
  home: <><path d="M2 10.8473L10.7072 3.4703C11.4532 2.8383 12.5468 2.8383 13.2928 3.4703L22 10.8473M4 9.1528L4 19C4 20.1046 4.8954 21 6 21L18 21C19.1046 21 20 20.1046 20 19L20 9.1528M9 21L9 18C9 16.3431 10.3431 15 12 15C13.6569 15 15 16.3431 15 18L15 21" /></>,
};

const tick = (
  <Icon>
    <path d="M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z" />
    <path d="M8 12L10.6667 15L16 9" />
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
