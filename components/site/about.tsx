"use client";

import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageHero } from "./parts";
import { ABOUT_META, ABOUT_WORDS } from "./aboutContent";
import "./resources.css";

/* The About page (/about): who Dukkan is, the three facts (registered, in Amman, a team to write to), the way to check
   the registration and Dukkan's email. Words: components/site/aboutContent.ts. */

export function AboutPage() {
  const lang = useSiteLang();
  const w = ABOUT_WORDS;
  const sides = ["r", "", "l"];
  return (
    <>
      <PageHero crumbs={[{ label: ABOUT_META.title }]} eyebrow={w.eyebrow} title={w.headline} lead={w.lead} actions={false} />
      <section className="sec sec--soft">
        <div className="wrap">
          <div className="facts" style={{ marginTop: 0 }}>
            {w.facts.map((f, i) => (
              <div key={i} className="fact" data-rv={sides[i]}>
                <b>{f.title[lang]}</b>
                <span>{f.body[lang]}</span>
              </div>
            ))}
          </div>
          <div className="actions">
            <a className="btn btn--ghost" href={w.registerUrl} rel="noopener" target="_blank">
              {w.check[lang]}
            </a>
            <a className="btn btn--ink" href={`mailto:${w.email}`} dir="ltr">
              {w.email}
            </a>
          </div>
          <p className="muted" style={{ marginTop: 28 }}>
            {w.founders[lang]} <span className="ph">{w.foundersPending[lang]}</span>
          </p>
        </div>
      </section>
      <PageCta />
    </>
  );
}
