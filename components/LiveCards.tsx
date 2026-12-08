"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "./content";
import { Icon } from "./Nav";
import { DUKKAN_MARK_IN_64, DUKKAN_MARK_PATH } from "./DukkanMark";

/* The live cards of the landing page (components/Sections.tsx): the receipt printer of «فواتير بهويتك», the order
   tracking card of the delivery row and the phone that buys from a store in the buying row. Each plays when it comes into
   view and stops when it leaves; with less motion asked for, each shows its last frame and stays still. Their words are
   the demo store's own, in the page's language; styled by components/home.css. */

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/* the receipt only prints (slides out) where the browser can animate it and the visitor hasn't turned motion off;
   otherwise it is simply shown printed */
const still = () => reduced() || !("IntersectionObserver" in window) || typeof Element.prototype.animate !== "function";
const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/* ---------- the receipt printer ---------- */

/* EasyUI's PaymentReceiptPrinter (MIT licence, (c) 2026 Suraj Maurya, licenses/easyui-LICENSE.txt), as React here: the
   status card, the POS printer that shakes while its light blinks, the receipt sliding out of the slot, and the Replay
   Print / Copy Order buttons; its paper is dark when the page is. */
const RECEIPT = {
  ar: { st: "تم الطلب", sub: "صدرت الفاتورة", printing: "طباعة", ready: "جاهزة", idle: "بانتظار", printer: "طابعة متجرك", region: "طابعة الفواتير", merchant: "اسم متجرك", merchantSub: "فاتورة", no: "رقم الطلب:", date: "التاريخ:", dateV: "5 ديسمبر 2026 · 10:42 ص", pay: "الدفع:", payV: "عند الاستلام", item: "الصنف", price: "السعر", itemN: "طقم بلوزة وتنورة", itemD: "المقاس M", itemP: "20.00 د.أ", subT: "المجموع:", subV: "20.00 د.أ", del: "التوصيل:", delV: "مجاني", tot: "الإجمالي:", totV: "20.00 د.أ", msg: "شكرًا لطلبك!", replay: "إعادة الطباعة", copy: "نسخ رقم الطلب", copied: "تم النسخ" },
  en: { st: "Order placed", sub: "Receipt has been issued", printing: "Printing", ready: "Ready", idle: "Idle", printer: "Your store printer", region: "Payment Receipt Printer", merchant: "Your store", merchantSub: "Invoice", no: "ORDER NO:", date: "DATE:", dateV: "Dec 5, 2026 · 10:42 AM", pay: "PAYMENT:", payV: "Cash on delivery", item: "ITEM", price: "PRICE", itemN: "Top and skirt set", itemD: "Size M", itemP: "20.00 JOD", subT: "SUBTOTAL:", subV: "20.00 JOD", del: "DELIVERY:", delV: "Free", tot: "TOTAL:", totV: "20.00 JOD", msg: "Thank you for your order!", replay: "Replay Print", copy: "Copy Order", copied: "Copied" },
};
const BAR_W = [3, 1.5, 4, 2, 1, 3, 1.5, 5, 2, 1, 4, 2, 1.5, 3, 5, 1.5, 3, 2, 4, 1.5, 3, 1, 4, 2, 3, 1.5, 5, 2, 1, 4, 2, 1.5, 3, 2, 4, 1];
const BAR_X = [0, 5, 9, 15, 19, 22, 27, 31, 38, 42, 45, 51, 55, 58, 63, 70, 73, 78, 82, 88, 92, 97, 100, 106, 110, 115, 118, 125, 129, 132, 138, 142, 145, 150, 154, 159];
const zigzag = (down: boolean) =>
  Array.from({ length: 21 }, (_, i) => `${i * 5},${(i % 2 === 0) === down ? 10 : 0}`).join(" ");
const RpIcon = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
const COPY_ICON = <><rect x="8" y="8" width="14" height="14" rx="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></>;

/** `start`: "view" prints once the card comes into view (the features tile); "now" prints at once (the buying phone's
    thank-you screen) */
