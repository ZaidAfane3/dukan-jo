/* Makes the phone-sized copies of Bastah's own pictures (the demo stores' photos in public/demo and the theme screenshots
   in public/themes) and writes the list the pages use to offer them (components/pictureSizes.ts). Run it again after
   adding or changing a picture there:  node scripts/picture-sizes.mjs

   For each picture "x.jpg" (or "x.webp", or a big "x.png", a logo), it makes WebP copies at fixed widths next to it ("x.w480.webp", "x.w960.webp",
   "x.w1600.webp", never wider than the picture itself), and a browser picks the smallest one that is sharp enough for the
   box it fills (srcset). The picture itself keeps its name and type, because saved store designs point at it
   ("/demo/mada/hero.jpg"); a JPEG is only made lighter in place (re-encoded, never smaller than it was drawn), so an old
   design that still asks for it gets the lighter file too. That is done once: saving a JPEG again loses a little of it
   each time, so one this script made lighter is left as it is, with the copies it has (they are from the picture it came
   from, the better one). sharp comes with Next (its optional dependency). */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

/* (another folder can be given: the test's) */
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const DIRS = ["public/demo", "public/themes"];
/* the widths offered: a phone's card (about half the screen), a phone's full width, a computer's full width */
const WIDTHS = [480, 960, 1600];
/* JPEG and WebP quality: photos stay clean at these, and weigh about half */
const JPEG_Q = 78;
const WEBP_Q = 74;

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const isSource = (f) => /\.(jpe?g|webp|png)$/i.test(f) && !/\.w\d+\.webp$/i.test(f);

/* a JPEG's compression tables, which the quality it was saved at gives */
const tables = (b) => {
  const found = [];
  for (let i = 2; b[i] === 0xff && b[i + 1] !== 0xda; i += 2 + b.readUInt16BE(i + 2)) if (b[i + 1] === 0xdb) found.push(b.toString("hex", i + 4, i + 2 + b.readUInt16BE(i + 2)));
  return found.sort().join();
};
/** Makes a JPEG lighter in place. False: this script did it before, and the file stays as it is. */
async function lighten(file, input) {
  const jpg = await sharp(input).jpeg({ quality: JPEG_Q, mozjpeg: true, progressive: true }).toBuffer();
  if (tables(jpg) === tables(input)) return false;
  if (jpg.length < input.length) fs.writeFileSync(file, jpg);
  return true;
}

const list = {};
let before = 0;
let after = 0;
for (const dir of DIRS) {
  for (const file of walk(path.join(ROOT, dir)).filter(isSource).sort()) {
    const input = fs.readFileSync(file);
    const meta = await sharp(input).metadata();
    const web = "/" + path.relative(path.join(ROOT, "public"), file).split(path.sep).join("/");
    const stem = file.replace(/\.(jpe?g|webp|png)$/i, "");
    /* a tab icon is small already */
    if (/\.png$/i.test(file) && meta.width <= WIDTHS[0]) continue;
    /* a screenshot of a theme ("x.jpg" next to "x.webp") is shown as its WebP: its copies are made once, from the WebP */
    if (/\.jpe?g$/i.test(file) && fs.existsSync(stem + ".webp")) {
      before += input.length;
      await lighten(file, input);
      after += fs.statSync(file).size;
      continue;
    }
    const widths = WIDTHS.filter((w) => w < meta.width);
    widths.push(Math.min(meta.width, WIDTHS[WIDTHS.length - 1]));
    const done = /\.jpe?g$/i.test(file) && !(await lighten(file, input));
    for (const w of [...new Set(widths)]) {
      if (done && fs.existsSync(`${stem}.w${w}.webp`)) continue;
      const out = await sharp(input).resize({ width: w, withoutEnlargement: true }).webp({ quality: WEBP_Q, effort: 6 }).toBuffer();
      fs.writeFileSync(`${stem}.w${w}.webp`, out);
    }
    list[web] = [...new Set(widths)];
    before += input.length;
    after += fs.statSync(file).size;
  }
}

const body = Object.entries(list)
  .map(([k, v]) => `  ${JSON.stringify(k)}: [${v.join(", ")}],`)
  .join("\n");
fs.writeFileSync(
  path.join(ROOT, "components/pictureSizes.ts"),
  `/* Made by scripts/picture-sizes.mjs: do not edit by hand, run it again after changing a picture in public/demo or
   public/themes. Each of Bastah's own pictures with the widths of its WebP copies ("<name>.w<width>.webp" next to it),
   offered to the browser by components/picture.ts. */
export const PICTURE_WIDTHS: Readonly<Record<string, readonly number[]>> = {
${body}
};
`,
);
console.log(`${Object.keys(list).length} pictures; originals ${Math.round(before / 1024)} KB -> ${Math.round(after / 1024)} KB`);
