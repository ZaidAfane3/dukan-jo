"use client";

/* The designer's own tools on the store itself: words and pictures slid in their place, and the picture editor. */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Lang } from "../content";
import { heroTitleFamily, moveXY, type HeroFont, type PicEdit, type SectionMoves } from "./config";
import { byItem, isWordsKey, MOVE_ALL, pieceAt, pieceKey } from "./moveKeys";
import type { Design } from "./sectionBase";

/** What moves with a piece (moveKeys.ts names the pieces): the frame or box it sits alone in, so a picture does not just
    slide inside its frame */
function moveTarget(root: HTMLElement, key: string): HTMLElement | null {
  let el = pieceAt(root, key);
  /* the piece moves with the wrapper it sits alone in (a picture's frame, the box that is clicked to edit a title), so
     nothing of it, like that box's dashed edge, stays behind */
  if (el) while (el.parentElement && el.parentElement !== root && el.parentElement.children.length === 1 && el.parentElement.tagName !== "SECTION") el = el.parentElement;
  return el;
}

/** A section whose words and pictures he can move anywhere in the designer (sideways, up and down), like a text box in Word:
    the box moves, and the alignment he chose still lines the words up inside it (the box shows as a dashed line under the
    mouse). While dragging, purple lines show when its edges or middle line up with the section's, and it snaps to them
    (hold Alt to move freely). The store shows them where he left them. Double-click one to put it back.
    A group of product cards goes one level at a time, like Figma: a drag moves the whole group; a double-click goes into it
    (a dashed line around it), where a drag moves the one card (its frame); a double-click on a card's picture then edits
    the picture inside its frame. Escape, or a press outside the group, comes back out.
    flat (the main cover): its pieces only slide sideways, so they always sit at the height the cover's layout gives them;
    an up or down move saved before that is left out. */
