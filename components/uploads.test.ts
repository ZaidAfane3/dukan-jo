/* Uploaded files checked from their bytes (components/safe.ts checkImageBytes, the same rule the server runs): the real
   kind whatever the name says, size and pixel limits, cut-off files, SVG with scripts, and thousands of random or
   broken files that must never crash or hang the check. */
import { describe, expect, it } from "vitest";
import { checkImageBytes, imageRules, imageSize, isComplete, jpegEnd, looksLikeSvg, uploadProblemFor } from "./safe";

const bytes = (...parts: (number[] | string)[]) => new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? Array.from(p, (c) => c.charCodeAt(0)) : p)));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

/** A PNG of w x h (its header and an IEND mark: enough for the checks, which never open the picture) */
const png = (w: number, h: number) => bytes([0x89], "PNG\r\n\x1a\n", be32(13), "IHDR", be32(w), be32(h), [8, 6, 0, 0, 0], be32(0), be32(0), "IEND", be32(0));
/** A GIF of w x h with one frame of fw x fh */
const gif = (w: number, h: number, fw = w, fh = h) => bytes("GIF89a", [w & 255, w >> 8, h & 255, h >> 8, 0, 0, 0], [0x2c, 0, 0, 0, 0, fw & 255, fw >> 8, fh & 255, fh >> 8, 0], [2, 1, 0, 0], [0x3b]);

describe("checkImageBytes", () => {
  it("a real PNG is taken with its size", () => {
    expect(checkImageBytes(png(800, 600), imageRules.storeImage)).toEqual({ kind: "png", animated: false, w: 800, h: 600 });
  });

  it("an empty file, text, an HTML page or a program are refused", () => {
    expect(checkImageBytes(new Uint8Array(), imageRules.storeImage)).toEqual({ problem: "empty" });
    for (const fake of [bytes("hello"), bytes("<html><script>alert(1)</script></html>"), bytes("MZ\x90\x00"), bytes([0x7f], "ELF"), bytes([0])]) {
      expect(checkImageBytes(fake, imageRules.storeImage)).toEqual({ problem: "type" });
    }
  });

  it("an SVG (it can carry scripts) is never kept on the server; the designer only takes it to redraw it", () => {
    const svg = bytes('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>');
    expect(looksLikeSvg(svg)).toBe(true);
    expect(checkImageBytes(svg, imageRules.storeImage)).toEqual({ problem: "type" });
    expect(checkImageBytes(svg, imageRules.picture)).toEqual({ kind: "svg", animated: false });
    /* a huge SVG is refused even where SVG is taken */
    expect(checkImageBytes(bytes("<svg>", "x".repeat(300_000), "</svg>"), imageRules.picture)).toEqual({ problem: "size" });
  });

  it("an SVG is known by its tag, whatever comes before it; a file full of comments is read at once", () => {
    for (const [head, is] of [["<!-- a --> \n<!---->\n<!DOCTYPE svg PUBLIC \"x\">", true], ['\xef\xbb\xbf <?xml version="1.0"?> <!-- <svg -->', true], ["<!-- never closed ", false], ["<p>", false], ["<!---->".repeat(100), true]] as const) expect(looksLikeSvg(bytes(`${head}<svg>`))).toBe(is);
    const from = performance.now();
    expect(looksLikeSvg(bytes("<!---->".repeat(24), "x"))).toBe(false);
    expect(looksLikeSvg(bytes("<!---->".repeat(146), "x"))).toBe(false);
    expect(performance.now() - from).toBeLessThan(100);
  });

  it("a kind the place does not take: a PDF as a store picture, a video as a logo", () => {
    expect(checkImageBytes(bytes("%PDF-1.7\n", "%%EOF"), imageRules.storeImage)).toEqual({ problem: "type" });
    expect(checkImageBytes(bytes([0, 0, 0, 0x18], "ftypmp42", [0, 0, 0, 0]), imageRules.logo)).toEqual({ problem: "type" });
    /* an iPhone HEIC photo starts like an MP4: not a video */
    expect(checkImageBytes(bytes([0, 0, 0, 0x18], "ftypheic", [0, 0, 0, 0]), imageRules.storeBackground)).toEqual({ problem: "type" });
  });

  it("a cut-off PNG is refused as broken", () => {
    const whole = png(10, 10);
    expect(checkImageBytes(whole.subarray(0, whole.length - 12), imageRules.storeImage)).toEqual({ problem: "broken" });
  });

  it("too many pixels, or a zero side, are refused", () => {
    expect(checkImageBytes(png(10_001, 10), imageRules.storeImage)).toEqual({ problem: "dimensions" });
    expect(checkImageBytes(png(9000, 9000), imageRules.storeImage)).toEqual({ problem: "dimensions" });
    expect(checkImageBytes(png(0, 10), imageRules.storeImage)).toEqual({ problem: "broken" });
  });

  it("a tiny GIF whose frame reaches far past its screen is measured by its frame (memory bomb)", () => {
    expect(imageSize(gif(1, 1, 12_000, 12_000))).toEqual({ w: 12_000, h: 12_000 });
    expect(checkImageBytes(gif(1, 1, 12_000, 12_000), imageRules.storeImage)).toEqual({ problem: "dimensions" });
    expect(checkImageBytes(gif(100, 100), imageRules.storeImage)).toMatchObject({ kind: "gif", animated: true, w: 100, h: 100 });
  });

  it("a file bigger than the place's limit is refused for its size", () => {
    const big = new Uint8Array(imageRules.storeImage.max + 1);
    big.set(png(10, 10));
    expect(checkImageBytes(big, imageRules.storeImage)).toEqual({ problem: "size" });
  });

  it("thousands of random and broken files: never a crash, never a hang", () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const heads = [png(5, 5).subarray(0, 24), bytes("GIF89a"), bytes([0xff, 0xd8, 0xff]), bytes("RIFF\0\0\0\0WEBPVP8X"), bytes("%PDF-"), bytes([0, 0, 0, 0], "ftypisom"), bytes([0x1a, 0x45, 0xdf, 0xa3]), bytes("<svg")];
    const t = Date.now();
    for (let n = 0; n < 3000; n++) {
      const head = heads[n % heads.length];
      const b = new Uint8Array(head.length + Math.floor(rnd() * 400));
      b.set(head);
      for (let i = head.length; i < b.length; i++) b[i] = Math.floor(rnd() * 256);
      for (const rule of [imageRules.storeImage, imageRules.storeBackground, imageRules.picture, imageRules.proof]) {
        expect(() => checkImageBytes(b, rule)).not.toThrow();
      }
      expect(() => jpegEnd(b)).not.toThrow();
      expect(() => isComplete(b, "jpeg")).not.toThrow();
    }
    expect(Date.now() - t).toBeLessThan(10_000);
  });
});

describe("what the merchant is told", () => {
  it("the real kinds and limits of the place, in Arabic and English", () => {
    expect(uploadProblemFor("type", imageRules.invoice, "en")).toBe("This file type isn't accepted. Use PNG or JPG.");
    expect(uploadProblemFor("type", imageRules.invoice, "ar")).toBe("نوع هذا الملف غير مقبول. استخدم PNG أو JPG.");
    expect(uploadProblemFor("size", imageRules.logo, "en")).toContain("SVG max 200 KB");
    expect(uploadProblemFor("broken", imageRules.logo, "ar")).toBe("هذا الملف تالف أو غير مكتمل. جرّب نسخة أخرى.");
  });
});
