/* The pictures of the paper receipt in order emails (server/emailLayout.ts receiptBox; the owner picked it on
   2026-12-14). Run:  node scripts/email-receipt-edges.mjs
   It writes to public/brand/, each drawn at twice its size in the email so it stays sharp on phones:
   - bastah-email-receipt-top.png and -bottom.png (440×12): the slip's torn zig-zag ends, teeth up and down, in its paper
     colour on a clear background, so the white card shows between the teeth;
   - bastah-email-receipt-paper.png (a 60px tile): the paper itself, its colour with a grain too faint to read as more
     than "paper";
   - bastah-email-receipt-mark.png (240×276, drawn 120×138): a faint B, Bastah's B (read from public/brand/bastah-b.svg,
     framed to its ink), the watermark behind the sums.
   PNGs, because mail apps draw no CSS shapes or masks and Gmail and Outlook show no SVG. A mail app that shows no
   background pictures (Outlook on Windows) draws the plain paper colour, without grain or watermark. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "brand");

const W = 880; // 440px in the email, twice over
const H = 24; // 12px in the email
const TOOTH = 40; // 22 teeth across
const DEPTH = 16; // how deep each tooth is cut
const PAPER = "#F3ECFF"; // server/emailLayout.ts PAPER

/* the teeth along the top, the flat side at the bottom (flipped for the bottom edge) */
function svgOf(down) {
  const pts = [`0,${H}`];
  for (let x = 0; x <= W; x += TOOTH / 2) pts.push(`${x},${(x / (TOOTH / 2)) % 2 ? 0 : DEPTH}`);
  pts.push(`${W},${H}`);
  const flip = down ? ` transform="translate(0 ${H}) scale(1 -1)"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><polygon points="${pts.join(" ")}" fill="${PAPER}"${flip}/></svg>`;
}

for (const [name, down] of [["top", false], ["bottom", true]]) {
  const file = path.join(OUT, `bastah-email-receipt-${name}.png`);
  await sharp(Buffer.from(svgOf(down))).png({ compressionLevel: 9 }).toFile(file);
  console.log(file);
}

/* the paper: its colour, each pixel moved a shade lighter or darker at random (a seeded sequence, so running this again
   draws the same tile) */
const TILE = 120;
const rgb = [0xf3, 0xec, 0xff];
const px = Buffer.alloc(TILE * TILE * 3);
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < TILE * TILE; i++) {
  const d = Math.round((rand() - 0.5) * 6);
  for (let c = 0; c < 3; c++) px[i * 3 + c] = Math.max(0, Math.min(255, rgb[c] + d));
}
const paper = path.join(OUT, "bastah-email-receipt-paper.png");
await sharp(px, { raw: { width: TILE, height: TILE, channels: 3 } }).png({ compressionLevel: 9 }).toFile(paper);
console.log(paper);

/* the watermark: the B in Purple text at a few percent, so the sums over it stay as easy to read as on plain paper */
const src = fs.readFileSync(path.join(ROOT, "public", "brand", "bastah-b.svg"), "utf8");
const d = src.match(/ d="([^"]+)"/)?.[1];
if (!d) throw new Error("the B's path was not found in public/brand/bastah-b.svg");
const svgMark = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="276" viewBox="9.5 -78 51.5 90" preserveAspectRatio="xMidYMid meet"><path d="${d}" fill="#6D33D6" fill-opacity="0.07" fill-rule="evenodd"/></svg>`;
const markFile = path.join(OUT, "bastah-email-receipt-mark.png");
await sharp(Buffer.from(svgMark)).png({ compressionLevel: 9 }).toFile(markFile);
console.log(markFile);
