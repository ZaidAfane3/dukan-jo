"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LEVEL_NAMES, type ShipLevel } from "./diwan/platformSettings";
import { speedKey, speedName, type SpeedOffer } from "./safeOrder";

/* Bastah Ship's delivery speeds as every page draws them (docs/ship-options-spec.md; the look is the redesign mock-up's
   section 30): the speed's picture (two-tone, the icon rule: the --icon-line stroke and one --icon-tint shape, no tile), its
   badge in Diwan's lists, a number that counts up to a new price, and the customer's choice of speed (radio cards with
   a highlight that slides to the one picked). The motion lives in app/globals.css ("delivery speeds"). */

/** The speed's picture: a truck for standard and express (express with speed lines), a clock for same day. `store`: in
    a store's checkout, drawn in the store's own colours instead of Bastah's. */
export function SpeedArt({ level, width = 64, store = false }: { level: ShipLevel; width?: number; store?: boolean }) {
  const h = Math.round((width * 44) / 64);
  const tone = store ? " spd-cur" : "";
  if (level === "sameDay")
    return (
      <svg className={`spd-svg spd-clock${tone}`} viewBox="0 0 64 44" width={width} height={h} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle className="spd-tn" cx="32" cy="23" r="15" />
        <circle cx="32" cy="23" r="15" />
        <path d="M32 10.5v2.5M44.5 23H42M32 35.5V33M19.5 23H22" />
        <path className="spd-hh" d="M32 23v-7" />
        <path className="spd-mh" d="M32 23h9" />
        <circle cx="32" cy="23" r="1.6" fill="currentColor" stroke="none" />
        <path className="spd-ray" d="M52 9l3-3M54 16h4M12 9L9 6M10 16H6" />
      </svg>
    );
  const fast = level === "express";
  return (
    <svg className={`spd-svg spd-truck${fast ? " fast" : ""}${tone}`} viewBox="0 0 64 44" width={width} height={h} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path className="spd-road" d="M2 41H62" />
      {fast && (
        <>
          <path className="spd-ln" d="M1 15h9" />
          <path className="spd-ln l2" d="M3 22h8" />
          <path className="spd-ln l3" d="M1 29h7" />
        </>
      )}
      <g className="spd-body">
        <path className="spd-tn" d="M13 9h25v24H13Z" />
        <path d="M13 9h25v24H13Z" />
        <path d="M38 17h9.5a2 2 0 0 1 1.5.7l6.5 7.6a2 2 0 0 1 .5 1.3V33H38" />
        <path d="M42 21h5l3.5 4H42Z" />
      </g>
      <g className="spd-wh">
        <circle cx="21" cy="34.5" r="4.5" fill="#fff" />
        <path d="M21 31v7" />
      </g>
      <g className="spd-wh">
        <circle cx="48" cy="34.5" r="4.5" fill="#fff" />
        <path d="M48 31v7" />
      </g>
    </svg>
  );
}

/** A small lock (standard can't be switched off) and a small clock (a speed's time), two-tone */
export const LockMark = () => (
  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M6 11h12v9H6Z" fill="var(--icon-tint)" />
    <path d="M6 11h12v9H6Z" />
    <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
  </svg>
);
export const ClockMark = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
    <circle cx="12" cy="12" r="9" fill="var(--icon-tint)" stroke="none" />
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

/** A speed's name as a badge in Diwan's lists: standard quiet, express tinted, same day dark (it goes out today) */
export function SpeedBadge({ level, lang }: { level: ShipLevel; lang: "en" | "ar" }) {
  const tone = level === "sameDay" ? "bg-brand-deep text-white" : level === "express" ? "bg-lavender-tint text-fg" : "bg-soft text-muted";
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full py-[3px] pe-2.5 ps-2 text-[11.5px] font-bold ${tone}`}>
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 ${level === "standard" ? "rtl:-scale-x-100" : ""}`}>
        {level === "sameDay" ? <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></> : level === "express" ? <path d="M13 3 5 13.5h6L10 21l8-10.5h-6Z" /> : <path d="M3 12h13M12 7l5 5-5 5" />}
      </svg>
      {LEVEL_NAMES[level][lang]}
    </span>
  );
}

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** A number that counts to its new value (about half a second, easing out) whenever it changes, or from `from` each time
    `replay` changes (a speed just picked counts up from 0). With reduced motion it just changes. */
