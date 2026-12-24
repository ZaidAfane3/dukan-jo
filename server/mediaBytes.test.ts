/* The work for any file stays within a few times its size (server/mediaBytes.ts): files made to ask for far more than
   they hold, each of which kept the one server process busy for seconds to minutes. Each must be answered well inside
   SLOW, which is generous: they take under half a second here, so a slow machine passes too. Beside them, files like the
   ones phones and cameras write, still accepted and cleaned. */
import { describe, expect, it } from "vitest";
import { stripMetadata, stripPdf, videoLooksReal } from "./mediaBytes";

const SLOW = 5_000;
const MB = 1024 * 1024;
type Bytes = Uint8Array | number[] | string;
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const cat = (...p: Bytes[]) => Buffer.concat(p.map((x) => (typeof x === "string" ? Buffer.from(x, "latin1") : Buffer.from(x))));
const many = (unit: Bytes, size: number) => Buffer.alloc(Math.floor(size / cat(unit).length) * cat(unit).length, cat(unit));
const quick = <T>(f: () => T): T => {
  const t = performance.now();
  const out = f();
  expect(performance.now() - t).toBeLessThan(SLOW);
  return out;
};

/* ---------------- MP4 ---------------- */
const box = (type: string, ...body: Bytes[]) => cat(u32(cat(...body).length + 8), type, ...body);
const FTYP = box("ftyp", "isom", u32(0), "isom");
const trak = (handler: string, stbl: Bytes) => box("trak", box("mdia", box("hdlr", u32(0), u32(0), handler, new Uint8Array(13)), box("minf", stbl)));
/* sizes: one for all of the samples, or each its own */
const tables = (per: number, sizes: number[] | { count: number; each: number }, chunks: number[]) => {
  const fixed = Array.isArray(sizes) ? null : sizes;
  return box("stbl", box("stsc", u32(0), u32(1), u32(1), u32(per), u32(1)), box("stsz", u32(0), u32(fixed?.each ?? 0), u32(fixed?.count ?? (sizes as number[]).length), fixed ? [] : (sizes as number[]).flatMap(u32)), box("stco", u32(0), u32(chunks.length), chunks.flatMap(u32)));
};
/* tracks(at, room): where the mdat's bytes begin and how many there are */
const mp4 = (room: number, tracks: (at: number) => Uint8Array[]) => {
  const moov = (at: number) => box("moov", box("mvhd", new Uint8Array(100)), trak("vide", box("stbl")), ...tracks(at));
  const at = FTYP.length + moov(0).length + 8;
  return { file: cat(FTYP, moov(at), box("mdat", Buffer.alloc(room, 7))), at };
};

describe("MP4", () => {
  it("many small tracks all naming the whole video, one byte a sample, are refused at once", () => {
    const room = 20 * MB;
    const { file } = mp4(room, (at) => Array.from({ length: 2_000 }, () => trak("meta", tables(room, { count: room, each: 1 }, [at]))));
    expect(quick(() => videoLooksReal(file, "mp4") && stripMetadata(file, "mp4"))).toBe(null);
  });
  it("one metadata track of one size a sample is blanked whole, however many samples it says", () => {
    const { file, at } = mp4(20 * MB, (p) => [trak("meta", tables(10 * MB, { count: 10 * MB, each: 1 }, [p]))]);
    const out = quick(() => stripMetadata(file, "mp4")) as Uint8Array;
    expect(out.length).toBe(file.length);
    expect(out[at]).toBe(0);
    expect(out[at + 10 * MB - 1]).toBe(0);
    expect(out[at + 10 * MB]).toBe(7);
  });
  it("two metadata tracks as phones write them: exactly their own samples are blanked", () => {
    const { file, at } = mp4(100, (p) => [trak("meta", tables(2, [3, 4, 5, 6], [p + 10, p + 40])), trak("mdta", tables(1, { count: 2, each: 5 }, [p + 60, p + 70]))]);
    const out = stripMetadata(file, "mp4") as Uint8Array;
    const zero = Array.from(out.subarray(at, at + 100), (x, i) => (x === 0 ? i : -1)).filter((i) => i >= 0);
    const span = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
    expect(zero).toEqual([...span(10, 7), ...span(40, 11), ...span(60, 5), ...span(70, 5)]);
    expect(videoLooksReal(out, "mp4")).toBe(true);
  });
  it("a chunk table of millions of empty chunks is refused", () => {
    const stbl = box("stbl", box("stsc", u32(0), u32(0)), box("stsz", u32(0), u32(1), u32(0)), box("stco", u32(0), u32(5_000_000), Buffer.alloc(20_000_000)));
    const { file } = mp4(10, () => [trak("meta", stbl)]);
    expect(quick(() => stripMetadata(file, "mp4"))).toBe(null);
  });
});

