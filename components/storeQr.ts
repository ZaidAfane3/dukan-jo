import { qrMatrix } from "./qr";

/* The store's QR code as the Store link page draws it and lets the merchant download it (mock-up 6 and 12 Dec 2026): his
   store link, black or purple on white, with the 4-module quiet border scanners need, and, if he wants, his store's logo
   in the middle on a white plate (or, with no logo uploaded, the store icon on a plate of the code's colour). A logo
   covers part of the code, so a code with one is made at error correction level Q (about 25% can be covered) rather than
   M. No browser APIs at the top level: the server reads STORE_QR_KEY (app/api/store). */

/** Where the merchant's QR choices are kept (a store key, so they follow him to other devices: components/serverSync.ts) */
export const STORE_QR_KEY = "seen-store-qr";

export type QrColor = "ink" | "brand";
export type StoreQrPrefs = { logo: boolean; color: QrColor };
/* the mock-up's start: no logo, black */
export const QR_PREFS_DEFAULT: StoreQrPrefs = { logo: false, color: "ink" };

/** The colours: Dark (the mock-up's "black") and the brand's purple. Hex on purpose: the downloaded PNG/SVG can't read the
    CSS tokens. "brand" is Purple text #6D33D6 (6.8:1 on white), not Lavender #AE72FF (3.2:1), so scanners read it well. */
export const QR_COLORS: Record<QrColor, string> = { ink: "#1f0433", brand: "#6d33d6" };

/** The saved choices, each checked (anything else: the default) */
export function cleanQrPrefs(v: unknown): StoreQrPrefs {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  return { logo: o.logo === true, color: o.color === "brand" ? "brand" : "ink" };
}

export function loadQrPrefs(): StoreQrPrefs {
  try {
    return cleanQrPrefs(JSON.parse(localStorage.getItem(STORE_QR_KEY) ?? "null"));
  } catch {
    return QR_PREFS_DEFAULT;
  }
}

export function saveQrPrefs(p: StoreQrPrefs): void {
  try {
    localStorage.setItem(STORE_QR_KEY, JSON.stringify(p));
  } catch {
    /* storage blocked: the choice lasts until the page closes */
  }
}

const QUIET = 4;
/* the store icon (the Bastah shop outline, 24 × 24) drawn on the plate when the store has no logo */
const STORE_ICON = "M3 9 4.5 4h15L21 9M4 9v11h16V9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M10 20v-5h4v5";

/** The code's modules, and where the logo plate sits (about 22% of the width, never more than level Q can repair) */
export type StoreQrCode = { m: boolean[][]; plate: { o: number; s: number } | null };
export function storeQrCode(url: string, logo: boolean): StoreQrCode | null {
  const m = qrMatrix(url, undefined, logo ? "Q" : "M");
  if (!m) return null;
  if (!logo) return { m, plate: null };
  let s = Math.max(5, Math.round(m.length * 0.22));
  if ((m.length - s) % 2) s++;
  return { m, plate: { o: (m.length - s) / 2, s } };
}

/* a module under the plate (and one module around it) is left out, so the plate has a clean edge */
const covered = (c: StoreQrCode, x: number, y: number) => !!c.plate && x >= c.plate.o - 1 && x < c.plate.o + c.plate.s + 1 && y >= c.plate.o - 1 && y < c.plate.o + c.plate.s + 1;

