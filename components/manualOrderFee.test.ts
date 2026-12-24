/* The hand-added order panel's delivery fee (components/OrderBoard.tsx ManualOrder): money is kept to the fils (3
   decimals), so the fee it starts from is written to the fils (never cut to 2 decimals), a fee typed with 3 decimals is
   accepted, and the total is added up in whole fils. */
import { describe, expect, it } from "vitest";
import { manualFeeText } from "./OrderBoard";
import { manualFeeOk, manualTotal } from "./store/manualOrder";

describe("hand-added order: the delivery fee to the fils", () => {
  it("starts from the fee written to the fils, not rounded to 2 decimals", () => {
    expect(manualFeeText(2.125)).toBe("2.125");
    expect(manualFeeText(1.005)).toBe("1.005");
    expect(manualFeeText(3)).toBe("3");
    expect(manualFeeText(2.5)).toBe("2.5");
    expect(manualFeeText(null)).toBe("");
  });

  it("accepts a fee with up to 3 decimals and refuses more", () => {
    expect(manualFeeOk("2.125")).toBe(true);
    expect(manualFeeOk("2.13")).toBe(true);
    expect(manualFeeOk("2")).toBe(true);
    expect(manualFeeOk(" 0.5 ")).toBe(true);
    expect(manualFeeOk("2.1255")).toBe(false);
    expect(manualFeeOk("1000")).toBe(false);
    expect(manualFeeOk("")).toBe(false);
    expect(manualFeeOk("1.")).toBe(false);
  });

  it("adds the total in whole fils", () => {
    expect(manualTotal([{ price: 10.1, qty: 3 }], 2.125)).toBe(32.425);
    expect(manualTotal([{ price: 0.1, qty: 1 }, { price: 0.2, qty: 1 }], 0)).toBe(0.3);
    expect(manualTotal([{ price: 4.333, qty: 3 }], 1.005)).toBe(14.004);
    expect(manualTotal([], 0)).toBe(0);
  });
});
