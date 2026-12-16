"use client";

import { useEffect, useRef } from "react";
import "./shipSignpost.css";

/* The Shipping page's «طرق الشحن» card picture (owner's spec, 16 Dec 2026): a signpost with one sign for each way to
   deliver (Bastah Ship with its price, his own courier, pick up from the store), a scooter, a courier van and a waving
   customer beside them. The art and its CSS are the owner's, copied exactly (./shipSignpost.css); the hex colours are a
   fixed drawing, kept on purpose. The picture is laid out left to right in both languages; only the words are the
   page's (the English words fit their signs at the spec's sizes, so none is made smaller). The entrance plays once, the first time the picture is mostly on screen (spWatch). */

type Props = {
  /* the three signs' words, from ./shippingContent.ts (and Bastah Ship's live price or "to confirm") */
  ship: string;
  price: string;
  own: string;
  pickup: string;
};

export function ShipSignpost({ ship, price, own, pickup }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  /* the spec's spWatch: hidden until mostly on screen, then the entrance plays once per page load; reduce motion (or no
     IntersectionObserver) shows the finished picture. One addition: on the site the card itself fades and slides in
     (home.css [data-rv], 0.9 s), so the entrance waits until that is mostly done (half a second after it starts);
     otherwise the pole and the signs would open while the card is still faint. */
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
    <div ref={stage} className="sp-stage">
      <svg className="sp-art" viewBox="0 0 560 314" aria-hidden="true" focusable="false">
        <ellipse className="sp-ground" cx="280" cy="300" rx="96" ry="10" fill="#E2D6F1"></ellipse>
        <rect className="sp-pole" x="275" y="14" width="10" height="288" rx="3" fill="#3C1C54"></rect>
        <path className="sp-sign sp-sign-1" d="M306 34H124L94 63L124 92H306Z" fill="#AE72FF"></path>
        <path className="sp-sign sp-sign-2" d="M254 112H436L466 137L436 162H254Z" fill="#9EEC98"></path>
        <path className="sp-sign sp-sign-3" d="M306 182H124L94 207L124 232H306Z" fill="#D9C2FF"></path>
        <g className="sp-scooter"><g transform="translate(10.59 -82.34) scale(1.1379)"><rect x="34" y="109" width="22" height="19" rx="3" fill="#AE72FF"></rect><rect x="43" y="109" width="4" height="19" fill="#6D33D6"></rect><path d="M12 145L19 121M14 121.5L24 119" fill="none" stroke="#1F0433" strokeWidth="3.5" strokeLinecap="round"></path><path d="M19.5 125L23 140H40" fill="none" stroke="#6D33D6" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"></path><path d="M30 133H43V141H30Z" fill="#6D33D6"></path><rect x="27" y="128.5" width="17" height="5" rx="2.5" fill="#1F0433"></rect><circle cx="12" cy="145" r="6" fill="#1F0433"></circle><circle cx="42" cy="145" r="6" fill="#1F0433"></circle><circle cx="12" cy="145" r="2" fill="#FFFFFF"></circle><circle cx="42" cy="145" r="2" fill="#FFFFFF"></circle></g></g>
        <g className="sp-van"><g transform="translate(1028 0) scale(-1 1)"><g transform="translate(469.69 -51.08) scale(1.3846)"><rect x="26" y="114" width="30" height="27" rx="3" fill="#AE72FF"></rect><path d="M8 141V130L14 122H26V141Z" fill="#6D33D6"></path><path d="M12.500 130.500L16.200 125.500H22V130.500Z" fill="#EADBFF"></path><circle cx="17" cy="145.5" r="5.5" fill="#1F0433"></circle><circle cx="45" cy="145.5" r="5.5" fill="#1F0433"></circle><circle cx="17" cy="145.5" r="1.8" fill="#FFFFFF"></circle><circle cx="45" cy="145.5" r="1.8" fill="#FFFFFF"></circle></g></g></g>
        <g className="sp-person"><g transform="translate(20.64 164.04) scale(0.8100)"><path d="M37 61V93" fill="none" stroke="#3C1C54" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round"></path><path d="M27 61V93" fill="none" stroke="#3C1C54" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round"></path><rect x="31" y="92" width="15" height="7" rx="3.5" fill="#1F0433"></rect><rect x="15" y="92" width="15" height="7" rx="3.5" fill="#1F0433"></rect><path d="M41 35L50 55" fill="none" stroke="#6D33D6" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"></path><path d="M44 61a6 6 0 0 1 12 0" fill="none" stroke="#1F0433" strokeWidth="2.4" strokeLinecap="round"></path><rect x="40" y="61" width="20" height="22" rx="3" fill="#9EEC98"></rect><circle cx="50" cy="57" r="4.2" fill="#C9A6FF"></circle><rect x="20" y="27" width="24" height="38" rx="11" fill="#6D33D6"></rect><circle cx="32" cy="13" r="11" fill="#C9A6FF"></circle><circle cx="23.2" cy="10.5" r="4.6" fill="#1F0433"></circle><circle cx="25.6" cy="6.4" r="4.6" fill="#1F0433"></circle><circle cx="30.1" cy="4" r="4.6" fill="#1F0433"></circle><circle cx="35.1" cy="4.4" r="4.6" fill="#1F0433"></circle><circle cx="39.2" cy="7.3" r="4.6" fill="#1F0433"></circle><circle cx="41.1" cy="11.4" r="4.6" fill="#1F0433"></circle><path d="M21 12A11.400 11.400 0 0 1 43 12Q38 8 32 8.500Q26 8 21 12Z" fill="#1F0433"></path><g className="sp-arm"><rect x="-27" y="-10" width="100" height="88" fill="none"></rect><path d="M23 34L7 17" fill="none" stroke="#6D33D6" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"></path><path d="M2.5 13.4L-3.4 12.1" fill="none" stroke="#C9A6FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"></path><path d="M2.9 12.5L-3.1 8.4" fill="none" stroke="#C9A6FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"></path><path d="M3.6 11.8L-0.3 6" fill="none" stroke="#C9A6FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"></path><path d="M4.5 11.5L3.3 5.8" fill="none" stroke="#C9A6FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"></path><path d="M6.4 12.5L9.9 8.7" fill="none" stroke="#C9A6FF" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"></path><circle cx="5" cy="14" r="4.6" fill="#C9A6FF"></circle><g className="sp-dashes"><path d="M-9 6L-15 3" fill="none" stroke="#AE72FF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"></path><path d="M-9 14H-16" fill="none" stroke="#AE72FF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"></path><path d="M-8 22L-14 26" fill="none" stroke="#AE72FF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"></path></g></g></g></g>
      </svg>
      <span className="sp-label sp-label-1" style={{ left: "36.07%", top: "12.74%" }}><span className="sp-name">{ship}</span><span className="sp-price">{price}</span></span>
      <span className="sp-label sp-label-2" style={{ left: "62.86%", top: "39.81%" }}><span className="sp-name sp-name-small">{own}</span></span>
      <span className="sp-label sp-label-3" style={{ left: "36.07%", top: "62.10%" }}><span className="sp-name">{pickup}</span></span>
    </div>
  );
}
