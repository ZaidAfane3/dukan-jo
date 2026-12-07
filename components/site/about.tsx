"use client";

import { supportLinks, useSupportContact } from "@/components/platformPublic";
import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageHero } from "./parts";
import { ABOUT_META, ABOUT_WORDS } from "./aboutContent";
import "./resources.css";

/* The About page (/about): who Dukkan is, the three facts (registered, in Amman, a team to write to), the way to check
   the registration and Dukkan support's email as staff set it in Diwan (left out when there is none). Words:
   components/site/aboutContent.ts. */

export function AboutPage() {
  const lang = useSiteLang();
  const w = ABOUT_WORDS;
  const support = supportLinks({ support_contact: useSupportContact() });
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
            {w.registerUrl && (
              <a className="btn btn--ghost" href={w.registerUrl} rel="noopener" target="_blank">
                {w.check[lang]}
              </a>
            )}
            {support.mailto && (
              <a className="btn btn--ink" href={support.mailto} dir="ltr">
                {support.email}
              </a>
            )}
          </div>
          {w.registerUrl && <p className="muted rs-howto">{w.howTo[lang]}</p>}
        </div>
      </section>
      <PageCta />
    </>
  );
}
