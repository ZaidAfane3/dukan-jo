/* A signed-in store's pictures go to Bastah's server as files (POST /api/media, server/media.ts) and its saved data keeps
   only their addresses ("/media/<id>"), so the browser's storage and the store's saved data stay small however many
   photos it has. Signed out, or in the platform tour, nothing is sent: pictures stay picture data in this browser, as
   before.

   - uploadImage: shrinks a picture in the browser first (see planShrink), then sends it and gives its address.
   - keepPicture: for a picture a page has just made (a cut from the cropper): sent when the store is on the server,
     kept as it is otherwise or when it could not be sent (the save sends it later, see picturesOutOf).
   - picturesOutOf: used by serverSync.ts before a save, so picture data that is still inside a saved key (from any page,
     or saved before files existed) is sent on its own first and the key goes to the server small. */

import { onAccountChange } from "./accountChange";
import { sendChange } from "./sendChange";
import { checkImage, type FileKind, type UploadProblem } from "./safe";
import { isMovablePicture, MEDIA_SIDE, mediaRule, PICTURE_KEYS, picturesIn, swapInSaved, type MediaKind, type PictureLimit } from "./mediaRules";
import { onServer } from "./merchantApi";
import { accountHeader, lostSession, SAVE_REFUSED } from "./serverSync";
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
  /* signed out, or the browser's session is now another account's: the tab stops saving and leaves (serverSync.ts) */
  if (r.status === 401 || (r.status === 409 && reply?.result === "other-account")) {
    lostSession();
    return { problem: "refused" };
  }
  if (r.status === 403 && reply?.result === "plan") {
    window.dispatchEvent(new CustomEvent(SAVE_REFUSED, { detail: "plan-video" }));
    return { problem: "refused" };
  }
  /* what a store may send in one day is used up: its space is not full, tomorrow it can go on */
  if (r.status === 409 && reply?.result === "day") {
    if (!quiet) window.dispatchEvent(new CustomEvent(SAVE_REFUSED, { detail: "media-day" }));
    return { problem: "day" };
  }
  if (r.status === 409) {
    if (!quiet) window.dispatchEvent(new CustomEvent(SAVE_REFUSED, { detail: "media-full" }));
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

/** Picture data a page just made, kept on the server when the store is there: its address, or the picture data itself
    (signed out, in the tour, or when it could not be sent now; the next save sends it, see picturesOutOf). Anything that
    is not picture data is given back as it is. */
export async function keepPicture(url: string, kind: MediaKind): Promise<string> {
  if (!url.startsWith("data:image/") || !canSendPictures()) return url;
  return (await once(await fingerprint(url), async () => {
    const r = await uploadImage(url, kind, { redraw: false });
    return "url" in r ? r.url : null;
  })) ?? url;
}

/** A picture he just put in a form (picture data): its address, or itself as keepPicture gives it, but the store's room for
    pictures or the day's limit being used up is told, for the form to say: it is then never kept inside the saved data. */
export async function keepNewPicture(url: string, kind: MediaKind): Promise<{ url: string } | { problem: PictureLimit }> {
  const r = await sendNewPicture(url, kind);
  if ("problem" in r) return r.problem === "full" || r.problem === "day" ? { problem: r.problem } : { url };
  return r;
}

/** The same where only an address can be kept (a change: store/backend.ts): whatever stopped it is told */
export async function sendNewPicture(url: string, kind: MediaKind): Promise<Uploaded> {
  if (!url.startsWith("data:image/") || !canSendPictures()) return { url };
  const print = await fingerprint(url);
  const key = staffStorePage() ? `staff:${print}` : print;
  const had = await sent.get(key);
  if (had) return { url: had };
  const r = await uploadImage(url, kind, { redraw: false, quiet: true });
  if ("url" in r) sent.set(key, Promise.resolve(r.url));
  return r;
}

/* ---------------- before a save: picture data still inside the saved data ---------------- */

/* What was already sent in this tab: the same picture met again (the page still has it, and saves it again) is not
   sent again. Keyed by a fingerprint of the picture data. A failure is forgotten, so the next save tries again. */
const sent = new Map<string, Promise<string | null>>();
/* another account keeps its own file of the same picture: the address of the one before's would go with that store */
onAccountChange(() => sent.clear());

/** These files are gone from the server: the same picture chosen again is sent again */
export async function forgetSent(ids: string[]) {
  for (const [k, p] of [...sent]) {
    const url = await p;
    if (url && ids.some((id) => url.includes(id)) && sent.get(k) === p) sent.delete(k);
  }
}

async function fingerprint(text: string): Promise<string> {
  try {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    /* no crypto.subtle (a page not served over https): the text itself */
    return text;
  }
}

/* the same for a file: a background's name stays while it is cut again (designer/panels.tsx), its bytes tell the cuts apart */
async function fingerprintFile(b: Blob): Promise<string> {
  try {
    const d = await crypto.subtle.digest("SHA-256", await b.arrayBuffer());
    return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, "0")).join("");
  } catch {
    /* no crypto.subtle: never taken for another one */
    return `${b.size}:${Math.random()}`;
  }
}

