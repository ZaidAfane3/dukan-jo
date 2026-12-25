/* Reading a picture the merchant chooses. It is checked from its bytes (components/safe.ts), redrawn and shrunk, and kept as a
   small data URL in this browser while he works on it (crops it). For a signed-in store it is then kept on Bastah's server
   as a file and the saved data keeps its address (components/media.ts); signed out or in the tour, it stays here.
   Redrawing turns a phone photo the right way up (its EXIF orientation), drops its hidden data (EXIF, GPS) and turns an SVG
   into a normal picture, so its scripts can never run. */

import { checkImage, imageRules, isMediaUrl, PICTURE_GIF_MAX, smallPictureNote, uploadProblemFor, type ImageRule, type UploadProblem } from "../safe";

/* A GIF (or an animated WebP) must be kept exactly as it is, or it stops moving, so it has its own size limit (10 MB, the
   same everywhere: PICTURE_GIF_MAX). Any still photo is shrunk instead, whatever its size (checkImage). */
const MAX_GIF = PICTURE_GIF_MAX;

export type Picked =
  | { url: string; /* the picture's own size, before it was shrunk (none for an SVG) */ w?: number; h?: number; /* a moving picture too big to keep moving, kept still */ still?: boolean }
  | { problem: UploadProblem };

/** Opens a checked picture. The browser turns it the right way up from its EXIF when it decodes it. */
export function decode(file: Blob, svg: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(svg ? new Blob([file], { type: "image/svg+xml" }) : file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
    void img.decode().catch(() => undefined).finally(() => setTimeout(() => URL.revokeObjectURL(url), 0));
  });
}

/** Whether a drawn picture has parts that are not solid (more than a few stray dots at its edges) */
function seeThrough(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const d = ctx.getImageData(0, 0, w, h).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 16) if (d[i] < 200) n++;
  return n > (d.length / 16) * 0.005;
}

/** The same question for a picture already read, asked on a small copy of it */
function hasClear(img: HTMLImageElement): boolean {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const ctx = c.getContext("2d");
  if (!ctx) return false;
  try {
    ctx.drawImage(img, 0, 0, 96, 96);
    return seeThrough(ctx, 96, 96);
  } catch {
    return false; /* a picture of another site can't be read */
  }
}

/** Draws a picture no bigger than max on its longer side. PNG (and WebP) keep transparency; a JPEG gets a white background. */
function redraw(img: HTMLImageElement, max: number, type: "image/png" | "image/jpeg" | "image/webp", quality?: number, clear = false): string | null {
  /* An SVG without a size of its own is drawn as a square */
  const w0 = img.naturalWidth || max;
  const h0 = img.naturalHeight || max;
  const scale = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w0 * scale));
  c.height = Math.max(1, Math.round(h0 * scale));
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  if (type === "image/jpeg" && !clear) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  /* a picture with see-through parts (a cut-out product) keeps them: as a JPEG it got a white box around it */
  if (clear && type === "image/jpeg") return seeThrough(ctx, c.width, c.height) ? c.toDataURL("image/webp", 0.86) : redraw(img, max, type, quality);
  const url = c.toDataURL(type, quality);
  return url.length > 30 ? url : null;
}

const asDataUrl = (file: Blob) =>
  new Promise<string | null>((resolve) => {
    const r = new FileReader();
    r.onerror = () => resolve(null);
    r.onload = () => resolve(String(r.result));
    r.readAsDataURL(file);
  });

/* files being read now, anywhere on the page */
let reading = 0;
/** True while a chosen picture is still being read: a Save now would go without it */
export const picturesReading = () => reading > 0;
/** Said when he saves meanwhile */
export const pictureWaitWords = {
  en: "A picture is still being added. Save again in a moment.",
  ar: "ما زالت الصورة قيد الإضافة. احفظ مرة أخرى بعد لحظة.",
};
/** Counts a file's reading (picturesReading) until it ends, also when it fails */
export async function whileReading<T>(work: () => Promise<T>): Promise<T> {
  reading++;
  try {
    return await work();
  } finally {
    reading--;
  }
}

/** Checks a picture and redraws it no bigger than max. An animated GIF or WebP that is small enough is kept as it is.
    A picture the browser can't draw is "broken", never thrown: the box that waits for it always gets an answer. */
