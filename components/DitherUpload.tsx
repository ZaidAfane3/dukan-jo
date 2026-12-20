"use client";

/* Dither upload: an image upload where the picture itself is the progress. Adapted from chatcn's "Dither upload"
   (https://chatcn.dev/docs/components/dither-upload), used under the chatcn License (https://chatcn.dev/docs/license):
   free to use in personal and commercial projects, including products that are sold; not open source, and not to be
   redistributed or sold as a component library, UI kit or template. Keep this note.

   Changes for Bastah: Arabic and English words, Bastah's colours instead of chatcn's theme, the frame-loop helpers inlined
   (no chatcn-micro), pictures drawn on white (logos with see-through parts), "contain" for logos and charts, a "Change"
   button and drops on a finished picture, and a picture that already arrived (a saved one) shown at once with no scan.

   - DitherUpload: the drawing only; the page says how far it got (`progress`).
   - DitherPicture: one picture field. A chosen file is read and prepared by the page (`onFile`), the dither scan shows it
     arriving meanwhile, and what the page returns is applied once it has fully arrived. */

import * as React from "react";

type Lang = "en" | "ar";

const NBSP = " ";

const words = {
  en: {
    drop: "Drop a picture here",
    dropNow: "Drop to upload",
    browse: "or choose one from your device",
    upTo: (s: string) => `or choose one · up to ${s}`,
    pick: "Choose a picture",
    yours: "Your picture",
    noPreview: "No preview for this file",
    tooBig: (s: string) => `That file is over ${s}`,
    notPicture: "That file is not a picture",
    ready: "Ready",
    retry: "Try again",
    change: "Change",
    remove: (n: string) => `Remove ${n}`,
    cancel: (n: string) => `Stop adding ${n}`,
    adding: (n: string) => `Adding ${n}`,
    added: (n: string) => `${n} added`,
    progress: "Upload progress",
  },
  ar: {
    drop: "اسحب صورة وأفلتها هنا",
    dropNow: "أفلتها للرفع",
    browse: "أو اختر صورة من جهازك",
    upTo: (s: string) => `أو اختر صورة · حتى ${s}`,
    pick: "اختر صورة",
    yours: "صورتك",
    noPreview: "لا معاينة لهذا الملف",
    tooBig: (s: string) => `الملف أكبر من ${s}`,
    notPicture: "هذا الملف ليس صورة",
    ready: "جاهزة",
    retry: "حاول مجددًا",
    change: "تغيير",
    remove: (n: string) => `إزالة ${n}`,
    cancel: (n: string) => `إيقاف إضافة ${n}`,
    adding: (n: string) => `جارٍ إضافة ${n}`,
    added: (n: string) => `تمت إضافة ${n}`,
    progress: "تقدّم الرفع",
  },
} as const;

/* ---------------- frame loop and reduced motion (from chatcn-micro) ---------------- */

type FrameLoop = { wake: () => void; stop: () => void };

const WAKERS = ["pointerover", "pointerdown", "pointermove", "pointerup", "pointercancel", "pointerout", "click", "keydown", "input", "focusin", "focusout", "dragover", "drop"] as const;

/* A frame loop that sleeps: `tick` says whether anything still moves; once nothing does it drops to one frame a second, and
   it stops while off screen. `wake()` and any event inside the component bring it back. */
function createFrameLoop(el: Element, tick: (now: number) => boolean): FrameLoop {
  const root = el.closest("[data-slot]") ?? el;
  let frame = 0;
  let timer = 0;
  let awakeUntil = 0;
  let visible = true;
  let stopped = false;
  const run = (now: number) => {
    frame = 0;
    if (stopped) return;
    const moving = tick(now);
    if (stopped || !visible) return;
    if (moving || now < awakeUntil) frame = requestAnimationFrame(run);
    else
      timer = window.setTimeout(() => {
        timer = 0;
        if (!frame && visible && !stopped) frame = requestAnimationFrame(run);
      }, 1000);
  };
  const wake = () => {
    if (stopped) return;
    awakeUntil = performance.now() + 200;
    if (frame || !visible) return;
    window.clearTimeout(timer);
    timer = 0;
    frame = requestAnimationFrame(run);
  };
  const seen =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(
          (entries) => {
            const on = entries[entries.length - 1]?.isIntersecting ?? true;
            if (on === visible) return;
            visible = on;
            if (on) wake();
            else {
              cancelAnimationFrame(frame);
              window.clearTimeout(timer);
              frame = 0;
              timer = 0;
            }
          },
          { rootMargin: "64px" },
        );
  seen?.observe(root);
  for (const type of WAKERS) root.addEventListener(type, wake, { passive: true });
  wake();
  return {
    wake,
    stop() {
      stopped = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      seen?.disconnect();
      for (const type of WAKERS) root.removeEventListener(type, wake);
    },
  };
}

