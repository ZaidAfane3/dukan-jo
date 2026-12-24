"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SETUP_STEPS } from "./safeOrder";
import "./launchStall.css";

/* The market stall on the sign-up page's launch path (signup/SignupPanel.tsx, the owner's spec of 16 Dec 2026): each of
   the six setup steps adds its own part of the stall. A part is grey until its step is done (`is-done` shows it in
   colour, with no movement). A step that becomes done while the stall is shown also gets `is-new`, which plays its
   entrance once (launchStall.css); the steps done when it first draws just show, nothing moves. */

/* several new parts start one after another, 250 ms apart (the owner's spec) */
const GAP_MS = 250;
/* is-new goes when its part's animations end; this catches the case where none run (reduced motion: animation none) */
const SAFETY_MS = 2600;

/* the new parts are set before the first paint, so a part about to play never shows in colour for a frame first */
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* whether every CSS animation inside an element has finished (transitions, like the grey part fading out, don't count) */
function animationsOver(el: Element): boolean {
  if (typeof el.getAnimations !== "function") return true;
  return el
    .getAnimations({ subtree: true })
    .filter((a) => typeof CSSAnimation === "undefined" || a instanceof CSSAnimation)
    .every((a) => a.playState === "finished");
}

const without = (set: Set<number>, steps: number[]) => {
  if (!steps.some((x) => set.has(x))) return set;
  const next = new Set(set);
  steps.forEach((x) => next.delete(x));
  return next;
};

/** @param done the six steps, done or not, in the app's order */
export function LaunchStall({ done }: { done: boolean[] }) {
  const doneKey = Array.from({ length: SETUP_STEPS }, (_, i) => (done[i] ? "1" : "0")).join("");
  /* new steps not started yet (drawn grey, so a coloured part never vanishes and comes back), and the ones playing */
  const [waiting, setWaiting] = useState<Set<number>>(() => new Set());
  const [playing, setPlaying] = useState<Set<number>>(() => new Set());
  const [cheer, setCheer] = useState(false);
  /* the steps done at the last draw (null before the first) */
  const prev = useRef<string | null>(null);
  const timers = useRef<number[]>([]);
  const later = (f: () => void, ms: number) => timers.current.push(window.setTimeout(f, ms));
  useEffect(
    () => () => {
      timers.current.forEach((t) => clearTimeout(t));
      timers.current = [];
    },
    [],
  );

  const stop = (step: number) => setPlaying((p) => without(p, [step]));

  useBeforePaint(() => {
    const before = prev.current;
    prev.current = doneKey;
    if (before === null || before === doneKey) return;
    const steps = Array.from(doneKey, (_, i) => i + 1);
    /* a step no longer done (the path starts again) is grey at once */
    const gone = steps.filter((s) => doneKey[s - 1] === "0");
    setWaiting((w) => without(w, gone));
    setPlaying((p) => without(p, gone));
    if (gone.length) setCheer(false);
    const fresh = steps.filter((s) => doneKey[s - 1] === "1" && before[s - 1] !== "1");
    if (!fresh.length) return;
    /* all six done, and that is new: one small bounce of the whole stall once the last new part has started */
    const complete = !doneKey.includes("0");
    setWaiting((w) => new Set([...w, ...fresh]));
    fresh.forEach((step, i) =>
      later(() => {
        setWaiting((w) => without(w, [step]));
        setPlaying((p) => new Set(p).add(step));
        if (complete && i === fresh.length - 1) {
          setCheer(true);
          later(() => setCheer(false), SAFETY_MS);
        }
        later(() => stop(step), SAFETY_MS);
      }, i * GAP_MS),
    );
  }, [doneKey]);

  const part = (step: number) => {
    const on = done[step - 1] === true && !waiting.has(step);
    return `part${on ? " is-done" : ""}${on && playing.has(step) ? " is-new" : ""}`;
  };
  /* is-new goes once the last of its part's animations ended, so it never plays again on a re-render */
  const settle = (step: number) => (e: React.AnimationEvent<SVGGElement>) => {
    if (animationsOver(e.currentTarget)) stop(step);
  };

  /* The owner's final artwork (16 Dec 2026), drawn exactly as given: its hex colours are the brand palette's and stay
     hard-coded on purpose (CLAUDE.md, Brand colours). Only the attribute names are React's. Do not redraw or reorder
     it: the scooter (step 5) comes first so it drives out from behind the stall. The "07" takes the page's font. */
  return (
    <svg
      className={`bastah-stall${cheer ? " is-complete-new" : ""}`}
      viewBox="0 0 240 160"
      aria-hidden="true"
      focusable="false"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && e.animationName === "bs-cheer") setCheer(false);
      }}
    >
      <rect x="8" y="151" width="224" height="2" rx="1" fill="#E6E0EC"></rect>
      <g className={part(5)} data-step="5" onAnimationEnd={settle(5)}>
        <g className="ghost"><rect x="34" y="109" width="22" height="19" rx="3" fill="#E6E0EC"></rect><path d="M12 145L19 121M14 121.5L24 119" fill="none" stroke="#D6CEDF" strokeWidth="3.5" strokeLinecap="round"></path><path d="M19.5 125L23 140H40" fill="none" stroke="#E6E0EC" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"></path><path d="M30 133H43V141H30Z" fill="#E6E0EC"></path><rect x="27" y="128.5" width="17" height="5" rx="2.5" fill="#D6CEDF"></rect><circle cx="12" cy="145" r="6" fill="#D6CEDF"></circle><circle cx="42" cy="145" r="6" fill="#D6CEDF"></circle><circle cx="12" cy="145" r="2" fill="#F3EFF6"></circle><circle cx="42" cy="145" r="2" fill="#F3EFF6"></circle></g>
        <g className="live"><rect x="34" y="109" width="22" height="19" rx="3" fill="#AE72FF"></rect><rect x="43" y="109" width="4" height="19" fill="#6D33D6"></rect><path d="M12 145L19 121M14 121.5L24 119" fill="none" stroke="#1F0433" strokeWidth="3.5" strokeLinecap="round"></path><path d="M19.5 125L23 140H40" fill="none" stroke="#6D33D6" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"></path><path d="M30 133H43V141H30Z" fill="#6D33D6"></path><rect x="27" y="128.5" width="17" height="5" rx="2.5" fill="#1F0433"></rect><circle cx="12" cy="145" r="6" fill="#1F0433"></circle><circle cx="42" cy="145" r="6" fill="#1F0433"></circle><circle cx="12" cy="145" r="2" fill="#FFFFFF"></circle><circle cx="42" cy="145" r="2" fill="#FFFFFF"></circle></g>
      </g>
      <g className={part(3)} data-step="3" onAnimationEnd={settle(3)}>
        <g className="ghost"><rect x="208" y="80" width="4" height="71" fill="#D6CEDF"></rect><path d="M188 84L197 75H225A3 3 0 0 1 228 78V90A3 3 0 0 1 225 93H197Z" fill="#E6E0EC"></path></g>
        <g className="live"><g className="pole"><rect x="208" y="80" width="4" height="71" fill="#1F0433"></rect></g><g className="arrow"><path d="M188 84L197 75H225A3 3 0 0 1 228 78V90A3 3 0 0 1 225 93H197Z" fill="#AE72FF"></path><rect x="201" y="82" width="20" height="4" rx="2" fill="#FFFFFF"></rect></g></g>
      </g>
      <g className={part(1)} data-step="1" onAnimationEnd={settle(1)}>
        <g className="ghost"><rect x="70" y="44" width="5" height="52" fill="#D6CEDF"></rect><rect x="165" y="44" width="5" height="52" fill="#D6CEDF"></rect><rect x="66" y="106" width="108" height="45" fill="#E6E0EC"></rect><rect x="58" y="96" width="124" height="12" rx="4" fill="#D6CEDF"></rect><rect x="92" y="119" width="56" height="20" rx="10" fill="#F3EFF6"></rect><circle cx="104" cy="129" r="5" fill="#D6CEDF"></circle><rect x="114" y="126.5" width="26" height="5" rx="2.5" fill="#D6CEDF"></rect></g>
        <g className="live"><g className="base"><rect x="70" y="44" width="5" height="52" fill="#1F0433"></rect><rect x="165" y="44" width="5" height="52" fill="#1F0433"></rect><rect x="66" y="106" width="108" height="45" fill="#AE72FF"></rect><rect x="58" y="96" width="124" height="12" rx="4" fill="#6D33D6"></rect></g><g className="sign"><rect x="92" y="119" width="56" height="20" rx="10" fill="#FFFFFF"></rect><circle cx="104" cy="129" r="5" fill="#6D33D6"></circle><rect x="114" y="126.5" width="26" height="5" rx="2.5" fill="#1F0433"></rect></g></g>
      </g>
      <g className={part(4)} data-step="4" onAnimationEnd={settle(4)}>
        <g className="ghost"><rect x="108" y="76" width="22" height="20" rx="3" fill="#D6CEDF"></rect><circle cx="146" cy="86" r="10" fill="#D6CEDF"></circle></g>
        <g className="live"><g className="item"><rect x="108" y="76" width="22" height="20" rx="3" fill="#9EEC98"></rect><rect x="117" y="76" width="4" height="20" fill="#1F0433"></rect></g><g className="item"><circle cx="146" cy="86" r="10" fill="#6D33D6"></circle></g></g>
      </g>
      <g className={part(2)} data-step="2" onAnimationEnd={settle(2)}>
        <g className="ghost"><g transform="rotate(-7 25.50 71.43)"><rect x="9.00" y="40.00" width="33.00" height="62.86" rx="8.17" fill="#D6CEDF"></rect><rect x="11.36" y="42.36" width="28.29" height="58.15" rx="6.13" fill="#F3EFF6"></rect></g></g>
        <g className="live"><g className="ring"><g transform="rotate(-7 25.50 71.43)"><rect x="9.00" y="40.00" width="33.00" height="62.86" rx="8.17" fill="#1F0433"></rect><rect x="11.36" y="42.36" width="28.29" height="58.15" rx="6.13" fill="#2A0F45"></rect><rect x="20.47" y="44.71" width="10.06" height="3.14" rx="1.57" fill="#1F0433"></rect><rect x="19.84" y="96.73" width="11.31" height="1.73" rx="0.86" fill="#FFFFFF" fillOpacity="0.55"></rect><g transform="translate(19.84 52.57) scale(0.47)"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" fill="#9EEC98"></path></g><text x="25.50" y="75.51" textAnchor="middle" fontSize="10.37" fontWeight="700" fill="#FFFFFF" style={{ direction: "ltr" }}>07</text><circle cx="15.44" cy="81.33" r="1.49" fill="#FFFFFF"></circle><circle cx="19.37" cy="81.33" r="1.49" fill="#FFFFFF"></circle><circle cx="23.30" cy="81.33" r="1.49" fill="#FFFFFF"></circle><circle cx="27.70" cy="81.33" r="1.49" fill="#FFFFFF"></circle><circle cx="31.63" cy="81.33" r="1.49" fill="#FFFFFF"></circle><circle cx="35.56" cy="81.33" r="1.49" fill="#FFFFFF"></circle><circle cx="25.50" cy="90.76" r="4.87" fill="#9EEC98"></circle></g></g></g>
      </g>
      <g className={part(6)} data-step="6" onAnimationEnd={settle(6)}>
        <g className="ghost"><path d="M64 18H80L70 44H50Z" fill="#E6E0EC"></path><path d="M50 43.5H70A10 8 0 0 1 50 43.5Z" fill="#E6E0EC"></path><path d="M80 18H96L90 44H70Z" fill="#E6E0EC"></path><path d="M70 43.5H90A10 8 0 0 1 70 43.5Z" fill="#E6E0EC"></path><path d="M96 18H112L110 44H90Z" fill="#E6E0EC"></path><path d="M90 43.5H110A10 8 0 0 1 90 43.5Z" fill="#E6E0EC"></path><path d="M112 18H128L130 44H110Z" fill="#E6E0EC"></path><path d="M110 43.5H130A10 8 0 0 1 110 43.5Z" fill="#E6E0EC"></path><path d="M128 18H144L150 44H130Z" fill="#E6E0EC"></path><path d="M130 43.5H150A10 8 0 0 1 130 43.5Z" fill="#E6E0EC"></path><path d="M144 18H160L170 44H150Z" fill="#E6E0EC"></path><path d="M150 43.5H170A10 8 0 0 1 150 43.5Z" fill="#E6E0EC"></path><path d="M160 18H176L190 44H170Z" fill="#E6E0EC"></path><path d="M170 43.5H190A10 8 0 0 1 170 43.5Z" fill="#E6E0EC"></path></g>
        <g className="live"><g className="stripe"><path d="M64 18H80L70 44H50Z" fill="#6D33D6"></path><path d="M50 43.5H70A10 8 0 0 1 50 43.5Z" fill="#6D33D6"></path></g><g className="stripe"><path d="M80 18H96L90 44H70Z" fill="#AE72FF"></path><path d="M70 43.5H90A10 8 0 0 1 70 43.5Z" fill="#AE72FF"></path></g><g className="stripe"><path d="M96 18H112L110 44H90Z" fill="#6D33D6"></path><path d="M90 43.5H110A10 8 0 0 1 90 43.5Z" fill="#6D33D6"></path></g><g className="stripe"><path d="M112 18H128L130 44H110Z" fill="#AE72FF"></path><path d="M110 43.5H130A10 8 0 0 1 110 43.5Z" fill="#AE72FF"></path></g><g className="stripe"><path d="M128 18H144L150 44H130Z" fill="#6D33D6"></path><path d="M130 43.5H150A10 8 0 0 1 130 43.5Z" fill="#6D33D6"></path></g><g className="stripe"><path d="M144 18H160L170 44H150Z" fill="#AE72FF"></path><path d="M150 43.5H170A10 8 0 0 1 150 43.5Z" fill="#AE72FF"></path></g><g className="stripe"><path d="M160 18H176L190 44H170Z" fill="#6D33D6"></path><path d="M170 43.5H190A10 8 0 0 1 170 43.5Z" fill="#6D33D6"></path></g></g>
      </g>
    </svg>
  );
}
