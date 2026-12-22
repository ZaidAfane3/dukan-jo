/* Edge cases of the checkout's discount maths (components/discounts.ts): real JOD amounts with fils, zero, negative and
   huge numbers, codes typed oddly (lower case, spaces, Arabic digits), dates and hours in Jordan time, who the customer
   is, categories named in either language, and empty / one / very many cart lines. */
import { describe, expect, it } from "vitest";
import { ALL_FEATURES, countDiscountUses, freeDeliveryShown, legacyFreeDelivery, priceDiscounts, runningNextCoupon, sentDiscounts, type DiscountInput } from "./discounts";
import { publicDiscounts } from "@/server/storeOrders";
import type { Coupon } from "./records";
import { anyCategoryOf, type CategoryItem } from "./storefront/categories";

const TODAY = "2026-12-17";
const NOW = "12:00";

/** A coupon with every field at its starting value, then `x` */
const coupon = (x: Partial<Coupon> = {}): Coupon => ({
  id: "c1", type: 0, name: "", code: "SAVE10", kind: "percent", value: 10, minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, ...x,
});
const run = (x: Partial<DiscountInput>) =>
  priceDiscounts({ list: [], lines: [], delivery: false, fee: null, customer: null, today: TODAY, now: NOW, ...x });

describe("priceDiscounts: money maths", () => {
  it("an empty cart with no discounts takes nothing off", () => {
    const r = run({});
    expect(r).toMatchObject({ applied: [], coupon: null, refusal: null, discount: 0, freeDelivery: false });
  });

  it("10% of 33.333 JOD is 3.333 (to the fils, never 3.33)", () => {
    const r = run({ list: [coupon()], code: "SAVE10", lines: [{ id: 1, qty: 3, price: 11.111 }] });
    expect(r.discount).toBe(3.333);
    expect(r.orderOff).toBe(3.333);
    expect(r.applied).toEqual([{ id: "c1", code: "SAVE10", name: "", dtype: "order", amount: 3.333 }]);
  });

  it("half a fils goes up: 50% of 1.005 is 0.503", () => {
    const r = run({ list: [coupon({ value: 50 })], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 1.005 }] });
    expect(r.discount).toBe(0.503);
  });

  it("a fixed amount bigger than the cart never makes the total negative", () => {
    const r = run({ list: [coupon({ kind: "fixed", value: 50 })], code: "SAVE10", lines: [{ id: 1, qty: 2, price: 7.5 }] });
    expect(r.discount).toBe(15);
  });

  it("100% off is the whole cart, and no more", () => {
    const r = run({ list: [coupon({ value: 100 })], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 0.001 }] });
    expect(r.discount).toBe(0.001);
  });

  it("a huge cart (1,000,000 JOD) at 50% is 500,000 exactly", () => {
    const r = run({ list: [coupon({ value: 50 })], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 1_000_000 }] });
    expect(r.discount).toBe(500_000);
  });

  it("lines with zero or negative quantity are left out of the sums", () => {
    const r = run({ list: [coupon()], code: "SAVE10", lines: [{ id: 1, qty: 0, price: 100 }, { id: 2, qty: -3, price: 100 }, { id: 3, qty: 1, price: 20 }] });
    expect(r.discount).toBe(2);
  });

  it("a zero-price cart takes nothing off and does not crash", () => {
    const r = run({ list: [coupon({ kind: "fixed", value: 5 })], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 0 }] });
    expect(r.discount).toBe(0);
  });

  it("a percent off products takes it off the chosen products only", () => {
    const c = coupon({ dtype: "prod", value: 20, picks: [2] });
    const r = run({ list: [c], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 10 }, { id: 2, qty: 2, price: 12.345 }] });
    /* 20% of 24.69 */
    expect(r.productOff).toBe(4.938);
    expect(r.orderOff).toBe(0);
  });

  it("an amount off each piece is never more than the piece", () => {
    const c = coupon({ dtype: "prod", kind: "fixed", value: 99, picks: [1] });
    const r = run({ list: [c], code: "SAVE10", lines: [{ id: 1, qty: 3, price: 2.5 }] });
    expect(r.productOff).toBe(7.5);
  });

  it("very many lines (2,000) are priced quickly and exactly", () => {
    const lines = Array.from({ length: 2000 }, (_, i) => ({ id: i + 1, qty: 1, price: 0.1 }));
    const t = Date.now();
    const r = run({ list: [coupon()], code: "SAVE10", lines });
    expect(Date.now() - t).toBeLessThan(2000);
    expect(r.discount).toBe(20);
  });
});

