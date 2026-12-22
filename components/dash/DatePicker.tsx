"use client";

/* The dashboard's own date picker (owner's pick, 13 Dec 2026), replacing the browser's <input type="date"> box.
   Rebuilt from the redesign mock-up (Downloads/Dukkan-QA/redesign/wip/date-picker.js), whose motion is adapted from
   easyui's Date Picker (https://easyui.site/components/date-picker), MIT License, Copyright (c) 2026 Suraj Maurya; the
   full licence text is in licenses/easyui-LICENSE.txt. The same motion as the original, played with framer-motion:
   - the popover pops from the field's edge: opacity 0 → 1, scale .96 → 1 on a 520/38/0.7 spring; it opens above the field
     when there is no room under it, and leaves with opacity 0, scale .97 in 100 ms;
   - a month change slides the title and the day grid 24 px and cross-fades them (460/38/0.7), mirrored in Arabic;
   - the picked day's Lavender pill glides from the old day to the new one (a shared layout id, same spring), the number
     dips to .9 while pressed, and the popover closes 160 ms later, handing focus back to the field.
   Bastah's additions (as the mock-up): the purple palette, Arabic (right to left, the week starts on Saturday, Jordan's week)
   and English (from Sunday), a range mode for start / end pairs (two months side by side, the band between the days, a
   preview band while choosing the end), and a year / month grid (date of birth). Styles: components/dash/date-picker.css. */

import "./date-picker.css";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion, type Transition } from "framer-motion";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { jordanDayKey } from "../jordanTime";
import { usePrefs } from "../Prefs";

type Lang = "ar" | "en";

/* ---------- words ---------- */
const M_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const M_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const D_AR = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"]; /* from Sunday */
const D_AR_FULL = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const D_EN = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const WORDS = {
  ar: {
    pick: "اختر تاريخًا", start: "البداية", end: "النهاية", chooseDate: "اختر التاريخ", chooseDates: "اختر الفترة",
    prevMonth: "الشهر السابق", nextMonth: "الشهر التالي", earlierYears: "السنوات السابقة", laterYears: "السنوات التالية",
    prevYear: "السنة السابقة", nextYear: "السنة التالية", chooseYear: "اختر السنة", noDate: "لا يوجد تاريخ", clear: "مسح", today: "اليوم",
  },
  en: {
    pick: "Pick a date", start: "Start", end: "End", chooseDate: "Choose date", chooseDates: "Choose dates",
    prevMonth: "Previous month", nextMonth: "Next month", earlierYears: "Earlier years", laterYears: "Later years",
    prevYear: "Previous year", nextYear: "Next year", chooseYear: "Choose year", noDate: "No date", clear: "Clear", today: "Today",
  },
};
/* Saturday in Arabic (Jordan), Sunday in English */
const weekStart = (lang: Lang) => (lang === "ar" ? 6 : 0);
const monthName = (m: number, lang: Lang) => (lang === "ar" ? M_AR : M_EN)[m];
const title = (d: Date, lang: Lang) => `${monthName(d.getMonth(), lang)} ${d.getFullYear()}`;
const fmt = (d: Date, lang: Lang) =>
  lang === "ar" ? `${d.getDate()} ${M_AR[d.getMonth()]} ${d.getFullYear()}` : new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(d);
const fmtFull = (d: Date, lang: Lang) =>
  lang === "ar" ? `${D_AR_FULL[d.getDay()]} ${fmt(d, lang)}` : new Intl.DateTimeFormat("en-US", { dateStyle: "full" }).format(d);

/* ---------- dates (always local days, written YYYY-MM-DD like the browser's date box) ---------- */
const pad = (n: number) => (n < 10 ? "0" : "") + n;
const iso = (d: Date | null) => (d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : "");
function parse(s: string | null | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 ? d : null;
}
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function addMonths(d: Date, n: number) {
  const f = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate();
  return new Date(f.getFullYear(), f.getMonth(), Math.min(d.getDate(), last));
}
const first = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const same = (a: Date | null, b: Date | null) => !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
/* Jordan's day, wherever the browser is: the pages' limits and the server count by it */
export const todayD = () => parse(jordanDayKey(Date.now())) as Date;

