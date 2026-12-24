"use client";

import { useEffect, useId, useRef } from "react";
import { landingPicture } from "./landingPicture";
import { Arrow, Icon, menuIcons, SiteLogo, useAppLink, useMagnetic } from "./Nav";
import { supportLinks, useSupportContact } from "./platformPublic";
import { linkAttrs, partGap, SOCIAL_NAMES, withSupport, type SocialKind, type FeatureKind, type Headline as HeadlineParts, type IndustryIcon, type Localized, type SiteRow } from "./siteContent";
import { useHomeLink, useSite } from "./useSiteContent";
import type { IndustrySlug } from "./site/sitePages";
import { BuyingPhone, OrderTracking, ReceiptPrinter } from "./LiveCards";
import { DashMenuPicture } from "./DashMenuPicture";
import "./glassCertificate.css";

/* The landing page's sections under the hero, in order (components/HomePage.tsx): the payment methods strip, the
   features grid, the buying / delivery / dashboard rows, the themes, the industries, the registration, the questions,
   the last banner and the footer. Words from components/siteContent.ts, styles from components/home.css. */

/* ---------- what the sections share ---------- */

/** A heading with its one calligraphic word (home.css .calli); a heading with no such word is plain */
export function Headline({ h }: { h: Localized<HeadlineParts> }) {
  if (!h.highlight) return <>{h.before}</>;
  return (
    <>
      {h.before}
      {partGap(h.before, h.highlight)}
      <span className="calli">{h.highlight}</span>
      {partGap(h.highlight, h.after)}
      {h.after}
    </>
  );
}

/** A screenshot of the app in public/landing/shots, in the sizes it was made in (<name>-<width>.avif / .webp), so a phone
    loads a small one. `eager`: it is in the first screen, so it loads at once. */
export function Shot({ name, widths, fallback, sizes, alt, width, height, eager = false }: { name: string; widths: number[]; fallback: number; sizes: string; alt: string; width: number; height: number; eager?: boolean }) {
  const set = (ext: string) => widths.map((w) => `/landing/shots/${name}-${w}.${ext} ${w}w`).join(", ");
  return (
    <picture>
      <source srcSet={set("avif")} type="image/avif" sizes={sizes} />
      <source srcSet={set("webp")} type="image/webp" sizes={sizes} />
      <img
        src={`/landing/shots/${name}-${fallback}.webp`}
        srcSet={set("webp")}
        alt={alt}
        sizes={sizes}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        decoding="async"
        width={width}
        height={height}
      />
    </picture>
  );
}

/** The sections' parts rise in as they come into view and go back when they leave below (home.css [data-rv]); a part
    already on screen when the page opens shows at once. Printing shows everything. They are only hidden for this once
    the script runs (html[data-rv-on]): without it, or on a slow phone before it loads, the sections simply show. */
export function Reveals() {
  const { lang } = useSite();
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>(".lp [data-rv]")];
    const show = (e: Element) => e.classList.add("in");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const root = document.documentElement;
    root.setAttribute("data-rv-on", "");
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((x) => {
          if (x.isIntersecting) show(x.target);
          else if (x.boundingClientRect.top > 0) x.target.classList.remove("in");
        }),
      { threshold: 0.12 },
    );
    els.forEach((e) => {
      if (e.getBoundingClientRect().top < window.innerHeight) show(e);
      io.observe(e);
    });
    /* in case a part was skipped (a jump to an anchor), whatever is on screen shows after a moment */
    const late = window.setTimeout(() => {
      els.forEach((e) => {
        const r = e.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) show(e);
      });
    }, 4000);
    const print = () => els.forEach(show);
    window.addEventListener("beforeprint", print);
    return () => {
      io.disconnect();
      window.clearTimeout(late);
      window.removeEventListener("beforeprint", print);
      root.removeAttribute("data-rv-on");
    };
  }, [lang]);
  return null;
}

/** the tick's check mark, also drawn alone on the registration certificate's Emerald disc */
const CHECK = "M8 12L10.6667 15L16 9";
const tick = (
  <Icon>
    <path d="M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z" />
    <path d={CHECK} />
  </Icon>
);

/* ---------- the payment methods strip ---------- */

/** The ways to pay a store offers, under the hero: Visa, Apple Pay, CliQ and cash on delivery */
export function Payments() {
  const { s } = useSite();
  const p = s.payments;
  return (
    <section aria-label={p.title}>
      <div className="wrap strip" data-rv="">
        <p className="strip__label">{p.label}</p>
        {p.logos.map((l, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={l.src} alt={l.name} width={l.width} height={l.height} loading="lazy" />
        ))}
        <span className="cod">
          <Icon>
            <path d="M22 17L22 7C22 5.8954 21.1046 5 20 5L4 5C2.8954 5 2 5.8954 2 7L2 17C2 18.1046 2.8954 19 4 19L20 19C21.1046 19 22 18.1046 22 17ZM14 12C14 13.1046 13.1046 14 12 14C10.8954 14 10 13.1046 10 12C10 10.8954 10.8954 10 12 10C13.1046 10 14 10.8954 14 12ZM17 9L18 9M7 15L6 15" />
          </Icon>
          {p.cod}
        </span>
      </div>
    </section>
  );
}

