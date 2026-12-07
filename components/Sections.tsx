"use client";

import { useEffect, useRef } from "react";
import { Arrow, Icon, menuIcons, SiteLogo, useAppLink, useMagnetic } from "./Nav";
import { supportLinks, useSupportContact } from "./platformPublic";
import { linkAttrs, partGap, SOCIAL_NAMES, withSupport, type SocialKind, type FeatureKind, type Headline as HeadlineParts, type IndustryIcon, type Localized, type SiteRow } from "./siteContent";
import { useHomeLink, useSite } from "./useSiteContent";
import type { IndustrySlug } from "./site/sitePages";
import { BuyingPhone, OrderTracking, ReceiptPrinter } from "./LiveCards";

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
      {/* eslint-disable-next-line @next/next/no-img-element */}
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

const tick = (
  <Icon>
    <circle cx="12" cy="12" r="10" />
    <path d="m8 12 3 3 5-6" />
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
            <rect x="2" y="6" width="20" height="12" rx="2" />
            <circle cx="12" cy="12" r="2" />
            <path d="M6 12h.01M18 12h.01" />
          </Icon>
          {p.cod}
        </span>
      </div>
    </section>
  );
}

/* ---------- the features grid ---------- */

const featureIcons: Record<FeatureKind, React.ReactNode> = {
  launch: <><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" /><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" /><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" /></>,
  design: menuIcons.brush,
  payments: menuIcons.card,
  shipping: menuIcons.truck,
  marketing: menuIcons.megaphone,
  reports: <><path d="M3 3v18h18" /><path d="M7 16v-5" /><path d="M12 16V8" /><path d="M17 16v-9" /></>,
  invoices: <><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" /><path d="M8 7h8" /><path d="M8 11h8" /><path d="M8 15h5" /></>,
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
                  <img src={`/landing/themes/mada-designer/designer-${lang}.jpg`} alt={t.alt} loading="lazy" decoding="async" width={2160} height={1350} />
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
    (#shipping) and the dashboard's products page with a button to the demo */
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
          <div className="row__media" data-rv="l">
            <div className="frame frame--crop">
              <Shot name="dash-products" widths={[480, 800, 1200, 1600, 2000]} fallback={1200} sizes="(max-width: 900px) 100vw, 640px" alt={e.dashboard.alt} width={2880} height={1800} />
            </div>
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
  const card = (x: (typeof t.items)[number], rv: string, arrow: boolean, key?: number) => (
    <a key={key} className="theme" {...linkAttrs(x.href)} data-rv={rv}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={x.src} alt={x.alt} loading="lazy" decoding="async" width={x.width} height={x.height} />
      <span className="theme__cap">
        <span>
          <b>{x.name}</b>
        </span>
        {arrow && <Arrow />}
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
  fashion: <path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z" />,
  perfume: <><path d="M10 2h4" /><path d="M10 2v4l-2 3v11a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V9l-2-3V2" /><path d="M8 13h8" /></>,
  jewelry: <><path d="M6 3h12l4 6-10 13L2 9Z" /><path d="M11 3 8 9l4 13 4-13-3-6" /><path d="M2 9h20" /></>,
  digital: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /><path d="M12 15V3" /></>,
  electronics: <><rect x="4" y="4" width="16" height="16" rx="2" /><rect x="9" y="9" width="6" height="6" /><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2" /></>,
  beauty: <path d="M12 3l1.9 5.8L20 10.7l-5.4 3.1L16 20l-4-3.5L8 20l1.4-6.2L4 10.7l6.1-1.9Z" />,
  home: <><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></>,
};

/** The industries Dukkan's stores sell in, and a dark card for all of them; the cards come in from alternate sides */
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

/** Reliability (#about): Dukkan is a registered company, with three short facts, and a card with the registration
    number and a link to the ministry's register */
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
          {reg.number && (
            <div className="reg" data-rv="l">
              <div className="reg__top">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/landing/logos/jo-ministry.png" alt={reg.emblem} width={52} height={66} />
                <div>
                  <b style={{ fontFamily: "var(--display)" }}>{reg.verified}</b>
                  <div className="muted" style={{ fontSize: 14.5 }}>
                    {reg.label}
                  </div>
                </div>
              </div>
              <div className="reg__num">{reg.number}</div>
              {reg.url && (
                <>
                  <div className="muted" style={{ fontSize: 14.5 }}>
                    {reg.howTo}
                  </div>
                  <div>
                    <a className="btn btn--ghost btn--sm" href={reg.url} rel="noopener" target="_blank">
                      {reg.check}
                    </a>
                  </div>
                </>
              )}
            </div>
          )}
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
                  <path d="M12 5v14" />
                  <path d="M5 12h14" />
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

/** The website's footer: the logo, where Dukkan is and how to reach it, then the link columns and the copyright line.
    Dukkan support's email, phone and WhatsApp are the ones staff set in Diwan (Platform settings > Support contact); an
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
              <SiteLogo />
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
