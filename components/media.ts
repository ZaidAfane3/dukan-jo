/* A signed-in store's pictures go to Bastah's server as files (POST /api/media, server/media.ts) and its saved data keeps
   only their addresses ("/media/<id>"), so the browser's storage and the store's saved data stay small however many
   photos it has. Signed out, or in the platform tour, nothing is sent: pictures stay picture data in this browser, as
   before.

   - uploadImage: shrinks a picture in the browser first (see planShrink), then sends it and gives its address.
   - keepNewPicture, sendNewPicture: for a picture a page has just made (a cut from the cropper), once each.
   - sendBackground: for the page background, whose file waits in this browser while it is cut (storefront/mediaStore.ts). */

import { onAccountChange } from "./accountChange";
import { sendChange } from "./sendChange";
import { checkImage, type FileKind, type UploadProblem } from "./safe";
import { MEDIA_SIDE, mediaRule, type MediaKind, type PictureLimit } from "./mediaRules";
import { onServer } from "./merchantApi";
import { accountHeader, lostSession, tellNote } from "./session";
import { decode } from "./designer/image";
import { staffStorePage } from "./staffStore";

/** Whether this page's pictures go to Bastah's server: a signed-in store outside the tour, or staff working on Bastah's
    own designs (the starter template, a theme made in Diwan), whose pictures are the platform's, never the store's this
    browser may also be signed in to (app/api/diwan/media) */
export const canSendPictures = () => staffStorePage() || onServer();

/* ---------------- how much to shrink (no page needed: tested on its own) ---------------- */