export function Movers({ id, like, own, moves, pics, subFont, design, lang, flat, children }: { id: string; /* a copied block: the block it was copied from, whose look in the theme it has */ like?: string; /* what the merchant chose himself in it (ownChoices.ts) */ own?: string; moves?: SectionMoves; pics?: Record<string, PicEdit>; subFont?: HeroFont; design?: Design; lang: Lang; flat?: boolean; children: React.ReactNode }) {
  const flatRef = useRef(flat);
  flatRef.current = flat;
  const root = useRef<HTMLDivElement>(null);
  const live = useRef(moves);
  live.current = moves;
  const livePics = useRef(pics);
  livePics.current = pics;
  /* the picture being edited inside its frame (double-click), by its place in the section */
  const [editing, setEditing] = useState<string | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;
  /* the group of cards he went into (double-click), by its key ("box:0"): a drag there moves one card, not the group */
  const [inside, setInside] = useState<string | null>(null);
  const insideRef = useRef(inside);
  insideRef.current = inside;
  useEffect(() => {
    const el = root.current;
    if (!inside || !el) return;
    const group = pieceAt(el, inside);
    if (!group) return setInside(null);
    group.dataset.inside = "";
    /* a press anywhere outside the group (not while its picture is being edited), or Escape, comes back out */
    const off = (ev: PointerEvent) => { if (!editingRef.current && !group.contains(ev.target as Node)) setInside(null); };
    const esc = (ev: KeyboardEvent) => { if (ev.key === "Escape" && !editingRef.current) setInside(null); };
    window.addEventListener("pointerdown", off, true);
    window.addEventListener("keydown", esc);
    return () => {
      delete group.dataset.inside;
      window.removeEventListener("pointerdown", off, true);
      window.removeEventListener("keydown", esc);
    };
  }, [inside]);
  /* put every moved piece where he left it (again after the section draws, its size changes or its pieces change) */
  const place = () => {
    const el = root.current;
    if (!el) return;
    const w = el.offsetWidth;
    el.querySelectorAll<HTMLElement>("[data-mv], [data-pe]").forEach((x) => { x.style.translate = ""; x.style.rotate = ""; x.style.scale = ""; delete x.dataset.mv; delete x.dataset.mvpx; delete x.dataset.mvpy; delete x.dataset.pe; });
    for (const [k, m] of Object.entries(live.current ?? {})) {
      const t = moveTarget(el, k);
      if (!t) continue;
      const { x } = moveXY(m);
      const y = flatRef.current ? 0 : moveXY(m).y;
      t.dataset.mv = k;
      t.dataset.mvpx = String((x / 100) * w);
      t.dataset.mvpy = String(y);
      t.style.translate = `${(x / 100) * w}px ${y}px`;
    }
    /* a picture edited inside its frame: its own move, stretch and turn, on top of a slide of the same picture */
    for (const [k, v] of Object.entries(livePics.current ?? {})) {
      const img = pieceAt(el, k);
      if (img) { img.dataset.pe = k; picOn(img, v); }
    }
  };
  useEffect(place);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(() => place());
    ro.observe(el);
    const mo = new MutationObserver((list) => { if (list.some((m) => m.type === "childList")) place(); });
    mo.observe(el, { childList: true, subtree: true });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, []);
  const save = design?.moveBit;
  const lastPress = useRef<{ key: string; at: number } | null>(null);
  const down = (e: React.PointerEvent) => {
    const el = root.current;
    /* while a picture is edited inside its frame, the picture editor has the mouse */
    if (!save || !el || e.button !== 0 || editingRef.current) return;
    const target = e.target as HTMLElement;
    const now = Date.now();
    /* a second press on the same thing right after the first (the preview draws again between the two presses, so the
       browser's own double-click does not reach it) */
    const again = (k: string | null) => !!k && !!lastPress.current && lastPress.current.key === k && now - lastPress.current.at < 400;
    /* the group of cards the press is in, and whether he already went into it */
    const group = target.closest<HTMLElement>("[data-move]");
    const groupKey = group && el.contains(group) ? pieceKey(el, group) : null;
    const isIn = !!groupKey && insideRef.current === groupKey;
    const img = target.closest("img") as HTMLElement | null;
    const imgKey = img && el.contains(img) ? pieceKey(el, img) : null;
    /* a double-click on a group goes into it: from now on a drag there moves one card */
    if (groupKey && !isIn && again(groupKey)) {
      lastPress.current = null;
      e.preventDefault();
      e.stopPropagation();
      setInside(groupKey);
      return;
    }
    /* a double-click on a picture (one on its own, or a card's once inside its group) goes into it, like Figma: the frame
       stays and the picture inside can be moved, stretched and turned */
    if (imgKey && design?.editPic && (!groupKey || isIn) && again(imgKey)) {
      lastPress.current = null;
      e.preventDefault();
      e.stopPropagation();
      setEditing(imgKey);
      return;
    }
    const hit = (isIn ? target.closest("[data-move-item]") : group ?? target.closest(MOVE_ALL)) as HTMLElement | null;
    /* the colored buttons of a row are dragged to another place in their row instead */
    if (!hit || !el.contains(hit) || hit.closest("[draggable=true], [data-reorder]")) return;
    const key = pieceKey(el, hit);
    const had = key ? byItem(el, live.current)[key] : undefined;
    const t = key && moveTarget(el, key);
    if (!key || !t) return;
    /* a double-click on any other piece (a card's name inside its group too) puts it back */
    if (again(key)) {
      lastPress.current = null;
      if (had !== undefined) save(id, key, null);
      return;
    }
    /* what a second press would be on: the group (to go into it), a picture (to edit it), or the piece (to put it back) */
    lastPress.current = { key: groupKey && !isIn ? groupKey : imgKey ?? key, at: now };
    if (img) e.preventDefault();
    const w = el.offsetWidth;
    /* the preview may be shown smaller than it is */
    const scale = el.getBoundingClientRect().width / w || 1;
    const start = flat ? { x: moveXY(had).x, y: 0 } : moveXY(had);
    /* it stays inside what holds it: the card it sits in (one that cuts off what spills out), or the section */
    let box: HTMLElement = el;
    for (let a = t.parentElement; a && a !== el; a = a.parentElement) if (getComputedStyle(a).overflow !== "visible") { box = a; break; }
    const outer = box.getBoundingClientRect();
    /* words: what counts is the words themselves, not the whole width of their line */
    const range = document.createRange();
    const words = t.matches("h1,h2,h3,h4,p") ? t : isWordsKey(key) ? t.querySelector<HTMLElement>("h1,h2,h3,h4,p") : null;
    if (words) range.selectNodeContents(words);
    const r = words ? range.getBoundingClientRect() : t.getBoundingClientRect();
    const minDx = outer.left - r.left, maxDx = outer.right - r.right;
    const minDy = outer.top - r.top, maxDy = outer.bottom - r.bottom;
    const keepIn = (d: number, lo: number, hi: number) => Math.max(Math.min(d, Math.max(0, hi)), Math.min(0, lo));
    const x0 = e.clientX, y0 = e.clientY;
    let at = start, moved = false;
    /* while dragging, a dashed box keeps the place it started from, to see how far it went; it goes when he lets go */
    const was = t.getBoundingClientRect();
    let ghost: HTMLDivElement | null = null;
    /* the guides, like Figma's: a purple line where its left, middle or right (top, middle or bottom) lines up with the
       box's, and how far it moved next to it; they go when he lets go */
    const lines = [document.createElement("div"), document.createElement("div")];
    const tag = document.createElement("div");
    const SNAP = 6;
    const snapTo = (d: number, lo: number, size: number, from: number, to: number) => {
      const marks = [from, (from + to) / 2, to];
      let best: { d: number; at: number } | null = null;
      for (const g of marks) for (const p of [lo + d, lo + d + size / 2, lo + d + size]) {
        const off = g - p;
        if (Math.abs(off) <= SNAP && (!best || Math.abs(off) < Math.abs(best.d - d))) best = { d: d + off, at: g };
      }
      return best;
    };
    const move = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < 4 && Math.abs(ev.clientY - y0) < 4) return;
      let dx = keepIn(ev.clientX - x0, minDx, maxDx);
      /* the main cover: sideways only */
      let dy = flat ? 0 : keepIn(ev.clientY - y0, minDy, maxDy);
      if (!moved) {
        ghost = document.createElement("div");
        Object.assign(ghost.style, { position: "fixed", left: `${was.left}px`, top: `${was.top}px`, width: `${was.width}px`, height: `${was.height}px`, border: "1px dashed rgb(var(--primary) / 0.8)", borderRadius: getComputedStyle(t).borderRadius || "6px", pointerEvents: "none", zIndex: "60" });
        document.body.appendChild(ghost);
        for (const l of lines) { Object.assign(l.style, { position: "fixed", background: "rgb(var(--primary))", pointerEvents: "none", zIndex: "61", display: "none" }); document.body.appendChild(l); }
        Object.assign(tag.style, { position: "fixed", padding: "2px 6px", borderRadius: "4px", background: "rgb(var(--ink))", color: "rgb(var(--on-ink))", font: "600 11px/16px ui-sans-serif, system-ui, sans-serif", whiteSpace: "nowrap", direction: "ltr", pointerEvents: "none", zIndex: "62" });
        tag.dataset.moveTag = "";
        document.body.appendChild(tag);
      }
      moved = true;
      /* snap to the box's edges and middle when close, unless he holds Alt */
      const sx = ev.altKey ? null : snapTo(dx, r.left, r.width, outer.left, outer.right);
      const sy = ev.altKey || flat ? null : snapTo(dy, r.top, r.height, outer.top, outer.bottom);
      if (sx) dx = keepIn(sx.d, minDx, maxDx);
      if (sy) dy = keepIn(sy.d, minDy, maxDy);
      Object.assign(lines[0].style, sx ? { display: "block", left: `${sx.at - 0.5}px`, top: `${outer.top}px`, width: "1px", height: `${outer.height}px` } : { display: "none" });
      Object.assign(lines[1].style, sy ? { display: "block", left: `${outer.left}px`, top: `${sy.at - 0.5}px`, width: `${outer.width}px`, height: "1px" } : { display: "none" });
      lines[0].dataset.guide = sx ? "x" : "";
      lines[1].dataset.guide = sy ? "y" : "";
      at = { x: Math.round((start.x + ((dx / scale) / w) * 100) * 10) / 10, y: Math.round(start.y + dy / scale) };
      const px = Math.round((at.x / 100) * w);
      t.style.translate = `${(at.x / 100) * w}px ${at.y}px`;
      t.style.outline = "2px dashed rgb(var(--primary))";
      t.style.outlineOffset = "4px";
      /* how far it is from where it belongs, in the section's own pixels */
      tag.textContent = flat ? `x ${String(px).replace("-", "−")} px` : `x ${String(px).replace("-", "−")} · y ${String(at.y).replace("-", "−")} px`;
      const top = r.top + dy - 28;
      Object.assign(tag.style, { left: `${r.left + dx}px`, top: `${top < 4 ? r.bottom + dy + 10 : top}px` });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      ghost?.remove();
      for (const l of lines) l.remove();
      tag.remove();
      t.style.outline = "";
      t.style.outlineOffset = "";
      if (!moved) return;
      /* the drag is not also a click on what is under it (when he lets go off the piece there is no such click, so the
         next real click, on Save for one, is not swallowed either) */
      const swallow = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 100);
      save(id, key, at.x === 0 && at.y === 0 ? null : at);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const editImg = editing && root.current ? pieceAt(root.current, editing) : null;
  return (
    <div ref={root} data-sf={like ?? id} data-sf-copy={like ? id : undefined} data-sf-own={own} data-subfont={subFont || undefined} style={subFont ? ({ "--sub-font": heroTitleFamily(subFont) } as React.CSSProperties) : undefined} onPointerDownCapture={save ? down : undefined} data-flat={save && flat ? "" : undefined} className={design ? `group/sel relative cursor-pointer ${save ? "sf-movers" : ""}` : undefined} /* a click anywhere in the block selects it (not one in the picture editor, which is drawn elsewhere on the page) */ onClick={design ? (e) => { if (root.current?.contains(e.target as Node)) design.select(id); } : undefined}>
      {children}
      {editing && editImg && design?.editPic && createPortal(
        <PicEditor
          img={editImg}
          lang={lang}
          value={byItem(root.current, pics)[editing] ?? { x: 0, y: 0, sx: 1, sy: 1, r: 0 }}
          onSave={(v) => design.editPic?.(id, editing, v)}
          onClose={() => setEditing(null)}
        />,
        document.body,
      )}
    </div>
  );
}