/* ---------- motion (easyui's springs) ---------- */
const POP: Transition = { type: "spring", stiffness: 520, damping: 38, mass: 0.7 };
const CAL: Transition = { type: "spring", stiffness: 460, damping: 38, mass: 0.7 };
const NONE: Transition = { duration: 0 };
type Slide = { dir: number; rtl: boolean };
/* a page slides 24 px in the way time moves (mirrored right to left), and cross-fades; dir 0 swaps without moving */
const slide = {
  enter: ({ dir, rtl }: Slide) => ({ x: dir * 24 * (rtl ? -1 : 1), opacity: dir ? 0 : 1 }),
  center: { x: 0, opacity: 1 },
  exit: ({ dir, rtl }: Slide) => ({ x: -dir * 24 * (rtl ? -1 : 1), opacity: dir ? 0 : 1 }),
};

/* ---------- icons (the mock-up's own: calendar, chevron, caret) ---------- */
const CalIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4.5" width="18" height="16" rx="3" />
    <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
  </svg>
);
const Chev = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M15 18l-6-6 6-6" />
  </svg>
);
const Caret = () => (
  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 9l6 6 6-6" />
  </svg>
);

/* ====================================================================
   The calendar popover, shared by the single picker and the pair
   ==================================================================== */

type Phase = "start" | "end";
type CalendarProps = {
  lang: Lang;
  range: boolean;
  /** open on the years (date of birth) when nothing is picked yet */
  birth: boolean;
  from: Date | null;
  to: Date | null;
  phase: Phase;
  min: Date | null;
  max: Date | null;
  /** single: whether «مسح» / Clear is offered (false for a date that must stay set) */
  clearable?: boolean;
  /** the field (or the pair) the popover hangs from */
  anchor: () => HTMLElement | null;
  /** single: the day picked (null = cleared) */
  onSingle?: (d: Date | null) => void;
  /** range: the new start and end, and which one the next pick fills */
  onRange?: (from: Date | null, to: Date | null, phase: Phase) => void;
  onClose: (focusBack: boolean) => void;
  /** colours for the popover (its --dp-* variables, a font): a store's own colours on its pages (the popover is drawn
      outside the page's own elements, so it can't read their variables) */
  tone?: React.CSSProperties;
};

type Layer = "days" | "years" | "months";