function useFrameLoop() {
  const ref = React.useRef<FrameLoop | null>(null);
  React.useEffect(() => {
    ref.current?.wake();
  });
  return ref;
}

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (cb: () => void) => {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const readReduced = () => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(REDUCED).matches;
function useReducedMotion(): boolean {
  return React.useSyncExternalStore(subscribeReduced, readReduced, () => false);
}

/* ---------------- the drawing ---------------- */

export type DitherUploadFile = {
  name: string;
  /** Bytes; 0 when not known (a saved picture's address) */
  size: number;
  /** Where to read the picture from: an object URL, picture data or a same-origin address */
  src: string;
  /** Shown once it has arrived, for example "1200 × 800" */
  dimensions?: string;
};

export type DitherUploadProps = Omit<React.ComponentProps<"div">, "children"> & {
  lang: Lang;
  /** The picture being added or already there, or null for the empty zone */
  file?: DitherUploadFile | null;
  /** 0 to 1; at 1 it has arrived. A file that arrives already at 1 (a saved picture) is shown at once, with no scan. */
  progress?: number;
  /** Dropped or chosen files that match `accept` and `maxSize` */
  onFiles?: (files: File[]) => void;
  /** The X: Remove once it is there, Cancel while it is being added. Without it there is no X. */
  onRemove?: () => void;
  /** Why adding it failed: the picture stays where it got to, with Try again beside the reason */
  error?: string;
  onRetry?: () => void;
  /** Files the zone turned away: the wrong type, or larger than `maxSize` */
  onReject?: (files: File[]) => void;
  accept?: string;
  /** Bytes; larger files are turned away */
  maxSize?: number;
  /** The line under "Drop a picture here" */
  hint?: React.ReactNode;
  disabled?: boolean;
  /** "contain" for logos and charts (the whole picture, on white); "cover" fills the zone */
  fit?: "cover" | "contain";
  /** Classes for the drop zone itself (its height or aspect ratio, for one), so it keeps the shape the spot had */
  zoneClassName?: string;
  /** Classes for the zone once it holds a picture (arriving or there). It takes this size at once when a file is picked,
      so the scan plays at the size the picture (or the cropper after it) keeps, and nothing grows when it ends. */
  fullClassName?: string;
  /** No card around it: the zone and the line under it sit straight in the page's own box */
  bare?: boolean;
  /** The low row look (round icon and words side by side) the designer's picture rows have, instead of the tall zone */
  compact?: boolean;
  /** The words on the empty zone, instead of "Drop a picture here" */
  label?: React.ReactNode;
  /** The id of the empty zone's button, so a form can move focus to it (a required picture that is missing) */
  buttonId?: string;
  /** What describes the empty zone's button (an error under it) */
  describedBy?: string;
};

/* Ordered dither (Bayer 8 by 8) */
const BAYER8 = (() => {
  const m = [
    [0, 32, 8, 40, 2, 34, 10, 42],
    [48, 16, 56, 24, 50, 18, 58, 26],
    [12, 44, 4, 36, 14, 46, 6, 38],
    [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41],
    [51, 19, 59, 27, 49, 17, 57, 25],
    [15, 47, 7, 39, 13, 45, 5, 37],
    [63, 31, 55, 23, 61, 29, 53, 21],
  ];
  const out = new Float32Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) out[y * 8 + x] = ((m[y]?.[x] ?? 0) + 0.5) / 64;
  return out;
})();
const bayer = (x: number, y: number) => BAYER8[(y & 7) * 8 + (x & 7)] ?? 0.5;

type RGB = [number, number, number];
const INK: RGB = [38, 33, 29];
const PAPER: RGB = [244, 239, 231];

type Level = { cell: number; mode: "mono" | "duo" | "pal" | "rgb" | "full" };
/* The preview arrives like a progressive scan: 1 bit dither first, then finer, a palette, colour */
const LEVELS: Level[] = [
  { cell: 10, mode: "mono" },
  { cell: 6, mode: "mono" },
  { cell: 4, mode: "duo" },
  { cell: 3, mode: "pal" },
  { cell: 2, mode: "rgb" },
  { cell: 1, mode: "full" },
];
/** Progress at which each level has fully arrived */
const EDGES = [0, 0.14, 0.34, 0.54, 0.74, 0.96];

/** A palette of the picture's own colours, picked from a coarse grid of it */
function paletteOf(base: ImageData): RGB[] {
  const { width: w, height: h, data } = base;
  const out: RGB[] = [INK, PAPER];
  for (let gy = 1; gy < 4; gy++)
    for (let gx = 1; gx < 4; gx++) {
      const i = ((Math.floor((gy * h) / 4) * w + Math.floor((gx * w) / 4)) * 4) | 0;
      out.push([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]);
    }
  return out.slice(0, 8);
}

function buildLevel(base: ImageData, { cell, mode }: Level, pal: RGB[]) {
  const { width: w, height: h, data: src } = base;
  const out = new ImageData(w, h);
  const d = out.data;
  for (let cy = 0; cy < h; cy += cell) {
    for (let cx = 0; cx < w; cx += cell) {
      const si = (Math.min(h - 1, cy + (cell >> 1)) * w + Math.min(w - 1, cx + (cell >> 1))) * 4;
      let r = src[si] ?? 0;
      let g = src[si + 1] ?? 0;
      let b = src[si + 2] ?? 0;
      const t = bayer(cx / cell, cy / cell);
      if (mode === "mono" || mode === "duo") {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const l = Math.min(1, Math.max(0, (lum - 0.32) / 0.5));
        const k = mode === "mono" ? (l > t ? 1 : 0) : Math.min(3, Math.floor(l * 3 + t)) / 3;
        r = INK[0] + (PAPER[0] - INK[0]) * k;
        g = INK[1] + (PAPER[1] - INK[1]) * k;
        b = INK[2] + (PAPER[2] - INK[2]) * k;
      } else if (mode === "pal") {
        const o = (t - 0.5) * 70;
        let best = pal[0] ?? INK;
        let bd = Number.POSITIVE_INFINITY;
        for (const p of pal) {
          const dd = (r + o - p[0]) ** 2 * 0.3 + (g + o - p[1]) ** 2 * 0.59 + (b + o - p[2]) ** 2 * 0.11;
          if (dd < bd) {
            bd = dd;
            best = p;
          }
        }
        [r, g, b] = best;
      } else if (mode === "rgb") {
        const q = (v: number) => (Math.min(5, Math.floor((v / 255) * 5 + t)) / 5) * 255;
        r = q(r);
        g = q(g);
        b = q(b);
      }
      for (let y = cy; y < Math.min(h, cy + cell); y++)
        for (let x = cx; x < Math.min(w, cx + cell); x++) {
          const i = (y * w + x) * 4;
          d[i] = r;
          d[i + 1] = g;
          d[i + 2] = b;
          d[i + 3] = 255;
        }
    }
  }
  return out;
}

