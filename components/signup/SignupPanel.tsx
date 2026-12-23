"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/components/Prefs";
import { content } from "@/components/content";
import { LaunchStall } from "@/components/LaunchStall";
import "./paySlide.css";
import "./shipSlide.css";
import { jodText } from "@/components/moneyText";

/* The dark panel beside the sign-up form on wide screens (the redesign, owner 5-6 Dec 2026), the same as the approved
   mock-up (Desktop/Websites/Dukkan-Dashboard-Redesign/signup.html): three short pages that take turns, with story bars
   at the bottom.
   1. a race to a first order: a market stall is built as the onboarding steps (onboarding.tasks, the six a merchant
      really gets after signing up) get done one after another (LaunchStall.tsx, the owner's spec of 16 Dec 2026);
   2. payments: CliQ, Apple Pay, a card and cash drop into one till, which prints today's total on a slip (paySlide.css);
   3. shipping, "at the door": the scooter pulls up at a house and the customer waves from the open door, with the four
      steps on one thin ruler line under it (shipSlide.css, the owner's spec of 16 Dec 2026).
   It is a picture only (aria-hidden). Its texts are in content.ts (signup.side), its look in globals.css (.sp): the
   dark Dark/Royal purple colours (a design of its own, the site has no dark mode), with light cards. A language switch keeps the page it is
   on: Prefs.tsx slides it out and back in ([data-lang-slide]). Below 1024 px it isn't shown. */

/* the journey's page is 0.9 s shorter since its steps start sooner (owner, 16 Dec 2026): the end stays on screen as long */
const DUR = [10900, 7000, 8200];
/* the race's six steps (one per onboarding step) */
const STEPS = 6;

const Star = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="h-[13px] w-[13px] text-[rgb(var(--brand))]">
    <path d="M12 1l2.6 4.4L19.8 4.2l-1.2 5.2L23 12l-4.4 2.6 1.2 5.2-5.2-1.2L12 23l-2.6-4.4-5.2 1.2 1.2-5.2L1 12l4.4-2.6-1.2-5.2 5.2 1.2z" />
  </svg>
);

function Heading({ kicker, heading }: { kicker: string; heading: [string, string] }) {
  return (
    <>
      <span className="sp-in mb-4 inline-flex items-center gap-2 rounded-full bg-brand/[.16] px-[13px] py-[7px] font-sans text-[13px] font-semibold leading-none text-primary">
        <Star />
        {kicker}
      </span>
      <h2 className="sp-in sp-h2 m-0 max-w-[400px] font-sans font-bold text-fg">
        {heading[0]}
        <span className="sp-calli">{heading[1]}</span>
      </h2>
    </>
  );
}

