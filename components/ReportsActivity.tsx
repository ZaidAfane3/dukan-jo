"use client";

/* «نشاط متجرك» / "Your store's activity", the Reports page's activity card (components/Reports.tsx), from the mock-up's
   wip/heatmap.js. That file is based on easyui ActivityHeatmap, MIT License, Copyright (c) 2026 Suraj Maurya
   (https://github.com/Surajmaurya1/easyui, src/components/ui/ActivityHeatmap.tsx + src/lib/chart-primitives.tsx); the
   licence is in licenses/easyui-LICENSE.txt.

   Two views: the calendar (one cell a day, Saturday-first weeks as in Jordan, as many weeks as fit the card, up to 26:
   about 6 months), and by hour (the last 30 days, a row per weekday, a column per hour). Three measures: the store's
   orders (every order placed, card or CliQ test orders left out: storeNumbers.ts), its sales (what the orders that count
   as sales brought in) and its visits (counted by the server: server/storeVisits.ts). Cells take 5 shades of the brand
   Lavender by quarters of the non-empty values. Hover, tap or the arrow keys show a cell's value in a tooltip that follows
   on a spring, with a ring around the cell (and, by hour, its row and column lit); Esc lets go. The cells come in one
   after another when the card opens or a switch changes, unless the visitor asked for less motion. */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { reportsCopy } from "./reportsContent";
import { firstSale, fromFils, isTestOrder, orderAt, orderSplit, type CountedOrder } from "./storeNumbers";
import { dayNumberStart, jordanDayNumber, jordanParts, dateText, monthName, weekdayName, keyOfDayNumber } from "./jordanTime";
import { jodText, MERCHANT_MONEY } from "./moneyText";
import { EmptyState } from "./dash/EmptyState";

const DAY = 86_400_000;
const MIX = [0, 28, 52, 76, 100];
/* Saturday: the Jordanian week */
const WEEK_START = 6;
/* the hours view's rows, Saturday to Friday, as weekdays (Sunday 0) */
const ROW_WD = [6, 0, 1, 2, 3, 4, 5];

export type Metric = "orders" | "sales" | "visits";
type Mode = "calendar" | "hours";

/** What the card draws: each day's orders, net sales and visits (by day number: days since 1 Jan 1970 of the Jordan
    date, jordanTime.ts), and the last 30 days by Jordan weekday and hour. visits null: not counted for this store (not
    signed in, or the tour). */
export type ActivityData = {
  today: number;
  days: Record<Metric, Map<number, number>>;
  hours: Record<Metric, number[][]>;
  visitsKnown: boolean;
};

/** The day number of a moment's Jordan date */
export const dayNumber = (d: Date) => jordanDayNumber(d.getTime());
/* Sunday 0 (day 0, 1 Jan 1970, was a Thursday) */
const weekday = (day: number) => (((day + 4) % 7) + 7) % 7;
const grid = () => Array.from({ length: 7 }, () => Array<number>(24).fill(0));

/** The card's numbers from the store's orders and the server's visits (history: each day's visits, Jordan dates;
    weekHours: the last 30 days' visits by weekday and hour). The card is a rolling view of the last days, whatever
    period the page shows (owner, 20 Dec 2026, R34): an order is judged (a test order or not) as it stood at the end of
    the Jordan day it was placed on, so a past day never changes, whichever period is picked. */