describe("priceDiscounts: the typed code", () => {
  it("is found whatever its case, spaces or Arabic digits", () => {
    const list = [coupon({ code: "EID2026" })];
    for (const typed of ["eid2026", " EID 2026 ", "eid٢٠٢٦", "EID۲۰۲۶"]) {
      const r = run({ list, code: typed, lines: [{ id: 1, qty: 1, price: 10 }] });
      expect(r.coupon?.id, typed).toBe("c1");
    }
  });

  it("an unknown, empty, emoji or script-like code is refused as unknown (never a crash)", () => {
    const list = [coupon()];
    for (const typed of ["NOPE", "🎁🎁🎁", "<script>alert(1)</script>", "خصم", "A".repeat(10_000), "'; DROP TABLE coupons;--"]) {
      const r = run({ list, code: typed, lines: [{ id: 1, qty: 1, price: 10 }] });
      expect(r.refusal, typed).toBe("unknown");
      expect(r.discount).toBe(0);
    }
    expect(run({ list, code: "", lines: [{ id: 1, qty: 1, price: 10 }] }).refusal).toBeNull();
  });

  it("is refused when switched off, used up, before its start or after its end (Jordan dates, both days count)", () => {
    const lines = [{ id: 1, qty: 1, price: 10 }];
    expect(run({ list: [coupon({ active: false })], code: "SAVE10", lines }).refusal).toBe("off");
    expect(run({ list: [coupon({ limit: 3, used: 3 })], code: "SAVE10", lines }).refusal).toBe("usedUp");
    expect(run({ list: [coupon({ start: "2026-12-18" })], code: "SAVE10", lines }).refusal).toBe("soon");
    expect(run({ list: [coupon({ end: "2026-12-16" })], code: "SAVE10", lines }).refusal).toBe("ended");
    expect(run({ list: [coupon({ start: TODAY, end: TODAY })], code: "SAVE10", lines }).coupon).not.toBeNull();
  });

  it("goes by its hours on its first and last day", () => {
    const lines = [{ id: 1, qty: 1, price: 10 }];
    const c = coupon({ start: TODAY, startT: "18:00", end: TODAY, endT: "20:00" });
    expect(run({ list: [c], code: "SAVE10", lines, now: "17:59" }).refusal).toBe("soon");
    expect(run({ list: [c], code: "SAVE10", lines, now: "18:00" }).coupon).not.toBeNull();
    expect(run({ list: [c], code: "SAVE10", lines, now: "20:01" }).refusal).toBe("ended");
  });

  it("its minimum: 24.999 does not reach 25, 25 does", () => {
    const c = coupon({ minOrder: 25 });
    expect(run({ list: [c], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 24.999 }] }).refusal).toBe("min");
    expect(run({ list: [c], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 25 }] }).discount).toBe(2.5);
  });

  it("new-customers-only and once-per-customer codes are refused for the wrong customer", () => {
    const lines = [{ id: 1, qty: 1, price: 10 }];
    expect(run({ list: [coupon({ who: "new" })], code: "SAVE10", lines, customer: { orders: 1, used: [] } }).refusal).toBe("customer");
    expect(run({ list: [coupon({ who: "back" })], code: "SAVE10", lines, customer: { orders: 0, used: [] } }).refusal).toBe("customer");
    expect(run({ list: [coupon({ oneEach: true })], code: "SAVE10", lines, customer: { orders: 2, used: ["c1"] } }).refusal).toBe("customer");
    /* not known yet (the cart before he types his mobile): shown, the server decides */
    expect(run({ list: [coupon({ who: "new" })], code: "SAVE10", lines, customer: null }).coupon).not.toBeNull();
  });

  it("a next-order coupon's prefix and an automatic discount can never be typed", () => {
    const lines = [{ id: 1, qty: 1, price: 10 }];
    expect(run({ list: [coupon({ type: 3, code: "THANKS", validDays: 30 })], code: "THANKS", lines }).refusal).toBe("unknown");
    expect(run({ list: [coupon({ method: "auto", name: "Eid", code: "EID" })], code: "EID", lines }).refusal).toBe("unknown");
  });

  it("a kind Bastah switched off in Diwan is refused", () => {
    const r = run({ list: [coupon()], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 10 }], features: { ...ALL_FEATURES, order: false } });
    expect(r.refusal).toBe("unknown");
  });

  it("a free-delivery code is refused for its minimum, and kept for pickup only while the order is not being placed", () => {
    const fd = coupon({ kind: "shipping", value: 0, minOrder: 30 });
    const lines = [{ id: 1, qty: 1, price: 20 }];
    expect(run({ list: [fd], code: "SAVE10", lines, delivery: true, fee: 3 }).refusal).toBe("min");
    const ok = run({ list: [fd], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 40 }], delivery: true, fee: 3 });
    expect(ok.freeDelivery).toBe(true);
    expect(ok.applied[0].amount).toBe(3);
    /* pickup: the code waits for the cart, nothing off; placing the order drops it */
    expect(run({ list: [fd], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 40 }], delivery: false, fee: 3 }).coupon).not.toBeNull();
    expect(run({ list: [fd], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 40 }], delivery: false, fee: 3, placing: true }).coupon).toBeNull();
  });
});

