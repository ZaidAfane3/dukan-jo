/* The free delivery amount the store says (the cart's line and bar, a code's minimum, the product page): only one that
   really gets free delivery (components/discounts.ts moreForFree) */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ALL_FEATURES, moreForFree, priceDiscounts, type DiscountInput } from "../discounts";
import type { Coupon } from "../records";
import { CartPanel } from "./Cart";
import { cartStyles, defaultConfig } from "./config";
import { ProductPage, type Ctx, type Sells } from "./sections";

const coupon = (x: Partial<Coupon>): Coupon => ({ id: "c", type: 0, name: "Sale", code: "", kind: "percent", value: 10, minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, method: "auto", dtype: "order", ...x }) as Coupon;
const free = (x: Partial<Coupon> = {}) => coupon({ id: "f", type: 1, name: "Free", kind: "shipping", dtype: "ship", value: 0, minOrder: 20, ...x });
const both = { comb: { prod: true, order: true, ship: true } } as Partial<Coupon>;
const input = (list: Coupon[], price: number, code?: string): DiscountInput => ({ list, code, lines: price ? [{ id: 1, qty: 1, price }] : [], delivery: true, city: "", fee: 3, customer: null, features: ALL_FEATURES, today: "2026-12-23", now: "12:00" });
const more = (list: Coupon[], price: number) => moreForFree(input(list, price));