/* A colour from one of Bastah's colour variables ("20 20 20"), as the canvas draws it */
function rgbOf(color: string): RGB {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) return [128, 128, 128];
  x.fillStyle = color;
  x.fillRect(0, 0, 1, 1);
  const d = x.getImageData(0, 0, 1, 1).data;
  return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0];
}
const varColor = (cs: CSSStyleDeclaration, name: string, fallback: string) => {
  const v = cs.getPropertyValue(name).trim();
  return rgbOf(v ? `rgb(${v})` : fallback);
};
const css = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function mb(bytes: number) {
  if (bytes < 1e5) return `${Math.max(1, Math.round(bytes / 1e3))}${NBSP}KB`;
  return `${(bytes / 1e6).toFixed(1)}${NBSP}MB`;
}

/** Whether a file matches an `accept` list, the way the browser's own picker reads it */
function accepts(file: File, accept: string) {
  const list = accept
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean);
  if (!list.length) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return list.some((a) => (a.startsWith(".") ? name.endsWith(a) : a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : type === a));
}

/* The preview levels of a picture for a W by H box, from the coarse 1 bit dither to the full picture: one level per task,
   so a picture landing never holds up the page. Null when `stopped` says so meanwhile. Throws for another site's picture
   (its pixels can't be read). */
function buildLevels(img: HTMLImageElement, W: number, H: number, fit: "cover" | "contain", stopped: () => boolean): Promise<HTMLCanvasElement[] | null> {
  const k = Math.max(2, Math.min(3, window.devicePixelRatio || 1));
  /* cover or contain, on white: see-through parts of a logo never turn black */
  const draw = (cw: number, ch: number, px: number) => {
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const x = c.getContext("2d", { willReadFrequently: true });
    if (!x) return c;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, cw, ch);
    const nw = img.naturalWidth || cw;
    const nh = img.naturalHeight || ch;
    /* contained: never drawn bigger than its own size (a 64px icon stays sharp in a big box) */
    const s0 = fit === "contain" ? Math.min((cw * 0.9) / nw, (ch * 0.9) / nh, px) : Math.max(cw / nw, ch / nh);
    const dw = nw * s0;
    const dh = nh * s0;
    x.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
    return c;
  };
  const hi = draw(Math.round(W * k), Math.round(H * k), k);
  const lo = draw(W, H, 1);
  const base = lo.getContext("2d", { willReadFrequently: true })?.getImageData(0, 0, W, H);
  if (!base) return Promise.resolve(null);
  const pal = paletteOf(base);
  return new Promise((resolve) => {
    const levels: HTMLCanvasElement[] = [];
    const next = () => {
      if (stopped()) return resolve(null);
      const L = LEVELS[levels.length];
      if (!L) return resolve(levels);
      if (L.mode === "full") levels.push(hi);
      else {
        const c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        c.getContext("2d")?.putImageData(buildLevel(base, L, pal), 0, 0);
        levels.push(c);
      }
      window.setTimeout(next, 0);
    };
    next();
  });
}

/* Draws the scan at `q` (0 to 1): the level it has reached, and the next one sweeping down to a scan line */
function drawScan(ctx: CanvasRenderingContext2D, levels: (HTMLCanvasElement | null)[], q: number, W: number, H: number, crawl: boolean) {
  let lv = 0;
  while (lv < EDGES.length - 1 && q >= (EDGES[lv + 1] ?? 1)) lv++;
  const cur = levels[lv];
  if (cur) {
    ctx.imageSmoothingEnabled = lv === 5;
    ctx.drawImage(cur, 0, 0, W, H);
  }
  const next = levels[lv + 1];
  if (lv < 5 && next) {
    const e0 = EDGES[lv] ?? 0;
    const e1 = EDGES[lv + 1] ?? 1;
    const y = Math.round(clamp01((q - e0) / (e1 - e0)) * H);
    if (y > 0) {
      ctx.imageSmoothingEnabled = lv + 1 === 5;
      ctx.drawImage(next, 0, 0, next.width, (y / H) * next.height, 0, 0, W, y);
      /* the scan line where the new part is landing */
      if (crawl) {
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.fillRect(0, y - 0.5, W, 1);
      }
    }
  }
}

/**
 * The scan played once over a box that already shows the picture: the cropper's frame, so the picture arrives right where
 * it is cut, with the zoom and turn already there and nothing changing size when it ends. It covers the box (the cropper
 * starts with the picture filling its frame, centred), sweeps from the coarse dither to the full picture, and fades out.
 */
