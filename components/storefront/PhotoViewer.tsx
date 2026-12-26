"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Lang } from "../content";
import { pictureProps } from "../picture";
import { icons } from "./parts";

/* The product page's pictures, full screen (owner, 15 Dec): a click on the big picture opens them over the page, in the
   store's own colours. The whole picture shows (never cut to the frame's shape); arrows, a swipe or the arrow keys go
   from one picture to the next, and a click (a tap), the mouse wheel, a pinch or the + and - buttons go closer to look at
   the detail, where a drag moves around the picture. X, Escape or a press outside the picture closes it, and the focus
   goes back to where it was. A visitor who asked for less motion sees every change at once. Used for every theme
   (ProductPage.tsx Gallery). */

export const viewerWords = {
  en: {
    open: "View the picture full screen",
    title: (name: string) => (name ? `Pictures of ${name}` : "Product pictures"),
    picture: (i: number, n: number) => `Picture ${i} of ${n}`,
    close: "Close",
    prev: "Previous picture",
    next: "Next picture",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    hint: "Click the picture to zoom in",
    hintTouch: "Tap or pinch the picture to zoom in",
    moved: "Drag to look around the picture",
  },
  ar: {
    open: "عرض الصورة بملء الشاشة",
    title: (name: string) => (name ? `صور ${name}` : "صور المنتج"),
    picture: (i: number, n: number) => `الصورة ${i} من ${n}`,
    close: "إغلاق",
    prev: "الصورة السابقة",
    next: "الصورة التالية",
    zoomIn: "تكبير",
    zoomOut: "تصغير",
    hint: "انقر على الصورة لتكبيرها",
    hintTouch: "المس الصورة أو باعد بإصبعيك لتكبيرها",
    moved: "اسحب لتتنقّل داخل الصورة",
  },
} satisfies Record<Lang, unknown>;

const MAX = 4;
const STEP = 2.5;

/* An arrow that points the same way in both languages (the arrows sit at the left and the right whatever the language) */
const arrow = (d: string) => <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const glass = (plus: boolean) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2M8.5 11h5" />
    {plus && <path d="M11 8.5v5" />}
  </svg>
);

/** The small magnifier in a corner of the product page's big picture: says the picture opens larger */
export const zoomMark = glass(true);

type Pt = { x: number; y: number };

