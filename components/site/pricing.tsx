"use client";

import { useAppLink } from "@/components/Nav";
import { linkAttrs } from "@/components/siteContent";
import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageFaq } from "./parts";
import { PLANS, PRICING_FAQ, PRICING_WORDS } from "./pricingContent";
import "./pricing.css";

/* The pricing page (/pricing): one glass panel over a lavender sky, a column for each plan, the middle one lit (owner,
   22 Dec 2026: keep the clouds, modern and minimal; the drawing, clouds and code are our own). The clouds glide in once.
   Words and prices: pricingContent.ts (samples until the owner decides them). Styles: pricing.css. */

/** The sky, the title and the plans: also the page's loading screen (SiteSkeleton.tsx) */
export function PricingSky() {
  const lang = useSiteLang();
  const appLink = useAppLink();
  const w = PRICING_WORDS;
  return (
    <section className="pr-sky">
      <div className="pr-clouds" aria-hidden="true">
        <i className="pr-cloud pr-cloud--a" />
        <i className="pr-cloud pr-cloud--b" />
        <i className="pr-cloud pr-cloud--c" />
      </div>
      <div className="wrap pr-in">
        <div className="pr-head">
          <h1>
            {w.title.map((t, i) => (
              <span key={i}>{t[lang]} </span>
            ))}
          </h1>
          <p>{w.lead[lang]}</p>
        </div>
        <div className="pr-plans">
          {PLANS.map((p) => (
            <article key={p.id} className={`pr-card${p.main ? " pr-card--main" : ""}`} aria-labelledby={`plan-${p.id}`}>
              <div className="pr-top">
                <h2 id={`plan-${p.id}`}>{p.name[lang]}</h2>
                {p.main && <span className="pr-tag">{w.popular[lang]}</span>}
              </div>
              <p className="pr-price">
                <b>{p.price}</b>
                <span>
                  {w.currency[lang]} {w.per[lang]}
                </span>
              </p>
              <p className="pr-blurb">{p.blurb[lang]}</p>
              <a className="pr-go dk-press" {...linkAttrs(appLink("/signup"))}>
                {p.go[lang]}
              </a>
              <h3>{p.listTitle[lang]}</h3>
              <ul>
                {p.points.map((x) => (
                  <li key={x.en}>
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="m3.5 8.500 3 3 6-7" />
                    </svg>
                    {x[lang]}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <div className="pr-zero">
          <i className="pr-zero__cloud" aria-hidden="true" />
          <div className="pr-zero__in">
            <b dir="ltr">0%</b>
            <p>
              <strong>{w.zero.title[lang]}</strong>
              {w.zero.text[lang]}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PricingPage() {
  return (
    <>
      <PricingSky />
      <PageFaq items={PRICING_FAQ} />
      <PageCta />
    </>
  );
}
