/* The discount form's Save: a discount changed or deleted in another tab while the form was open, names that are only
   signs, and chosen products deleted since (23 Dec 2026) */
import { describe, expect, it } from "vitest";
import { blank, validate, withSaved } from "./DiscountsPage";
import { priceDiscounts } from "./discounts";
import { discountWords } from "./discountsContent";
import { cleanCoupon, type Coupon } from "./records";

const c = (x: object = {}): Coupon => cleanCoupon({ id: "a", type: 0, name: "", code: "SAVE10", kind: "percent", value: 10, active: true, used: 2, ...x }) as Coupon;

describe("withSaved", () => {
  it("switched off in another tab: his edit is kept and it stays off", () => {
    expect(withSaved([c({ active: false })], c({ value: 15 }))).toEqual([c({ value: 15, active: false })]);
  });
  it("switched on in another tab: it stays on", () => {
    expect(withSaved([c()], c({ value: 15, active: false }))[0].active).toBe(true);
  });
  it("its uses are the list's: counted, or given back, while the form was open", () => {
    expect(withSaved([c({ used: 5, usedOnline: 3 })], c())[0]).toMatchObject({ used: 5, usedOnline: 3 });
    const back = withSaved([c({ used: 0 })], c({ used: 1, usedOnline: 1 }))[0];
    expect(back.used).toBe(0);
    expect(back).not.toHaveProperty("usedOnline");
  });
  it("deleted in another tab: his edits bring it back once, the others untouched", () => {
    const other = c({ id: "b", code: "OTHER" });
    const once = withSaved([other], c({ value: 15 }));
    expect(once.map((x) => x.id)).toEqual(["a", "b"]);
    expect(withSaved(once, c({ value: 20 })).map((x) => [x.id, x.value])).toEqual([["a", 20], ["b", 10]]);
  });
  it("deleted there and its code given to a new one: the form refuses the code", () => {
    const d = { ...blank("order"), id: "a", code: "SAVE10", value: "5" };
    expect(validate(d, [c({ id: "new" })], discountWords.en).code).toBe(discountWords.en.errDup);
  });
});

describe("an automatic discount's name", () => {
  const err = (title: string) => validate({ ...blank("order"), method: "auto", title, value: "5" }, [], discountWords.ar).title;
  it("is refused when nothing of it would be kept, or one letter", () => {
    for (const t of ["", "  ", "<<", "<>", "\u200b\u200b", "\u200f\u200f", "<a"]) expect(err(t), JSON.stringify(t)).toBe(discountWords.ar.errTitle);
  });
  it("whatever the form takes is kept", () => {
    for (const t of ["عيد", "Eid", "<Eid>", "10"]) {
      expect(err(t)).toBeUndefined();
      expect(cleanCoupon({ id: "x", method: "auto", name: t, kind: "percent", value: 5 })).not.toBeNull();
    }
  });
});

describe("chosen products deleted since", () => {
  it("stay chosen, and count again only when the product is back", () => {
    const x = c({ method: "auto", name: "Eid", code: "", dtype: "prod", applies: "prods", picks: [1, 2] });
    const off = (ids: number[]) => priceDiscounts({ list: [x], lines: ids.map((id) => ({ id, qty: 1, price: 10 })), delivery: false, fee: null, customer: null }).discount;
    expect(off([3])).toBe(0);
    expect(off([1, 3])).toBe(1);
    expect(off([1, 2])).toBe(2);
  });
  it("are said in both languages", () => {
    expect([1, 2].map(discountWords.en.gonePicks)).toEqual(["1 deleted product", "2 deleted products"]);
    expect([1, 2, 3].map(discountWords.ar.gonePicks)).toEqual(["منتج محذوف واحد", "منتجان محذوفان", expect.stringContaining("منتجات محذوفة")]);
  });
});