export function ReceiptPrinter({ lang, start = "view" }: { lang: Lang; start?: "view" | "now" }) {
  const t = RECEIPT[lang];
  const box = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const [state, setState] = useState<"idle" | "printing" | "done">("idle");
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  /* motion off or an old browser: printed from the start, no replay (set after load: the server can't know) */
  const [noMotion, setNoMotion] = useState(false);

  const hide = () => paper.current?.animate([{ transform: "translateY(-100%)", opacity: 0.4 }], { fill: "forwards" });
  const print = useCallback(() => {
    const p = paper.current;
    if (still()) {
      p?.getAnimations?.().forEach((a) => a.cancel());
      return setState("done");
    }
    if (!p) return;
    setState("printing");
    p.getAnimations().forEach((a) => a.cancel());
    p.animate([{ transform: "translateY(-100%)", opacity: 0.4 }, { transform: "translateY(0%)", opacity: 1 }], { duration: 6000, easing: "cubic-bezier(.16,1,.3,1)", fill: "both" });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("done"), 6000);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (still()) {
      setNoMotion(true);
      setState("done");
      setShown(true);
      return;
    }
    hide();
    let t0 = 0;
    if (start === "now") {
      setShown(true);
      t0 = window.setTimeout(print, 450);
      return () => {
        window.clearTimeout(t0);
        window.clearTimeout(timer.current);
      };
    }
    const io = new IntersectionObserver(
      (es) => {
        if (!es[0].isIntersecting) return;
        io.disconnect();
        setShown(true);
        t0 = window.setTimeout(print, 400);
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(t0);
      window.clearTimeout(timer.current);
    };
  }, [print, start]);

  useEffect(() => {
    if (!copied) return;
    const c = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(c);
  }, [copied]);

  const row = (k: string, v: React.ReactNode) => (
    <div>
      <span className="rp-dim">{k}</span>
      <span>{v}</span>
    </div>
  );
  return (
    <div ref={box} className={`rp${state === "printing" ? " is-printing" : ""}${state === "done" ? " is-done" : ""}${shown ? " is-in" : ""}`} role="region" aria-label={t.region}>
      <div className="rp-status" aria-live="polite">
        <div className="rp-status__l">
          <span className="rp-status__ok">
            <RpIcon><path d="M20 6 9 17l-5-5" /></RpIcon>
          </span>
          <span className="rp-status__t">
            <b>{t.st}</b>
            <small>{t.sub}</small>
          </span>
        </div>
        <div className="rp-status__r">
          <i className="rp-dot" />
          <span className="rp-state">{state === "printing" ? t.printing : state === "done" ? t.ready : t.idle}</span>
        </div>
      </div>
      <div className="rp-chassis">
        <div className="rp-body">
          <div className="rp-bevel" />
          <div className="rp-ctrl">
            <div className="rp-model">
              <span>
                <RpIcon><path d="M6 9V2h12v7" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></RpIcon>
              </span>
              <b>{t.printer}</b>
            </div>
            <div className="rp-led">
              <i />
              <span>{state === "printing" ? "FEED" : state === "done" ? "ONLINE" : "STANDBY"}</span>
            </div>
          </div>
          <div className="rp-slot">
            <i />
          </div>
        </div>
        <div className="rp-out">
          <div ref={paper} className="rp-paper">
            <div className="rp-cut rp-cut--top">
              <svg viewBox="0 0 100 10" preserveAspectRatio="none" fill="currentColor"><polygon points={zigzag(true)} /></svg>
            </div>
            <i className="rp-notch rp-notch--l" />
            <i className="rp-notch rp-notch--r" />
            <div className="rp-merchant">
              <span className="rp-logo">
                <RpIcon><path d="M3 9 4.5 4h15L21 9" /><path d="M4 9v11h16V9" /><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /><path d="M10 20v-5h4v5" /></RpIcon>
              </span>
              <b>{t.merchant}</b>
              <small>{t.merchantSub}</small>
            </div>
            <div className="rp-sec rp-meta">
              {row(t.no, <b dir="ltr">#1024</b>)}
              {row(t.date, t.dateV)}
              {row(
                t.pay,
                <span className="rp-pay">
                  <RpIcon><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></RpIcon>
                  {t.payV}
                </span>,
              )}
            </div>
            <div className="rp-sec rp-items">
              <div className="rp-th">
                <span>{t.item}</span>
                <span>{t.price}</span>
              </div>
              <div className="rp-it">
                <div>
                  <span>{t.itemN}</span>
                  <b>{t.itemP}</b>
                </div>
                <p>{t.itemD}</p>
              </div>
            </div>
            <div className="rp-sec rp-sum">
              {row(t.subT, t.subV)}
              {row(t.del, t.delV)}
              <div className="rp-total">
                <span>{t.tot}</span>
                <b>{t.totV}</b>
              </div>
            </div>
            <div className="rp-bar">
              <svg viewBox="0 0 160 40" preserveAspectRatio="none" fill="currentColor">
                {BAR_X.map((x, i) => (
                  <rect key={i} x={x} y="0" width={BAR_W[i]} height="40" />
                ))}
              </svg>
              <span dir="ltr">* 1024 *</span>
            </div>
            <div className="rp-msg">
              <p>{t.msg}</p>
              <small>AUTH #99824 · DUKKAN</small>
            </div>
            <div className="rp-cut rp-cut--bot">
              <svg viewBox="0 0 100 10" preserveAspectRatio="none" fill="currentColor"><polygon points={zigzag(false)} /></svg>
            </div>
          </div>
        </div>
      </div>
      <div className="rp-actions">
        {!noMotion && (
        <button
          type="button"
          className="rp-btn rp-replay"
          disabled={state === "printing"}
          onClick={() => {
            setState("idle");
            hide();
            window.setTimeout(print, 150);
          }}
        >
          <RpIcon><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></RpIcon>
          <span>{t.replay}</span>
        </button>
        )}
        <button
          type="button"
          className={`rp-btn rp-copy${copied ? " is-copied" : ""}`}
          onClick={() => {
            if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText("#1024").catch(() => {});
            setCopied(true);
          }}
        >
          <RpIcon>{copied ? <><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></> : COPY_ICON}</RpIcon>
          <span>{copied ? t.copied : t.copy}</span>
        </button>
      </div>
    </div>
  );
}

/* ---------- the order tracking card ---------- */

const CHECK = <Icon><path d="M20 6 9 17l-5-5" /></Icon>;
const MARK = <path d={DUKKAN_MARK_PATH} transform={DUKKAN_MARK_IN_64} fill="currentColor" stroke="none" fillRule="evenodd" />;
const PUFF = <path className="puff" d="M6 14a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 17.6 3 5 5 0 1 1 19 14Z" />;
const TIMES = { ar: ["10:24 ص", "11:02 ص", "1:15 م", "متوقّع قبل 6 م"], en: ["10:24 AM", "11:02 AM", "1:15 PM", "Expected by 6 PM"] };
const DELIVERED_AT = { ar: "4:40 م", en: "4:40 PM" };
/* the burst of dots at the house when the order arrives */
const BURST = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2;
  return { "--dx": `${(Math.cos(a) * 30).toFixed(1)}px`, "--dy": `${(Math.sin(a) * 30).toFixed(1)}px` } as React.CSSProperties;
});
type Step = "done" | "now" | "next";

