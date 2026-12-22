"use client";

import { useId } from "react";
import { Arrow, useAppLink, useMagnetic } from "./Nav";
import { linkAttrs } from "./siteContent";
import { Headline, Shot } from "./Sections";
import { useSite } from "./useSiteContent";

/* The top of the landing page: the headline with its calligraphic word, the two buttons and the registered-company line,
   and beside them the dashboard in a browser window with a store on a phone in front and two small cards (a CliQ payment,
   Bastah Ship). Its words come one after another and the pictures rise in after them (home.css .is-home heroIn). */
export function Hero() {
  const { s } = useSite();
  const h = s.hero;
  const appLink = useAppLink();
  const magnet = useMagnetic<HTMLAnchorElement>();
  return (
    <section className="hero">
      <div className="wrap">
        <div className="hero__copy">
          <span className="eyebrow">{h.eyebrow}</span>
          <h1 className="display" style={{ marginTop: 22 }}>
            <Headline h={h.title} />
          </h1>
          <p className="lead">{h.sub}</p>
          <div className="actions">
            {h.cta1.href && (
              <a ref={magnet} className="btn btn--fill btn--lg" {...linkAttrs(appLink(h.cta1.href))}>
                {h.cta1.label}
                <Arrow />
              </a>
            )}
            {h.cta2.href && (
              <a className="btn btn--ghost btn--lg" {...linkAttrs(h.cta2.href)}>
                {h.cta2.label}
              </a>
            )}
          </div>
          <div>
            <span className="hero__note rgp-line">
              <RegistrationPin />
              {h.note}
            </span>
          </div>
        </div>
        <div className="stage">
          <div className="browser">
            <div className="browser__bar" aria-hidden="true">
              <i />
              <i />
              <i />
              <span className="browser__url">{h.address}</span>
            </div>
            <Shot name="dash-dashboard" widths={[480, 800, 1200, 1600, 2000]} fallback={1200} sizes="(max-width: 1100px) 100vw, 1080px" alt={h.dashboardAlt} width={2880} height={1800} eager />
          </div>
          <div className="phone">
            <Shot name="store-mada-m" widths={[300, 500, 700]} fallback={700} sizes="260px" alt={h.phoneAlt} width={1170} height={2532} eager />
          </div>
          {/* the two cards carry the real marks: CliQ's logo for the CliQ payment, Bastah's B for Bastah Ship (owner, 18 Dec 2026) */}
          <div className="chip chip--a">
            <span className="chip__ic chip__ic--bare">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logos/cliq-tight.png" alt="CliQ" width={515} height={229} />
            </span>
            <span>
              {h.paid.title}
              <small>{h.paid.sub}</small>
            </span>
          </div>
          <div className="chip chip--b">
            <span className="chip__ic chip__ic--logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/bastah-b.svg" alt="" width={104} height={104} />
            </span>
            <span>
              {h.ship.title}
              <small>{h.ship.sub}</small>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* The registration line's map pin: a pin pushed into a wall map, flying a waving Jordanian flag (owner brief
   Bastah-registration-pin-prompt.md, 19 Dec 2026). Decorative (the line beside it says the same), never mirrored in
   Arabic, and played once by CSS alone (home.css .rgp). The cloth's four shapes come from one wavy top edge; the star is
   Jordan's seven-pointed star, one point straight up, in the red triangle where the real flag has it. */
const PIN_WAVE = [0, 0.4, 0.8, 1.1, 1.4, 1.6, 1.7, 1.7, 1.5, 1.2, 0.7, 0.1, -0.6, -1.3, -2.1, -2.8, -3.4, -3.8, -4.1, -4.1, -4, -3.6, -2.9, -2.1, -1.1];
const PIN_STEP = 3.5; // the cloth's width (84) in 24 steps
const PIN_STRIPE = 18; // one stripe; the cloth is three stripes tall

/** the band of cloth between two heights below its top edge, following the wave */
function pinCloth(from: number, to: number) {
  const edge = (dy: number) => PIN_WAVE.map((y, i) => `${(i * PIN_STEP).toFixed(1)},${(y + dy).toFixed(1)}`);
  return [...edge(from), ...edge(to).reverse()].join(" ");
}

/* The seven-pointed star: outer radius 8, inner 3.2 (sharp points that still read as seven at the pin's size; the real
   flag's star is rounder and smaller), centred on the cloth's middle line at the triangle's inner centre. */
const PIN_STAR = Array.from({ length: 14 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 7;
  const r = i % 2 ? 3.2 : 8;
  return `${(14.8 + r * Math.cos(a)).toFixed(2)},${(28.45 + r * Math.sin(a)).toFixed(2)}`;
}).join(" ");
const PIN_FLAG = pinCloth(0, 3 * PIN_STRIPE);

function RegistrationPin() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const head = `rgp-head-${uid}`;
  const clip = `rgp-flag-clip-${uid}`;
  /* Hard-coded hexes are the flag's own colours (black, white, green #007A3D, red #CE1126) and its light and shade:
     a flag is never recoloured to the brand (repo rule exception). The pin, its head and the ring use tokens (home.css). */
  return (
    <svg className="rgp" viewBox="0 0 124 134" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={head} cx="0.35" cy="0.3" r="0.8">
          <stop className="rgp-head-hi" offset="0" />
          <stop className="rgp-head-mid" offset="0.5" />
          <stop className="rgp-head-lo" offset="1" />
        </radialGradient>
        <clipPath id={clip}>
          <polygon points={PIN_FLAG} />
        </clipPath>
      </defs>
      <ellipse className="rgp-ring" cx="34" cy="124" rx="30" ry="5.5" fill="none" strokeWidth="1.5" />
      <ellipse className="rgp-shadow" cx="34" cy="124" rx="9" ry="2.2" />
      <g className="rgp-pin">
        <path className="rgp-needle" d="M24 14 L34 124" strokeWidth="3" strokeLinecap="round" />
        <g className="rgp-flag">
          <g transform="translate(27 20) rotate(5.2)">
            <polygon points={pinCloth(0, PIN_STRIPE)} fill="#000000" />
            <polygon points={pinCloth(PIN_STRIPE, 2 * PIN_STRIPE)} fill="#FFFFFF" />
            <polygon points={pinCloth(2 * PIN_STRIPE, 3 * PIN_STRIPE)} fill="#007A3D" />
            <polygon points="0,0 42,26.4 0,54" fill="#CE1126" />
            <polygon points={PIN_STAR} fill="#FFFFFF" />
            <g clipPath={`url(#${clip})`}>
              <rect x="25" y="-10" width="13" height="74" fill="#000000" fillOpacity="0.13" />
              <rect x="52" y="-10" width="15" height="74" fill="#FFFFFF" fillOpacity="0.16" />
              <rect x="72" y="-10" width="12" height="74" fill="#000000" fillOpacity="0.1" />
            </g>
            <polygon className="rgp-edge" points={PIN_FLAG} fill="none" strokeWidth="0.8" />
          </g>
        </g>
        <circle cx="23.5" cy="10" r="8" fill={`url(#${head})`} />
      </g>
    </svg>
  );
}