export function CountUp({ value, format, from, replay }: { value: number; format: (n: number) => string; from?: number; replay?: unknown }) {
  const [shown, setShown] = useState(value);
  const last = useRef(value);
  const first = useRef(true);
  useEffect(() => {
    const start = first.current ? value : from ?? last.current;
    first.current = false;
    last.current = value;
    if (reduced() || start === value) return setShown(value);
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 500);
      setShown(start + (value - start) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, replay]);
  return <>{format(shown)}</>;
}

/** The customer's choice of speed: one radio card per speed his city can have, «عادي · 3.000 د.أ · خلال 2–3 أيام عمل»
    with its picture, and a highlight that slides to the one picked. Native radios, so the arrow keys move between them
    and a screen reader reads one group. `store`: inside a store's checkout (its colours, through CSS variables); else
    Bastah's own (the merchant's preview of it). `price` writes a speed's price ("Free" included). The options are
    Bastah Ship's speeds, or a merchant's own courier options (their own names; `value` is safeOrder speedKey). */
export function SpeedChoice({ options, value, onChange, lang, price, label, id, store = false }: { options: SpeedOffer[]; value: string; onChange: (v: string) => void; lang: "en" | "ar"; price: (o: SpeedOffer) => string; label: string; id?: string; store?: boolean }) {
  const name = useId();
  const k = Math.max(0, options.findIndex((o) => speedKey(o) === value));
  const hl = store ? "border-[1.5px] border-[var(--sf-primary)] bg-[color-mix(in_srgb,var(--sf-primary)_12%,var(--sf-bg))]" : "border-[1.5px] border-primary bg-[color-mix(in_srgb,rgb(var(--lavender-tint))_55%,#fff)]";
  const line = store ? "border-sf-text/15" : "border-fg/10";
  const dotOn = store ? "border-[var(--sf-primary)] after:bg-[var(--sf-primary)]" : "border-primary after:bg-primary";
  const dotOff = store ? "border-sf-text/30" : "border-control";
  return (
    <div id={id} role="radiogroup" aria-label={label} tabIndex={-1} className="relative grid gap-2 outline-none" style={{ ["--k" as string]: k }}>
      <span aria-hidden className={`spd-hl pointer-events-none absolute inset-x-0 top-0 h-14 rounded-2xl ${hl}`} />
      {options.map((o) => {
        const on = speedKey(o) === value;
        const time = o.time[lang];
        return (
          <label key={speedKey(o)} className={`spd-opt relative flex h-14 cursor-pointer items-center gap-2.5 rounded-2xl border px-3 transition-colors duration-300 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${on ? "on border-transparent" : line}`}>
            <input type="radio" name={name} value={speedKey(o)} checked={on} onChange={() => onChange(speedKey(o))} className="sr-only" />
            <i aria-hidden className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.6px] transition-colors duration-300 after:h-2 after:w-2 after:rounded-full after:transition-transform after:duration-300 after:content-[''] ${on ? `${dotOn} after:scale-100` : `${dotOff} after:scale-0`}`} />
            <span className="line-clamp-2 min-w-0 flex-1 text-[12.5px] leading-snug opacity-90">
              <b className="text-[13px] font-bold"><bdi>{speedName(o, lang)}</bdi></b> · <bdi className="font-semibold">{price(o)}</bdi>{time && <> · <bdi>{time}</bdi></>}
            </span>
            <SpeedArt level={o.level} width={38} store={store} />
          </label>
        );
      })}
    </div>
  );
}

/** An hour of the day as the same-day cut-off reads it (Jordan time): "1 pm" / «1 ظهرًا» */
export function hourWords(h: number, lang: "en" | "ar"): string {
  const n = h % 12 === 0 ? 12 : h % 12;
  if (lang === "en") return `${n} ${h >= 12 ? "pm" : "am"}`;
  return `${n} ${h < 12 ? "صباحًا" : h < 16 ? "ظهرًا" : h < 19 ? "عصرًا" : "مساءً"}`;
}