/** The dark modules as one SVG path, on a square of size + 8 units */
export function storeQrPath(c: StoreQrCode): string {
  let d = "";
  c.m.forEach((row, y) => row.forEach((on, x) => { if (on && !covered(c, x, y)) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`; }));
  return d;
}

export const storeQrSide = (c: StoreQrCode) => c.m.length + QUIET * 2;

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** The plate's parts in SVG units: with a logo, a white rounded square with a thin edge in the code's colour and the logo
    inside; without one, a rounded square in the code's colour with the white store outline */
export function storeQrPlate(c: StoreQrCode, color: string, logoSrc: string | null): string {
  if (!c.plate) return "";
  const o = c.plate.o + QUIET, s = c.plate.s;
  if (logoSrc) {
    const pad = s * 0.1;
    return `<rect x="${o}" y="${o}" width="${s}" height="${s}" rx="${s * 0.24}" fill="#fff" stroke="${color}" stroke-width="${s * 0.04}" shape-rendering="geometricPrecision"/>` +
      `<image href="${attr(logoSrc)}" x="${o + pad}" y="${o + pad}" width="${s - pad * 2}" height="${s - pad * 2}" preserveAspectRatio="xMidYMid meet"/>`;
  }
  const k = (s / 24) * 0.68;
  return `<rect x="${o}" y="${o}" width="${s}" height="${s}" rx="${s * 0.24}" fill="${color}" shape-rendering="geometricPrecision"/>` +
    `<g transform="translate(${o + s * 0.16} ${o + s * 0.16}) scale(${k})" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" shape-rendering="geometricPrecision"><path d="${STORE_ICON}"/></g>`;
}

/** The whole code as an SVG file's text (white square, the code, the plate) */
export function storeQrSvg(c: StoreQrCode, color: string, logoSrc: string | null): string {
  const n = storeQrSide(c);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path fill="${color}" d="${storeQrPath(c)}"/>${storeQrPlate(c, color, logoSrc)}</svg>`;
}

/** The code as a PNG, exactly `px` square (2048 by default, sharp enough to print large), drawn in the browser. Module
    edges fall on whole pixels, so there are no seams between them. */
export function storeQrPng(c: StoreQrCode, color: string, logoSrc: string | null, px = 2048): Promise<Blob | null> {
  const n = storeQrSide(c), sc = px / n, P = (k: number) => Math.round(k * sc);
  const cv = document.createElement("canvas");
  cv.width = cv.height = px;
  const g = cv.getContext("2d");
  if (!g) return Promise.resolve(null);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, px, px);
  g.fillStyle = color;
  c.m.forEach((row, y) => row.forEach((on, x) => {
    if (on && !covered(c, x, y)) g.fillRect(P(x + QUIET), P(y + QUIET), P(x + QUIET + 1) - P(x + QUIET), P(y + QUIET + 1) - P(y + QUIET));
  }));
  const done = () => new Promise<Blob | null>((r) => cv.toBlob(r, "image/png"));
  if (!c.plate) return done();
  const o = P(c.plate.o + QUIET), s = P(c.plate.o + QUIET + c.plate.s) - o, r = s * 0.24;
  const rounded = () => {
    g.beginPath();
    g.moveTo(o + r, o);
    g.arcTo(o + s, o, o + s, o + s, r);
    g.arcTo(o + s, o + s, o, o + s, r);
    g.arcTo(o, o + s, o, o, r);
    g.arcTo(o, o, o + s, o, r);
    g.closePath();
  };
  if (logoSrc) {
    const pad = s * 0.1;
    g.fillStyle = "#fff";
    g.strokeStyle = color;
    g.lineWidth = s * 0.04;
    rounded();
    g.fill();
    g.stroke();
    return new Promise((resolve) => {
      const im = new Image();
      im.onload = () => {
        const w = s - pad * 2, f = Math.min(w / im.width, w / im.height), dw = im.width * f, dh = im.height * f;
        g.drawImage(im, o + pad + (w - dw) / 2, o + pad + (w - dh) / 2, dw, dh);
        void done().then(resolve);
      };
      /* a logo that can't be read: the code still downloads, with the empty white plate */
      im.onerror = () => void done().then(resolve);
      im.src = logoSrc;
    });
  }
  g.fillStyle = color;
  rounded();
  g.fill();
  g.save();
  g.translate(o + s * 0.16, o + s * 0.16);
  g.scale((s / 24) * 0.68, (s / 24) * 0.68);
  g.strokeStyle = "#fff";
  g.lineWidth = 2;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.stroke(new Path2D(STORE_ICON));
  g.restore();
  return done();
}

/** A picture's address as a data URL, so a downloaded SVG still shows the logo away from this site (a stored logo is
    an address on Bastah: /media/…). Null when it can't be read. */
export async function asDataUrl(src: string): Promise<string | null> {
  if (src.startsWith("data:")) return src;
  try {
    const b = await (await fetch(src)).blob();
    return await new Promise((r) => {
      const fr = new FileReader();
      fr.onload = () => r(typeof fr.result === "string" ? fr.result : null);
      fr.onerror = () => r(null);
      fr.readAsDataURL(b);
    });
  } catch {
    return null;
  }
}

/** Saves a file through the browser's download */
export function saveFile(blob: Blob, name: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
}
