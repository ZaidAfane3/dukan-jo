"use client";

import { useEffect, useRef, useState } from "react";
import { useAppLink } from "@/components/Nav";
import { linkAttrs } from "@/components/siteContent";
import { useSite, useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageFaq } from "./parts";
import { FEATURE_GROUPS, PLANS, PRICING_FAQ, PRICING_WORDS, type Cell } from "./pricingContent";
import "./pricing.css";

/* The pricing page (/pricing): a lavender sky and one comparison table (owner, 22 Dec 2026: modern and minimal, but a big
   website has many features). The plans stay on top while the features scroll under them; one Dark column rests on the
   middle plan and glides to the plan the mouse or the keyboard is on. On phones a switch shows one plan at a time.
   Words, prices and the features of each plan: pricingContent.ts (a proposal until the owner decides). Styles: pricing.css. */

const MAIN = PLANS.findIndex((p) => p.main);

function PlanCell({ value }: { value: Cell }) {
  const lang = useSiteLang();
  if (typeof value !== "boolean") return <span>{value[lang]}</span>;
  return (
    <>
      <svg className={value ? "pr-yes" : "pr-no"} viewBox="0 0 16 16" aria-hidden="true">
        <path d={value ? "m3.5 8.500 3 3 6-7" : "M5 8h6"} />
      </svg>
      <span className="sr-only">{PRICING_WORDS[value ? "yes" : "no"][lang]}</span>
    </>
  );
}

function PlanTable() {
  const { s, lang } = useSite();
  const appLink = useAppLink();
  const w = PRICING_WORDS;
  /* lit: the column under the Dark highlight. shown: the one plan a phone shows */
  const [lit, setLit] = useState(MAIN);
  const [shown, setShown] = useState(MAIN);
  /* once the plans stick under the website's header they fold to name, price and button */
  const [stuck, setStuck] = useState(false);
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 74), { rootMargin: "-74px 0px 0px 0px" });
    if (mark.current) io.observe(mark.current);
    return () => io.disconnect();
  }, []);
  const light = (e: React.SyntheticEvent) => {
    const col = (e.target as Element).closest<HTMLElement>("[data-col]")?.dataset.col;
    if (col) setLit(Number(col));
  };

  return (
    <div className="pr-panel" data-lit={lit} data-shown={shown} data-stuck={stuck || undefined} style={{ "--lit": lit, "--shown": shown, "--dir": lang === "ar" ? -1 : 1 } as React.CSSProperties}>
      <div className="pr-switch" role="group" aria-label={w.pick[lang]}>
        <i aria-hidden="true" />
        {PLANS.map((p, i) => (
          <button key={p.id} type="button" aria-pressed={shown === i} onClick={() => setShown(i)}>
            {p.name[lang]}
          </button>
        ))}
      </div>
      <span ref={mark} className="pr-mark" aria-hidden="true" />
      <div className="pr-table" role="table" aria-label={w.compare[lang]} onPointerOver={light} onPointerLeave={() => setLit(MAIN)} onFocus={light} onBlur={() => setLit(MAIN)}>
        <i className="pr-lit" aria-hidden="true" />
        <div className="pr-top" role="rowgroup">
          <i className="pr-top__bg" aria-hidden="true">
            <i className="pr-lit" />
          </i>
          <div className="pr-row" role="row">
            <div className="pr-corner" role="columnheader">
              <span className="sr-only">{w.feature[lang]}</span>
              <span aria-hidden="true">{w.compare[lang]}</span>
            </div>
            {PLANS.map((p, i) => (
              <div key={p.id} className="pr-plan" role="columnheader" data-col={i} aria-labelledby={`plan-${p.id}`}>
                <div className="pr-name">
                  <h2 id={`plan-${p.id}`}>{p.name[lang]}</h2>
                  {p.main && <span className="pr-tag">{w.popular[lang]}</span>}
                </div>
                <p className="pr-blurb">{p.blurb[lang]}</p>
                <div className="pr-buy">
                  <p className="pr-price">
                    <b>{p.price}</b>
                    <span>
                      {w.currency[lang]} {w.per[lang]}
                    </span>
                  </p>
                  <a className="pr-go dk-press" aria-describedby={`plan-${p.id}`} {...linkAttrs(appLink(s.nav.start.href))}>
                    {s.nav.start.label}
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
        {FEATURE_GROUPS.map((g) => (
          <div key={g.id} role="rowgroup" aria-labelledby={`group-${g.id}`}>
            <div className="pr-row pr-row--group" role="row">
              <div role="rowheader" aria-colspan={4}>
                <h3 id={`group-${g.id}`}>{g.title[lang]}</h3>
              </div>
              {PLANS.map((p, i) => (
                <i key={p.id} data-col={i} aria-hidden="true" />
              ))}
            </div>
            {g.features.map((f) => (
              <div key={f.name.en} className="pr-row" role="row">
                <div className="pr-feature" role="rowheader">
                  {f.name[lang]}
                  {f.soon && <small>{w.soon[lang]}</small>}
                </div>
                {f.plans.map((v, i) => (
                  <div key={PLANS[i].id} className="pr-cell" role="cell" data-col={i}>
                    <PlanCell value={v} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The sky, the title and the plans: also the page's loading screen (SiteSkeleton.tsx) */
export function PricingSky() {
  const lang = useSiteLang();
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
          <p className="pr-start">{w.start[lang]}</p>
        </div>
        <PlanTable />
        <p className="pr-ship">{w.ship[lang]}</p>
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
