"use client";

import type { Lang } from "../content";
import { PaymentMethodIcon } from "../PaymentMethodIcon";
import { pictureProps } from "../picture";
import type { Payment } from "../safeOrder";
import { STORY } from "./storyContent";
import { money, wordsOn, type ShownStore } from "./useStory";

/* The visitor's store as the story shows it: a browser window under a market stall's awning («بسطة» is a stall) in the
   store's own colour. It is one picture drawn in `em`, so the same store is a big window beside the steps, a small one on a
   phone, and shrinks into a stall on the map (StoryJordan.tsx). Decorative: what it says is in the fields beside it. */

/** What the store shows, by the step beside it: only a name; what he sells; its address; his products (the dashboard's
    Products page stands in front of it then, Story.tsx); colour and words; the checkout */
export type StoreScene = 0 | 1 | 2 | 3 | 4 | 5;

const STRIPES = 9;

/** The awning: stripes in the store's colour and white, each with a round end */
export function Awning({ className = "" }: { className?: string }) {
  const w = 540 / STRIPES;
  return (
    <svg className={`ss-awn ${className}`} viewBox="0 0 540 62" aria-hidden="true" focusable="false">
      {Array.from({ length: STRIPES }, (_, i) => {
        /* the stripes fan out from a narrower top, as a stall's cloth does */
        const top = (x: number) => 24 + (x / 540) * 492;
        const x0 = i * w, x1 = x0 + w;
        return <path key={i} className={i % 2 ? "ss-awn__b" : "ss-awn__a"} d={`M${top(x0)} 0H${top(x1)}L${x1} 40A${w / 2} 20 0 0 1 ${x0} 40Z`} />;
      })}
    </svg>
  );
}

const Bag = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 7h12l1 13H5z" />
    <path d="M9 9V7a3 3 0 0 1 6 0v2" />
  </svg>
);
const Lock = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="5" y="11" width="14" height="9" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
);

/** A way to pay's own marks: CliQ, Visa and Apple Pay are the real logos (public/landing/logos); cash is our drawing.
    `one`: a single mark, as an order's card has */
export function PayMarks({ way, one = false }: { way: Payment; one?: boolean }) {
  if (way === "cash") return <PaymentMethodIcon method="cash" size={24} className="ss-marks__cash" />;
  const marks = way === "cliq" ? [["cliq-t", 67]] : [["visa-t", 92], ["applepay-t", 73]].slice(0, one ? 1 : 2);
  return (
    <span className="ss-marks" aria-hidden="true">
      {marks.map(([f, w]) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={f} src={`/landing/logos/${f}.png`} alt="" width={w as number} height={30} />
      ))}
    </span>
  );
}

export function StoryStore({ store, lang, scene, className = "" }: { store: ShownStore; lang: Lang; scene: StoreScene; className?: string }) {
  const t = STORY.store;
  const total = store.products.reduce((n, p) => n + p.price, 0);
  return (
    <div className={`ss ${className}`} data-scene={scene} aria-hidden="true" style={{ "--c": store.color, "--on": wordsOn(store.color) } as React.CSSProperties}>
      <Awning />
      <div className="ss-win">
        <div className="ss-bar" dir="ltr">
          <i />
          <i />
          <i />
          <span className="ss-url">
            <Lock />
            <span>
              bastah.co/<b>{store.slug}</b>
            </span>
          </span>
        </div>
        <div className="ss-page">
          <div className="ss-top">
            <span className={`ss-name${store.named ? "" : " is-blank"}`}>{store.name}</span>
            <span className="ss-bag">
              <Bag />
              <b>{scene >= 1 ? store.products.length : 0}</b>
            </span>
          </div>
          <div className="ss-cover">
            <p>{store.about}</p>
            <span>{t.shop[lang]}</span>
          </div>
          <div className="ss-shelf">
            {[0, 1, 2].map((i) => {
              const p = store.products[i];
              return (
                <div key={i} className="ss-slot">
                  <span className="ss-slot__empty">{t.empty[lang]}</span>
                  {p && (
                    <div key={p.id} className="ss-card" style={{ "--i": i } as React.CSSProperties}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img {...pictureProps(p.image, "190px")} alt="" style={{ objectPosition: p.focus }} />
                      <b>{p.name}</b>
                      <span>{p.price ? money(p.price, lang) : "–"}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="ss-pay">
            <div className="ss-pay__row">
              <span>{STORY.pay.total[lang]}</span>
              <b>{money(total, lang)}</b>
            </div>
            <div className="ss-pay__ways">
              {store.pays.length ? (
                store.pays.map((w, i) => (
                  <span key={w} className={i === 0 ? "is-on" : ""}>
                    <i />
                    {STORY.pay[w][lang]}
                    <PayMarks way={w} />
                  </span>
                ))
              ) : (
                <em>{STORY.pay.none[lang]}</em>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
