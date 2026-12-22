/* Edge cases of the records a merchant saves (components/records.ts): coupons and their checks, orders read back from
   storage (old, broken or changed by hand), amounts and counts as typed, and dates in Jordan time. */
import { describe, expect, it } from "vitest";
import {
  checkCoupon, cleanCoupon, cleanInvoice, cleanOrder, cleanProduct, cleanReminder, count, countCouponUse, couponDates, couponProblems, mergeUsedOnline, money,
  nextOrderEnded, orderMatches, parseList, productCategories, productProblems, storeTime, storeToday, taxNumber, time, typedCount, typedMoney, type Coupon,
} from "./records";
import { inBin } from "./safeOrder";
import { countShop } from "@/server/shops";
import { productsIn, productsWithin } from "@/server/plans";

const TODAY = "2026-12-17";
const coupon = (x: Partial<Coupon> = {}): Coupon => ({
  id: "c1", type: 0, name: "", code: "SAVE10", kind: "percent", value: 10, minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, ...x,
});

describe("a product in the bin", () => {
  it("only a deletedAt that holds something counts, the same for the limit, Diwan's count and the pages", () => {
    const p = { id: 1, name: "P", price: 5, quantity: 1 };
    const list = [p, ...[null, 0, "", false].map((deletedAt, i) => ({ ...p, id: i + 2, deletedAt })), { ...p, id: 9, deletedAt: 1_760_000_000_000 }];
    const inStore = list.slice(0, 5);
    expect(list.filter((x) => !inBin(x as { deletedAt?: unknown }))).toEqual(inStore);
    expect(list.map((x) => cleanProduct(x)?.deletedAt)).toEqual([undefined, undefined, undefined, undefined, undefined, 1_760_000_000_000]);
    expect(productsIn(JSON.stringify(list))).toBe(5);
    expect(countShop(new Map([["seen-products", JSON.stringify(list)]])).product_count).toBe(5);
    /* products sent with deletedAt 0 are held like any other over the limit */
    const held = productsWithin(JSON.stringify([p]), JSON.stringify(inStore), 3);
    expect(held?.held).toBe(2);
    expect(productsIn(held!.value)).toBe(3);
  });
});

describe("amounts and counts", () => {
  it("money: 0 to 1,000,000 JOD with at most 3 decimals, or null", () => {
    expect(money(0)).toBe(0);
    expect(money("12.5")).toBe(12.5);
    expect(money(1_000_000)).toBe(1_000_000);
    for (const bad of [-0.001, 1_000_000.001, "1e3", NaN, Infinity, null, undefined, "", "12,5", 1.0001]) expect(money(bad), String(bad)).toBeNull();
  });

  it("count: whole numbers, decimals cut down, negatives and junk give the fallback", () => {
    expect(count(1.9)).toBe(1);
    expect(count("12")).toBe(12);
    expect(count(-1)).toBe(0);
    expect(count(NaN, 3)).toBe(3);
    expect(count(2_000_000)).toBe(0);
    expect(count(5, 0, 100, 10)).toBe(0);
  });

  it("typedMoney / typedCount: what a price or count box keeps while typing", () => {
    expect(typedMoney("١٢٫٥٠")).toBe("12.50");
    expect(typedMoney("-5")).toBe("5");
    expect(typedMoney("0007.1234")).toBe("7.123");
    expect(typedMoney("1.2.3")).toBe("1.23");
    expect(typedMoney("9".repeat(40))).toHaveLength(10);
    expect(typedMoney("")).toBe("");
    expect(typedCount("1.5")).toBe("1");
    expect(typedCount("٠٠٣")).toBe("3");
    expect(typedCount("50", 10)).toBe("10");
    expect(typedCount("abc")).toBe("");
  });

  it("time: a real date between 2000 and 2100 in ms, else the fallback", () => {
    expect(time(Date.UTC(2026, 11, 17), 0)).toBe(Date.UTC(2026, 11, 17));
    for (const bad of [0, -1, 1e20, NaN, "2026-12-17", null]) expect(time(bad, 7), String(bad)).toBe(7);
  });

  it("taxNumber: digits only, Arabic digits made Latin, at most 15", () => {
    expect(taxNumber("١٢٣-456 abc")).toBe("123456");
    expect(taxNumber("9".repeat(40))).toHaveLength(15);
    expect(taxNumber(12345)).toBe("");
  });
});

