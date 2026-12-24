/* The smaller copies of a stored picture (server/mediaSizes.ts): a photo kept lying down comes out upright, and a copy
   drawn the old way is never sent */
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

let bytes: Buffer;
vi.mock("./media", () => ({ readMedia: async () => bytes }));
const ID = "a".repeat(24);
let dir = "";
let sizes: typeof import("./mediaSizes");
const pool = { query: async () => ({ rows: [{ id: ID }] }) } as never;
const file = (id = ID) => ({ id, mime: "image/jpeg" }) as never;
const photo = (w: number, h: number, orientation?: number) => {
  const p = sharp({ create: { width: w, height: h, channels: 3, background: "#884422", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).jpeg({ quality: 95 });
  return (orientation ? p.withMetadata({ orientation }) : p).toBuffer();
};
const sizeOf = async (b: Buffer | null) => {
  const m = await sharp(b as Buffer).metadata();
  return [m.width, m.height, m.orientation];
};

beforeAll(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "bastah-sizes-test-"));
  vi.stubEnv("MEDIA_SIZES_DIR", dir);
  sizes = await import("./mediaSizes");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe("mediaAtWidth", () => {
  it("turns a photo the way its camera says, the width being the turned picture's; old copies are left unread, then cleared", async () => {
    /* what the old code left on the disk: the sideways copy, under the name without the mark */
    await writeFile(path.join(dir, `${ID}.w640.webp`), "old");
    bytes = await photo(1600, 1200, 6);
    expect(await sizeOf(await sizes.mediaAtWidth(pool, file(), 640))).toEqual([640, 853, undefined]);
    await vi.waitFor(async () => expect(await readdir(dir)).toEqual([`${ID}.w640.v${sizes.DRAWN_AS}.webp`]));
    /* kept: the same copy again, from the disk */
    expect(await sizeOf(await sizes.mediaAtWidth(pool, file(), 640))).toEqual([640, 853, undefined]);
  });

  it("an upright photo is as before, and one narrower than asked once turned is not made bigger", async () => {
    bytes = await photo(1600, 1200);
    expect((await sizeOf(await sizes.mediaAtWidth(pool, file("b".repeat(24)), 640))).slice(0, 2)).toEqual([640, 480]);
    bytes = await photo(1600, 1200, 8);
    expect((await sizeOf(await sizes.mediaAtWidth(pool, file("c".repeat(24)), 1280))).slice(0, 2)).toEqual([1200, 1600]);
  });
});