/* page 1: the race */
function Race({ live, c, titles }: { live: boolean; c: (typeof content)["ar"]["signup"]["side"]["race"]; titles: string[] }) {
  const [reached, setReached] = useState(0); /* steps done, 0-6 */
  const [shown, setShown] = useState(0); /* the step the words under the stall show (6: ready) */
  const [out, setOut] = useState(false);
  /* the words' box glides to its new height (owner, 18 Dec 2026: after step 6 the card snapped shorter): the height of
     what is inside, followed as it changes, with a .3 s transition on the box */
  const words = useRef<HTMLDivElement>(null);
  const [wordsH, setWordsH] = useState<number | null>(null);
  useEffect(() => {
    const el = words.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWordsH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* the first step is done 0.95 s after the page shows (was 1.85 s: the owner wanted it to start sooner, 16 Dec 2026), then
     one every 1.25 s;
     the words change a quarter of a second after each step (they fade out and back in), the last one too: the
     "ready" words take its place the same way */
  useEffect(() => {
    if (!live) return;
    const timers: number[] = [];
    let off = false;
    const later = (f: () => void, ms: number) => timers.push(window.setTimeout(() => !off && f(), ms));
    setReached(0);
    setShown(0);
    setOut(false);
    let at = 200;
    for (let k = 1; k <= STEPS; k++) {
      const last = k === STEPS;
      later(() => {
        setReached(k);
        setOut(true);
        later(() => {
          setShown(k);
          setOut(false);
        }, 250);
      }, at + (last ? 600 : 750));
      at += 1250;
    }
    return () => {
      off = true;
      timers.forEach(clearTimeout);
    };
  }, [live]);

  const task = c.steps[shown] && { ...c.steps[shown], title: titles[shown] };
  const done = Array.from({ length: STEPS }, (_, i) => reached > i);
  /* the owner's card (16 Dec 2026): Royal, to sit in the dark panel, with a faint white hairline; the stall above the
     words (the panel is never wide enough for the two columns side by side, which need 520 px). White words, Lavender
     for the step (allowed on dark), and the Lavender button with Dark words (the brand's main button). */
  return (
    <div className="sp-race sp-card grid gap-5 border border-white/10 !bg-royal !p-6 ![border-radius:24px] ![box-shadow:none]">
      {/* the stall's grey parts and its Dark lines vanish on Royal, so it sits on a light rounded backdrop of its own; on a
          short screen it is smaller, so the card doesn't run into the heading above it */}
      <div className="mx-auto w-full max-w-[300px] rounded-[18px] bg-white p-3 [@media(max-height:820px)]:max-w-[220px]">
        <LaunchStall done={done} />
      </div>
      <div className="flex min-w-0 flex-col items-start gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <b className="font-sans text-[15px] font-bold leading-snug text-white">{c.title}</b>
          <span dir="ltr" className="font-sans text-[13px] font-semibold tabular-nums text-white/70">
            {reached}/{STEPS}
          </span>
        </div>
        <div
          style={wordsH === null ? undefined : { height: wordsH }}
          className="w-full min-w-0 overflow-hidden transition-[height] duration-300 ease-out motion-reduce:transition-none"
        >
          <div ref={words} className={`flex min-w-0 flex-col items-start gap-3 transition-[opacity,transform] duration-[250ms] ${out ? "translate-y-1.5 opacity-0" : ""}`}>
            {task ? (
              <>
                <span className="font-sans text-[13px] font-semibold text-lavender">
                  {c.step} {shown + 1}
                </span>
                <b className="font-sans text-lg font-bold leading-snug text-white">{task.title}</b>
                <p className="m-0 text-sm text-white/70">{task.text}</p>
                <span className="text-[13px] text-white/70">{task.time}</span>
                {/* a picture of the button only: the panel is aria-hidden */}
                <span className="inline-flex h-11 items-center gap-1.5 rounded-[14px] bg-ink px-5 font-sans text-sm font-semibold text-onink hover:bg-deep">
                  {c.start}
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="rtl:-scale-x-100">
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </span>
              </>
            ) : (
              <>
                <b className="font-sans text-lg font-bold leading-snug text-white">{c.done.title}</b>
                <p className="m-0 text-sm text-white/70">{c.done.text}</p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* page 2: payments, "into the till" (the owner's spec of 16 Dec 2026, paySlide.css): a transfer, a phone, a card and cash
   drop into one till, which prints the day's total on a paper slip. The artwork, its positions and the entrance are the
   spec's, unchanged; the four objects carry the real marks the app uses elsewhere (CliQ, Apple Pay, Visa; cash keeps its
   drawing): the owner asked for the real logos instead of the spec's generic drawings (16 Dec 2026). The stage is laid
   out left to right on purpose; only the words inside each label read right to left. `live` (this page is the one shown,
   on a wide screen) plays the entrance once, again every time the page comes back; only the trails' dots keep moving into the till (paySlide.css pt-march). With reduce motion
   on, the CSS shows the finished picture. */
function Pay({ live, lang, c, caption }: { live: boolean; lang: "ar" | "en"; c: (typeof content)["ar"]["signup"]["side"]["pay"]; caption: string }) {
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stage.current;
    if (!el || !live) return;
    el.classList.remove("is-playing");
    void el.offsetWidth; // lets the entrance start again
    el.classList.add("is-playing");
  }, [live]);
  /* English reads "23.00 JOD" left to right inside the spec's right-to-left label */
  const amount = (n: number) => <bdi>{jodText(n, lang, { fixed: true })}</bdi>;
  const total = c.orders.reduce((sum, o) => sum + o.amount, 0);
  /* where each amount sits under its object (the spec's positions, in the order of the objects in the drawing) */
  const at = [
    { left: "14.61%", top: "23.33%" },
    { left: "38.20%", top: "22.67%" },
    { left: "61.80%", top: "22.00%" },
    { left: "85.39%", top: "24.67%" },
  ];
  return (
    <>
      <p className="sp-in pt-kicker">{c.kicker}</p>
      <h2 className="sp-in pt-title">
        {c.heading[0]}
        <span className="pt-title-mark">
          {c.heading[1]}
          <svg viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M3 7C32 2 74 2 117 6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"></path></svg>
        </span>
      </h2>

      <div ref={stage} className="pt-stage">
        <svg className="pt-art" viewBox="0 0 356 300" aria-hidden="true" focusable="false">
          <g className="pt-paths">
            {/* the trails start under the amounts, not through them (owner, 16 Dec 2026: the Apple Pay dots ran into "61.00") */}
            <path className="pt-path" d="M58 93Q100 110 142.7 108" fill="none" stroke="#AE72FF" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7"></path>
            <path className="pt-path" d="M140 91Q152 104 166.2 108" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7"></path>
            <path className="pt-path" d="M216 89Q204 104 189.8 108" fill="none" stroke="#9EEC98" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7"></path>
            <path className="pt-path" d="M298 97Q256 114 213.3 108" fill="none" stroke="#D9C2FF" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 7"></path>
          </g>
          {/* CliQ: its logo on the Lavender disc (in place of the spec's lightning bolt) */}
          <g className="pt-obj"><g transform="translate(52 40) rotate(-10)"><circle cx="0" cy="0" r="20" fill="#AE72FF"></circle><image href="/landing/logos/cliq-t.png" x="-15" y="-6.7" width="30" height="13.4" /></g></g>
          {/* Apple Pay: its mark, white, on the phone's screen (in place of the spec's green dot) */}
          <g className="pt-obj"><g transform="translate(136 30) rotate(8)"><rect x="-13" y="-23" width="26" height="46" rx="6" fill="#FFFFFF"></rect><rect x="-10.5" y="-20.5" width="21" height="41" rx="4" fill="#2A0F45"></rect><image href="/landing/logos/applepay-t.png" x="-8" y="-2.3" width="16" height="6.6" style={{ filter: "brightness(0) invert(1)" }} /><rect x="-4" y="-18" width="8" height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity="0.5"></rect></g></g>
          {/* the card: the Visa mark beside its chip line */}
          <g className="pt-obj"><g transform="translate(220 36) rotate(-6)"><rect x="-24" y="-15" width="48" height="30" rx="5" fill="#9EEC98"></rect><rect x="-24" y="-8" width="48" height="6" fill="#1F0433"></rect><rect x="-18" y="3" width="12" height="6" rx="2" fill="#1F0433" fillOpacity="0.45"></rect><image href="/landing/logos/visa-t.png" x="0" y="2" width="19" height="6.2" /></g></g>
          {/* cash on delivery: the spec's banknote */}
          <g className="pt-obj"><g transform="translate(304 44) rotate(12)"><rect x="-25" y="-14" width="50" height="28" rx="4" fill="#D9C2FF"></rect><circle cx="0" cy="0" r="7" fill="#6D33D6"></circle><rect x="-21" y="-10" width="6" height="4" rx="1" fill="#6D33D6"></rect><rect x="15" y="6" width="6" height="4" rx="1" fill="#6D33D6"></rect></g></g>
          <g className="pt-slip"><g transform="translate(129 116) rotate(-3 49 78)"><path d="M0 78V8L4.1 0L12.3 8L20.5 0L28.7 8L36.9 0L45.1 8L53.3 0L61.5 8L69.7 0L77.9 8L86.1 0L94.3 8L98.4 8V78Z" fill="#F3EFF6"></path></g></g>
          <g className="pt-till"><path d="M92 276L104 196H252L264 276Z" fill="#AE72FF"></path><rect x="196" y="210" width="10" height="8" rx="2.5" fill="#1F0433" fillOpacity="0.75"></rect><rect x="212" y="210" width="10" height="8" rx="2.5" fill="#1F0433" fillOpacity="0.75"></rect><rect x="228" y="210" width="10" height="8" rx="2.5" fill="#1F0433" fillOpacity="0.75"></rect><rect x="196" y="224" width="10" height="8" rx="2.5" fill="#1F0433" fillOpacity="0.75"></rect><rect x="212" y="224" width="10" height="8" rx="2.5" fill="#1F0433" fillOpacity="0.75"></rect><rect x="228" y="224" width="10" height="8" rx="2.5" fill="#1F0433" fillOpacity="0.75"></rect><rect x="196" y="238" width="10" height="8" rx="2.5" fill="#1F0433" fillOpacity="0.75"></rect><rect x="212" y="238" width="10" height="8" rx="2.5" fill="#1F0433" fillOpacity="0.75"></rect><rect x="228" y="238" width="10" height="8" rx="2.5" fill="#1F0433" fillOpacity="0.75"></rect><rect x="114" y="212" width="62" height="34" rx="6" fill="#6D33D6"></rect><rect x="122" y="220" width="30" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.8"></rect><rect x="122" y="231" width="46" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.45"></rect><rect x="76" y="270" width="204" height="26" rx="8" fill="#6D33D6"></rect><rect x="160" y="279" width="36" height="7" rx="3.5" fill="#1F0433" fillOpacity="0.6"></rect><rect x="120" y="190" width="116" height="10" rx="5" fill="#6D33D6"></rect></g>
        </svg>
        {c.orders.map((o, i) => (
          <span key={i} className="pt-amt" style={at[i]}>{amount(o.amount)}</span>
        ))}
        <span className="pt-total"><span className="pt-total-label">{c.today}</span><span className="pt-total-value">{amount(total)}</span></span>
      </div>

      <p className="sp-in sp-cap pt-caption">{caption}</p>
    </>
  );
}

/* page 3: shipping, "at the door" (the owner's spec and demo of 16 Dec 2026, shipSlide.css): a customer waves from the
   open door of a house as the scooter pulls up, with the four steps on one thin ruler line under it (the first three
   done). The artwork, the tag's place and the entrance are the spec's, unchanged; the stage is laid out left to right on
   purpose and is never mirrored. `live` (this page is the one shown, on a wide screen) plays the entrance once, again
   every time the page comes back; nothing loops. With reduce motion on, the CSS shows the finished picture. */
function Ship({ live, c, caption }: { live: boolean; c: (typeof content)["ar"]["signup"]["side"]["ship"]; caption: string }) {
  const slide = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = slide.current;
    if (!el || !live) return;
    el.classList.remove("is-playing");
    void el.offsetWidth; // lets the entrance start again
    el.classList.add("is-playing");
  }, [live]);
  const last = c.steps.length - 1;
  return (
    <div ref={slide} className="sd-slide w-full">
      <p className="sp-in sd-kicker">{c.kicker}</p>
      <h2 className="sp-in sd-title">
        {c.heading[0]}
        <span className="sd-title-mark">
          {c.heading[1]}
          <svg viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M3 7C32 2 74 2 117 6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"></path></svg>
        </span>
      </h2>

      <div className="sd-stage">
        <svg className="sd-art" viewBox="0 0 356 204" aria-hidden="true" focusable="false">
          <rect x="0" y="198" width="356" height="3" rx="1.5" fill="#4B3563"></rect>
          <g className="sd-house">
            <path d="M4 84L92 16L180 84Z" fill="#6D33D6"></path>
            <rect x="128" y="20" width="16" height="34" fill="#6D33D6"></rect>
            <rect x="20" y="78" width="144" height="120" fill="#AE72FF"></rect>
            <rect x="130" y="104" width="24" height="24" rx="4" fill="#F3EFF6"></rect>
            <path d="M142 104V128M130 116H154" stroke="#6D33D6" strokeWidth="2"></path>
            <rect x="56" y="100" width="62" height="98" rx="6" fill="#F3EFF6"></rect>
            <g className="sd-person"><g transform="translate(164 0) scale(-1 1)"><g transform="translate(63.28 126.88) scale(0.7200)"><path d="M37 61V93" fill="none" stroke="#3C1C54" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round"></path><path d="M27 61V93" fill="none" stroke="#3C1C54" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round"></path><rect x="31" y="92" width="15" height="7" rx="3.5" fill="#1F0433"></rect><rect x="15" y="92" width="15" height="7" rx="3.5" fill="#1F0433"></rect><path d="M41 35L50 55" fill="none" stroke="#6D33D6" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"></path><path d="M44 61a6 6 0 0 1 12 0" fill="none" stroke="#1F0433" strokeWidth="2.4" strokeLinecap="round"></path><rect x="40" y="61" width="20" height="22" rx="3" fill="#9EEC98"></rect><circle cx="50" cy="57" r="4.2" fill="#C9A6FF"></circle><rect x="20" y="27" width="24" height="38" rx="11" fill="#6D33D6"></rect><circle cx="32" cy="13" r="11" fill="#C9A6FF"></circle><circle cx="23.2" cy="10.5" r="4.6" fill="#1F0433"></circle><circle cx="25.6" cy="6.4" r="4.6" fill="#1F0433"></circle><circle cx="30.1" cy="4" r="4.6" fill="#1F0433"></circle><circle cx="35.1" cy="4.4" r="4.6" fill="#1F0433"></circle><circle cx="39.2" cy="7.3" r="4.6" fill="#1F0433"></circle><circle cx="41.1" cy="11.4" r="4.6" fill="#1F0433"></circle><path d="M21 12A11.400 11.400 0 0 1 43 12Q38 8 32 8.500Q26 8 21 12Z" fill="#1F0433"></path><g className="sd-arm"><rect x="-27" y="-10" width="100" height="88" fill="none"></rect><path d="M23 34L7 17" fill="none" stroke="#6D33D6" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"></path><path d="M2.5 13.4L-3.4 12.1" fill="none" stroke="#C9A6FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"></path><path d="M2.9 12.5L-3.1 8.4" fill="none" stroke="#C9A6FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"></path><path d="M3.6 11.8L-0.3 6" fill="none" stroke="#C9A6FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"></path><path d="M4.5 11.5L3.3 5.8" fill="none" stroke="#C9A6FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"></path><path d="M6.4 12.5L9.9 8.7" fill="none" stroke="#C9A6FF" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"></path><circle cx="5" cy="14" r="4.6" fill="#C9A6FF"></circle><g className="sd-dashes"><path d="M-9 6L-15 3" fill="none" stroke="#AE72FF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"></path><path d="M-9 14H-16" fill="none" stroke="#AE72FF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"></path><path d="M-8 22L-14 26" fill="none" stroke="#AE72FF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"></path></g></g></g></g></g>
            <rect className="sd-leaf" x="56" y="100" width="62" height="98" rx="6" fill="#6D33D6"></rect>
          </g>
          <g className="sd-scooter"><rect x="318" y="136" width="22" height="3.5" rx="1.75" fill="#AE72FF"></rect><rect x="324" y="150" width="28" height="3.5" rx="1.75" fill="#AE72FF"></rect><rect x="320" y="164" width="16" height="3.5" rx="1.75" fill="#AE72FF"></rect><g transform="translate(198.21 -94.83) scale(1.9310)"><rect x="34" y="109" width="22" height="19" rx="3" fill="#AE72FF"></rect><rect x="43" y="109" width="4" height="19" fill="#6D33D6"></rect><path d="M12 145L19 121M14 121.5L24 119" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round"></path><path d="M19.5 125L23 140H40" fill="none" stroke="#6D33D6" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"></path><path d="M30 133H43V141H30Z" fill="#6D33D6"></path><rect x="27" y="128.5" width="17" height="5" rx="2.5" fill="#FFFFFF"></rect><circle cx="12" cy="145" r="6" fill="#FFFFFF"></circle><circle cx="42" cy="145" r="6" fill="#FFFFFF"></circle><circle cx="12" cy="145" r="2" fill="#1F0433"></circle><circle cx="42" cy="145" r="2" fill="#1F0433"></circle></g></g>
        </svg>
        <span className="sd-eta" style={{ left: "73.60%", top: "34.31%" }}>{c.eta}</span>
      </div>

      <div className="sd-order"><span className="sd-order-name">{c.courier}</span><span className="sd-order-meta">{c.order}</span></div>

      {/* the first three steps are done and the line is filled to the third tick: the order is on its way to the door */}
      <ol className="sd-steps" style={{ "--sd-fill": "62.5%" } as React.CSSProperties}>
        {c.steps.map((s, i) => (
          <li key={i} className={`sd-step${i < last ? " is-done" : ""}`}><span className="sd-tick"></span><span className="sd-step-name">{s.label}</span><span className="sd-step-time">{i === last ? "-" : s.time}</span></li>
        ))}
      </ol>

      <p className="sp-in sp-cap sd-caption">{caption}</p>
    </div>
  );
}

export function SignupPanel() {
  const { lang } = usePrefs();
  const c = content[lang].signup.side;
  const steps = content[lang].onboarding.tasks.map((t) => t.title);
  const [page, setPage] = useState(0);
  /* bumped by a story bar, so pressing the page already shown starts it again */
  const [run, setRun] = useState(0);
  /* the panel only shows (and only moves) on wide screens */
  const [wide, setWide] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const check = () => {
      setWide(mq.matches);
      setReduced(rm.matches);
    };
    check();
    mq.addEventListener("change", check);
    return () => mq.removeEventListener("change", check);
  }, []);

  /* each page plays for its own time, then the next one; after the last it starts again from the first */
  useEffect(() => {
    if (!wide || reduced) return;
    const t = window.setTimeout(() => setPage((p) => (p + 1) % DUR.length), DUR[page]);
    return () => clearTimeout(t);
  }, [page, run, wide, reduced]);

  const pages = [
    { kicker: c.race.kicker, heading: c.race.heading, caption: c.race.caption },
    { kicker: c.pay.kicker, heading: c.pay.heading, caption: c.pay.caption },
    { kicker: c.ship.kicker, heading: c.ship.heading, caption: c.ship.caption },
  ];

  return (
    <aside
      data-lang-slide
      aria-hidden
      className="sp sticky top-3 m-3 ms-0 hidden h-[calc(100vh-24px)] min-h-[620px] flex-col items-center overflow-hidden rounded-[28px] bg-page px-9 pb-[30px] pt-10 text-center text-fg [isolation:isolate] lg:flex"
    >
      <span className="sp-pat" />
      <div className="relative w-full max-w-[440px] flex-1">
        {pages.map((p, i) => {
          const live = wide && page === i;
          return (
            <section key={i} className={`sp-sl ${page === i ? "on" : ""}`}>
              {i === 1 ? (
                /* the payments page draws its own heading, picture and caption (paySlide.css) */
                <Pay key={run} live={live} lang={lang} c={c.pay} caption={p.caption} />
              ) : i === 2 ? (
                /* so does the shipping page (shipSlide.css) */
                <Ship key={run} live={live} c={c.ship} caption={p.caption} />
              ) : (
                <>
                  <Heading kicker={p.kicker} heading={p.heading} />
                  <div className="sp-art">
                    {i === 0 && <Race key={run} live={live} c={c.race} titles={steps} />}
                  </div>
                  <p className="sp-in sp-cap m-0 mt-7 text-[15px] text-muted">{p.caption}</p>
                </>
              )}
            </section>
          );
        })}
      </div>
      <div className="mt-5 flex w-full max-w-[240px] gap-1.5">
        {DUR.map((d, i) => (
          <button
            key={i === page ? `on-${run}-${page}` : i}
            type="button"
            tabIndex={-1}
            onClick={() => {
              setPage(i);
              setRun((r) => r + 1);
            }}
            className={`sp-dot h-3.5 flex-1 cursor-pointer border-0 bg-transparent py-[5px] ${i < page ? "done" : i === page ? "on" : ""}`}
            style={{ "--dur": `${d}ms` } as React.CSSProperties}
          >
            <i />
          </button>
        ))}
      </div>
    </aside>
  );
}
