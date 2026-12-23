"use client";

/* Every upload box in Bastah: the dashed box with the three sheets of paper that open when a file is dragged over it.
   Based on Arc's File dropzone, https://uiarc.dev/components/file-dropzone (registry: https://uiarc.dev/r/file-dropzone.json).
   MIT License, Copyright (c) 2026 Elia Kuratli (licenses/uiarc-LICENSE.txt). Rebuilt here with framer-motion (Arc uses
   "motion", the same library under its new name), Bastah's colours (fileDrop.css), our own icons and Arabic + English words.

   - FileDrop: the box only (one file or many): drop, choose or paste. The page keeps the files and lists them itself.
   - PictureDrop: one picture field. Empty it is the box; with a picture it is a row with its thumbnail, Change and,
     when it may go, the X. */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DragEvent, ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import "./fileDrop.css";

type Lang = "en" | "ar";

const words = {
  en: {
    drop: "Add a picture",
    dropNow: "Drop to upload",
    browse: "Drop it here or choose from your device",
    browseMany: "Drop files here or choose from your device",
    adding: "Adding…",
    ready: "Added",
    more: "Add another",
    change: "Change",
    yours: "Your picture",
    remove: (n: string) => `Remove ${n}`,
    refused: (n: string) => `${n} is not an accepted file type.`,
    refusedSome: "Some files were not added because their type is not accepted.",
  },
  ar: {
    drop: "أضف صورة",
    dropNow: "أفلتها للرفع",
    browse: "اسحبها وأفلتها هنا أو اخترها من جهازك",
    browseMany: "اسحب الملفات وأفلتها هنا أو اخترها من جهازك",
    adding: "جارٍ الإضافة…",
    ready: "أُضيفت",
    more: "أضف المزيد",
    change: "تغيير",
    yours: "صورتك",
    remove: (n: string) => `إزالة ${n}`,
    refused: (n: string) => `نوع الملف ${n} غير مقبول.`,
    refusedSome: "لم تُضف بعض الملفات لأن نوعها غير مقبول.",
  },
} as const;

/* Arc's motion presets: exits are quicker than entries, nothing overshoots */
const ease = [0.16, 1, 0.3, 1] as [number, number, number, number];
const smooth = { type: "spring", visualDuration: 0.24, bounce: 0 } as const;
const none = { duration: 0 } as const;
/* one dash and its gap, in pixels */
const PERIOD = 7;

