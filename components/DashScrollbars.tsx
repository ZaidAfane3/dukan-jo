"use client";

/* The merchant dashboard's scrollbars (owner, 12 Dec: "the more it goes down the brighter it gets"). The page and every
   box that scrolls up and down lose their native bar (html.dsb-on, .dsb-box in globals.css) and get one thin bar: 4px wide,
   5px in from the box's inline end (the page's on the right edge), 6px free at its top and bottom, its colour running from
   --scroll-thumb-start at the top of its travel to --scroll-thumb-end at the bottom. The thumb shows the slice of that
   gradient it sits on, so it gets lighter as you go down. It widens to 6px on hover or drag and can be dragged.
   Scrolling stays native (wheel, keys, touch); the bar only follows it. Boxes that scroll sideways keep their native bar.
   A box covered by something else (a dialog, a drawer) has its bar hidden, and a bar is cut where its box is (under the
   sticky header, or a panel it scrolls inside). Mounted once by DashboardBar, so it lives only on dashboard pages.
   Ported from the mock-up's gradient-scroll.js.
   A box marked data-dsb-gap (the order board's columns, components/Orders.tsx; the mock-up's wip/board-scroll.js) gets
   its bar OUTSIDE it instead: centred in the gap on its right side (the grid's gap), beside its cards only (under its
   sticky title, its first child), with 8px free at the top and bottom. */

import { useEffect } from "react";

const PAD = 6; /* free space at the top and bottom of the travel */
const MIN = 32; /* the shortest thumb */
const HIT = 12; /* the width you can grab (the bar is drawn in its middle) */
const BAR = 4;
const EDGE = 5; /* from the box's edge to the bar's edge */
/* not ours: the storefront preview and Diwan's copy of the dashboard keep their own bars */
const SKIP = ".dsb-layer,.store-preview,.dash-mock";

type Rec = {
  el: HTMLElement;
  bar: HTMLDivElement;
  i: HTMLElement;
  max: number;
  travel: number;
  thumb: number;
  rtl: boolean;
  /* the boxes around it that cut what is seen of it, and whether the sticky header passes over it */
  clip: HTMLElement[];
  underHeader: boolean;
};

const scrolls = (v: string) => v === "auto" || v === "scroll" || v === "overlay";

