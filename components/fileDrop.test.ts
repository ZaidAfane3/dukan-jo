import { describe, expect, it } from "vitest";
import { accepts } from "./FileDrop";

describe("the kinds of file an upload box takes", () => {
  const f = (name: string, type: string) => ({ name, type });
  it("reads kinds, whole families and endings as the browser's picker does", () => {
    expect(accepts(f("a.png", "image/png"), "image/png,image/jpeg")).toBe(true);
    expect(accepts(f("a.PDF", "application/pdf"), "image/*, .pdf")).toBe(true);
    expect(accepts(f("a.webp", "image/webp"), "image/*")).toBe(true);
    expect(accepts(f("a.gif", "image/gif"), "image/png,image/jpeg")).toBe(false);
    expect(accepts(f("a.exe", ""), "image/*,.pdf")).toBe(false);
  });
  it("takes anything when no kind is asked for", () => {
    expect(accepts(f("a.exe", ""), "")).toBe(true);
  });
});
