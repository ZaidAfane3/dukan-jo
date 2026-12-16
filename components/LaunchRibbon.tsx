"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { TwoToneIcon } from "./setupIcons";
import "./launchRibbon.css";

/* The launch journey bar on the merchant home page («رحلة إطلاق {name}», components/Dashboard.tsx): the six setup steps
   as six lengths of one satin ribbon between two posts. A finished step is a real length of ribbon, the step to do next
   a tinted outline, a step not started a dashed outline. When all six are finished while the page is open, scissors cut
   the ribbon and the two halves fall (launchRibbon.css).

   Owner's final art, 16 Dec 2026 (Bastah-launch-ribbon-prompt.md / -demo.html): the SVG below is the owner's drawing
   with only its attribute names turned into React's. Its hex colours are the owner's art; do not redraw, simplify or
   change any number. Two changes the owner asked for: the steps are the dashboard's own (names, order, done values,
   links), and each length shows that step's own icon from setupIcons.ts (drawn in the art's 22px box, currentColor).

   The drawing is never mirrored: in Arabic step 1 is the right-most length, as drawn; in English step 1 is the
   left-most one (slot 7 - step), so the steps read in the page's direction. */

/* one length of ribbon in the drawing, right to left ("slot" 1 is the right-most): its outline paths, its satin's
   stripes, the shine that runs over it, where its icon sits on the sag, and where its step name sits under it */
type Slot = {
  slot: number;
  w: string;
  left: string;
  top: string;
  drop: number;
  band: string;
  ghost: string;
  light: string;
  edge: string;
  shade: string;
  shine: string;
  rot: string;
  at: string;
};

