"use client";

import { createContext, useCallback, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { pictureProps, PIC_SIZES } from "../picture";
import { legibleOn } from "./footerColors";

/* The one picture a product without a photo shows, everywhere: the store's cards, the product page, the cart, the hero cards,
   and the merchant's own pages (products, orders, the form's preview, onboarding). It is the look the cart has always drawn:
   a soft wash in the product's own color, two faint circles and a bag in the middle (a third of the box). It fills whatever
   box it is put in, so the size and the corners come from that box. The tile carries its own ground, so it reads the
   same on a light page and on a dark one, and the bag's color is checked against that ground.
   On the merchant's pages it is Bastah's Lavender (owner's purple rebrand, 16 Dec 2026; the old warm orange tones are
   gone); inside a store it takes the store's own colours (StoreToneContext below); a product's hue picks one of six
   strengths, so the same product keeps the same shade everywhere. The flat look (the playful stores, Lamma's pop cards)
   keeps its colorful pastels. */

/* Bastah's own colours for the wash on the merchant's pages: the store wash's three colours, set to the brand */
const BASTAH_TONES = { "--sf-primary": "rgb(var(--lavender))", "--sf-bg": "rgb(var(--card))", "--sf-text": "rgb(var(--dark))" } as CSSProperties;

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

/* Inside a store (StorefrontTheme provides it), the placeholder takes the store's own colours instead of Bastah's warm tones:
   the store colour (--sf-primary) washed into its page colour (--sf-bg), a little stronger for each of the six tones, so the
   same product keeps the same shade and a store never shows another brand's colour in its cards. Stores are always light
   (lightPage.ts), so the wash is light and the bag (the store colour mixed into its text colour) reads on it. The merchant's
   own pages (outside a store) keep the warm tones. */
export const StoreToneContext = createContext(false);
const STORE_WASH = [
  [6, 20],
  [10, 26],
  [4, 16],
  [12, 30],
  [8, 23],
  [14, 34],
] as const;
const mixInBg = (pct: number) => `color-mix(in srgb, var(--sf-primary) ${pct}%, var(--sf-bg))`;
/** The ground of a store's picture frame while its photo is on its way: the same store wash as the placeholder, without the
    bag, so a photo that is still loading never looks like a product with no photo */
const storeGround = (k: number) => `linear-gradient(145deg, ${mixInBg(STORE_WASH[k][0])}, ${mixInBg(STORE_WASH[k][1])})`;

export function NoPhoto({ hue = WARM_HUE.orange, flat = false, className = "", style, children, loading = false }: { hue?: number; flat?: boolean; className?: string; style?: CSSProperties; children?: ReactNode; /* a photo is on its way: the ground only (inside a store), no bag */ loading?: boolean }) {
  const inStore = useContext(StoreToneContext);
  const h = ((Math.round(hue) % 360) + 360) % 360;
  /* the flat look keeps its pastels for a product with no photo; a photo still on its way is the store's wash in every look */
  /* outside a store (the merchant's own pages) it is the same wash in Bastah's colours: Lavender into white, the bag in
     Dark mixed with Lavender (owner's purple rebrand, 16 Dec 2026: no orange left) */
  const bastah = !inStore && !flat;
  if (bastah || (inStore && (!flat || loading))) {
    const k = Math.floor(h / 60) % STORE_WASH.length;
    return (
      <div data-photo-frame className={`relative grid place-items-center overflow-hidden ${className}`} style={{ ...(bastah ? BASTAH_TONES : null), background: storeGround(k), ...style }}>
        {!loading && (
          <>
            <span aria-hidden className="pointer-events-none absolute -end-[18%] -top-[18%] aspect-square w-[75%] rounded-full opacity-50" style={{ background: "color-mix(in srgb, var(--sf-bg) 55%, #ffffff)" }} />
            <span aria-hidden className="pointer-events-none absolute -bottom-[25%] -start-[18%] aspect-square w-[85%] rounded-full opacity-30" style={{ background: mixInBg(STORE_WASH[k][1] + 24) }} />
            <svg viewBox="0 0 24 24" className="relative h-1/3 w-1/3 drop-shadow-sm" fill="none" stroke="color-mix(in srgb, var(--sf-primary) 55%, var(--sf-text))" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M5 8h14l-1 12H6L5 8Z" />
              <path d="M9 8V6a3 3 0 0 1 6 0v2" />
            </svg>
          </>
        )}
        {children}
      </div>
    );
  }
  /* flat (the playful stores): one soft color and a bigger, filled bag, no circles and no gradient */
  if (flat) {
    const ground = hslHex(h, 75, 86);
    return (
      <div data-photo-frame className={`relative grid place-items-center overflow-hidden ${className}`} style={{ background: ground, ...style }}>
        <svg viewBox="0 0 24 24" className="relative h-1/2 w-1/2" fill={hslHex(h, 70, 96)} stroke={legibleOn(hslHex(h, 40, 30), ground)} strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 8h14l-1 12H6L5 8Z" />
          <path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" />
        </svg>
        {children}
      </div>
    );
  }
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
  /* the photo that could not be loaded (it then shows the placeholder with its bag); one that failed before the page's code
     ran is found when its element is reached */
  const [failed, setFailed] = useState("");
  const broken = useCallback((el: HTMLImageElement | null) => {
    if (el && el.complete && el.naturalWidth === 0 && !!el.currentSrc) {
      el.style.display = "none";
      setFailed(url);
    }
  }, [url]);
  return (
    <NoPhoto hue={hue} flat={flat} className={className} loading={!!url && failed !== url}>
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={url} ref={broken} {...pic} alt={alt} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async" onError={(e) => { e.currentTarget.style.display = "none"; setFailed(url); }} className={`absolute inset-0 h-full w-full object-cover ${imgClassName}`} style={imgStyle} />
      )}
    </NoPhoto>
  );
}
