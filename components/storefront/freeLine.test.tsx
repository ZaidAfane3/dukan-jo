/* The free delivery amount the store says (the cart's line and bar, a code's minimum, the product page): only one that
   really gets free delivery (components/discounts.ts moreForFree) */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ALL_FEATURES, legacyCoupon, moreForFree, priceDiscounts, type DiscountInput } from "../discounts";
import type { Coupon } from "../records";
import { CartPanel } from "./Cart";
import { defaultConfig } from "./config";
import { ProductPage, type Ctx, type Sells } from "./sections";

const coupon = (x: Partial<Coupon>): Coupon => ({ id: "c", type: 0, name: "Sale", code: "", kind: "percent", value: 10, minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, method: "auto", dtype: "order", ...x }) as Coupon;
const free = (x: Partial<Coupon> = {}) => coupon({ id: "f", type: 1, name: "Free", kind: "shipping", dtype: "ship", value: 0, minOrder: 20, ...x });
const both = { comb: { prod: true, order: true, ship: true } } as Partial<Coupon>;
const input = (list: Coupon[], price: number, code?: string): DiscountInput => ({ list, code, lines: price ? [{ id: 1, qty: 1, price }] : [], delivery: true, city: "", fee: 3, customer: null, features: ALL_FEATURES, today: "2026-12-23", now: "12:00" });
const more = (list: Coupon[], price: number) => moreForFree(input(list, price), 20);

describe("moreForFree", () => {
  it("no other discount: what is missing, and 0 once it has it", () => {
    expect([more([free()], 0), more([free()], 18), more([free()], 20), more([free()], 50)]).toEqual([20, 2, 0, 0]);
    expect(more([legacyCoupon(20, true)], 12.5)).toBe(7.5);
  });
  it("20% off that doesn't combine keeps it away at any amount: none is promised", () => {
    for (const p of [0, 14, 18, 24, 25, 50]) expect(more([coupon({ value: 20 }), free()], p), String(p)).toBeNull();
  });
  it("10% off that doesn't combine: free from 20, where delivery is worth more", () => {
    expect(more([coupon({}), free()], 18)).toBe(2);
    expect(more([coupon({}), free()], 50)).toBeNull();
  });
  it("10% off that combines: the amount counts the percent of what is added", () => {
    const list = [coupon(both), free(both)];
    expect(more(list, 18)).toBe(4.23);
    expect(more(list, 0)).toBe(22.23);
  });
  it("a code's own minimum: the amount the code is taken at", () => {
    const list = [free({ id: "s", code: "SHIP20", method: undefined }), coupon({})];
    expect(priceDiscounts(input(list, 18, "SHIP20")).refusal).toBe("min");
    expect(moreForFree(input(list, 18, "SHIP20"), 20, "s")).toBe(2);
  });
  it("every amount said gets it, over many prices and percents", () => {
    for (let percent = 1; percent <= 99; percent += 7)
      for (let price = 0.5; price < 60; price += 3.335)
        for (const x of [{}, both]) {
          const list = [coupon({ value: percent, ...x }), free(x)];
          const n = more(list, price);
          if (!n) continue;
          const i = input(list, price);
          expect(priceDiscounts({ ...i, lines: [...i.lines, { id: 2, qty: 1, price: n }] }).freeDelivery, `${percent}% ${price} + ${n}`).toBe(true);
        }
  });
});

const product = (price: number) => ({ id: 1, name: "Oud", price, sale: null, quantity: 9, image: "", category: "" });
const cart = (autos: Coupon[], price: number, lang: "en" | "ar" = "en") =>
  renderToStaticMarkup(<CartPanel contained open onClose={() => {}} lang={lang} lines={[{ p: product(price) as never, qty: 1 }]} products={[product(price) as never]} setQty={() => {}} fd={{ on: true, min: 20 }} priceLanguage={lang} onCleared={() => {}} shipMode="own" ownFee={3} orderTo="s" autoDiscounts={autos} />);

describe("the cart's line", () => {
  it("says the amount, that it is reached, or nothing", () => {
    expect(cart([free()], 18)).toMatch(/Add .*?2 JOD/);
    expect(cart([coupon({ value: 20 }), free()], 18)).not.toContain("free delivery");
    expect(cart([coupon({ value: 20 }), free()], 18, "ar")).not.toContain("للتوصيل المجاني");
    expect(cart([free()], 18, "ar")).toContain("باقي 2 د.أ للتوصيل المجاني");
  });
});

describe("the product page's line", () => {
  const page = (free: object) =>
    renderToStaticMarkup(
      <ProductPage p={product(5) as never} onBack={() => {}} fd={{ on: true, min: 20 }}
        ctx={{ lang: "en", compact: false, interactive: true, qty: { 1: 1 }, free, setQty: () => {}, sells: { pays: ["cash"], delivers: true, returns: null } as unknown as Sells, shop: "products", data: { products: [product(5)], categories: [], catList: [], color: "#ae72ff", isDemo: false }, config: defaultConfig } as unknown as Ctx} />,
    );
  it("says the cart's amount, the reason, or nothing", () => {
    expect(page({ left: 2, from: 20, miss: "" })).toMatch(/Add .*?2 JOD.*? more for free delivery/);
    expect(page({ left: null, from: null, miss: "comb" })).toContain("combine with your order");
    expect(page({ left: null, from: null, miss: "" }).toLowerCase()).not.toContain("free delivery");
  });
});