const SLOTS: Slot[] = [
  {
    slot: 1, w: "190px", left: "92.169%", top: "44.442%", drop: 5.7,
    band: "M1114.0 35.2 L1137.8 33.8 L1161.5 32.4 L1185.2 30.9 L1209.0 29.3 L1232.8 27.6 L1256.5 25.9 L1280.2 24.0 L1304.0 22.2 L1304.0 62.2 L1280.2 64.0 L1256.5 65.9 L1232.8 67.6 L1209.0 69.3 L1185.2 70.9 L1161.5 72.4 L1137.8 73.8 L1114.0 75.2 Z",
    ghost: "M1115.0 35.2 L1138.5 33.8 L1162.0 32.4 L1185.5 30.8 L1209.0 29.3 L1232.5 27.6 L1256.0 25.9 L1279.5 24.1 L1303.0 22.2 L1303.0 62.2 L1279.5 64.1 L1256.0 65.9 L1232.5 67.6 L1209.0 69.3 L1185.5 70.8 L1162.0 72.4 L1138.5 73.8 L1115.0 75.2 Z",
    light: "M1114.0 48.8 L1137.8 47.4 L1161.5 46.0 L1185.2 44.5 L1209.0 42.9 L1232.8 41.2 L1256.5 39.5 L1280.2 37.6 L1304.0 35.8",
    edge: "M1114.0 38.2 L1137.8 36.8 L1161.5 35.4 L1185.2 33.9 L1209.0 32.3 L1232.8 30.6 L1256.5 28.9 L1280.2 27.0 L1304.0 25.2",
    shade: "M1114.0 70.0 L1137.8 68.6 L1161.5 67.2 L1185.2 65.7 L1209.0 64.1 L1232.8 62.4 L1256.5 60.7 L1280.2 58.8 L1304.0 57.0",
    shine: "M1338.0 16.2 L1388.0 16.2 L1354.0 81.2 L1304.0 81.2 Z",
    rot: "rotate(-4.0 1224.0 48.2)", at: "translate(1213.0 37.2) scale(0.9167)",
  },
  {
    slot: 2, w: "220px", left: "75.301%", top: "51.635%", drop: 20.5,
    band: "M890.0 44.8 L917.5 43.9 L945.0 43.0 L972.5 42.0 L1000.0 40.9 L1027.5 39.7 L1055.0 38.4 L1082.5 37.0 L1110.0 35.5 L1110.0 75.5 L1082.5 77.0 L1055.0 78.4 L1027.5 79.7 L1000.0 80.9 L972.5 82.0 L945.0 83.0 L917.5 83.9 L890.0 84.8 Z",
    ghost: "M891.0 44.7 L918.2 43.9 L945.5 43.0 L972.8 42.0 L1000.0 40.9 L1027.2 39.7 L1054.5 38.4 L1081.8 37.0 L1109.0 35.5 L1109.0 75.5 L1081.8 77.0 L1054.5 78.4 L1027.2 79.7 L1000.0 80.9 L972.8 82.0 L945.5 83.0 L918.2 83.9 L891.0 84.7 Z",
    light: "M890.0 58.4 L917.5 57.5 L945.0 56.6 L972.5 55.6 L1000.0 54.5 L1027.5 53.3 L1055.0 52.0 L1082.5 50.6 L1110.0 49.1",
    edge: "M890.0 47.8 L917.5 46.9 L945.0 46.0 L972.5 45.0 L1000.0 43.9 L1027.5 42.7 L1055.0 41.4 L1082.5 40.0 L1110.0 38.5",
    shade: "M890.0 79.6 L917.5 78.7 L945.0 77.8 L972.5 76.8 L1000.0 75.7 L1027.5 74.5 L1055.0 73.2 L1082.5 71.8 L1110.0 70.3",
    shine: "M1144.0 29.5 L1194.0 29.5 L1160.0 90.8 L1110.0 90.8 Z",
    rot: "rotate(-2.4 1000.0 60.9)", at: "translate(989.0 49.9) scale(0.9167)",
  },
  {
    slot: 3, w: "220px", left: "58.434%", top: "55.232%", drop: 35.4,
    band: "M666.0 48.0 L693.5 47.9 L721.0 47.8 L748.5 47.5 L776.0 47.2 L803.5 46.8 L831.0 46.2 L858.5 45.6 L886.0 44.9 L886.0 84.9 L858.5 85.6 L831.0 86.2 L803.5 86.8 L776.0 87.2 L748.5 87.5 L721.0 87.8 L693.5 87.9 L666.0 88.0 Z",
    ghost: "M667.0 48.0 L694.2 47.9 L721.5 47.8 L748.8 47.5 L776.0 47.2 L803.2 46.8 L830.5 46.3 L857.8 45.6 L885.0 44.9 L885.0 84.9 L857.8 85.6 L830.5 86.3 L803.2 86.8 L776.0 87.2 L748.8 87.5 L721.5 87.8 L694.2 87.9 L667.0 88.0 Z",
    light: "M666.0 61.6 L693.5 61.5 L721.0 61.4 L748.5 61.1 L776.0 60.8 L803.5 60.4 L831.0 59.8 L858.5 59.2 L886.0 58.5",
    edge: "M666.0 51.0 L693.5 50.9 L721.0 50.8 L748.5 50.5 L776.0 50.2 L803.5 49.8 L831.0 49.2 L858.5 48.6 L886.0 47.9",
    shade: "M666.0 82.8 L693.5 82.7 L721.0 82.6 L748.5 82.3 L776.0 82.0 L803.5 81.6 L831.0 81.0 L858.5 80.4 L886.0 79.7",
    shine: "M920.0 38.9 L970.0 38.9 L936.0 94.0 L886.0 94.0 Z",
    rot: "rotate(-0.8 776.0 67.2)", at: "translate(765.0 56.2) scale(0.9167)",
  },
  {
    slot: 4, w: "220px", left: "41.566%", top: "55.232%", drop: 35.4,
    band: "M442.0 44.9 L469.5 45.6 L497.0 46.2 L524.5 46.8 L552.0 47.2 L579.5 47.5 L607.0 47.8 L634.5 47.9 L662.0 48.0 L662.0 88.0 L634.5 87.9 L607.0 87.8 L579.5 87.5 L552.0 87.2 L524.5 86.8 L497.0 86.2 L469.5 85.6 L442.0 84.9 Z",
    ghost: "M443.0 44.9 L470.2 45.6 L497.5 46.3 L524.8 46.8 L552.0 47.2 L579.2 47.5 L606.5 47.8 L633.8 47.9 L661.0 48.0 L661.0 88.0 L633.8 87.9 L606.5 87.8 L579.2 87.5 L552.0 87.2 L524.8 86.8 L497.5 86.3 L470.2 85.6 L443.0 84.9 Z",
    light: "M442.0 58.5 L469.5 59.2 L497.0 59.8 L524.5 60.4 L552.0 60.8 L579.5 61.1 L607.0 61.4 L634.5 61.5 L662.0 61.6",
    edge: "M442.0 47.9 L469.5 48.6 L497.0 49.2 L524.5 49.8 L552.0 50.2 L579.5 50.5 L607.0 50.8 L634.5 50.9 L662.0 51.0",
    shade: "M442.0 79.7 L469.5 80.4 L497.0 81.0 L524.5 81.6 L552.0 82.0 L579.5 82.3 L607.0 82.6 L634.5 82.7 L662.0 82.8",
    shine: "M696.0 38.9 L746.0 38.9 L712.0 94.0 L662.0 94.0 Z",
    rot: "rotate(0.8 552.0 67.2)", at: "translate(541.0 56.2) scale(0.9167)",
  },
  {
    slot: 5, w: "220px", left: "24.699%", top: "51.635%", drop: 20.5,
    band: "M218.0 35.5 L245.5 37.0 L273.0 38.4 L300.5 39.7 L328.0 40.9 L355.5 42.0 L383.0 43.0 L410.5 43.9 L438.0 44.8 L438.0 84.8 L410.5 83.9 L383.0 83.0 L355.5 82.0 L328.0 80.9 L300.5 79.7 L273.0 78.4 L245.5 77.0 L218.0 75.5 Z",
    ghost: "M219.0 35.5 L246.2 37.0 L273.5 38.4 L300.8 39.7 L328.0 40.9 L355.2 42.0 L382.5 43.0 L409.8 43.9 L437.0 44.7 L437.0 84.7 L409.8 83.9 L382.5 83.0 L355.2 82.0 L328.0 80.9 L300.8 79.7 L273.5 78.4 L246.2 77.0 L219.0 75.5 Z",
    light: "M218.0 49.1 L245.5 50.6 L273.0 52.0 L300.5 53.3 L328.0 54.5 L355.5 55.6 L383.0 56.6 L410.5 57.5 L438.0 58.4",
    edge: "M218.0 38.5 L245.5 40.0 L273.0 41.4 L300.5 42.7 L328.0 43.9 L355.5 45.0 L383.0 46.0 L410.5 46.9 L438.0 47.8",
    shade: "M218.0 70.3 L245.5 71.8 L273.0 73.2 L300.5 74.5 L328.0 75.7 L355.5 76.8 L383.0 77.8 L410.5 78.7 L438.0 79.6",
    shine: "M472.0 29.5 L522.0 29.5 L488.0 90.8 L438.0 90.8 Z",
    rot: "rotate(2.4 328.0 60.9)", at: "translate(317.0 49.9) scale(0.9167)",
  },
  {
    slot: 6, w: "190px", left: "7.831%", top: "44.442%", drop: 5.7,
    band: "M24.0 22.2 L47.8 24.0 L71.5 25.9 L95.2 27.6 L119.0 29.3 L142.8 30.9 L166.5 32.4 L190.2 33.8 L214.0 35.2 L214.0 75.2 L190.2 73.8 L166.5 72.4 L142.8 70.9 L119.0 69.3 L95.2 67.6 L71.5 65.9 L47.8 64.0 L24.0 62.2 Z",
    ghost: "M25.0 22.2 L48.5 24.1 L72.0 25.9 L95.5 27.6 L119.0 29.3 L142.5 30.8 L166.0 32.4 L189.5 33.8 L213.0 35.2 L213.0 75.2 L189.5 73.8 L166.0 72.4 L142.5 70.8 L119.0 69.3 L95.5 67.6 L72.0 65.9 L48.5 64.1 L25.0 62.2 Z",
    light: "M24.0 35.8 L47.8 37.6 L71.5 39.5 L95.2 41.2 L119.0 42.9 L142.8 44.5 L166.5 46.0 L190.2 47.4 L214.0 48.8",
    edge: "M24.0 25.2 L47.8 27.0 L71.5 28.9 L95.2 30.6 L119.0 32.3 L142.8 33.9 L166.5 35.4 L190.2 36.8 L214.0 38.2",
    shade: "M24.0 57.0 L47.8 58.8 L71.5 60.7 L95.2 62.4 L119.0 64.1 L142.8 65.7 L166.5 67.2 L190.2 68.6 L214.0 70.0",
    shine: "M248.0 16.2 L298.0 16.2 L264.0 81.2 L214.0 81.2 Z",
    rot: "rotate(4.0 104.0 48.2)", at: "translate(93.0 37.2) scale(0.9167)",
  },
];

