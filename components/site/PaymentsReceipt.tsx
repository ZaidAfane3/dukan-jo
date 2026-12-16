"use client";

import { useEffect, useId, useRef } from "react";
import "./paymentsReceipt.css";

/* The Payments page's «مدفوعات بسطة» card picture (owner's spec and demo, 16 Dec 2026): a receipt printing out of a
   slot, with the four ways' lines, the week's total under a dashed rule and «بانتظار التأكيد» stamped on the cash line.
   The art and its CSS are the owner's final art, copied exactly (./paymentsReceipt.css); the hex colours are a fixed
   drawing, kept on purpose. One change, asked by the owner (16 Dec 2026, "use our logos"): the drawings carry the real
   marks the app uses elsewhere (public/landing/logos, as on the sign-up panel's payments slide, SignupPanel.tsx Pay)
   instead of the spec's generic ones: the card shows Visa (white, on the card under its stripe beside the chip), the
   phone's screen shows Apple Pay (white, in place of the green dot), the CliQ disc shows CliQ's logo (in place of the
   lightning bolt), and cash on delivery keeps the spec's banknote. Each logo is an SVG <image> inside its object, so it
   scales and moves with it. The picture is laid out left to right in both languages; only the printed words follow the
   page's language. The entrance plays once, the first time the picture is mostly on screen (rcWatch). */

type Kind = "visa" | "ap" | "cliq" | "cod";

/* the real logos, placed inside each drawing (the owner asked for them instead of the generic drawings, 16 Dec 2026) */
const WHITE = { filter: "brightness(0) invert(1)" };
const CARD = (
  <>
    <rect x="-24" y="-15" width="48" height="30" rx="5" fill="#6D33D6"></rect>
    <rect x="-24" y="-8" width="48" height="6" fill="#FFFFFF" fillOpacity="0.85"></rect>
    <rect x="-18" y="3" width="12" height="6" rx="2" fill="#D9C2FF"></rect>
    <image href="/landing/logos/visa-t.png" x="2" y="2.9" width="19" height="6.2" style={WHITE} />
  </>
);
const PHONE = (
  <>
    <rect x="-13" y="-23" width="26" height="46" rx="6" fill="#1F0433"></rect>
    <rect x="-10.5" y="-20.5" width="21" height="41" rx="4" fill="#3C1C54"></rect>
    <image href="/landing/logos/applepay-t.png" x="-8" y="-2.3" width="16" height="6.6" style={WHITE} />
    <rect x="-4" y="-18" width="8" height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity="0.5"></rect>
  </>
);
const ICON: Record<Kind, React.ReactNode> = {
  visa: CARD,
  ap: PHONE,
  cliq: (
    <>
      {/* the logo alone, no purple disc behind it (owner, 16 Dec 2026) */}
      <image href="/landing/logos/cliq-t.png" x="-20" y="-8.9" width="40" height="17.9" />
    </>
  ),
  cod: (
    <>
      <rect x="-25" y="-14" width="50" height="28" rx="4" fill="#9EEC98"></rect>
      <circle cx="0" cy="0" r="7" fill="#1B6E37"></circle>
      <rect x="-21" y="-10" width="6" height="4" rx="1" fill="#1B6E37"></rect>
      <rect x="15" y="6" width="6" height="4" rx="1" fill="#1B6E37"></rect>
    </>
  ),
};

type Props = {
  dir: "rtl" | "ltr";
  /* the four lines, from ./paymentsContent.ts: the way's name and its amount as written; `pending` gets the stamp */
  rows: { kind: Kind; name: string; amount: string; pending?: boolean }[];
  stamp: string;
  totalLabel: string;
  total: string;
};

export function PaymentsReceipt({ dir, rows, stamp, totalLabel, total }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  /* one clip per picture (the spec: unique if the card is ever shown twice on a page) */
  const clip = `rc-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  /* the spec's rcWatch: hidden until mostly on screen, then the entrance plays once per page load; reduce motion (or no
     IntersectionObserver) shows the finished picture. One addition, as on the Shipping page's signpost: on the site the
     card itself fades and slides in (home.css [data-rv], 0.9 s), so the entrance waits until that is mostly done (half
     a second after it starts); otherwise the receipt would print while the card is still faint. */
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) return;
    el.classList.add("is-waiting");
    const reveal = el.closest<HTMLElement>("[data-rv]");
    const revealing = () => !!reveal && document.documentElement.hasAttribute("data-rv-on");
    let shownAt = reveal?.classList.contains("in") ? 0 : -1;
    const mo = new MutationObserver(() => {
      if (shownAt < 0 && reveal?.classList.contains("in")) shownAt = performance.now();
    });
    if (reveal) mo.observe(reveal, { attributes: true, attributeFilter: ["class"] });
    let timer = 0;
    let waiting = false;
    const play = () => {
      el.classList.remove("is-waiting");
      el.classList.add("is-playing");
      io.disconnect();
      mo.disconnect();
    };
    const tryPlay = () => {
      if (!revealing()) return play();
      if (shownAt < 0) return void (timer = window.setTimeout(tryPlay, 100));
      const wait = shownAt + 500 - performance.now();
      if (wait <= 0) play();
      else timer = window.setTimeout(play, wait);
    };
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting || waiting) return;
          waiting = true;
          tryPlay();
        });
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      mo.disconnect();
      window.clearTimeout(timer);
    };
  }, []);
  return (
    <div ref={stage} className="rc-stage">
      <svg className="rc-art" viewBox="0 0 560 356" aria-hidden="true" focusable="false">
        <defs><clipPath id={clip}><rect x="-40" y="22" width="640" height="380"></rect></clipPath></defs>
        <g className="rc-card"><g transform="translate(86 214) rotate(-16)"><g transform="scale(1.5)">{CARD}</g></g></g>
        <g className="rc-phone"><g transform="translate(470 120) rotate(12)"><g transform="scale(1.5)">{PHONE}</g></g></g>
        <g clipPath={`url(#${clip})`}><g className="rc-paper"><g transform="translate(120 22) rotate(-2 160 0)"><path d="M0 0H320V316L313.6 324L300.8 316L288.0 324L275.2 316L262.4 324L249.6 316L236.8 324L224.0 316L211.2 324L198.4 316L185.6 324L172.8 316L160.0 324L147.2 316L134.4 324L121.6 316L108.8 324L96.0 316L83.2 324L70.4 316L57.6 324L44.8 316L32.0 324L19.2 316L6.4 324L0 316Z" fill="#FFFFFF" stroke="#E8E4EB" strokeWidth="1.5"></path></g></g></g>
        <g className="rc-slot"><rect x="92" y="0" width="376" height="32" rx="16" fill="#AE72FF"></rect><rect x="112" y="20" width="336" height="6" rx="3" fill="#1F0433"></rect></g>
      </svg>
      <div className="rc-window">
        <div className="rc-body" dir={dir}>
          <ul className="rc-rows">
            {rows.map((r) => (
              <li key={r.kind} className={`rc-row${r.pending ? " rc-row-pending" : ""}`}>
                <svg className="rc-ico" viewBox="-28 -25 56 50" aria-hidden="true" focusable="false">{ICON[r.kind]}</svg>
                <span className="rc-name">{r.name}</span>
                <span className="rc-dots"></span>
                <span className="rc-amt">{r.amount}</span>
                {r.pending && <span className="rc-stamp">{stamp}</span>}
              </li>
            ))}
          </ul>
          <div className="rc-rule"></div>
          <div className="rc-total"><span className="rc-total-label">{totalLabel}</span><span className="rc-total-value">{total}</span></div>
        </div>
      </div>
    </div>
  );
}