export function PhotoViewer({ pics, start, name, lang, onClose }: { pics: string[]; start: number; name: string; lang: Lang; onClose: (at: number) => void }) {
  const w = viewerWords[lang];
  const n = pics.length;
  const [at, setAt] = useState(Math.min(Math.max(0, start), n - 1));
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pt>({ x: 0, y: 0 });
  /* a finger or the mouse is moving the picture: no easing, it follows at once */
  const [dragging, setDragging] = useState(false);
  /* how far a swipe has gone, so the picture follows the finger before it changes */
  const [swipe, setSwipe] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const live = useRef({ at, zoom, pan });
  live.current = { at, zoom, pan };
  const rtl = lang === "ar";

  const go = useCallback((d: number) => {
    if (n < 2) return;
    setAt((i) => (i + d + n) % n);
  }, [n]);
  /* a new picture starts whole again */
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [at]);

  /* the picture never leaves an empty edge when it is larger than the screen */
  const clamp = useCallback((p: Pt, z: number): Pt => {
    const s = stage.current;
    const i = img.current;
    if (!s || !i) return p;
    const mx = Math.max(0, (i.offsetWidth * z - s.clientWidth) / 2);
    const my = Math.max(0, (i.offsetHeight * z - s.clientHeight) / 2);
    return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) };
  }, []);
  /* zoom to z keeping the point under the finger (or the middle) where it is */
  const zoomTo = useCallback((z: number, point?: Pt) => {
    const s = stage.current;
    const { zoom: z1, pan: t1 } = live.current;
    const z2 = Math.max(1, Math.min(MAX, z));
    if (!s || z2 === 1) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const r = s.getBoundingClientRect();
    const c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const p = point ?? c;
    const d0 = { x: (p.x - c.x - t1.x) / z1, y: (p.y - c.y - t1.y) / z1 };
    setZoom(z2);
    setPan(clamp({ x: p.x - c.x - z2 * d0.x, y: p.y - c.y - z2 * d0.y }, z2));
  }, [clamp]);

  /* Open: the page behind stops scrolling, the focus goes to the close button; closed, it goes back where it was */
  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const html = document.documentElement;
    const keep = html.style.overflow;
    html.style.overflow = "hidden";
    closeBtn.current?.focus();
    return () => {
      html.style.overflow = keep;
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  /* the mouse wheel zooms over the picture (not the page behind) */
  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomTo(live.current.zoom * Math.exp(-e.deltaY * 0.0022), { x: e.clientX, y: e.clientY });
    };
    s.addEventListener("wheel", wheel, { passive: false });
    return () => s.removeEventListener("wheel", wheel);
  }, [zoomTo]);

  const close = () => onClose(live.current.at);
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    const key = (e: KeyboardEvent) => keyRef.current(e);
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  /* the keys work wherever the focus is while it is open (a click on the picture leaves no button focused) */
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (live.current.zoom > 1) {
        /* closer in, the arrows move around the picture */
        e.preventDefault();
        setPan((p) => clamp({ x: p.x + (e.key === "ArrowLeft" ? 80 : -80), y: p.y }, live.current.zoom));
        return;
      }
      e.preventDefault();
      /* the left arrow is the previous picture in English and the next one in Arabic, as on the page */
      go((e.key === "ArrowRight") !== rtl ? 1 : -1);
    } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && live.current.zoom > 1) {
      e.preventDefault();
      setPan((p) => clamp({ x: p.x, y: p.y + (e.key === "ArrowUp" ? 80 : -80) }, live.current.zoom));
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomTo(live.current.zoom * 1.5);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoomTo(live.current.zoom / 1.5);
    } else if (e.key === "0") {
      zoomTo(1);
    } else if (e.key === "Tab") {
      /* the focus stays inside while it is open */
      const all = Array.from(box.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? []);
      if (!all.length) return;
      const first = all[0];
      const last = all[all.length - 1];
      if (!box.current?.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  keyRef.current = onKey;

  /* Fingers and the mouse on the picture: one moves around (closer in) or swipes to the next picture, two pinch; a press
     that does not move zooms in where it is (or back out), and one outside the picture closes */
  const ptrs = useRef(new Map<number, Pt>());
  const gesture = useRef<{ start: Pt; pan: Pt; moved: boolean; onImg: boolean; pinch?: { dist: number; zoom: number } } | null>(null);
  const dist = () => {
    const [a, b] = Array.from(ptrs.current.values());
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const mid = (): Pt => {
    const [a, b] = Array.from(ptrs.current.values());
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const down = (e: React.PointerEvent) => {
    /* the arrows keep their own click */
    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) {
      gesture.current = { start: mid(), pan: live.current.pan, moved: true, onImg: true, pinch: { dist: dist(), zoom: live.current.zoom } };
      setSwipe(0);
    } else if (ptrs.current.size === 1) {
      gesture.current = { start: { x: e.clientX, y: e.clientY }, pan: live.current.pan, moved: false, onImg: !!img.current?.contains(e.target as Node) };
    }
    setDragging(true);
  };
  const move = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || !ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.pinch && ptrs.current.size === 2) {
      zoomTo(g.pinch.zoom * (dist() / g.pinch.dist), mid());
      return;
    }
    const dx = e.clientX - g.start.x;
    const dy = e.clientY - g.start.y;
    if (!g.moved && Math.hypot(dx, dy) > 6) g.moved = true;
    if (!g.moved) return;
    if (live.current.zoom > 1) setPan(clamp({ x: g.pan.x + dx, y: g.pan.y + dy }, live.current.zoom));
    else if (n > 1 && Math.abs(dx) > Math.abs(dy)) setSwipe(dx);
  };
  const up = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!ptrs.current.has(e.pointerId)) return;
    const p = ptrs.current.get(e.pointerId)!;
    ptrs.current.delete(e.pointerId);
    if (ptrs.current.size > 0) {
      /* one finger of a pinch lifted: the other one now moves the picture from here */
      const [rest] = Array.from(ptrs.current.values());
      gesture.current = { start: rest, pan: live.current.pan, moved: true, onImg: true };
      return;
    }
    setDragging(false);
    gesture.current = null;
    const dx = p.x - (g?.start.x ?? p.x);
    setSwipe(0);
    if (!g) return;
    if (!g.moved) {
      if (!g.onImg) return close();
      return live.current.zoom > 1 ? zoomTo(1) : zoomTo(STEP, p);
    }
    if (live.current.zoom === 1 && !g.pinch && Math.abs(dx) > 60) go((dx < 0) !== rtl ? 1 : -1);
  };
  const cancel = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId);
    if (!ptrs.current.size) {
      gesture.current = null;
      setDragging(false);
      setSwipe(0);
    }
  };

  const src = pics[at];
  const btn = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--sf-bg)] text-[var(--sf-text)] shadow-md ring-1 ring-sf-text/15 transition hover:bg-[color-mix(in_srgb,var(--sf-text)_8%,var(--sf-bg))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] disabled:cursor-default disabled:opacity-40";
  const zoomed = zoom > 1;

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label={w.title(name)}
      dir={rtl ? "rtl" : "ltr"}
      className="fixed inset-0 z-[90] flex flex-col text-[var(--sf-text)] motion-safe:animate-[fadeIn_0.2s_ease]"
      style={{ background: "var(--sf-bg)" }}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <p aria-live="polite" dir="ltr" className="min-w-[3.5rem] text-sm font-semibold tabular-nums opacity-80">
          <span className="sr-only">{w.picture(at + 1, n)}</span>
          <span aria-hidden>{n > 1 ? `${at + 1} / ${n}` : ""}</span>
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => zoomTo(zoom / 1.5)} disabled={!zoomed} aria-label={w.zoomOut} className={btn}>{glass(false)}</button>
          <button type="button" onClick={() => zoomTo(zoom * 1.5)} disabled={zoom >= MAX} aria-label={w.zoomIn} className={btn}>{glass(true)}</button>
          <button ref={closeBtn} type="button" onClick={close} aria-label={w.close} className={btn}>{icons.close}</button>
        </div>
      </div>

      <div
        ref={stage}
        className={`relative flex min-h-0 flex-1 touch-none select-none items-center justify-center overflow-hidden px-2 sm:px-20 ${zoomed ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={img}
          key={src}
          {...pictureProps(src, "100vw")}
          alt={`${name ? `${name}: ` : ""}${w.picture(at + 1, n)}`}
          draggable={false}
          decoding="async"
          className={`max-h-full max-w-full object-contain ${zoomed ? "" : "cursor-zoom-in"} ${dragging ? "" : "motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"}`}
          style={{ transform: `translate(${pan.x + swipe}px, ${pan.y}px) scale(${zoom})` }}
        />
        {n > 1 && !zoomed && (
          <>
            <button type="button" onClick={() => go(rtl ? 1 : -1)} aria-label={rtl ? w.next : w.prev} className={`${btn} absolute left-3 top-1/2 -translate-y-1/2 sm:left-5`}>{arrow("M15 6l-6 6 6 6")}</button>
            <button type="button" onClick={() => go(rtl ? -1 : 1)} aria-label={rtl ? w.prev : w.next} className={`${btn} absolute right-3 top-1/2 -translate-y-1/2 sm:right-5`}>{arrow("M9 6l6 6-6 6")}</button>
          </>
        )}
      </div>

      <div className="flex flex-col items-center gap-3 px-4 pb-4 pt-3">
        {n > 1 && (
          <div role="group" aria-label={w.title(name)} className="flex max-w-full gap-2 overflow-x-auto p-1">
            {pics.map((p, i) => (
              <button
                key={p + i}
                type="button"
                onClick={() => setAt(i)}
                aria-label={w.picture(i + 1, n)}
                aria-current={i === at ? "true" : undefined}
                className={`h-14 w-14 shrink-0 overflow-hidden rounded-[var(--sf-ri,8px)] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-text)] ${i === at ? "ring-2 ring-[var(--sf-primary)] ring-offset-2 ring-offset-[var(--sf-bg)]" : "opacity-60 hover:opacity-100"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img {...pictureProps(p, "56px")} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <p className="text-center text-xs opacity-70">
          {zoomed ? w.moved : <><span className="[@media(pointer:coarse)]:hidden">{w.hint}</span><span className="hidden [@media(pointer:coarse)]:inline">{w.hintTouch}</span></>}
        </p>
      </div>
    </div>
  );
}
