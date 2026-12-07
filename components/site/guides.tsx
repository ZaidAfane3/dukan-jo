"use client";

import { Arrow } from "@/components/Nav";
import { linkAttrs } from "@/components/siteContent";
import { useHomeLink, useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageHero } from "./parts";
import { GUIDES, GUIDES_WORDS, guideList, guidePageTitle, type GuideSeg } from "./guidesContent";
import type { GuideSlug } from "./sitePages";
import "./resources.css";

/* The guides (/guides) and each guide (/guides/<slug>), in the language on screen. Words: components/site/guidesContent.ts. */

/** The list of guides: a card per guide, leading to it */
export function GuidesPage() {
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  const w = GUIDES_WORDS;
  return (
    <>
      <PageHero crumbs={[{ label: w.title }]} eyebrow={w.title} title={w.headline} lead={{ en: "", ar: "" }} actions={false} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="cards" style={{ marginTop: 0 }}>
            {guideList().map((g) => (
              <a key={g.slug} className="card" href={homeLink(`/guides/${g.slug}`)} data-rv="">
                <b>{guidePageTitle(g.slug)[lang]}</b>
                <span>{g.blurb[lang]}</span>
                <span className="tile__more">
                  {w.read[lang]}
                  <Arrow />
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

/** One guide: its question as the title, the short answer, then its sections, and the closing call to action */
export function GuidePage({ slug }: { slug: GuideSlug }) {
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  const g = GUIDES[slug];
  const seg = (s: GuideSeg, i: number) =>
    "href" in s ? (
      <a key={i} {...linkAttrs(homeLink(s.href))}>
        {s.text[lang]}
      </a>
    ) : (
      <span key={i}>{s[lang]}</span>
    );
  return (
    <>
      <PageHero
        crumbs={[{ label: GUIDES_WORDS.title, href: "/guides" }, { label: guidePageTitle(slug) }]}
        eyebrow={GUIDES_WORDS.eyebrow}
        title={g.headline}
        lead={{ en: "", ar: "" }}
        actions={false}
      />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <article className="prose">
            <div className="answer">{g.answer[lang]}</div>
            {g.sections.map((sec, i) => (
              <div key={i} style={{ display: "contents" }}>
                <h2>{sec.title[lang]}</h2>
                {sec.body && <p>{sec.body.map(seg)}</p>}
                {sec.steps && (
                  <ol>
                    {sec.steps.map((st, j) => (
                      <li key={j}>
                        <strong>{st.name[lang]}</strong> {st.text[lang]}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
          </article>
        </div>
      </section>
      <PageCta />
    </>
  );
}
