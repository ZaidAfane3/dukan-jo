"use client";

import { useEffect, useRef } from "react";
import { Icon, useSignedIn } from "@/components/Nav";
import { usePlan } from "@/components/planClient";
import { askPlanHref, isPlanId } from "@/components/plans";
import { linkAttrs } from "@/components/siteContent";
import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageFaq } from "./parts";
import { PLANS, PRICING_FAQ, PRICING_META, PRICING_WORDS, type PlanIcon } from "./pricingContent";
import "./pricing.css";

/* The pricing page (/pricing): glass cards over a lavender sky, the middle plan raised (owner, 22 Dec 2026, after the look of
   Pinstack's "cloud glass pricing"; the drawing, clouds and code are our own). The clouds glide in once.
   Words and prices: pricingContent.ts (samples until the owner decides them). Styles: pricing.css. */

const icons: Record<PlanIcon, React.ReactNode> = {
  store: <path d="M4 10v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 20v-5h4v5" />,
  box: <path d="M12 3 4 7v10l8 4 8-4V7l-8-4ZM4 7l8 4 8-4M12 11v10" />,
  cash: <path d="M3 6h18v12H3V6ZM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM6 9v.01M18 15v.01" />,
  truck: <path d="M2 6h12v11H2V6ZM14 10h4l4 4v3h-8v-7ZM6.500 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17.500 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />,
  chart: <path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6" />,
  tag: <path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9ZM7.500 7.500v.01" />,
  cart: <path d="M2 3h3l2.500 12h11L21 7H6M9 20v.01M17 20v.01" />,
  mail: <path d="M3 5h18v14H3V5ZM3 7l9 6 9-6" />,
  globe: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c3 3 3 15 0 18-3-3-3-15 0-18Z" />,
  headset: <path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H5a1 1 0 0 1-1-1v-4ZM20 14h-3v5h2a1 1 0 0 0 1-1v-4ZM18 19c0 1.500-2 2-5 2" />,
  setup: <path d="m5 13 4 4L19 7" />,
  file: <path d="M6 3h8l5 5v13H6V3ZM14 3v5h5M9 13h6M9 17h6" />,
};

/** Plays the arrival once, and pauses the floating while the section is off screen. Without it everything simply shows. */
function zcStart(root: HTMLElement): () => void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return () => {};
  root.classList.add("is-waiting", "is-away");
  const arrive = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      arrive.disconnect();
      void root.offsetWidth; // take the starting position before moving
      root.classList.remove("is-waiting");
    },
    { threshold: 0.3 },
  );
  const away = new IntersectionObserver((entries) => {
    root.classList.toggle("is-away", !entries[entries.length - 1]?.isIntersecting);
  });
  arrive.observe(root);
  away.observe(root);
  return () => {
    arrive.disconnect();
    away.disconnect();
    root.classList.remove("is-waiting", "is-away");
  };
}

/** "0%" as two small balloons with the promise beside them, right under the plans so it is seen with the prices
    (owner, 22 Dec 2026) (always read 0 then %, never mirrored) */
function ZeroBalloons() {
  const lang = useSiteLang();
  const w = PRICING_WORDS;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => (root.current ? zcStart(root.current) : undefined), []);
  return (
    <div className="zc" ref={root}>
      <span className="zc-number" role="img" aria-label="0%">
        <span className="zc-balloon zc-zero"><img src="/landing/pricing/balloon-zero.webp" width={476} height={675} alt="" /></span>
        <span className="zc-balloon zc-percent"><img src="/landing/pricing/balloon-percent.webp" width={596} height={639} alt="" /></span>
      </span>
      <p>
        <b className="zc-text">{w.zero.title[lang]}</b>
        <span className="zc-sub">{w.zero.text[lang]}</span>
      </p>
    </div>
  );
}

/** The sky, the title and the plans: also the page's loading screen (SiteSkeleton.tsx) */
export function PricingSky() {
  const lang = useSiteLang();
  /* signed in, a button opens a ready support ticket naming the plan (staff change plans), and the plan he is on opens
     his plan in Settings */
  const signedIn = useSignedIn();
  const mine = usePlan();
  const current = signedIn && mine && !mine.free ? mine.plan : null;
  const goOf = (p: (typeof PLANS)[number]) =>
    !signedIn || !isPlanId(p.id)
      ? { href: "/signup", label: p.go }
      : p.id === current
        ? { href: "/settings#plan", label: w.current }
        : { href: askPlanHref("start", p.id), label: p.id === "basic" ? w.goBasic : p.go };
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
          <span className="pr-pill">{PRICING_META.title[lang]}</span>
          <h1>
            {w.title.map((t, i) => (
              <span key={i}>{t[lang]} </span>
            ))}
          </h1>
          <p>{w.lead[lang]}</p>
          <p className="pr-start">{w.start[lang]}</p>
        </div>
        <div className="pr-plans">
          {PLANS.map((p) => (
            <article key={p.id} className={`pr-card${p.main ? " pr-card--main" : ""}`} aria-labelledby={`plan-${p.id}`}>
              <div className="pr-top">
                <h2 id={`plan-${p.id}`}>{p.name[lang]}</h2>
                {p.main && <span className="pr-tag">{w.popular[lang]}</span>}
              </div>
              {/* above the price: on the first plan the free start, as if the same red pen crossed the price out and wrote over
                  it; empty on the others, so the prices stay level */}
              <p className="pr-free">
                {p.id === "basic" && (
                  <span>
                    {w.free[lang]}
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13 2 5M10 11l3-8M14 15l8-4" /></svg>
                  </span>
                )}
              </p>
              <p className="pr-price">
                {p.id === "basic" ? (
                  /* a line drawn over the price beside "your first 5 orders are free": the price is what comes after them */
                  <b className="pr-struck">
                    {p.price}
                    <svg viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M2 14C28 7 62 6 98 5" /></svg>
                  </b>
                ) : (
                  <b>{p.price}</b>
                )}
                <span>
                  {w.currency[lang]} {w.per[lang]}
                </span>
              </p>
              <p className="pr-blurb">{p.blurb[lang]}</p>
              <a className="pr-go dk-press" {...linkAttrs(goOf(p).href)}>
                {goOf(p).label[lang]}
              </a>
              <h3>{p.listTitle[lang]}</h3>
              <ul>
                {p.points.map((x) => (
                  <li key={x.icon}>
                    <Icon>{icons[x.icon]}</Icon>
                    {x.text[lang]}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <ZeroBalloons />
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
