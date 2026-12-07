"use client";

import { useSiteLang } from "@/components/useSiteContent";
import { MARKETING as C, MARKETING_META } from "./marketingContent";
import { PageCta, PageFaq, PageHero } from "./parts";
import { BrowserShot, Pic, RowText } from "./solutionsB";
import { CouponsCard, HeroArt } from "./solutionsBLive";

/* /solutions/marketing (and its English twin): the abandoned carts page in a browser window, a row on coupons, free
   delivery and campaigns (with the coupons card), a row on abandoned carts and reports, the questions and the closing
   banner. Words: marketingContent.ts. */
export function MarketingPage() {
  const lang = useSiteLang();
  return (
    <>
      <PageHero crumbs={[{ label: MARKETING_META.title }]} eyebrow={C.hero.eyebrow} title={C.hero.title} lead={C.hero.lead} />
      <HeroArt kind="burst" />
      <BrowserShot url="dukkan.store/marketing">
        <Pic name={`abandoned-carts-${lang}`} widths={[800, 1600]} webpOnly sizes="(max-width: 1240px) 100vw, 1200px" alt={C.hero.alt[lang]} width={1600} height={1000} eager />
      </BrowserShot>
      <section className="sec sec--soft">
        <div className="wrap">
          <div className="row">
            <RowText eyebrow={C.offers.eyebrow} title={C.offers.title} points={C.offers.points} side="r" />
            <div className="row__media" data-rv="l">
              <div className="media-pad">
                <CouponsCard lang={lang} />
              </div>
            </div>
          </div>
          <div className="row row--flip">
            <RowText eyebrow={C.carts.eyebrow} title={C.carts.title} points={C.carts.points} side="l">
              <p className="sb-soon">
                <span className="sb-soon__tag">{C.carts.soon[lang]}</span>
                {C.carts.soonText[lang]}
              </p>
            </RowText>
            <div className="row__media" data-rv="r">
              <div className="frame frame--crop">
                <Pic name={`abandoned-carts-${lang}`} widths={[800, 1600]} webpOnly sizes="(max-width: 900px) 100vw, 640px" alt={C.carts.alt[lang]} width={1600} height={1000} />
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