describe("priceDiscounts: automatic discounts", () => {
  it("two order discounts that don't combine: only the one saving the most", () => {
    const a = coupon({ id: "a", method: "auto", name: "Ten", code: "", value: 10 });
    const b = coupon({ id: "b", method: "auto", name: "Five JOD", code: "", kind: "fixed", value: 5 });
    const r = run({ list: [a, b], lines: [{ id: 1, qty: 1, price: 100 }] });
    expect(r.applied.map((x) => x.id)).toEqual(["a"]);
    expect(r.discount).toBe(10);
  });

  it("two that tick each other's kind both apply, the second on what is left", () => {
    const a = coupon({ id: "a", method: "auto", name: "Ten", code: "", dtype: "prod", value: 10, picks: [1], comb: { order: true } });
    const b = coupon({ id: "b", method: "auto", name: "Order", code: "", dtype: "order", value: 10, comb: { prod: true } });
    const r = run({ list: [a, b], lines: [{ id: 1, qty: 1, price: 100 }] });
    expect(r.productOff).toBe(10);
    expect(r.orderOff).toBe(9);
    expect(r.discount).toBe(19);
  });

  it("a discount for new customers is reported as 'not for' a returning one", () => {
    const a = coupon({ id: "a", method: "auto", name: "Welcome", code: "", who: "new" });
    const r = run({ list: [a], lines: [{ id: 1, qty: 1, price: 50 }], customer: { orders: 3, used: [] } });
    expect(r.notFor).toEqual(["a"]);
    expect(r.discount).toBe(0);
  });

  it("free delivery only to its cities (Arabic or English city name) and under its fee cap", () => {
    const fd = coupon({ id: "fd", method: "auto", name: "Free", code: "", kind: "shipping", value: 0, cities: ["Amman"], cap: 3 });
    const lines = [{ id: 1, qty: 1, price: 10 }];
    expect(run({ list: [fd], lines, delivery: true, city: "Amman", fee: 3 }).freeDelivery).toBe(true);
    expect(run({ list: [fd], lines, delivery: true, city: "عمّان", fee: 3 }).freeDelivery).toBe(true);
    expect(run({ list: [fd], lines, delivery: true, city: "Irbid", fee: 3 }).freeDelivery).toBe(false);
    expect(run({ list: [fd], lines, delivery: true, city: "Amman", fee: 3.001 }).freeDelivery).toBe(false);
    /* the store confirms the fee (null): a capped offer can't promise it */
    expect(run({ list: [fd], lines, delivery: true, city: "Amman", fee: null }).freeDelivery).toBe(false);
  });

  it("buy 2 get 1: with 2 X and 1 Z, Z is free", () => {
    const c = coupon({ id: "b", method: "auto", name: "B2G1", code: "", dtype: "bxgy", buyPicks: [1, 2], getPicks: [1, 2], buyQty: 2, getQty: 1 });
    const r = run({ list: [c], lines: [{ id: 1, qty: 2, price: 10 }, { id: 2, qty: 1, price: 4.5 }] });
    expect(r.productOff).toBe(4.5);
  });

  it("buy X get Y at a percent: the percent taken once on the got pieces' total, as a product discount does", () => {
    const lines = [{ id: 1, qty: 2, price: 10 }, { id: 2, qty: 2, price: 7.25 }];
    const b = coupon({ id: "b", method: "auto", name: "B1G1", code: "", dtype: "bxgy", buyPicks: [1], getPicks: [2], buyQty: 1, getQty: 1, getKind: "pct", getVal: 15 });
    const p = coupon({ id: "p", method: "auto", name: "P", code: "", dtype: "prod", kind: "percent", value: 15, picks: [2] });
    /* 15% of 2 × 7.250 = 14.500 is 2.175, not 2 × 1.088 = 2.176 */
    expect(run({ list: [b], lines }).productOff).toBe(2.175);
    expect(run({ list: [p], lines }).productOff).toBe(2.175);
    /* 3 got pieces at 0.105, half off: 0.315 × 50% = 0.158 (not 3 × 0.053 = 0.159) */
    const half = coupon({ id: "h", method: "auto", name: "H", code: "", dtype: "bxgy", buyPicks: [1], getPicks: [2], buyQty: 1, getQty: 3, getKind: "pct", getVal: 50 });
    expect(run({ list: [half], lines: [{ id: 1, qty: 1, price: 10 }, { id: 2, qty: 3, price: 0.105 }] }).productOff).toBe(0.158);
    /* 100%: never more than the got pieces are worth */
    const all = coupon({ id: "a", method: "auto", name: "A", code: "", dtype: "bxgy", buyPicks: [1], getPicks: [2], buyQty: 1, getQty: 1, getKind: "pct", getVal: 100 });
    expect(run({ list: [all], lines: [{ id: 1, qty: 1, price: 10 }, { id: 2, qty: 1, price: 7.25 }] }).productOff).toBe(7.25);
  });

  it("buy X get Y with nothing to get, or a cap of once per order", () => {
    const c = coupon({ id: "b", method: "auto", name: "B1G1", code: "", dtype: "bxgy", buyPicks: [1], getPicks: [2], buyQty: 1, getQty: 1, perOrder: 1 });
    expect(run({ list: [c], lines: [{ id: 1, qty: 5, price: 10 }] }).productOff).toBe(0);
    expect(run({ list: [c], lines: [{ id: 1, qty: 5, price: 10 }, { id: 2, qty: 5, price: 3 }] }).productOff).toBe(3);
  });
});

