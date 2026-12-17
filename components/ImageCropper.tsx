"use client";

/* Cropping a picture before it is kept: the merchant drags the picture inside a frame and zooms. The frame has the shape the
   picture is shown in (square for a tab icon, wide for a banner...), and he can turn it. What he sees in the frame is exactly what is saved
   (components/designer/image.ts draws it with the same numbers). Used by every upload that keeps a cut picture: the store logo,
   the tab icon, icons, the setup logo and product picture, the invoice watermark and stamp.
   While he moves and zooms, `onLive` gets the cut picture again and again, so the page can show it where it will really be used
   (the avatar, the store preview, the invoice...) before he presses "Use this picture". */

import { useEffect, useRef, useState } from "react";
import { cropBox, cropPicture, fitZoom, type Crop } from "./designer/image";
import { holdPictureSaves } from "./serverSync";
import { DitherScan } from "./DitherUpload";

type Lang = "en" | "ar";
export type CropShape = "square" | "wide" | "tall" | "original";

const words = {
  en: { hint: "Drag the picture to move it, zoom to cut closer, and turn it. Your store shows it as you go.", hintMove: "Drag the picture to move it, and turn it. Your store shows it as you go. Zoom with the slider under the picture once you're done.", zoom: "Zoom", turn: "Turn", turn90: "Turn a quarter", use: "Use this picture", done: "Done", cancel: "Cancel", reset: "Reset", shape: "Shape", square: "Square", wide: "Wide", tall: "Tall", original: "As uploaded" },
  ar: { hint: "اسحب الصورة لتحريكها، وكبّر لقصّها أقرب، ودوّرها. متجرك يعرضها وأنت تعدّل.", hintMove: "اسحب الصورة لتحريكها، ودوّرها. متجرك يعرضها وأنت تعدّل. كبّرها بالشريط تحت الصورة بعد أن تنتهي.", zoom: "تكبير", turn: "تدوير", turn90: "تدوير ربع دورة", use: "استخدم هذه الصورة", done: "تم", cancel: "إلغاء", reset: "إعادة", shape: "الشكل", square: "مربع", wide: "عريض", tall: "طولي", original: "كما رُفعت" },
};

const RATIO: Record<Exclude<CropShape, "original">, number> = { square: 1, wide: 3, tall: 4 / 5 };

/* What every cut picture was cut from, and how: cropping it again starts from the ORIGINAL picture at the same place, zoom
   and turn, never from the cut one (which would only get smaller and blurrier each time). Kept while the page is open
   (a few at most); after a reload a picture is cropped from what was saved. With a backend, the original is kept with it. */
type Cut = { src: string; shape: CropShape; crop: Crop };
const cuts = new Map<string, Cut>();
const remember = (url: string, cut: Cut) => {
  cuts.set(url, cut);
  if (cuts.size > 24) cuts.delete(cuts.keys().next().value as string);
};
/** A cut picture was kept on the server under a new address (components/media.ts): cropping it again still starts from
    its original */
export function cutKeptAs(from: string, to: string) {
  const cut = cuts.get(from);
  if (cut && from !== to) remember(to, cut);
}

