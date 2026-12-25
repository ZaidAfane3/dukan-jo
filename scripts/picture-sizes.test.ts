/* scripts/picture-sizes.mjs run on a folder of its own: a picture it has made lighter once is never touched again */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { afterAll, expect, it } from "vitest";

const sharp = createRequire(import.meta.url)("sharp");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "pictures-"));
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

const at = (f: string) => path.join(root, "public", f);
const run = () => execFileSync(process.execPath, [path.join(__dirname, "picture-sizes.mjs"), root], { encoding: "utf8" });
const files = () => Object.fromEntries(["demo", "themes"].flatMap((d) => fs.readdirSync(at(d)).sort().map((f) => [`${d}/${f}`, fs.readFileSync(at(`${d}/${f}`)).toString("base64")])));
/* a photo with something to lose each time it is saved */
const photo = (seed: number) => {
  const w = 600;
  const h = 400;
  const px = Buffer.alloc(w * h * 3);
  for (let i = 0; i < px.length; i++) px[i] = 128 + 90 * Math.sin((i * seed) / 977) + 30 * Math.sin((i * i * seed) % 6.28);
  return sharp(px, { raw: { width: w, height: h, channels: 3 } });
};

it("makes a new picture lighter once, and changes nothing when it runs again", async () => {
  for (const d of ["public/demo", "public/themes", "components"]) fs.mkdirSync(path.join(root, d), { recursive: true });
  await photo(1).jpeg({ quality: 97 }).toFile(at("demo/a.jpg"));
  await photo(2).jpeg({ quality: 97 }).toFile(at("themes/b.jpg"));
  await photo(2).webp({ quality: 90 }).toFile(at("themes/b.webp"));
  const big = fs.statSync(at("demo/a.jpg")).size;
  run();
  const once = files();
  const list = fs.readFileSync(path.join(root, "components/pictureSizes.ts"), "utf8");
  expect(Object.keys(once)).toEqual(["demo/a.jpg", "demo/a.w480.webp", "demo/a.w600.webp", "themes/b.jpg", "themes/b.w480.webp", "themes/b.w600.webp", "themes/b.webp"]);
  expect(fs.statSync(at("demo/a.jpg")).size).toBeLessThan(big);
  expect(list).toContain('"/demo/a.jpg": [480, 600],');
  run();
  expect(files()).toEqual(once);
  expect(fs.readFileSync(path.join(root, "components/pictureSizes.ts"), "utf8")).toBe(list);

  /* another picture put in its place is made lighter, with copies of its own; a copy that is missing is made again */
  await photo(3).jpeg({ quality: 97 }).toFile(at("demo/a.jpg"));
  fs.rmSync(at("themes/b.w480.webp"));
  const put = fs.readFileSync(at("demo/a.jpg")).toString("base64");
  run();
  const now = files();
  expect(now["demo/a.jpg"]).not.toBe(put);
  expect(now["demo/a.w480.webp"]).not.toBe(once["demo/a.w480.webp"]);
  expect(now["themes/b.w480.webp"]).toBe(once["themes/b.w480.webp"]);
}, 60_000);
