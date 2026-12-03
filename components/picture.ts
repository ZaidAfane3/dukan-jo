import { PICTURE_WIDTHS } from "./pictureSizes";

/* A picture in the size its box needs. A phone showing a store downloaded every photo at its full size (1200 to 2400
   pixels wide) for a box a third of that, and on a slow connection the cover came last. So a picture is offered in a
   few fixed widths (srcset), and the browser takes the smallest one that is still sharp for the box (`sizes`) and its
   screen:
   - Dukkan's own pictures (the demo stores' photos, the theme screenshots): their WebP copies, made ahead of time by
     scripts/picture-sizes.mjs and listed in pictureSizes.ts. The picture's own address stays as it is (src), so saved
     designs and old browsers keep working.
   - A merchant's stored picture (/media/<id>): ?w=<width>, made once by the server and kept (server/mediaSizes.ts).
     Only these widths exist; any other ?w= is ignored, so nobody can make the server draw a picture in endless sizes.
   Anything else (picture data, another kind of address) is given as it is. */

/** The widths the server makes of a stored picture (app/media/[id]/route.ts): only these */
export const MEDIA_WIDTHS = [320, 640, 1280] as const;

const MEDIA = /^\/media\/[A-Za-z0-9_-]{24}$/;

/** The srcset of a picture, or undefined when it has no smaller copies */
export function pictureSrcSet(src: string | null | undefined): string | undefined {
  const url = typeof src === "string" ? src.trim() : "";
  if (!url) return undefined;
  const own = PICTURE_WIDTHS[url];
  if (own) {
    const stem = url.replace(/\.(jpe?g|webp)$/i, "");
    return own.map((w) => `${stem}.w${w}.webp ${w}w`).join(", ");
  }
  if (MEDIA.test(url)) return MEDIA_WIDTHS.map((w) => `${url}?w=${w} ${w}w`).join(", ");
  return undefined;
}

/* How wide a picture's box is, for `sizes`. The store is never wider than 1180px (app/store, app/[slug]); a phone is
   below 768px. */
export const PIC_SIZES = {
  /** across the whole store (a cover, a wide banner) */
  full: "(min-width: 1180px) 1180px, 100vw",
  /** half the store on a computer, the whole width on a phone (a split cover's photo, two banners side by side) */
  half: "(min-width: 768px) 590px, 100vw",
  /** a product card or a tile: a quarter of the store on a computer, half the screen on a phone */
  card: "(min-width: 768px) 300px, 50vw",
  /** a small round picture or thumbnail */
  small: "160px",
} as const;

/** src, srcSet and sizes for an <img>, to spread on it: `<img {...pictureProps(url, PIC_SIZES.card)} />` */
export function pictureProps(src: string, sizes: string): { src: string; srcSet?: string; sizes?: string } {
  const srcSet = pictureSrcSet(src);
  return srcSet ? { src, srcSet, sizes } : { src };
}
