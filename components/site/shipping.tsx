"use client";

import { useEffect, useMemo } from "react";
import { refreshPublicSettings, shipWords, usePublicSettings, useSettingsHeard } from "@/components/platformPublic";
import { Icon } from "@/components/Nav";
import { useSiteLang } from "@/components/useSiteContent";
import { PageCta, PageFaq, PageHero } from "./parts";
import { SHIPPING } from "./shippingContent";
import { ShipArt, ShotBrowser, SiteRows, TextRow } from "./solutionsAParts";
import { OrderTracking } from "@/components/LiveCards";
import "./solutions-a.css";

/* The Shipping page (/solutions/shipping, /en/solutions/shipping): the approved mock-up's sections, in its order: the
   top, the orders page in a browser frame, the ways to deliver and an order's statuses, the questions and the closing
   banner. Words in ./shippingContent.ts. Dukkan Ship's price and cities: Diwan's live values once loaded, else the mock-up's "to confirm". */

const TRUCK = (
  <Icon>
    <path d="M14 18V6H2v12h2" />
    <path d="M14 9h4l4 4v5h-2" />
    <circle cx="7" cy="18" r="2" />
    <circle cx="17" cy="18" r="2" />
    <path d="M9 18h6" />
  </Icon>
);
const PLUS = (
  <Icon>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </Icon>
);
const PIN = (
  <Icon>
    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
    <circle cx="12" cy="10" r="3" />
  </Icon>
);

export function ShippingPage() {
  const lang = useSiteLang();
  const p = SHIPPING;
  /* the same array while the language stays, so the card's drive isn't restarted by every draw */
  const steps = useMemo(() => p.order.steps.map((x) => x[lang]), [p.order.steps, lang]);
  /* Dukkan Ship's price and cities as staff set them in Diwan (platform setting "dukkan_ship"), once this page heard the
     server's answer; until then, or with none set, the mock-up's "to confirm" note (owner, 7 Dec: keep both) */
  const settings = usePublicSettings();
  /* any answer counts, a later one too (the settings are asked again when the tab comes back), so one failed request
     doesn't leave "to confirm" up for good */
  const live = useSettingsHeard();
  useEffect(() => {
    void refreshPublicSettings();
  }, []);
  const ship = live ? shipWords(settings, lang) : null;
  const price = ship?.price ? (ship.free ? ship.price : `${ship.price} ${p.methods.perOrder[lang]}`) : "";
  const faq = p.faq.map((x) => {
    if (!("pending" in x) || !price || !ship?.cities.length) return x;
    const now = p.livePrice[lang].replace("{price}", price).replace("{cities}", ship.cities.join(lang === "ar" ? "، " : ", "));
    return { q: x.q, a: { ...x.a, [lang]: `${x.a[lang]}: ${now}.` } };
  });
  return (
    <>
      <PageHero crumbs={[{ label: p.crumb }]} eyebrow={p.eyebrow} title={p.title} lead={p.lead}>
        <ShipArt />
      </PageHero>
      <ShotBrowser name="dash-orders" alt={p.shotAlt[lang]} />
      <SiteRows>
        <div className="row">
          <TextRow r={p.options} side="r" />
          <div className="row__media" data-rv="l">
            <div className="media-pad">
              <div className="ui" style={{ maxWidth: 440, marginInline: "auto" }}>
                <div className="ui__title">
                  <span>{p.methods.title[lang]}</span>
                </div>
                <div className="ui__row sa-ship">
                  <span className="ui__ok sa-ok--brand">{TRUCK}</span>
                  <b>{p.methods.ship[lang]}</b>
                  <span className="end">{price || p.methods.priceSoon[lang]}</span>
                </div>
                <div className="ui__row">
                  <span className="ui__ok">{PLUS}</span>
                  <b>{p.methods.own[lang]}</b>
                </div>
                <div className="ui__row">
                  <span className="ui__ok">{PIN}</span>
                  <b>{p.methods.pickup[lang]}</b>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="row row--flip">
          <TextRow r={p.tracking} side="l" />
          <div className="row__media" data-rv="r">
            <OrderTracking key={lang} lang={lang} title={p.order.title[lang]} courier={p.order.courier[lang]} order={p.order.number[lang]} arrives={p.order.arrives[lang]} steps={steps} />
          </div>
        </div>
      </SiteRows>
      <PageFaq items={faq} />
      <PageCta />
    </>
  );
}