export function DitherScan({ src, fit = "cover", onDone }: { src: string; fit?: "cover" | "contain"; /* the scan has ended (or could not play): the page may let him work on the picture */ onDone?: () => void }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = React.useState(false);
  const doneRef = React.useRef(onDone);
  doneRef.current = onDone;
  React.useEffect(() => {
    if (gone) doneRef.current?.();
  }, [gone]);
  React.useEffect(() => {
    const cv = ref.current;
    const box = cv?.parentElement;
    const W = Math.round(box?.clientWidth ?? 0);
    const H = Math.round(box?.clientHeight ?? 0);
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx || !W || !H || readReduced()) return setGone(true);
    let cancelled = false;
    let raf = 0;
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    img
      .decode()
      .then(() => (cancelled ? null : buildLevels(img, W, H, fit, () => cancelled)))
      .then((levels) => {
        if (cancelled) return;
        if (!levels) return setGone(true);
        const dpr = Math.min(3, window.devicePixelRatio || 1);
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        const start = performance.now();
        const frame = (now: number) => {
          if (cancelled) return;
          const t = clamp01((now - start) / MIN_SCAN_MS);
          const reveal = clamp01((now - start) / 350);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, W, H);
          ctx.save();
          /* it opens from the middle, as a dropped file does in the upload box */
          if (reveal < 1) {
            ctx.beginPath();
            ctx.arc(W / 2, H / 2, Math.hypot(W, H) * (1 - (1 - reveal) ** 3), 0, Math.PI * 2);
            ctx.clip();
          }
          drawScan(ctx, levels, 1 - (1 - t) ** 2, W, H, t < 1);
          ctx.restore();
          if (t < 1) raf = requestAnimationFrame(frame);
          else setGone(true);
        };
        raf = requestAnimationFrame(frame);
      })
      .catch(() => !cancelled && setGone(true));
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [src, fit]);
  /* the page's soft colour covers the picture under it until the scan has drawn it */
  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 z-10 h-full w-full bg-soft transition-opacity duration-300 ${gone ? "opacity-0" : ""}`} />;
}

const EASE = "ease-[cubic-bezier(0.23,1,0.32,1)]";

const upArrow = (size: number) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 15V4.5M7.5 9 12 4.5 16.5 9M4.5 14.5v3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3" />
  </svg>
);

/**
 * Dragging a file over the zone lights a dithered spotlight under the pointer. Drop it and the preview opens from where it
 * landed as a coarse one bit dither, then arrives like a progressive scan: finer cells, a palette of its own colours, then
 * the full photo, each pass sweeping down a scan line as the progress moves. The bar is an ordered dither too.
 */
export function DitherUpload({
  lang,
  file,
  progress = 0,
  onFiles,
  onRemove,
  error,
  onRetry,
  onReject,
  accept = "image/*",
  maxSize,
  hint,
  disabled,
  fit = "cover",
  className,
  zoneClassName,
  fullClassName = "h-64",
  bare,
  compact,
  label,
  buttonId,
  describedBy,
  ...props
}: DitherUploadProps) {
  const w = words[lang];
  const hintText = hint ?? (maxSize ? w.upTo(mb(maxSize)) : w.browse);
  const reduced = useReducedMotion();
  const loopRef = useFrameLoop();
  const zoneRef = React.useRef<HTMLDivElement>(null);
  const cvRef = React.useRef<HTMLCanvasElement>(null);
  const barRef = React.useRef<HTMLCanvasElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [over, setOver] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  const [shown, setShown] = React.useState(file ?? null);
  /* the last drop was turned away, and why; cleared by the next one */
  const [refused, setRefused] = React.useState("");
  /* the picture could not be read (a HEIC outside Safari, a broken file, another site's picture): a plain tile */
  const [unreadable, setUnreadable] = React.useState(false);
  const st = React.useRef({
    spot: { x: 0, y: 0, a: 0, ta: 0 },
    revealAt: { x: -1, y: -1 },
    reveal: 1,
    q: 0,
    target: 0,
    fade: 1,
    out: 0,
    levels: [] as (HTMLCanvasElement | null)[],
    src: "",
    crawl: false,
  });
  const leaveTimer = React.useRef(0);
  const removeRef = React.useRef(onRemove);
  removeRef.current = onRemove;

  const removed = React.useRef<DitherUploadFile | null>(null);
  const leavingRef = React.useRef(false);
  leavingRef.current = leaving;
  const fileRef = React.useRef(file);
  fileRef.current = file;
  const progressRef = React.useRef(progress);
  progressRef.current = progress;
  /* A new file opens from where it was dropped; the same file keeps its preview. One that has already arrived (a saved
     picture, or the finished one handed back as the page's own copy) shows at once. */
  React.useEffect(() => {
    const s = st.current;
    if (file) {
      if (file.src !== s.src && file.src !== removed.current?.src) {
        const arrived = progressRef.current >= 1;
        s.reveal = arrived ? 1 : 0;
        s.q = arrived ? 1 : 0;
        s.fade = 1;
        s.out = 0;
        window.clearTimeout(leaveTimer.current);
        setLeaving(false);
      }
      /* the same file again, while it leaves or after, is not a new one until it has been let go */
      if (removed.current?.src !== file.src) setShown(file);
    } else {
      removed.current = null;
      if (!leavingRef.current) setShown(null);
    }
  }, [file]);
  st.current.target = clamp01(progress);
  st.current.crawl = !!shown && !leaving && !error && progress < 1;
  React.useEffect(() => () => window.clearTimeout(leaveTimer.current), []);

  /* Builds the preview levels when the picture changes. Keyed by its address, so a page that makes a new `file` object on
     every progress tick never rebuilds them. The old levels stay until the new ones are ready, so a swap never blinks. */
  const src = shown?.src ?? "";
  /* the zone's size, settled: the levels are drawn for it, and drawn again when it changes (a compact row grows) */
  const [dims, setDims] = React.useState("");
  const sized = dims !== "0x0";
  React.useEffect(() => {
    const zone = zoneRef.current;
    const s = st.current;
    setUnreadable(false);
    if (!src || !zone) {
      s.levels = [];
      s.src = "";
      return;
    }
    /* in a closed panel there is nothing to draw on yet; it builds when the zone has a size */
    if (!sized) {
      s.src = src;
      return;
    }
    s.src = src;
    let cancelled = false;
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    img
      .decode()
      .then(() => (cancelled ? null : buildLevels(img, Math.round(zone.clientWidth), Math.round(zone.clientHeight), fit, () => cancelled)))
      .then((levels) => {
        if (cancelled || !levels) return;
        s.levels = levels;
        loopRef.current?.wake();
      })
      .catch(() => {
        if (cancelled) return;
        s.levels = [];
        setUnreadable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [src, sized, dims, fit, loopRef]);

  React.useEffect(() => {
    const zone = zoneRef.current;
    const cv = cvRef.current;
    const ctx = cv?.getContext("2d");
    if (!zone || !cv || !ctx) return;
    let last = performance.now();
    let colors = { ink: [230, 119, 38] as RGB, dot: [96, 96, 100] as RGB, track: [246, 232, 219] as RGB };
    let colorsAt = -1e9;
    /* measured when it changes, never per frame: a frame must not force a layout */
    const box = { W: 0, H: 0, bar: 0, rtl: false };
    let settle = 0;
    const measure = () => {
      box.W = zone.clientWidth;
      box.H = zone.clientHeight;
      box.bar = barRef.current?.clientWidth ?? 0;
      box.rtl = getComputedStyle(zone).direction === "rtl";
      const now = `${Math.round(box.W)}x${Math.round(box.H)}`;
      window.clearTimeout(settle);
      settle = window.setTimeout(() => setDims(now), now === "0x0" ? 0 : 120);
    };
    measure();
    const frame = (now: number): boolean => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = st.current;
      /* Bastah's own colours, read again now and then so a change of colours lands */
      if (now - colorsAt > 1000) {
        colorsAt = now;
        const cs = getComputedStyle(zone);
        colors = { ink: varColor(cs, "--primary", "rgb(109 51 214)"), dot: varColor(cs, "--muted", "gray"), track: varColor(cs, "--soft", "gainsboro") };
      }
      const { W, H } = box;
      if (!W || !H) return false;
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
      }
      s.spot.a += (s.spot.ta - s.spot.a) * Math.min(1, dt * 10);

      /* the preview follows progress closely; on remove it scans back down and fades */
      const ready = s.levels.length === LEVELS.length;
      if (s.out) {
        const k = clamp01((now - s.out) / 520);
        s.q *= 1 - k * 0.2;
        s.fade = 1 - clamp01((now - s.out - 380) / 260);
      } else if (ready) {
        s.q += (s.target - s.q) * Math.min(1, dt * (reduced ? 60 : 12));
        s.reveal = reduced ? 1 : Math.min(1, s.reveal + dt / 0.35);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const showPhoto = ready && s.src;
      if (!showPhoto || s.reveal < 1 || s.fade < 1) {
        /* the empty zone keeps the page's own look (no grid); only a file dragged over it lights a dithered spotlight */
        if (s.spot.a > 0.01) {
          const C = 4;
          ctx.fillStyle = css(colors.ink);
          for (let cy = 0; cy < H / C; cy++)
            for (let cx = 0; cx < W / C; cx++) {
              const glow = s.spot.a * clamp01(1 - Math.hypot(cx * C + C / 2 - s.spot.x, cy * C + C / 2 - s.spot.y) / 120) ** 1.6 * 0.85;
              if (glow > bayer(cx, cy)) ctx.fillRect(cx * C + 0.6, cy * C + 0.6, C - 1.2, C - 1.2);
            }
        }
      }
      if (showPhoto) {
        ctx.save();
        ctx.globalAlpha = s.fade;
        if (s.reveal < 1) {
          const ox = s.revealAt.x < 0 ? W / 2 : s.revealAt.x;
          const oy = s.revealAt.y < 0 ? H / 2 : s.revealAt.y;
          ctx.beginPath();
          ctx.arc(ox, oy, Math.hypot(W, H) * (1 - (1 - s.reveal) ** 3), 0, Math.PI * 2);
          ctx.clip();
        }
        drawScan(ctx, s.levels, s.q, W, H, s.crawl);
        ctx.restore();
      }

      /* the bar: an ordered dither fill whose head dissolves into the track */
      const bar = barRef.current;
      const bctx = bar?.getContext("2d");
      if (bar && bctx) {
        const BW = box.bar;
        const BH = 6;
        if (bar.width !== Math.round(BW * dpr)) {
          bar.width = Math.round(BW * dpr);
          bar.height = Math.round(BH * dpr);
        }
        bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bctx.clearRect(0, 0, BW, BH);
        const C = 2;
        /* filled from the start of the line: the right in Arabic */
        const rtl = box.rtl;
        const head = s.target * BW;
        const crawl = reduced || !s.crawl ? 0 : Math.floor((now / 1000) * 16);
        const done = s.target >= 1;
        for (let cy = 0; cy < BH / C; cy++)
          for (let cx = 0; cx < BW / C; cx++) {
            const on = done || (head - cx * C) / 30 + 0.15 > bayer(cx - crawl, cy);
            bctx.fillStyle = css(on ? colors.ink : colors.track);
            bctx.fillRect(rtl ? BW - (cx + 1) * C : cx * C, cy * C, C, C);
          }
      }
      return s.out > 0 || Math.abs(s.spot.a - s.spot.ta) > 0.01 || (s.crawl && !reduced) || (ready && (s.reveal < 1 || Math.abs(s.target - s.q) > 0.001));
    };
    const loop = createFrameLoop(zone, frame);
    loopRef.current = loop;
    const ro = new ResizeObserver(() => {
      measure();
      loop.wake();
    });
    ro.observe(zone);
    if (barRef.current) ro.observe(barRef.current);
    return () => {
      window.clearTimeout(settle);
      ro.disconnect();
      loop.stop();
    };
  }, [reduced, loopRef]);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = zoneRef.current?.getBoundingClientRect();
    return r ? { x: e.clientX - r.left, y: e.clientY - r.top } : { x: 0, y: 0 };
  };
  const empty = !shown;
  const failed = !!shown && !!error && !leaving;
  const done = !!shown && progress >= 1 && !leaving && !failed;
  const busy = !!shown && !leaving;
  /* a new picture can be dropped on the empty zone, or on a finished one to change it */
  const open = (empty || done) && !disabled && !!onFiles;
  const name = shown?.name || w.yours;

  /* only what the zone takes reaches `onFiles`; the rest is named here and handed to `onReject` */
  const take = (all: File[]) => {
    const wrongType = all.filter((f) => !accepts(f, accept));
    const tooBig = all.filter((f) => accepts(f, accept) && maxSize != null && f.size > maxSize);
    const good = all.filter((f) => !wrongType.includes(f) && !tooBig.includes(f));
    if (wrongType.length || tooBig.length) onReject?.([...wrongType, ...tooBig]);
    if (good.length) {
      setRefused("");
      onFiles?.(good);
    } else if (tooBig.length) setRefused(w.tooBig(mb(maxSize ?? 0)));
    else if (wrongType.length) setRefused(w.notPicture);
  };
  const leave = () => {
    /* one removal per file, however fast the clicks come */
    if (leavingRef.current || !shown || removed.current?.src === shown.src) return;
    removed.current = shown;
    leavingRef.current = true;
    const end = () => {
      st.current.out = 0;
      st.current.q = 0;
      st.current.fade = 1;
      setLeaving(false);
      setShown(null);
      /* a page that keeps the file gets it back, once it has had time to let it go */
      const kept = fileRef.current;
      if (kept)
        leaveTimer.current = window.setTimeout(() => {
          if (fileRef.current?.src !== kept.src) return;
          removed.current = null;
          setShown(fileRef.current);
        }, 2000);
    };
    if (!reduced) {
      st.current.out = performance.now();
      setLeaving(true);
      leaveTimer.current = window.setTimeout(end, 660);
    }
    /* at once: cancelling must stop the work now, not when the picture has faded */
    removeRef.current?.();
    if (reduced) {
      leavingRef.current = false;
      const kept = fileRef.current;
      leaveTimer.current = window.setTimeout(() => {
        if (kept && fileRef.current?.src === kept.src) removed.current = null;
      }, 2000);
    }
  };
  const status = failed ? error : done ? w.added(name) : busy ? w.adding(name) : refused;

  return (
    <div
      data-slot="dither-upload"
      data-state={empty ? "empty" : failed ? "error" : done ? "done" : "uploading"}
      className={`w-full ${bare ? "" : "rounded-2xl border border-fg/10 bg-card p-3 shadow-sm"} ${className ?? ""}`}
      {...props}
    >
      <div
        ref={zoneRef}
        data-dither-zone=""
        onDragOver={(e) => {
          /* always ours, busy or not: a drop nobody takes makes the browser open the file instead */
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = open ? "copy" : "none";
          if (!open) return;
          const p = local(e);
          st.current.spot = { ...st.current.spot, x: p.x, y: p.y, ta: 1 };
          setOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          st.current.spot.ta = 0;
          setOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          st.current.spot.ta = 0;
          setOver(false);
          if (!open) return;
          st.current.revealAt = local(e);
          const files = Array.from(e.dataTransfer?.files ?? []);
          if (files.length) take(files);
        }}
        className={`relative w-full overflow-hidden rounded-xl has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-primary/40 ${compact ? "bg-primary/5" : "bg-soft/50"} ${empty ? (compact ? "min-h-[72px]" : `${zoneClassName ?? "aspect-[16/10]"} min-h-[176px]`) : fullClassName}`}
      >
        <canvas ref={cvRef} aria-hidden className="absolute inset-0 h-full w-full" />
        {empty ? (
          <button
            type="button"
            id={buttonId}
            aria-describedby={describedBy}
            aria-label={typeof label === "string" ? label : w.pick}
            disabled={disabled || !onFiles}
            onClick={() => inputRef.current?.click()}
            className="absolute inset-0 z-10 cursor-pointer outline-none disabled:cursor-not-allowed"
          />
        ) : null}
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
          <rect
            x="0.75"
            y="0.75"
            rx="11"
            className={`h-[calc(100%-1.5px)] w-[calc(100%-1.5px)] fill-none transition-[stroke,stroke-width] duration-200 ${
              over ? "stroke-primary stroke-[1.5] motion-safe:animate-[dither-upload-march_0.6s_linear_infinite]" : busy ? "stroke-fg/10 stroke-1" : compact ? "stroke-primary/50 stroke-2" : "stroke-fg/30 stroke-[1.5]"
            }`}
            style={{ strokeDasharray: busy && !over ? "none" : "6 6" }}
          />
        </svg>
        {compact ? (
          /* in the row's flow while empty (the row grows with it), so a long hint or refusal wraps and is read whole
             (the logo's «PNG أو JPG …، حتى 10 ميغابايت» was cut at the size limit); over a picture it stays on top */
          <div
            aria-hidden={busy || undefined}
            className={`pointer-events-none ${empty ? "relative min-h-[72px] py-2.5" : "absolute inset-0"} flex items-center gap-3 px-4 text-start transition-[opacity,filter,transform] duration-300 ${EASE} ${busy ? "scale-[0.96] opacity-0 blur-[4px] duration-200" : ""}`}
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-onink shadow-sm">{upArrow(20)}</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-primary">{over ? w.dropNow : label ?? w.drop}</span>
              {refused ? <span className="block text-xs leading-snug text-rose-600">{refused}</span> : hint ? <span className="block text-xs leading-snug text-muted">{hint}</span> : null}
            </span>
          </div>
        ) : (
          <div
            aria-hidden={busy || undefined}
            className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center transition-[opacity,filter,transform] duration-300 ${EASE} ${busy ? "scale-[0.96] opacity-0 blur-[4px] duration-200" : ""}`}
          >
            {/* an empty box is never shorter than its icon and words with room around them (min-h-[176px] on the box: the
                onboarding logo's 128 px box had the icon touching the dashed line, owner 18 Dec 2026) */}
            <span className="mb-3.5 grid h-12 w-12 place-items-center rounded-xl bg-ink text-onink shadow-sm">{upArrow(22)}</span>
            <span className="rounded-md bg-soft/80 px-1.5 text-[15px] font-semibold tracking-tight text-fg">{over ? w.dropNow : label ?? w.drop}</span>
            <span className={`mt-1.5 rounded-md bg-soft/80 px-1.5 text-[13px] ${refused ? "text-rose-600" : "text-muted"}`}>{refused || hintText}</span>
          </div>
        )}
        {busy && unreadable ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="rounded-xl bg-card px-3 py-2 text-[13px] font-medium text-muted shadow-sm">{w.noPreview}</span>
          </div>
        ) : null}
        {/* Everything else sits inside the same rectangle, so the field never grows or shrinks: Change and the X at the top
            corner, how it went at the bottom corner, and the dithered bar along the bottom edge while it arrives */}
        {busy && ((done && onFiles && !disabled) || onRemove) ? (
          <div className="absolute end-1.5 top-1.5 z-20 flex items-center gap-1">
            {done && onFiles && !disabled ? (
              <button
                type="button"
                onClick={() => {
                  st.current.revealAt = { x: -1, y: -1 };
                  inputRef.current?.click();
                }}
                className="rounded-lg bg-card/90 px-2 py-1 text-xs font-semibold text-primary shadow-sm outline-none backdrop-blur transition hover:bg-card focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                {w.change}
              </button>
            ) : null}
            {onRemove ? (
              <button
                type="button"
                aria-label={done || failed ? w.remove(name) : w.cancel(name)}
                title={done || failed ? w.remove(name) : w.cancel(name)}
                onClick={leave}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-card/90 text-muted shadow-sm outline-none backdrop-blur transition-[background-color,transform,color] hover:bg-card hover:text-rose-600 focus-visible:ring-2 focus-visible:ring-primary/40 active:scale-[0.94]"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
                </svg>
              </button>
            ) : null}
          </div>
        ) : null}
        {failed ? (
          <span className="absolute bottom-1.5 start-1.5 z-20 flex max-w-[calc(100%-0.75rem)] items-center gap-2 rounded-lg bg-card/95 px-2 py-1 text-xs shadow-sm">
            <span className="min-w-0 truncate text-rose-600">{error}</span>
            {onRetry ? (
              <button type="button" onClick={onRetry} className="shrink-0 rounded font-semibold text-fg underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                {w.retry}
              </button>
            ) : null}
          </span>
        ) : done && !compact ? (
          <span className="pointer-events-none absolute bottom-1.5 start-1.5 z-20 inline-flex items-center gap-1 rounded-lg bg-card/90 px-2 py-1 text-[11px] font-semibold tabular-nums text-primary shadow-sm backdrop-blur motion-safe:animate-[dither-upload-rise_320ms_cubic-bezier(0.23,1,0.32,1)_100ms_both]">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m5 12.5 4.5 4.5L19 7.5" pathLength={1} strokeDasharray="1" className="motion-safe:animate-[dither-upload-draw_340ms_cubic-bezier(0.23,1,0.32,1)_160ms_both]" />
            </svg>
            {w.ready}
            {shown?.size ? <span dir="ltr">· {mb(shown.size)}</span> : null}
            {shown?.dimensions ? <span dir="ltr">· {shown.dimensions}</span> : null}
          </span>
        ) : null}
        <div
          role="progressbar"
          aria-label={w.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(clamp01(progress) * 100)}
          aria-hidden={!busy || done || failed || undefined}
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 transition-opacity duration-300 ${busy && !done && !failed ? "opacity-100" : "opacity-0"}`}
        >
          <canvas ref={barRef} aria-hidden className="block h-1.5 w-full" />
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) {
            st.current.revealAt = { x: -1, y: -1 };
            take(files);
          }
          e.target.value = "";
        }}
      />
      {/* said once per change, not on every step */}
      <span role="status" className="sr-only">
        {status}
      </span>
      <style>{`@keyframes dither-upload-march{to{stroke-dashoffset:-12}}@keyframes dither-upload-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}@keyframes dither-upload-rise{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}`}</style>
    </div>
  );
}

/* ---------------- one picture field ---------------- */

/* The scan takes at least this long, so even a picture read in a moment is seen arriving */
const MIN_SCAN_MS = 1100;
/* the finished picture and its tick, held a moment before the page moves on (to the cropper, say) */
const HOLD_MS = 420;

/** Bytes in picture data ("data:image/...;base64,..."), 0 for an address */
export function dataUrlSize(url: string): number {
  const i = url.startsWith("data:") ? url.indexOf(",") : -1;
  return i < 0 ? 0 : Math.floor(((url.length - i - 1) * 3) / 4);
}

/**
 * Shows a chosen file arriving while `work` prepares it. `work` gives back what to do once it has arrived (a function), or
 * nothing when the file was turned away (the page says why): then the zone empties at once. Cancel (the X) stops waiting:
 * what `work` gives back is then dropped.
 */
export function useDitherRun() {
  const [file, setFile] = React.useState<DitherUploadFile | null>(null);
  const [progress, setProgress] = React.useState(0);
  const job = React.useRef(0);
  const urlRef = React.useRef("");
  const clear = React.useCallback(() => {
    job.current++;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = "";
    setFile(null);
    setProgress(0);
  }, []);
  React.useEffect(() => () => {
    job.current++;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);
  const run = React.useCallback(async (f: File, work: () => Promise<(() => void) | void | undefined>) => {
    const id = ++job.current;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const src = URL.createObjectURL(f);
    urlRef.current = src;
    setFile({ name: f.name, size: f.size, src });
    setProgress(0);
    const quiet = readReduced();
    const min = quiet ? 0 : MIN_SCAN_MS;
    const start = performance.now();
    let finished = false;
    let shownAt = 0;
    /* time drives the scan, held under the end until the work is done; steps of 4% so the page re-renders ~25 times */
    const tick = () => {
      if (job.current !== id) return;
      const t = min ? Math.min(1, (performance.now() - start) / min) : 1;
      const p = finished ? t : Math.min(0.9, t * 0.9);
      if (p - shownAt >= 0.04 || (p >= 1 && shownAt < 1)) {
        shownAt = p;
        setProgress(p);
      }
      if (!(finished && t >= 1)) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    let apply: (() => void) | void | undefined;
    try {
      apply = await work();
    } catch {
      apply = undefined;
    }
    finished = true;
    if (job.current !== id) return;
    if (!apply) {
      clear();
      return;
    }
    while (job.current === id && performance.now() - start < min) await new Promise((r) => requestAnimationFrame(r));
    if (job.current !== id) return;
    setProgress(1);
    if (!quiet) await new Promise((r) => window.setTimeout(r, HOLD_MS));
    if (job.current !== id) return;
    clear();
    apply();
  }, [clear]);
  return { file, progress, run, clear };
}

export type DitherPictureProps = Omit<DitherUploadProps, "file" | "progress" | "onFiles" | "onRemove"> & {
  /** The picture there is now ("" for none) */
  value?: string;
  /** What to call it in the line under the picture (the file's name is used while one is added) */
  name?: string;
  /** Prepares a chosen file; gives back what to do once it has arrived, or nothing when it was turned away */
  onFile: (file: File) => Promise<(() => void) | void | undefined>;
  /** Removes the picture there is now; without it there is no X once it is there */
  onRemove?: () => void;
  /** Hears true when a chosen file starts arriving and false once it is in place, turned away or cancelled (a form
      that must not save meanwhile) */
  onBusy?: (busy: boolean) => void;
  /** false: the picture is not scanned here. What `onFile` gives back runs as soon as the file is read, because the next
      step (the cropper, with <DitherScan> in its frame) plays the scan where the picture stays. */
  scanHere?: boolean;
};

/** One picture field: empty, a file arriving, or the picture there is now (with Change and, when it may go, the X) */
export function DitherPicture({ value, name, onFile, onRemove, onBusy, scanHere = true, disabled, ...rest }: DitherPictureProps) {
  const r = useDitherRun();
  /* a file being read for the next step (scanHere false): nothing else is taken meanwhile */
  const [reading, setReading] = React.useState(false);
  const readFor = async (f: File) => {
    setReading(true);
    try {
      const put = await onFile(f);
      put?.();
    } finally {
      setReading(false);
    }
  };
  const busy = !!r.file;
  const busyRef = React.useRef(onBusy);
  busyRef.current = onBusy;
  const said = React.useRef(false);
  /* said on each change only (not "not busy" on first show); the picture is applied before "false" is heard */
  React.useEffect(() => {
    if (busy === said.current) return;
    said.current = busy;
    busyRef.current?.(busy);
  }, [busy]);
  React.useEffect(() => () => {
    if (said.current) busyRef.current?.(false);
  }, []);
  const current = value ? { name: name ?? "", size: dataUrlSize(value), src: value } : null;
  return (
    <DitherUpload
      {...rest}
      file={r.file ?? current}
      progress={r.file ? r.progress : 1}
      disabled={disabled || reading}
      onFiles={([f]) => f && void (scanHere ? r.run(f, () => onFile(f)) : readFor(f))}
      onRemove={r.file ? r.clear : onRemove}
    />
  );
}