describe("Jordan time", () => {
  it("storeToday / storeTime are in Amman time (UTC+3), not the server's", () => {
    /* 22:30 UTC on 16 Dec is already 01:30 on 17 Dec in Amman */
    const t = new Date("2026-12-16T22:30:00Z");
    expect(storeToday(t)).toBe("2026-12-17");
    expect(storeTime(t)).toBe("01:30");
    /* midnight is 00:00, never 24:00 */
    expect(storeTime(new Date("2026-12-16T21:00:00Z"))).toBe("00:00");
  });

  it("an unknown time zone falls back to UTC instead of crashing", () => {
    const t = new Date("2026-12-16T22:30:00Z");
    expect(storeToday(t, "Mars/Base")).toBe("2026-12-16");
    expect(storeTime(t, "Mars/Base")).toBe("22:30");
  });

  it("couponDates: both days count, hours on the first and last day", () => {
    expect(couponDates({ start: "", end: "" }, TODAY, "12:00")).toBe("now");
    expect(couponDates({ start: TODAY, end: TODAY }, TODAY, "23:59")).toBe("now");
    expect(couponDates({ start: "2026-12-18", end: "" }, TODAY, "12:00")).toBe("soon");
    expect(couponDates({ start: "", end: "2026-12-16" }, TODAY, "12:00")).toBe("ended");
    expect(couponDates({ start: TODAY, startT: "09:00", end: "" }, TODAY, "08:59")).toBe("soon");
    expect(couponDates({ start: "", end: TODAY, endT: "09:00" }, TODAY, "09:01")).toBe("ended");
  });

  it("nextOrderEnded: counts its days from its start (or the day it was made), both included", () => {
    expect(nextOrderEnded({ type: 3, validDays: 1, start: TODAY }, TODAY)).toBe(false);
    expect(nextOrderEnded({ type: 3, validDays: 1, start: TODAY }, "2026-12-18")).toBe(true);
    /* across a month and a year end */
    expect(nextOrderEnded({ type: 3, validDays: 15, from: TODAY }, "2026-12-31")).toBe(false);
    expect(nextOrderEnded({ type: 3, validDays: 15, from: TODAY }, "2027-01-01")).toBe(true);
    /* not a next-order coupon, no days, or no usable date: never ended */
    expect(nextOrderEnded({ type: 0, validDays: 1, start: "2020-01-01" }, TODAY)).toBe(false);
    expect(nextOrderEnded({ type: 3, validDays: 0, start: "2020-01-01" }, TODAY)).toBe(false);
    expect(nextOrderEnded({ type: 3, validDays: 5, start: "17/12/2026" }, TODAY)).toBe(false);
  });
});

