"use client";

import type { CSSProperties, ReactNode } from "react";
import { pictureProps, PIC_SIZES } from "../picture";
import { legibleOn } from "./footerColors";

/* The one picture a product without a photo shows, everywhere: the store's cards, the product page, the cart, the hero cards,
   and the merchant's own pages (products, orders, the form's preview, onboarding). It is the look the cart has always drawn:
   a soft wash in the product's own color, two faint circles and a bag in the middle (a third of the box). It fills whatever
   box it is put in, so the size and the corners come from that box. The tile carries its own ground, so it reads the
   same on a light page and on a dark one, and the bag's color is checked against that ground.
   Its colors are Dukkan's warm tones only (owner, 14 Dec: orange mixed with cream, espresso and peach, none of the old
   mint/teal): a product's hue picks one of the six tones below, so the same product keeps the same tone everywhere. The
   flat look (the playful stores, Lamma's pop cards) keeps its colorful pastels. */

/* The six warm tones, each a sixth of the hue circle (0-59 orange, 60-119 cream, ...): the ground's gradient, the light
   circle at the top, the deeper circle at the bottom, and the bag */
const WARM = [
  { from: "#fde3cc", to: "#f3a264", light: "#fff4ea", deep: "#e67726", ink: "#7a3a0e" }, // orange
  { from: "#fbf7f0", to: "#eadcc8", light: "#ffffff", deep: "#d6bf9f", ink: "#5c4631" }, // cream
  { from: "#fdebdd", to: "#f6c4a0", light: "#fff6ee", deep: "#f0964f", ink: "#6b3a1c" }, // peach
  { from: "#4a3628", to: "#271b13", light: "#5c4433", deep: "#1b120c", ink: "#f6f1ec" }, // espresso
  { from: "#f7e6cc", to: "#e2b47c", light: "#fff5e6", deep: "#c98a3e", ink: "#5a3a12" }, // caramel
  { from: "#fadbcb", to: "#e2956f", light: "#fff1e9", deep: "#cc6b43", ink: "#6a2e14" }, // terracotta
] as const;

/** A hue that gives each warm tone, for the sample products and the cover's empty cards */
export const WARM_HUE = { orange: 25, cream: 90, peach: 150, espresso: 210, caramel: 270, terracotta: 330 } as const;

/** The color of a product's placeholder: the same one for the same product on every page (the store works it the same way) */
export const noPhotoHue = (id?: number | string | null): number => {
  const n = Number(id);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 47) % 360 : WARM_HUE.orange;
};

/** hsl → "#rrggbb", so the readable-color check can compare the bag with its ground */
const hslHex = (h: number, s: number, l: number): string => {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
};

export function NoPhoto({ hue = WARM_HUE.orange, flat = false, className = "", style, children }: { hue?: number; flat?: boolean; className?: string; style?: CSSProperties; children?: ReactNode }) {
  const h = ((Math.round(hue) % 360) + 360) % 360;
  /* flat (the playful stores): one soft color and a bigger, filled bag, no circles and no gradient */
  if (flat) {
    const ground = hslHex(h, 75, 86);
    return (
      <div className={`relative grid place-items-center overflow-hidden ${className}`} style={{ background: ground, ...style }}>
        <svg viewBox="0 0 24 24" className="relative h-1/2 w-1/2" fill={hslHex(h, 70, 96)} stroke={legibleOn(hslHex(h, 40, 30), ground)} strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 8h14l-1 12H6L5 8Z" />
          <path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" />
        </svg>
        {children}
      </div>
    );
  }
  const tone = WARM[Math.floor(h / 60) % WARM.length];
  const ground = `linear-gradient(145deg, ${tone.from}, ${tone.to})`;
  const ink = legibleOn(tone.ink, ground);
  return (
    <div className={`relative grid place-items-center overflow-hidden ${className}`} style={{ background: ground, ...style }}>
      <span aria-hidden className="pointer-events-none absolute -end-[18%] -top-[18%] aspect-square w-[75%] rounded-full opacity-50" style={{ background: tone.light }} />
      <span aria-hidden className="pointer-events-none absolute -bottom-[25%] -start-[18%] aspect-square w-[85%] rounded-full opacity-30" style={{ background: tone.deep }} />
      <svg viewBox="0 0 24 24" className="relative h-1/3 w-1/3 drop-shadow-sm" fill="none" stroke={ink} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 8h14l-1 12H6L5 8Z" />
        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
      </svg>
      {children}
    </div>
  );
}

/** A product's photo over its placeholder: no photo (or one that fails to load) shows the placeholder, never an empty picture.
    Pictures load lazily (only once they come near the screen): a store shows many of them in grids and cards. `priority`
    is for the one picture a page is about, the product page's big picture: it is fetched at once and ahead of the
    rest (eager, fetchpriority high), since on a slow phone a lazy one only started after the page had settled and
    showed seconds after the text. The picture never moves the page as it arrives: it fills the box it is drawn in, and
    that box keeps its own size (the caller's width and aspect ratio) with the placeholder in it until the photo is there.
    `sizes`: how wide the box is (components/picture.ts PIC_SIZES, a card's when not given), so a phone downloads a copy
    made for that width instead of the full photo. */
export function ProductPhoto({ src, hue, flat, alt = "", className = "", imgClassName = "", imgStyle, priority = false, sizes = PIC_SIZES.card }: { src?: string | null; hue?: number; flat?: boolean; alt?: string; className?: string; imgClassName?: string; imgStyle?: CSSProperties; priority?: boolean; sizes?: string }) {
  const url = typeof src === "string" ? src.trim() : "";
  const pic = url ? pictureProps(url, sizes) : null;
  return (
    <NoPhoto hue={hue} flat={flat} className={className}>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={url} {...pic} alt={alt} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" onError={(e) => { e.currentTarget.style.display = "none"; }} className={`absolute inset-0 h-full w-full object-cover ${imgClassName}`} style={imgStyle} />
      )}
    </NoPhoto>
  );
}
