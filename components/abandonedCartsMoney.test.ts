/* The Abandoned carts page writes amounts as the Abandoned carts file does, to the fils (audit round 3, finding 41):
   it used to round them to 2 decimals ("14.48" on the page, "14.475" in the file). */
import { describe, expect, it } from "vitest";
import { money } from "./AbandonedCarts";

describe("Abandoned carts page money", () => {
  it("keeps the fils: 14.475 and 1.005, never 14.48 or 1.01", () => {
    expect(money(14.475)).toBe("14.475");
    expect(money(1.005)).toBe("1.005");
  });
  it("still two decimals for whole and tens-of-fils amounts, thousands with commas", () => {
    expect(money(22)).toBe("22.00");
    expect(money(18.5)).toBe("18.50");
    expect(money(1250.5)).toBe("1,250.50");
    expect(money(0)).toBe("0.00");
  });
  it("an open value summed from floats has no binary noise", () => {
    expect(money(0.1 + 0.2)).toBe("0.30");
  });
});
