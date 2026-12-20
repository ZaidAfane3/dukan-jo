import { describe, expect, it } from "vitest";
import { marksOf, mergeList } from "./listMerge";

/* A product's codes (one per size and colour) changed on two devices: merged code by code against the base (byField) */
const product = (skus: Record<string, string>, sizes = ["M", "L"]) => ({ id: 1, name: "Tee", sizes: sizes.map((n) => ({ name: n, quantity: 3 })), skus });
const merged = (base: object, mine: object, theirs: object) => {
  const marks = marksOf(JSON.stringify([base]))!;
  const out = mergeList("seen-products", marks, JSON.stringify([mine]), JSON.stringify([theirs]));
  return (JSON.parse(out!) as { skus: Record<string, string> }[])[0].skus;
};

describe("product codes changed on two devices", () => {
  const base = product({ "s:M": "M1", "s:L": "L1" });
  it("a code cleared on one side stays cleared, the other side's edit stays (whichever saves last)", () => {
    const a = product({ "s:L": "L1" });
    const b = product({ "s:M": "M1", "s:L": "L2" });
    expect(merged(base, a, b)).toEqual({ "s:L": "L2" });
    expect(merged(base, b, a)).toEqual({ "s:L": "L2" });
  });
  it("a code typed only on the other side is kept", () => {
    const a = product({ "s:M": "M1", "s:L": "L1", "c:7": "RED" });
    const b = product({ "s:M": "M9", "s:L": "L1" });
    expect(merged(base, b, a)).toEqual({ "s:M": "M9", "s:L": "L1", "c:7": "RED" });
  });
});

describe("the marks of product codes stay small", () => {
  it("1000 products with coloured codes: marks grow with the products, not their square", () => {
    const list = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, name: `P${i}`, skus: Object.fromEntries(Array.from({ length: 4 }, (_, j) => [`c:${i}x${j}abcd`, `C${i}-${j}`])) }));
    expect(JSON.stringify(marksOf(JSON.stringify(list))).length).toBeLessThan(200_000);
  });
});
