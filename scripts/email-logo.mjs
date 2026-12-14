/* Dukkan's logo at the top of every email (owner, 2026-12-14: "use the one in the dashboard"): the chamfered «D» on its
   own, no orange square, in the same soft gradient as the dashboard's sidebar logo (components/DashboardBar.tsx,
   SideLogo: #f0964f to #e67726), with its small cut corner in brand orange (as .dk-logo-cut in app/globals.css). Run:  node scripts/email-logo.mjs
   It writes public/brand/dukkan-email-logo.png, drawn at three times its size in the email so it stays sharp on phones.
   A PNG, not SVG, because Gmail and Outlook don't show SVG. The shape is read from components/DukkanMark.tsx. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mark = fs.readFileSync(path.join(ROOT, "components", "DukkanMark.tsx"), "utf8");
const pathOf = (name) => {
  const m = mark.match(new RegExp(`${name} = "([^"]+)"`));
  if (!m) throw new Error(`${name} was not found in components/DukkanMark.tsx`);
  return m[1];
};
/* 40×46 grid, drawn 3× (120×138); the email shows it 26px wide */
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="138" viewBox="0 0 40 46">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0964f"/><stop offset="1" stop-color="#e67726"/></linearGradient></defs>
<path fill="url(#g)" fill-rule="evenodd" d="${pathOf("DUKKAN_MARK_BODY")}"/>
<path fill="#e67726" d="${pathOf("DUKKAN_MARK_CUT")}"/>
</svg>`;
await sharp(Buffer.from(svg)).png().toFile(path.join(ROOT, "public", "brand", "dukkan-email-logo.png"));
console.log("public/brand/dukkan-email-logo.png");