describe("coupons", () => {
  it("cleanCoupon refuses one without an id or a valid code, and cleans every field it keeps", () => {
    expect(cleanCoupon({})).toBeNull();
    expect(cleanCoupon({ id: "x", code: "ab" })).toBeNull();
    expect(cleanCoupon({ id: "x", code: "خصم10" })).toBeNull();
    expect(cleanCoupon({ id: "x", method: "auto", name: "   " })).toBeNull();
    const c = cleanCoupon({ id: "x", code: "save10", value: 250, limit: -3, used: "7", start: "2026-02-30", startT: "25:00", cities: ["Amman", "Gaza", "<b>"], picks: [1, 1, -2, 1.5, "3"], comb: { prod: "yes", order: true }, name: "<b>عيد</b>" });
    expect(c).toMatchObject({ code: "SAVE10", value: 100, limit: 0, used: 7, start: "", picks: [1], cities: ["Amman"], comb: { order: true }, name: "bعيد/b" });
    expect(c).not.toHaveProperty("startT");
  });

  it("couponProblems names every problem", () => {
    const base = { type: 0 as const, name: "", code: "SAVE10", kind: "fixed" as const, value: 30, minOrder: 20, start: "2026-12-20", end: "2026-12-19", limit: 0, validDays: 0 };
    expect(couponProblems(base, ["save10"], "", TODAY)).toEqual(["dup", "overMin", "dates"]);
    expect(couponProblems({ ...base, code: "x", kind: "percent", value: 0, minOrder: 0, start: "", end: "" }, [], "", TODAY)).toEqual(["code", "value"]);
    expect(couponProblems({ ...base, kind: "percent", value: 100.5, minOrder: 0, start: "", end: "" }, [], "", TODAY)).toEqual(["percent"]);
    expect(couponProblems({ ...base, value: -1, minOrder: 0, start: "", end: "" }, [], "", TODAY)).toEqual(["value"]);
    expect(couponProblems({ ...base, kind: "percent", value: 10, minOrder: 2_000_000, start: "", end: "" }, [], "", TODAY)).toEqual(["min"]);
    expect(couponProblems({ ...base, minOrder: 0, start: "", end: "2026-12-16" }, [], "", TODAY)).toEqual(["past"]);
    /* an expired coupon can be edited without moving its end date */
    expect(couponProblems({ ...base, minOrder: 0, start: "", end: "2026-12-16" }, [], "2026-12-16", TODAY)).toEqual([]);
    expect(couponProblems({ ...base, type: 3, minOrder: 0, start: "", end: "", validDays: 366 }, [], "", TODAY)).toEqual(["days"]);
  });

  it("checkCoupon: any case and spaces, refusals in order, never more than the subtotal", () => {
    expect(checkCoupon(" save 10 ", [coupon()], 33.333, TODAY)).toMatchObject({ ok: true, discount: 3.333 });
    expect(checkCoupon(12345, [coupon()], 10, TODAY)).toEqual({ ok: false, why: "unknown" });
    expect(checkCoupon(undefined, [coupon()], 10, TODAY)).toEqual({ ok: false, why: "unknown" });
    expect(checkCoupon("SAVE10", [coupon({ active: false })], 10, TODAY)).toEqual({ ok: false, why: "off" });
    expect(checkCoupon("SAVE10", [coupon({ limit: 1, used: 1 })], 10, TODAY)).toEqual({ ok: false, why: "usedUp" });
    expect(checkCoupon("SAVE10", [coupon({ minOrder: 10.001 })], 10, TODAY)).toEqual({ ok: false, why: "min" });
    expect(checkCoupon("SAVE10", [coupon({ kind: "fixed", value: 50 })], 12.5, TODAY)).toMatchObject({ ok: true, discount: 12.5 });
    expect(checkCoupon("SAVE10", [coupon({ kind: "shipping", value: 0 })], 12.5, TODAY)).toMatchObject({ ok: true, discount: 0, freeDelivery: true });
    expect(checkCoupon("SAVE10", [], 0, TODAY)).toEqual({ ok: false, why: "unknown" });
  });

  it("countCouponUse: one more use (or one given back, never below 0), other coupons untouched", () => {
    const list: unknown[] = [{ code: "SAVE10", used: 0 }, { code: "OTHER", used: 3 }, { code: "SAVE10", method: "auto", used: 0 }, null];
    const once = countCouponUse(list, "save10");
    expect(once[0]).toEqual({ code: "SAVE10", used: 1 });
    expect(once[1]).toBe(list[1]);
    expect(once[2]).toBe(list[2]);
    expect(countCouponUse(list, "SAVE10", { by: -1 })[0]).toEqual({ code: "SAVE10", used: 0 });
    expect(countCouponUse(list, "")).toEqual(list);
  });

  it("mergeUsedOnline: the merchant's copy ends on the server's count of online uses", () => {
    const stored = [{ id: "a", usedOnline: 5 }];
    expect(mergeUsedOnline([{ id: "a", used: 2, usedOnline: 1 }], stored)).toEqual([{ id: "a", used: 6, usedOnline: 5 }]);
    /* uses given back on the server since */
    expect(mergeUsedOnline([{ id: "a", used: 2, usedOnline: 3 }], [{ id: "a", usedOnline: 0 }])).toEqual([{ id: "a", used: 0 }]);
    /* new in his copy: kept as it is; junk entries kept as they are */
    expect(mergeUsedOnline([{ id: "b", used: 1 }, null, 7], stored)).toEqual([{ id: "b", used: 1 }, null, 7]);
  });
});

describe("orders read back from storage", () => {
  it("cleanOrder: no id, no order; markup, bad status, bad pay and broken lines are cleaned", () => {
    expect(cleanOrder({})).toBeNull();
    expect(cleanOrder({ id: -1 })).toBeNull();
    expect(cleanOrder({ id: 1.5 })).toBeNull();
    const o = cleanOrder({
      id: 5, customer: "<img src=x onerror=alert(1)>", phone: "+962 79<script>", total: "12.5", status: "hacked",
      items: [{ name: "<b>Bag</b>", qty: -4, price: 3 }, { name: "", qty: 1, price: 1 }, { name: "x", qty: 1, price: -1 }],
      city: "Amman<script>", pay: "bitcoin", created: 1e20,
    });
    expect(o).toMatchObject({ id: 5, customer: "img src=x onerror=alert(1)", phone: "+962 79", total: 12.5, status: "pending", pay: "cash", created: 0 });
    expect(o?.items).toEqual([{ name: "bBag/b", qty: 1, price: 3 }]);
    expect(o).not.toHaveProperty("city");
  });

  it("cleanOrder keeps Arabic names, Arabic cities and emoji notes", () => {
    const o = cleanOrder({ id: 9, customer: "سارة 🌸", city: "عمّان", note: "الباب الأزرق\nالطابق ٢", created: Date.UTC(2026, 11, 17) });
    expect(o).toMatchObject({ customer: "سارة 🌸", city: "عمّان", note: "الباب الأزرق\nالطابق ٢" });
  });

  it("cleanOrder: a missing name shows a dash; a very long one is cut", () => {
    expect(cleanOrder({ id: 1 })?.customer).toBe("-");
    expect(cleanOrder({ id: 1, customer: "x".repeat(5000) })?.customer).toHaveLength(60);
  });

  it("orderMatches: a phone found however it is typed, empty search matches all", () => {
    const o = { id: 12, customer: "Ahmad", phone: "+962791234567", email: "a@b.co" };
    for (const q of ["079 123", "٠٧٩١٢٣", "+962 791", "#12", "AHM", "   ", "a@b"]) expect(orderMatches(o, q), q).toBe(true);
    for (const q of ["Sara", "99"]) expect(orderMatches(o, q), q).toBe(false);
  });

  it("parseList: broken JSON or anything that is not a list gives an empty list", () => {
    for (const raw of ["{bad", "null", '"x"', "42", "", null]) expect(parseList(raw, cleanCoupon)).toEqual([]);
    expect(parseList('[{"id":"a","code":"ABC"}, 5, null, {"id":"b"}]', cleanCoupon).map((c) => c.id)).toEqual(["a"]);
  });
});

