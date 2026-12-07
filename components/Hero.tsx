"use client";

import { Arrow, Icon, useAppLink, useMagnetic } from "./Nav";
import { linkAttrs } from "./siteContent";
import { Headline, Shot } from "./Sections";
import { useSite } from "./useSiteContent";

/* The top of the landing page: the headline with its calligraphic word, the two buttons and the registered-company line,
   and beside them the dashboard in a browser window with a store on a phone in front and two small cards (a CliQ payment,
   Dukkan Ship). Its words come one after another and the pictures rise in after them (home.css .is-home heroIn). */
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="hero__emb" src="/landing/logos/jo-ministry.png" alt={h.emblem} width={213} height={271} />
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
          <div className="chip chip--a">
            <span className="chip__ic">
              <Icon>
                <path d="M20 6 9 17l-5-5" />
              </Icon>
            </span>
            <span>
              {h.paid.title}
              <small>{h.paid.sub}</small>
            </span>
          </div>
          <div className="chip chip--b">
            <span className="chip__ic" style={{ background: "var(--brand-tint)", color: "var(--brand-deep)" }}>
              <Icon>
                <path d="M14 18V6H2v12h2" />
                <path d="M14 9h4l4 4v5h-2" />
                <circle cx="7" cy="18" r="2" />
                <circle cx="17" cy="18" r="2" />
                <path d="M9 18h6" />
              </Icon>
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
