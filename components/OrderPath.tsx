"use client";

import { useEffect, useRef, useState } from "react";
import { BOARD_STAGES, agoText, boardCopy, ordersCopy } from "./ordersContent";
import "./orderPath.css";

/* An order's journey and its delivery, in the merchant's order panel (components/OrderBoard.tsx OrderPanel), from the
   owner's design of 23 Dec 2026. For an order that is delivered to the customer and is on one of the five stages; a
   pickup, cancelled or refunded order keeps the panel's plain list. */

const PICTURES: Record<(typeof BOARD_STAGES)[number], string> = {
  pending: "new",
  review: "review",
  processing: "preparing",
  shipping: "out-for-delivery",
  delivered: "delivered",
};
/* the objects arrive one after another, then the current one hops: over after this long */
const ENTRANCE_MS = 1_500;

export function OrderPath({ lang, at, created, method, address }: { lang: "en" | "ar"; /** its place in BOARD_STAGES */ at: number; created: number; method: React.ReactNode; address: string }) {
  const b = boardCopy[lang];
  const o = ordersCopy[lang];
  /* the entrance plays once, as the panel opens; a change of status then only moves the tile and the sizes */
  const [playing, setPlaying] = useState(true);
  const timer = useRef(0);
  useEffect(() => {
    timer.current = window.setTimeout(() => setPlaying(false), ENTRANCE_MS);
    return () => window.clearTimeout(timer.current);
  }, []);
  return (
    <section className={`op${playing ? " is-playing" : ""}${at === BOARD_STAGES.length - 1 ? " is-delivered" : ""}`} dir={lang === "ar" ? "rtl" : "ltr"}>
      <div className="op-head">
        <h3 className="op-title">{b.journey}</h3>
        <span className="op-time">{agoText(created, lang)}</span>
      </div>
      <ol className="op-steps">
        {BOARD_STAGES.map((s, i) => (
          <li key={s} className={`op-step ${i < at ? "is-done" : i === at ? "is-current" : "is-next"}`} aria-current={i === at ? "step" : undefined} style={{ "--i": i } as React.CSSProperties}>
            <img className="op-pic" src={`/brand/order-path/${PICTURES[s]}.webp`} width={480} height={400} alt="" />
            <span className="op-name">{o.statuses[s]}</span>
            {i < at && <span className="op-sr">{b.stepDone}</span>}
          </li>
        ))}
      </ol>
      {(method || address) && (
        <>
          <h3 className="op-title op-title-2">{b.delivery}</h3>
          <dl className="op-info">
            {address && <div><dt>{b.address}</dt><dd dir="auto">{address}</dd></div>}
            {method && <div><dt>{b.method}</dt><dd>{method}</dd></div>}
          </dl>
        </>
      )}
    </section>
  );
}