/** «طلبك في الطريق»: the order number and an arrival chip, a little road from the store to the house with the truck on
    it, and the four steps with their times; a big faint truck carrying the store mark behind the card. The truck drives
    the road and stops at each point: the step it reached turns done with a pop, a bubble with its name rises over the
    road, and at the house the order is delivered (a burst, the chip says «تم التسليم»). It waits a little and drives
    again, only while it is on screen. */
export function OrderTracking({ lang, title, courier, order, arrives, steps }: { lang: Lang; title: string; courier: string; order: string; arrives: string; steps: string[] }) {
  const card = useRef<HTMLDivElement>(null);
  const road = useRef<HTMLSpanElement>(null);
  /* the page as the server sends it (and with less motion): the truck between "shipped" and "delivered" */
  const [states, setStates] = useState<Step[]>(["done", "done", "now", "next"]);
  const [popped, setPopped] = useState<number[]>([]);
  const [stops, setStops] = useState(0);
  const [pop, setPop] = useState<{ at: string; name: string; n: number } | null>(null);
  const [done, setDone] = useState(false);
  const [fade, setFade] = useState(false);
  const [going, setGoing] = useState(false);
  const [arrived, setArrived] = useState(0);
  const times = TIMES[lang];

  useEffect(() => {
    const r = road.current;
    const el = card.current;
    if (!r || !el || reduced()) return;
    let alive = true;
    let seen = false;
    let running = false;
    const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
    const to = (a: number, z: number, ms: number) =>
      new Promise<void>((res) => {
        setGoing(true);
        const t0 = performance.now();
        const f = (t: number) => {
          if (!alive) return res();
          const k = Math.min(1, (t - t0) / ms);
          r.style.setProperty("--p", (a + (z - a) * ease(k)).toFixed(4));
          if (k < 1) requestAnimationFrame(f);
          else {
            setGoing(false);
            res();
          }
        };
        requestAnimationFrame(f);
      });
    const reset = () => {
      r.style.setProperty("--p", "0");
      setPop(null);
      setDone(false);
      setStops(0);
      setPopped([]);
      setStates(["done", "now", "next", "next"]);
    };
    let n = 0;
    const mark = (i: number, at: string) => {
      setStates([0, 1, 2, 3].map((k) => (k < i ? "done" : k === i ? "now" : "next")));
      setPopped((p) => [...p, i - 1]);
      if (i - 1 < 2) setStops(i);
      setPop({ at, name: steps[i - 1], n: ++n });
    };
    const run = async () => {
      if (running) return;
      running = true;
      reset();
      await wait(700);
      if (!alive) return;
      await to(0, 1 / 3, 1900);
      mark(2, ".3333");
      await wait(1100);
      await to(1 / 3, 2 / 3, 1900);
      mark(3, ".6667");
      await wait(1100);
      await to(2 / 3, 1, 1900);
      if (!alive) return;
      mark(4, "1");
      setDone(true);
      setArrived((a) => a + 1);
      await wait(3600);
      setFade(true);
      await wait(450);
      if (!alive) return;
      reset();
      setFade(false);
      running = false;
      if (seen) run();
    };
    reset();
    if (!("IntersectionObserver" in window)) {
      run();
      return () => {
        alive = false;
      };
    }
    const io = new IntersectionObserver(
      (es) => {
        seen = es[0].isIntersecting;
        if (seen) run();
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [steps]);

  return (
    <div className="media-pad trk-pad">
      <svg className="trk-bg" viewBox="0 0 320 180" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="64" y="30" width="150" height="100" rx="12" />
        <path d="M214 62h44a8 8 0 0 1 6 3l26 31a8 8 0 0 1 2 5v21a8 8 0 0 1-8 8h-70z" />
        <path d="M228 76h26l17 21h-43z" />
        <circle cx="110" cy="140" r="20" />
        <circle cx="110" cy="140" r="7" />
        <circle cx="252" cy="140" r="20" />
        <circle cx="252" cy="140" r="7" />
        <path d="M36 164h276" strokeDasharray="2 10" />
        <g className="smoke" fill="currentColor" fillOpacity=".3">
          <g transform="translate(34 118) scale(1.7)">{PUFF}</g>
          <g transform="translate(20 108) scale(2.1)">{PUFF}</g>
          <g transform="translate(6 96) scale(2.5)">{PUFF}</g>
        </g>
        <g transform="translate(107 48) scale(1)">
          <rect x="0" y="0" width="64" height="64" rx="16" />
          <g strokeWidth="4.5">{MARK}</g>
        </g>
      </svg>
      <div ref={card} className={`ui trk${done ? " trk--done" : ""}${fade ? " trk--fade" : ""}`} style={{ maxWidth: 420, marginInline: "auto" }}>
        <div className="trk__head">
          <div>
            <b>{title}</b>
            <small>
              {order} · {courier}
            </small>
          </div>
          <span className="trk__eta">
            <i />
            {done ? steps[3] : arrives}
          </span>
        </div>
        <div className="trk__route" aria-hidden="true">
          <span className="trk__pin">
            {/* the mark alone, framed tight so it fills the pin as it fills the app icon (.trk__pin svg is 20px) */}
            <svg viewBox="-6 -3 52 52" fill="currentColor" aria-hidden><path fillRule="evenodd" d={DUKKAN_MARK_PATH} /></svg>
          </span>
          <span ref={road} className={`trk__road${going ? " go" : ""}`} style={{ "--p": ".6667" } as React.CSSProperties}>
            <span className="trk__fill" />
            <span className={`trk__stop${stops >= 1 ? " on" : ""}`} style={{ "--at": ".3333" } as React.CSSProperties} />
            <span className={`trk__stop${stops >= 2 ? " on" : ""}`} style={{ "--at": ".6667" } as React.CSSProperties} />
            <span className="trk__van">
              <span className="trk__trail">
                <i />
                <i />
                <i />
              </span>
              <svg className="trk__vanic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
                <path d="M15 18H9" />
                <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
                <circle cx="17" cy="18" r="2" />
                <circle cx="7" cy="18" r="2" />
              </svg>
            </span>
            {/* a new bubble for each stop, so its rise plays again */}
            <span key={pop?.n ?? 0} className={`trk__pop${pop ? " on" : ""}`} style={pop ? ({ "--at": pop.at } as React.CSSProperties) : undefined}>
              {pop && (
                <>
                  {CHECK}
                  <span>{pop.name}</span>
                </>
              )}
            </span>
          </span>
          <span key={arrived} className={`trk__pin trk__pin--end${arrived && done ? " on" : ""}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
              <path d="M3 10a2 2 0 0 1 .71-1.53l7-6a2 2 0 0 1 2.58 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            </svg>
            <span className="trk__burst">
              {BURST.map((st, i) => (
                <i key={i} style={st} />
              ))}
            </span>
          </span>
        </div>
        <ol className="trk__steps">
          {steps.map((name, i) => (
            <li key={i} className={`${states[i]}${popped.includes(i) ? " pop" : ""}`}>
              <span className="trk__dot">{states[i] === "done" ? CHECK : null}</span>
              <b>{name}</b>
              <time>{i === 3 && done ? DELIVERED_AT[lang] : times[i]}</time>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/* ---------- the buying phone ---------- */

/* where each press lands, in the 390 x 797 screen of the capture; the list page's height and where it stops */
type XY = [number, number];
const POINTS: Record<Lang, { pageH: number; stop: number; prod: XY; pic: XY; size: XY; add: XY; cart: XY; place: XY }> = {
  ar: { pageH: 1418, stop: 488, prod: [288, 380], pic: [195, 304], size: [240, 299], add: [195, 366], cart: [83, 30], place: [195, 730] },
  en: { pageH: 1418, stop: 488, prod: [103, 380], pic: [195, 304], size: [150, 299], add: [195, 366], cart: [307, 30], place: [195, 730] },
};
const BUY = {
  ar: {
    steps: ["اختر المنتج", "أضف إلى السلة", "افتح السلة", "أكّد الطلب"],
    side: [["eye", "زائر الآن في متجرك", "جاء من إنستغرام"], ["bag", "طقم بلوزة وتنورة", "المقاس M · 20 د.أ"], ["cart", "في السلة: منتج واحد", "المجموع 20 د.أ"], ["cash", "طلب بضغطة واحدة", "الدفع عند الاستلام"]],
    alert: { app: "دكان", now: "الآن", t: "طلب جديد #1024", d: "طقم بلوزة وتنورة · عند الاستلام", plus: "+20 د.أ" },
    wa: "وصلتك الفاتورة على واتساب",
  },
  en: {
    steps: ["Pick a product", "Add to cart", "Open the cart", "Place the order"],
    side: [["eye", "A visitor in your store", "Came from Instagram"], ["bag", "Top and skirt set", "Size M · 20 JOD"], ["cart", "In the cart: 1 item", "Total 20 JOD"], ["cash", "One tap to order", "Cash on delivery"]],
    alert: { app: "Dukkan", now: "now", t: "New order #1024", d: "Top and skirt set · cash on delivery", plus: "+20 JOD" },
    wa: "Your receipt is on WhatsApp",
  },
};
const SIDE_ICONS: Record<string, string> = {
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  bag: '<path d="M6 7h12l1 13H5z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
  cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L21 8H6"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
};
const SCREENS = ["list", "thumb", "prod", "prodM", "prod2", "s2d", "cart"];
/* a page that scrolls is one tall picture: the Women page (list), and the product page before (prod) and after (prod2)
   it is added */
const TALL: Record<string, number> = { list: 0, prod: 1217, prodM: 1217, prod2: 1217 };
const WA_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3.5 20.5l1.3-4A8.5 8.5 0 1 1 8 19.6z" />
    <path d="M9 8.6c0 3.4 2.9 6.3 6.4 6.4l1.1-1.6-2.2-1-1 .9a5 5 0 0 1-2.6-2.6l.9-1-1-2.2z" fill="currentColor" stroke="none" />
  </svg>
);

/** «أسعد عملاءك بتجربة شراء سهلة»: the phone buys from our real Mada store, step by step, when it comes into view. Every
    screen is a capture of the store at phone size (public/landing/products/flow). The finger swipes down the list, picks
    the top and skirt set, chooses a size and adds it (its picture flies along an arc into the cart, which dips to catch
    it), opens the cart and places the order: the screen dims and the receipt prints, and a line says it went to
    WhatsApp. Cards beside the phone tell each step from the store's side; the last is the owner's "new order" alert. It
    plays again as long as the phone is on screen. The screens are put in place by hand (they slide and fade over one
    another); the step, its dots and the thank-you are React's. */
export function BuyingPhone({ lang, alt }: { lang: Lang; alt: string }) {
  const pad = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const scr = useRef<HTMLDivElement>(null);
  const cam = useRef<HTMLDivElement>(null);
  const tap = useRef<HTMLSpanElement>(null);
  const sides = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState({ i: 0, n: 0 });
  const [allDone, setAllDone] = useState(false);
  const [thanks, setThanks] = useState<{ k: number; n: number } | null>(null);
  const [wa, setWa] = useState(false);
  const [still, setStill] = useState(false);
  const t = BUY[lang];
  const F = useCallback((k: string) => `/landing/products/flow/${k}-${lang}.jpg`, [lang]);

  /* the frame's inner edge, which the screen lines up to (--pp) */
  useEffect(() => {
    const ph = phone.current;
    if (!ph) return;
    const set = () => ph.style.setProperty("--pp", getComputedStyle(ph).paddingTop);
    set();
    window.addEventListener("resize", set);
    return () => window.removeEventListener("resize", set);
  }, []);

  /* the phone leans a little toward the mouse */
  useEffect(() => {
    const p = pad.current;
    const ph = phone.current;
    if (!p || !ph || reduced() || !window.matchMedia("(hover: hover)").matches) return;
    const move = (e: MouseEvent) => {
      const r = p.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      ph.style.setProperty("--rx", `${(-y * 7).toFixed(2)}deg`);
      ph.style.setProperty("--ry", `${(x * 9).toFixed(2)}deg`);
    };
    const leave = () => {
      ph.style.setProperty("--rx", "0deg");
      ph.style.setProperty("--ry", "0deg");
    };
    p.addEventListener("mousemove", move);
    p.addEventListener("mouseleave", leave);
    return () => {
      p.removeEventListener("mousemove", move);
      p.removeEventListener("mouseleave", leave);
    };
  }, []);

  useEffect(() => {
    const ph = phone.current, sc = scr.current, cm = cam.current, tp = tap.current, sd = sides.current;
    if (!ph || !sc || !cm || !tp || !sd) return;
    if (reduced()) {
      setStill(true);
      return;
    }
    const ar = lang === "ar";
    const P = POINTS[lang];
    let alive = true;
    let cur: HTMLElement | null = null;
    let longImg: HTMLImageElement | null = null;
    let listY = 0;
    let longH = 797;
    let running = false;
    let seen = false;
    let again = false;
    const pct = (xy: XY) => [`${(xy[0] / 390) * 100}%`, `${(xy[1] / 797) * 100}%`];
    const put = (el: HTMLElement, xy: XY) => {
      const q = pct(xy);
      el.style.left = q[0];
      el.style.top = q[1];
    };
    const img = (k: string) => {
      const n = new Image();
      n.src = F(k);
      n.alt = "";
      return n;
    };
    const side = (i: number) => {
      [...sd.children].forEach((c) => {
        if (!c.classList.contains("on")) return;
        c.classList.remove("on");
        c.classList.add("off");
        window.setTimeout(() => c.remove(), 500);
      });
      const d = t.side[i];
      if (!d) return;
      const c = document.createElement("div");
      c.className = `chip buy__side buy__side--${i % 2 ? "b" : "a"}`;
      const ic = document.createElement("span");
      ic.className = "chip__ic";
      ic.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SIDE_ICONS[d[0]]}</svg>`;
      const tx = document.createElement("span");
      tx.textContent = d[1];
      const sm = document.createElement("small");
      sm.textContent = d[2];
      tx.appendChild(sm);
      c.append(ic, tx);
      sd.appendChild(c);
      void c.offsetWidth;
      c.classList.add("on");
    };
    const go = (i: number) => {
      setStep((s) => ({ i, n: s.n + 1 }));
      side(i);
    };
    const alertNew = () => {
      const a = t.alert;
      const c = document.createElement("div");
      c.className = "buy__alert";
      const ic = document.createElement("span");
      ic.className = "buy__alic";
      const logo = new Image();
      logo.src = "/landing/dukkan-icon.svg";
      logo.alt = "";
      ic.appendChild(logo);
      const tx = document.createElement("span");
      tx.className = "buy__altx";
      const top = document.createElement("span");
      const b = document.createElement("b");
      b.textContent = a.app;
      const now = document.createElement("i");
      now.textContent = a.now;
      top.append(b, now);
      const strong = document.createElement("strong");
      strong.textContent = a.t;
      const sm = document.createElement("small");
      sm.textContent = a.d;
      tx.append(top, strong, sm);
      const plus = document.createElement("span");
      plus.className = "buy__plus";
      plus.textContent = a.plus;
      c.append(ic, tx, plus);
      sd.appendChild(c);
      void c.offsetWidth;
      c.classList.add("on");
    };
    const screen = (k: string, y = 0): HTMLElement => {
      if (!(k in TALL)) return img(k);
      const d = document.createElement("div");
      d.className = "buy__list";
      longImg = img(k);
      longImg.className = "buy__long";
      longH = TALL[k] || P.pageH;
      listY = y;
      if (listY) longImg.style.transform = `translateY(${(-listY / longH) * 100}%)`;
      d.appendChild(longImg);
      return d;
    };
    /* a new screen: fade, push (a page from the side), up / down (a scroll) or nudge (a short scroll) */
    const show = (k: string, kind?: string, y?: number): Promise<void> => {
      const n = screen(k, y);
      cm.insertBefore(n, tp);
      const o = cur;
      cur = n;
      if (!o) return Promise.resolve();
      const dir = ar ? -1 : 1;
      const E = "cubic-bezier(.65,0,.35,1)";
      let a: Animation;
      if (kind === "fade") a = n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease-out" });
      else if (kind === "nudge") a = n.animate([{ opacity: 0, transform: "translateY(7%)" }, { opacity: 1, transform: "none" }], { duration: 600, easing: E });
      else if (kind === "up" || kind === "down") {
        const d = kind === "up" ? 1 : -1;
        a = n.animate([{ transform: `translateY(${d * 100}%)` }, { transform: "none" }], { duration: 800, easing: E });
        o.animate([{ transform: "none" }, { transform: `translateY(${-d * 100}%)` }], { duration: 800, easing: E, fill: "forwards" });
      } else {
        a = n.animate([{ transform: `translateX(${dir * 100}%)`, boxShadow: "0 0 0 rgba(0,0,0,0)" }, { transform: "none", boxShadow: "0 0 40px rgba(0,0,0,.25)" }], { duration: 650, easing: E });
        o.animate([{ transform: "none", filter: "none" }, { transform: kind === "push" ? `translateX(${-dir * 28}%)` : "none", filter: "brightness(.62)" }], { duration: 650, easing: E, fill: "forwards" });
      }
      return a.finished.then(
        () => o.remove(),
        () => o.remove(),
      );
    };
    const press = (xy: XY) => {
      const on = tp.classList.contains("on");
      if (!on) tp.style.transition = "none";
      put(tp, xy);
      if (!on) {
        void tp.offsetWidth;
        tp.style.transition = "";
        tp.classList.add("on");
      }
      return wait(on ? 650 : 380)
        .then(() => {
          tp.classList.add("press");
          return wait(260);
        })
        .then(() => {
          tp.classList.remove("press");
          return wait(120);
        });
    };
    const lift = () => tp.classList.remove("on");
    /* a swipe on a long page: the finger drags from a to b while the page scrolls to y (page pixels) */
    const swipe = (a: XY, b: XY, y: number, ms: number) => {
      tp.style.transition = "none";
      put(tp, a);
      void tp.offsetWidth;
      tp.style.transition = "";
      tp.classList.add("on");
      return wait(320)
        .then(() => {
          tp.style.transition = `left ${ms * 0.55}ms ease-out, top ${ms * 0.55}ms ease-out, opacity .3s`;
          put(tp, b);
          const from = `translateY(${(-listY / longH) * 100}%)`;
          const to = `translateY(${(-y / longH) * 100}%)`;
          const over = `translateY(${(-(y + (y > listY ? 16 : -16)) / longH) * 100}%)`;
          listY = y;
          const an = longImg!.animate([{ transform: from }, { transform: over, offset: 0.8, easing: "ease-in-out" }, { transform: to }], { duration: ms, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" });
          window.setTimeout(lift, ms * 0.55);
          return an.finished.catch(() => {});
        })
        .then(() => {
          tp.style.transition = "";
        });
    };
    /* the page goes back to its top by itself, as a store does after adding */
    const quickUp = (ms: number) => {
      const from = `translateY(${(-listY / longH) * 100}%)`;
      listY = 0;
      return longImg!.animate([{ transform: from }, { transform: "translateY(0%)" }], { duration: ms, easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" }).finished.catch(() => {});
    };
    /* the added product's picture is thrown along an arc into the cart, shrinking and rounding as it flies */
    const fly = (a: XY, b: XY, ms: number) => {
      const f = img("thumb");
      f.className = "buy__fly";
      put(f, a);
      sc.appendChild(f);
      const W = sc.clientWidth, H = sc.clientHeight;
      const dx = ((b[0] - a[0]) / 390) * W, dy = ((b[1] - a[1]) / 797) * H, up = H * 0.22;
      const frames: Keyframe[] = [];
      for (let i = 0; i <= 18; i++) {
        const k = i / 18, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const x = dx * e, y = dy * e - up * 4 * e * (1 - e), s = 1 - 0.82 * e;
        frames.push({ transform: `translate(calc(-50% + ${x.toFixed(1)}px),calc(-50% + ${y.toFixed(1)}px)) scale(${s.toFixed(3)}) rotate(${(-14 * e).toFixed(1)}deg)`, borderRadius: `${(8 + 42 * e).toFixed(1)}%`, opacity: k > 0.94 ? 0 : 1 });
      }
      return f.animate(frames, { duration: ms, easing: "linear", fill: "forwards" }).finished.then(
        () => f.remove(),
        () => f.remove(),
      );
    };
    /* the cart catches it: a cut of the screen around the cart dips under the weight and springs back */
    const catchIt = (k: string, xy: XY) => {
      const c = document.createElement("span");
      const box = 50;
      c.className = "buy__catch";
      put(c, xy);
      c.style.width = `${(box / 390) * 100}%`;
      c.style.backgroundImage = `url(${F(k)})`;
      c.style.backgroundSize = `${(390 / box) * 100}% auto`;
      c.style.backgroundPosition = `${((xy[0] - box / 2) / (390 - box)) * 100}% ${((xy[1] - box / 2) / (797 - box)) * 100}%`;
      sc.appendChild(c);
      return c
        .animate(
          [
            { transform: "translate(-50%,-50%)" },
            { transform: "translate(-50%,-44%) scale(1.12,.82)", offset: 0.28 },
            { transform: "translate(-50%,-53%) scale(.94,1.08)", offset: 0.6 },
            { transform: "translate(-50%,-50%)" },
          ],
          { duration: 520, easing: "ease-out" },
        )
        .finished.then(
          () => c.remove(),
          () => c.remove(),
        );
    };
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(() => alive && fn(), ms));
    const play = async () => {
      if (running || !alive) return;
      running = true;
      sd.replaceChildren();
      setThanks(null);
      setWa(false);
      setAllDone(false);
      sc.querySelectorAll(".buy__fly,.buy__catch").forEach((n) => n.remove());
      [...cm.children].forEach((n) => n !== tp && n.remove());
      cur = null;
      await show("list");
      go(0);
      await wait(800);
      /* one flick down the page that settles on the chosen product */
      await swipe([195, 640], [195, 210], P.stop, 1900);
      await wait(350);
      await press(P.prod);
      lift();
      await show("prod", "push");
      await wait(550);
      if (!alive) return;
      /* the product page scrolls down to its add button; the size first (M), then the button */
      go(1);
      await swipe([195, 620], [195, 330], 420, 1300);
      await wait(300);
      await press(P.size);
      await show("prodM", "fade", 420);
      await wait(250);
      await press(P.add);
      lift();
      await show("prod2", "fade", 420);
      await wait(150);
      if (!alive) return;
      /* right away the picture flies into the cart while the page glides back up, and the cart catches it */
      go(2);
      quickUp(650);
      await fly(P.pic, P.cart, 640);
      catchIt("s2d", P.cart);
      await wait(300);
      /* the cart opens: the item and its total, and one button. Pressed, the order is in */
      await press(P.cart);
      lift();
      go(3);
      await show("cart", "push");
      await wait(1300);
      await press(P.place);
      lift();
      await wait(300);
      if (!alive) return;
      setThanks({ k: sc.clientWidth / 390, n: Date.now() });
      later(() => setWa(true), 6700);
      side(99);
      later(alertNew, 1500);
      setAllDone(true);
      await wait(8600);
      running = false;
      /* then it plays again from the start, as long as the phone is on screen */
      if (seen) play();
      else again = true;
    };
    /* the first screen, before it plays */
    cur = screen("list");
    cm.insertBefore(cur, tp);
    go(0);
    let loaded: Promise<unknown> | null = null;
    const load = () => (loaded ??= Promise.all(SCREENS.map((k) => img(k).decode().catch(() => {}))));
    if (!("IntersectionObserver" in window)) return;
    const watch = new IntersectionObserver(
      (es) => {
        seen = es[0].isIntersecting;
        if (seen && again) {
          again = false;
          play();
        }
      },
      { threshold: 0.2 },
    );
    const early = new IntersectionObserver(
      (es) => {
        if (!es[0].isIntersecting) return;
        early.disconnect();
        load();
      },
      { rootMargin: "600px 0px" },
    );
    const start = new IntersectionObserver(
      (es) => {
        if (!es[0].isIntersecting) return;
        start.disconnect();
        load().then(() => later(play, 300));
      },
      { threshold: 0.45 },
    );
    watch.observe(ph);
    early.observe(ph);
    start.observe(ph);
    return () => {
      alive = false;
      watch.disconnect();
      early.disconnect();
      start.disconnect();
      timers.forEach((x) => window.clearTimeout(x));
      cm.querySelectorAll(":scope > :not(.buy__tap)").forEach((n) => n.remove());
      sc.querySelectorAll(".buy__fly,.buy__catch").forEach((n) => n.remove());
      sd.replaceChildren();
    };
  }, [lang, F, t]);

  return (
    <div ref={pad} className="media-pad arch">
      <div ref={phone} className="phone buy" data-buy={lang}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={still ? F("cart") : F("c1")} alt={alt} loading="lazy" decoding="async" width={520} height={1063} />
        {!still && (
          <div ref={scr} className="buy__scr" aria-hidden="true">
            <div ref={cam} className="buy__cam">
              <span ref={tap} className="buy__tap" />
            </div>
            {thanks && (
              <div key={thanks.n} className={`buy__dim buy__dim--rp${wa ? " wa" : ""}`}>
                <div className="buy__rpw" style={{ "--k": thanks.k.toFixed(4) } as React.CSSProperties}>
                  <ReceiptPrinter lang={lang} start="now" />
                </div>
                <span className="buy__wa">
                  {WA_ICON}
                  {t.wa}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
      <div ref={sides} className="buy__sides" aria-hidden="true" />
      {!still && (
        <>
          <div key={step.n} className="buy__cap swap" aria-hidden="true">
            <b className="buy__n">{step.i + 1}</b>
            <span>{t.steps[step.i]}</span>
          </div>
          <div className="buy__dots" aria-hidden="true">
            {t.steps.map((_, k) => (
              <i key={k} className={allDone || k < step.i ? "done" : k === step.i ? "on" : ""} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
