"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "./content";
import { BASTAH_B, BASTAH_B_IN_ICON } from "./bastahLogoArt";
import "./orderTracking.css";
import { pageLocal } from "./pageStorage";

/* The live cards of the landing page (components/Sections.tsx): the receipt printer of «فواتير بهويتك», the order
   tracking card of the delivery row and the phone that buys from a store in the buying row. Each plays when it comes into
   view and stops when it leaves; with less motion asked for, each shows its last frame and stays still. Their words are
   the demo store's own, in the page's language; styled by components/home.css (the tracking card by
   components/orderTracking.css). */

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/* the receipt only prints (slides out) where the browser can animate it and the visitor hasn't turned motion off;
   otherwise it is simply shown printed */
const still = () => reduced() || !("IntersectionObserver" in window) || typeof Element.prototype.animate !== "function";
const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

/* ---------- the receipt printer ---------- */

/* EasyUI's PaymentReceiptPrinter (MIT licence, (c) 2026 Suraj Maurya, licenses/easyui-LICENSE.txt), as React here: the
   status card, the POS printer that shakes while its light blinks and the receipt sliding out of the slot; its paper is
   dark when the page is. EasyUI's Replay Print / Copy Order buttons are left out: this is a demo, nothing to copy. */
const RECEIPT = {
  ar: { st: "تم الطلب", sub: "صدرت الفاتورة", printing: "طباعة", ready: "جاهزة", idle: "بانتظار", printer: "طابعة متجرك", region: "طابعة الفواتير", merchant: "اسم متجرك", merchantSub: "فاتورة", no: "رقم الطلب:", date: "التاريخ:", dateV: "5 ديسمبر 2026 · 10:42 ص", pay: "الدفع:", payV: "عند الاستلام", item: "الصنف", price: "السعر", itemN: "طقم بلوزة وتنورة", itemD: "المقاس M", itemP: "20.00 د.أ", subT: "المجموع:", subV: "20.00 د.أ", del: "التوصيل:", delV: "مجاني", tot: "الإجمالي:", totV: "20.00 د.أ", msg: "شكرًا لطلبك!" },
  en: { st: "Order placed", sub: "Receipt has been issued", printing: "Printing", ready: "Ready", idle: "Idle", printer: "Your store printer", region: "Payment Receipt Printer", merchant: "Your store", merchantSub: "Invoice", no: "ORDER NO:", date: "DATE:", dateV: "Dec 5, 2026 · 10:42 AM", pay: "PAYMENT:", payV: "Cash on delivery", item: "ITEM", price: "PRICE", itemN: "Top and skirt set", itemD: "Size M", itemP: "20.00 JOD", subT: "SUBTOTAL:", subV: "20.00 JOD", del: "DELIVERY:", delV: "Free", tot: "TOTAL:", totV: "20.00 JOD", msg: "Thank you for your order!" },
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

/** `start`: "view" prints once the card comes into view (the features tile); "now" prints at once (the buying phone's
    thank-you screen) */
export function ReceiptPrinter({ lang, start = "view" }: { lang: Lang; start?: "view" | "now" }) {
  const t = RECEIPT[lang];
  const box = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const [state, setState] = useState<"idle" | "printing" | "done">("idle");
  const [shown, setShown] = useState(false);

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
              <small>AUTH #99824 · BASTAH</small>
            </div>
            <div className="rp-cut rp-cut--bot">
              <svg viewBox="0 0 100 10" preserveAspectRatio="none" fill="currentColor"><polygon points={zigzag(false)} /></svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- the order tracking card ---------- */

/* Bastah's B, filled, placed in the 64 square as in the 512 app icon (public/brand/bastah-app-icon-lavender.svg; 64 = 512 ÷ 8) */
const MARK = (
  <g transform="scale(0.125)">
    <path d={BASTAH_B} transform={BASTAH_B_IN_ICON} fill="currentColor" stroke="none" fillRule="evenodd" />
  </g>
);
const PUFF = <path className="puff" d="M6 14a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 17.6 3 5 5 0 1 1 19 14Z" />;
const TIMES = { ar: ["10:24 ص", "11:02 ص", "1:15 م", "متوقّع قبل 6 م"], en: ["10:24 AM", "11:02 AM", "1:15 PM", "Expected by 6 PM"] };
const DELIVERED_AT = { ar: "4:40 م", en: "4:40 PM" };

/* The road's artwork and the step icons, from the owner's spec "Bastah · order tracking card" (16 Dec 2026), exactly as
   drawn: the colours are owner-final artwork, written as hex on purpose (orderTracking.css says which brand colour each is). */
const STALL = (
  <svg viewBox="45 14 150 140" aria-hidden="true" focusable="false">
    <g><rect x="70" y="44" width="5" height="52" fill="#1F0433" /><rect x="165" y="44" width="5" height="52" fill="#1F0433" /><rect x="66" y="106" width="108" height="45" fill="#AE72FF" /><rect x="58" y="96" width="124" height="12" rx="4" fill="#6D33D6" /></g>
    <g><rect x="92" y="119" width="56" height="20" rx="10" fill="#FFFFFF" /><circle cx="104" cy="129" r="5" fill="#6D33D6" /><rect x="114" y="126.5" width="26" height="5" rx="2.5" fill="#1F0433" /></g>
    <g><rect x="108" y="76" width="22" height="20" rx="3" fill="#9EEC98" /><rect x="117" y="76" width="4" height="20" fill="#1F0433" /></g>
    <g><circle cx="146" cy="86" r="10" fill="#6D33D6" /></g>
    <g><path d="M64 18H80L70 44H50Z" fill="#6D33D6" /><path d="M50 43.5H70A10 8 0 0 1 50 43.5Z" fill="#6D33D6" /></g>
    <g><path d="M80 18H96L90 44H70Z" fill="#AE72FF" /><path d="M70 43.5H90A10 8 0 0 1 70 43.5Z" fill="#AE72FF" /></g>
    <g><path d="M96 18H112L110 44H90Z" fill="#6D33D6" /><path d="M90 43.5H110A10 8 0 0 1 90 43.5Z" fill="#6D33D6" /></g>
    <g><path d="M112 18H128L130 44H110Z" fill="#AE72FF" /><path d="M110 43.5H130A10 8 0 0 1 110 43.5Z" fill="#AE72FF" /></g>
    <g><path d="M128 18H144L150 44H130Z" fill="#6D33D6" /><path d="M130 43.5H150A10 8 0 0 1 130 43.5Z" fill="#6D33D6" /></g>
    <g><path d="M144 18H160L170 44H150Z" fill="#AE72FF" /><path d="M150 43.5H170A10 8 0 0 1 150 43.5Z" fill="#AE72FF" /></g>
    <g><path d="M160 18H176L190 44H170Z" fill="#6D33D6" /><path d="M170 43.5H190A10 8 0 0 1 170 43.5Z" fill="#6D33D6" /></g>
  </svg>
);
const HOUSE = (
  <svg viewBox="0 0 60 60" aria-hidden="true" focusable="false">
    <rect x="10" y="26" width="40" height="34" fill="#AE72FF" />
    <path d="M2 30L30 5L58 30H50L30 12L10 30Z" fill="#6D33D6" />
    <path d="M10 30L30 12L50 30Z" fill="#AE72FF" />
    <rect x="24" y="38" width="12" height="22" rx="2" fill="#1F0433" />
    <rect x="40" y="10" width="6" height="12" fill="#6D33D6" />
  </svg>
);
const DONE_BADGE = (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="12" fill="#9EEC98" />
    <path d="M17.500 8.500 10.500 15.500 7 12" fill="none" stroke="#1F0433" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const WHEEL = (cx: number) => (
  <g className="bt-wheel">
    <circle cx={cx} cy="145" r="6" fill="#1F0433" />
    <circle cx={cx} cy="145" r="2" fill="#FFFFFF" />
    <rect x={cx - 0.8} y="139.700" width="1.6" height="3" rx="0.8" fill="#FFFFFF" />
  </g>
);
const SCOOTER = (
  <svg viewBox="3 104 58 50" aria-hidden="true" focusable="false">
    <g className="bt-box"><rect x="34" y="109" width="22" height="19" rx="3" fill="#AE72FF" /><rect x="43" y="109" width="4" height="19" fill="#6D33D6" /></g>
    <path d="M12 145L19 121M14 121.5L24 119" fill="none" stroke="#1F0433" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M19.5 125L23 140H40" fill="none" stroke="#6D33D6" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M30 133H43V141H30Z" fill="#6D33D6" />
    <rect x="27" y="128.5" width="17" height="5" rx="2.5" fill="#1F0433" />
    {WHEEL(12)}
    {WHEEL(42)}
  </svg>
);
/* one icon per step: the confirmed order, the box, the truck (it faces the house: .bt-dir), the house */
const STEP_ICONS = [
  <svg key="0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><rect x="8" y="2" width="8" height="4" rx="1" ry="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="m9 14 2 2 4-4" /></svg>,
  <svg key="1" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" /><path d="M12 22V12" /><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7" /><path d="m7.5 4.27 9 5.15" /></svg>,
  <svg key="2" className="bt-dir" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18H9" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" /></svg>,
  <svg key="3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" /><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>,
];

/* The road's logic, from the spec as written (its btClear / btSet / btGo), on the road's own classes: the road keeps its
   timers in a WeakMap instead of an expando property. BT_RIDE must match --bt-dur in orderTracking.css. */
const BT_P = [0, 0, 0.55, 1]; // the scooter's place when the latest step is 1, 2, 3, 4
const BT_ENTER = 700, BT_LOAD = 700, BT_RIDE = 2400; // the ride is slower (owner, 16 Dec 2026; was 1500)
const btTimers = new WeakMap<HTMLElement, number[]>();
function btClear(road: HTMLElement) {
  (btTimers.get(road) ?? []).forEach((t) => window.clearTimeout(t));
  btTimers.set(road, []);
  road.classList.remove("is-entering", "is-loading", "is-moving", "is-arriving");
}
/** shows a step with no animation; step 0 to 3, or -1 for "nothing yet" (the scooter hidden) */
function btSet(road: HTMLElement, step: number) {
  btClear(road);
  road.classList.add("is-instant");
  road.classList.toggle("has-scooter", step >= 0);
  road.classList.toggle("has-box", step >= 1);
  road.classList.toggle("is-delivered", step === 3);
  road.style.setProperty("--bt-p", String(BT_P[Math.max(step, 0)]));
  void road.offsetWidth; // apply the place before the transitions come back
  road.classList.remove("is-instant");
}
/** plays what happened between two steps; from is -1 when this visitor has never seen the order */
function btGo(road: HTMLElement, from: number, to: number) {
  if (reduced() || to <= from) return btSet(road, to);
  btSet(road, from);
  let at = 0;
  const later = (ms: number, fn: () => void) => btTimers.get(road)!.push(window.setTimeout(fn, ms));
  if (from < 0) {
    // step 1: the scooter pulls out from behind the stall
    later(at, () => road.classList.add("has-scooter", "is-entering"));
    at += BT_ENTER;
    later(at, () => road.classList.remove("is-entering"));
  }
  if (from < 1 && to >= 1) {
    // step 2: the parcel drops onto the scooter
    later(at, () => road.classList.add("has-box", "is-loading"));
    at += BT_LOAD;
    later(at, () => road.classList.remove("is-loading"));
  }
  if (BT_P[to] > BT_P[Math.max(from, 0)]) {
    // steps 3 and 4: the ride
    later(at, () => {
      road.style.setProperty("--bt-p", String(BT_P[to]));
      road.classList.add("is-moving");
      if (to === 3) road.classList.add("is-delivered", "is-arriving");
    });
    later(at + BT_RIDE, () => road.classList.remove("is-moving"));
    later(at + BT_RIDE + 600, () => road.classList.remove("is-arriving"));
  }
}

/* how long the demo order stays at each step before it moves on: the step's own animation, then a moment to see it */
/* slower (owner, 16 Dec 2026: each step held about a second longer than before) */
const HOLD = [BT_ENTER + 2000, BT_LOAD + 2000, BT_RIDE + 2200];
/* once delivered the story plays one more time from the start (owner, 16 Dec 2026), after this pause */
const REPLAY_AFTER = 3200;
/* the last step this visitor saw of the sample order, per order number, kept in this browser only */
const seenKey = (order: string) => `bastah-track-seen-${order.replace(/\D/g, "") || order}`;
const readSeen = (order: string) => {
  try {
    const n = Number(pageLocal.getItem(seenKey(order)));
    return pageLocal.getItem(seenKey(order)) !== null && n >= 0 && n <= 3 ? n : -1;
  } catch {
    return -1;
  }
};
const writeSeen = (order: string, step: number) => {
  try {
    pageLocal.setItem(seenKey(order), String(step));
  } catch {}
};

/** «طلبك في الطريق»: the order number and courier, the arrival time, a road from the market stall to the house with a
    scooter on it, and the four steps with one icon each (orderTracking.css). The sample order moves on one step at a time
    while the card is on screen, and the road plays what each new step brings: the scooter pulls out from behind the
    stall, the parcel drops onto it, it rides off, and at the house a green tick pops up. The step this visitor last saw
    is remembered, so a later visit starts there and only what is new plays; the first time it reaches delivered the whole story plays once more (REPLAY_AFTER), then nothing moves again. As the
    server sends it (and with less motion asked for) the order is on the road: shipped. */
export function OrderTracking({ lang, title, courier, order, arrives, steps }: { lang: Lang; title: string; courier: string; order: string; arrives: string; steps: string[] }) {
  const card = useRef<HTMLElement>(null);
  const road = useRef<HTMLDivElement>(null);
  /* the latest step reached, 0 to 3 */
  const [current, setCurrent] = useState(2);
  const times = TIMES[lang];
  const delivered = current === 3;

  useEffect(() => {
    const r = road.current;
    const el = card.current;
    if (!r || !el || reduced()) return;
    let seen = false;
    let timer = 0;
    let at = readSeen(order);
    /* the story repeats once when this visit plays it through to delivered */
    let replayed = at >= 3;
    btSet(r, at);
    setCurrent(Math.max(at, 0));
    /* the next step, while the card is on screen */
    const next = () => {
      timer = 0;
      if (!seen || at >= 3) return;
      const from = at;
      at += 1;
      btGo(r, from, at);
      setCurrent(at);
      writeSeen(order, at);
      if (at < 3) timer = window.setTimeout(next, HOLD[at]);
      else if (!replayed) {
        replayed = true;
        timer = window.setTimeout(() => {
          /* back to before the first step (scooter behind the stall), then the same story once more */
          at = -1;
          btSet(r, -1);
          setCurrent(0);
          timer = window.setTimeout(next, 900);
        }, REPLAY_AFTER);
      }
    };
    const start = () => {
      if (!timer) next();
    };
    if (!("IntersectionObserver" in window)) {
      seen = true;
      start();
      return () => {
        window.clearTimeout(timer);
        btClear(r);
      };
    }
    const io = new IntersectionObserver(
      (es) => {
        seen = es[0].isIntersecting;
        if (seen) start();
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
      btClear(r);
    };
  }, [order]);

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
          {/* in Arabic the whole truck is mirrored (home.css), so the B there is drawn mirrored to come out the right way round (owner, 16 Dec 2026) */}
          <g className="mark-ltr">{MARK}</g>
          <g className="mark-rtl" transform="translate(64 0) scale(-1 1)">{MARK}</g>
        </g>
      </svg>
      <article ref={card} className="bt-card" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
        <header className="bt-head">
          <div>
            <h3 className="bt-title">{title}</h3>
            <p className="bt-sub">
              {order} · {courier}
            </p>
          </div>
          <p className="bt-eta">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            <span>{delivered ? steps[3] : arrives}</span>
          </p>
        </header>
        {/* its classes and --bt-p belong to btSet / btGo once the page runs; React only gives the first (shipped) state */}
        <div ref={road} className="bt-road has-scooter has-box" style={{ "--bt-p": 0.55 } as React.CSSProperties} aria-hidden="true">
          <span className="bt-road-line" />
          <span className="bt-road-done" />
          <span className="bt-stall">{STALL}</span>
          <span className="bt-house">{HOUSE}</span>
          <span className="bt-done-badge">{DONE_BADGE}</span>
          <span className="bt-scooter">
            <span className="bt-flip">
              <span className="bt-speed">
                <i />
                <i />
                <i />
              </span>
              <span className="bt-scooter-body">{SCOOTER}</span>
            </span>
          </span>
        </div>
        <ol className="bt-steps">
          {steps.map((name, i) => (
            <li key={i} className={`bt-step${i < current ? " is-done" : i === current ? " is-current" : ""}`} aria-current={i === current ? "step" : undefined}>
              <span className="bt-mark">{STEP_ICONS[i]}</span>
              <span className="bt-name">{name}</span>
              <span className="bt-time">{i === 3 && delivered ? DELIVERED_AT[lang] : times[i]}</span>
            </li>
          ))}
        </ol>
      </article>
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
    alert: { app: "بسطة", now: "الآن", t: "طلب جديد #1024", d: "طقم بلوزة وتنورة · عند الاستلام", plus: "+20 د.أ" },
    wa: "وصلتك الفاتورة على واتساب",
  },
  en: {
    steps: ["Pick a product", "Add to cart", "Open the cart", "Place the order"],
    side: [["eye", "A visitor in your store", "Came from Instagram"], ["bag", "Top and skirt set", "Size M · 20 JOD"], ["cart", "In the cart: 1 item", "Total 20 JOD"], ["cash", "One tap to order", "Cash on delivery"]],
    alert: { app: "Bastah", now: "now", t: "New order #1024", d: "Top and skirt set · cash on delivery", plus: "+20 JOD" },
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
      logo.src = "/brand/bastah-app-icon-lavender.svg";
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
