import { PICTURE_WIDTHS } from "./pictureSizes";

/* A picture in the size its box needs. A phone showing a store downloaded every photo at its full size (1200 to 2400
   pixels wide) for a box a third of that, and on a slow connection the cover came last. So a picture is offered in a
   few fixed widths (srcset), and the browser takes the smallest one that is still sharp for the box (`sizes`) and its
   screen:
   - Bastah's own pictures (the demo stores' photos, the theme screenshots): their WebP copies, made ahead of time by
     scripts/picture-sizes.mjs and listed in pictureSizes.ts. The picture's own address stays as it is (src), so saved
     designs and old browsers keep working.
   - A merchant's stored picture (/media/<id>): ?w=<width>, made once by the server and kept (server/mediaSizes.ts).
     Only these widths exist; any other ?w= is ignored, so nobody can make the server draw a picture in endless sizes.
     The file itself is the largest choice, for a box wider than the biggest copy.
   Anything else (picture data, another kind of address) is given as it is. */

/** The widths the server makes of a stored picture (app/media/[id]/route.ts): only these */
export const MEDIA_WIDTHS = [320, 640, 1280] as const;

const MEDIA = /^\/media\/[A-Za-z0-9_-]{24}$/;
/* A stored picture is kept at most 2400 pixels long (components/mediaRules.ts MEDIA_SIDE); its real width isn't known
   here, so the file itself is offered as this wide. The browser only takes it when even the 1280 copy is too small for
   the box (a wide banner or the zoomed product photo on a sharp computer screen; at most a whole-width picture on the
   largest phones with the sharpest screens), never for a card on a phone. */
const MEDIA_FILE_WIDTH = 2400;

/** The srcset of a picture, or undefined when it has no smaller copies */
export function pictureSrcSet(src: string | null | undefined): string | undefined {
  const url = typeof src === "string" ? src.trim() : "";
  if (!url) return undefined;
  const own = PICTURE_WIDTHS[url];
  if (own) {
    const stem = url.replace(/\.(jpe?g|webp|png)$/i, "");
    return own.map((w) => `${stem}.w${w}.webp ${w}w`).join(", ");
  }
  if (MEDIA.test(url)) return [...MEDIA_WIDTHS.map((w) => `${url}?w=${w} ${w}w`), `${url} ${MEDIA_FILE_WIDTH}w`].join(", ");
  return undefined;
}

/* How wide a picture's box is, for `sizes`. The store is never wider than 1180px (app/store, app/[slug]); a phone is
   below 768px. */
export const PIC_SIZES = {
  /** across the whole store (a cover, a wide banner) */
  full: "(min-width: 1180px) 1180px, 100vw",
  /** half the store on a computer, the whole width on a phone (a split cover's photo, two banners side by side) */
  half: "(min-width: 768px) 590px, 100vw",
  /** a tile or a small photo: a quarter of the store on a computer, half the screen on a phone (a product card's is cardSizes) */
  card: "(min-width: 768px) 300px, 50vw",
  /** the product page's big picture: half the store, drawn 1.6 times bigger under the mouse on a computer (ProductPage.tsx
      Gallery), so it asks for a copy that is still sharp at that size */
  zoom: "(min-width: 768px) 944px, 100vw",
  /** a small round picture or thumbnail */
  small: "160px",
  /** a dashboard list's tiny picture (30 to 60px): with "small" the sharpest phones took the 640 copy for a 48px box */
  thumb: "60px",
} as const;

/** How wide a product card is in a row of `cols` (ProductCard.tsx Grid, cardRows): the merchant picks 2, 3 or 4 columns, and
    a card in a row of two is twice as wide as the 300px a quarter needs, so it would have taken a copy too small and
    looked blurry. The store's content is 1180px less 32px each side (sectionBase.tsx `section`), cards 20px apart; a store
    narrower than 720px is a phone's (StorefrontTheme `compact`): the cards a row he chose for a phone (1 to 3, 2 when he
    chose none), each that share of the screen. */
export function cardSizes(cols: number): string {
  const n = Math.max(1, Math.round(cols) || 4);
  const gaps = 64 + (n - 1) * 20;
  return `(min-width: 1180px) ${Math.ceil((1180 - gaps) / n)}px, (min-width: 720px) calc((100vw - ${gaps}px) / ${n}), ${Math.round(100 / Math.min(n, 3))}vw`;
}

/** How wide a picture is in a row of `cols` equal columns across the store (Banners.tsx picture tiles), `span` of them wide
    (a big tile takes two): a tile in a row of three is 361px wide on a computer, and the 300px of PIC_SIZES.card made the
    browser take the 320px copy, so it looked soft. The store's content is 1180px less 32px each side; on a phone 16px. */
export function gridSizes(cols: number, span = 1): string {
  const n = Math.max(1, Math.round(cols) || 1);
  const part = Math.min(1, Math.max(1, span) / n);
  return `(min-width: 1180px) ${Math.ceil(1116 * part)}px, (min-width: 720px) calc((100vw - 64px) * ${part.toFixed(4)}), calc((100vw - 32px) * ${part.toFixed(4)})`;
}

/** src, srcSet and sizes for an <img>, to spread on it: `<img {...pictureProps(url, PIC_SIZES.card)} />` */
export function pictureProps(src: string, sizes: string): { src: string; srcSet?: string; sizes?: string } {
  const srcSet = pictureSrcSet(src);
  return srcSet ? { src, srcSet, sizes } : { src };
}