describe("anyCategoryOf", () => {
  const list: CategoryItem[] = [
    { id: "w", ar: "نسائي", en: "Women" },
    { id: "d", ar: "فساتين", en: "Dresses", main: "w" },
  ];
  it("no picked categories, or blank names: never", () => {
    expect(anyCategoryOf(["Women"], undefined, list)).toBe(false);
    expect(anyCategoryOf(["Women"], [], list)).toBe(false);
    expect(anyCategoryOf(["", "   "], ["Women"], list)).toBe(false);
    expect(anyCategoryOf([], ["Women"], list)).toBe(false);
  });
  it("the same category by either language, any case and spaces", () => {
    expect(anyCategoryOf(["نسائي"], ["women"], list)).toBe(true);
    expect(anyCategoryOf(["  WOMEN "], ["نسائي"], list)).toBe(true);
    expect(anyCategoryOf(["Men"], ["Women"], list)).toBe(false);
  });
  it("a product in a sub-category is in its main category", () => {
    expect(anyCategoryOf(["فساتين"], ["Women"], list)).toBe(true);
    /* but not the other way round */
    expect(anyCategoryOf(["Women"], ["Dresses"], list)).toBe(false);
  });
  it("works without a list (the sample store)", () => {
    expect(anyCategoryOf(["Women"], ["women"], undefined)).toBe(true);
  });
  it("a product discount on categories covers a product named in the other language", () => {
    const c = coupon({ dtype: "prod", applies: "cats", cats: ["Women"], value: 50 });
    const r = run({ list: [c], code: "SAVE10", lines: [{ id: 1, qty: 1, price: 30, cats: ["فساتين"] }, { id: 2, qty: 1, price: 30, cats: ["Men"] }], catList: list });
    expect(r.productOff).toBe(15);
  });
});

