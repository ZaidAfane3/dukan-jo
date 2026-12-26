import { describe, expect, it } from "vitest";
import { invoiceCarrier } from "./invoiceCarrier";

const seen = { mode: "seen", name: "" };
const own = { mode: "own", name: "Fast Co" };
const of = (o: Partial<Parameters<typeof invoiceCarrier>[0]>, s: Parameters<typeof invoiceCarrier>[1], L: "ar" | "en" = "en") => invoiceCarrier({ pickup: false, ...o }, s, L);

describe("the invoice's courier comes from the order", () => {
  it("its own way wins over the store's setting today", () => {
    expect(of({ shipBy: "own" }, seen)).not.toMatch(/Bastah/);
    expect(of({ shipBy: "own" }, own)).toBe("Fast Co");
    expect(of({ shipBy: "dukkan" }, own)).toBe("Bastah Ship");
    expect(of({ shipBy: "dukkan" }, own, "ar")).toBe("شحن بسطة");
    expect(of({ shipBy: "none" }, seen)).toBeUndefined();
    expect(of({ shipBy: "pickup" }, seen)).toBe(of({ pickup: true }, seen));
  });
  it("an old order with no way kept goes by the setting", () => {
    expect(of({}, seen)).toBe("Bastah Ship");
    expect(of({ shipBy: null }, own)).toBe("Fast Co");
    expect(of({}, null)).toBeUndefined();
  });
  it("one added by hand never says Bastah Ship", () => {
    for (const shipBy of [undefined, "own", "dukkan"]) expect(of({ hand: true, shipBy }, seen) ?? "").not.toMatch(/Bastah/);
  });
});
