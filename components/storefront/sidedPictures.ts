import { PICTURE_WIDTHS } from "../pictureSizes";
import type { StorefrontConfig } from "./config";

/* Some pictures of the themes come twice, turned to the side the words leave free: "x-ar.jpg" beside "x-en.jpg" (or "x.jpg"
   beside one of them). The theme is put in the store once, in the language of the merchant's dashboard, while each visitor
   reads it in his own: the picture of his language is drawn. A picture the merchant uploaded is never one of these. */
const has = (f: string) => f in PICTURE_WIDTHS;

/** The picture as the visitor's language needs it (any other picture: as it is) */
export function sidedPicture(url: string, lang: "en" | "ar"): string {
  if (!url.startsWith("/demo/") || !url.endsWith(".jpg")) return url;
  const name = url.slice(0, -4).replace(/-(en|ar)$/, "");
  /* an only child ("bench-ar" with no other) stays */
  const own = `${name}-${lang}.jpg`, other = `${name}-${lang === "ar" ? "en" : "ar"}.jpg`, plain = `${name}.jpg`;
  if (has(own)) return own;
  return url === other && has(plain) ? plain : url;
}

/** The blocks with every such picture turned to the visitor's language. A block with none of them stays the same object. */
export function sidedBlocks(sections: StorefrontConfig["sections"], lang: "en" | "ar"): StorefrontConfig["sections"] {
  const turn = <T,>(v: T): T => {
    if (typeof v === "string") return sidedPicture(v, lang) as T;
    if (!v || typeof v !== "object") return v;
    let changed = false;
    const each = (x: unknown) => {
      const y = turn(x);
      if (y !== x) changed = true;
      return y;
    };
    const out = Array.isArray(v) ? v.map(each) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, each(x)]));
    return changed ? (out as T) : v;
  };
  return turn(sections);
}