/* ---------- the features grid ---------- */

const featureIcons: Record<FeatureKind, React.ReactNode> = {
  launch: <><path d="M6.8103 13.5269L10.4731 17.1897L10.4731 18.5061C10.4731 19.0584 10.9208 19.5061 11.4731 19.5061C11.5903 19.5061 11.7066 19.4855 11.8167 19.4452L16.0739 17.8877C16.4681 17.7434 16.7303 17.3683 16.7303 16.9486L16.7303 12.7638C19.9046 10.5186 21.8524 6.9232 21.9992 3.0378C21.9997 3.0252 21.9999 3.0126 21.9999 3.0001C21.9999 2.4478 21.5522 2.0001 20.9999 2.0001C20.9874 2.0001 20.9748 2.0003 20.9622 2.0008C17.0768 2.1476 13.4814 4.0954 11.2362 7.2697L7.0514 7.2697C6.6317 7.2697 6.2566 7.5319 6.1123 7.9261L4.5548 12.1833C4.5145 12.2934 4.4939 12.4097 4.4939 12.5269C4.4939 13.0792 4.9416 13.5269 5.4939 13.5269L6.8103 13.5269ZM10.4731 17.1897L16.7303 12.7638M6.8103 13.5269L11.2362 7.2697M6.7324 20.096L4.8284 22.0001M3.1969 17.9747L1.9999 19.1716" /></>,
  design: menuIcons.brush,
  payments: menuIcons.card,
  shipping: menuIcons.truck,
  marketing: menuIcons.megaphone,
  reports: <><path d="M4 9V22M12 2V22M20 16V22" /></>,
  invoices: <><path d="M8 9H12M8 13H16M4 5C4 3.34315 5.34315 2 7 2H17C18.6569 2 20 3.34315 20 5V20L16 22L12 20L8 22L4 20V5Z" /></>,
};

/** «منصة واحدة»: seven tiles, the wide ones with a picture of the app (or, for invoices, the live receipt printer) and
    the small ones with a link to their part of the page. The wide tiles come in from alternate sides. */