export type RibbonStep = {
  /* the step's name, as the setup page names it */
  title: string;
  /* where the step opens */
  href: string;
  /* read out for the step: its name and whether it is done */
  label: string;
  icon: TwoToneIcon;
};

/* the new state is set before the first paint, so a length about to animate never shows its end state for a frame */
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* the cut starts after the last length is sewn in (the owner's script: 750 ms) */
const CUT_AFTER_MS = 750;
/* from the last step finished to the end of the cut (the scissors and the falling halves take about 2.5 s): a bar that
   goes at 6 of 6 waits this long */
export const RIBBON_CUT_MS = CUT_AFTER_MS + 2500;
/* the entrance's classes go once it has played */
const ENTRANCE_MS = 1600;

type Cut = "" | "cut" | "cutting";

export function LaunchRibbon({
  lang,
  titleId,
  titlePre,
  titlePost,
  storeName,
  progress,
  cta,
  ctaHref,
  steps,
  done,
  className = "",
}: {
  lang: "ar" | "en";
  titleId: string;
  titlePre: string;
  titlePost: string;
  storeName: string;
  /* the count's words: "{done}/{total}" */
  progress: string;
  cta: string;
  ctaHref: string;
  steps: RibbonStep[];
  /* one per step, in the steps' order: true = finished */
  done: boolean[];
  className?: string;
}) {
  const rtl = lang === "ar";
  /* the clip paths' ids are this bar's own (the art's lr-clip-N, with a prefix) */
  const uid = useId().replace(/[^\w-]/g, "");
  const clip = (slot: number) => `lr${uid}-clip-${slot}`;
  const root = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const total = steps.length;
  const count = done.filter(Boolean).length;
  /* the highlighted step: the first one not finished */
  const next = done.indexOf(false);
  const all = total > 0 && count === total;
  const doneKey = done.map((d) => (d ? 1 : 0)).join("");

  /* loaded at 6 of 6: the ribbon is already cut, nothing plays */
  const [cut, setCutNow] = useState<Cut>(() => (all ? "cut" : ""));
  const cutRef = useRef<Cut>(cut);
  const setCut = (c: Cut) => {
    cutRef.current = c;
    setCutNow(c);
  };
  const cutTimer = useRef(0);
  /* the steps finished while the page is open: their length is sewn in (a shine and an icon pop, once) */
  const [sewing, setSewing] = useState<boolean[]>(() => done.map(() => false));
  const [entrance, setEntrance] = useState<"" | "waiting" | "playing">("");

  /* a step finished (or undone) while the page is open: the owner's lrApply(root, done, true) */
  const seen = useRef(doneKey);
  useBeforePaint(() => {
    const was = seen.current;
    if (was === doneKey) return;
    seen.current = doneKey;
    setSewing(done.map((d, i) => d && was[i] !== "1"));
    window.clearTimeout(cutTimer.current);
    if (all) {
      if (!cutRef.current) cutTimer.current = window.setTimeout(() => setCut("cutting"), CUT_AFTER_MS);
    } else if (cutRef.current) setCut("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneKey]);
  useEffect(() => () => window.clearTimeout(cutTimer.current), []);

  /* the entrance plays once, the first time the bar is on screen: the owner's lrWatch (none with reduced motion) */
  useBeforePaint(() => {
    const el = root.current;
    if (!el || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setEntrance("waiting");
    let t = 0;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        io.disconnect();
        setEntrance("playing");
        t = window.setTimeout(() => setEntrance(""), ENTRANCE_MS);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(t);
    };
  }, []);

  /* on a narrow screen the picture scrolls sideways: the next step is brought into view (the owner's lrReveal) */
  useEffect(() => {
    const s = scroller.current;
    const label = root.current?.querySelector(".lr-label.is-next") ?? root.current?.querySelector(".lr-label");
    if (!s || !label || s.scrollWidth <= s.clientWidth) return;
    const a = s.getBoundingClientRect();
    const l = label.getBoundingClientRect();
    s.scrollLeft += l.left + l.width / 2 - (a.left + a.width / 2);
  }, [doneKey, lang]);

  /* which step a length of the drawing shows: Arabic as drawn, English from the left */
  const stepAt = (slot: number) => (rtl ? slot - 1 : total - slot);
  const slotOf = (k: number) => (rtl ? k + 1 : total - k);
  const state = (k: number) => `${done[k] ? " is-done" : ""}${k === next ? " is-next" : ""}`;
  /* a click on a length opens its step, the same as its name */
  const open = (k: number) => root.current?.querySelector<HTMLAnchorElement>(`.lr-label[data-step="${k + 1}"] a`)?.click();

  const [pre, post = ""] = progress.split("{done}");
  const seg = (x: Slot) => {
    const k = stepAt(x.slot);
    const step = steps[k];
    if (!step) return null;
    return (
      <g key={x.slot} className={`lr-seg${state(k)}${sewing[k] ? " is-sewing" : ""}`} data-step={k + 1} style={{ "--lr-i": k, "--lr-w": x.w } as React.CSSProperties} onClick={() => open(k)}>
        <path className="lr-ghost" d={x.ghost} fill="none" stroke="#AE72FF" strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="5 6" strokeLinejoin="round" />
        <path className="lr-open" d={x.band} fill="#AE72FF" fillOpacity="0.2" stroke="#AE72FF" strokeWidth="2" strokeLinejoin="round" />
        <g className="lr-satin" clipPath={`url(#${clip(x.slot)})`}>
          <path d={x.band} fill="#AE72FF" />
          <path d={x.light} fill="none" stroke="#D4B4FF" strokeOpacity="0.6" strokeWidth="8.0" />
          <path d={x.edge} fill="none" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1.5" />
          <path d={x.shade} fill="none" stroke="#3C1C54" strokeOpacity="0.28" strokeWidth="8.0" />
          <path className="lr-shine" d={x.shine} fill="#FFFFFF" />
        </g>
        <g className="lr-ico">
          <g transform={x.rot}>
            <g transform={x.at} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d={step.icon.line} />
              {step.icon.dots && <path d={step.icon.dots} fill="currentColor" stroke="none" />}
            </g>
          </g>
        </g>
      </g>
    );
  };

  return (
    <section
      ref={root}
      className={["lr", cut && "is-cut", cut === "cutting" && "is-cutting", entrance && `is-${entrance}`, className].filter(Boolean).join(" ")}
      dir={rtl ? "rtl" : "ltr"}
      lang={lang}
      aria-labelledby={titleId}
    >
      <div className="lr-head">
        <h2 id={titleId} className="lr-title">
          {titlePre}
          <span className="lr-store" dir="auto">{storeName}</span>
          {titlePost}
        </h2>
        <div className="lr-side">
          <span className="lr-count" dir="ltr">
            {pre}
            <b>{count}</b>
            <span>{post.replace("{total}", String(total))}</span>
          </span>
          <a className="lr-btn" href={ctaHref}>
            {cta}
            {/* the art's arrow points left (Arabic); in English it points the other way */}
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={rtl ? undefined : { transform: "scaleX(-1)" }}>
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
          </a>
        </div>
      </div>
      <div className="lr-scroll" ref={scroller}>
        <div className="lr-stage">
          <div className="lr-inner">
            <svg className="lr-art" viewBox="0 0 1328 176" aria-hidden="true">
              <defs>
                {SLOTS.map((x) => (
                  <clipPath key={x.slot} id={clip(x.slot)}>
                    <path d={x.band} />
                  </clipPath>
                ))}
              </defs>
              <g className="lr-post"><ellipse cx="18" cy="151" rx="19" ry="4.5" fill="#000000" fillOpacity="0.28" /><rect x="7" y="144" width="22" height="7" rx="3.5" fill="#D9C2FF" /><rect x="14" y="8" width="8" height="139" rx="4" fill="#BBA4DB" /><rect x="15.8" y="14" width="2" height="126" rx="1" fill="#FFFFFF" fillOpacity="0.65" /><circle cx="18" cy="8" r="8" fill="#D9C2FF" /><circle cx="15.4" cy="5.4" r="2.4" fill="#FFFFFF" fillOpacity="0.85" /></g>
              <g className="lr-post"><ellipse cx="1310" cy="151" rx="19" ry="4.5" fill="#000000" fillOpacity="0.28" /><rect x="1299" y="144" width="22" height="7" rx="3.5" fill="#D9C2FF" /><rect x="1306" y="8" width="8" height="139" rx="4" fill="#BBA4DB" /><rect x="1307.8" y="14" width="2" height="126" rx="1" fill="#FFFFFF" fillOpacity="0.65" /><circle cx="1310" cy="8" r="8" fill="#D9C2FF" /><circle cx="1307.4" cy="5.4" r="2.4" fill="#FFFFFF" fillOpacity="0.85" /></g>
              <g className="lr-half lr-half-r">
                {SLOTS.slice(0, 3).map(seg)}
                <path className="lr-nick" d="M660 45.0 L689 45.0 L669 91.0 L660 91.0 Z" fill="#1F0433" />
              </g>
              <g className="lr-half lr-half-l">
                {SLOTS.slice(3).map(seg)}
                <path className="lr-nick" d="M659 45.0 L668 45.0 L668 91.0 L639 91.0 Z" fill="#1F0433" />
              </g>
              <g className="lr-tie"><path d="M11 60 L4 92 L10 86 L16 94 L19 60 Z" fill="#AE72FF" /><path d="M18 60 L21 86 L26 80 L31 88 L25 60 Z" fill="#8A4AE6" /><rect x="10" y="20" width="16" height="44" rx="4" fill="#8A4AE6" /><rect x="10" y="25" width="16" height="2" fill="#FFFFFF" fillOpacity="0.3" /></g>
              <g className="lr-tie"><path d="M1303 60 L1296 92 L1302 86 L1308 94 L1311 60 Z" fill="#AE72FF" /><path d="M1310 60 L1313 86 L1318 80 L1323 88 L1317 60 Z" fill="#8A4AE6" /><rect x="1302" y="20" width="16" height="44" rx="4" fill="#8A4AE6" /><rect x="1302" y="25" width="16" height="2" fill="#FFFFFF" fillOpacity="0.3" /></g>
              <g className="lr-bits">
                <g className="lr-bit" style={{ "--lr-bx": "62px", "--lr-by": "20px" } as React.CSSProperties}><rect x="602" y="64" width="7" height="7" rx="1.5" fill="#9EEC98" transform="rotate(20 602 64)" /></g>
                <g className="lr-bit" style={{ "--lr-bx": "36px", "--lr-by": "34px" } as React.CSSProperties}><rect x="628" y="50" width="7" height="7" rx="1.5" fill="#AE72FF" transform="rotate(50 628 50)" /></g>
                <g className="lr-bit" style={{ "--lr-bx": "-30px", "--lr-by": "32px" } as React.CSSProperties}><rect x="694" y="52" width="7" height="7" rx="1.5" fill="#FFFFFF" transform="rotate(15 694 52)" /></g>
                <g className="lr-bit" style={{ "--lr-bx": "-58px", "--lr-by": "18px" } as React.CSSProperties}><rect x="722" y="66" width="7" height="7" rx="1.5" fill="#9EEC98" transform="rotate(70 722 66)" /></g>
                <g className="lr-bit" style={{ "--lr-bx": "14px", "--lr-by": "44px" } as React.CSSProperties}><rect x="650" y="40" width="7" height="7" rx="1.5" fill="#D9C2FF" transform="rotate(35 650 40)" /></g>
                <g className="lr-bit" style={{ "--lr-bx": "-78px", "--lr-by": "36px" } as React.CSSProperties}><rect x="742" y="48" width="7" height="7" rx="1.5" fill="#AE72FF" transform="rotate(10 742 48)" /></g>
                <g className="lr-bit" style={{ "--lr-bx": "84px", "--lr-by": "38px" } as React.CSSProperties}><rect x="580" y="46" width="7" height="7" rx="1.5" fill="#FFFFFF" transform="rotate(40 580 46)" /></g>
                <g className="lr-bit" style={{ "--lr-bx": "-8px", "--lr-by": "50px" } as React.CSSProperties}><rect x="672" y="34" width="7" height="7" rx="1.5" fill="#9EEC98" transform="rotate(25 672 34)" /></g>
              </g>
              <g className="lr-sc">
                <g transform="translate(664 116) scale(1.05)">
                  <g className="lr-arm lr-arm-a"><path d="M-4.5 5 L-1.2 -50 Q0 -55 1.6 -50 L5.5 5 Z" fill="#F3EEF9" /><path d="M1 -50 L5 5" fill="none" stroke="#B5A6C9" strokeWidth="1.2" /><path d="M0.5 4 L7 24" fill="none" stroke="#FFFFFF" strokeWidth="5.5" strokeLinecap="round" /><ellipse cx="11" cy="37" rx="8.5" ry="12" fill="none" stroke="#FFFFFF" strokeWidth="5.5" transform="rotate(-14 11 37)" /></g>
                  <g className="lr-arm lr-arm-b"><g transform="scale(-1 1)"><path d="M-4.5 5 L-1.2 -50 Q0 -55 1.6 -50 L5.5 5 Z" fill="#F3EEF9" /><path d="M1 -50 L5 5" fill="none" stroke="#B5A6C9" strokeWidth="1.2" /><path d="M0.5 4 L7 24" fill="none" stroke="#FFFFFF" strokeWidth="5.5" strokeLinecap="round" /><ellipse cx="11" cy="37" rx="8.5" ry="12" fill="none" stroke="#FFFFFF" strokeWidth="5.5" transform="rotate(-14 11 37)" /></g></g>
                  <circle cx="0" cy="0" r="3.4" fill="#D9C2FF" /><circle cx="0" cy="0" r="1.2" fill="#3C1C54" />
                </g>
              </g>
            </svg>
            {/* the step names, in the steps' order, each under its own length (and its link, as on the old track) */}
            <ol className="lr-labels">
              {steps.map((step, k) => {
                const x = SLOTS[slotOf(k) - 1];
                if (!x) return null;
                return (
                  <li key={k} className={`lr-label${state(k)}`} data-step={k + 1} style={{ left: x.left, top: x.top, "--lr-drop": x.drop } as React.CSSProperties} aria-current={k === next ? "step" : undefined}>
                    <a href={step.href} aria-label={step.label}>
                      {step.title}
                    </a>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