export function activityData(orders: CountedOrder[], history: { day: string; visits: number }[] | null, weekHours: number[][] | null, now: Date): ActivityData {
  const today = dayNumber(now);
  const days: ActivityData["days"] = { orders: new Map(), sales: new Map(), visits: new Map() };
  const hours: ActivityData["hours"] = { orders: grid(), sales: grid(), visits: weekHours?.length === 7 ? weekHours.map((r) => r.slice(0, 24)) : grid() };
  const add = (m: Map<number, number>, k: number, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  /* sales are added up in whole fils (storeNumbers.ts orderSplit: net sales) and turned into JOD at the end; each order
     counts on the day it was placed, its sale on the day its money counts on (firstSale) */
  for (const o of orders) {
    if (!o.created) continue;
    const at = jordanParts(o.created);
    const day = jordanDayNumber(o.created);
    if (day <= today && !isTestOrder(orderAt(o, dayNumberStart(day + 1)))) {
      add(days.orders, day, 1);
      /* by hour: the last 30 days, today included */
      if (day > today - 30) hours.orders[at.wd][at.h] += 1;
    }
    /* the day it became a sale, whatever it is now (a sale stays a sale on its day: storeNumbers.ts firstSale, as the
       chart, the KPI and the Sales file), so a past day never changes after a later refund or cancel */
    const t = firstSale(o);
    if (t === null || !(t > 0)) continue;
    const sday = jordanDayNumber(t);
    if (sday > today) continue;
    const sale = orderSplit(o).net;
    if (sale) add(days.sales, sday, sale);
    if (sday > today - 30) {
      const sat = jordanParts(t);
      hours.sales[sat.wd][sat.h] += sale;
    }
  }
  for (const [k, v] of days.sales) days.sales.set(k, fromFils(v));
  hours.sales = hours.sales.map((row) => row.map(fromFils));
  for (const h of history ?? []) {
    const t = Date.parse(`${h.day}T00:00:00Z`);
    if (Number.isFinite(t)) days.visits.set(Math.floor(t / DAY), h.visits);
  }
  return { today, days, hours, visitsKnown: !!history };
}

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/* A tiny spring for the tooltip (stiffness 520, damping 42, mass .6, as in the original) */
function makeSpring(apply: (x: number, y: number) => void) {
  const s = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, raf: 0, last: 0 };
  const step = (now: number) => {
    const dt = Math.min(0.032, (now - (s.last || now)) / 1000);
    s.last = now;
    const k = 520, c = 42, m = 0.6, n = 4;
    for (let i = 0; i < n; i++) {
      const h = dt / n;
      s.vx += ((-k * (s.x - s.tx) - c * s.vx) / m) * h;
      s.vy += ((-k * (s.y - s.ty) - c * s.vy) / m) * h;
      s.x += s.vx * h;
      s.y += s.vy * h;
    }
    apply(s.x, s.y);
    if (Math.abs(s.x - s.tx) + Math.abs(s.y - s.ty) + Math.abs(s.vx) + Math.abs(s.vy) > 0.3) s.raf = requestAnimationFrame(step);
    else {
      s.x = s.tx;
      s.y = s.ty;
      apply(s.x, s.y);
      s.raf = 0;
    }
  };
  return {
    jump(x: number, y: number) {
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      s.x = s.tx = x;
      s.y = s.ty = y;
      s.vx = s.vy = 0;
      apply(x, y);
    },
    to(x: number, y: number) {
      s.tx = x;
      s.ty = y;
      if (reducedMotion()) return this.jump(x, y);
      if (!s.raf) {
        s.last = 0;
        s.raf = requestAnimationFrame(step);
      }
    },
    stop() {
      cancelAnimationFrame(s.raf);
    },
  };
}

