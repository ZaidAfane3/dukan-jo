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
                <path d="M5 12L9.66667 17L19 7" />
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
                <path d="M14 18L14 7C14 5.34315 12.6569 4 11 4L2 4M2 8L8 8M2 12L5 12M2 16L2 17C2 17.5523 2.44772 18 3 18L4 18M10 18L14 18M20 18L21 18C21.5523 18 22 17.5523 22 17L22 13C22 12.4696 21.7893 11.9609 21.4142 11.5858L18.4142 8.58579C18.0391 8.21071 17.5304 8 17 8L14 8M9 18C9 19.1046 8.1046 20 7 20C5.8954 20 5 19.1046 5 18C5 16.8954 5.8954 16 7 16C8.1046 16 9 16.8954 9 18ZM19 18C19 19.1046 18.1046 20 17 20C15.8954 20 15 19.1046 15 18C15 16.8954 15.8954 16 17 16C18.1046 16 19 16.8954 19 18Z" fill="none" />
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