/* ---------------- WebM ---------------- */
describe("WebM", () => {
  const size = (n: number) => [0x10 | ((n >>> 24) & 15), (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const webm = (...kids: Bytes[]) => cat([0x1a, 0x45, 0xdf, 0xa3, 0x87, 0x42, 0x82, 0x84], "webm", [0x18, 0x53, 0x80, 0x67], size(cat(...kids).length), ...kids);
  const TRACKS = [0x16, 0x54, 0xae, 0x6b, 0x85, 0xae, 0x83, 0x83, 0x81, 1];
  const CLUSTER = [0x1f, 0x43, 0xb6, 0x75, 0x80];
  it("a normal one is accepted, with thousands of clusters too; its tags are emptied", () => {
    const f = webm(TRACKS, [0x12, 0x54, 0xc3, 0x67, 0x84], "Amal", many(CLUSTER, 50_000));
    expect(videoLooksReal(f, "webm")).toBe(true);
    const out = Buffer.from(stripMetadata(f, "webm") as Uint8Array);
    expect(out.length).toBe(f.length);
    expect(out.includes("Amal")).toBe(false);
  });
  it("millions of empty elements, beside the video or inside its track, are refused", () => {
    expect(quick(() => videoLooksReal(webm(TRACKS, CLUSTER, many([0xec, 0x80], 20 * MB)), "webm"))).toBe(false);
    const inner = many([0x9c, 0x80], 20 * MB);
    const entry = cat([0xae], size(inner.length), inner);
    expect(quick(() => videoLooksReal(webm([0x16, 0x54, 0xae, 0x6b], size(entry.length), entry, CLUSTER), "webm"))).toBe(false);
  });
});

/* ---------------- pictures ---------------- */
describe("pictures of millions of tiny parts are refused, of thousands are kept", () => {
  const jpeg = (n: number) => cat([0xff, 0xd8], many([0xff, 0xdb, 0, 2], n * 4), [0xff, 0xda, 0, 2, 1, 0xff, 0xd9]);
  const png = (n: number) => cat([0x89], "PNG\r\n\x1a\n", many(cat(u32(0), "IDAT", u32(0)), n * 12), u32(0), "IEND", u32(0));
  const gif = (n: number) => cat("GIF89a", [1, 0, 1, 0, 0, 0, 0], many([0x21, 1, 0], n * 3), [0x3b]);
  const webp = (n: number) => { const c = many(cat("VP8 ", u32(0)), n * 8); const len = Buffer.alloc(4); len.writeUInt32LE(c.length + 4); return cat("RIFF", len, "WEBP", c); };
  it.each([["jpeg", jpeg, 2_500_000], ["png", png, 800_000], ["gif", gif, 3_300_000], ["webp", webp, 1_200_000]] as const)("%s", (kind, make, n) => {
    expect(quick(() => stripMetadata(make(n), kind))).toBe(null);
    const real = make(5_000);
    expect(Buffer.compare(stripMetadata(real, kind) as Uint8Array, real)).toBe(0);
  });
});

/* ---------------- PDF ---------------- */
describe("PDF", () => {
  const SIZE = 5 * MB;
  const pdf = (body: string) => Buffer.from(`%PDF-1.4\n${body}`.slice(0, SIZE - 6).padEnd(SIZE - 6, " ") + "\n%%EOF", "latin1");
  it("the author and the XMP of a normal one are blanked, its dates and length stay", () => {
    const xmp = "<x>Amal</x>".padEnd(400, " ");
    const f = Buffer.from(`%PDF-1.4\n1 0 obj << /Author (Amal) /Keywords [(a) (b)] /Title 4 0 R /CreationDate (D:2026) >> endobj\n4 0 obj (Secret) endobj\n2 0 obj << /Type /Metadata /Subtype /XML /Length 3 0 R >>\nstream\n${xmp}\nendstream endobj\n3 0 obj 400 endobj\n5 0 obj << /Metadata 2 0 R >> endobj\ntrailer << /Info 1 0 R >>\n%%EOF`, "latin1");
    const out = Buffer.from(stripPdf(f)).toString("latin1");
    expect(out.length).toBe(f.length);
    expect(out).not.toMatch(/Amal|Secret/);
    expect(out).toContain("D:2026");
  });
  it("copies of one object inside one another are not each read to the end", () => {
    const f = pdf(`/Info 1 0 R\n${"1 0 obj << /A (".repeat(512)}${"x".repeat(SIZE - 20_000)}${")>>".repeat(512)}`);
    expect(quick(() => stripPdf(f))).toBe(f);
  });
  it("streams that all say they end at the same far place are not each blanked", () => {
    const end = SIZE - 1_000;
    let body = `%PDF-1.4\n${Array.from({ length: 60 }, (_, k) => `/Metadata ${k + 1} 0 R `).join("")}`;
    for (let k = 1; k <= 60; k++) {
      const head = (n: number) => `${k} 0 obj<</Subtype/XML/Length ${String(n).padStart(8, "0")}>>stream\n`;
      body += `${head(end - body.length - head(0).length)}endstream `;
    }
    const f = Buffer.alloc(SIZE, 32);
    f.write(body, "latin1");
    f.write("endstream", end, "latin1");
    expect(quick(() => stripPdf(f))).toBe(f);
  });
  it("a list of millions of numbers, and hundreds of thousands of objects, are left alone", () => {
    const list = pdf(`/Info 1 0 R\n1 0 obj <</A [${"0 ".repeat(2_600_000)}`);
    expect(quick(() => stripPdf(list))).toBe(list);
    const objects = pdf(`/Info 1 0 R\n${"1 0 obj ".repeat(650_000)}`);
    expect(quick(() => stripPdf(objects))).toBe(objects);
  });
});
