"use client";

/* The dashboard's dropdown: the gooey menu (owner, 10 Dec 2026: every dropdown in the dashboard and Diwan, and the account
   menu at the top). A beige pill that drops a liquid panel, the two joined by an SVG "metaball" filter, rows sliding in one
   after another, a Lavender dot on the chosen row, the chevron turning. Rebuilt in React from the redesign mock-up
   (redesign/wip/gooey.js), with the original's spring numbers.

   Based on easyui Gooey Menu (https://easyui.site/components/gooey-menu, src/components/ui/GooeyMenu.tsx) — MIT License,
   Copyright (c) 2026 Suraj Maurya. Full text: licenses/gooey-menu-LICENSE.txt. */

import "./gooey.css";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/* ---------- the original's springs, turned into CSS linear() curves (gooey.js:24-31) ---------- */
/* A spring is simulated once (stiffness k, damping c, mass m) and sampled into a linear() easing, so the browser plays
   the same motion framer-motion would, without a JavaScript animation loop. */
function spring(k: number, c: number, m = 1) {
  let x = 0;
  let v = 0;
  let tm = 0;
  const dt = 1 / 1200;
  const xs: number[] = [];
  while (tm < 3) {
    const a = (-k * (x - 1) - c * v) / m;
    v += a * dt;
    x += v * dt;
    tm += dt;
    xs.push(x);
    if (tm > 0.08 && Math.abs(1 - x) < 0.0008 && Math.abs(v) < 0.01) break;
  }
  const n = 44;
  const pts: number[] = [];
  for (let i = 0; i <= n; i++) pts.push(+xs[Math.min(xs.length - 1, Math.round((i / n) * (xs.length - 1)))].toFixed(4));
  pts[n] = 1;
  return { e: `linear(${pts.join(",")})`, d: Math.round(tm * 1000) };
}
const DROP = spring(240, 17, 1);
const GROW = spring(210, 22, 1);
const SNAP = spring(240, 20, 0.9);
const ROW = spring(420, 26, 1);
const CHEV = spring(300, 20, 1);
const ROW_H = 44;
const PAD = 10;
const GAP = 12;
const MAXH = 340;