describe("the old free delivery offer and the uses count", () => {
  it("legacyFreeDelivery reads only a real saved offer", () => {
    for (const raw of [null, undefined, 0, "on", [], [{ on: true }], { on: false }, { on: true, moved: true }]) expect(legacyFreeDelivery(raw)).toBeNull();
    expect(legacyFreeDelivery({ on: true, min: 12.3456 })?.minOrder).toBe(12.346);
    for (const min of [-5, 0, NaN, Infinity, "30"]) expect(legacyFreeDelivery({ on: true, min })?.minOrder).toBe(25);
  });

  it("sentDiscounts: the cart gives the old offer exactly as the server does, with a named one beside it", () => {
    const old = legacyFreeDelivery({ on: true, min: 30 })!;
    const named: Coupon = { ...old, id: "b", name: "Ship", minOrder: 50 };
    const server = publicDiscounts([old, named], ALL_FEATURES);
    const cart = sentDiscounts(JSON.parse(JSON.stringify(server)));
    expect(cart.map((c) => c.id)).toEqual(["free-delivery", "b"]);
    for (const price of [29.999, 30, 40, 60]) {
      const input: DiscountInput = { list: [old, named], lines: [{ id: 1, qty: 1, price, cats: [] }], delivery: true, city: "Amman", fee: 3, customer: null };
      const mine = priceDiscounts({ ...input, list: cart });
      expect(mine.freeDelivery).toBe(price >= 30);
      expect(mine.freeDelivery).toBe(priceDiscounts(input).freeDelivery);
      expect(mine.discount).toBe(priceDiscounts(input).discount);
    }
  });

  it("sentDiscounts: anything broken is left out, a switched off old offer too", () => {
    for (const x of [null, undefined, "x", {}, [null, 3, [], {}, { id: "a", method: "auto", name: "" }, { id: "free-delivery", active: false, minOrder: 30 }]]) expect(sentDiscounts(x)).toEqual([]);
  });

  it("countDiscountUses: +1 and back, never below 0, other entries untouched", () => {
    const list: unknown[] = [{ id: "a", used: 0 }, null, "x", { id: "b", used: 5 }, { id: "a2", used: -4 }];
    expect(countDiscountUses(list, ["a"], { by: -1 })[0]).toEqual({ id: "a", used: 0 });
    expect(countDiscountUses(list, ["b"])[3]).toEqual({ id: "b", used: 6 });
    expect(countDiscountUses(list, ["a2"])[4]).toEqual({ id: "a2", used: 1 });
    expect(countDiscountUses(list, [])).toEqual(list);
    expect(countDiscountUses(list, ["b"], { online: true })[3]).toEqual({ id: "b", used: 6, usedOnline: 1 });
  });

  it("freeDeliveryShown: the lowest running offer for everyone, or off", () => {
    const fd = (x: Partial<Coupon>) => coupon({ method: "auto", name: "F", code: "", kind: "shipping", value: 0, ...x });
    expect(freeDeliveryShown([], ALL_FEATURES, TODAY, NOW)).toEqual({ on: false, min: 25 });
    expect(freeDeliveryShown([fd({ id: "1", minOrder: 40 }), fd({ id: "2", minOrder: 20 }), fd({ id: "3", minOrder: 5, cities: ["Amman"] })], ALL_FEATURES, TODAY, NOW)).toEqual({ on: true, min: 20 });
    expect(freeDeliveryShown([fd({ minOrder: 20, end: "2026-01-01" })], ALL_FEATURES, TODAY, NOW).on).toBe(false);
  });

  it("runningNextCoupon: only a switched-on next-order coupon inside its dates and not used up", () => {
    const n = (x: Partial<Coupon>) => coupon({ type: 3, code: "THANKS", validDays: 30, ...x });
    expect(runningNextCoupon([], ALL_FEATURES)).toBeNull();
    expect(runningNextCoupon([n({ active: false })], ALL_FEATURES)).toBeNull();
    expect(runningNextCoupon([n({ limit: 1, used: 1 })], ALL_FEATURES)).toBeNull();
    expect(runningNextCoupon([n({ id: "z" })], ALL_FEATURES)?.id).toBe("z");
  });
});