export function ImageCropper({
  lang,
  src: given,
  shapes = ["square"],
  out,
  type = "image/png",
  round = false,
  onDone,
  onCancel,
  onLive,
  scan = false,
  popup = false,
  start,
  zoom = true,
}: {
  lang: Lang;
  /* the picture, already checked and redrawn (a data URL) */
  src: string;
  /* the frame shapes he can choose from; the first one is chosen at the start */
  shapes?: CropShape[];
  /* pixels of the result on its longer side */
  out: number;
  type?: "image/png" | "image/jpeg";
  /* the frame is shown round (it is shown round in the store) */
  round?: boolean;
  onDone: (url: string) => void;
  onCancel: () => void;
  /* the picture as it is cut right now (smaller, to stay quick), to show it in its real place while he crops */
  onLive?: (url: string) => void;
  /* a picture just chosen: it arrives in the frame as a dither scan (components/DitherUpload.tsx), with the zoom and turn
     already there, so nothing changes size when it ends */
  scan?: boolean;
  /* inside the product form's «قصّ الصورة» pop-up (the mock-up): the shapes as one rounded bar, the frame on a checkered
     stage, zoom with a quarter turn and Reset under it (no turn slider or degrees box), then Cancel and Done */
  popup?: boolean;
  /* the shape chosen at the start when it is not the first one (the product pop-up lists «طولي» first but starts on «مربع») */
  start?: CropShape;
  /* false: he moves and turns the picture here but does not zoom: the picture's own "Zoom" slider under it (PictureMover) is
     its one zoom (the cover, slides and tile pictures: owner, 17 Dec 2026, decision #62) */
  zoom?: boolean;
}) {
  const w = words[lang];
  const hint = zoom ? w.hint : w.hintMove;
  /* a picture cut here before: start again from its original, as it was cut */
  const [before] = useState(() => cuts.get(given));
  const src = before?.src ?? given;
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [shape, setShape] = useState<CropShape>(before && shapes.includes(before.shape) ? before.shape : start && shapes.includes(start) ? start : shapes[0]);
  /* a photo (JPEG) always fills its frame: zoomed out, the empty room around it would be saved as white bars. A PNG (a logo)
     may be smaller than its frame, the room around it stays see-through. */
  const fills = type === "image/jpeg";
  const [crop, setCrop] = useState<Crop>(() => (before ? { ...before.crop, zoom: !zoom ? 1 : fills ? Math.max(1, before.crop.zoom) : before.crop.zoom } : { x: 0, y: 0, zoom: 1 }));
  const [busy, setBusy] = useState(false);
  /* while a just-chosen picture arrives as a dither scan, nothing can be moved, zoomed, turned or used yet (only Cancel) */
  const [scanning, setScanning] = useState(() => scan && !before);
  const off = "disabled:cursor-not-allowed disabled:opacity-50";
  /* never locked for long, even if the scan could not play */
  useEffect(() => {
    if (!scanning) return;
    const t = setTimeout(() => setScanning(false), 4000);
    return () => clearTimeout(t);
  }, [scanning]);
  const grab = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const live = useRef(onLive);
  live.current = onLive;
  /* each cut shown while he works must not be sent to the server as a file: the save waits until he is done */
  useEffect(() => holdPictureSaves(), []);

  useEffect(() => {
    const img = new Image();
    img.onload = () => setSize({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
    img.onerror = onCancel;
    img.src = src;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  /* The live result follows his hand: while one cut is being drawn the newest position waits, and is drawn as soon as it is
     done (small, so it keeps up). Never after the cropper is closed. */
  const latest = useRef({ crop, shape });
  latest.current = { crop, shape };
  const drawing = useRef(false);
  const sharp = useRef<ReturnType<typeof setTimeout>>(undefined);
  const again = useRef(false);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; clearTimeout(sharp.current); };
  }, []);
  useEffect(() => {
    if (!size || !live.current) return;
    if (drawing.current) {
      again.current = true;
      return;
    }
    drawing.current = true;
    void (async () => {
      do {
        again.current = false;
        const { crop: c, shape: sh } = latest.current;
        const url = await cropPicture(src, sh === "original" ? size.w / size.h : RATIO[sh], c, Math.min(out, 320), type);
        if (open.current && url) live.current?.(url);
      } while (again.current && open.current);
      drawing.current = false;
      /* once his hand stops, the store gets the picture at its full size, so leaving without pressing Done keeps it sharp */
      clearTimeout(sharp.current);
      sharp.current = setTimeout(() => {
        if (drawing.current || !open.current) return;
        const { crop: c, shape: sh } = latest.current;
        void cropPicture(src, sh === "original" ? size.w / size.h : RATIO[sh], c, out, type).then((url) => {
          if (!open.current || !url || drawing.current) return;
          remember(url, { src, shape: sh, crop: c });
          live.current?.(url);
        });
      }, 400);
    })();
  }, [size, shape, crop, src, out, type]);

  if (!size) return null;
  const ratio = shape === "original" ? size.w / size.h : RATIO[shape];
  const minZoom = fills ? 1 : Math.min(1, Math.round(fitZoom(size.w, size.h, ratio) * 100) / 100);
  const box = cropBox(size.w, size.h, ratio, crop);
  const set = (c: Crop) => {
    const b = cropBox(size.w, size.h, ratio, c);
    setCrop({ ...c, x: b.x, y: b.y });
  };
  /* degrees kept between -180 and 180 */
  const turn = (r: number) => set({ ...crop, r: Math.round(((((r % 360) + 540) % 360) - 180)) });
  const r = crop.r ?? 0;

  const use = async () => {
    setBusy(true);
    const url = await cropPicture(src, ratio, crop, out, type);
    setBusy(false);
    if (url) {
      remember(url, { src, shape, crop });
      onDone(url);
    }
  };

  /* the frame itself, the same in both looks */
  const frame = (
    <div
      className="relative mx-auto touch-none select-none overflow-hidden ring-2 ring-primary/50"
      style={{
        /* at most 16rem wide and 16rem tall: a thin, tall picture (60 × 1200) gets a narrow frame, never one thousands of
           pixels long with its buttons far below */
        width: `min(100%, 16rem, ${Math.max(ratio, 0.01) * 16}rem)`,
        aspectRatio: `${ratio}`,
        borderRadius: round ? "999px" : "10px",
        cursor: scanning ? "progress" : grab.current ? "grabbing" : "grab",
        background: "repeating-conic-gradient(#e5e7eb 0% 25%, #fff 0% 50%) 50% / 16px 16px",
      }}
      onPointerDown={(e) => {
        if (scanning) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        grab.current = { px: e.clientX, py: e.clientY, x: box.x, y: box.y };
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (!g) return;
        const r = e.currentTarget.getBoundingClientRect();
        set({ ...crop, x: g.x + ((e.clientX - g.px) / r.width) * 100, y: g.y + ((e.clientY - g.py) / r.height) * 100 });
      }}
      onPointerUp={() => (grab.current = null)}
      onPointerCancel={() => (grab.current = null)}
      onKeyDown={(e) => {
        if (scanning) return;
        const step = e.shiftKey ? 10 : 2;
        const move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        const m = move[e.key];
        if (!m) return;
        e.preventDefault();
        set({ ...crop, x: box.x + m[0], y: box.y + m[1] });
      }}
      tabIndex={0}
      aria-label={hint}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" draggable={false} className="pointer-events-none absolute max-w-none" style={{ left: `${box.left}%`, top: `${box.top}%`, width: `${box.width}%`, height: `${box.height}%`, rotate: `${r}deg` }} />
      {scan && !before && <DitherScan src={src} onDone={() => setScanning(false)} />}
    </div>
  );

  if (popup)
    return (
      <div className="min-w-0 max-w-full" data-cropper>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{hint}</p>
        {/* PARITY: use Pill (the gliding pill between the shapes) */}
        <div role="radiogroup" aria-label={w.shape} className="mt-3 inline-flex flex-wrap gap-0.5 rounded-full bg-dk-soft p-[3px]">
          {shapes.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={s === shape} disabled={scanning} onClick={() => { setShape(s); setCrop({ x: 0, y: 0, zoom: 1 }); }} className={`rounded-full px-[13px] py-1.5 text-[12.5px] transition-colors duration-200 ${off} ${s === shape ? "bg-white font-semibold text-fg shadow-[0_1px_2px_rgb(var(--dark)/.12)]" : "text-muted"}`}>
              {w[s]}
            </button>
          ))}
        </div>
        <div className="mt-3 grid min-h-[250px] place-items-center rounded-[18px] p-[18px]" style={{ background: "repeating-conic-gradient(rgb(var(--dk-soft)) 0 25%, #fff 0 50%) 0 0 / 18px 18px" }}>{frame}</div>
        <div className={`mt-3.5 flex flex-wrap items-center gap-3 ${scanning ? "opacity-50" : ""}`}>
          {zoom && (
            <label className="flex min-w-[180px] flex-1 items-center gap-2 text-[12.5px] font-semibold">
              {w.zoom}
              <input type="range" min={Math.round(minZoom * 100)} max={400} value={Math.round(crop.zoom * 100)} onChange={(e) => set({ ...crop, zoom: Number(e.target.value) / 100 })} disabled={scanning} aria-label={w.zoom} className="min-w-0 flex-1 accent-ink" />
            </label>
          )}
          <button type="button" disabled={scanning} onClick={() => turn(r + 90)} className="inline-flex items-center gap-1.5 rounded-full border border-dk-line bg-white px-3 py-1.5 text-xs font-semibold transition hover:border-dk-ink-2">
            {/* the turn icon, two-tone (the icon rule) */}
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="var(--icon-line)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="9" fill="var(--icon-tint)" stroke="none" />
              <path d="M3.2117 10.0593C3.071 10.6966 3 11.3473 3 12C3 16.9706 7.0294 21 12 21C16.9706 21 21 16.9706 21 12C21 7.0294 16.9706 3 12 3C9.5169 3 7.1441 4.0259 5.4432 5.8349M4.2857 3L4.7293 6.105C4.7683 6.3784 5.0216 6.5683 5.295 6.5293L8.4 6.0857" />
            </svg>
            {w.turn90}
          </button>
          <button type="button" onClick={() => setCrop({ x: 0, y: 0, zoom: 1 })} className="text-[12.5px] font-semibold text-primary hover:underline">{w.reset}</button>
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-full border border-dk-line bg-white px-4 py-[9px] text-[13px] font-semibold transition hover:border-dk-ink-2">{w.cancel}</button>
          {/* PARITY: use the shared ink button */}
          <button type="button" disabled={busy || scanning} onClick={() => void use()} className="rounded-full bg-btn-ink px-4 py-[9px] text-[13px] font-semibold text-white transition enabled:hover:bg-btn-ink-hover disabled:opacity-50">{busy ? "…" : w.done}</button>
        </div>
      </div>
    );

  return (
    <div className="min-w-0 max-w-full space-y-3 rounded-xl border border-primary/40 bg-card p-3" data-cropper>
      <p className="text-xs leading-relaxed text-muted">{hint}</p>
      {shapes.length > 1 && (
        <div role="radiogroup" aria-label={w.shape} className="flex flex-wrap gap-1.5">
          {shapes.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={s === shape} disabled={scanning} onClick={() => { setShape(s); setCrop({ x: 0, y: 0, zoom: 1 }); }} className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${off} ${s === shape ? "border-ink bg-ink text-onink" : "border-fg/20 hover:bg-soft"}`}>
              {w[s]}
            </button>
          ))}
        </div>
      )}
      {frame}
      {zoom && (
        <label className={`flex items-center gap-3 text-xs font-semibold text-fg/80 transition-opacity ${scanning ? "opacity-50" : ""}`}>
          {w.zoom}
          <input type="range" min={Math.round(minZoom * 100)} max={400} value={Math.round(crop.zoom * 100)} onChange={(e) => set({ ...crop, zoom: Number(e.target.value) / 100 })} disabled={scanning} aria-label={w.zoom} className="h-2 min-w-0 flex-1 accent-primary disabled:cursor-not-allowed" />
          <span className="w-10 text-end tabular-nums" dir="ltr">{Math.round(crop.zoom * 100)}%</span>
        </label>
      )}
      {/* the turn: a slider, the degrees to type, and a quarter turn at a press */}
      <div className={`flex items-center gap-3 text-xs font-semibold text-fg/80 transition-opacity ${scanning ? "opacity-50" : ""}`}>
        <span>{w.turn}</span>
        <input type="range" min={-180} max={180} value={r} onChange={(e) => turn(Number(e.target.value))} disabled={scanning} aria-label={w.turn} className="h-2 min-w-0 flex-1 accent-primary disabled:cursor-not-allowed" />
        <span className="flex items-center rounded-md border border-control pe-1.5" dir="ltr">
          <input type="number" min={-180} max={180} value={r} onChange={(e) => { const n = Number(e.target.value); if (e.target.value.trim() !== "" && Number.isFinite(n)) turn(n); }} disabled={scanning} aria-label={w.turn} className="w-10 bg-transparent py-1 text-end tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
          <span>°</span>
        </span>
        <button type="button" disabled={scanning} onClick={() => turn(r + 90)} title={w.turn90} aria-label={w.turn90} className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-fg/15 transition hover:bg-soft disabled:cursor-not-allowed">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></svg>
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || scanning} onClick={() => void use()} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-onink transition hover:bg-deep disabled:opacity-50">{busy ? "…" : onLive ? w.done : w.use}</button>
        <button type="button" onClick={onCancel} className="rounded-lg border border-fg/20 px-4 py-2 text-sm font-semibold transition hover:bg-soft">{w.cancel}</button>
        {(crop.x !== 0 || crop.y !== 0 || crop.zoom !== 1 || r !== 0) && (
          <button type="button" onClick={() => setCrop({ x: 0, y: 0, zoom: 1 })} className="text-sm font-semibold text-primary hover:underline">{w.reset}</button>
        )}
      </div>
    </div>
  );
}
