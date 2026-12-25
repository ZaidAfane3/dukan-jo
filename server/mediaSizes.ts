import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Pool } from "pg";
import { MEDIA_WIDTHS } from "@/components/picture";
import { readMedia, type MediaFile } from "./media";

/* A stored picture made smaller for a phone: /media/<id>?w=320|640|1280 (app/media/[id]/route.ts, components/picture.ts).
   Merchants' photos are kept up to 1600 (products) or 2400 (designs) pixels wide, and a phone showing them in a card
   half its screen wide downloaded all of it. Each width is drawn once with sharp (it comes with Next) as a WebP, then
   kept on this server's disk and sent from there, and browsers and Cloudflare keep it like the file itself.

   Why it can't be used to wear the server out: only the three fixed widths exist (any other ?w= gets the file as it is),
   so a picture has at most three copies, each drawn once; at most two are drawn at the same time; and the route's limit
   per visitor still applies. Moving pictures (GIF, a WebP with several frames) and videos are never redrawn (they would
   stop moving): they are sent as they are, and so is a copy that would not be smaller than the file.

   The copies are only a cache: MEDIA_SIZES_DIR (the system's temporary folder when unset), lost on a restart and
   drawn again when asked. A copy whose file is gone (deleted, taken down) is never sent, because the route asks the
   database for the file first, and the copies of gone files are cleared from the disk at most once an hour. */

export type MediaWidth = (typeof MEDIA_WIDTHS)[number];

const DIR = process.env.MEDIA_SIZES_DIR?.trim() || path.join(os.tmpdir(), "dukkan-media-sizes");
/* the kinds drawn smaller; a GIF may move, so it is left alone (a WebP that moves is found when it is read) */
const DRAWN = new Set(["image/jpeg", "image/png", "image/webp"]);
const QUALITY = 74;
/* sharp's own limit on a picture's size (pixels), the same the upload check allows (components/safe.ts MAX_PIXELS) */
const MAX_PIXELS = 40_000_000;

/** The width asked for in ?w=, when it is one of the widths made; anything else is null (the file as it is) */
export function mediaWidth(value: string | null): MediaWidth | null {
  if (!value) return null;
  return (MEDIA_WIDTHS as readonly number[]).find((w) => String(w) === value) as MediaWidth | undefined ?? null;
}

/* how the copies are drawn: raised when that changes, so a copy drawn the old way (on this server's disk, or in a
   browser or Cloudflare by its tag) is never sent as a new one. 2: a photo turned the way its camera says. */
export const DRAWN_AS = 2;
/* a copy that is no smaller than its file is remembered as "the same" (an empty file), so it is not drawn again */
const nameOf = (id: string, w: MediaWidth) => path.join(DIR, `${id}.w${w}.v${DRAWN_AS}.webp`);

/* at most two pictures are drawn at a time; the others wait their turn */
let drawing = 0;
const waiting: (() => void)[] = [];
async function turn<T>(job: () => Promise<T>): Promise<T> {
  if (drawing >= 2) await new Promise<void>((go) => waiting.push(go));
  drawing++;
  try {
    return await job();
  } finally {
    drawing--;
    waiting.shift()?.();
  }
}

/* the same copy asked for twice at once is drawn once */
const pending = new Map<string, Promise<Buffer | null>>();
let warned = false;

/** The picture at this width as WebP bytes, or null when the file itself should be sent (not a still picture, no
    smaller than it, or it could not be drawn) */
export async function mediaAtWidth(pool: Pool, file: MediaFile, w: MediaWidth): Promise<Buffer | null> {
  if (!DRAWN.has(file.mime)) return null;
  const name = nameOf(file.id, w);
  const kept = await readFile(name).catch(() => null);
  if (kept) return kept.length ? kept : null;
  const running = pending.get(name);
  if (running) return running;
  const job = turn(async () => {
    const bytes = await readMedia(pool, file);
    if (!bytes) return null;
    const sharp = (await import("sharp")).default;
    /* A moving WebP (uploads keep it whole, components/media.ts) would come out as its first frame only, a still and
       smaller picture, so it is remembered as "the same" and the file itself is sent, still moving */
    const { pages = 1 } = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).metadata();
    if (pages > 1) {
      await keep(name, Buffer.alloc(0));
      return null;
    }
    /* a phone's photo is often kept lying down with a note of which way is up (EXIF): the WebP carries no such note, so
       it is turned first, and the width is the turned picture's */
    const out = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: QUALITY }).toBuffer();
    const smaller = out.length < bytes.length;
    await keep(name, smaller ? out : Buffer.alloc(0));
    pruneSoon(pool);
    return smaller ? out : null;
  })
    .catch((e) => {
      console.error("[media] drawing a smaller copy", file.id, w, e instanceof Error ? e.message : e);
      return null;
    })
    .finally(() => pending.delete(name));
  pending.set(name, job);
  return job;
}

/* written under a passing name and then renamed, so a copy half written is never read */
async function keep(name: string, bytes: Buffer) {
  try {
    await mkdir(DIR, { recursive: true });
    const part = `${name}.${process.pid}.${Date.now()}.part`;
    await writeFile(part, bytes);
    await rename(part, name);
  } catch (e) {
    /* no room or no right to write: the copy is still sent, only drawn again next time */
    if (!warned) console.warn("[media] can't keep smaller copies in", DIR, e instanceof Error ? e.message : e);
    warned = true;
  }
}

/* The copies of files that are gone, and the ones drawn the old way, cleared at most once an hour (after a copy is drawn), so the folder never holds
   more than the copies of the files that exist. */
let prunedAt = 0;
function pruneSoon(pool: Pool) {
  if (Date.now() - prunedAt < 3_600_000) return;
  prunedAt = Date.now();
  void (async () => {
    const names = (await readdir(DIR).catch(() => [] as string[])).filter((n) => /^[A-Za-z0-9_-]{24}\.w\d+(\.v\d+)?\.webp$/.test(n));
    const ids = Array.from(new Set(names.map((n) => n.slice(0, 24))));
    for (let i = 0; i < ids.length; i += 1000) {
      const some = ids.slice(i, i + 1000);
      const { rows } = await pool.query(`SELECT id FROM media WHERE id = ANY($1::text[])`, [some]);
      const live = new Set(rows.map((r: { id: string }) => r.id));
      for (const n of names) if (some.includes(n.slice(0, 24)) && (!live.has(n.slice(0, 24)) || !n.endsWith(`.v${DRAWN_AS}.webp`))) await unlink(path.join(DIR, n)).catch(() => {});
    }
  })().catch((e) => console.error("[media] clearing old smaller copies", e instanceof Error ? e.message : e));
}