export function DashScrollbars() {
  useEffect(() => {
    const html = document.documentElement;
    const root = () => (document.scrollingElement || html) as HTMLElement;
    const layer = document.createElement("div");
    layer.className = "dsb-layer";
    layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
    html.classList.add("dsb-on");

    const recs = new Map<HTMLElement, Rec>();
    let frame = 0;
    let scanT: ReturnType<typeof setTimeout> | null = null;
    let drag: { rec: Rec; id: number; y: number; s: number } | null = null;
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => queue()) : null;
    const header = () => document.querySelector<HTMLElement>("[data-dash-header]");

    /* a box that scrolls up and down only (one that also scrolls sideways keeps its native bars) */
    const scrollsY = (el: HTMLElement) => {
      if (el === root()) return el.scrollHeight > window.innerHeight + 1;
      if (el.scrollHeight <= el.clientHeight + 1 || el.clientHeight < 40) return false;
      const cs = getComputedStyle(el);
      if (!scrolls(cs.overflowY)) return false;
      return !(scrolls(cs.overflowX) && el.scrollWidth > el.clientWidth + 1);
    };

    const setTop = (rec: Rec, v: number) => {
      if (rec.el === root()) window.scrollTo({ top: v, behavior: "instant" });
      else rec.el.scrollTo({ top: v, behavior: "instant" });
    };

    function make(el: HTMLElement): Rec {
      const bar = document.createElement("div");
      bar.className = "dsb";
      bar.hidden = true;
      bar.appendChild(document.createElement("i"));
      const rec: Rec = { el, bar, i: bar.firstChild as HTMLElement, max: 0, travel: 0, thumb: 0, rtl: false, clip: [], underHeader: false };
      if (el !== root()) {
        /* what cuts it: boxes around it that clip their insides; under the header unless it is in a layer of its own */
        let fixed = false;
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const cs = getComputedStyle(p);
          if (cs.position === "fixed" || p.matches("[data-dash-header],[role=dialog],[role=alertdialog],[aria-modal=true]")) fixed = true;
          if (cs.overflowX !== "visible" || cs.overflowY !== "visible") rec.clip.push(p);
        }
        rec.underHeader = !fixed && getComputedStyle(el).position !== "fixed";
      }
      bar.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || !rec.max) return;
        e.preventDefault();
        e.stopPropagation();
        drag = { rec, id: e.pointerId, y: e.clientY, s: rec.el === root() ? window.scrollY : rec.el.scrollTop };
        bar.classList.add("drag");
        try {
          bar.setPointerCapture(e.pointerId);
        } catch {
          /* the pointer is already gone */
        }
      });
      bar.addEventListener("pointermove", (e) => {
        if (!drag || drag.rec !== rec || drag.id !== e.pointerId) return;
        e.preventDefault();
        const room = rec.travel - rec.thumb;
        if (room > 0) setTop(rec, drag.s + ((e.clientY - drag.y) * rec.max) / room);
      });
      const end = (e: PointerEvent) => {
        if (!drag || drag.rec !== rec || drag.id !== e.pointerId) return;
        bar.classList.remove("drag");
        drag = null;
        queue();
      };
      bar.addEventListener("pointerup", end);
      bar.addEventListener("pointercancel", end);
      bar.addEventListener("lostpointercapture", end);
      return rec;
    }

    const drop = (rec: Rec) => {
      if (drag?.rec === rec) drag = null;
      rec.bar.remove();
      ro?.unobserve(rec.el);
      if (rec.el !== root()) rec.el.classList.remove("dsb-box");
      recs.delete(rec.el);
    };

    /* the boxes that scroll up and down inside the dashboard (a cheap size check first, the style only for those) */
    function scan() {
      scanT = null;
      const found = new Set<HTMLElement>([root()]);
      document.querySelectorAll<HTMLElement>(".dash").forEach((d) => {
        if (d.parentElement?.closest(".dash")) return; /* the outer one already covers it */
        const all = [d, ...Array.from(d.getElementsByTagName("*"))];
        for (const n of all) {
          const el = n as HTMLElement;
          if (el.scrollHeight > el.clientHeight + 1 && el.clientHeight >= 40 && !el.closest(SKIP) && scrollsY(el)) found.add(el);
        }
      });
      recs.forEach((rec, el) => {
        if (!found.has(el) || !el.isConnected) drop(rec);
      });
      found.forEach((el) => {
        let rec = recs.get(el);
        if (!rec) {
          rec = make(el);
          recs.set(el, rec);
          if (el !== root()) el.classList.add("dsb-box");
          ro?.observe(el);
        }
        rec.rtl = el !== root() && getComputedStyle(el).direction === "rtl";
      });
      queue();
    }
    const rescan = () => {
      if (!scanT) scanT = setTimeout(scan, 150);
    };

    function update() {
      frame = 0;
      if (!layer.isConnected) document.body.appendChild(layer);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const hb = header()?.getBoundingClientRect().bottom ?? 0;
      recs.forEach((rec, el) => {
        if (rec.bar.parentNode !== layer) layer.appendChild(rec.bar);
        const page = el === root();
        const r = page ? new DOMRect(0, 0, vw, vh) : el.getBoundingClientRect();
        /* a board column: its bar sits in the gap beside it and runs along its cards only, not its sticky title */
        const gapBar = !page && el.hasAttribute("data-dsb-gap");
        const head = gapBar ? ((el.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0) : 0;
        const pad = gapBar ? 8 : PAD;
        const vis = page ? vh : el.clientHeight;
        const max = el.scrollHeight - vis;
        const scrollTop = page ? window.scrollY : el.scrollTop;
        const travel = vis - head - pad * 2;
        /* what part of it is on screen, cut by the boxes around it and the sticky header */
        let ct = 0;
        let cb = vh;
        if (!page) {
          for (const c of rec.clip) {
            const cr = c.getBoundingClientRect();
            ct = Math.max(ct, cr.top);
            cb = Math.min(cb, cr.bottom);
          }
          if (rec.underHeader) ct = Math.max(ct, hb);
        }
        const seenTop = Math.max(r.top, ct);
        const seenBottom = Math.min(r.bottom, cb);
        const hide = () => {
          rec.max = 0;
          if (!rec.bar.hidden) rec.bar.hidden = true;
        };
        if (!r.width || !r.height || max <= 1 || travel <= MIN || seenBottom <= seenTop || r.right <= 0 || r.left >= vw) return hide();
        /* a window over the page holds it still: the page has no bar then (owner, 22 Dec 2026: many bars at once) */
        if (page && (getComputedStyle(document.body).overflowY === "hidden" || document.elementFromPoint(vw / 2, vh / 2)?.closest('[aria-modal="true"]'))) return hide();
        /* covered by a dialog, a drawer or the like: no bar (tested at the middle of the part on screen) */
        if (!page) {
          const x = Math.min(Math.max(r.left + r.width / 2, 0), vw - 1);
          const y = Math.min(Math.max((seenTop + seenBottom) / 2, 0), vh - 1);
          const hit = document.elementFromPoint(x, y);
          if (hit && !el.contains(hit) && !hit.closest(".dsb-layer")) return hide();
        }
        const gap = gapBar && el.parentElement ? parseFloat(getComputedStyle(el.parentElement).columnGap) || 14 : 0;
        const x = gapBar ? r.right + gap / 2 : page || !rec.rtl ? r.right - (page ? 0 : el.clientLeft) - EDGE - BAR / 2 : r.left + el.clientLeft + EDGE + BAR / 2;
        const thumb = Math.min(travel, Math.max(MIN, (travel * (vis - head)) / (el.scrollHeight - head)));
        const off = (travel - thumb) * Math.min(1, Math.max(0, scrollTop / max));
        const top = r.top + (page ? 0 : el.clientTop) + head + pad + off;
        const cutTop = Math.max(0, ct - top);
        const cutBottom = Math.max(0, top + thumb - cb);
        if (cutTop + cutBottom >= thumb) return hide();
        /* a list, a calendar or the like open over its bar: the bar waits under it (owner, 23 Dec 2026: the bar of the
           products behind was drawn over the days list) */
        if (!page) {
          const under = (y: number) => {
            const on = document.elementsFromPoint(Math.min(Math.max(x, 0), vw - 1), y).find((n) => !n.closest(".dsb-layer"));
            return !on || el.contains(on) || on.contains(el);
          };
          const from = top + cutTop + 1;
          const to = top + thumb - cutBottom - 1;
          if (![from, (from + to) / 2, to].every(under)) return hide();
        }
        rec.max = max;
        rec.travel = travel;
        rec.thumb = thumb;
        const s = rec.bar.style;
        s.transform = `translate(${x - HIT / 2}px, ${top}px)`;
        s.height = `${thumb}px`;
        s.clipPath = cutTop || cutBottom ? `inset(${cutTop}px 0 ${cutBottom}px 0)` : "";
        rec.i.style.setProperty("--dsb-travel", `${travel}px`);
        rec.i.style.setProperty("--dsb-off", `${-off}px`);
        if (rec.bar.hidden) rec.bar.hidden = false;
      });
    }
    function queue() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    const onScroll = (e: Event) => {
      const t = e.target === document ? root() : (e.target as HTMLElement);
      if (t && t.nodeType === 1 && !recs.has(t) && t.closest(".dash") && !t.closest(SKIP)) rescan();
      queue();
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", rescan);
    /* boxes that grow or shrink with a transition (drawers, open/close panels) */
    document.addEventListener("transitionend", rescan, true);
    document.addEventListener("animationend", rescan, true);
    const mo = new MutationObserver((ms) => {
      for (const m of ms) {
        if (!layer.contains(m.target)) {
          rescan();
          queue();
          return;
        }
      }
    });
    mo.observe(html, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open", "dir"] });
    ro?.observe(document.body);
    scan();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (scanT) clearTimeout(scanT);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", rescan);
      document.removeEventListener("transitionend", rescan, true);
      document.removeEventListener("animationend", rescan, true);
      mo.disconnect();
      ro?.disconnect();
      recs.forEach(drop);
      layer.remove();
      html.classList.remove("dsb-on");
    };
  }, []);
  useNearBars();
  return null;
}

