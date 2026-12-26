import { describe, expect, it } from "vitest";
import { pressDepth, releaseFrames } from "./pressMotion";

describe("the press of a button", () => {
  it("is deeper for an icon and lighter for a wide button", () => {
    expect(pressDepth(36)).toBe(0.96);
    expect(pressDepth(120)).toBe(0.97);
    expect(pressDepth(400)).toBe(0.985);
    expect(pressDepth(0)).toBe(0.97);
  });
  it("comes back from the pressed size to full size without going past it", () => {
    const f = releaseFrames(0.96);
    expect(f[0]).toBeCloseTo(0.96);
    expect(f[f.length - 1]).toBe(1);
    f.forEach((x, i) => {
      expect(x).toBeLessThanOrEqual(1);
      if (i) expect(x).toBeGreaterThan(f[i - 1]);
    });
  });
});