const reduced = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** The chevron of the pill; it turns half a circle while the panel is open */
export function GooeyChevron() {
  return (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

type Rect = { left: number; top: number; width: number; height: number };

/* where the panel goes: under the pill (or over it when there is no room below), lined up with the pill's start edge
   (its right edge in Arabic), kept 8px inside the window (gooey.js:107-112) */
function place(r: DOMRect, w: number, h: number, align: "start" | "end"): Rect {
  const rtl = document.documentElement.dir === "rtl";
  const atRight = (rtl && align === "start") || (!rtl && align === "end");
  let left = atRight ? r.right - w : r.left;
  left = Math.max(8, Math.min(left, window.innerWidth - 8 - w));
  const below = window.innerHeight - r.bottom;
  const up = below < h + GAP + 8 && r.top > below;
  /* never taller than the room on that side: the rest scrolls inside it (.dk-gx-box overflow-y: auto). A taller panel
     ran off the bottom of a short window, and the page scrolling closes it, so its last rows could not be reached
     (owner, 19 Dec 2026: the store menu «متجر عطور») */
  const room = Math.max(120, (up ? r.top : below) - GAP - 8);
  const fit = Math.min(h, room);
  return { left, top: up ? r.top - GAP - fit : r.bottom + GAP, width: w, height: fit };
}

export type GooeyCloseReason = "escape" | "outside" | "tab" | "face" | "resize" | "select";

export type GooeyItem = {
  key: string;
  label: React.ReactNode;
  /** a two-tone icon or similar before the words */
  icon?: React.ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  /** draws the Lavender dot */
  selected?: boolean;
};

/**
 * The liquid drop on its own: the panel that grows out of `anchor` as one shape with it. Select uses it; the account
 * menu can too (its chip is the anchor, `face` draws the chip on top of the liquid, `children` are its rows).
 *
 * - open / onClose(reason): the parent owns the open state; closing plays the panel back into the pill before it goes.
 * - anchor: the element the panel drops out of (its size and corners become the pill).
 * - items: plain rows (role menu, arrow keys, Enter) — or children: any content; each direct child slides in after the
 *   one before, like the rows.
 * - face: drawn exactly over the anchor while open (the select's label and chevron, or the chip's own face); pressing it
 *   closes the menu.
 * - width: the panel's width (default: the anchor's, at least 200px); height: a fixed panel height (default: measured
 *   from the content, up to maxHeight).
 * - align: "start" lines the panel up with the anchor's start edge, "end" with its end edge.
 * - role / aria-label: for the content box ("menu" by default with items, else "dialog" when children are given).
 */
export function GooeyMenu({
  open,
  onClose,
  anchor,
  items,
  children,
  face,
  faceClassName = "",
  width,
  height,
  maxHeight = MAXH,
  align = "start",
  role,
  id,
  "aria-label": ariaLabel,
  className = "",
  zIndex,
  stagger,
}: {
  open: boolean;
  onClose: (reason: GooeyCloseReason) => void;
  anchor: React.RefObject<HTMLElement | null>;
  items?: GooeyItem[];
  children?: React.ReactNode;
  face?: React.ReactNode;
  faceClassName?: string;
  width?: number;
  height?: number;
  maxHeight?: number;
  align?: "start" | "end";
  role?: string;
  id?: string;
  "aria-label"?: string;
  className?: string;
  zIndex?: number;
  /** each direct child slides in after the one before (default: on for children, off for items) */
  stagger?: boolean;
}) {
  /* mounted: in the page (stays a moment after closing, while the panel folds back); shown: unfolded */
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  const [geo, setGeo] = useState<{ r: Rect; pr: Rect } | null>(null);
  const [act, setAct] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const rawId = useId();
  const fid = `dk-gx-goo-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  /* open → in the page, folded onto the pill; one frame later it unfolds. close → folds back, then leaves. */
  useEffect(() => {
    if (open) {
      setMounted(true);
      setGeo(null);
      setAct(-1);
      return;
    }
    setShown(false);
    const t = window.setTimeout(() => setMounted(false), reduced() ? 0 : Math.min(SNAP.d, 520));
    return () => window.clearTimeout(t);
  }, [open]);

  /* measure where the pill is and how tall the content wants to be, before the first paint */
  useLayoutEffect(() => {
    if (!mounted || !open || geo || !anchor.current) return;
    const a = anchor.current.getBoundingClientRect();
    const w = width ?? Math.max(a.width, 200);
    const h = height ?? Math.min(measure.current?.scrollHeight ?? 0, maxHeight);
    setGeo({ r: { left: a.left, top: a.top, width: a.width, height: a.height }, pr: place(a, w, h || 1, align) });
  }, [mounted, open, geo, anchor, width, height, maxHeight, align]);

  /* unfold on the next frame (so the folded start is painted first), then put the keyboard inside */
  useEffect(() => {
    if (!geo || !open) return;
    const raf = requestAnimationFrame(() => {
      setShown(true);
      const el = box.current;
      const target = el?.querySelector<HTMLElement>("[data-gx-focus]") ?? el;
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [geo, open]);

  /* content that changes height after it was measured (a part that loads its own state, like the account menu's
     live/not-live block) grows or shrinks the panel with it, so nothing is cut off; a fixed height stays fixed */
  useEffect(() => {
    if (!geo || !open || height !== undefined) return;
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      const h = Math.min(el.scrollHeight, maxHeight);
      setGeo((g) => {
        if (!g || Math.abs(g.pr.height - h) < 2 || !anchor.current) return g;
        return { ...g, pr: place(anchor.current.getBoundingClientRect(), g.pr.width, h, align) };
      });
    };
    const ro = new ResizeObserver(fit);
    Array.from(el.children).forEach((c) => ro.observe(c));
    fit();
    return () => ro.disconnect();
  }, [geo, open, height, maxHeight, anchor, align]);

  /* a press outside, the window changing size, or the page scrolling under it closes it (gooey.js:212-214) */
  useEffect(() => {
    if (!mounted || !open) return;
    const layer = () => box.current?.closest(".dk-gx-layer");
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (layer()?.contains(t) || anchor.current?.contains(t)) return;
      onCloseRef.current("outside");
    };
    const resize = () => onCloseRef.current("resize");
    const scroll = (e: Event) => {
      const t = e.target;
      if (t instanceof Node && layer()?.contains(t)) return;
      onCloseRef.current("resize");
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", scroll, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [mounted, open, anchor]);

  const pick = useCallback(
    (i: number) => {
      const it = items?.[i];
      if (!it || it.disabled) return;
      onCloseRef.current("select");
      it.onSelect();
    },
    [items],
  );

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose("escape");
    } else if (e.key === "Tab") onClose("tab");
    else if (items?.length) {
      const n = items.length;
      if (e.key === "ArrowDown") (e.preventDefault(), setAct((a) => (a + 1) % n));
      else if (e.key === "ArrowUp") (e.preventDefault(), setAct((a) => (a - 1 + n) % n));
      else if (e.key === "Home") (e.preventDefault(), setAct(0));
      else if (e.key === "End") (e.preventDefault(), setAct(n - 1));
      else if ((e.key === "Enter" || e.key === " ") && act >= 0) (e.preventDefault(), pick(act));
    }
  };

  if (!mounted || typeof document === "undefined") return null;

  const listId = id ?? `${fid}-list`;
  const content = items ? (
    <ul className="dk-gx-list" role="none" style={{ ["--n" as string]: items.length }}>
      {items.map((it, i) => (
        <li key={it.key} role="none" style={{ ["--i" as string]: i }}>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            id={`${listId}-${i}`}
            aria-disabled={it.disabled || undefined}
            className={`dk-gx-row${i === act ? " is-act" : ""}`}
            style={{ ["--i" as string]: i }}
            onMouseMove={() => i !== act && setAct(i)}
            onClick={() => pick(i)}
          >
            <span>
              {it.icon}
              {it.label}
            </span>
            {it.selected && <i aria-hidden="true" />}
          </button>
        </li>
      ))}
    </ul>
  ) : (
    children
  );
  const stag = stagger ?? !items;
  const n = items ? items.length : Array.isArray(children) ? children.length : 1;

  /* not placed yet: drawn once, unseen, only to learn its height */
  if (!geo) {
    /* a fixed height needs no measuring: nothing is drawn until it is placed */
    if (height !== undefined) return null;
    return createPortal(
      <div
        ref={measure}
        aria-hidden="true"
        className={`dk-gx-box ${className}`}
        style={{ position: "fixed", left: 0, top: 0, visibility: "hidden", width: width ?? Math.max(anchor.current?.offsetWidth ?? 0, 200), maxHeight: "none", overflow: "visible" }}
      >
        {content}
      </div>,
      document.body,
    );
  }

  const { r, pr } = geo;
  const rm = reduced();
  /* the drawing box holds the pill and the panel with 24px to spare all round, so the blur is never cut */
  const x0 = Math.min(r.left, pr.left) - 24;
  const y0 = Math.min(r.top, pr.top) - 24;
  const x1 = Math.max(r.left + r.width, pr.left + pr.width) + 24;
  const y1 = Math.max(r.top + r.height, pr.top + pr.height) + 24;
  const rad = Math.min(r.height / 2, r.width / 2);
  /* one blur per pill size: min(10, smaller side / 5), at least 4, like the original */
  const sd = Math.max(4, Math.min(10, Math.min(r.width, r.height) / 5)).toFixed(1);
  /* folded = the panel squeezed onto the pill, with the pill's corners */
  const panel: React.CSSProperties = shown
    ? {
        translate: "0px 0px",
        scale: "1 1",
        borderRadius: 22,
        transition: rm ? "none" : `translate ${DROP.d}ms ${DROP.e}, scale ${GROW.d}ms ${GROW.e} 50ms, border-radius ${DROP.d}ms ${DROP.e}`,
      }
    : {
        translate: `${r.left - pr.left}px ${r.top - pr.top}px`,
        scale: `${r.width / pr.width} ${r.height / pr.height}`,
        borderRadius: `${(rad * pr.width) / r.width}px / ${(rad * pr.height) / r.height}px`,
        transition: rm || open ? "none" : `translate ${SNAP.d}ms ${SNAP.e}, scale ${SNAP.d}ms ${SNAP.e}, border-radius ${SNAP.d}ms ${SNAP.e}`,
      };

  return createPortal(
    <div
      className={`dk-gx-layer${shown ? " is-open" : ""}`}
      dir={document.documentElement.dir}
      onKeyDown={onKey}
      /* React passes events from a portal up to the component's own parents: a press in the list must not also count as
         a press on, say, the table row the dropdown sits in */
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        zIndex,
        ["--gx-drop" as string]: `${DROP.d}ms ${DROP.e}`,
        ["--gx-snap" as string]: `${SNAP.d}ms ${SNAP.e}`,
        ["--gx-row" as string]: `${ROW.d}ms ${ROW.e}`,
        ["--gx-chev" as string]: `${CHEV.d}ms ${CHEV.e}`,
      }}
    >
      <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
        <defs>
          <filter id={fid} x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation={sd} result="blur" />
            <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -14" result="goo" />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>
      <div className="dk-gx-surf" style={{ left: x0, top: y0, width: x1 - x0, height: y1 - y0, filter: rm ? "none" : `url(#${fid})` }}>
        <div className="dk-gx-pill" style={{ left: r.left - x0, top: r.top - y0, width: r.width, height: r.height, borderRadius: rad }} />
        <div className="dk-gx-panel" style={{ left: pr.left - x0, top: pr.top - y0, width: pr.width, height: pr.height, ...panel }} />
      </div>
      {face !== undefined && (
        <div
          aria-hidden="true"
          className={`dk-gx-head ${faceClassName}`}
          style={{ left: r.left, top: r.top, width: r.width, height: r.height }}
          onClick={() => onClose("face")}
        >
          {face}
        </div>
      )}
      <div
        ref={box}
        id={items ? listId : id}
        role={role ?? (items ? "menu" : "dialog")}
        aria-label={ariaLabel}
        aria-activedescendant={items && act >= 0 ? `${listId}-${act}` : undefined}
        tabIndex={-1}
        className={`dk-gx-box${stag ? " dk-gx-stag" : ""} ${className}`}
        style={{ left: pr.left, top: pr.top, width: pr.width, maxHeight: pr.height, ["--n" as string]: n }}
      >
        {content}
      </div>
    </div>,
    document.body,
  );
}

export type SelectOption = { value: string; label: React.ReactNode; disabled?: boolean };

/**
 * The drop-in for a native <select> (gooey.js:113-207): the beige pill shows the chosen option's words (or the
 * placeholder, muted), and opens the liquid list. Keyboard: Enter, Space or the arrows open it; in the list the arrows,
 * Home and End move, Enter or Space choose, Escape closes, Tab leaves. With `name` a hidden input carries the value, so a
 * <form> still sends it.
 */
export function Select({
  value,
  onChange,
  options,
  name,
  id,
  disabled = false,
  placeholder,
  className = "",
  size = "md",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedby,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  name?: string;
  id?: string;
  disabled?: boolean;
  placeholder?: React.ReactNode;
  className?: string;
  size?: "md" | "sm";
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
}) {
  const trig = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(0);
  const rawId = useId();
  const listId = `dk-gx-l${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const list = useRef<HTMLUListElement>(null);
  const idx = options.findIndex((o) => o.value === value);
  const cur = idx >= 0 ? options[idx] : null;
  const bad = ariaInvalid === true || ariaInvalid === "true";

  const show = () => {
    if (disabled || !options.length) return;
    setAct(Math.max(0, idx));
    setOpen(true);
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    /* after the fold starts, the keyboard goes back to the pill (gooey.js:186) */
    if (refocus) window.setTimeout(() => trig.current?.focus({ preventScroll: true }), reduced() ? 0 : 90);
  };
  const choose = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    close(true);
    if (o.value !== value) onChange(o.value);
  };

  /* the chosen row stays in sight while the arrows move */
  useEffect(() => {
    if (!open) return;
    const ul = list.current;
    const li = ul?.children[act] as HTMLElement | undefined;
    const sc = ul?.parentElement;
    if (!li || !sc) return;
    const top = li.offsetTop;
    const bot = top + li.offsetHeight;
    if (top < sc.scrollTop + PAD) sc.scrollTop = top - PAD;
    else if (bot > sc.scrollTop + sc.clientHeight - PAD) sc.scrollTop = bot - sc.clientHeight + PAD;
  }, [act, open]);

  const onListKey = (e: React.KeyboardEvent) => {
    const n = options.length;
    if (e.key === "ArrowDown") (e.preventDefault(), setAct((a) => (a + 1) % n));
    else if (e.key === "ArrowUp") (e.preventDefault(), setAct((a) => (a - 1 + n) % n));
    else if (e.key === "Home") (e.preventDefault(), setAct(0));
    else if (e.key === "End") (e.preventDefault(), setAct(n - 1));
    else if (e.key === "Enter" || e.key === " ") (e.preventDefault(), choose(act));
  };

  const label = <span>{cur ? cur.label : placeholder ?? ""}</span>;
  const h = Math.min(options.length * ROW_H + PAD * 2, MAXH);

  return (
    <>
      {name !== undefined && <input type="hidden" name={name} value={value} />}
      <button
        ref={trig}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        aria-describedby={ariaDescribedby}
        aria-invalid={bad || undefined}
        className={`dk-gx-trig dk-gx-hide${size === "sm" ? " dk-gx-sm" : ""}${cur ? "" : " is-ph"}${bad ? " is-bad" : ""} ${className}`}
        onClick={() => (open ? close(true) : show())}
        onKeyDown={(e) => {
          if (open) return;
          if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            show();
          }
        }}
      >
        {label}
        <GooeyChevron />
      </button>
      <GooeyMenu
        open={open}
        anchor={trig}
        height={h}
        role="presentation"
        stagger={false}
        faceClassName={size === "sm" ? "dk-gx-sm" : ""}
        face={
          <>
            {label}
            <GooeyChevron />
          </>
        }
        onClose={(why) => close(why === "escape" || why === "face")}
      >
        <ul
          ref={list}
          id={listId}
          role="listbox"
          tabIndex={-1}
          data-gx-focus
          aria-label={ariaLabel}
          aria-labelledby={ariaLabel ? undefined : ariaLabelledby}
          aria-activedescendant={`${listId}-${act}`}
          className="dk-gx-list"
          style={{ ["--n" as string]: options.length }}
          onKeyDown={onListKey}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={o.value === value}
              aria-disabled={o.disabled || undefined}
              className={`dk-gx-row${i === act ? " is-act" : ""}`}
              style={{ ["--i" as string]: i }}
              onMouseMove={() => i !== act && setAct(i)}
              onClick={() => choose(i)}
            >
              <span>{o.label}</span>
              {o.value === value && <i aria-hidden="true" />}
            </li>
          ))}
        </ul>
      </GooeyMenu>
    </>
  );
}

/**
 * Several choices in the same gooey drop-down (owner, 18 Dec 2026: the delivery cities as a drop-down menu). The pill sums
 * up what is picked (`allLabel` when every option is, else `summary`, else the placeholder, muted); the list stays open
 * while rows are switched on and off, each picked row with the Lavender dot, and its first row («كل المدن») picks or
 * clears them all. Keyboard as Select: the arrows, Home and End move, Enter or Space switch a row, Escape closes.
 */
export function MultiSelect({
  values,
  onChange,
  options,
  allLabel,
  summary,
  id,
  placeholder,
  className = "",
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedby,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  options: SelectOption[];
  allLabel: string;
  summary: (values: string[]) => React.ReactNode;
  id?: string;
  placeholder?: React.ReactNode;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
}) {
  const trig = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [act, setAct] = useState(0);
  const rawId = useId();
  const listId = `dk-gx-m${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const list = useRef<HTMLUListElement>(null);
  const bad = ariaInvalid === true || ariaInvalid === "true";
  const all = options.map((o) => o.value);
  const allOn = all.length > 0 && all.every((v) => values.includes(v));
  const rows: SelectOption[] = [{ value: "", label: allLabel }, ...options];
  const isOn = (i: number) => (i === 0 ? allOn : values.includes(rows[i].value));
  /* picked in the options' own order, whatever order they were pressed in */
  const toggle = (i: number) => {
    if (i === 0) return onChange(allOn ? [] : all);
    const v = rows[i].value;
    onChange(values.includes(v) ? values.filter((x) => x !== v) : all.filter((x) => x === v || values.includes(x)));
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) window.setTimeout(() => trig.current?.focus({ preventScroll: true }), reduced() ? 0 : 90);
  };

  useEffect(() => {
    if (!open) return;
    const ul = list.current;
    const li = ul?.children[act] as HTMLElement | undefined;
    const sc = ul?.parentElement;
    if (!li || !sc) return;
    const top = li.offsetTop;
    const bot = top + li.offsetHeight;
    if (top < sc.scrollTop + PAD) sc.scrollTop = top - PAD;
    else if (bot > sc.scrollTop + sc.clientHeight - PAD) sc.scrollTop = bot - sc.clientHeight + PAD;
  }, [act, open]);

  const onListKey = (e: React.KeyboardEvent) => {
    const n = rows.length;
    if (e.key === "ArrowDown") (e.preventDefault(), setAct((a) => (a + 1) % n));
    else if (e.key === "ArrowUp") (e.preventDefault(), setAct((a) => (a - 1 + n) % n));
    else if (e.key === "Home") (e.preventDefault(), setAct(0));
    else if (e.key === "End") (e.preventDefault(), setAct(n - 1));
    else if (e.key === "Enter" || e.key === " ") (e.preventDefault(), toggle(act));
  };

  const none = values.length === 0;
  const label = <span>{none ? placeholder ?? "" : allOn ? allLabel : summary(values)}</span>;
  const h = Math.min(rows.length * ROW_H + PAD * 2, MAXH);

  return (
    <>
      <button
        ref={trig}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        aria-describedby={ariaDescribedby}
        aria-invalid={bad || undefined}
        className={`dk-gx-trig dk-gx-hide${none ? " is-ph" : ""}${bad ? " is-bad" : ""} ${className}`}
        onClick={() => (open ? close(true) : (setAct(0), setOpen(true)))}
        onKeyDown={(e) => {
          if (open) return;
          if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setAct(0);
            setOpen(true);
          }
        }}
      >
        {label}
        <GooeyChevron />
      </button>
      <GooeyMenu
        open={open}
        anchor={trig}
        height={h}
        role="presentation"
        stagger={false}
        face={
          <>
            {label}
            <GooeyChevron />
          </>
        }
        onClose={(why) => close(why === "escape" || why === "face")}
      >
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-multiselectable="true"
          tabIndex={-1}
          data-gx-focus
          aria-label={ariaLabel}
          aria-labelledby={ariaLabel ? undefined : ariaLabelledby}
          aria-activedescendant={`${listId}-${act}`}
          className="dk-gx-list"
          style={{ ["--n" as string]: rows.length }}
          onKeyDown={onListKey}
        >
          {rows.map((o, i) => (
            <li
              key={o.value || "all"}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={isOn(i)}
              className={`dk-gx-row${i === act ? " is-act" : ""}${i === 0 ? " font-semibold" : ""}`}
              style={{ ["--i" as string]: i }}
              onMouseMove={() => i !== act && setAct(i)}
              onClick={() => toggle(i)}
            >
              <span>{o.label}</span>
              {isOn(i) && <i aria-hidden="true" />}
            </li>
          ))}
        </ul>
      </GooeyMenu>
    </>
  );
}
