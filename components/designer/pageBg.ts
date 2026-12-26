/* The page background while he goes between «لون خلفية الصفحة» and «إرفاق خلفية»: the file stays attached under the color,
   with what it is (`was`), so choosing it again brings a video back as a video whatever its name is. */

import type { StorefrontConfig } from "../storefront/config";

type Background = StorefrontConfig["pageBackground"];

export function switchPageBg(bg: Background, to: "color" | "file"): Background {
  if (to === "color") return bg.kind === "none" ? bg : { ...bg, kind: "none", was: bg.kind };
  if (bg.kind !== "none" || !bg.media) return bg;
  /* saved before `was` was kept: told from the file's name, as it always was */
  return { ...bg, kind: bg.was ?? (/\.(mp4|webm)$/i.test(bg.name) ? "video" : "image"), was: undefined };
}
