/** src, srcSet and sizes for a picture of the website, kept in public/landing only in the widths it was made in
    ("<name>-<width>.webp"), so a phone takes a small one. Not in picture.ts: the website would then carry the list of the
    demo stores' pictures too. */
export function landingPicture(name: string, widths: readonly number[], sizes: string): { src: string; srcSet: string; sizes: string } {
  return { src: `${name}-${widths[widths.length - 1]}.webp`, srcSet: widths.map((w) => `${name}-${w}.webp ${w}w`).join(", "), sizes };
}