/* a picture's own move, stretch and turn (a move of the same picture, data-mvpx and data-mvpy, stays under it) */
function picOn(img: HTMLElement, v: PicEdit) {
  const mv = Number(img.dataset.mvpx || 0), mvy = Number(img.dataset.mvpy || 0);
  img.style.translate = `calc(${mv}px + ${v.x}%) calc(${mvy}px + ${v.y}%)`;
  img.style.rotate = `${v.r}deg`;
  img.style.scale = `${v.sx} ${v.sy}`;
}

const picCopy = {
  en: { done: "Done", reset: "Reset", turn: "Turn (drag sideways, or type the degrees)", hint: "Drag to move, the corners and sides to stretch, the round handle to turn" },
  ar: { done: "تم", reset: "إعادة", turn: "التدوير (اسحب يمينًا ويسارًا أو اكتب الدرجات)", hint: "اسحب للتحريك، والزوايا والجوانب للتمديد، والمقبض الدائري للتدوير" },
};

/** Editing a picture inside its frame, like Figma: the frame stays (dashed), the picture gets a box with handles. Drag
    inside to move it, a corner to stretch both ways, a side to stretch one way, the round handle above to turn it. The whole
    picture shows faded where the frame cuts it off, and moves with it. A small bar at the top right turns it (drag its icon
    sideways, or type the degrees), puts it back, or ends. Esc or a click outside ends too. */