describe("priceDiscounts: a percent is taken once on its own lines' total, then shared by line value", () => {
  it("a 50% product discount on 2 x 0.105 takes 0.105 off whether the goods are on one line or two", () => {
    const c = coupon({ method: "auto", code: "", dtype: "prod", value: 50, picks: [7] });
    const two = run({ list: [c], lines: [{ id: 7, qty: 1, price: 0.105 }, { id: 7, qty: 1, price: 0.105 }] });
    const one = run({ list: [c], lines: [{ id: 7, qty: 2, price: 0.105 }] });
    expect(one.discount).toBe(0.105);
    expect(two.discount).toBe(0.105);
    /* the lines' parts add up to the discount exactly, the leftover fils on the first line on a tie */
    expect(two.lineOff).toEqual([0.053, 0.052]);
  });

  it("shares by line value: 10% of 3 lines 1.005 / 2.005 / 0.005 is 0.302, split 0.101 / 0.201 / 0 (the 2 leftover fils to the largest remainders)", () => {
    const c = coupon({ method: "auto", code: "", dtype: "prod", value: 10, picks: [1, 2, 3] });
    const r = run({ list: [c], lines: [{ id: 1, qty: 1, price: 1.005 }, { id: 9, qty: 1, price: 4 }, { id: 2, qty: 1, price: 2.005 }, { id: 3, qty: 1, price: 0.005 }] });
    expect(r.productOff).toBe(0.302);
    expect(r.lineOff).toEqual([0.101, 0, 0.201, 0]);
    expect(r.lineOff.reduce((a, b) => a + Math.round(b * 1000), 0)).toBe(302);
  });

  it("buy X get Y 'pct' over two got lines: 50% of 0.105 + 0.105 is 0.105, not 0.053 + 0.053", () => {
    const b = coupon({ method: "auto", code: "", dtype: "bxgy", buyPicks: [1], getPicks: [2, 3], buyQty: 1, getQty: 2, getKind: "pct", getVal: 50 });
    const r = run({ list: [b], lines: [{ id: 1, qty: 1, price: 5 }, { id: 2, qty: 1, price: 0.105 }, { id: 3, qty: 1, price: 0.105 }] });
    expect(r.productOff).toBe(0.105);
    expect(r.lineOff).toEqual([0, 0.053, 0.052]);
  });
});
