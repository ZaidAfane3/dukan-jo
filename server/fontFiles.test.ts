import { describe, expect, it } from "vitest";
import { facesIn, filesOf } from "./fontFiles";

const ARABIC = "U+6??,U+750-77F", LATIN = "U+??,U+131", EXT = "U+100-2BA,U+20A0-20AB";
const face = (family: string, weight: string, range: string, file: string, style = "normal") =>
  `@font-face{font-family:${family};font-style:${style};font-weight:${weight};font-display:swap;src:url(../media/${file}.woff2)format("woff2");unicode-range:${range}}`;
const css = [
  face("Readex Pro", "160 700", ARABIC, "readex-ar"),
  face("Readex Pro", "160 700", EXT, "readex-ext"),
  face("Readex Pro", "160 700", LATIN, "readex-la"),
  "@font-face{font-family:Readex Pro Fallback;src:local(Arial);ascent-override:92.3%}",
  face("Almarai", "700", ARABIC, "almarai-bold"),
  face("Almarai", "400", ARABIC, "almarai-ar"),
  face("Cormorant Garamond", "400", LATIN, "cormorant-slanted", "italic"),
  face("Cormorant Garamond", "400", LATIN, "cormorant-la"),
  face("Amiri", "400", ARABIC, "amiri-ar"),
  face("Amiri", "400", LATIN, "amiri-la"),
].join("");
const of = (...f: string[]) => f.map((x) => `/_next/static/media/${x}.woff2`);

describe("the files a page asks for early", () => {
  const faces = facesIn(css);
  it("are its own font's plain letters, Arabic and Latin", () => expect(filesOf(faces, "readex")).toEqual(of("readex-ar", "readex-la")));
  it("a font with Arabic letters only takes the Latin ones from Readex Pro, as the store does", () => expect(filesOf(faces, "almarai")).toEqual(of("almarai-ar", "readex-la")));
  it("the elegant font is two families, upright", () => expect(filesOf(faces, "elegant")).toEqual(of("amiri-ar", "cormorant-la")));
  it("none when the build's styles are not there", () => expect(filesOf([], "cairo")).toEqual([]));
});