export const pickPicture = (file: File | undefined, rule: ImageRule, max: number, type: "image/png" | "image/jpeg", quality?: number): Promise<Picked> =>
  whileReading(() => pick(file, rule, max, type, quality).catch((): Picked => ({ problem: "broken" })));

async function pick(file: File | undefined, rule: ImageRule, max: number, type: "image/png" | "image/jpeg", quality?: number): Promise<Picked> {
  const check = await checkImage(file, rule);
  if ("problem" in check) return check;
  /* checkImage says whether it keeps moving (a GIF, or a moving WebP within a GIF's limits) */
  if (check.animated) {
    const url = await asDataUrl(file!);
    return url ? { url: url.replace(/^data:[^;]*;/, `data:image/${check.kind};`), w: check.w, h: check.h } : { problem: "broken" };
  }
  const img = await decode(file!, check.kind === "svg");
  const url = img && redraw(img, max, type, quality, check.kind === "png" || check.kind === "webp" || check.kind === "svg");
  /* a moving WebP over the limit for moving pictures is drawn as its first frame: said (pickedNote), not done quietly */
  return url ? { url, w: check.w, h: check.h, ...(check.stilled ? { still: true } : {}) } : { problem: "broken" };
}

const pickedUrl = (p: Picked) => ("url" in p ? p.url : null);

/* ---------------- a picture kept in this browser ----------------
   A picture that can't go to Bastah's server (signed out, or the upload failed) is kept in this browser's storage, which holds
   only a few MB for everything: a moving picture there is kept moving only up to the old limit for moving pictures, and a
   bigger one is kept as its first frame, so the product or the design it is in can still be kept (a 10 MB GIF there was lost
   on reload). Once on the server, a moving picture keeps its own limit (MAX_GIF). */
const BROWSER_MOVING_MAX = 1_200_000;
/* the bytes of picture data (base64 holds 3 bytes in 4 letters) */
const dataBytes = (url: string) => Math.floor(((url.length - url.indexOf(",") - 1) * 3) / 4);
/** Whether picture data would be kept as its first frame in this browser (keptInBrowser) */
export const tooBigToKeepMoving = (url: string) => /^data:image\/(gif|webp);/i.test(url) && dataBytes(url) > BROWSER_MOVING_MAX;
/** A picture as this browser keeps it: picture data of a moving picture past BROWSER_MOVING_MAX becomes its first frame, no
    bigger than `max` (a JPEG for a photo; a WebP keeps transparency). Anything else, or a picture that can't be read, is as
    given. */