function once(picture: string, make: () => Promise<string | null>): Promise<string | null> {
  /* a store's own file of a picture is never given to a platform design, or the other way round */
  const key = staffStorePage() ? `staff:${picture}` : picture;
  let p = sent.get(key);
  if (!p) {
    p = make().catch(() => null);
    sent.set(key, p);
    void p.then((url) => url || sent.delete(key));
  }
  return p;
}

/* The page background was kept in this browser's own file store (storefront/mediaStore.ts) before it went to the
   server: the design names it "bg-..." */
const OLD_BACKGROUND = /^bg-[a-z0-9]+$/i;
const HAS_OLD_BACKGROUND = /"media":"bg-[a-z0-9]+"/i;

/** Whether a saved key still holds pictures that belong on the server */
export const holdsPictures = (key: string, value: string) => !!PICTURE_KEYS[key] && (value.includes("data:image/") || HAS_OLD_BACKGROUND.test(value));

/** Why a background this browser has could not be sent now; "gone": it never can be (its file is not here any more, or the
    server refused it) */
export type BackgroundWait = "day" | "full" | "later" | "gone";

/** A saved key's value with the pictures still inside it sent as files and replaced by their addresses (the value as it
    was when there are none, or when none could be sent now). `waits` is told of a page background that could not be sent
    now, instead of him: the caller says what became of it (serverSync.ts keepLiveBackground) */
export async function picturesOutOf(key: string, value: string, waits?: (why: BackgroundWait) => void): Promise<string> {
  const kind = PICTURE_KEYS[key];
  if (!kind || !holdsPictures(key, value) || !canSendPictures()) return value;
  let stop: "" | PictureLimit | "refused" = "";
  /* a background whose file can't be sent, now or later: gone from this browser, or refused by the server */
  let lost = "";
  const next = await swapInSaved(value, async (text, field) => {
    let url: string | null = null;
    if (isMovablePicture(text)) {
      if (stop) return null;
      url = await once(await fingerprint(text), async () => {
        /* no room for it as a file: it stays inside, where it was, and is saved there. Nothing to say. */
        const r = await uploadImage(text, kind, { redraw: false, quiet: true });
        if ("problem" in r && (r.problem === "full" || r.problem === "day" || r.problem === "refused")) stop = r.problem;
        return "url" in r ? r.url : null;
      });
    } else if (field === "media" && OLD_BACKGROUND.test(text)) {
      const { getMedia, markMedia, mediaHere } = await import("./storefront/mediaStore");
      const blob = await getMedia(text);
      if (!blob) {
        /* never held here ("elsewhere"): the device he chose it on still sends it, so its name stays */
        if ((await mediaHere(text)) === "gone") lost = text;
        return null;
      }
      /* a picture before it met the limit: the background waits for the same reason, and that is told too */
      if (stop) {
        if (stop !== "refused") waits?.(stop);
        return null;
      }
      let why: BackgroundWait | null = "later";
      url = await once(`idb:${text}:${await fingerprintFile(blob)}`, async () => {
        /* named by saved data again (an Undo): the only copy until the server answers */
        await markMedia(text, false);
        const r = await uploadImage(blob, "background", { redraw: false, quiet: !!waits });
        if ("problem" in r) why = r.problem === "day" || r.problem === "full" ? r.problem : r.problem === "offline" ? "later" : null;
        if ("problem" in r && (r.problem === "size" || r.problem === "type" || r.problem === "broken")) lost = text;
        if ("url" in r || lost === text) await markMedia(text, true);
        return "url" in r ? r.url : null;
      });
      if (!url && why) waits?.(why);
    }
    return url;
  });
  const out = next ?? value;
  if (!lost || key !== "seen-storefront") return out;
  if (!waits) return withoutBackground(out, lost);
  waits("gone");
  return out;
}

/** Whether all a saved value still holds inside it is a background whose file is on another device: there is nothing
    this browser could send */
export async function onlyElsewhere(value: string): Promise<boolean> {
  if (picturesIn(value).length) return false;
  const { mediaHere } = await import("./storefront/mediaStore");
  const ids = Array.from(value.matchAll(/"media":"(bg-[a-z0-9]+)"/gi), (m) => m[1]);
  const places = await Promise.all(ids.map(mediaHere));
  return ids.length > 0 && places.every((p) => p === "elsewhere" || p === "unknown");
}

/* The store's design is never saved naming a background nobody can see: it goes without one, and he is told
   (SaveNotice.tsx) when it was showing */
function withoutBackground(value: string, lost: string): string {
  const d = JSON.parse(value) as { pageBackground?: { kind?: string; media?: string } };
  const bg = d.pageBackground;
  if (!bg || bg.media !== lost) return value;
  if (bg.kind !== "none") window.dispatchEvent(new CustomEvent(SAVE_REFUSED, { detail: "background-gone" }));
  return JSON.stringify({ ...d, pageBackground: { ...bg, kind: "none", media: "", name: "", size: 0, was: undefined } });
}