export function Features() {
  const { s, lang } = useSite();
  const homeLink = useHomeLink();
  const f = s.features;
  let wide = 0;
  return (
    <section className="sec" style={{ paddingTop: "clamp(48px,6vw,88px)" }} id="features">
      <div className="wrap">
        <div className="head head--c" data-rv="">
          <span className="eyebrow">{f.eyebrow}</span>
          <h2 className="h2">
            <Headline h={f.title} />
          </h2>
          <p className="lead">{f.sub}</p>
        </div>
        <div className="bento">
          {f.items.map((t) => {
            const rv = t.wide ? (wide++ % 2 ? "l" : "r") : "";
            const cls = `tile${t.wide ? " tile--wide" : ""}${t.tone ? ` tile--${t.tone}` : ""}`;
            const media =
              t.kind === "launch" || t.kind === "reports" ? (
                <div className="tile__img">
                  <Shot name={t.kind === "launch" ? "dash-orders" : "dash-reports"} widths={[480, 800, 1200, 1600, 2000]} fallback={1200} sizes="(max-width: 980px) 100vw, 600px" alt={t.alt} width={2880} height={1800} />
                </div>
              ) : t.kind === "design" ? (
                <div className="tile__img">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...landingPicture(`/landing/themes/mada-designer/designer-${lang}`, [800, 1200, 2160], "(max-width: 980px) 100vw, 600px")} alt={t.alt} loading="lazy" decoding="async" width={2160} height={1350} />
                </div>
              ) : t.kind === "invoices" ? (
                <ReceiptPrinter key={lang} lang={lang} />
              ) : null;
            const body = (
              <>
                <span className="tile__ic">
                  <Icon>{featureIcons[t.kind]}</Icon>
                </span>
                <h3>{t.title}</h3>
                <p>{t.body}</p>
                {media}
                {t.more && (
                  <span className="tile__more">
                    {t.more}
                    <Arrow flip={false} />
                  </span>
                )}
              </>
            );
            /* a tile with buttons inside (the printer) is no link */
            return t.href ? (
              <a key={t.kind} className={cls} {...linkAttrs(homeLink(t.href))} data-rv={rv}>
                {body}
              </a>
            ) : (
              <div key={t.kind} className={cls} data-rv={rv}>
                {body}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ---------- buying, delivery, the dashboard ---------- */

type Row = Localized<SiteRow>;
function RowText({ r, side, children }: { r: Row; side: "r" | "l"; children?: React.ReactNode }) {
  return (
    <div data-rv={side}>
      <span className="eyebrow">{r.eyebrow}</span>
      <h2 className="h2">
        <Headline h={r.title} />
      </h2>
      <ul className="ticks">
        {r.points.map((p, i) => (
          <li key={i}>
            {tick}
            {p}
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}

/** Three rows, the picture on alternate sides: the phone that buys from a store (#payments), the order on its way
    (#shipping) and the dashboard's side menu with a button to the demo */
export function Experience() {
  const { s, lang } = useSite();
  const homeLink = useHomeLink();
  const e = s.experience;
  const textlink = (l: Row["link"]) =>
    l.href && (
      <div className="actions">
        <a className="textlink" {...linkAttrs(homeLink(l.href))}>
          {l.label}
          <Arrow />
        </a>
      </div>
    );
  return (
    <section className="sec sec--soft" id="payments">
      <div className="wrap">
        <div className="row">
          <RowText r={e.buy} side="r">
            {textlink(e.buy.link)}
          </RowText>
          <div className="row__media" data-rv="l">
            <BuyingPhone key={lang} lang={lang} alt={e.buy.phoneAlt} />
          </div>
        </div>
        <div className="row row--flip" id="shipping">
          <RowText r={e.ship} side="l">
            {textlink(e.ship.link)}
          </RowText>
          <div className="row__media" data-rv="r">
            <OrderTracking key={lang} lang={lang} title={e.track.title} courier={e.track.courier} order={e.track.order} arrives={e.track.arrives} steps={e.track.steps} />
          </div>
        </div>
        <div className="row">
          <RowText r={e.dashboard} side="r">
            {e.dashboard.link.href && (
              <div className="actions">
                <a className="btn btn--ink" {...linkAttrs(e.dashboard.link.href)}>
                  {e.dashboard.link.label}
                </a>
              </div>
            )}
          </RowText>
          {/* the side menu drawn large (DashMenuPicture.tsx); it has its own one-time entrance, so no data-rv slide here */}
          <div className="row__media">
            <DashMenuPicture lang={lang} />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- themes ---------- */

/** Three of the store themes: the first big, the other two beside it; each opens that theme's demo store */
export function Themes() {
  const { s } = useSite();
  const t = s.themes;
  const [first, ...rest] = t.items;
  const card = (x: (typeof t.items)[number], rv: string, big: boolean, key?: number) => (
    <a key={key} className="theme" {...linkAttrs(x.href)} data-rv={rv}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...landingPicture(x.src, x.widths, `(max-width: 860px) 100vw, ${big ? 690 : 540}px`)} alt={x.alt} loading="lazy" decoding="async" width={x.width} height={x.height} />
      <span className="theme__cap">
        <span>
          <b>{x.name}</b>
        </span>
        {big && <Arrow />}
      </span>
    </a>
  );
  if (!first) return null;
  return (
    <section className="sec on-dark pattern" id="themes">
      <div className="wrap">
        <div className="head" data-rv="">
          <span className="eyebrow">{t.eyebrow}</span>
          <h2 className="h2">
            <Headline h={t.title} />
          </h2>
          <p className="lead">{t.sub}</p>
        </div>
        <div className="themes">
          {card(first, "r", true)}
          <div className="themes__side">
            {rest.map((x, i) => card(x, "l", false, i))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- industries ---------- */

/* Own simple line icons; each industry in components/siteContent.ts picks one by name */
/** The page of an industry (components/site/sitePages.ts) by the icon the landing page draws it with */
export const industrySlug = (icon: IndustryIcon): IndustrySlug => (icon === "perfume" ? "perfumes" : icon === "digital" ? "digital-products" : icon);

const industryIcons: Record<IndustryIcon, React.ReactNode> = {
  fashion: <path d="M15 2L19.649 3.6905C20.1899 3.8872 20.6199 4.3074 20.8289 4.8437L21.9316 7.672C22.1156 8.1442 21.9173 8.6795 21.47 8.9178L19.0041 10.2315C18.6917 10.3979 18.4906 10.717 18.4752 11.0706L18.0832 20.0869C18.0367 21.1566 17.1558 22 16.0851 22L7.9149 22C6.8442 22 5.9633 21.1566 5.9168 20.0869L5.5248 11.0706C5.5094 10.717 5.3083 10.3979 4.9959 10.2315L2.53 8.9178C2.0827 8.6795 1.8844 8.1442 2.0684 7.672L3.1711 4.8437C3.3801 4.3074 3.8101 3.8872 4.351 3.6905L9 2C9 3.6569 10.3431 5 12 5C13.6569 5 15 3.6569 15 2Z" />,
  perfume: <><path d="M15 9L19 9C20.6569 9 22 10.3431 22 12L22 19C22 20.6569 20.6569 22 19 22L15 22C13.3431 22 12 20.6569 12 19L12 12C12 10.3431 13.3431 9 15 9ZM15 9L15 4.6404C15 4.3151 15.3057 4.0764 15.6213 4.1553L18.2425 4.8106C18.6877 4.9219 19 5.3219 19 5.7808L19 9" fill="none" /><path d="M3 2C3 2.5523 2.5523 3 2 3C1.4477 3 1 2.5523 1 2C1 1.4477 1.4477 1 2 1C2.5523 1 3 1.4477 3 2ZM3 6C3 6.5523 2.5523 7 2 7C1.4477 7 1 6.5523 1 6C1 5.4477 1.4477 5 2 5C2.5523 5 3 5.4477 3 6ZM3 10C3 10.5523 2.5523 11 2 11C1.4477 11 1 10.5523 1 10C1 9.4477 1.4477 9 2 9C2.5523 9 3 9.4477 3 10ZM7 4C7 4.5523 6.5523 5 6 5C5.4477 5 5 4.5523 5 4C5 3.4477 5.4477 3 6 3C6.5523 3 7 3.4477 7 4ZM7 8C7 8.5523 6.5523 9 6 9C5.4477 9 5 8.5523 5 8C5 7.4477 5.4477 7 6 7C6.5523 7 7 7.4477 7 8ZM11 6C11 6.5523 10.5523 7 10 7C9.4477 7 9 6.5523 9 6C9 5.4477 9.4477 5 10 5C10.5523 5 11 5.4477 11 6Z" fill="currentColor" fillRule="evenodd" clipRule="evenodd" stroke="none" /></>,
  jewelry: <><path d="M8.4458 3L15.5542 3C16.1529 3 16.7202 3.2683 17.1001 3.7311L21.5459 9.1475C21.8395 9.5052 22 9.9536 22 10.4164C22 10.9225 21.8081 11.4098 21.4631 11.78L13.4631 20.3636C13.0848 20.7695 12.5549 21 12 21C11.4451 21 10.9152 20.7695 10.5369 20.3636L2.5369 11.78C2.1919 11.4098 2 10.9225 2 10.4164C2 9.9536 2.1605 9.5052 2.4541 9.1475L6.8999 3.7311C7.2798 3.2683 7.8471 3 8.4458 3ZM2 10.4164L22 10.4164M7.5908 3.192L12 10.4164L16.4092 3.192" /></>,
  digital: <><path d="M12 3V14M8 10L12 14L16 10M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18" /></>,
  electronics: <><path d="M7 4L17 4C18.6569 4 20 5.3431 20 7L20 17C20 18.6569 18.6569 20 17 20L7 20C5.3431 20 4 18.6569 4 17L4 7C4 5.3431 5.3431 4 7 4ZM9 8L15 8C15.5523 8 16 8.4477 16 9L16 15C16 15.5523 15.5523 16 15 16L9 16C8.4477 16 8 15.5523 8 15L8 9C8 8.4477 8.4477 8 9 8ZM9 4L9 2M9 20L9 22M4 9L2 9M20 9L22 9M15 4L15 2M15 20L15 22M4 15L2 15M20 15L22 15" fill="none" /></>,
  beauty: <path d="M15.4651 9.1794L16.7409 12.4141C16.8933 12.8006 17.1994 13.1067 17.5859 13.2591L20.8206 14.5349C21.0117 14.6102 21.1372 14.7947 21.1372 15C21.1372 15.2053 21.0117 15.3898 20.8206 15.4651L17.5859 16.7409C17.1994 16.8933 16.8933 17.1994 16.7409 17.5859L15.4651 20.8206C15.3898 21.0117 15.2053 21.1372 15 21.1372C14.7947 21.1372 14.6102 21.0117 14.5349 20.8206L13.2591 17.5859C13.1067 17.1994 12.8006 16.8933 12.4141 16.7409L9.1794 15.4651C8.9883 15.3898 8.8628 15.2053 8.8628 15C8.8628 14.7947 8.9883 14.6102 9.1794 14.5349L12.4141 13.2591C12.8006 13.1067 13.1067 12.8006 13.2591 12.4141L14.5349 9.1794C14.6102 8.9883 14.7947 8.8628 15 8.8628C15.2053 8.8628 15.3898 8.9883 15.4651 9.1794ZM6.7151 3.1794L7.2131 4.4419C7.3655 4.8285 7.6715 5.1345 8.0581 5.2869L9.3206 5.7849C9.5117 5.8602 9.6372 6.0447 9.6372 6.25C9.6372 6.4553 9.5117 6.6398 9.3206 6.7151L8.0581 7.2131C7.6715 7.3655 7.3655 7.6715 7.2131 8.0581L6.7151 9.3206C6.6398 9.5117 6.4553 9.6372 6.25 9.6372C6.0447 9.6372 5.8602 9.5117 5.7849 9.3206L5.2869 8.0581C5.1345 7.6715 4.8285 7.3655 4.4419 7.2131L3.1794 6.7151C2.9883 6.6398 2.8628 6.4553 2.8628 6.25C2.8628 6.0447 2.9883 5.8602 3.1794 5.7849L4.4419 5.2869C4.8285 5.1345 5.1345 4.8285 5.2869 4.4419L5.7849 3.1794C5.8602 2.9883 6.0447 2.8628 6.25 2.8628C6.4553 2.8628 6.6398 2.9883 6.7151 3.1794Z" fill="none" />,
  home: <><path d="M2 10.8473L10.7072 3.4703C11.4532 2.8383 12.5468 2.8383 13.2928 3.4703L22 10.8473M4 9.1528L4 19C4 20.1046 4.8954 21 6 21L18 21C19.1046 21 20 20.1046 20 19L20 9.1528M9 21L9 18C9 16.3431 10.3431 15 12 15C13.6569 15 15 16.3431 15 18L15 21" /></>,
};

/** The industries Bastah's stores sell in, and a dark card for all of them; the cards come in from alternate sides */
export function Industries() {
  const { s } = useSite();
  const homeLink = useHomeLink();
  const d = s.industries;
  return (
    <section className="sec" id="industries">
      <div className="wrap">
        <div className="head" data-rv="">
          <span className="eyebrow">{d.eyebrow}</span>
          <h2 className="h2">
            <Headline h={d.title} />
          </h2>
        </div>
        <div className="inds">
          {d.items.map((x, i) => (
            <a key={x.icon} className="ind" href={homeLink(`/industries/${industrySlug(x.icon)}`)} data-rv={i % 2 ? "l" : "r"}>
              <span className="ind__ic">
                <Icon>{industryIcons[x.icon]}</Icon>
              </span>
              <b>{x.name}</b>
              <span>{x.blurb}</span>
            </a>
          ))}
          <a className="ind ind--all" href={homeLink("/industries")} data-rv={d.items.length % 2 ? "l" : "r"}>
            <b>{d.all}</b>
            <span className="tile__more" style={{ color: "var(--on-night-accent)" }}>
              {d.explore}
              <Arrow flip={false} />
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}

/* ---------- the registration ---------- */

/** the medal's scalloped rim: 16 Dark discs around its centre (56, 146) */
const MEDAL_RIM = Array.from({ length: 16 }, (_, i) => {
  const a = (i * Math.PI) / 8;
  return [(56 + 40 * Math.cos(a)).toFixed(1), (146 + 40 * Math.sin(a)).toFixed(1)];
});

/** The registration certificate behind a sheet of glass, held by four steel bolts, with a medal on a ribbon in Jordan's
    flag colours hanging from the top-left bolt (owner's brief Bastah-glass-certificate-prompt.md, 19 Dec 2026; styles in
    components/glassCertificate.css). The words are real text, read in the order shown; the glass, glare, bolts, corners
    and medal are decoration. It plays its entrance once, the first time it is on screen (the same is-waiting /
    is-playing pattern as DashMenuPicture), and the medal swings once more when the pointer touches it. With reduced
    motion, or no IntersectionObserver, it is simply shown. */
function Certificate({ reg }: { reg: { number: string; url: string; verified: string; label: string; howTo: string; check: string } }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const medalRef = useRef<SVGSVGElement>(null);
  const red = `gc-medal-red-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const show = () => stage.classList.remove("is-waiting", "is-playing");
    stage.classList.add("is-waiting");
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((x) => x.isIntersecting)) return;
        io.disconnect();
        void stage.offsetWidth;
        stage.classList.remove("is-waiting");
        stage.classList.add("is-playing");
        /* the class goes when the entrance is over, so the medal can be nudged afterwards */
        timer = window.setTimeout(() => stage.classList.remove("is-playing"), 3300);
      },
      { threshold: 0.35 },
    );
    io.observe(stage);
    /* printed before it was reached: shown as it ends */
    window.addEventListener("beforeprint", show);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener("beforeprint", show);
      show();
    };
  }, []);

  /** the pointer touches the medal after the entrance: it swings gently once */
  const nudge = () => {
    const stage = stageRef.current;
    const medal = medalRef.current;
    if (!stage || !medal || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (stage.classList.contains("is-playing") || stage.classList.contains("is-waiting")) return;
    medal.classList.add("is-nudged");
  };

  const corner = (at: string) => (
    <svg className={`gc-corner gc-corner-${at}`} viewBox="0 0 34 34" aria-hidden="true">
      <path d="M2 32 V14 A12 12 0 0 1 14 2 H32" />
      <circle cx="9" cy="9" r="3" />
    </svg>
  );

  return (
    <div className="gc">
      <div className="gc-stage" ref={stageRef}>
        <div className="gc-glass">
          <div className="gc-paper">
            {corner("tl")}
            {corner("tr")}
            {corner("bl")}
            {corner("br")}
            <div className="gc-body">
              <p className="gc-title">
                <span className="gc-tick" aria-hidden="true">
                  <Icon>
                    <path d={CHECK} />
                  </Icon>
                </span>
                {reg.verified}
              </p>
              <p className="gc-label">{reg.label}</p>
              <p className="gc-num" dir="ltr">
                {reg.number}
              </p>
              {reg.url && (
                <>
                  <p className="gc-hint">{reg.howTo}</p>
                  <a className="gc-link" href={reg.url} rel="noopener" target="_blank">
                    {reg.check}
                    <Arrow />
                  </a>
                </>
              )}
            </div>
          </div>
          <span className="gc-glare" aria-hidden="true" />
          <span className="gc-glare gc-glare-thin" aria-hidden="true" />
          <span className="gc-bolt gc-bolt-tr" aria-hidden="true" />
          <span className="gc-bolt gc-bolt-bl" aria-hidden="true" />
          <span className="gc-bolt gc-bolt-br" aria-hidden="true" />
        </div>
        {/* Hard-coded colours are the Jordanian flag's own (black, white, green #007A3D, red #CE1126, with the red's light
            and shade in the gradient): never brand colours, never mirrored. The rim's Dark comes from glassCertificate.css. */}
        <svg
          ref={medalRef}
          className="gc-medal"
          viewBox="0 0 120 210"
          aria-hidden="true"
          onPointerEnter={nudge}
          onAnimationEnd={(e) => e.currentTarget.classList.remove("is-nudged")}
        >
          <defs>
            <radialGradient id={red} cx="0.36" cy="0.3" r="0.85">
              <stop offset="0" stopColor="#F0566A" />
              <stop offset="0.55" stopColor="#CE1126" />
              <stop offset="1" stopColor="#8E0B1B" />
            </radialGradient>
          </defs>
          <path d="M14 6 H50 L74 112 H38 Z" fill="#000000" />
          <path d="M26 6 H38 L62 112 H50 Z" fill="#FFFFFF" />
          <path d="M38 6 H50 L74 112 H62 Z" fill="#007A3D" />
          <g className="gc-rim">
            {MEDAL_RIM.map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="9" />
            ))}
            <circle cx="56" cy="146" r="42" />
          </g>
          <circle cx="56" cy="146" r="33" fill={`url(#${red})`} />
          <circle cx="56" cy="146" r="33" fill="none" stroke="#FFFFFF" strokeWidth="2.5" />
          {/* the flag's seven-pointed star (seven outer points, seven inner) */}
          <polygon
            points="56.00,127.00 59.71,138.30 70.85,134.15 64.34,144.10 74.52,150.23 62.68,151.33 64.24,163.12 56.00,154.55 47.76,163.12 49.32,151.33 37.48,150.23 47.66,144.10 41.15,134.15 52.29,138.30"
            fill="#FFFFFF"
          />
          <path d="M34 134 A26 26 0 0 1 50 118" fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="4" strokeLinecap="round" />
        </svg>
        {/* after the medal on purpose, so the bolt sits on top of the ribbon */}
        <span className="gc-bolt gc-bolt-tl" aria-hidden="true" />
      </div>
    </div>
  );
}

/** Reliability (#about): Bastah is a registered company, with three short facts, and the registration certificate behind
    glass with the number and a link to the ministry's register */
export function Trust() {
  const { s } = useSite();
  const reg = s.legal;
  return (
    <>
      <section className="sec sec--soft" id="about">
        <div className="wrap trust">
          <div data-rv="r">
            <span className="eyebrow">{reg.tag}</span>
            <h2 className="h2" style={{ marginTop: 16 }}>
              <Headline h={reg.title} />
            </h2>
            <p className="lead">{reg.sub}</p>
            <div className="facts">
              {reg.cards.map((c, i) => (
                <div key={i} className="fact">
                  <b>{c.title}</b>
                  <span>{c.body}</span>
                </div>
              ))}
            </div>
          </div>
          {/* the certificate has its own one-time entrance, so no data-rv slide here */}
          {reg.number && <Certificate reg={reg} />}
        </div>
      </section>
      <div className="orn" aria-hidden="true">
        <i />
      </div>
    </>
  );
}

/* ---------- FAQ ---------- */

const EASE = "cubic-bezier(.22,1,.36,1)";
type Fold = HTMLDetailsElement & { _anim?: Animation | null };

/** The questions (/#faq), each opening its answer. Plain <details>, so they read without any script (and for search
    engines); with it, an answer slides open and shut, and opening one folds the one that was open. */
export function Faq({ items, title, id = "faq", all = true }: { items?: { q: string; a: string; pending?: string }[]; title?: string; id?: string; all?: boolean } = {}) {
  const { s } = useSite();
  const homeLink = useHomeLink();
  /* the landing page's questions, or another page's own (components/site): its questions and title, in the language on
     screen, with or without the "All questions" link */
  const c = { ...s.faq, ...(items ? { items } : {}), ...(title ? { title } : {}), all: all ? s.faq.all : { ...s.faq.all, href: "" } };
  const box = useRef<HTMLDivElement>(null);

  const finish = (d: Fold) => {
    d._anim?.cancel();
    d._anim = null;
    d.style.height = "";
    d.style.overflow = "";
    d.classList.remove("closing");
  };
  const close = (d: Fold) => {
    if (!d.open || d.classList.contains("closing")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return void (d.open = false);
    const sum = d.querySelector("summary")!;
    const from = d.offsetHeight, to = sum.offsetHeight + (d.offsetHeight - d.clientHeight);
    const ans = d.querySelector<HTMLElement>(".ans");
    finish(d);
    d.classList.add("closing");
    d.style.overflow = "hidden";
    ans?.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px)" }], { duration: 200, easing: "ease-in", fill: "forwards" });
    const a = d.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 380, easing: EASE });
    d._anim = a;
    a.onfinish = () => {
      d.open = false;
      finish(d);
      ans?.getAnimations().forEach((x) => x.cancel());
    };
  };
  const open = (d: Fold) => {
    box.current?.querySelectorAll<Fold>("details").forEach((o) => o !== d && close(o));
    if (d.open && !d.classList.contains("closing")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return void (d.open = true);
    const from = d.offsetHeight;
    finish(d);
    d.style.overflow = "hidden";
    d.open = true;
    const to = d.offsetHeight;
    const ans = d.querySelector<HTMLElement>(".ans");
    /* a fade-out still held from closing (a quick second click) would otherwise come back once this fade-in ends */
    ans?.getAnimations().forEach((x) => x.cancel());
    const a = d.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 460, easing: EASE });
    d._anim = a;
    a.onfinish = () => finish(d);
    ans?.animate([{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 90, easing: EASE, fill: "backwards" });
  };

  if (!c.items.length) return null;
  return (
    <section className="sec" id={id}>
      <div className="wrap" style={{ maxWidth: 980 }}>
        <div className="head head--c" data-rv="">
          <span className="eyebrow">{c.eyebrow}</span>
          <h2 className="h2">{c.title}</h2>
        </div>
        <div className="faq" ref={box}>
          {c.items.map((x, i) => (
            <details key={i}>
              <summary
                onClick={(e) => {
                  e.preventDefault();
                  const d = e.currentTarget.parentElement as Fold;
                  if (d.open && !d.classList.contains("closing")) close(d);
                  else open(d);
                }}
              >
                {x.q}
                <Icon>
                  <path d="M5 12H19M11.995 19.005V5.005" />
                </Icon>
              </summary>
              <div className="ans">
                {x.a}
                {x.pending && (
                  <>
                    {" "}
                    <span className="ph">{x.pending}</span>.
                  </>
                )}
              </div>
            </details>
          ))}
        </div>
        {c.all.href && (
          <div className="actions" style={{ justifyContent: "center" }}>
            <a className="textlink" {...linkAttrs(homeLink(c.all.href))}>
              {c.all.label}
              <Arrow />
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------- the last banner ---------- */

export function FinalCta() {
  const { s } = useSite();
  const c = s.finalCta;
  const appLink = useAppLink();
  const magnet = useMagnetic<HTMLAnchorElement>();
  return (
    <section className="sec sec--tight">
      <div className="wrap">
        <div className="cta on-dark" data-rv="">
          <h2 className="h2">
            <Headline h={c.title} />
          </h2>
          <p className="lead">{c.body}</p>
          <div className="actions">
            {c.cta1.href && (
              <a ref={magnet} className="btn btn--fill btn--lg" {...linkAttrs(appLink(c.cta1.href))}>
                {c.cta1.label}
                <Arrow />
              </a>
            )}
            {c.cta2.href && (
              <a className="btn btn--ghost btn--lg" {...linkAttrs(c.cta2.href)}>
                {c.cta2.label}
              </a>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- footer ---------- */

/* One icon per social network (siteContent.ts social gives each its address) */
const socialIcons: Record<SocialKind, React.ReactNode> = {
  tiktok: <path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5M14 4c.4 2.5 2 4 4.5 4.2" />,
  x: <path d="M5 5l14 14M19 5 5 19" />,
  youtube: (
    <g>
      <rect x="3" y="6" width="18" height="12" rx="3.5" />
      <path d="m10.5 9.5 4 2.5-4 2.5Z" />
    </g>
  ),
  instagram: (
    <g>
      <rect x="4" y="4" width="16" height="16" rx="4.5" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M16.8 7.2v.01" />
    </g>
  ),
  facebook: <path d="M14.5 8H17V4.5h-2.5A3.5 3.5 0 0 0 11 8v2.5H8.5V14H11v6h3.5v-6H17l.5-3.5h-3V8.5a.5.5 0 0 1 .5-.5Z" />,
  linkedin: (
    <g>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="M8 10.5V16M8 7.7v.01M11.5 16v-5.5M11.5 13c0-1.5 1-2.5 2.3-2.5S16 11.3 16 13v3" />
    </g>
  ),
};

/** The website's footer: the logo, where Bastah is and how to reach it, then the link columns and the copyright line.
    Bastah support's email, phone and WhatsApp are the ones staff set in Diwan (Platform settings > Support contact); an
    empty one is left out, and so is every "Contact" link when there is no email. Like the header, on the other pages it
    is a box of its own (.lp--part) that takes no room. */
export function Footer() {
  const { s, lang } = useSite();
  const c = s.footer;
  const support = supportLinks({ support_contact: useSupportContact() });
  const homeLink = useHomeLink();
  const appLink = useAppLink();
  const fix = (l: { label: string; href: string; soon?: boolean }) => ({ ...l, href: appLink(homeLink(withSupport(l.href, support.mailto))) });
  /* A link with no address is left out, and a column left with no links goes too. The industries column lists the
     industries of the section above and leads to it. */
  const cols = c.columns.map((col) => ({ title: col.title, links: col.links.map(fix).filter((l) => l.href && l.label) }));
  cols.splice(c.industriesAt, 0, { title: c.industriesTitle, links: s.industries.items.map((i) => ({ label: i.name, href: homeLink(`/industries/${industrySlug(i.icon)}`) })) });
  /* the lines under the tagline: the place, then the ways to reach support that are set, then the registration */
  const lines = [
    s.contact.place,
    support.mailto && (
      <a href={support.mailto} dir="ltr">
        {support.email}
      </a>
    ),
    support.tel && (
      <a href={support.tel} dir="ltr">
        {support.phone}
      </a>
    ),
    support.whatsapp && (
      <a href={support.whatsapp} target="_blank" rel="noreferrer">
        {s.contact.whatsapp}
      </a>
    ),
    s.legal.number && `${s.legal.label} ${s.legal.number}`,
  ].filter(Boolean);
  return (
    <div className="lp lp--part">
      <footer className="ftr pattern" data-lang-fade>
        <div className="wrap">
          <div className="ftr__grid">
            <div className="ftr__about">
              <SiteLogo dark />
              {c.tagline && <p>{c.tagline}</p>}
              <p>
                {lines.map((l, i) => (
                  <span key={i}>
                    {i > 0 && <br />}
                    {l}
                  </span>
                ))}
              </p>
              {/* the social networks, always shown; each becomes a link once its address is filled in siteContent.ts */}
              {s.social.length > 0 && (
                <ul className="ftr__social">
                  {s.social.map((x) => {
                    const name = SOCIAL_NAMES[x.kind][lang];
                    const icon = (
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        {socialIcons[x.kind]}
                      </svg>
                    );
                    return (
                      <li key={x.kind}>
                        {x.href ? (
                          <a {...linkAttrs(x.href)} aria-label={name} title={name}>
                            {icon}
                          </a>
                        ) : (
                          <span title={name}>{icon}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {cols
              .filter((col) => col.links.length)
              .map((col, i) => (
                <div key={i}>
                  <h2 className="ftr__h">{col.title}</h2>
                  <ul>
                    {col.links.map((l, j) => (
                      <li key={j}>
                        <a {...linkAttrs(l.href)} {...("soon" in l && l.soon ? { "data-pricing": "" } : {})}>
                          {l.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
          <div className="ftr__base">
            <span>{c.rights}</span>
            <span>{c.made}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