/* Boxes that scroll sideways (and the few that scroll both ways) keep their native bar, but it stays see-through until it
   is needed (owner, 10 Dec: "by default hidden unless the cursor is close"): it shows while the pointer is within NEAR px
   of where the box draws it, while the box scrolls, and for HOLD ms after. A data attribute marks a shown box (not a class:
   the watcher above rescans on every class change). The colours are in globals.css ([data-dsr]). Ported from the mock-up's
   scroll-reveal.js. */
const NEAR = 48;
const HOLD = 900;

function useNearBars() {
  useEffect(() => {
    const shown = new Set<HTMLElement>();
    const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
    let frame = 0;
    let at: { x: number; y: number } | null = null;

    /* a box with a native bar left: one that scrolls sideways (DashScrollbars draws the up-down ones itself) */
    const native = (el: Element | null): el is HTMLElement => {
      if (!(el instanceof HTMLElement) || el === document.body || el === document.documentElement || el.closest(SKIP)) return false;
      const cs = getComputedStyle(el);
      return scrolls(cs.overflowX) && el.scrollWidth > el.clientWidth + 1;
    };
    /* the pointer is near where this box draws a bar: its bottom edge, or for one that also scrolls up and down, its inline
       end (the left side in a right-to-left box) */
    const near = (el: HTMLElement, x: number, y: number) => {
      const r = el.getBoundingClientRect();
      if (x < r.left - 4 || x > r.right + 4 || y < r.top - 4 || y > r.bottom + 4) return false;
      if (r.bottom - y <= NEAR) return true;
      if (el.scrollHeight > el.clientHeight + 1 && scrolls(getComputedStyle(el).overflowY)) {
        const rtl = getComputedStyle(el).direction === "rtl";
        if ((rtl ? x - r.left : r.right - x) <= NEAR) return true;
      }
      return false;
    };
    const show = (el: HTMLElement) => {
      el.setAttribute("data-dsr", "");
      shown.add(el);
    };
    const hide = (el: HTMLElement) => {
      el.removeAttribute("data-dsr");
      shown.delete(el);
    };

    const check = () => {
      frame = 0;
      if (!at) return;
      const { x, y } = at;
      const hit = new Set<HTMLElement>();
      for (let el = document.elementFromPoint(x, y); el; el = el.parentElement) if (native(el) && near(el, x, y)) hit.add(el);
      hit.forEach(show);
      /* a box the pointer left: its bar fades unless it is still scrolling */
      shown.forEach((el) => {
        if (!hit.has(el) && !timers.has(el)) hide(el);
      });
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      at = { x: e.clientX, y: e.clientY };
      if (!frame) frame = requestAnimationFrame(check);
    };
    const onLeave = () => {
      at = null;
      shown.forEach((el) => !timers.has(el) && hide(el));
    };
    const onScroll = (e: Event) => {
      const el = e.target as Element;
      if (!native(el)) return;
      show(el);
      /* shown while it scrolls and HOLD ms after; then the pointer decides */
      clearTimeout(timers.get(el));
      timers.set(el, setTimeout(() => {
        timers.delete(el);
        if (!(at && near(el, at.x, at.y))) hide(el);
      }, HOLD));
    };

    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("scroll", onScroll, { capture: true });
      shown.forEach(hide);
    };
  }, []);
}
