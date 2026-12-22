/* Bastah's logo in the emails (server/emailLayout.ts), as PNGs because Gmail and Outlook don't show SVG. Run:
     node scripts/email-logo.mjs
   It writes three pictures into public/brand/ (the "bastah-email-" names):
   - bastah-email-logo.png: the full logo on light (public/brand/bastah-logo-on-light.svg, the brand file itself with its
     gradient and clip, not redrawn), 303×168, drawn 101×56 in the email's header on the Neutral page (the logo spec:
     56px tall or more on roomy pages and emails; the artwork is 1.81 wide to 1 tall);
   - bastah-email-b.png: the B alone (public/brand/bastah-b.svg) in Purple #6D33D6, the B's colour on light, 42×42, drawn
     14×14 beside "Powered by Bastah" (too small for the name: under 16px the brand kit uses the B alone);
   - bastah-email-b-lavender.png: the same B in Lavender #AE72FF, 60×60, drawn 30×30 under the cart reminder's card
     (server/emailLayout.ts cartHtmlOf).
   Each at two or three times its size so it stays sharp on phones; each fits its picture whole (the artwork's proportions are
   kept, any spare room is transparent). */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BRAND = path.join(ROOT, "public", "brand");

/* the brand file at a given pixel size: only the outer <svg>'s size is added (its viewBox and paths stay as they are) */
const sized = (file, w, h) =>
  fs.readFileSync(path.join(BRAND, file), "utf8").replace("<svg ", `<svg width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" `);

await sharp(Buffer.from(sized("bastah-logo-on-light.svg", 303, 168))).png().toFile(path.join(BRAND, "bastah-email-logo.png"));
await sharp(Buffer.from(sized("bastah-b.svg", 42, 42).replace('fill="currentColor"', 'fill="#6D33D6"')))
  .png()
  .toFile(path.join(BRAND, "bastah-email-b.png"));
await sharp(Buffer.from(sized("bastah-b.svg", 60, 60).replace('fill="currentColor"', 'fill="#AE72FF"')))
  .png()
  .toFile(path.join(BRAND, "bastah-email-b-lavender.png"));
console.log("public/brand/bastah-email-logo.png, public/brand/bastah-email-b.png, public/brand/bastah-email-b-lavender.png");