function Calendar({ lang, range, birth, from, to, phase, min, max, clearable = true, anchor, onSingle, onRange, onClose, tone }: CalendarProps) {
  const w = WORDS[lang];
  const rtl = lang === "ar";
  const reduce = !!useReducedMotion();
  const pop = useRef<HTMLDivElement>(null);
  const group = useId();

  const off = useCallback((d: Date) => (!!min && d < min) || (!!max && d > max), [min, max]);
  const clampD = useCallback((d: Date) => (min && d < min ? min : max && d > max ? max : d), [min, max]);

  /* two months side by side for a pair on a wide enough screen, one otherwise */
  const [months, setMonths] = useState(() => (range && typeof window !== "undefined" && window.innerWidth >= 640 ? 2 : 1));
  useEffect(() => {
    if (!range) return;
    const onResize = () => setMonths(window.innerWidth >= 640 ? 2 : 1);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [range]);

  /* where it opens: on the field's day (or the end's, when the end is next), else today */
  const [init] = useState(() => {
    const t = todayD();
    const base = (phase === "end" && to) || from || clampD(t);
    let view = first(base);
    if (months === 2 && phase === "end" && to && !sameMonth(to, from || to)) view = first(addMonths(to, -1));
    /* date of birth: nothing picked yet, only past days allowed → the years first, about 25 years back */
    const birthStart = !range && !from && (birth || (!!max && max <= t && !min));
    const top = max ?? t;
    return { view, focus: base, layer: (birthStart ? "years" : "days") as Layer, yearBase: top.getFullYear() - 30, focusY: top.getFullYear() - 25 };
  });
  const [view, setView] = useState(init.view);
  const [layer, setLayer] = useState<Layer>(init.layer);
  const [yearBase, setYearBase] = useState(init.yearBase);
  const [focus, setFocus] = useState(init.focus);
  const [focusY, setFocusY] = useState(init.focusY);
  const [focusM, setFocusM] = useState(init.view.getMonth());
  const [dir, setDir] = useState(0);
  const [hover, setHover] = useState<Date | null>(null);
  /* moving the keyboard focus happens after the new page is drawn */
  const [focusTick, setFocusTick] = useState(0);
  const focusGrid = () => setFocusTick((n) => n + 1);

  /* ---------- the keys of the pages now in view (the ones sliding out have older keys) ---------- */
  const pageKey = (i: number) => (layer === "days" ? `d${iso(addMonths(view, i)).slice(0, 7)}` : layer === "years" ? `y${yearBase}` : `m${view.getFullYear()}`);
  const liveKeys = Array.from({ length: months }, (_, i) => pageKey(i));
  const isLive = (el: Element) => {
    const page = el.closest("[data-key]");
    return !page || liveKeys.includes(page.getAttribute("data-key") || "");
  };

  /* the keyboard focus goes to the one reachable day (or year / month) of the page now in view; the first time is on
     open, so the arrows work straight away */
  useEffect(() => {
    if (!focusTick) return;
    const el = pop.current;
    if (!el) return;
    for (const k of liveKeys) {
      const b = el.querySelector<HTMLElement>(`[data-key="${k}"] [tabindex="0"]`);
      if (b) {
        b.focus({ preventScroll: true });
        return;
      }
    }
    if (focusTick) el.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTick]);

  /* ---------- placing: under the field, above it when there is no room; it follows scrolling while open ---------- */
  const side = useRef<"top" | "bottom" | null>(null);
  const place = useCallback(() => {
    const a = anchor();
    const el = pop.current;
    if (!el) return true;
    if (!a || !a.isConnected || !a.offsetParent) return false;
    const r = a.getBoundingClientRect();
    const pw = el.offsetWidth, ph = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    if (!side.current) side.current = vw >= 640 && vh - r.bottom < ph + 12 && r.top >= ph + 12 ? "top" : "bottom";
    const top = side.current === "top" ? r.top - 8 - ph : r.bottom + 8;
    let left = rtl ? r.right - pw : r.left;
    left = Math.max(8, Math.min(left, vw - pw - 8));
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
    el.style.transformOrigin = `${side.current === "top" ? "bottom" : "top"} ${rtl ? "right" : "left"}`;
    return true;
  }, [anchor, rtl]);
  useLayoutEffect(() => {
    place();
  });
  useEffect(() => {
    let raf = 0;
    const follow = () => {
      if (!place()) {
        onClose(false);
        return;
      }
      raf = requestAnimationFrame(follow);
    };
    raf = requestAnimationFrame(follow);
    focusGrid();
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- Escape closes the calendar only (not a drawer behind it); a press outside closes it ---------- */
  const layerRef = useRef(layer);
  layerRef.current = layer;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (layerRef.current !== "days" && pop.current?.contains(document.activeElement)) {
        setLayer("days");
        setDir(1);
        focusGrid();
        return;
      }
      onClose(true);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (pop.current?.contains(t)) return;
      if (anchor()?.contains(t)) return;
      onClose(false);
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [anchor, onClose]);

  /* ---------- picking ---------- */
  const closeTimer = useRef<number>(0);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  /* a short beat, so the pill lands before the popover closes */
  const later = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      const a = document.activeElement;
      onClose(!a || a === document.body || !!pop.current?.contains(a));
    }, reduce ? 0 : 160);
  };
  const pick = (d: Date) => {
    if (off(d)) return;
    setFocus(d);
    if (!range) {
      onSingle?.(d);
      later();
      return;
    }
    if (phase === "start" || !from || d < from) {
      setHover(null);
      onRange?.(d, to && to < d ? null : to, "end");
      return;
    }
    setHover(null);
    onRange?.(from, d, "end");
    later();
  };

  const visible = (d: Date) => Array.from({ length: months }, (_, i) => addMonths(view, i)).some((m) => sameMonth(d, m));
  const moveFocus = (n: Date) => {
    const d = clampD(n);
    setFocus(d);
    if (!visible(d)) {
      const forward = d > view;
      setDir(forward ? 1 : -1);
      setView(first(forward ? addMonths(d, -(months - 1)) : d));
    }
    focusGrid();
  };
  const keepDay = (v: Date) => {
    const last = new Date(v.getFullYear(), v.getMonth() + 1, 0).getDate();
    return clampD(new Date(v.getFullYear(), v.getMonth(), Math.min(focus ? focus.getDate() : 1, last)));
  };
  const clampMonth = (v: Date) => (min && v < first(min) ? first(min) : max && v > first(max) ? first(max) : v);

  const step = (d: number) => {
    setDir(d);
    if (layer === "days") {
      const v = addMonths(view, d);
      setView(v);
      setFocus(keepDay(v));
    } else if (layer === "years") {
      setYearBase(yearBase + 12 * d);
      setFocusY(yearBase + 12 * d + (d > 0 ? 0 : 11));
    } else setView(new Date(view.getFullYear() + d, view.getMonth(), 1));
  };
  const toYears = () => {
    setLayer("years");
    setYearBase(view.getFullYear() - 6);
    setFocusY(view.getFullYear());
    setDir(-1);
    focusGrid();
  };
  const clear = () => {
    if (range) onRange?.(null, null, "start");
    else onSingle?.(null);
    focusGrid();
  };
  const goToday = () => {
    const t = todayD();
    const need = layer !== "days" || !sameMonth(t, view);
    if (need) setDir(t > view ? 1 : -1);
    setLayer("days");
    setView(first(t));
    pick(t);
  };

  /* what can be reached from here */
  let canPrev = true, canNext = true;
  if (layer === "days") {
    canPrev = !min || new Date(view.getFullYear(), view.getMonth(), 0) >= min;
    canNext = !max || new Date(view.getFullYear(), view.getMonth() + months, 1) <= max;
  } else if (layer === "years") {
    canPrev = !min || yearBase > min.getFullYear();
    canNext = !max || yearBase + 11 < max.getFullYear();
  } else {
    canPrev = !min || view.getFullYear() > min.getFullYear();
    canNext = !max || view.getFullYear() < max.getFullYear();
  }
  const navLabels = layer === "days" ? [w.prevMonth, w.nextMonth] : layer === "years" ? [w.earlierYears, w.laterYears] : [w.prevYear, w.nextYear];

  /* ---------- the keyboard ---------- */
  const onKeyDown = (e: React.KeyboardEvent) => {
    const tgt = e.target as HTMLElement;
    if (e.key === "Tab") {
      /* the focus stays in the calendar; leaving it at either end goes back to the field */
      const list = Array.from(pop.current?.querySelectorAll<HTMLButtonElement>("button") ?? []).filter((b) => !b.disabled && b.tabIndex >= 0 && b.offsetParent && isLive(b));
      const i = list.indexOf(tgt as HTMLButtonElement);
      if ((e.shiftKey && i <= 0) || (!e.shiftKey && i === list.length - 1)) {
        e.preventDefault();
        onClose(true);
      }
      return;
    }
    const flip = rtl ? -1 : 1;
    const day = tgt.closest<HTMLElement>("[data-d]");
    if (day) {
      const cur = parse(day.dataset.d)!;
      const col = (cur.getDay() - weekStart(lang) + 7) % 7;
      const n =
        e.key === "ArrowLeft" ? addDays(cur, -flip)
        : e.key === "ArrowRight" ? addDays(cur, flip)
        : e.key === "ArrowUp" ? addDays(cur, -7)
        : e.key === "ArrowDown" ? addDays(cur, 7)
        : e.key === "Home" ? addDays(cur, -col)
        : e.key === "End" ? addDays(cur, 6 - col)
        : e.key === "PageUp" ? addMonths(cur, e.shiftKey ? -12 : -1)
        : e.key === "PageDown" ? addMonths(cur, e.shiftKey ? 12 : 1)
        : null;
      if (!n) return;
      e.preventDefault();
      if (range && phase === "end" && from && !to) setHover(n > from ? clampD(n) : null);
      moveFocus(n);
      return;
    }
    const ym = tgt.closest<HTMLElement>("[data-y],[data-m]");
    if (ym) {
      const s = ({ ArrowLeft: -flip, ArrowRight: flip, ArrowUp: -3, ArrowDown: 3 } as Record<string, number>)[e.key];
      if (!s) return;
      e.preventDefault();
      if (layer === "years") {
        const y = Number(ym.dataset.y) + s;
        setFocusY(y);
        if (y < yearBase || y > yearBase + 11) {
          const d = y < yearBase ? -1 : 1;
          setDir(d);
          setYearBase(yearBase + 12 * d);
        }
      } else setFocusM(Math.max(0, Math.min(11, Number(ym.dataset.m) + s)));
      focusGrid();
    }
  };

  /* ---------- drawing ---------- */
  const t = todayD();
  const end = range && from ? to || (phase === "end" && hover && hover > from ? hover : null) : null;
  const preview = range && !to && !!end;
  /* the one day the keyboard lands on: the focused day if shown, else the 1st of the first month */
  const focusShown = layer === "days" && visible(focus);
  const tabDay = focusShown ? iso(focus) : iso(view);
  const sl: Slide = { dir, rtl };
  const tr = reduce ? NONE : CAL;

  const dayPage = (v: Date) => {
    const y = v.getFullYear(), m = v.getMonth(), dim = new Date(y, m + 1, 0).getDate();
    const offset = (new Date(y, m, 1).getDay() - weekStart(lang) + 7) % 7;
    return Array.from({ length: 42 }, (_, i) => {
      const n = i - offset + 1;
      if (n < 1 || n > dim) return <div key={i} className="dk-dp-cell" role="gridcell" />;
      const d = new Date(y, m, n), col = i % 7;
      const rs = col === 0 || n === 1, re = col === 6 || n === dim;
      const isS = same(d, from), isE = range && !isS && same(d, to);
      const o = off(d);
      const span = range && !!from && !!end && !same(from, end);
      const cell = ["dk-dp-cell", rs && "dk-dp-rs", re && "dk-dp-re", span && d > from! && d < end! && "dk-dp-band", span && isS && !re && "dk-dp-hs", span && same(d, end) && !rs && "dk-dp-he"].filter(Boolean).join(" ");
      const btn = ["dk-dp-day", o && "dk-dp-off", same(d, t) && "dk-dp-today", (isS || isE) && "dk-dp-sel", range && !to && phase === "end" && same(d, end) && "dk-dp-hov"].filter(Boolean).join(" ");
      const k = isS ? (range ? "s" : "sel") : isE ? "e" : null;
      return (
        <div key={i} className={cell} role="gridcell">
          <button
            type="button"
            className={btn}
            tabIndex={iso(d) === tabDay ? 0 : -1}
            data-d={iso(d)}
            aria-label={fmtFull(d, lang)}
            aria-disabled={o ? "true" : "false"}
            aria-selected={isS || isE}
            aria-current={same(d, t) ? "date" : undefined}
            onClick={() => pick(d)}
            onPointerEnter={() => {
              if (!range || phase !== "end" || !from || to) return;
              const h = o ? null : d;
              if (!same(h, hover)) setHover(h);
            }}
          >
            {k && <motion.span layoutId={`pill-${k}`} className="dk-dp-pill" transition={tr} />}
            <b>{n}</b>
          </button>
        </div>
      );
    });
  };
  const yearPage = () => {
    const cy = new Date().getFullYear(), sel = from?.getFullYear();
    const anyFocus = Array.from({ length: 12 }, (_, i) => yearBase + i).some((y) => y === focusY && !((min && y < min.getFullYear()) || (max && y > max.getFullYear())));
    let firstOn = !anyFocus;
    return Array.from({ length: 12 }, (_, i) => {
      const y = yearBase + i;
      const dis = !!((min && y < min.getFullYear()) || (max && y > max.getFullYear()));
      let tab = y === focusY && !dis;
      if (firstOn && !dis) {
        tab = true;
        firstOn = false;
      }
      return (
        <button
          key={y}
          type="button"
          data-y={y}
          disabled={dis}
          tabIndex={tab ? 0 : -1}
          className={["dk-dp-ymb", y === cy && "dk-dp-cur", y === sel && "dk-dp-sel"].filter(Boolean).join(" ")}
          onClick={() => {
            setView(new Date(y, view.getMonth(), 1));
            setFocusM(view.getMonth());
            setLayer("months");
            setDir(1);
            focusGrid();
          }}
        >
          {y}
        </button>
      );
    });
  };
  const monthPage = () => {
    const y = view.getFullYear();
    let firstOn = true;
    const dis = (m: number) => !!((min && new Date(y, m + 1, 0) < min) || (max && new Date(y, m, 1) > max));
    const anyFocus = !dis(focusM);
    return Array.from({ length: 12 }, (_, m) => {
      const d = dis(m);
      let tab = anyFocus ? m === focusM : false;
      if (!anyFocus && firstOn && !d) {
        tab = true;
        firstOn = false;
      }
      const sel = !!from && from.getFullYear() === y && from.getMonth() === m;
      return (
        <button
          key={m}
          type="button"
          data-m={m}
          disabled={d}
          tabIndex={tab ? 0 : -1}
          className={["dk-dp-ymb", sel && "dk-dp-sel"].filter(Boolean).join(" ")}
          onClick={() => {
            const v = clampMonth(new Date(y, m, 1));
            setView(v);
            setLayer("days");
            setFocus(keepDay(v));
            setDir(1);
            focusGrid();
          }}
        >
          {monthName(m, lang)}
        </button>
      );
    });
  };

  const arrow = rtl ? "←" : "→";
  const wk = Array.from({ length: 7 }, (_, i) => (lang === "ar" ? D_AR : D_EN)[(weekStart(lang) + i) % 7]);

  return (
    <motion.div
      ref={pop}
      className={`dk-dp-pop${preview ? " dk-dp-preview" : ""}`}
      role="dialog"
      aria-label={range ? w.chooseDates : w.chooseDate}
      dir={rtl ? "rtl" : "ltr"}
      style={{ left: -9999, top: 0, ...tone }}
      initial={reduce ? false : { opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1, transition: reduce ? NONE : POP }}
      exit={reduce ? { opacity: 0, transition: NONE } : { opacity: 0, scale: 0.97, transition: { duration: 0.1, ease: "easeOut" } }}
      onKeyDown={onKeyDown}
      onPointerLeave={() => hover && setHover(null)}
    >
      <LayoutGroup id={group}>
        <div className="dk-dp-months">
          {Array.from({ length: months }, (_, i) => {
            const v = addMonths(view, i);
            const key = pageKey(i);
            return (
              <div key={i} className="dk-dp-mon">
                <div className="dk-dp-head">
                  <button
                    type="button"
                    className={`dk-dp-nav${i > 0 ? " dk-dp-ghost" : ""}`}
                    data-dp="prev"
                    aria-label={navLabels[0]}
                    aria-hidden={i > 0 || undefined}
                    tabIndex={i > 0 ? -1 : undefined}
                    disabled={!canPrev}
                    onClick={() => step(-1)}
                  >
                    <Chev />
                  </button>
                  <div className="dk-dp-title" aria-live="polite">
                    <AnimatePresence custom={sl} initial={false}>
                      <motion.span key={key} className="dk-dp-tl" custom={sl} variants={slide} initial="enter" animate="center" exit="exit" transition={tr}>
                        {layer === "days" ? (
                          range ? (
                            title(v, lang)
                          ) : (
                            <button type="button" className="dk-dp-tbtn" aria-label={`${w.chooseYear}: ${title(v, lang)}`} onClick={toYears}>
                              {title(v, lang)}
                              <Caret />
                            </button>
                          )
                        ) : layer === "years" ? (
                          `${yearBase} - ${yearBase + 11}`
                        ) : (
                          <button type="button" className="dk-dp-tbtn" aria-label={w.chooseYear} onClick={toYears}>
                            {view.getFullYear()}
                            <Caret />
                          </button>
                        )}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                  <button
                    type="button"
                    className={`dk-dp-nav${i < months - 1 ? " dk-dp-ghost" : ""}`}
                    data-dp="next"
                    aria-label={navLabels[1]}
                    aria-hidden={i < months - 1 || undefined}
                    tabIndex={i < months - 1 ? -1 : undefined}
                    disabled={!canNext}
                    onClick={() => step(1)}
                  >
                    <Chev />
                  </button>
                </div>
                {layer === "days" && (
                  <div className="dk-dp-wk" aria-hidden="true">
                    {wk.map((d) => (
                      <span key={d}>{d}</span>
                    ))}
                  </div>
                )}
                <div className={`dk-dp-gw${layer === "days" ? "" : " dk-dp-tall"}`}>
                  <AnimatePresence custom={sl} initial={false}>
                    <motion.div
                      key={key}
                      data-key={key}
                      className={`dk-dp-page${layer === "days" ? "" : " dk-dp-ym"}`}
                      role="grid"
                      aria-label={layer === "days" ? title(v, lang) : undefined}
                      custom={sl}
                      variants={slide}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={tr}
                    >
                      {layer === "days" ? dayPage(v) : layer === "years" ? yearPage() : monthPage()}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            );
          })}
        </div>
      </LayoutGroup>
      <div className="dk-dp-foot">
        {range ? (
          <>
            <span className="dk-dp-sum" aria-live="polite">
              <b className={[!from && "dk-dp-empty", phase === "start" && "dk-dp-now"].filter(Boolean).join(" ")}>{from ? fmt(from, lang) : w.start}</b>
              <i>{arrow}</i>
              <b className={[!to && "dk-dp-empty", phase === "end" && "dk-dp-now"].filter(Boolean).join(" ")}>{to ? fmt(to, lang) : w.end}</b>
            </span>
            <button type="button" className="dk-dp-fb" disabled={!from && !to} onClick={clear}>
              {w.clear}
            </button>
          </>
        ) : (
          <>
            <span className="dk-dp-sum" aria-live="polite">
              <b className={from ? "" : "dk-dp-empty"}>{from ? fmt(from, lang) : w.noDate}</b>
            </span>
            {clearable && (
              <button type="button" className="dk-dp-fb" disabled={!from} onClick={clear}>
                {w.clear}
              </button>
            )}
            {!off(t) && (
              <button type="button" className="dk-dp-fb" onClick={goToday}>
                {w.today}
              </button>
            )}
          </>
        )}
      </div>
    </motion.div>
  );
}

