/* The two corner pieces of every email's card (owner, 2026-12-14: "on top right, the bottom-left part of the D of
   Bastah, and bottom left, the upper-right part of the D"; the «D» became Bastah's B mark on 16 Dec 2026).
   Run:  node scripts/email-corners.mjs
   It writes four PNGs to public/brand/, drawn at twice their size in the email (120px) so they stay sharp on phones:
   - dukkan-email-corner-top.png: the B's bottom-left part (the foot of its spine and the lower bowl), as if a big B sat
     just past the card's top-right corner and only that part reached in;
   - dukkan-email-corner-bottom.png: the B's upper-right part (its top bowl), reaching into the card's bottom-left corner;
   - and each one mirrored (-rtl), because an Arabic email reads right to left and its corners swap sides.
   They are PNGs, not SVG, because Gmail and Outlook don't show SVG. server/emailLayout.ts loads them from the site's own
   address, like the logo. The file names are kept from before so emails keep working.

   The shape is the brand's B, read from public/brand/bastah-b.svg (filled, as the logo draws it), so a change to the logo
   needs only this script run again. The B
   is drawn in Lavender tint fading to Lavender wash towards the middle of the card (it sits under nothing, so it never
   makes text harder to read). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "brand");

const src = fs.readFileSync(path.join(ROOT, "public", "brand", "bastah-b.svg"), "utf8");
const D = src.match(/ d="([^"]+)"/)?.[1];
if (!D) throw new Error("the B's path was not found in public/brand/bastah-b.svg");

const PX = 240; // the PNG's side: 120px in the email, twice over
const SPAN = 60; // how much of the B's own units shows across one side (its ink is 51.5×90: x 9.5 to 61, y -78 to 12)
const SCALE = PX / SPAN;
/* the card's corner is rounded (16px, less its 1px border); the piece is cut to the same curve so it never pokes out */
const RADIUS = 15 * 2;

/* `x0, y0`: the point of the B (in its own units) at the picture's top-left. `corner`: which corner of the picture
   is the card's own corner, to round. The gradient runs from the card's corner (Lavender tint) inwards (Lavender wash), in the B's own units. */
function svgOf({ x0, y0, corner, mirror }) {
  const right = corner.includes("right") !== mirror;
  const top = corner.includes("top");
  /* a rounded square with only the card's corner rounded */
  const r = RADIUS;
  const clip = top
    ? right
      ? `M0 0H${PX - r}A${r} ${r} 0 0 1 ${PX} ${r}V${PX}H0Z`
      : `M${r} 0H${PX}V${PX}H0V${r}A${r} ${r} 0 0 1 ${r} 0Z`
    : right
      ? `M0 0H${PX}V${PX - r}A${r} ${r} 0 0 1 ${PX - r} ${PX}H0Z`
      : `M0 0H${PX}V${PX}H${r}A${r} ${r} 0 0 1 0 ${PX - r}Z`;
  const flip = mirror ? `translate(${PX} 0) scale(-1 1) ` : "";
  /* the gradient is drawn inside the mirrored group, so it follows the unmirrored corner and is flipped with the rest */
  const gr = corner.includes("right");
  const g = { x1: gr ? 1 : 0, y1: top ? 0 : 1, x2: gr ? 0 : 1, y2: top ? 1 : 0 };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="${PX}" viewBox="0 0 ${PX} ${PX}">
<defs>
<clipPath id="c"><path d="${clip}"/></clipPath>
<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${x0 + g.x1 * SPAN}" y1="${y0 + g.y1 * SPAN}" x2="${x0 + g.x2 * SPAN}" y2="${y0 + g.y2 * SPAN}"><stop offset="0" stop-color="#DCC6FF"/><stop offset="1" stop-color="#F3ECFF"/></linearGradient>
</defs>
<g clip-path="url(#c)"><g transform="${flip}"><g transform="scale(${SCALE}) translate(${-x0} ${-y0})">
<path d="${D}" fill="url(#g)" fill-rule="evenodd"/>
</g></g></g></svg>`;
}

/* top: the B's bottom-left part (x -1..59, y -45..15: the spine's long foot and most of the lower bowl);
   bottom: its upper-right part (x 22..82, y -73..-13: the top bowl and the lower bowl's start) */
const PIECES = [
  ["dukkan-email-corner-top.png", { x0: -1, y0: -45, corner: "top-right", mirror: false }],
  ["dukkan-email-corner-top-rtl.png", { x0: -1, y0: -45, corner: "top-right", mirror: true }],
  ["dukkan-email-corner-bottom.png", { x0: 22, y0: -73, corner: "bottom-left", mirror: false }],
  ["dukkan-email-corner-bottom-rtl.png", { x0: 22, y0: -73, corner: "bottom-left", mirror: true }],
];

for (const [file, piece] of PIECES) {
  await sharp(Buffer.from(svgOf(piece))).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(path.join(OUT, file));
  console.log(path.join(OUT, file));
}
