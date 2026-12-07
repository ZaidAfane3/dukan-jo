"use client";

import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageFaq, PageHero } from "./parts";
import { BrowserShot, RowLink, RowText } from "./solutionsB";
import { DesignerDemo, HeroArt } from "./solutionsBLive";
import { STORE_DESIGN as C, STORE_DESIGN_META } from "./storeDesignContent";

/* /solutions/store-design (and its English twin): the store designer at work in a browser window, a row on what it changes
   and a row on starting from a theme, the questions and the closing banner. Words: storeDesignContent.ts. */
export function StoreDesignPage() {
  const lang = useSiteLang();
  return (
    <>
      <PageHero crumbs={[{ label: STORE_DESIGN_META.title }]} eyebrow={C.hero.eyebrow} title={C.hero.title} lead={C.hero.lead} />
      <HeroArt kind="draw" />
      <BrowserShot url="dukkan.store/design">
        <DesignerDemo key={lang} lang={lang} label={C.hero.alt[lang]} />
      </BrowserShot>
      <section className="sec sec--soft">
        <div className="wrap">
          <div className="row">
            <RowText eyebrow={C.designer.eyebrow} title={C.designer.title} points={C.designer.points} side="r" />
            <div className="row__media" data-rv="l">
              <div className="frame frame--crop">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/landing/themes/lamma-store-${lang}.jpg`} alt={C.designer.alt[lang]} loading="lazy" decoding="async" width={2360} height={1622} />
              </div>
            </div>
          </div>
          <div className="row row--flip">
            <RowText eyebrow={C.themes.eyebrow} title={C.themes.title} points={C.themes.points} side="l">
              <RowLink link={C.themes.link} />
            </RowText>
            <div className="row__media" data-rv="r">
              <div className="frame frame--crop">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/landing/themes/atelier-card.jpg" alt={C.themes.alt[lang]} loading="lazy" decoding="async" width={1440} height={900} />
              </div>
            </div>
          </div>
        </div>
      </section>
      <PageFaq items={C.faq} />
      <PageCta />
    </>
  );
}
