"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Lang } from "@/components/content";
import { DESIGNER_DEMO, type DesignerDemoData } from "./designerDemo";
import { MARKETING } from "./marketingContent";

/* The moving parts of the store design and marketing pages (components/site/storeDesign.tsx, marketing.tsx), as the
   approved mock-up has them: the store designer at work, the coupons card, and the faded icons behind a page's title.
   Their styles are the landing page's (components/home.css .msd, .ui, .hero-art). Each one shows its first picture
   without script, and stays still when the visitor asks for less motion. */

/* The designer's pictures come in two sizes, for a designer 1200 or 2160 pixels wide (it is drawn 1080 wide at most): the
   small one is sharp on a phone and on a normal computer screen */
const DIR = "/landing/pages/solutions-b/designer";
const SMALL = "(max-width: 480px), (max-resolution: 1.1dppx)";
const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
function Still({ at, className, style }: { at: (size: 1200 | 2160) => string; className?: string; style?: React.CSSProperties }) {
  return (
    <picture>
      <source media={SMALL} srcSet={at(1200)} />
      <img className={className} src={at(2160)} alt="" style={style} />
    </picture>
  );
}
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

/* ---------------- the store designer at work ---------------- */

/** The designer with the Bastah Founders theme, working on its own: the cursor clicks something in the store, the side
    panel opens that part's settings, the text is typed in the panel while the store changes with it, then back to the
    list of sections. Four edits down the page, then it starts again (only while it is on screen). Every picture is a
    capture of the real designer (components/site/designerDemo.ts); the page brings the designer and the store under it, and
    the script the rest, once the box comes near the screen. */
