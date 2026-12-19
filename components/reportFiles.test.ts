import { describe, expect, it } from "vitest";
import { absoluteFontUrls } from "./reportFiles";

const SHEET = "http://localhost:3000/_next/static/css/app.css";

describe("absoluteFontUrls (the PDF report's font)", () => {
  it("turns the stylesheet's ../media/ addresses into whole ones under /_next/static/media/", () => {
    const rule = `@font-face { font-family: "Readex Pro"; src: url("../media/abc123-s.p.woff2") format("woff2"); unicode-range: U+600-6FF; }`;
    const out = absoluteFontUrls(rule, SHEET);
    expect(out).toContain(`url("http://localhost:3000/_next/static/media/abc123-s.p.woff2")`);
    expect(out).not.toContain("../media/");
    expect(out).toContain(`format("woff2")`);
  });

  it("handles unquoted and single-quoted urls and several in one rule", () => {
    const rule = `@font-face { src: url(../media/a.woff2) format("woff2"), url('../media/b.woff') format("woff"); }`;
    const out = absoluteFontUrls(rule, SHEET);
    expect(out).toContain(`url("http://localhost:3000/_next/static/media/a.woff2")`);
    expect(out).toContain(`url("http://localhost:3000/_next/static/media/b.woff")`);
  });

  it("leaves whole addresses and data: fonts as they are", () => {
    const rule = `@font-face { src: url("https://cdn.example/x.woff2"), url(data:font/woff2;base64,AAAA); }`;
    const out = absoluteFontUrls(rule, SHEET);
    expect(out).toContain(`url("https://cdn.example/x.woff2")`);
    expect(out).toContain("url(data:font/woff2;base64,AAAA)");
  });
});