describe("moreForFree", () => {
  it("no other discount: what is missing, and 0 once it has it", () => {
    expect([more([free()], 0), more([free()], 18), more([free()], 20), more([free()], 50)]).toEqual([20, 2, 0, 0]);
    expect(more([free({ comb: { prod: true, order: true } })], 12.5)).toBe(7.5);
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
    expect(moreForFree(input(list, 18, "SHIP20"), "s")).toBe(2);
  });
  it("two offers: the higher one counts when the lower doesn't go with his code", () => {
    const list = [free({ id: "a" }), free({ id: "b", minOrder: 25, ...both }), coupon({ id: "t", code: "SAVE10", method: undefined, comb: { ship: true } })];
    const i = { ...input(list, 20), code: "SAVE10" };
    expect(priceDiscounts(i).freeDelivery).toBe(false);
    expect(moreForFree(i)).toBe(7.78);
    /* without the code the lower one is reached */
    expect(more(list, 20)).toBe(0);
  });
  it("one offer, kept away until a discount that goes with it saves more", () => {
    const list = [free({ minOrder: 30, comb: { prod: true, order: true } }), coupon({ id: "p", kind: "fixed", value: 1.1, dtype: "prod", picks: [1] }), coupon({ id: "o", ...both })];
    const i: DiscountInput = { ...input(list, 0), fee: 1, lines: [{ id: 1, qty: 3, price: 3.335 }] };
    const n = moreForFree(i) ?? 0;
    expect(n).toBeGreaterThan(0);
    expect(priceDiscounts({ ...i, lines: [...i.lines, { id: 2, qty: 1, price: n }] }).freeDelivery).toBe(true);
  });
  it("an offer for new customers or for more pieces is never the amount promised", () => {
    expect(more([free({ minOrder: 25 }), free({ id: "n", minOrder: 20, who: "new" })], 10)).toBe(15);
    expect(more([free({ minOrder: 25 }), free({ id: "q", minOrder: 0, minQty: 2 })], 10)).toBe(15);
  });
  it("the least there is, against every amount tried one by one", () => {
    let seed = 7;
    const pick = <T,>(a: T[]): T => a[(seed = (seed * 48271) % 2147483647) % a.length];
    const comb = () => pick([{}, both, { comb: { order: true, ship: true } }, { comb: { prod: true, ship: true } }, { comb: { prod: true, order: true } }]);
    for (let k = 0; k < 30; k++) {
      const list = [
        free({ id: "f1", minOrder: pick([5, 10, 12.5]), ...comb() }),
        ...pick([[], [free({ id: "f2", minOrder: pick([15, 20]), ...comb() })]]),
        coupon({ id: "d1", kind: pick(["percent", "fixed"] as const), value: pick([5, 10, 33.3]), minOrder: pick([0, 8, 14]), ...comb() }),
        coupon({ id: "d2", dtype: "prod", picks: [1], value: pick([10, 50]), ...comb() }),
        coupon({ id: "d3", kind: "fixed", value: pick([1, 5]), code: "CODE", method: pick([undefined, "auto"] as const), ...comb() }),
      ] as Coupon[];
      const i = input(list, pick([0.005, 3.335, 5, 7.25]), pick(["CODE", undefined]));
      const at = (n: number) => priceDiscounts({ ...i, lines: [...i.lines, { id: 2, qty: 1, price: n / 100 }] }).freeDelivery;
      let least: number | null = priceDiscounts(i).freeDelivery ? 0 : null;
      for (let n = 1; least === null && n <= 4000; n++) if (at(n)) least = n / 100;
      const said = moreForFree(i);
      expect(said !== null && said > 40 ? null : said, JSON.stringify([i.code, i.lines, list])).toBe(least);
    }
  });
  it("stays quick for a basket of 100 lines", () => {
    const list = [free({ minOrder: 900 }), ...Array.from({ length: 30 }, (_, n) => coupon({ id: `d${n}`, dtype: n % 2 ? "prod" : "order", value: 1 + n, picks: Array.from({ length: 50 }, (_, j) => j + n) }))];
    const i = { ...input(list, 1), lines: Array.from({ length: 100 }, (_, n) => ({ id: n + 1, qty: 2, price: 1.335 })) };
    const t = performance.now();
    moreForFree(i);
    expect(performance.now() - t).toBeLessThan(500);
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

describe("the line under cash", () => {
  const details = (lang: "en" | "ar", p: object, more: object = {}) =>
    renderToStaticMarkup(<CartPanel contained open showStep="details" onClose={() => {}} lang={lang} lines={[{ p: p as never, qty: 1 }]} products={[p as never]} setQty={() => {}} fd={{ on: false, min: 20 }} priceLanguage={lang} onCleared={() => {}} shipMode="own" ownFee={3} orderTo="s" {...more} />);
  it("delivered, picked up, or nothing to deliver", () => {
    const code = { ...product(5), noShip: true };
    const pickup = { shipMode: null, pickup: true };
    expect(details("en", product(5))).toContain("Pay in cash when you receive your order");
    expect(details("ar", product(5))).toContain("ادفع نقدًا عند استلام الطلب");
    expect(details("en", product(5), pickup)).toContain("Pay in cash when you collect your order from the store.");
    expect(details("ar", product(5), pickup)).toContain("ادفع نقدًا عند استلام طلبك من المتجر.");
    expect(details("en", code)).toContain("Pay the store in cash.");
    expect(details("en", code)).not.toContain("when you receive your order");
    expect(details("ar", code)).toContain("ادفع للمتجر نقدًا.");
  });
});

describe("a basket that empties while he is on his details", () => {
  /* (another tab placed the order, or its last product went: review round 5, B2) */
  const empty = (lang: "en" | "ar", look: string, more: object = {}) =>
    renderToStaticMarkup(<CartPanel contained open showStep="details" look={look as never} onClose={() => {}} lang={lang} lines={[]} products={[]} setQty={() => {}} fd={{ on: false, min: 20 }} priceLanguage={lang} onCleared={() => {}} shipMode="own" ownFee={3} orderTo="s" {...more} />);
  it.each(cartStyles)("says it is empty, with a way on, never a form that can't be sent (%s)", (look) => {
    for (const [lang, title, on] of [["en", "Your cart is empty", "Keep shopping"], ["ar", "سلتك فارغة", "تابع التسوق"]] as const) {
      const html = empty(lang, look);
      expect(html).toContain(title);
      expect(html).toContain(on);
      expect(html).not.toContain("co-name");
    }
  });
  it("Buy it now: its product went, his cart is not called empty", () => {
    expect(empty("en", "drawer", { quick: true })).toContain("Just sold out");
    expect(empty("en", "drawer", { quick: true })).not.toContain("Your cart is empty");
  });
});

describe("the product page's line", () => {
  const page = (free: object) =>
    renderToStaticMarkup(
      <ProductPage p={product(5) as never} onBack={() => {}} fd={{ on: true, min: 20 }}
        ctx={{ lang: "en", compact: false, interactive: true, qty: { 1: 1 }, free, setQty: () => {}, sells: { pays: ["cash"], delivers: true, returns: null } as unknown as Sells, shop: "products", data: { products: [product(5)], categories: [], catList: [], color: "#ae72ff", isDemo: false }, config: defaultConfig } as unknown as Ctx} />,
    );
  it("says the cart's amount, the reason, or nothing", () => {
    expect(page({ left: 2, from: 20, miss: "" }).replace(/<[^>]+>/g, "")).toMatch(/Add .*?2 JOD.*? more for free delivery/);
    expect(page({ left: null, from: null, miss: "comb" })).toContain("combine with your order");
    expect(page({ left: null, from: null, miss: "" }).toLowerCase()).not.toContain("free delivery");
  });
});
