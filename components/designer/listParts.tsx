"use client";

/* A list he edits in the designer's panels: its cards, their switches, dragging and order, and adding one more. */

import { useEffect, useState } from "react";
import type { Lang } from "../content";
import { PICTURE_ACCEPT } from "../safe";
import { Field } from "./controls";
import { dc } from "./copy";
import { popT, type LimitText, itemWords } from "./panelWords";
import { ic, gripIcon, Part, upIcon } from "./panelParts";

/** Asks once before a link is deleted: the same red question as deleting an element, under that link. */
export function LinkAsk({ lang, onYes, onNo, text }: { lang: Lang; onYes: () => void; onNo: () => void; /* another question than "Delete this link?" */ text?: string }) {
  const t = dc[lang];
  return (
    /* the question on its line, and the two answers side by side under it, the same size */
    <div className="rounded-lg bg-rose-500/10 p-3">
      <p className="text-xs font-semibold text-rose-700">{text ?? popT[lang].linkAsk}</p>
      <div className="mt-2.5 flex gap-2">
        <button type="button" onClick={onYes} className="inline-flex h-8 flex-1 items-center justify-center rounded-md bg-rose-600 px-3 text-xs font-semibold text-white transition hover:bg-rose-700">{t.deleteYes}</button>
        <button type="button" onClick={onNo} className="inline-flex h-8 flex-1 items-center justify-center rounded-md border border-fg/20 bg-card px-3 text-xs font-semibold transition hover:bg-soft">{t.cancel}</button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  A list of things of the same kind (perks, messages, banners, links...): the same rules everywhere                    */
/* ------------------------------------------------------------------ */

/** The list: clear room between its cards, so one ends where the next starts */
export function ItemList({ children }: { children: React.ReactNode }) {
  return <div className="space-y-3.5">{children}</div>;
}

/** Under a list with a limit: how many it has ("Links: 3/8") and, once it is full, why nothing more can be added. `note`: another
    reason said before it is full (the cover's pictures run out before its colors do) */
export function LimitLine({ count, max, words, note }: { count: number; max: number; words: LimitText; note?: string }) {
  const done = count >= max;
  return (
    <p className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted">
      <span className={done || note ? "font-semibold text-amber-700" : ""}>{done ? words.full(max) : note ?? ""}</span>
      <span className="shrink-0 tabular-nums">{words.counted}: <span dir="ltr">{count}/{max}</span></span>
    </p>
  );
}

/** The add button of a list that can only hold so many: the count beside it ("3/5"), and at the limit the button stays, switched
    off, with the reason under it (instead of disappearing without a word). `onPick`: it chooses picture files instead (the big
    round upload look of the slides and the pictures rows); `compact`: a list inside a card. */
export function AddLimited({ count, max, label, words, onAdd, onPick, multiple, compact, filled }: { count: number; max: number; label: string; words: LimitText; onAdd?: () => void; onPick?: (el: HTMLInputElement) => void; multiple?: boolean; compact?: boolean; /* how many of them customers see (a review with no words isn't one): what the count line says */ filled?: number }) {
  const done = count >= max;
  const tone = done ? "cursor-not-allowed border-fg/20 text-muted" : "border-primary/50 bg-primary/5 text-primary hover:bg-primary/10";
  const look = onPick ? `flex w-full items-center gap-3 rounded-xl border-2 border-dashed px-4 py-3 text-start ${tone}` : `flex ${compact ? "h-10" : "h-11"} w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed ${tone}`;
  const inside = onPick ? (
    <>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full shadow-sm ${done ? "bg-fg/30 text-white" : "bg-ink text-onink"}`}>{upIcon}</span>
      <span className="text-sm font-bold">{label}</span>
    </>
  ) : (
    <>
      {ic.plus}
      {label}
    </>
  );
  return (
    <div>
      {onPick && !done ? (
        <label className={`${look} cursor-pointer transition focus-within:ring-2 focus-within:ring-primary/40`}>
          <input type="file" multiple={multiple} accept={PICTURE_ACCEPT} className="sr-only" onChange={(e) => onPick(e.currentTarget)} />
          {inside}
        </label>
      ) : (
        <button type="button" disabled={done} onClick={onAdd} className={`${look} text-sm font-bold transition`}>
          {inside}
        </button>
      )}
      <LimitLine count={filled ?? count} max={max} words={words} note={done && (filled ?? count) < max ? words.full(max) : undefined} />
    </div>
  );
}

/** One thing of a list. Its frame is thicker than the boxes inside it (purple while open), and it folds: closed, it shows its
    own name (what he wrote as its title, or "New …" while empty) and a small picture of it. Inside, each field has its name
    above it and an example in it (see Field), and the remove button comes last. */
export function ItemCard({ lang, name, empty, icon, force, extra, end, note, onRemove, removeLabel, children }: { lang: Lang; /* under the name row, outside the fold: seen while the card is closed too (what a link is missing) */ note?: React.ReactNode; /* what he wrote as its title (or link text, message...) */ name?: string; /* shown while that is empty: "New perk" */ empty: string; icon?: React.ReactNode; /* opened from outside (just added) */ force?: boolean; /* beside the name, outside the fold (a drag handle, a show/hide switch) */ extra?: React.ReactNode; /* at the other end of the name row, outside the fold (an on/off switch) */ end?: React.ReactNode; onRemove?: () => void; removeLabel?: string; children: React.ReactNode }) {
  return (
    <div data-item-card className="rounded-2xl border-2 border-fg/15 bg-card px-3 py-2.5 shadow-sm transition has-[>div>button[aria-expanded=true]]:border-primary/45 has-[>div>div>button[aria-expanded=true]]:border-primary/45">
      {/* the grip and the switch sit in the name's row; what opens below has the whole width of the card */}
      <Part lang={lang} label={name?.trim() || empty} icon={icon} force={force} before={extra} after={end}>
        <div className="space-y-4">
          {children}
          {onRemove && (
            <button type="button" onClick={onRemove} className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-rose-500/40 text-xs font-semibold text-rose-600 transition hover:bg-rose-500/10">
              {ic.trash}
              {removeLabel ?? dc[lang].form.removeItem}
            </button>
          )}
        </div>
      </Part>
      {note && <div className="mt-2">{note}</div>}
    </div>
  );
}

/* a new tile's or chip's own name (see itemKey in safeDesign.ts) */
export const newKey = () => `k${Math.random().toString(36).slice(2, 10)}`;
export const newId = (type: string) => `${type}-${Date.now().toString(36)}${Math.floor(Math.random() * 100)}`;
/* moving one up or down its list, inside its card */
export const orderBtn = "flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-fg/15 text-xs font-semibold transition hover:bg-soft disabled:opacity-30 disabled:hover:bg-transparent";
export const reorder = <T,>(list: T[], from: number, to: number) => {
  if (from === to || to < 0 || to >= list.length) return list;
  const n = [...list];
  const [x] = n.splice(from, 1);
  n.splice(to, 0, x);
  return n;
};

/** A switch alone (its name is the card's name beside it), for a list card's on/off */
export function OnOff({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="relative flex cursor-pointer items-center" title={label}>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} aria-label={label} className="peer sr-only" />
      <span aria-hidden dir="ltr" className="relative h-5 w-9 shrink-0 rounded-full bg-fg/20 transition-colors peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 peer-checked:[&>span]:left-[18px]">
        <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all" />
      </span>
    </label>
  );
}

/** Inside an open card of a list that is also dragged by its grip: move it one place up or down without dragging */
export function MoveRow({ lang, first, last, onMove }: { lang: Lang; first: boolean; last: boolean; onMove: (d: -1 | 1) => void }) {
  const a = dc[lang].actions;
  const btn = "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-fg/15 text-xs font-semibold text-fg/80 transition hover:bg-soft disabled:opacity-35 disabled:hover:bg-transparent [&_svg]:h-3.5 [&_svg]:w-3.5";
  return (
    <div className="flex gap-2">
      <button type="button" className={btn} disabled={first} onClick={() => onMove(-1)}>{ic.up}{a.up}</button>
      <button type="button" className={btn} disabled={last} onClick={() => onMove(1)}>{ic.down}{a.down}</button>
    </div>
  );
}

/** "Change the picture" of one card of a list: the picture now, and a button that puts another in its place (its name, link
    and words stay) */
export function ChangePicture({ lang, image, onFile, wide }: { lang: Lang; image: string; onFile: (f: File) => void; wide?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-primary/50 bg-primary/5 px-3 py-2.5 text-primary transition focus-within:ring-2 focus-within:ring-primary/40 hover:bg-primary/10">
      <input type="file" accept={PICTURE_ACCEPT} data-change-picture="" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt="" className={`h-10 ${wide ? "w-16" : "w-9"} shrink-0 rounded-md object-cover ring-1 ring-black/10`} />
      <span className="text-sm font-bold">{dc[lang].form.picChange}</span>
    </label>
  );
}

/** Two small arrows, one over the other, beside a list card's name: move it up or down the list */
export function StackArrows({ lang, first, last, onMove }: { lang: Lang; first: boolean; last: boolean; onMove: (d: -1 | 1) => void }) {
  const a = dc[lang].actions;
  const btn = "grid h-[18px] w-6 place-items-center rounded text-muted transition hover:bg-fg/10 hover:text-fg disabled:opacity-25 disabled:hover:bg-transparent [&_svg]:h-3.5 [&_svg]:w-3.5";
  return (
    <div className="-ms-1 flex shrink-0 flex-col pt-0.5">
      <button type="button" className={btn} disabled={first} onClick={() => onMove(-1)} aria-label={a.up} title={a.up}>{ic.up}</button>
      <button type="button" className={btn} disabled={last} onClick={() => onMove(1)} aria-label={a.down} title={a.down}>{ic.down}</button>
    </div>
  );
}

/** A grip to drag a row by (mouse and touch). It only arms the row; letting go anywhere disarms it. */
export function useGrip() {
  const [handle, setHandle] = useState<number | null>(null);
  useEffect(() => {
    const off = () => setHandle(null);
    window.addEventListener("pointerup", off);
    window.addEventListener("pointercancel", off);
    return () => {
      window.removeEventListener("pointerup", off);
      window.removeEventListener("pointercancel", off);
    };
  }, []);
  return [handle, setHandle] as const;
}

/** Dragging the rows of a list. A row is pulled only by its grip (`handle`: the row whose grip is held), so its text fields
    keep working with the mouse. Gives each row its drag settings and its look while something is dragged. */
export function useDragRow(move: (from: number, to: number) => void, handle: number | null, setHandle: (i: number | null) => void) {
  const [dragAt, setDragAt] = useState<number | null>(null);
  const [overAt, setOverAt] = useState<number | null>(null);
  return (i: number, more = "") => ({
    draggable: handle === i,
    onDragStart: (e: React.DragEvent) => {
      setDragAt(i);
      e.dataTransfer.effectAllowed = "move";
    },
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setOverAt(i);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragAt !== null) move(dragAt, i);
      setDragAt(null);
      setOverAt(null);
    },
    onDragEnd: () => {
      setDragAt(null);
      setOverAt(null);
      setHandle(null);
    },
    className: `rounded-2xl transition ${overAt === i && dragAt !== null && dragAt !== i ? "ring-2 ring-primary/50" : ""} ${dragAt === i ? "opacity-40" : ""} ${more}`,
  });
}

export function Grip({ lang, onDown }: { lang: Lang; onDown: () => void }) {
  return (
    <span aria-hidden title={dc[lang].actions.drag} onPointerDown={onDown} className="grid h-7 w-6 shrink-0 cursor-grab touch-none place-items-center text-muted/70 active:cursor-grabbing">
      {gripIcon}
    </span>
  );
}

/** "Order": move up / move down inside an item's card, as the cover backgrounds and banners have it: the way to reorder
    without dragging (keyboard, finger) */
export function OrderRow({ lang, i, n, move }: { lang: Lang; i: number; n: number; move: (from: number, to: number) => void }) {
  const a = dc[lang].actions;
  if (n < 2) return null;
  return (
    <Field label={itemWords[lang].order}>
      <div className="flex gap-2">
        <button type="button" className={orderBtn} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={a.up} title={a.up}>{ic.up}{a.up}</button>
        <button type="button" className={orderBtn} disabled={i === n - 1} onClick={() => move(i, i + 1)} aria-label={a.down} title={a.down}>{ic.down}{a.down}</button>
      </div>
    </Field>
  );
}
