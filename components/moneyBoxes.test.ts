/* An amount past what is kept (records.ts MAX_MONEY) is said under its box, never saved as none; and the search looks
   through every product. */
import { describe, expect, it } from "vitest";
import { blank, validate } from "./discountDraft";
import { discountWords } from "./discountsContent";
import { productIndex } from "./GlobalSearch";
import { cleanCoupon, MAX_MONEY } from "./records";

describe.each(["en", "ar"] as const)("discount amounts (%s)", (lang) => {
  const w = discountWords[lang];
  const order = { ...blank("order"), code: "SAVE10", value: "5" };
  const cases: [string, string, Parameters<typeof validate>[0]][] = [
    ["the fixed value", "value", { ...order, vKind: "fix" }],
    ["the minimum order", "minAmt", { ...order, min: "amt" }],
    ["the delivery cap", "cap", { ...blank("ship"), code: "SHIP10", capOn: true }],
    ["buy amount", "buyAmt", { ...blank("bxgy"), code: "BUY10", buyBy: "amt" }],
    ["get for", "getVal", { ...blank("bxgy"), code: "BUY10", getKind: "each" }],
  ];
  it.each(cases)("%s", (_, k, d) => {
    expect(validate({ ...d, [k]: String(MAX_MONEY + 1) }, [], w)[k]).toBe(w.errTooBig);
    expect(validate({ ...d, [k]: String(MAX_MONEY) }, [], w)[k]).toBeUndefined();
    expect(validate({ ...d, [k]: "0" }, [], w)[k]).toBe(k === "value" ? w.errValue : w.errAmount);
    expect(validate({ ...d, [k]: "" }, [], w)[k]).toBeTruthy();
  });
  it("a percentage keeps its own words", () => {
    expect(validate({ ...order, value: "101" }, [], w).value).toBe(w.errPct);
    expect(validate({ ...order, value: "0" }, [], w).value).toBe(w.errValue);
  });
});

it("why it matters: the saved discount drops an amount over the limit", () => {
  const c = cleanCoupon({ id: "1", type: 0, name: "", code: "SAVE10", kind: "fixed", value: 5, minOrder: MAX_MONEY + 1, start: "", end: "", limit: 0, used: 0, active: true });
  expect(c?.minOrder ?? 0).toBe(0);
});

it("the search finds a product past the 500th, never a deleted one", () => {
  const list = Array.from({ length: 2000 }, (_, i) => ({ id: i + 1, name: `Mug ${i + 1}`, ...(i === 1998 ? { deletedAt: 1 } : {}) }));
  const found = productIndex(list);
  expect(found).toHaveLength(1999);
  expect(found.some((p) => p.hay.includes("mug 2000"))).toBe(true);
  expect(found.some((p) => p.hay === "mug 1999")).toBe(false);
});
