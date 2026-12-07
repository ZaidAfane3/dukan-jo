"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Lang } from "@/components/content";
import { DESIGNER_DEMO, type DesignerDemoData } from "./designerDemo";
import { MARKETING } from "./marketingContent";

/* The moving parts of the store design and marketing pages (components/site/storeDesign.tsx, marketing.tsx), as the
   approved mock-up has them: the store designer at work, the coupons card, and the faded icons behind a page's title.
   Their styles are the landing page's (components/home.css .msd, .cpn, .hero-art). Each one shows its first picture
   without script, and stays still when the visitor asks for less motion. */

const DIR = "/landing/pages/solutions-b/designer";
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

/* ---------------- the store designer at work ---------------- */

/** The designer with the Dukkan Founders theme, working on its own: the cursor clicks something in the store, the side
    panel opens that part's settings, the text is typed in the panel while the store changes with it, then back to the
    list of sections. Four edits down the page, then it starts again (only while it is on screen). Every picture is a
    capture of the real designer (components/site/designerDemo.ts). */
export function DesignerDemo({ lang, label }: { lang: Lang; label: string }) {
  const X = DESIGNER_DEMO[lang];
  const { s: M, d: D, p: Q } = X;
  const SD = `${DIR}/store/`, DD = `${DIR}/panel/`;
  const designer = `/landing/themes/mada-designer/designer-${lang}.jpg`;
  const box = useRef<HTMLDivElement>(null);
  const place = (r: { x: number; y: number; w: number }) => ({ left: pct(r.x, D.W), top: pct(r.y, D.H), width: pct(r.w, D.W) });
  const tb = D.toolbar;

  useEffect(() => {
    const el = box.current;
    if (!el || reduced()) return;
    return runDesigner(el, X, lang, SD, DD);
  }, [X, lang, SD, DD]);

  return (
    <div className="msd" role="img" aria-label={label} ref={box}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="msd__des" src={designer} alt="" />
      <div className="msd__store" style={{ ...place(D.store), bottom: 0 }}>
        <div className="msd__page">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="msd__base" src={SD + M.base} alt="" />
          {M.edits.map((ed, i) => (
            <span key={i} className="msd__edit" style={{ left: pct(ed.clip.x, M.baseW), top: pct(ed.clip.y, M.baseH), width: pct(ed.clip.width, M.baseW) }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={SD + ed.frames[0]} alt="" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {ed.kind === "image" && <img className="msd__new" src={SD + ed.frames[1]} alt="" />}
            </span>
          ))}
        </div>
      </div>
      <span
        className="msd__tb"
        style={{
          ...place(tb),
          height: pct(tb.h, D.H),
          backgroundImage: `url(${designer})`,
          backgroundSize: `${pct(D.W, tb.w)} auto`,
          backgroundPosition: `${pct(tb.x, D.W - tb.w)} ${pct(tb.y, D.H - tb.h)}`,
        }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="msd__panel" src={`${DD}list-${lang}-0.jpg`} alt="" style={place(Q.panel)} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="msd__field" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" />
      <span className="msd__cur" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M4 2.5l15 9.2-6.6 1.3 3.9 7.4-2.9 1.5-3.9-7.5L4 19z" fill="#1b120c" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      </span>
    </div>
  );
}

/** The designer's show, on the drawn box: runs while the box is on screen; gives back what stops it */
function runDesigner(box: HTMLDivElement, X: DesignerDemoData, lang: Lang, SD: string, DD: string): () => void {
  const { s: M, d: D, p: Q } = X;
  const ar = lang === "ar";
  const q = <T extends Element>(sel: string) => box.querySelector(sel) as T;
  const store = q<HTMLElement>(".msd__store"), page = q<HTMLElement>(".msd__page"), panel = q<HTMLImageElement>(".msd__panel");
  const field = q<HTMLImageElement>(".msd__field"), cur = q<HTMLElement>(".msd__cur");
  const spans = Array.from(box.querySelectorAll<HTMLElement>(".msd__edit"));
  const pre = (f: string) => { new Image().src = f; };
  M.edits.forEach((ed) => ed.frames.forEach((f) => pre(SD + f)));
  Q.edits.forEach((ed) => [ed.open, ed.list, ed.swapped, ...ed.frames].forEach((f) => f && pre(DD + f)));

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
    panel.src = `${DD}list-${lang}-0.jpg`;
    field.style.display = "none";
  };
  const cycle = () => {
    reset();
    T = 0;
    toEl(store, ar ? 0.35 : 0.65, 0.3);
    M.edits.forEach((ed, i) => {
      const span = spans[i], qe = Q.edits[i];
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
  return () => { io.disconnect(); stop(); };
}

/* ---------------- the coupons card ---------------- */

const svgProps = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const TAG = <><path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z" /><circle cx="7.5" cy="7.5" r="1.5" /></>;
const COPY = <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>;
const CAL = <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>;
const CART = <><circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" /><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" /></>;
const VAN = <><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18H9" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" /></>;
const NEXT = <><path d="m3 7 9-4 9 4v10l-9 4-9-4V7Z" /><path d="m3 7 9 4 9-4M12 11v10M8.5 14l2 2 3.5-4" /></>;
const CHECK = <path d="m5 12.5 4.5 4.5L19 7" />;

/** A coupon ticket in front (WELCOME10, 10% off), a free delivery one and a next-order one that slide out from behind
    it, and the coupon statuses underneath; once, slowly, the first time it is on screen: the coupons come out, the code
    is copied and it counts one more use. Goes inside a `.media-pad` (the big faded tag behind it is its own). */
export function CouponsCard({ lang }: { lang: Lang }) {
  const c = MARKETING.offers.card;
  const t = (b: { en: string; ar: string }) => b[lang];
  const card = useRef<HTMLDivElement>(null);
  const [used, setUsed] = useState(24);

  useEffect(() => {
    const el = card.current;
    const pad = el?.closest(".media-pad");
    pad?.classList.add("cpn-pad");
    if (!el || reduced()) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const io = new IntersectionObserver(
      (es) => {
        if (!es[0].isIntersecting) return;
        io.disconnect();
        el.classList.add("cpn--go");
        timers.push(setTimeout(() => el.classList.add("cpn--copied"), 4200));
        timers.push(setTimeout(() => { setUsed(25); el.classList.add("cpn--count"); }, 5100));
        timers.push(setTimeout(() => el.classList.remove("cpn--copied"), 7400));
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => { io.disconnect(); timers.forEach(clearTimeout); };
  }, []);

  return (
    <>
      <svg className="cpn-bg" {...svgProps}>{TAG}</svg>
      <div className="ui cpn sb-coupons" ref={card}>
        <div className="cpn__title">
          <span className="cpn__badge"><svg {...svgProps}>{TAG}</svg></span>
          {t(c.title)}
        </div>
        <div className="cpn__stack">
          <div className="cpn__mini cpn__mini--a">
            <svg {...svgProps}>{VAN}</svg>
            <b dir="ltr">FREESHIP</b>
            <span>{t(c.ship)}</span>
            <em>{t(c.statuses[1])}</em>
          </div>
          <div className="cpn__mini cpn__mini--b">
            <svg {...svgProps}>{NEXT}</svg>
            <b dir="ltr">NEXT5</b>
            <span>{t(c.next)}</span>
            <em>{t(c.statuses[0])}</em>
          </div>
          <div className="cpn__tk cpn__tk--front">
            <div className="cpn__stub">
              <strong dir="ltr">10%</strong>
              <small>{t(c.off)}</small>
            </div>
            <div className="cpn__body">
              <div className="cpn__code">
                <b dir="ltr">WELCOME10</b>
                <span className="cpn__copy" title={t(c.copy)}>
                  <svg className="cpn__ic-copy" {...svgProps}>{COPY}</svg>
                  <svg className="cpn__ic-ok" {...svgProps}>{CHECK}</svg>
                </span>
                <span className="cpn__toast">{t(c.copied)}</span>
              </div>
              <div className="cpn__meta">
                <span><svg {...svgProps}>{CART}</svg>{t(c.min)}</span>
                <span><svg {...svgProps}>{CAL}</svg>{t(c.until)}</span>
              </div>
              <div className="cpn__foot">
                <span className="cpn__chip"><i />{t(c.statuses[0])}</span>
                <small className="cpn__used">{t(c.used).replace("{n}", String(used))}</small>
              </div>
            </div>
          </div>
        </div>
        <div className="cpn__bar">
          <div className="cpn__tabs">
            {c.statuses.map((st, i) => (
              <span key={i} className={i ? "" : "on"}>
                <i className={i ? "" : "d-good"} />
                {t(st)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/* ---------------- the faded icons behind a page's title ---------------- */

const ICONS: Record<string, string> = {
  megaphone: '<path d="M4 10v4l12 5V5L4 10ZM8 15l1 5h3l-1-4M19 9v6"/>',
  coupon: '<path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3v3ZM9 9l6 6M9.5 9.5h.01M14.5 14.5h.01"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/>',
  cart: '<path d="M3 4h2l2.4 11h11l2-8H6.2M9 20a1 1 0 1 0 0 .01M17 20a1 1 0 1 0 0 .01"/>',
  message: '<path d="M5 18.5V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 2.5Z"/><path d="M9 9h6M9 12h4"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 14c2 .6 3 2.2 3 5"/>',
  bell: '<path d="M6 17V11a6 6 0 1 1 12 0v6l2 2H4l2-2ZM10 21a2 2 0 0 0 4 0"/>',
  box: '<path d="m3 7 9-4 9 4v10l-9 4-9-4V7Z"/><path d="m3 7 9 4 9-4M12 11v10M8.5 14l2 2 3.5-4"/>',
  reports: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  store: '<path d="M4 9 5.5 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/>',
  texts: '<path d="M5 6h14M12 6v13M9 19h6"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.2-1.6-.4-1 .2-2 1.3-2H17a4 4 0 0 0 4-4c0-5-4-10.4-9-10.4Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15.5" cy="7.5" r="1"/>',
  pages: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
  undo: '<path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  nav: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M6.5 6.5h2M11 6.5h2M15.5 6.5h2M4 14h16M4 18h10"/>',
  upload: '<path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 15V4M8 8l4-4 4 4"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M5.5 8h1.5M5.5 11h1.5M5.5 14h1.5"/>',
  card: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 13h14M8 16.5h5M8 19h3"/>',
};
/* where each icon sits: start %, top %, size in px, turn in degrees */
const SLOTS = [[3, 8, 112, -8], [27, 2, 84, 8], [49, 12, 104, -5], [72, 4, 78, 10], [9, 46, 88, 7], [33, 38, 124, -6], [59, 44, 92, 5], [84, 34, 70, -10], [19, 76, 80, -9], [45, 74, 104, 6], [73, 72, 86, -4]];
const SETS = {
  /* marketing: the dashboard's marketing icons, flying out of the megaphone (the 6th) */
  burst: ["coupon", "email", "sparkle", "eye", "cart", "megaphone", "message", "bell", "people", "box", "reports"],
  /* store design: the designer's own icons, painted in one after another by a brush */
  draw: ["palette", "texts", "store", "eye", "pages", "upload", "nav", "undo", "card", "sidebar", "redo"],
};
const BRUSH = <><path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08" /><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" /></>;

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