/** A segmented switch with a thumb that slides under the chosen option; arrow keys move along it */
// PARITY: use Pill
export function Seg<T extends string>({ label, options, value, onPick, rtl }: { label: string; options: [T, string][]; value: T; onPick: (v: T) => void; rtl: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);
  const place = useCallback(() => {
    const b = box.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
    if (b) setThumb({ left: b.offsetLeft, width: b.offsetWidth });
  }, []);
  useLayoutEffect(place, [place, value, options]);
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(place);
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [place]);
  const keys = (e: React.KeyboardEvent) => {
    const i = options.findIndex(([v]) => v === value);
    const fwd = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    if (e.key !== fwd && e.key !== back) return;
    e.preventDefault();
    const next = options[(i + (e.key === fwd ? 1 : -1) + options.length) % options.length][0];
    onPick(next);
    requestAnimationFrame(() => box.current?.querySelector<HTMLButtonElement>(`[data-v="${next}"]`)?.focus());
  };
  return (
    <div ref={box} className="rp-seg" role="radiogroup" aria-label={label} onKeyDown={keys}>
      <i aria-hidden style={thumb ? { left: thumb.left, width: thumb.width } : { opacity: 0 }} />
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" data-v={v} aria-checked={v === value} tabIndex={v === value ? 0 : -1} onClick={() => v !== value && onPick(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

type Cell = { c: number; r: number; v: number; day?: number; title: string };

/* `start`: the view it opens on (Report sections' «أوقات الذروة» opens by hour); `help`: a «?» beside its title */
export function ReportsActivity({ data, lang, campaignsHref, start = "calendar", help }: { data: ActivityData; lang: "ar" | "en"; campaignsHref: string; start?: Mode; help?: React.ReactNode }) {
  const w = reportsCopy[lang].heat;
  const rtl = lang === "ar";
  const [mode, setMode] = useState<Mode>(start);
  const [metric, setMetric] = useState<Metric>("orders");
  const [active, setActive] = useState<{ c: number; r: number } | null>(null);
  /* the entrance plays once per view; resizes and hovers draw without it */
  const [entrance, setEntrance] = useState(0);
  const [animate, setAnimate] = useState(true);
  const body = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = body.current;
    if (!el) return;
    setWidth(Math.round(el.clientWidth));
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const nw = Math.round(el.clientWidth);
      setWidth((old) => {
        if (nw && Math.abs(nw - old) > 1) {
          setActive(null);
          return nw;
        }
        return old;
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    setAnimate(!reducedMotion());
    const t = window.setTimeout(() => setAnimate(false), 1400);
    return () => window.clearTimeout(t);
  }, [entrance]);

  const pick = (next: { mode?: Mode; metric?: Metric }) => {
    if (next.mode) setMode(next.mode);
    if (next.metric) setMetric(next.metric);
    setActive(null);
    setEntrance((n) => n + 1);
  };

  const count = (n: number) => (metric === "sales" ? jodText(n, lang, MERCHANT_MONEY) : w.count(n, metric));
  const dayTitle = (day: number) => {
    const key = keyOfDayNumber(day);
    const wd = weekdayName(weekday(day), lang, !rtl);
    return rtl ? `${wd} ${dateText(key, lang, "dayMonth")}` : `${wd}, ${dateText(key, lang, "monthNameShort")} ${Number(key.slice(8))}`;
  };

  /* the grid for this width: label room, cell size, which cells, the shade of each value */
  const M = useMemo(() => {
    const W = width || 600;
    const hours = mode === "hours";
    const narrow = W < 440;
    const LW = hours ? (rtl ? (narrow ? 40 : 50) : narrow ? 30 : 36) : rtl ? (narrow ? 34 : 44) : narrow ? 22 : 30;
    const TOP = 18;
    const gap = hours ? (narrow ? 2 : 3) : 3;
    const innerW = Math.max(40, W - LW);
    const weeks = 26;
    const cols = hours ? 24 : clamp(Math.min(weeks, Math.floor((innerW + gap) / (11 + gap))), 4, weeks);
    const cell = (innerW - (cols - 1) * gap) / cols;
    /* cells fill the card's width; their height stays 10 (11) to 22 px so the card isn't tall */
    const ch = hours ? clamp(cell, 10, 22) : clamp(cell, 11, 22);
    const cells: Cell[] = [];
    let first = 0;
    if (hours) {
      const mx = data.hours[metric];
      for (let r = 0; r < 7; r++) for (let c = 0; c < 24; c++) cells.push({ c, r, v: metric === "visits" && !data.visitsKnown ? 0 : mx[ROW_WD[r]][c], title: `${weekdayName(ROW_WD[r], lang)} · ${w.hourLong(c)}` });
    } else {
      const src = data.days[metric];
      const END = data.today;
      const lastColStart = END - ((weekday(END) - WEEK_START + 7) % 7);
      first = lastColStart - (cols - 1) * 7;
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < 7; r++) {
          const day = first + c * 7 + r;
          if (day > END) continue;
          cells.push({ c, r, v: src.get(day) ?? 0, day, title: dayTitle(day) });
        }
    }
    const nz = cells.filter((x) => x.v > 0).map((x) => x.v).sort((a, b) => a - b);
    const q = (p: number) => (nz.length ? nz[Math.min(nz.length - 1, Math.floor(p * nz.length))] : 0);
    const t1 = q(0.25), t2 = q(0.5), t3 = q(0.75);
    const level = (v: number) => (v <= 0 ? 0 : v <= t1 ? 1 : v <= t2 ? 2 : v <= t3 ? 3 : 4);
    const total = cells.reduce((s, x) => s + x.v, 0);
    const best = cells.reduce<Cell | null>((b, x) => (!b || x.v > b.v ? x : b), null);
    const byKey = new Map(cells.map((x) => [`${x.c}:${x.r}`, x]));
    /* x of a column, mirrored in Arabic: time runs right to left, newest on the left, labels on the right */
    const gx = (c: number) => (rtl ? 0 : LW) + (rtl ? cols - 1 - c : c) * (cell + gap);
    const gy = (r: number) => TOP + r * (ch + gap);
    return { hours, narrow, LW, TOP, gap, cols, cell, ch, cells, first, level, total, best, byKey, gx, gy, width: W, svgH: TOP + 7 * ch + 6 * gap + 2 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, mode, metric, data, lang]);

  /* the line above the grid: the total and the span, the busiest weekday (calendar) and the peak cell */
  const summary = useMemo(() => {
    const m = M;
    const side = m.best && m.best.v > 0 ? `${w.peak}${m.best.title} · ${count(m.best.v)}` : "";
    if (m.hours) {
      /* the best 2-hour window of the week, for the offers tip */
      let win = { v: -1, r: 0, c: 0 };
      for (let r = 0; r < 7; r++)
        for (let c = 0; c < 23; c++) {
          const s = (m.byKey.get(`${c}:${r}`)?.v ?? 0) + (m.byKey.get(`${c + 1}:${r}`)?.v ?? 0);
          if (s > win.v) win = { v: s, r, c };
        }
      return { main: `${count(m.total)} ${w.last30}`, side, win };
    }
    const months = m.cols >= 8 ? Math.round(m.cols / 4.345) : 0;
    const span = months ? w.lastMonths(months) : w.lastWeeks(m.cols);
    const perWd = [0, 0, 0, 0, 0, 0, 0];
    m.cells.forEach((x) => (perWd[weekday(x.day ?? 0)] += x.v));
    const bwd = perWd.indexOf(Math.max(...perWd));
    return { main: `${count(m.total)} ${span} · ${w.busiestDay}${weekdayName(bwd, lang)}`, side, win: null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [M, lang]);

  /* ---------- hover, tap and keys ---------- */
  const tip = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const spring = useRef<ReturnType<typeof makeSpring> | null>(null);
  const shown = useRef(false);
  useEffect(() => {
    spring.current = makeSpring((x, y) => {
      if (tip.current) tip.current.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    });
    return () => spring.current?.stop();
  }, []);
  const activeCell = active ? M.byKey.get(`${active.c}:${active.r}`) ?? null : null;
  /* the tooltip keeps inside the card, above the cell when there is room, else below it */
  useLayoutEffect(() => {
    const t = tip.current;
    if (!activeCell || !t || !wrap.current) {
      shown.current = false;
      return;
    }
    const gx = M.gx(activeCell.c);
    const gy = M.gy(activeCell.r);
    const tw = t.offsetWidth || 130;
    const th = t.offsetHeight || 52;
    let tx = clamp(gx + M.cell / 2 - tw / 2, 0, Math.max(0, M.width - tw));
    let ty = gy - th - 12;
    const box = wrap.current.getBoundingClientRect();
    const pad = 8;
    tx = clamp(tx, pad - box.left, Math.max(pad - box.left, window.innerWidth - pad - tw - box.left));
    if (box.top + gy - pad < th + 12) ty = gy + M.ch + 8;
    if (!shown.current) {
      spring.current?.jump(tx, ty);
      shown.current = true;
    } else spring.current?.to(tx, ty);
  }, [activeCell, M]);

  const locate = (e: React.PointerEvent<SVGRectElement>) => {
    const svg = (e.currentTarget.ownerSVGElement ?? e.currentTarget) as SVGSVGElement;
    const box = svg.getBoundingClientRect();
    const px = e.clientX - box.left - (rtl ? 0 : M.LW);
    const vc = Math.floor(px / (M.cell + M.gap));
    const c = rtl ? M.cols - 1 - vc : vc;
    const r = Math.floor((e.clientY - box.top - M.TOP) / (M.ch + M.gap));
    if (vc < 0 || r < 0 || vc >= M.cols || r > 6 || !M.byKey.has(`${c}:${r}`)) return setActive(null);
    if (!active || active.c !== c || active.r !== r) setActive({ c, r });
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setActive(null);
    /* arrows move on screen: in Arabic, right goes back in time */
    const right = e.key === "ArrowRight";
    const left = e.key === "ArrowLeft";
    const dc = right ? (rtl ? -1 : 1) : left ? (rtl ? 1 : -1) : 0;
    const dr = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!dc && !dr) return;
    e.preventDefault();
    if (!active) {
      const last = M.cells[M.cells.length - 1];
      return setActive(M.hours ? { c: 0, r: 0 } : { c: last.c, r: last.r });
    }
    const next = { c: clamp(active.c + dc, 0, M.cols - 1), r: clamp(active.r + dr, 0, 6) };
    if (M.byKey.has(`${next.c}:${next.r}`)) setActive(next);
  };
  /* a tap elsewhere on the page lets go of the chosen cell */
  useEffect(() => {
    if (!active) return;
    const out = (e: PointerEvent) => card.current && !card.current.contains(e.target as Node) && setActive(null);
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [active]);

  const m = M;
  const empty = m.total === 0;
  const value = activeCell ? (activeCell.v > 0 ? count(activeCell.v) : w.none[metric]) : "";
  const brand = "rgb(var(--brand))";
  const label = (x: number, y: number, text: string, anchor: "start" | "end", size: number, mid?: boolean) => (
    <text key={`${text}-${x}-${y}`} x={x.toFixed(1)} y={y.toFixed(1)} textAnchor={anchor} dominantBaseline={mid ? "middle" : undefined} style={{ fontSize: size }}>
      {text}
    </text>
  );

  const labels: React.ReactNode[] = [];
  if (!empty) {
    /* top labels: the months (calendar) or the hours */
    if (m.hours) {
      const every = m.cell < 14 ? 6 : 3;
      for (let c = 0; c < 24; c += every) labels.push(label(m.gx(c) + (rtl ? m.cell : 0), 11, w.hourShort(c), rtl ? "end" : "start", 11));
    } else {
      let prev = -1;
      let lastC = -9;
      for (let c = 0; c < m.cols; c++) {
        const mo = new Date((m.first + c * 7) * DAY).getUTCMonth();
        if (mo !== prev) {
          if ((prev !== -1 && c - lastC >= 3 && c <= m.cols - 2) || (prev === -1 && m.cols > 6)) {
            labels.push(label(m.gx(c) + (rtl ? m.cell : 0), 11, monthName(mo + 1, lang, true), rtl ? "end" : "start", 11));
            lastC = c;
          }
          prev = mo;
        }
      }
    }
    /* the rows' names on the start side */
    const lx = rtl ? m.width : 0;
    const anchor = rtl ? "end" : "start";
    if (m.hours) for (let r = 0; r < 7; r++) { if (!m.narrow || r % 2 === 0) labels.push(label(lx, m.gy(r) + m.ch / 2, weekdayName(ROW_WD[r], lang, true), anchor, 10.5, true)); }
    else [1, 3, 5].forEach((r) => labels.push(label(lx, m.gy(r) + m.ch / 2, weekdayName((WEEK_START + r) % 7, lang, true), anchor, 10.5, true)));
  }

  return (
    <section ref={card} className="rp-card rp-s7 rp-reveal rp-hm">
      <div className="rp-hm-hd">
        <div>
          <h2>
            {help}
            {mode === "hours" ? w.hoursTitle : w.title}
          </h2>
          <p>{mode === "hours" ? w.hoursSub : w.perDay[metric]}</p>
        </div>
        <div className="rp-hm-sw">
          <Seg label={w.view} rtl={rtl} value={mode} onPick={(v) => pick({ mode: v })} options={[["calendar", w.calendar], ["hours", w.byHour]]} />
          <Seg label={w.measure} rtl={rtl} value={metric} onPick={(v) => pick({ metric: v })} options={[["orders", w.metrics.orders], ["sales", w.metrics.sales], ["visits", w.metrics.visits]]} />
        </div>
      </div>
      <div ref={body}>
        {empty ? (
          <EmptyState
            compact
            icon={
            /* the two-tone clock of the mock-up's empty state */
            <svg className="rp-tt" viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path className="tn" d="M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z" />
              <path d="M12 6L12 12L17 12M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z" />
            </svg>
            }
            hint={w.empty}
          />
        ) : (
          <>
            <div className="rp-hm-sum">
              <b>{summary.main}</b>
              {summary.side && <span>{summary.side}</span>}
            </div>
            <div ref={wrap} className="rp-hm-wrap" style={{ height: m.svgH }}>
              <svg
                key={`${mode}-${metric}-${entrance}`}
                width={m.width}
                height={m.svgH}
                role="img"
                tabIndex={0}
                aria-label={(m.hours ? w.ariaHours : w.aria) + summary.main}
                style={{ direction: "ltr" }}
                onKeyDown={keys}
                onBlur={() => setActive(null)}
              >
                {labels}
                {/* the crosshair bands (by hour) */}
                {m.hours && (
                  <>
                    <rect className="band" x={(rtl ? 0 : m.LW) - 2} y={0} width={24 * (m.cell + m.gap)} height={m.ch + 4} rx={5} style={{ opacity: activeCell ? 1 : 0, transform: activeCell ? `translateY(${m.gy(activeCell.r) - 2}px)` : undefined }} />
                    <rect className="band" x={0} y={m.TOP - 2} width={m.cell + 4} height={7 * (m.ch + m.gap)} rx={5} style={{ opacity: activeCell ? 1 : 0, transform: activeCell ? `translateX(${m.gx(activeCell.c) - 2}px)` : undefined }} />
                  </>
                )}
                {m.cells.map((x) => {
                  const l = m.level(x.v);
                  const vc = rtl ? m.cols - 1 - x.c : x.c;
                  const delay = animate ? { ["--d" as string]: `${(vc * 0.012 + x.r * 0.02).toFixed(3)}s` } : {};
                  return (
                    <rect
                      key={`${x.c}:${x.r}`}
                      className={`c${l ? "" : " e"}${animate ? " in" : ""}`}
                      x={m.gx(x.c).toFixed(2)}
                      y={m.gy(x.r).toFixed(2)}
                      width={m.cell.toFixed(2)}
                      height={m.ch.toFixed(2)}
                      rx={Math.min(3, m.cell / 4).toFixed(2)}
                      style={{ ...(l ? { fill: `color-mix(in srgb, ${brand} ${MIX[l]}%, transparent)` } : {}), ...delay }}
                    />
                  );
                })}
                <rect
                  className="ringx"
                  x={0}
                  y={0}
                  width={(m.cell + 2).toFixed(2)}
                  height={(m.ch + 2).toFixed(2)}
                  rx={Math.min(4, m.cell / 3).toFixed(2)}
                  style={{ opacity: activeCell ? 1 : 0, transform: activeCell ? `translate(${(m.gx(activeCell.c) - 1).toFixed(2)}px,${(m.gy(activeCell.r) - 1).toFixed(2)}px)` : undefined }}
                />
                <rect
                  x={rtl ? 0 : m.LW}
                  y={m.TOP}
                  width={m.cols * (m.cell + m.gap)}
                  height={7 * (m.ch + m.gap)}
                  fill="transparent"
                  onPointerMove={locate}
                  onPointerDown={locate}
                  onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
                />
              </svg>
              <div ref={tip} className={`rp-hm-tip${activeCell ? " on" : ""}`} aria-hidden>
                <b>{value}</b>
                <span>{activeCell?.title}</span>
              </div>
            </div>
            <div className="rp-hm-ft">
              {m.hours && summary.win && summary.win.v > 0 && (
                <div className="rp-hm-best">
                  <span className="dot" aria-hidden />
                  <span>
                    {w.bestTime}
                    <a href={campaignsHref}>
                      {weekdayName(ROW_WD[summary.win.r], lang, !rtl)} {w.hourRange(summary.win.c, summary.win.c + 2)}
                    </a>
                  </span>
                </div>
              )}
              <div className="rp-hm-lg">
                {w.less}
                <span aria-hidden>
                  {MIX.map((p, i) => (
                    <i key={p} style={i ? { background: `color-mix(in srgb, ${brand} ${p}%, transparent)` } : { background: "var(--r-soft)", boxShadow: "inset 0 0 0 1px var(--r-line)" }} />
                  ))}
                </span>
                {w.more}
              </div>
            </div>
          </>
        )}
      </div>
      <p className="rp-sr" role="status" aria-live="polite">
        {activeCell ? `${value} · ${activeCell.title}` : ""}
      </p>
    </section>
  );
}