export async function keptInBrowser(url: string, o: { max?: number; type?: "image/jpeg" | "image/webp" } = {}): Promise<string> {
  if (!tooBigToKeepMoving(url)) return url;
  try {
    /* read from the data itself (not fetched: the page's rules may not let it fetch data) */
    const bin = atob(url.slice(url.indexOf(",") + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const img = await decode(new Blob([bytes]), false);
    const type = o.type ?? "image/jpeg";
    return (img && redraw(img, o.max ?? 1600, type, type === "image/jpeg" ? 0.78 : 0.82)) || url;
  } catch {
    return url;
  }
}

/** A logo or an icon: a small PNG, transparency kept. An SVG becomes a PNG. */
const readLogo = async (file: File, size = 256) => pickedUrl(await pickPicture(file, imageRules.logo, size, "image/png"));

/** A photo: shrunk to a screen-sized JPEG so several fit in the browser's storage. */
export const readPhoto = async (file: File, max = 1600) => pickedUrl(await pickPicture(file, imageRules.photo, max, "image/jpeg", 0.78));

/** What an upload box says under itself: why a file was refused (error), or that a taken picture is very small (warn) */
export type PicNote = { tone: "error" | "warn"; text: string } | null;

/** The note for a picked picture, in the words of the rule it was checked with (its real kinds and limits) */
export function pickedNote(p: Picked, rule: ImageRule, lang: "en" | "ar"): PicNote {
  if ("problem" in p) return { tone: "error", text: uploadProblemFor(p.problem, rule, lang) };
  if (p.still) {
    const mb = Number(((rule.movingMax ?? MAX_GIF) / 1_000_000).toFixed(1));
    return {
      tone: "warn",
      text: lang === "ar" ? `هذه الصورة المتحركة أكبر من ${mb} ميغابايت، فحُفظت صورة ثابتة. صغّرها لتبقى متحركة.` : `This moving picture is over ${mb} MB, so it was kept as a still picture. Make it smaller to keep it moving.`,
    };
  }
  const small = smallPictureNote(p.w, p.h, rule, lang);
  return small ? { tone: "warn", text: small } : null;
}

/** A picture for the store designer (every place uses the same rule, see PICTURE_KINDS in safe.ts): a JPEG photo by default,
    or a PNG to keep transparency. Gives the picture and what to say about it. */
export async function readPicture(file: File, lang: "en" | "ar", o: { max?: number; type?: "image/png" | "image/jpeg"; quality?: number; rule?: ImageRule } = {}): Promise<{ url: string | null; note: PicNote }> {
  const rule = o.rule ?? imageRules.picture;
  const type = o.type ?? "image/jpeg";
  const picked = await pickPicture(file, rule, o.max ?? 1600, type, o.quality ?? (type === "image/jpeg" ? 0.78 : undefined));
  return { url: pickedUrl(picked), note: pickedNote(picked, rule, lang) };
}

/** Turns a picture that is only shown through a temporary link into a small saved one. */
export async function toSavedLogo(url: string): Promise<string> {
  /* picture data, or a picture already kept on Bastah's server */
  if (url.startsWith("data:") || isMediaUrl(url)) return url;
  try {
    const blob = await (await fetch(url)).blob();
    return (await readLogo(new File([blob], "logo", { type: blob.type }), 256)) ?? "";
  } catch {
    return "";
  }
}

/* ============================== cropping ============================== */

/** Where a picture sits in a crop frame. x and y move it (in % of the frame); zoom 1 fills the frame exactly. */
export type Crop = { x: number; y: number; zoom: number; /* turned around its middle, in degrees (none: 0) */ r?: number };

/** The picture's place inside a frame of the given shape (width / height), in % of the frame. The same numbers draw the preview
    on the page and the cropped picture on a canvas, so what the merchant sees is what he gets. */
export function cropBox(iw: number, ih: number, ratio: number, c: Crop) {
  const a = iw / ih;
  /* the picture's size that just fills the frame, in frame widths and frame heights */
  const coverW = Math.max(1, a / ratio);
  const w = coverW * c.zoom * 100;
  const h = ((coverW / a) * ratio) * c.zoom * 100;
  const lim = (size: number) => Math.abs(size - 100) / 2;
  const x = Math.max(-lim(w), Math.min(lim(w), c.x));
  const y = Math.max(-lim(h), Math.min(lim(h), c.y));
  return { left: 50 - w / 2 + x, top: 50 - h / 2 + y, width: w, height: h, x, y };
}

/** The smallest zoom: the whole picture shows inside the frame (with empty, transparent room around it). */
export function fitZoom(iw: number, ih: number, ratio: number): number {
  const a = iw / ih;
  const coverW = Math.max(1, a / ratio);
  return 1 / Math.max(coverW, (coverW / a) * ratio);
}

/** Cuts a picture to a frame and returns the result, `out` pixels on its longer side. */
export async function cropPicture(src: string, ratio: number, c: Crop, out: number, type: "image/png" | "image/jpeg"): Promise<string | null> {
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const W = ratio >= 1 ? out : Math.round(out * ratio);
  const H = ratio >= 1 ? Math.round(out / ratio) : out;
  const b = cropBox(img.naturalWidth || 1, img.naturalHeight || 1, ratio, c);
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, W);
  cv.height = Math.max(1, H);
  const ctx = cv.getContext("2d");
  if (!ctx) return null;
  /* a picture kept with its see-through parts (redraw) keeps them when it is cut too */
  const clear = type === "image/jpeg" && !/^data:image\/jpe?g/i.test(src) && hasClear(img);
  if (type === "image/jpeg" && !clear) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, cv.width, cv.height);
  }
  ctx.imageSmoothingQuality = "high";
  /* turned around its own middle, the way the cropper shows it */
  const bw = (b.width / 100) * cv.width, bh = (b.height / 100) * cv.height;
  ctx.translate((b.left / 100) * cv.width + bw / 2, (b.top / 100) * cv.height + bh / 2);
  if (c.r) ctx.rotate((c.r * Math.PI) / 180);
  ctx.drawImage(img, -bw / 2, -bh / 2, bw, bh);
  const url = clear ? cv.toDataURL("image/webp", 0.88) : cv.toDataURL(type, type === "image/jpeg" ? 0.85 : undefined);
  return url.length > 30 ? url : null;
}