describe("products and reminders", () => {
  it("productProblems: name, price, sale, picture and quantity", () => {
    expect(productProblems({ name: " ", price: null, sale: null, quantity: null })).toEqual(["name", "price", "images", "quantity"]);
    expect(productProblems({ name: "Bag", price: 10, sale: 10, quantity: 1, images: ["data:image/png;base64,AA"] })).toEqual(["sale"]);
    expect(productProblems({ name: "Bag", price: 10, sale: null, quantity: -1, images: ["javascript:alert(1)"] })).toEqual(["images", "quantity"]);
    expect(productProblems({ name: "حقيبة", price: 0, sale: null, quantity: null, unlimited: true, images: ["/media/abcdefghijklmnopqrstuvwx"] })).toEqual([]);
    expect(productProblems({ name: "Shirt", price: 5, sale: null, quantity: 0, kind: "clothing", sizes: [{ name: " ", quantity: 3 }], images: ["/media/abcdefghijklmnopqrstuvwx"] })).toEqual(["sizes"]);
  });

  it("cleanProduct: a sale not below the price is no sale; categories once, at most 10", () => {
    const p = cleanProduct({ id: 3, name: "Bag", price: 10, sale: 12, categories: ["A", "a ", "A", ...Array.from({ length: 20 }, (_, i) => `c${i}`)], images: ["https://evil.com/x.png", "/media/abcdefghijklmnopqrstuvwx"] });
    expect(p?.sale).toBeNull();
    expect(p?.images).toEqual(["/media/abcdefghijklmnopqrstuvwx"]);
    expect(p?.categories).toHaveLength(10);
    expect(cleanProduct({ id: 0 })).toBeNull();
  });

  it("productCategories reads an old single category too", () => {
    expect(productCategories({ category: "  نسائي " })).toEqual(["نسائي"]);
    expect(productCategories({})).toEqual([]);
  });

  it("cleanReminder needs an id, a name and 1..999", () => {
    expect(cleanReminder({ id: 1, name: "Cart", amount: 0 })).toBeNull();
    expect(cleanReminder({ id: 1, name: "", amount: 5 })).toBeNull();
    expect(cleanReminder({ id: 1, name: "Cart", amount: 5, discount: 200 })).toMatchObject({ discount: 0 });
  });

  it("cleanOrder: a deleted order keeps why it was deleted, cleaned; anything else leaves it out", () => {
    expect(cleanOrder({ id: 1, status: "cancelled", deletedWhy: " Test\u200b order " })?.deletedWhy).toBe("Test order");
    expect(cleanOrder({ id: 1, status: "cancelled", deletedWhy: "   " })).not.toHaveProperty("deletedWhy");
    expect(cleanOrder({ id: 1, status: "cancelled", deletedWhy: 5 })).not.toHaveProperty("deletedWhy");
  });

  it("cleanInvoice: unknown values give the defaults; pictures only real picture data or /media", () => {
    const inv = cleanInvoice({ primaryColor: "red;x", watermarkImage: "javascript:alert(1)", stampImage: "data:image/svg+xml;base64,AA", logoSize: 500, storeName: "<b>X</b>" });
    expect(inv.watermarkImage).toBe("");
    expect(inv.stampImage).toBe("");
    expect(inv.logoSize).toBeLessThanOrEqual(100);
    expect(inv.storeName).toBe("bX/b");
    expect(() => cleanInvoice(null)).not.toThrow();
    expect(() => cleanInvoice("x")).not.toThrow();
  });
});
