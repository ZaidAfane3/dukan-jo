"use client";

import { Arrow, useAppLink, useMagnetic } from "@/components/Nav";
import { Faq as FaqBlock, Headline } from "@/components/Sections";
import { linkAttrs } from "@/components/siteContent";
import { useHomeLink, useSite, useSiteLang } from "@/components/useSiteContent";

/* The parts every page of the website shares (components/site/SitePage.tsx is their frame). Words come in both
   languages ({ en, ar }) and are drawn in the language on screen; the styles are the landing page's (components/home.css). */

import { bi, type Bi } from "./words";
export { bi, type Bi };

/** The top of a page: the way back to the home page (breadcrumbs), a small label, the big title with its orange word,
    one short paragraph, and the two buttons (start free, try the demo) unless `actions={false}` */
export function PageHero({ crumbs, eyebrow, title, lead, actions = true, children }: {
  crumbs: { label: Bi; href?: string }[];
  eyebrow: Bi;
  title: { before: Bi; highlight: Bi; after: Bi };
  lead: Bi;
  actions?: boolean;
  children?: React.ReactNode;
}) {
  const { s } = useSite();
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  const appLink = useAppLink();
  const magnet = useMagnetic<HTMLAnchorElement>();
  const home = { en: "Home", ar: "الرئيسية" };
  return (
    <section className="phero pattern">
      <div className="wrap" style={{ position: "relative" }}>
        <nav className="crumbs" aria-label={lang === "en" ? "Breadcrumb" : "مسار التنقل"}>
          <a href={homeLink("/")}>{home[lang]}</a>
          {crumbs.map((c, i) => (
            <span key={i} style={{ display: "contents" }}>
              <span aria-hidden="true">/</span>
              {c.href ? <a href={homeLink(c.href)}>{c.label[lang]}</a> : <span aria-current="page">{c.label[lang]}</span>}
            </span>
          ))}
        </nav>
        <div className="head">
          <span className="eyebrow">{eyebrow[lang]}</span>
          <h1 className="display" style={{ fontSize: "clamp(38px,5.4vw,72px)" }}>
            <Headline h={{ before: title.before[lang], highlight: title.highlight[lang], after: title.after[lang] }} />
          </h1>
          <p className="lead">{lead[lang]}</p>
          {actions && (
            <div className="actions">
              {s.nav.start.href && (
                <a ref={magnet} className="btn btn--fill btn--lg" {...linkAttrs(appLink(s.nav.start.href))}>
                  {s.nav.start.label}
                  <Arrow />
                </a>
              )}
              {s.hero.cta2.href && (
                <a className="btn btn--ghost btn--lg" {...linkAttrs(s.hero.cta2.href)}>
                  {s.hero.cta2.label}
                </a>
              )}
            </div>
          )}
          {children}
        </div>
      </div>
    </section>
  );
}

/** A page's own questions, drawn like the landing page's (components/Sections.tsx Faq), in the language on screen */
export function PageFaq({ items, title }: { items: { q: Bi; a: Bi; pending?: Bi }[]; title?: Bi }) {
  const lang = useSiteLang();
  return <FaqBlock items={items.map((x) => ({ q: x.q[lang], a: x.a[lang], ...(x.pending ? { pending: x.pending[lang] } : {}) }))} title={(title ?? bi("Common questions", "أسئلة شائعة"))[lang]} />;
}

export { FinalCta as PageCta } from "@/components/Sections";
