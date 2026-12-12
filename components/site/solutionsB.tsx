"use client";

import { Arrow, Icon } from "@/components/Nav";
import { linkAttrs } from "@/components/siteContent";
import { useHomeLink, useSiteLang } from "@/components/useSiteContent";
import type { Bi } from "./words";
import "./solutions-b.css";

/* What the store design, marketing and themes pages (components/site/storeDesign.tsx, marketing.tsx, themes.tsx) share:
   the text half of a row (small label, heading, ticked points), a picture in the sizes it was made in, a phone frame, and
   a link under a row. Styles: components/home.css, and components/site/solutions-b.css for the few it lacks. */

const DIR = "/landing/pages/solutions-b";

export const tick = (
  <Icon>
    <path d="M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z" />
    <path d="M8 12L10.6667 15L16 9" />
  </Icon>
);

/** The text half of a row: a small label, the heading and its ticked points (or a paragraph), coming in from `side` */
export function RowText({ eyebrow, title, points, lead, side, children }: { eyebrow: Bi; title: Bi; points?: Bi[]; lead?: Bi; side: "r" | "l"; children?: React.ReactNode }) {
  const lang = useSiteLang();
  return (
    <div data-rv={side}>
      <span className="eyebrow">{eyebrow[lang]}</span>
      <h2 className="h2" style={{ fontSize: "clamp(28px,3.4vw,44px)" }}>
        {title[lang]}
      </h2>
      {lead && <p className="lead">{lead[lang]}</p>}
      {points && (
        <ul className="ticks">
          {points.map((p, i) => (
            <li key={i}>
              {tick}
              {p[lang]}
            </li>
          ))}
        </ul>
      )}
      {children}
    </div>
  );
}

/** A picture of public/landing/pages/solutions-b in the widths it was made in (<name>-<width>.avif / .webp; `webpOnly`
    when there is no AVIF), so a phone loads a small one */
export function Pic({ name, widths, sizes, alt, width, height, eager = false, webpOnly = false }: { name: string; widths: number[]; sizes: string; alt: string; width: number; height: number; eager?: boolean; webpOnly?: boolean }) {
  const set = (ext: string) => widths.map((w) => `${DIR}/${name}-${w}.${ext} ${w}w`).join(", ");
  const fallback = widths[Math.min(widths.length - 1, 2)];
  return (
    <picture>
      {!webpOnly && <source srcSet={set("avif")} type="image/avif" sizes={sizes} />}
      <source srcSet={set("webp")} type="image/webp" sizes={sizes} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`${DIR}/${name}-${fallback}.webp`}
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

/** A phone screenshot laid over the corner of a row's picture (home.css .phone.float-a) */
export function FloatPhone({ name, alt }: { name: string; alt: string }) {
  return (
    <div className="phone float-a">
      <Pic name={name} widths={[300, 500, 700]} sizes="260px" alt={alt} width={1170} height={2532} />
    </div>
  );
}

/** A link under a row's text: to a page of the website (in the language on screen), or a demo store */
export function RowLink({ link }: { link: { label: Bi; href: string } }) {
  const lang = useSiteLang();
  const homeLink = useHomeLink();
  return (
    <div className="actions">
      <a className="textlink" {...linkAttrs(homeLink(link.href))}>
        {link.label[lang]}
        <Arrow />
      </a>
    </div>
  );
}

/** The app in a browser window, right under a page's top (home.css .browser), with the page's address on its bar */
export function BrowserShot({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <section style={{ paddingBottom: "clamp(40px,6vw,80px)" }}>
      <div className="wrap" data-rv="">
        <div className="browser">
          <div className="browser__bar" aria-hidden="true">
            <i />
            <i />
            <i />
            <span className="browser__url">{url}</span>
          </div>
          {children}
        </div>
      </div>
    </section>
  );
}