/** A picture's size once its longer side is at most `side` (never made bigger) */
export function fitSide(w: number, h: number, side: number): { w: number; h: number } {
  const scale = Math.min(1, side / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/* A PNG with see-through parts is kept a PNG up to this size (a logo, an icon): WebP would gain little and some
   tools merchants use don't open WebP */
export const SMALL_PNG = 400_000;
/* A picture a page already shrank (picture data from our own pickers) is sent as it is up to this size */
export const SMALL_PICTURE = 150_000;
export const WEBP_QUALITY = 0.82;

export type ShrinkPlan = { mode: "keep" } | { mode: "draw"; w: number; h: number; type: "image/webp" | "image/png"; quality?: number };

/** What to do with a picture before it is sent. `redraw`: a file chosen on the device, which is always drawn again (to
    drop its hidden data such as GPS and EXIF, and turn it the right way up); picture data made by Bastah's own pages
    was already drawn, so it is kept when it is already small. Moving pictures and videos are never redrawn (they
    would stop moving). Everything else becomes a WebP at most `side` pixels long, except a small see-through PNG. */
export function planShrink(p: { kind: FileKind | "svg"; animated: boolean; w: number; h: number; bytes: number; alpha: boolean; redraw: boolean }, side: number): ShrinkPlan {
  if (p.kind === "mp4" || p.kind === "webm" || p.kind === "gif" || p.animated) return { mode: "keep" };
  const fit = fitSide(p.w, p.h, side);
  const smaller = fit.w < p.w || fit.h < p.h;
  if (!p.redraw && !smaller && p.kind !== "svg") {
    if (p.kind === "webp") return { mode: "keep" };
    if (p.kind === "png" && p.alpha && p.bytes <= SMALL_PNG) return { mode: "keep" };
    if (p.bytes <= SMALL_PICTURE) return { mode: "keep" };
  }
  if ((p.kind === "png" || p.kind === "svg") && p.alpha && p.bytes <= SMALL_PNG) return { mode: "draw", ...fit, type: "image/png" };
  return { mode: "draw", ...fit, type: "image/webp", quality: WEBP_QUALITY };
}

/* ---------------- drawing and sending ---------------- */

export type MediaProblem = UploadProblem | "full" | "day" | "refused" | "offline";
export type Uploaded = { url: string } | { problem: MediaProblem };

/** Picture data as a file, or null when it is not picture data */
export function dataUrlBlob(url: string): Blob | null {
  const m = /^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(url);
  if (!m) return null;
  try {
    const bin = atob(m[2]);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return new Blob([out], { type: m[1] });
  } catch {
    return null;
  }
}

/* Whether a drawn picture has see-through parts. Read from a small copy, which is enough: a see-through edge still lowers
   the copy's alpha where it is. */
function hasAlpha(c: HTMLCanvasElement): boolean {
  const s = document.createElement("canvas");
  const fit = fitSide(c.width, c.height, 128);
  s.width = fit.w;
  s.height = fit.h;
  const ctx = s.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(c, 0, 0, s.width, s.height);
  const d = ctx.getImageData(0, 0, s.width, s.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}

const toBlob = (c: HTMLCanvasElement, type: string, quality?: number) => new Promise<Blob | null>((resolve) => c.toBlob(resolve, type, quality));

/* Some browsers can't write WebP and quietly give a PNG instead: then a JPEG (on white) is made, or a PNG to keep
   see-through parts */
async function encode(c: HTMLCanvasElement, type: "image/webp" | "image/png", quality: number | undefined, alpha: boolean): Promise<Blob | null> {
  const b = await toBlob(c, type, quality);
  if (b && b.type === type) return b;
  if (alpha) return toBlob(c, "image/png");
  const w = document.createElement("canvas");
  w.width = c.width;
  w.height = c.height;
  const ctx = w.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w.width, w.height);
  ctx.drawImage(c, 0, 0);
  return toBlob(w, "image/jpeg", 0.85);
}

/** Sends a file as it is. "offline" means it may work later (no connection, the server busy or restarting). */
async function send(file: Blob, kind: MediaKind, quiet = false): Promise<Uploaded> {
  const staff = staffStorePage();
  /* (a video on a slow connection takes minutes) */
  const r = await sendChange(`${staff ? "/api/diwan/media" : "/api/media"}?kind=${kind}`, "POST", file, { wait: 10 * 60_000, headers: { "Content-Type": file.type || "application/octet-stream", ...(staff ? {} : accountHeader()) } });
  if (!r.status) return { problem: "offline" };
  const reply = r.data as { result?: string; url?: string } | null;
  if (r.ok && typeof reply?.url === "string") return { url: reply.url };
  /* the staff session ended: the merchant's tab messages below are not about it, and Save says it was not kept */
  if (staff && (r.status === 401 || r.status === 403)) return { problem: "refused" };
  /* signed out, or the browser's session is now another account's: the tab stops saving and leaves (session.ts) */
  if (r.status === 401 || (r.status === 409 && reply?.result === "other-account")) {
    lostSession();
    return { problem: "refused" };
  }
  if (r.status === 403 && reply?.result === "plan") {
    tellNote("plan-video");
    return { problem: "refused" };
  }
  /* what a store may send in one day is used up: its space is not full, tomorrow it can go on */
  if (r.status === 409 && reply?.result === "day") {
    if (!quiet) tellNote("media-day");
    return { problem: "day" };
  }
  if (r.status === 409) {
    if (!quiet) tellNote("media-full");
    return { problem: "full" };
  }
  if (r.status === 413) return { problem: "size" };
  if (r.status === 400) return { problem: "type" };
  if (r.status === 401 || r.status === 403 || r.status === 423) return { problem: "refused" };
  return { problem: "offline" };
}

/** Shrinks a picture (see planShrink) and keeps it on Bastah's server; gives its address. `input`: a file chosen on the
    device, or picture data a page made. A video (page background only) or a moving GIF is sent as it is. Only where
    pictures are sent (canSendPictures): otherwise { problem: "refused" } and nothing is sent. `quiet`: a limit reached is
    not said here, the caller says it. */
export async function uploadImage(input: Blob | string, kind: MediaKind, o: { redraw?: boolean; quiet?: boolean } = {}): Promise<Uploaded> {
  if (!canSendPictures()) return { problem: "refused" };
  const blob = typeof input === "string" ? dataUrlBlob(input) : input;
  if (!blob) return { problem: "broken" };
  /* a file from the device: drawn again; picture data made by Bastah's pages: already drawn */
  const redraw = o.redraw ?? typeof input !== "string";
  /* an SVG only from a file he chose: it is drawn into pixels here and never sent as SVG. A still photo he chose is
     taken whatever its size, as it is shrunk here before it is sent (ImageRule.shrink) */
  const rule = { ...mediaRule(kind), svg: redraw, shrink: redraw };
  const check = await checkImage(blob, rule);
  if ("problem" in check) return check;
  if (check.kind === "mp4" || check.kind === "webm" || check.animated) return send(blob, kind, o.quiet);
  const side = MEDIA_SIDE[kind];
  const img = await decode(blob, check.kind === "svg");
  if (!img) return { problem: "broken" };
  const w0 = img.naturalWidth || side;
  const h0 = img.naturalHeight || side;
  const fit = fitSide(w0, h0, side);
  const c = document.createElement("canvas");
  c.width = fit.w;
  c.height = fit.h;
  const ctx = c.getContext("2d");
  if (!ctx) return { problem: "broken" };
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, fit.w, fit.h);
  const alpha = check.kind !== "jpeg" && hasAlpha(c);
  const plan = planShrink({ kind: check.kind, animated: check.animated, w: w0, h: h0, bytes: blob.size, alpha, redraw }, side);
  if (plan.mode === "keep") return send(blob, kind, o.quiet);
  const out = await encode(c, plan.type, plan.quality, alpha);
  return out ? send(out, kind, o.quiet) : { problem: "broken" };
}

/* What was already sent in this tab, by a fingerprint of the picture: the same one met again (the page still has it, and
   saves it again) is not sent again. One that could not go is forgotten, so the next save tries again. */
const sent = new Map<string, Promise<Uploaded>>();
/* another account keeps its own file of the same picture: the address of the one before's would go with that store */
onAccountChange(() => sent.clear());

function once(picture: string, make: () => Promise<Uploaded>): Promise<Uploaded> {
  /* a store's own file of a picture is never given to a platform design, or the other way round */
  const key = staffStorePage() ? `staff:${picture}` : picture;
  const had = sent.get(key);
  if (had) return had;
  const p = make().catch((): Uploaded => ({ problem: "offline" }));
  sent.set(key, p);
  void p.then((r) => "problem" in r && sent.get(key) === p && sent.delete(key));
  return p;
}

/** These files are gone from the server: the same picture chosen again is sent again */
export async function forgetSent(ids: string[]) {
  for (const [k, p] of [...sent]) {
    const r = await p;
    if ("url" in r && ids.some((id) => r.url.includes(id)) && sent.get(k) === p) sent.delete(k);
  }
}

async function fingerprint(bytes: BufferSource): Promise<string | null> {
  try {
    const d = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    /* no crypto.subtle (a page not served over https) */
    return null;
  }
}

/** A picture he just put in a form (picture data): its address, or itself when it could not be sent now (signed out, in the
    tour, no connection: his next save sends it), but the store's room for pictures or the day's limit being used up is
    told, for the form to say: it is then never kept inside the saved data. */
export async function keepNewPicture(url: string, kind: MediaKind): Promise<{ url: string } | { problem: PictureLimit }> {
  const r = await sendNewPicture(url, kind);
  if ("problem" in r) return r.problem === "full" || r.problem === "day" ? { problem: r.problem } : { url };
  return r;
}

/** The same where only an address can be kept (a change: store/backend.ts): whatever stopped it is told. Anything that is
    not picture data is given back as it is. */
export async function sendNewPicture(url: string, kind: MediaKind): Promise<Uploaded> {
  if (!url.startsWith("data:image/") || !canSendPictures()) return { url };
  return once((await fingerprint(new TextEncoder().encode(url))) ?? url, () => uploadImage(url, kind, { redraw: false, quiet: true }));
}

/** Why a page background kept in this browser could not be sent now; "gone": it never can be (its file is not here any
    more, or the server refused it) */
export type BackgroundWait = PictureLimit | "later" | "gone";

/** The page background whose file is in this browser under `id`, sent: its address, or why not */
export async function sendBackground(id: string): Promise<{ url: string } | { waits: BackgroundWait }> {
  const { getMedia, mediaGone } = await import("./storefront/mediaStore");
  const file = await getMedia(id);
  if (!file) return { waits: (await mediaGone(id)) ? "gone" : "later" };
  /* its name stays while it is cut again (designer/pageBackground.tsx): its bytes tell the cuts apart */
  const print = (await fingerprint(await file.arrayBuffer())) ?? `${file.size}:${Math.random()}`;
  const r = await once(`${id}:${print}`, () => uploadImage(file, "background", { redraw: false, quiet: true }));
  if ("url" in r) return r;
  if (r.problem === "day" || r.problem === "full") return { waits: r.problem };
  return { waits: r.problem === "size" || r.problem === "type" || r.problem === "broken" ? "gone" : "later" };
}