/* the portal only after the page is on the screen (the server has no document) */
function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/* ====================================================================
   DatePicker: one date, in place of <input type="date">
   ==================================================================== */

export type DatePickerProps = {
  /** the date as YYYY-MM-DD, or "" for none (the browser's date box's own format) */
  value: string;
  onChange: (value: string) => void;
  /** YYYY-MM-DD limits, as on the date box */
  min?: string;
  max?: string;
  /** a hidden field of this name carries the value, so plain forms still send it */
  name?: string;
  id?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  lang?: Lang;
  /** "birth": opens on the years (about 25 years back) while nothing is picked */
  mode?: "date" | "birth";
  /** false: the date cannot be emptied (no «مسح» / Clear, Delete does nothing), for a date that must stay set */
  clearable?: boolean;
  /** classes for the field (a page's usual input look applies over the default one) */
  className?: string;
  /** without it the field is named by its <label htmlFor={id}>, and the date shown is read out as its description */
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  /** the popover's colours (see CalendarProps tone): a store page passes its own */
  tone?: React.CSSProperties;
};

export function DatePicker({
  value, onChange, min, max, name, id, disabled, required, placeholder, lang: langProp, mode = "date", clearable = true, className = "",
  "aria-label": ariaLabel, "aria-describedby": describedBy, "aria-invalid": invalid, tone,
}: DatePickerProps) {
  const prefs = usePrefs();
  const lang: Lang = langProp ?? (prefs.lang === "en" ? "en" : "ar");
  const w = WORDS[lang];
  const mounted = useMounted();
  const field = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const d = parse(value);
  /* named by a <label> (no aria-label): the label gives the name, and the date shown is read as the description */
  const shown = useId();
  const described = (ariaLabel ? [describedBy] : [shown, describedBy]).filter(Boolean).join(" ") || undefined;

  const close = useCallback((focusBack: boolean) => {
    setOpen(false);
    if (focusBack) field.current?.focus({ preventScroll: true });
  }, []);
  const anchor = useCallback(() => field.current, []);

  return (
    <>
      <button
        ref={field}
        type="button"
        id={id}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel ? `${ariaLabel}${d ? `: ${fmtFull(d, lang)}` : ""}` : undefined}
        aria-describedby={described}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        className={`dk-dp-field${open ? " dk-dp-act" : ""}${d ? "" : " dk-dp-ph"} ${className}`}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          } else if (clearable && (e.key === "Delete" || e.key === "Backspace")) {
            e.preventDefault();
            onChange("");
          }
        }}
      >
        <CalIcon />
        <span id={shown}>{d ? fmt(d, lang) : placeholder || w.pick}</span>
      </button>
      {name && <input type="hidden" name={name} value={value} />}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <Calendar
                key="cal"
                lang={lang}
                range={false}
                birth={mode === "birth"}
                from={d}
                to={null}
                phase="start"
                min={parse(min)}
                max={parse(max) ?? (mode === "birth" ? todayD() : null)}
                clearable={clearable}
                anchor={anchor}
                onSingle={(x) => onChange(iso(x))}
                onClose={close}
                tone={tone}
              />
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}

