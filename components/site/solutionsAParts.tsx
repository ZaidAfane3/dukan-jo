"use client";

import { Icon } from "@/components/Nav";
import { Shot } from "@/components/Sections";
import { useSiteLang } from "@/components/useSiteContent";
import type { Bi } from "./words";
import { BASTAH_B, BASTAH_B_IN_ICON } from "../bastahLogoArt";

/* What the Payments and Shipping pages share (components/site/payments.tsx, shipping.tsx): the app's screenshot in a
   browser frame under the top, the soft band that holds the two rows, and a row's words with their ticks. Styles from
   components/home.css, like the landing page's rows (components/Sections.tsx Experience). */

const tick = (
  <Icon>
    <path d="M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z" />
    <path d="M8 12L10.6667 15L16 9" />
  </Icon>
);

/* the store mark on the truck's side (components/LiveCards.tsx draws the same one) */
/* Bastah's B, filled, placed in the 64 square as in the 512 app icon (public/brand/bastah-app-icon-lavender.svg; 64 = 512 ÷ 8) */
const MARK = (
  <g transform="scale(0.125)">
    <path d={BASTAH_B} transform={BASTAH_B_IN_ICON} fill="currentColor" stroke="none" fillRule="evenodd" />
  </g>
);
const PUFF = <path className="puff" d="M6 14a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 17.6 3 5 5 0 1 1 19 14Z" />;

/** The Shipping page's top: a big faded truck carrying the store mark drives in behind the title (home.css
    .ship-hero__bg). Put inside PageHero; ./solutions-a.css lays it behind the whole top. */
export function ShipArt() {
  return (
    <svg className="ship-hero__bg sa-art" viewBox="0 0 320 180" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="64" y="30" width="150" height="100" rx="12" />
      <path d="M214 62h44a8 8 0 0 1 6 3l26 31a8 8 0 0 1 2 5v21a8 8 0 0 1-8 8h-70z" />
      <path d="M228 76h26l17 21h-43z" />
      <circle cx="110" cy="140" r="20" />
      <circle cx="110" cy="140" r="7" />
      <circle cx="252" cy="140" r="20" />
      <circle cx="252" cy="140" r="7" />
      <path d="M36 164h276" strokeDasharray="2 10" />
      <g className="smoke" fill="currentColor" fillOpacity=".3">
        <g transform="translate(34 118) scale(1.7)">{PUFF}</g>
        <g transform="translate(20 108) scale(2.1)">{PUFF}</g>
        <g transform="translate(6 96) scale(2.5)">{PUFF}</g>
      </g>
      <g transform="translate(107 48) scale(1)">
        <rect x="0" y="0" width="64" height="64" rx="16" />
        {/* in Arabic the whole truck is mirrored (home.css), so the B there is drawn mirrored to come out the right way round (owner, 16 Dec 2026) */}
        <g className="mark-ltr">{MARK}</g>
        <g className="mark-rtl" transform="translate(64 0) scale(-1 1)">{MARK}</g>
      </g>
    </svg>
  );
}

/* the Payments page's top: the ways to pay, faded, rising in behind the title (home.css .hero-art), as in the mock-up:
   the Visa, Apple Pay and CliQ logos, cash on delivery, a bank card and a shield. */
const PAY_ART: { at: [number, number, number, number]; logo?: string; icon?: React.ReactNode }[] = [
  { at: [6, 28, 260, -6], logo: "/landing/logos/visa-t.png" },
  { at: [46, 10, 220, 5], logo: "/landing/logos/applepay-t.png" },
  { at: [64, 46, 220, -4], logo: "/landing/logos/cliq-t.png" },
  { at: [26, 64, 118, 6], icon: <><g transform="rotate(-14 14 7)"><rect x="8" y="2.5" width="12" height="7.5" rx="1.3" /><circle cx="14" cy="6.25" r="1.7" /></g><path d="M3 14.5h3l3.4 1.8h4.9c1.2 0 1.8 1.4.8 2.1L13 19.6H9L3 18.2" /></> },
  { at: [84, 16, 90, -7], icon: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></> },
  { at: [6, 72, 76, -5], icon: <><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></> },
];
export function PayArt() {
  return (
    <div className="hero-art hero-art--rise sa-art" aria-hidden="true">
      {PAY_ART.map((x, i) => (
        <i
          key={i}
          className={x.logo ? "lg" : undefined}
          style={{ insetInlineStart: `${x.at[0]}%`, top: `${x.at[1]}%`, width: x.at[2], ...(x.logo ? {} : { height: x.at[2] }), rotate: `${x.at[3]}deg`, "--d": `${(0.25 + i * 0.14).toFixed(2)}s`, "--k": `-${(i * 0.9).toFixed(1)}s` } as React.CSSProperties}
        >
          {x.logo ? (
            <>
              {/* the picture gives the size; .lgm paints its shape in the art's colour (home.css), not a hand-tuned filter */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={x.logo} alt="" />
              <span className="lgm" style={{ WebkitMaskImage: `url("${x.logo}")`, maskImage: `url("${x.logo}")` }} />
            </>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
              {x.icon}
            </svg>
          )}
        </i>
      ))}
    </div>
  );
}

/** A screenshot of the app (public/landing/shots) in a browser frame, the width of the page */
export function ShotBrowser({ name, alt }: { name: string; alt: string }) {
  return (
    <section style={{ paddingBottom: "clamp(40px,6vw,80px)" }}>
      <div className="wrap" data-rv="">
        <div className="browser">
          <div className="browser__bar" aria-hidden="true">
            <i />
            <i />
            <i />
            <span className="browser__url">bastah.store</span>
          </div>
          <Shot name={name} widths={[480, 800, 1200, 1600, 2000]} fallback={1200} sizes="(max-width: 1240px) 100vw, 1200px" alt={alt} width={2880} height={1800} eager />
        </div>
      </div>
    </section>
  );
}

/** The soft band the page's rows sit in */
export function SiteRows({ children }: { children: React.ReactNode }) {
  return (
    <section className="sec sec--soft">
      <div className="wrap">{children}</div>
    </section>
  );
}

/** A row's words: the small label, the heading and the ticked points; they come in from `side` */
export function TextRow({ r, side }: { r: { eyebrow: Bi; title: Bi; points: Bi[] }; side: "r" | "l" }) {
  const lang = useSiteLang();
  return (
    <div data-rv={side}>
      <span className="eyebrow">{r.eyebrow[lang]}</span>
      <h2 className="h2" style={{ fontSize: "clamp(28px,3.4vw,44px)" }}>
        {r.title[lang]}
      </h2>
      <ul className="ticks">
        {r.points.map((x, i) => (
          <li key={i}>
            {tick}
            {x[lang]}
          </li>
        ))}
      </ul>
    </div>
  );
}
