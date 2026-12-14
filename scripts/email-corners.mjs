/* The two corner pieces of every email's card (owner, 2026-12-14: "on top right, the bottom-left part of the D of
   Dukkan, and bottom left, the upper-right part of the D"). Run:  node scripts/email-corners.mjs
   It writes four PNGs to public/brand/, drawn at twice their size in the email (120px) so they stay sharp on phones:
   - dukkan-email-corner-top.png: the «D»'s bottom-left part (with its small cut corner), as if a big «D» sat just past
     the card's top-right corner and only that part reached in;
   - dukkan-email-corner-bottom.png: the «D»'s upper-right part, reaching into the card's bottom-left corner;
   - and each one mirrored (-rtl), because an Arabic email reads right to left and its corners swap sides.
   They are PNGs, not SVG, because Gmail and Outlook don't show SVG. server/emailLayout.ts loads them from the site's own
   address, like the logo.

   The shape is read from components/DukkanMark.tsx, so a change to the logo needs only this script run again. The «D» is
   the pale orange of the palette (it sits under nothing, so it never makes text harder to read), fading a little
   towards the middle of the card, with the small cut corner in the brand orange as the one strong touch. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "brand");

const mark = fs.readFileSync(path.join(ROOT, "components", "DukkanMark.tsx"), "utf8");
const pathOf = (name) => {
  const m = mark.match(new RegExp(`${name} = "([^"]+)"`));
  if (!m) throw new Error(`${name} was not found in components/DukkanMark.tsx`);
  return m[1];
};
const BODY = pathOf("DUKKAN_MARK_BODY");
const CUT = pathOf("DUKKAN_MARK_CUT");

const PX = 240; // the PNG's side: 120px in the email, twice over
const SPAN = 28; // how much of the 40×46 «D» shows across one side
const SCALE = PX / SPAN;
/* the card's corner is rounded (16px, less its 1px border); the piece is cut to the same curve so it never pokes out */
const RADIUS = 15 * 2;

/* `x0, y0`: the point of the «D» (in its own 40×46 grid) at the picture's top-left. `corner`: which corner of the picture
   is the card's own corner, to round. `fade`: the gradient runs from the card's corner (full pale orange) inwards. */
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
<linearGradient id="g" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}"><stop offset="0" stop-color="#FBD9BF"/><stop offset="1" stop-color="#FDE9DA"/></linearGradient>
</defs>
<g clip-path="url(#c)"><g transform="${flip}scale(${SCALE}) translate(${-x0} ${-y0})">
<path fill="url(#g)" fill-rule="evenodd" d="${BODY}"/>
<path fill="#E67726" d="${CUT}"/>
</g></g></svg>`;
}

/* top: the «D»'s bottom-left part (x -5..23, y 19..47 of its grid); bottom: its upper-right part (x 17..45, y -1..27) */
const PIECES = [
  ["dukkan-email-corner-top.png", { x0: -5, y0: 19, corner: "top-right", mirror: false }],
  ["dukkan-email-corner-top-rtl.png", { x0: -5, y0: 19, corner: "top-right", mirror: true }],
  ["dukkan-email-corner-bottom.png", { x0: 17, y0: -1, corner: "bottom-left", mirror: false }],
  ["dukkan-email-corner-bottom-rtl.png", { x0: 17, y0: -1, corner: "bottom-left", mirror: true }],
];

for (const [file, piece] of PIECES) {
  await sharp(Buffer.from(svgOf(piece))).png({ compressionLevel: 9, palette: true, quality: 90 }).toFile(path.join(OUT, file));
  console.log(path.join(OUT, file));
}