/* ====================================================================
   DateRangePicker: a start and an end, in place of two date boxes
   ==================================================================== */

export type DateRangePickerProps = {
  /** YYYY-MM-DD or "" */
  start: string;
  end: string;
  onChange: (range: { start: string; end: string }) => void;
  min?: string;
  max?: string;
  /** hidden fields of these names carry the two dates for plain forms */
  names?: { start?: string; end?: string };
  ids?: { start?: string; end?: string };
  /** the two fields' names for screen readers (default «البداية» / «النهاية») */
  labels?: { start?: string; end?: string };
  disabled?: boolean;
  lang?: Lang;
  /** classes for the row holding the two fields */
  className?: string;
  /** classes for each field */
  fieldClassName?: string;
};

export function DateRangePicker({ start, end, onChange, min, max, names, ids, labels, disabled, lang: langProp, className = "", fieldClassName = "" }: DateRangePickerProps) {
  const prefs = usePrefs();
  const lang: Lang = langProp ?? (prefs.lang === "en" ? "en" : "ar");
  const w = WORDS[lang];
  const mounted = useMounted();
  const row = useRef<HTMLDivElement>(null);
  const fa = useRef<HTMLButtonElement>(null);
  const fb = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("start");
  /* the field the focus goes back to when it closes */
  const last = useRef<"start" | "end">("start");
  const from = parse(start);
  let to = parse(end);
  if (from && to && to < from) to = null;

  const close = useCallback((focusBack: boolean) => {
    setOpen(false);
    if (focusBack) (last.current === "end" ? fb : fa).current?.focus({ preventScroll: true });
  }, []);
  const anchor = useCallback(() => row.current, []);

  /* a press on the field that is not the next one to fill makes it the next; a press on the same one closes */
  const press = (which: Phase) => {
    last.current = which;
    if (open) {
      if (which !== phase) setPhase(which === "start" ? "start" : from ? "end" : "start");
      else close(false);
      return;
    }
    setPhase(which === "end" && from ? "end" : "start");
    setOpen(true);
  };

  const fieldFor = (which: Phase) => {
    const d = which === "start" ? from : to;
    const ref = which === "start" ? fa : fb;
    const label = (which === "start" ? labels?.start : labels?.end) ?? (which === "start" ? w.start : w.end);
    return (
      <button
        ref={ref}
        type="button"
        id={which === "start" ? ids?.start : ids?.end}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}${d ? `: ${fmtFull(d, lang)}` : ""}`}
        className={`dk-dp-field${open && phase === which ? " dk-dp-act" : ""}${d ? "" : " dk-dp-ph"} ${fieldClassName}`}
        onClick={() => press(which)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
            e.preventDefault();
            if (!open) press(which);
          } else if (e.key === "Delete" || e.key === "Backspace") {
            e.preventDefault();
            onChange(which === "start" ? { start: "", end } : { start, end: "" });
          }
        }}
      >
        <CalIcon />
        <span>{d ? fmt(d, lang) : which === "start" ? w.start : w.end}</span>
      </button>
    );
  };

  return (
    <div ref={row} className={`dk-dp-range ${className}`}>
      {fieldFor("start")}
      {fieldFor("end")}
      {names?.start && <input type="hidden" name={names.start} value={start} />}
      {names?.end && <input type="hidden" name={names.end} value={end} />}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <Calendar
                key="cal"
                lang={lang}
                range
                birth={false}
                from={from}
                to={to}
                phase={phase}
                min={parse(min)}
                max={parse(max)}
                anchor={anchor}
                onRange={(f, t, p) => {
                  setPhase(p);
                  if (f && t) last.current = "end";
                  onChange({ start: iso(f), end: iso(t) });
                }}
                onClose={close}
              />
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