export function DesignerDemo({ lang, label }: { lang: Lang; label: string }) {
  const X = DESIGNER_DEMO[lang];
  const { s: M, d: D, p: Q } = X;
  const designer = (size: number) => `/landing/themes/mada-designer/designer-${lang}-${size}.webp`;
  const box = useRef<HTMLDivElement>(null);
  const place = (r: { x: number; y: number; w: number }) => ({ left: pct(r.x, D.W), top: pct(r.y, D.H), width: pct(r.w, D.W) });
  const tb = D.toolbar;

  useEffect(() => {
    const el = box.current;
    if (!el || reduced()) return;
    return runDesigner(el, X, lang);
  }, [X, lang]);

  return (
    <div className="msd" role="img" aria-label={label} ref={box}>
      <Still className="msd__des" at={designer} />
      <div className="msd__store" style={{ ...place(D.store), bottom: 0 }}>
        <div className="msd__page">
          <Still className="msd__base" at={(size) => `${DIR}/${size}/store/${M.base}`} />
          {M.edits.map((ed, i) => (
            <span key={i} className="msd__edit" style={{ left: pct(ed.clip.x, M.baseW), top: pct(ed.clip.y, M.baseH), width: pct(ed.clip.width, M.baseW) }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={BLANK} alt="" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {ed.kind === "image" && <img className="msd__new" src={BLANK} alt="" />}
            </span>
          ))}
        </div>
      </div>
      {/* the designer's own toolbar again, over the store */}
      <span className="msd__tb" style={{ ...place(tb), height: pct(tb.h, D.H) }}>
        <Still at={designer} style={{ position: "absolute", left: pct(-tb.x, tb.w), top: pct(-tb.y, tb.h), width: pct(D.W, tb.w), height: pct(D.H, tb.h), maxWidth: "none" }} />
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="msd__panel" src={BLANK} alt="" style={place(Q.panel)} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="msd__field" alt="" src={BLANK} />
      <span className="msd__cur" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M4 2.5l15 9.2-6.6 1.3 3.9 7.4-2.9 1.5-3.9-7.5L4 19z" className="fill-fg" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  );
}

/** The designer's show, on the drawn box: runs while the box is on screen; gives back what stops it */
function runDesigner(box: HTMLDivElement, X: DesignerDemoData, lang: Lang): () => void {
  const { s: M, d: D, p: Q } = X;
  const dir = `${DIR}/${matchMedia(SMALL).matches ? 1200 : 2160}`, SD = `${dir}/store/`, DD = `${dir}/panel/`;
  const ar = lang === "ar";
  const q = <T extends Element>(sel: string) => box.querySelector(sel) as T;
  const store = q<HTMLElement>(".msd__store"), page = q<HTMLElement>(".msd__page"), panel = q<HTMLImageElement>(".msd__panel");
  const field = q<HTMLImageElement>(".msd__field"), cur = q<HTMLElement>(".msd__cur");
  const spans = Array.from(box.querySelectorAll<HTMLElement>(".msd__edit"));
  /* an edit's pictures are fetched while the one before it plays, and held here so each loop does not ask for them again */
  const held = new Map<string, HTMLImageElement>();
  const fetchEdit = (i: number) => {
    const ed = M.edits[i], qe = Q.edits[i];
    if (!ed) return;
    for (const f of [...ed.frames.map((x) => SD + x), ...[qe.open, qe.list, qe.swapped, ...qe.frames].flatMap((x) => (x ? DD + x : []))]) {
      if (held.has(f)) continue;
      const pic = new Image();
      pic.src = f;
      held.set(f, pic);
    }
  };

  let timers: ReturnType<typeof setTimeout>[] = [], running = false, T = 0;
  const at = (ms: number, fn: () => void) => { timers.push(setTimeout(fn, ms)); };
  const stop = () => { timers.forEach(clearTimeout); timers = []; running = false; };
  const viewH = () => (store.offsetHeight * M.baseW) / store.offsetWidth;
  const scrollTo = (s: number, ms: number) => {
    s = Math.max(0, Math.min(s, M.baseH - viewH()));
    page.style.transition = ms ? `transform ${ms}ms cubic-bezier(.45,0,.35,1)` : "none";
    page.style.transform = `translateY(-${pct(s, M.baseH)})`;
  };
  const toEl = (el: Element, px: number, py: number) => {
    const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
    cur.style.transform = `translate(${r.left - b.left + r.width * px}px,${r.top - b.top + r.height * py}px)`;
  };
  /* a rectangle in the designer's pixels (1440 x 900) */
  const toRect = (r: { x: number; y: number; w: number; h: number }, px: number, py: number) => {
    const w = box.offsetWidth / D.W;
    cur.style.transform = `translate(${(r.x + r.w * px) * w}px,${(r.y + r.h * py) * w}px)`;
  };
  const click = () => { cur.classList.add("click"); setTimeout(() => cur.classList.remove("click"), 170); };
  const wheel = (n: number) => cur.animate([{ marginTop: "0" }, { marginTop: "5px" }, { marginTop: "0" }], { duration: 420, iterations: n });
  const showField = (r: { x: number; y: number; w: number }, f: string) => {
    field.style.cssText = `left:${pct(r.x, D.W)};top:${pct(r.y, D.H)};width:${pct(r.w, D.W)};display:block`;
    field.src = DD + f;
  };
  const reset = () => {
    scrollTo(0, 0);
    spans.forEach((s, i) => { s.classList.remove("on", "swapped"); (s.firstChild as HTMLImageElement).src = SD + M.edits[i].frames[0]; });
    panel.src = `${DD}list-${lang}-0.webp`;
    field.style.display = "none";
  };
  /* near the screen: the first pictures over the designer, and those of the first edit */
  const near = new IntersectionObserver(
    (es) => {
      if (!es[0].isIntersecting) return;
      near.disconnect();
      reset();
      spans.forEach((s, i) => { if (M.edits[i].kind === "image") (s.lastChild as HTMLImageElement).src = SD + M.edits[i].frames[1]; });
      fetchEdit(0);
    },
    { rootMargin: "600px 0px" },
  );
  near.observe(box);
  const cycle = () => {
    reset();
    T = 0;
    toEl(store, ar ? 0.35 : 0.65, 0.3);
    M.edits.forEach((ed, i) => {
      const span = spans[i], qe = Q.edits[i];
      at(T, () => fetchEdit(i + 1));
      if (i > 0) {
        at(T, () => toEl(store, 0.5, 0.5));
        at(T + 300, () => { wheel(4); scrollTo(ed.clip.y - viewH() * 0.3, 1500); });
        T += 2000;
      } else T += 700;
      /* click it in the store: its settings open in the panel */
      at(T, () => toEl(span, 0.6, 0.5)); T += 1000;
      at(T, () => { click(); span.classList.add("on"); panel.src = DD + qe.open; }); T += 900;
      if (ed.kind === "text" && qe.field) {
        const fr = qe.field;
        /* into the field, then type: the field and the store change together */
        at(T, () => toRect(fr, ar ? 0.8 : 0.2, 0.55)); T += 950;
        at(T, () => { click(); showField(fr, qe.frames[0]); }); T += 350;
        const n = Math.max(qe.frames.length, ed.frames.length), step = 110;
        for (let k = 0; k < n; k++) {
          at(T + k * step, () => {
            field.src = DD + qe.frames[Math.min(qe.frames.length - 1, Math.round((k * (qe.frames.length - 1)) / (n - 1)))];
            (span.firstChild as HTMLImageElement).src = SD + ed.frames[Math.min(ed.frames.length - 1, Math.round((k * (ed.frames.length - 1)) / (n - 1)))];
          });
        }
        T += n * step + 500;
      } else if (qe.pic) {
        const pic = qe.pic;
        /* "Change" on the banner picture: the new picture in the panel and in the store */
        at(T, () => toRect(pic, ar ? 0.18 : 0.82, 0.1)); T += 950;
        at(T, () => { click(); if (qe.swapped) panel.src = DD + qe.swapped; span.classList.add("swapped"); }); T += 1300;
      }
      /* back to the list of sections */
      at(T, () => { span.classList.remove("on"); toRect(qe.back, 0.5, 0.5); }); T += 950;
      at(T, () => { click(); field.style.display = "none"; panel.src = DD + qe.list; }); T += 800;
    });
    /* down to the end of the store, a short pause, then straight back to the start */
    at(T, () => { toEl(store, 0.5, 0.55); wheel(6); scrollTo(M.baseH, 2600); }); T += 3400;
    at(T, () => scrollTo(0, 1500)); T += 1900;
    at(T, reset); T += 900;
    at(T, cycle);
  };
  const io = new IntersectionObserver(
    (es) => {
      if (es[0].isIntersecting) { if (!running) { running = true; at(400, cycle); } }
      else stop();
    },
    { threshold: 0.25 },
  );
  io.observe(box);
  return () => { near.disconnect(); io.disconnect(); stop(); };
}

/* ---------------- the coupons card ---------------- */

const svgProps = { xmlns: "http://www.w3.org/2000/svg", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

/** The coupons card as the mock-up has it (home.css .ui): WELCOME10 active, the other statuses, and export. Still. */
export function CouponsCard({ lang }: { lang: Lang }) {
  const c = MARKETING.offers.card;
  return (
    <div className="ui sb-coupons">
      <div className="ui__title">
        <span>{c.title[lang]}</span>
      </div>
      <div className="ui__row">
        <span className="ui__ok" style={{ background: "var(--brand-tint)", color: "var(--brand-deep)" }}>
          <svg {...svgProps}><path d="M2 5C2 3.343146 3.343146 2 5 2L11.171573 2C11.702006 2 12.210714 2.210714 12.585786 2.585786L21.414213 11.414213C22.195262 12.195262 22.195262 13.461592 21.414213 14.24264L14.24264 21.414213C13.461592 22.195262 12.195262 22.195262 11.414213 21.414213L2.585786 12.585786C2.210714 12.210714 2 11.702006 2 11.171573Z" /><path d="M9.5 8C9.5 8.8284 8.8284 9.5 8 9.5C7.1716 9.5 6.5 8.8284 6.5 8C6.5 7.1716 7.1716 6.5 8 6.5C8.8284 6.5 9.5 7.1716 9.5 8Z" fill="currentColor" stroke="none" /></svg>
        </span>
        <b style={{ direction: "ltr" }}>WELCOME10</b>
        <span className="end muted" style={{ fontWeight: 500 }}>{c.active[lang]}</span>
      </div>
      <div className="ui__row">
        <span className="ui__ok">
          <svg {...svgProps}><path d="M12 6L12 12L17 12M12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2Z" /></svg>
        </span>
        <b>{c.others[lang]}</b>
      </div>
      <div className="ui__row">
        <span className="ui__ok">
          <svg {...svgProps}><path d="M12 3V14M8 10L12 14L16 10M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18" /></svg>
        </span>
        <b>{c.export[lang]}</b>
      </div>
    </div>
  );
}

/* ---------------- the faded icons behind a page's title ---------------- */

const ICONS: Record<string, string> = {
  megaphone: '<path d="M16 5.5C17.42 4.886 18.788 4.02 20 3.214C20.186 3.095 20.407 3.022 20.638 3.004C20.869 2.986 21.101 3.024 21.309 3.113C21.517 3.202 21.691 3.339 21.813 3.508C21.935 3.677 22 3.872 22 4.071V17.429C22 17.628 21.935 17.823 21.813 17.992C21.691 18.161 21.517 18.298 21.309 18.387C21.101 18.476 20.869 18.516 20.638 18.496C20.407 18.478 20.186 18.405 20 18.286C18.788 17.48 17.42 16.614 16 16C14.849 15.4 13.664 15 12.5 15H5C3.34315 15 2 13.6569 2 12V9.5C2 7.84315 3.34315 6.5 5 6.5H12.5C13.664 6.5 14.849 6.1 16 5.5ZM10 15V19C10 20.1046 9.10457 21 8 21C6.2 21 5.5 18.5 5.5 15M16 5.5V16"/>',
  coupon: '<path d="M5 4H19C20.65685 4 22 5.34315 22 7V9C20.34315 9 19 10.34315 19 12C19 13.65685 20.34315 15 22 15V17C22 18.65685 20.65685 20 19 20H5C3.34315 20 2 18.65685 2 17V15C3.65685 15 5 13.65685 5 12C5 10.34315 3.65685 9 2 9V7C2 5.34315 3.34315 4 5 4ZM9 15L15 9"/><path d="M10.5 8.5C10.5 9.3284 9.8284 10 9 10C8.1716 10 7.5 9.3284 7.5 8.5C7.5 7.6716 8.1716 7 9 7C9.8284 7 10.5 7.6716 10.5 8.5ZM16.5 15.5C16.5 16.3284 15.8284 17 15 17C14.1716 17 13.5 16.3284 13.5 15.5C13.5 14.6716 14.1716 14 15 14C15.8284 14 16.5 14.6716 16.5 15.5Z" fill="currentColor" stroke="none"/>',
  email: '<path d="M5 4H19C20.6569 4 22 5.34315 22 7V17C22 18.6569 20.6569 20 19 20H5C3.34315 20 2 18.6569 2 17V7C2 5.34315 3.34315 4 5 4ZM2 7L11.2929 11C11.7154 11.2817 12.2846 11.2817 12.7071 11L22 7"/>',
  sparkle: '<path d="M15.4651 9.1794L16.7409 12.4141C16.8933 12.8006 17.1994 13.1067 17.5859 13.2591L20.8206 14.5349C21.0117 14.6102 21.1372 14.7947 21.1372 15C21.1372 15.2053 21.0117 15.3898 20.8206 15.4651L17.5859 16.7409C17.1994 16.8933 16.8933 17.1994 16.7409 17.5859L15.4651 20.8206C15.3898 21.0117 15.2053 21.1372 15 21.1372C14.7947 21.1372 14.6102 21.0117 14.5349 20.8206L13.2591 17.5859C13.1067 17.1994 12.8006 16.8933 12.4141 16.7409L9.1794 15.4651C8.9883 15.3898 8.8628 15.2053 8.8628 15C8.8628 14.7947 8.9883 14.6102 9.1794 14.5349L12.4141 13.2591C12.8006 13.1067 13.1067 12.8006 13.2591 12.4141L14.5349 9.1794C14.6102 8.9883 14.7947 8.8628 15 8.8628C15.2053 8.8628 15.3898 8.9883 15.4651 9.1794ZM6.7151 3.1794L7.2131 4.4419C7.3655 4.8285 7.6715 5.1345 8.0581 5.2869L9.3206 5.7849C9.5117 5.8602 9.6372 6.0447 9.6372 6.25C9.6372 6.4553 9.5117 6.6398 9.3206 6.7151L8.0581 7.2131C7.6715 7.3655 7.3655 7.6715 7.2131 8.0581L6.7151 9.3206C6.6398 9.5117 6.4553 9.6372 6.25 9.6372C6.0447 9.6372 5.8602 9.5117 5.7849 9.3206L5.2869 8.0581C5.1345 7.6715 4.8285 7.3655 4.4419 7.2131L3.1794 6.7151C2.9883 6.6398 2.8628 6.4553 2.8628 6.25C2.8628 6.0447 2.9883 5.8602 3.1794 5.7849L4.4419 5.2869C4.8285 5.1345 5.1345 4.8285 5.2869 4.4419L5.7849 3.1794C5.8602 2.9883 6.0447 2.8628 6.25 2.8628C6.4553 2.8628 6.6398 2.9883 6.7151 3.1794Z" fill="none"/>',
  cart: '<path d="M2 3H3.2192C3.6781 3 4.0781 3.3123 4.1894 3.7575L5 7M5 7H20.9978C21.7204 7 22.2044 7.74289 21.9126 8.40393L19.2632 14.4039C19.1032 14.7662 18.7445 15 18.3484 15H7.78078C7.32191 15 6.92193 14.6877 6.81063 14.2425L5 7Z"/><path d="M10.5 20.5C10.5 21.3284 9.8284 22 9 22C8.1716 22 7.5 21.3284 7.5 20.5C7.5 19.6716 8.1716 19 9 19C9.8284 19 10.5 19.6716 10.5 20.5ZM18.5 20.5C18.5 21.3284 17.8284 22 17 22C16.1716 22 15.5 21.3284 15.5 20.5C15.5 19.6716 16.1716 19 17 19C17.8284 19 18.5 19.6716 18.5 20.5Z" fill="currentColor" stroke="none"/>',
  message: '<path d="M20.7157 17.6765 C21.5425 16.9419 22 15.9885 22 15 C22 12.7909 19.7614 11 17 11 C14.2386 11 12 12.7909 12 15 C12 17.2091 14.2386 19 17 19 C17.4078 19 17.814 18.9601 18.2096 18.8812 L20.5 20 L20.7157 17.6765 ZM8.0633 13.955 C7.8086 13.9305 7.5559 13.8959 7.3065 13.8515 L4.1 15.25 L3.798 12.3457 C2.6405 11.4274 2 10.2356 2 9 C2 6.2386 5.134 4 9 4 C11.8401 4 14.3988 5.2258 15.4765 7.1027" fill="none"/>',
  people: '<path d="M8 13H10C13.3137 13 16 15.6863 16 19V20C16 20.5523 15.5523 21 15 21H3C2.44772 21 2 20.5523 2 20V19C2 15.6863 4.68629 13 8 13ZM9 3C10.6569 3 12 4.34315 12 6C12 7.65685 10.6569 9 9 9C7.34315 9 6 7.65685 6 6C6 4.34315 7.34315 3 9 3ZM16 3C17.6569 3 19 4.34315 19 6C19 7.65685 17.6569 9 16 9M18.3333 13.4713C20.554 14.409 22 16.589 22 19V20C22 20.5523 21.5523 21 21 21"/>',
  bell: '<path d="M12 3C14.7614 3 17 5.23858 17 8C17 13 19 14 19 15C19 15.5523 18.5523 16 18 16H6C5.44772 16 5 15.5523 5 15C5 14 7 13 7 8C7 5.23858 9.23858 3 12 3ZM10.2679 20C10.6252 20.6188 11.2855 21 12 21C12.7145 21 13.3748 20.6188 13.7321 20M21 8C21 6.22 20.4722 4.48 19.4833 3M3 8C3 6.22 3.5278 4.48 4.5167 3" fill="none"/>',
  box: '<path d="M2.3084 7.0066L12 12M12 12L21.6916 7.0066M7 4.3017L17 9.4239M12 12L12 22C11.6888 22 11.3776 21.9274 11.0925 21.7822L3.0925 17.7086C2.4221 17.3672 2 16.6786 2 15.9263L2 8.0737C2 7.3214 2.4221 6.6328 3.0925 6.2914L11.0925 2.2178C11.6627 1.9274 12.3373 1.9274 12.9075 2.2178L20.9075 6.2914C21.5779 6.6328 22 7.3214 22 8.0737L22 12M16 19L18 21L22 17"/>',
  reports: '<path d="M4 9V22M12 2V22M20 16V22"/>',
  store: '<path d="M2 7.5L2 6.362C2 6.1281 2.082 5.9016 2.2318 5.7219L4.2002 3.3598C4.3901 3.1318 4.6716 3 4.9684 3L19.0316 3C19.3284 3 19.6099 3.1318 19.7998 3.3598L21.7682 5.7219C21.918 5.9016 22 6.1281 22 6.362L22 7.5C22 8.8807 20.8807 10 19.5 10C18.8281 10 18.1845 9.7296 17.7143 9.2496C17.5262 9.0577 17.2688 8.9495 17 8.9495C16.7312 8.9495 16.4738 9.0577 16.2857 9.2496C15.8155 9.7296 15.1719 10 14.5 10C13.8281 10 13.1845 9.7296 12.7143 9.2496C12.5262 9.0577 12.2688 8.9495 12 8.9495C11.7312 8.9495 11.4738 9.0577 11.2857 9.2496C10.8155 9.7296 10.1719 10 9.5 10C8.8281 10 8.1845 9.7296 7.7143 9.2496C7.5262 9.0577 7.2688 8.9495 7 8.9495C6.7312 8.9495 6.4738 9.0577 6.2857 9.2496C5.8155 9.7296 5.1719 10 4.5 10C3.1193 10 2 8.8807 2 7.5ZM4 10L4 19C4 20.1046 4.8954 21 6 21L18 21C19.1046 21 20 20.1046 20 19L20 10M9 21L9 15C9 14.4477 9.4477 14 10 14L14 14C14.5523 14 15 14.4477 15 15L15 21M7 8.9495L7 6.362M12 8.9495L12 6.362M17 8.9495L17 6.362" fill="none"/>',
  texts: '<path d="M4 6L4 5C4 3.8954 4.8954 3 6 3L18 3C19.1046 3 20 3.8954 20 5L20 6M12 3L12 21M8 21L16 21" fill="none"/>',
  palette: '<path d="M15.2184 21.4679C14.1819 21.8203 13.0947 22 12 22C6.4772 22 2 17.5228 2 12C2 6.4772 6.4772 2 12 2C17.5228 2 22 6.4772 22 12C22 13.7005 20.6215 15.079 18.921 15.079C18.7666 15.079 18.6124 15.0674 18.4598 15.0443C18.3111 15.0217 18.1608 15.0104 18.0104 15.0104C16.3536 15.0104 15.0104 16.3536 15.0104 18.0104C15.0104 18.6956 15.2449 19.3601 15.675 19.8935C15.8184 20.0713 15.8965 20.2928 15.8965 20.5212C15.8965 20.9494 15.6238 21.3301 15.2184 21.4679Z" fill="none"/><path d="M11.6189 17.1683C11.6189 17.9967 10.9473 18.6683 10.1189 18.6683C9.2905 18.6683 8.6189 17.9967 8.6189 17.1683C8.6189 16.3399 9.2905 15.6683 10.1189 15.6683C10.9473 15.6683 11.6189 16.3399 11.6189 17.1683ZM8.1304 13.1904C8.1304 14.0188 7.4588 14.6904 6.6304 14.6904C5.8019 14.6904 5.1304 14.0188 5.1304 13.1904C5.1304 12.362 5.8019 11.6904 6.6304 11.6904C7.4588 11.6904 8.1304 12.362 8.1304 13.1904ZM9.6109 8.1109C9.6109 8.9393 8.9393 9.6109 8.1109 9.6109C7.2825 9.6109 6.6109 8.9393 6.6109 8.1109C6.6109 7.2825 7.2825 6.6109 8.1109 6.6109C8.9393 6.6109 9.6109 7.2825 9.6109 8.1109ZM14.6904 6.6304C14.6904 7.4588 14.0188 8.1304 13.1904 8.1304C12.362 8.1304 11.6904 7.4588 11.6904 6.6304C11.6904 5.8019 12.362 5.1304 13.1904 5.1304C14.0188 5.1304 14.6904 5.8019 14.6904 6.6304ZM18.6683 10.1189C18.6683 10.9473 17.9967 11.6189 17.1683 11.6189C16.3399 11.6189 15.6683 10.9473 15.6683 10.1189C15.6683 9.2905 16.3399 8.6189 17.1683 8.6189C17.9967 8.6189 18.6683 9.2905 18.6683 10.1189Z" fill="currentColor" stroke="none"/>',
  pages: '<path d="M14 2H8C5.79086 2 4 3.79086 4 6V18C4 20.2091 5.79086 22 8 22H16C18.2091 22 20 20.2091 20 18V8L14 2ZM14 2V5C14 6.65685 15.3431 8 17 8H20M8 13H12M8 17H16"/>',
  eye: '<path d="M2 12C3.0523 7.3229 7.206 4 12 4C16.794 4 20.9477 7.3229 22 12C20.9477 16.6771 16.794 20 12 20C7.206 20 3.0523 16.6771 2 12ZM15 12C15 13.6569 13.6569 15 12 15C10.3431 15 9 13.6569 9 12C9 10.3431 10.3431 9 12 9C13.6569 9 15 10.3431 15 12Z"/>',
  undo: '<path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="M3 17.9998C3 13.9534 5.3726 10.283 9.0622 8.6216C12.7518 6.9602 17.0727 7.6166 20.1025 10.2987M21 6.0002V11H16"/>',
  nav: '<path d="M4 3H9C9.55228 3 10 3.44772 10 4V11C10 11.55228 9.55228 12 9 12H4C3.44772 12 3 11.55228 3 11V4C3 3.44772 3.44772 3 4 3ZM4 16H9C9.55228 16 10 16.44772 10 17V20C10 20.55228 9.55228 21 9 21H4C3.44772 21 3 20.55228 3 20V17C3 16.44772 3.44772 16 4 16ZM15 3H20C20.55228 3 21 3.44772 21 4V7C21 7.55228 20.55228 8 20 8H15C14.44772 8 14 7.55228 14 7V4C14 3.44772 14.44772 3 15 3ZM15 12H20C20.55228 12 21 12.44772 21 13V20C21 20.55228 20.55228 21 20 21H15C14.44772 21 14 20.55228 14 20V13C14 12.44772 14.44772 12 15 12Z"/>',
  upload: '<path d="M12 14V3M8 7L12 3L16 7M4 18V19C4 20.1046 4.89543 21 6 21H18C19.1046 21 20 20.1046 20 19V18"/>',
  sidebar: '<path d="M6 3H18C19.6569 3 21 4.34315 21 6V18C21 19.6569 19.6569 21 18 21H6C4.34315 21 3 19.6569 3 18V6C3 4.34315 4.34315 3 6 3ZM9 3V21"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5L5 20"/>',
  droplet: '<path d="M12 3C9 7 6 10.2 6 14a6 6 0 0 0 12 0c0-3.8-3-7-6-11Z"/>',
  picker: '<path d="m15 6 3.4-3.4a2.12 2.12 0 0 1 3 3L18 9"/><path d="m12 6 6 6"/><path d="M14 8 4.5 17.5 3 21l3.5-1.5L16 10"/>',
  /* painting tools for the store design page (Lucide, ISC licence; owner 16 Dec 2026: "nothing related to painting") */
  roller: '<rect width="16" height="6" x="2" y="2" rx="2"/><path d="M10 16v-2a2 2 0 0 1 2-2h8a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect width="4" height="6" x="8" y="16" rx="1"/>',
  bucket: '<path d="m19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z"/><path d="m5 2 5 5"/><path d="M2 13h15"/><path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  swatches: '<path d="M11 17a4 4 0 0 1-8 0V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2Z"/><path d="M16.7 13H19a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H7"/><path d="M7 17h.01"/><path d="m11 8 2.3-2.3a2.4 2.4 0 0 1 3.404.004L18.6 7.6a2.4 2.4 0 0 1 .026 3.434L9.9 19.8"/>',
  spray: '<path d="M3 3h.01"/><path d="M7 5h.01"/><path d="M11 7h.01"/><path d="M3 7h.01"/><path d="M7 9h.01"/><path d="M3 11h.01"/><rect width="4" height="4" x="15" y="5"/><path d="m19 9 2 2v10c0 .6-.4 1-1 1h-6c-.6 0-1-.4-1-1V11l2-2"/><path d="m13 14 8-2"/><path d="m13 19 8-2"/>',
  eraser: '<path d="M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21"/><path d="m5.082 11.09 8.828 8.828"/>',
  blend: '<circle cx="9" cy="9" r="7"/><circle cx="15" cy="15" r="7"/>',
  easel: '<rect x="4" y="3" width="16" height="11" rx="1.5"/><path d="M12 14v3M8 21l3-4M16 21l-3-4"/><path d="m8 11 3-3 2 2 3-3"/>',
  card: '<path d="M3 4L3 9C3 9.5523 3.4477 10 4 10L11 10C11.5523 10 12 9.5523 12 9L12 4C12 3.4477 11.5523 3 11 3L4 3C3.4477 3 3 3.4477 3 4ZM16 4L16 9C16 9.5523 16.4477 10 17 10L20 10C20.5523 10 21 9.5523 21 9L21 4C21 3.4477 20.5523 3 20 3L17 3C16.4477 3 16 3.4477 16 4ZM3 15L3 20C3 20.5523 3.4477 21 4 21L7 21C7.5523 21 8 20.5523 8 20L8 15C8 14.4477 7.5523 14 7 14L4 14C3.4477 14 3 14.4477 3 15ZM12 15L12 20C12 20.5523 12.4477 21 13 21L20 21C20.5523 21 21 20.5523 21 20L21 15C21 14.4477 20.5523 14 20 14L13 14C12.4477 14 12 14.4477 12 15Z" fill="none"/>',
};
/* where each icon sits: start %, top %, size in px, turn in degrees */
const SLOTS = [[3, 8, 112, -8], [27, 2, 84, 8], [49, 12, 104, -5], [72, 4, 78, 10], [9, 46, 88, 7], [33, 38, 124, -6], [59, 44, 92, 5], [84, 34, 70, -10], [19, 76, 80, -9], [45, 74, 104, 6], [73, 72, 86, -4]];
const SETS = {
  /* marketing: the dashboard's marketing icons, flying out of the megaphone (the 6th) */
  burst: ["coupon", "email", "sparkle", "eye", "cart", "megaphone", "message", "bell", "people", "box", "reports"],
  /* store design: painting tools and paint (palette, roller, bucket, spray, swatches...), painted in one after another by a brush */
  draw: ["palette", "roller", "droplet", "pencil", "bucket", "swatches", "spray", "picker", "easel", "blend", "eraser"],
};
/* Lucide «brush» (ISC licence), the owner's pick 16 Dec 2026: the bristle tip at the bottom left, where the paint stroke pivots */
const BRUSH = <><path d="m11 10 3 3" /><path d="M6.5 21A3.5 3.5 0 1 0 3 17.5a2.62 2.62 0 0 1-.708 1.792A1 1 0 0 0 3 21z" /><path d="M9.969 17.031 21.378 5.624a1 1 0 0 0-3.002-3.002L6.967 14.031" /></>;

/** A big faded cluster of the app's own icons behind the page's title (the `.phero` of components/site/parts.tsx
    PageHero, which this joins once the page is open): "burst" (marketing) the icons fly out of a megaphone that sends
    out waves; "draw" (store design) a paint brush paints them in one after another. */
export function HeroArt({ kind }: { kind: "burst" | "draw" }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const art = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = document.querySelector<HTMLElement>(".lp .phero");
    if (!h) return;
    h.classList.add("art-hero");
    setHost(h);
    return () => h.classList.remove("art-hero");
  }, []);

  useEffect(() => {
    const box = art.current;
    if (!box) return;
    const its = Array.from(box.querySelectorAll<HTMLElement>("i"));
    const timers: ReturnType<typeof setTimeout>[] = [];
    let raf = 0;
    if (kind === "burst") {
      const mega = its[5], cb = box.getBoundingClientRect(), m = mega.getBoundingClientRect();
      const mx = m.left + m.width / 2, my = m.top + m.height / 2;
      mega.classList.add("src");
      its.forEach((el, k) => {
        if (k === 5) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--fx", `${mx - (r.left + r.width / 2)}px`);
        el.style.setProperty("--fy", `${my - (r.top + r.height / 2)}px`);
        el.style.setProperty("--d", `${(0.9 + Math.abs(k - 5) * 0.12 + (k % 2) * 0.08).toFixed(2)}s`);
      });
      box.querySelectorAll<HTMLElement>(".hero-art__wave").forEach((w, k) => {
        w.style.left = `${m.left - cb.left + m.width * 0.62}px`;
        w.style.top = `${m.top - cb.top + m.height * 0.45}px`;
        w.style.animationDelay = `${0.5 + k * 0.45}s`;
      });
      void box.offsetWidth;
      raf = requestAnimationFrame(() => { box.classList.remove("hero-art--prep"); box.classList.add("go"); });
      return () => cancelAnimationFrame(raf);
    }
    /* draw: icons in the faded edge draw in by themselves; the brush starts at the top visible icon and goes to the nearest next */
    const brush = box.querySelector<HTMLElement>(".hero-art__brush");
    if (!brush || reduced()) { box.classList.add("hero-art--done"); return; }
    const STEP = 560, B = 60;
    const c0 = box.getBoundingClientRect(), cx = c0.left + c0.width / 2, cy = c0.top + c0.height / 2;
    const pts = its.map((el) => {
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      return { el, x, y, far: Math.hypot((x - cx) / (c0.width / 2), (y - cy) / (c0.height / 2)) > 0.78 };
    });
    pts.filter((p) => p.far).forEach((p) => p.el.classList.add("drawn"));
    const left = pts.filter((p) => !p.far), path: typeof pts = [];
    let cur = left.sort((p, q) => p.y - q.y).shift();
    while (cur) {
      path.push(cur);
      const c = cur;
      left.sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y));
      cur = left.shift();
    }
    const go = (k: number) => {
      if (k >= path.length) { brush.classList.add("off"); return; }
      const c = box.getBoundingClientRect(), r = path[k].el.getBoundingClientRect();
      brush.style.left = `${r.left - c.left + r.width * 0.55}px`;
      brush.style.top = `${r.top - c.top + r.height * 0.5 - B}px`;
      timers.push(setTimeout(() => path[k].el.classList.add("drawn"), k ? 260 : 60));
      timers.push(setTimeout(() => go(k + 1), STEP));
    };
    /* start on the first icon straight away, without flying in */
    brush.style.transition = "none";
    go(0);
    void brush.offsetWidth;
    brush.style.transition = "";
    brush.classList.add("on");
    return () => timers.forEach(clearTimeout);
  }, [kind, host]);

  if (!host) return null;
  const draw = kind === "draw";
  return createPortal(
    <div ref={art} className={`hero-art ${draw ? "hero-art--draw" : "hero-art--burst hero-art--prep"}`} aria-hidden="true">
      {SETS[kind].map((k, i) => {
        const [x, y, size, turn] = SLOTS[i];
        const inner = draw ? ICONS[k].replace(/<(path|rect|circle) /g, '<$1 pathLength="1" ') : ICONS[k];
        const style = { insetInlineStart: `${x}%`, top: `${y}%`, width: size, height: size, rotate: `${turn}deg`, "--d": `${(0.25 + i * 0.14).toFixed(2)}s`, "--k": `-${(i * 0.9).toFixed(1)}s` } as React.CSSProperties;
        return (
          <i key={k} style={style}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: inner }} />
          </i>
        );
      })}
      {draw ? (
        <span className="hero-art__brush">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{BRUSH}</svg>
        </span>
      ) : (
        <>
          <span className="hero-art__wave" />
          <span className="hero-art__wave" />
          <span className="hero-art__wave" />
        </>
      )}
    </div>,
    host,
  );
}
