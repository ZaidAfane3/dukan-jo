import { describe, expect, it } from "vitest";
import { cmFunnelPath, sharePct } from "./campaignFunnel";

describe("cmFunnelPath", () => {
  /* the two funnels drawn in the owner's spec (Bastah-campaigns-prompt.md section 4) */
  it("draws the spec's sample funnels exactly", () => {
    expect(cmFunnelPath(38, 4.1)).toBe(
      "M0 0 H208.8 C259.2 0 259.2 19.8 309.6 19.8 H453.6 C504 19.8 504 29.5 554.4 29.5 H720 V34.5 H554.4 C504 34.5 504 44.2 453.6 44.2 H309.6 C259.2 44.2 259.2 64 208.8 64 H0 Z",
    );
    expect(cmFunnelPath(44, 2.6)).toBe(
      "M0 0 H208.8 C259.2 0 259.2 17.9 309.6 17.9 H453.6 C504 17.9 504 29.5 554.4 29.5 H720 V34.5 H554.4 C504 34.5 504 46.1 453.6 46.1 H309.6 C259.2 46.1 259.2 64 208.8 64 H0 Z",
    );
  });
  it("keeps the thin end at least 5 units tall", () => {
    expect(cmFunnelPath(10, 0)).toContain("H720 V34.5");
  });
});

describe("sharePct", () => {
  it("is whole from 10% and has one decimal below", () => {
    expect(sharePct(471, 1240)).toBe(38);
    expect(sharePct(51, 1240)).toBe(4.1);
    expect(sharePct(0, 500)).toBe(0);
  });
});