function PicEditor({ img, lang, value, onSave, onClose }: { img: HTMLElement; lang: Lang; value: PicEdit; onSave: (v: PicEdit | null) => void; onClose: () => void }) {
  const c = picCopy[lang];
  const [v, setV] = useState(value);
  const vRef = useRef(v);
  vRef.current = v;
  const [, redraw] = useState(0);
  const { x: vx, y: vy, sx: vsx, sy: vsy, r: vr } = value;
  /* what is kept in the design now: only a change is kept again, so one edit is one step of Undo */
  const kept = useRef(value);
  useEffect(() => { const n = { x: vx, y: vy, sx: vsx, sy: vsy, r: vr }; kept.current = n; setV(n); }, [vx, vy, vsx, vsy, vr]);
  const save = (n: PicEdit | null) => {
    const to = n ?? { x: 0, y: 0, sx: 1, sy: 1, r: 0 }, was = kept.current;
    if (to.x === was.x && to.y === was.y && to.sx === was.sx && to.sy === was.sy && to.r === was.r) return;
    kept.current = to;
    onSave(n);
  };
  /* leaving keeps what he typed too: a press outside or Escape closes before the degrees box is left */
  const close = () => { save(vRef.current); onClose(); };
  const closeNow = useRef(close);
  closeNow.current = close;
  /* follow the picture every frame while it is edited: the page may scroll or change size, and the picture may still be
     playing its entrance (the cards pop in when the banner is clicked) */
  useEffect(() => {
    let raf = 0;
    const tick = () => { redraw((n) => n + 1); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") closeNow.current(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  /* where the picture sits before its own move, stretch and turn (measured with them taken off for a moment) */
  const keep = [img.style.translate, img.style.rotate, img.style.scale];
  img.style.translate = img.dataset.mvpx ? `${img.dataset.mvpx}px ${img.dataset.mvpy || 0}px` : "";
  img.style.rotate = "";
  img.style.scale = "";
  const box = img.getBoundingClientRect();
  [img.style.translate, img.style.rotate, img.style.scale] = keep;
  /* the frame: the nearest box that cuts the picture off, or what holds it */
  let frameEl: HTMLElement | null = img.parentElement;
  for (let a = img.parentElement; a; a = a.parentElement) if (getComputedStyle(a).overflow !== "visible") { frameEl = a; break; }
  const frame = (frameEl ?? img).getBoundingClientRect();
  /* the preview may be shown smaller than it is */
  const k = img.offsetWidth ? box.width / img.offsetWidth : 1;
  /* kept at once (not only on the next draw), so letting go saves the very last position */
  const show = (n: PicEdit) => { vRef.current = n; setV(n); picOn(img, n); };
  const drag = (e: React.PointerEvent, how: "move" | "rotate" | { ax: -1 | 0 | 1; ay: -1 | 0 | 1 }) => {
    e.preventDefault();
    e.stopPropagation();
    const start = vRef.current;
    const x0 = e.clientX, y0 = e.clientY;
    const cx = box.left + box.width / 2 + (start.x / 100) * box.width, cy = box.top + box.height / 2 + (start.y / 100) * box.height;
    const a0 = Math.atan2(y0 - cy, x0 - cx);
    const rad = (start.r * Math.PI) / 180;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (how === "move") return show({ ...start, x: Math.round((start.x + (dx / box.width) * 100) * 10) / 10, y: Math.round((start.y + (dy / box.height) * 100) * 10) / 10 });
      if (how === "rotate") {
        let r = start.r + ((Math.atan2(ev.clientY - cy, ev.clientX - cx) - a0) * 180) / Math.PI;
        if (ev.shiftKey) r = Math.round(r / 15) * 15;
        const n = { ...start, r: Math.round(((r + 540) % 360) - 180) };
        setDeg(String(n.r));
        return show(n);
      }
      /* the pull along the picture's own sides (it may be turned); it grows on both sides, from its middle */
      const lx = dx * Math.cos(rad) + dy * Math.sin(rad), ly = -dx * Math.sin(rad) + dy * Math.cos(rad);
      const clampS = (n: number) => Math.round(Math.max(0.05, Math.min(10, n)) * 1000) / 1000;
      show({ ...start, sx: how.ax ? clampS(start.sx + (2 * how.ax * lx) / box.width) : start.sx, sy: how.ay ? clampS(start.sy + (2 * how.ay * ly) / box.height) : start.sy });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      save(vRef.current);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  /* the degrees as typed in the small box (it may be half typed, like "-") */
  const [deg, setDeg] = useState(String(value.r));
  const norm = (r: number) => Math.round(((r % 360) + 540) % 360) - 180;
  /* typing: the box keeps what he typed until he leaves it; dragging: the box follows */
  const setTurn = (r: number, typed = false) => { const n = { ...vRef.current, r: norm(r) }; show(n); if (!typed) setDeg(String(n.r)); };
  const scrub = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX, r0 = vRef.current.r;
    const move = (ev: PointerEvent) => { let r = r0 + (ev.clientX - x0); if (ev.shiftKey) r = Math.round(r / 15) * 15; setTurn(r); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); save(vRef.current); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const handle = (ax: -1 | 0 | 1, ay: -1 | 0 | 1) => (
    <span
      key={`${ax}${ay}`}
      onPointerDown={(e) => drag(e, { ax, ay })}
      className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-primary bg-white"
      style={{ left: `${50 + ax * 50}%`, top: `${50 + ay * 50}%`, cursor: ax && ay ? (ax === ay ? "nwse-resize" : "nesw-resize") : ax ? "ew-resize" : "ns-resize" }}
    />
  );
  return (
    <div className="fixed inset-0 z-[70]" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      {/* the frame stays where it is */}
      <div className="pointer-events-none fixed border border-dashed border-primary/70" style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }} />
      {/* the picture: its box moves, stretches and turns with it */}
      <div
        onPointerDown={(e) => drag(e, "move")}
        className="fixed cursor-move border border-primary shadow-[0_0_0_1px_rgba(255,255,255,0.6)]"
        style={{ left: box.left, top: box.top, width: box.width, height: box.height, translate: `${v.x}% ${v.y}%`, rotate: `${v.r}deg`, scale: `${v.sx} ${v.sy}`, transformOrigin: "50% 50%" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={(img as HTMLImageElement).currentSrc || (img as HTMLImageElement).src} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full select-none opacity-35" style={{ objectFit: (getComputedStyle(img).objectFit as React.CSSProperties["objectFit"]) || "cover" }} />
        {handle(-1, -1)}{handle(0, -1)}{handle(1, -1)}{handle(-1, 0)}{handle(1, 0)}{handle(-1, 1)}{handle(0, 1)}{handle(1, 1)}
        {/* the turning handle, above the top side */}
        <span className="absolute left-1/2 top-0 h-5 w-px -translate-y-full bg-primary" />
        <span onPointerDown={(e) => drag(e, "rotate")} title={c.hint} className="absolute left-1/2 top-0 h-3.5 w-3.5 -translate-x-1/2 -translate-y-[calc(100%+1.25rem)] cursor-grab rounded-full border border-primary bg-white" />
      </div>
      {/* its size, under the picture */}
      <span className="pointer-events-none fixed rounded bg-ink px-1.5 py-0.5 text-[10px] font-semibold text-onink" style={{ left: box.left + box.width / 2, top: box.bottom + 8, translate: "-50% 0" }} dir="ltr">
        {Math.round((box.width / k) * v.sx)} × {Math.round((box.height / k) * v.sy)}{v.r ? ` · ${v.r}°` : ""}
      </span>
      {/* the small bar at the top right of the frame */}
      <div className="fixed flex items-center gap-1 rounded-xl bg-[#1e1e1e] p-1 text-white shadow-2xl" style={{ left: frame.right, top: frame.top - 8, translate: "-100% -100%" }}>
        {/* the turn, like Figma: drag the icon sideways to turn it a degree at a time (Shift: 15° steps), or type the degrees */}
        <span className="flex h-8 items-center rounded-lg bg-white/10 ps-0.5 pe-2">
          <span onPointerDown={scrub} title={c.turn} aria-hidden className="grid h-7 w-7 cursor-ew-resize touch-none place-items-center rounded-md hover:bg-white/15">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></svg>
          </span>
          <input
            type="number"
            dir="ltr"
            min={-180}
            max={180}
            value={deg}
            onChange={(e) => { setDeg(e.target.value); const n = Number(e.target.value); if (e.target.value.trim() !== "" && Number.isFinite(n)) setTurn(n, true); }}
            onBlur={() => { setDeg(String(vRef.current.r)); save(vRef.current); }}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            aria-label={c.turn}
            className="w-11 bg-transparent text-end text-xs font-semibold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
          <span className="text-xs text-white/70">°</span>
        </span>
        <button type="button" onClick={() => { const n = { x: 0, y: 0, sx: 1, sy: 1, r: 0 }; show(n); setDeg("0"); save(null); }} className="h-8 rounded-lg px-2.5 text-xs font-semibold hover:bg-white/15">{c.reset}</button>
        <button type="button" onClick={close} className="h-8 rounded-lg bg-ink px-3 text-xs font-bold text-onink hover:bg-deep">{c.done}</button>
      </div>
    </div>
  );
}
