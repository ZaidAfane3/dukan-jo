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
    <path d="M14 18L14 7C14 5.34315 12.6569 4 11 4L2 4M2 8L8 8M2 12L5 12M2 16L2 17C2 17.5523 2.44772 18 3 18L4 18M10 18L14 18M20 18L21 18C21.5523 18 22 17.5523 22 17L22 13C22 12.4696 21.7893 11.9609 21.4142 11.5858L18.4142 8.58579C18.0391 8.21071 17.5304 8 17 8L14 8M9 18C9 19.1046 8.1046 20 7 20C5.8954 20 5 19.1046 5 18C5 16.8954 5.8954 16 7 16C8.1046 16 9 16.8954 9 18ZM19 18C19 19.1046 18.1046 20 17 20C15.8954 20 15 19.1046 15 18C15 16.8954 15.8954 16 17 16C18.1046 16 19 16.8954 19 18Z" fill="none" />
  </Icon>
);
const PLUS = (
  <Icon>
    <path d="M5 12H19M11.995 19.005V5.005" />
  </Icon>
);
const PIN = (
  <Icon>
    <path d="M17.962848 15.333333L12 22L6.037152 15.333333C4.725272 13.866607 4 11.96782 4 10C4 5.581722 7.581722 2 12 2C16.418278 2 20 5.581722 20 10C20 11.96782 19.274728 13.866607 17.962848 15.333333ZM15 10C15 11.6569 13.6569 13 12 13C10.3431 13 9 11.6569 9 10C9 8.3431 10.3431 7 12 7C13.6569 7 15 8.3431 15 10Z" />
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
