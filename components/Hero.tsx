"use client";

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
            <span className="hero__note">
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
            <span className="chip__ic chip__ic--logo">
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
