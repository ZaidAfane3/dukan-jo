"use client";

import { landingPicture } from "@/components/landingPicture";
import { linkAttrs } from "@/components/siteContent";
import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageHero } from "./parts";
import { FloatPhone, Pic, RowText } from "./solutionsB";
import { THEMES_META, THEMES_PAGE as C } from "./themesContent";

/* /solutions/themes (and its English twin): three of the store's themes, each in a row with its picture and a link to
   price (Lamma, Misk) or a link to the demo store (/store?theme=mada), then the closing banner.
   Words: themesContent.ts. */
export function ThemesPage() {
  const lang = useSiteLang();
  return (
    <>
      <PageHero crumbs={[{ label: THEMES_META.title }]} eyebrow={C.hero.eyebrow} title={C.hero.title} lead={C.hero.lead} actions={false} />
      <section className="sec" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="row">
            <RowText eyebrow={C.lamma.eyebrow} title={C.lamma.title} lead={C.lamma.lead} side="r">
              <p className="muted" style={{ marginTop: 14 }}>
                {C.lamma.price.label[lang]} <span className="sb-ph">{C.lamma.price.value[lang]}</span>
              </p>
            </RowText>
            <div className="row__media sb-media" data-rv="l">
              <div className="frame frame--crop">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...landingPicture(`/landing/themes/lamma-store-${lang}`, [800, 1200, 1600, 2360], "(max-width: 900px) 100vw, 640px")} alt={C.lamma.alt[lang]} loading="lazy" decoding="async" width={2360} height={1622} />
              </div>
              <FloatPhone name="store-lamma-m" alt={C.lamma.phoneAlt[lang]} />
            </div>
          </div>
          <div className="row row--flip">
            <RowText eyebrow={C.misk.eyebrow} title={C.misk.title} points={C.misk.points} side="l">
              <p style={{ marginTop: 18, font: "600 18px/1.4 var(--display)" }}>{C.misk.price[lang]}</p>
            </RowText>
            <div className="row__media" data-rv="r">
              <div className="frame frame--crop">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...landingPicture("/landing/themes/atelier-card", [800, 1200, 1440], "(max-width: 900px) 100vw, 640px")} alt={C.misk.alt[lang]} loading="lazy" decoding="async" width={1440} height={900} />
              </div>
            </div>
          </div>
          <div className="row">
            <RowText eyebrow={C.founders.eyebrow} title={C.founders.title} lead={C.founders.lead} side="r">
              <div className="actions">
                <a className="btn btn--ink" {...linkAttrs(C.founders.link.href)}>
                  {C.founders.link.label[lang]}
                </a>
              </div>
            </RowText>
            <div className="row__media sb-media" data-rv="l">
              <div className="frame frame--crop">
                <Pic name="mada-store-d" widths={[800, 1600]} webpOnly sizes="(max-width: 900px) 100vw, 640px" alt={C.founders.alt[lang]} width={1600} height={1100} />
              </div>
              <FloatPhone name="store-mada-m" alt={C.founders.phoneAlt[lang]} />
            </div>
          </div>
        </div>
      </section>
      <PageCta />
    </>
  );
}