/** Whether a file matches an `accept` list, the way the browser's own picker reads it */
export function accepts(file: { name: string; type: string }, accept: string): boolean {
  const list = accept.split(",").map((a) => a.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return list.some((a) => (a.startsWith(".") ? name.endsWith(a) : a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : type === a));
}

type FileDropProps = {
  lang: Lang;
  accept?: string;
  multiple?: boolean;
  /** Dropped, chosen or pasted files of the accepted kinds; the page checks their size and what is in them */
  onFiles: (files: File[]) => void;
  label?: ReactNode;
  hint?: ReactNode;
  /** The small line under the hint, such as how many are there ("2/5") */
  note?: ReactNode;
  disabled?: boolean;
  /** Files are being added: the box says so and takes no more meanwhile */
  busy?: boolean;
  /** what the button says meanwhile, when "Adding…" is not enough (a file that takes minutes to send) */
  busyLabel?: string;
  /** The low box: no sheets until a file is dragged over it, for small places and for a list that already has files */
  compact?: boolean;
  /** Something required is missing or wrong: a red edge */
  invalid?: boolean;
  /** The id of the box's button, so a form can move focus to it */
  buttonId?: string;
  describedBy?: string;
  /** What is shown in the box instead of its words (PictureDrop's picture row); `pick` opens the file picker */
  filled?: (pick: () => void) => ReactNode;
  /** The pictures added so far, drawn inside the box as tiles with a small add tile after them (nothing: the empty box) */
  tiles?: ReactNode;
  /** No more can be added: the tiles stay, the add tile goes */
  full?: boolean;
};

export function FileDrop({ lang, accept = "", multiple = false, onFiles, label, hint, note, disabled, busy, busyLabel, compact, invalid, buttonId, describedBy, filled, tiles, full }: FileDropProps) {
  const w = words[lang];
  const calm = !!useReducedMotion();
  const off = !!disabled || !!busy || !!full;
  const [over, setOver] = useState(false);
  const [refused, setRefused] = useState("");
  const [near, setNear] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const edge = useRef<SVGRectElement>(null);
  const depth = useRef(0);

  const add = (all: File[]) => {
    if (off || !all.length) return;
    const ok = all.filter((f) => accepts(f, accept));
    setRefused(ok.length === all.length ? "" : all.length === 1 ? w.refused(all[0].name) : w.refusedSome);
    if (ok.length) onFiles(multiple ? ok : ok.slice(0, 1));
  };

  /* the dashed edge is drawn, so its dashes can close into one line while a file is over it. Its length is fitted to the
     box, so every dash is the same size and no seam shows. */
  useLayoutEffect(() => {
    const b = box.current;
    const e = edge.current;
    if (!b || !e) return;
    const fit = () => {
      const wide = b.offsetWidth - 1;
      const high = b.offsetHeight - 1;
      if (wide <= 0 || high <= 0) return;
      const r = Math.max(0, Math.min(parseFloat(getComputedStyle(b).borderTopLeftRadius) - 0.5, wide / 2, high / 2));
      const round = 2 * (wide + high) - 8 * r + 2 * Math.PI * r;
      e.setAttribute("rx", String(r));
      e.setAttribute("pathLength", String(Math.max(8, Math.round(round / PERIOD)) * PERIOD));
    };
    fit();
    const o = new ResizeObserver(fit);
    o.observe(b);
    return () => o.disconnect();
  }, []);

  /* a picture on the clipboard (a screenshot) can be pasted while the pointer is over the box or focus is in it */
  const addNow = useRef(add);
  useLayoutEffect(() => {
    addNow.current = add;
  });
  useEffect(() => {
    if (!near || off) return;
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (!files.length || (e.target instanceof Element && e.target.closest("input:not([type=file]), textarea, [contenteditable='true']"))) return;
      e.preventDefault();
      addNow.current(files);
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [near, off]);

  const carries = (e: DragEvent) => Array.from(e.dataTransfer.types).includes("Files");
  const pick = () => input.current?.click();
  const text = busy ? (busyLabel ?? w.adding) : over ? w.dropNow : (label ?? w.drop);
  const slot = {
    initial: calm ? { opacity: 0 } : { height: 0, opacity: 0 },
    animate: { height: "auto", opacity: 1 },
    exit: calm ? { opacity: 0, transition: none } : { height: 0, opacity: 0 },
    transition: calm ? none : { height: smooth, opacity: { duration: 0.18, ease } },
  };

  return (
    <div
      className="fd"
      onPointerEnter={() => setNear(true)}
      onPointerLeave={() => setNear(false)}
      onFocus={() => setNear(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setNear(false);
      }}
    >
      <div
        ref={box}
        className={`fd-box${over ? " is-over" : ""}${compact || filled ? " is-low" : ""}${filled ? " is-filled" : ""}${tiles ? " has-tiles" : ""}${invalid ? " is-bad" : ""}${off ? " is-off" : ""}`}
        onDragEnter={(e) => {
          if (!carries(e)) return;
          e.preventDefault();
          depth.current += 1;
          if (!off) setOver(true);
        }}
        onDragOver={(e) => {
          if (!carries(e)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = off ? "none" : "copy";
        }}
        onDragLeave={(e) => {
          if (!carries(e)) return;
          depth.current = Math.max(0, depth.current - 1);
          if (!depth.current) setOver(false);
        }}
        onDrop={(e) => {
          if (!carries(e)) return;
          e.preventDefault();
          depth.current = 0;
          setOver(false);
          add(Array.from(e.dataTransfer.files));
        }}
      >
        <svg className="fd-edge" aria-hidden>
          <rect ref={edge} width="100%" height="100%" rx={17.5} pathLength={700} />
        </svg>
        {filled ? (
          filled(pick)
        ) : tiles ? (
          <div className={`fd-tiles${compact ? " is-small" : ""}`}>
            {tiles}
            {!full && (
              <button type="button" id={buttonId} className="fd-more" onClick={pick} disabled={off} aria-busy={busy || undefined} aria-invalid={invalid || undefined} aria-describedby={describedBy}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
                <span>{busy ? (busyLabel ?? w.adding) : over ? w.dropNow : w.more}</span>
              </button>
            )}
          </div>
        ) : (
          <button type="button" id={buttonId} className="fd-pick" onClick={pick} disabled={off} aria-busy={busy || undefined} aria-invalid={invalid || undefined} aria-describedby={describedBy}>
            {/* three sheets that open under a file; the low box opens them only to receive one */}
            <AnimatePresence initial={false}>
              {(!compact || over) && (
                <motion.span key="sheets" className="fd-slot" {...slot}>
                  <span className="fd-sheets" aria-hidden>
                    <span className="fd-sheet" data-sheet="back" />
                    <span className="fd-sheet" data-sheet="side" />
                    <span className="fd-sheet" data-sheet="front">
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
                    </span>
                  </span>
                </motion.span>
              )}
            </AnimatePresence>
            <span className="fd-label">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={busy ? "busy" : over ? "over" : "idle"} className="inline-block" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: calm ? 0 : 0.12 } }} transition={calm ? none : { duration: 0.18, ease }}>
                  {text}
                </motion.span>
              </AnimatePresence>
            </span>
            {hint !== null && <span className="fd-hint">{hint ?? (multiple ? w.browseMany : w.browse)}</span>}
            {note && <span className="fd-note">{note}</span>}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={accept || undefined}
        multiple={multiple}
        tabIndex={-1}
        aria-hidden
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          add(files);
        }}
      />
      <AnimatePresence initial={false}>
        {refused && (
          <motion.p key="refused" role="alert" className="fd-refused" {...slot}>
            <span>{refused}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

type PictureDropProps = Omit<FileDropProps, "multiple" | "onFiles" | "busy" | "filled"> & {
  /** The picture there is now ("" for none) */
  value?: string;
  /** What to call it in its row */
  name?: string;
  /** Reads and checks a chosen file; gives back what puts it in place, or nothing when it was turned away (the page says why) */
  onFile: (file: File) => Promise<(() => void) | undefined>;
  /** Removes the picture there is now; without it there is no X */
  onRemove?: () => void;
  /** Hears true while a chosen file is being read and false once it is in place or turned away (a form that must not
      save meanwhile) */
  onBusy?: (busy: boolean) => void;
  /** "contain" for logos and charts (the whole picture, on white) */
  fit?: "cover" | "contain";
};

/** One picture field: the box, or the picture there is now. In a list, or in a form that changes its item without closing,
    it needs a key that goes with the item (designer/itemKeys.ts): the file still being read then goes with it too. */
export function PictureDrop({ value, name, onFile, onRemove, onBusy, fit = "cover", disabled, ...rest }: PictureDropProps) {
  const w = words[rest.lang];
  const calm = !!useReducedMotion();
  const [reading, setReading] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const heard = useRef(onBusy);
  useLayoutEffect(() => {
    heard.current = onBusy;
  });
  const waiting = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      /* the field went away while a file was being read: the form must not wait for it */
      if (waiting.current) heard.current?.(false);
      waiting.current = false;
    };
  }, []);

  const read = async (file: File) => {
    waiting.current = true;
    setReading(true);
    heard.current?.(true);
    let put: (() => void) | undefined;
    try {
      put = await onFile(file);
    } catch {
      /* unreadable: nothing is put in place */
    }
    if (!alive.current) return;
    put?.();
    waiting.current = false;
    setReading(false);
    heard.current?.(false);
  };

  const shown = name || w.yours;
  return (
    <div ref={root}>
      <FileDrop
        {...rest}
        disabled={disabled}
        busy={reading}
        onFiles={([f]) => void read(f)}
        filled={
          value
            ? (pick) => (
                <motion.div className="fd-row" initial={calm ? false : { opacity: 0, y: -4, scale: 0.99 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={calm ? none : { ...smooth, opacity: { duration: 0.18, ease } }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={value} alt="" className={`fd-thumb${fit === "contain" ? " is-whole" : ""}`} />
                  <span className="min-w-0 flex-1">
                    <span className="fd-name" title={shown}><bdi>{shown}</bdi></span>
                    <span className="fd-state" role="status">
                      {reading ? (
                        w.adding
                      ) : (
                        <>
                          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                          {w.ready}
                        </>
                      )}
                    </span>
                  </span>
                  <button type="button" className="fd-change" onClick={pick} disabled={disabled || reading}>{w.change}</button>
                  {onRemove && (
                    <button
                      type="button"
                      className="fd-x"
                      disabled={disabled || reading}
                      aria-label={w.remove(shown)}
                      title={w.remove(shown)}
                      onClick={() => {
                        onRemove();
                        /* the X goes with the picture: focus moves to the empty box */
                        requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(".fd-pick")?.focus());
                      }}
                    >
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="m6 6 12 12M18 6 6 18" /></svg>
                    </button>
                  )}
                </motion.div>
              )
            : undefined
        }
      />
    </div>
  );
}
