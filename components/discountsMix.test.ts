/* Many random mixes of discounts, carts and customers (components/discounts.ts priceDiscounts), the same ones on every
   run (a seeded generator). A code that takes nothing off never makes the order cost more than without it, the cart
   shows the total the order is placed at, the total is never below 0, and the parts add up to the whole to the fils. */
import { describe, expect, it } from "vitest";
import { ALL_FEATURES, priceDiscounts, type DiscountInput, type DiscountResult } from "./discounts";
import { toFils } from "./storeNumbers";
import type { Coupon } from "./records";
import { KNOWN_CITIES } from "./safeOrder";

const TODAY = "2026-12-17";
const NOW = "12:00";
const MIXES = Number(process.env.MIXES) || 4_000;

/* mulberry32: a small seeded generator, so a failing mix can be run again by its number */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function mixOf(seed: number): DiscountInput {
  const rnd = seeded(seed);
  const any = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)];
  const yes = (p: number) => rnd() < p;
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const money = (max: number) => (yes(0.5) ? int(0, max) : int(0, max * 1000) / 1000);
  const products = [1, 2, 3, 4];
  const some = () => products.filter(() => yes(0.5));
  const cities = KNOWN_CITIES.en.slice(0, 3);
  const coupon = (i: number, auto: boolean): Coupon => {
    const dtype = any(["prod", "bxgy", "order", "ship"] as const);
    return {
      id: `d${i}`, type: 0, name: auto ? `Offer ${i}` : "", code: auto ? "" : `CODE${i}`, ...(auto ? { method: "auto" as const } : {}),
      dtype, kind: dtype === "ship" ? "shipping" : any(["percent", "fixed"] as const), value: dtype === "ship" ? 0 : any([0, 1, 5, 10, 33, 50, 100, 2.375]),
      minOrder: yes(0.3) ? money(60) : 0, ...(yes(0.15) ? { minQty: int(1, 5) } : {}),
      start: yes(0.05) ? "2027-01-01" : "", end: yes(0.05) ? "2026-01-01" : "",
      limit: yes(0.2) ? 2 : 0, used: int(0, 2), validDays: 0, active: yes(0.95),
      ...(yes(0.7) ? { comb: { prod: yes(0.5), order: yes(0.5), ship: yes(0.5) } } : {}),
      ...(yes(0.1) ? { who: any(["new", "back"] as const) } : {}), ...(yes(0.1) ? { oneEach: true } : {}),
      ...(dtype === "prod" ? { picks: some() } : {}),
      ...(dtype === "bxgy" ? { buyPicks: some(), getPicks: some(), buyQty: int(1, 2), getQty: int(1, 2), getKind: any(["pct", "each", "free"] as const), getVal: any([1, 25, 50, 100]) } : {}),
      ...(dtype === "ship" && yes(0.5) ? { cities: cities.filter(() => yes(0.5)) } : {}),
      ...(dtype === "ship" && yes(0.3) ? { cap: money(5) } : {}),
    } as Coupon;
  };
  const list = Array.from({ length: int(1, 6) }, (_, i) => coupon(i, i > 0 && yes(0.7)));
  return {
    list,
    code: yes(0.95) ? `CODE${yes(0.85) ? 0 : int(0, 6)}` : undefined,
    lines: Array.from({ length: int(1, 5) }, () => ({ id: any(products), qty: int(1, 4), price: money(40) })),
    /* a pickup, or one of the courier's own speeds free delivery does not cover, comes here as no delivery */
    delivery: yes(0.6),
    city: any([...cities, KNOWN_CITIES.ar[0], KNOWN_CITIES.en[4], ""]),
    fee: yes(0.1) ? null : any([0, 2, 3, 2.375, money(6)]),
    customer: yes(0.3) ? null : { orders: int(0, 2), used: yes(0.3) ? ["d0"] : [] },
    features: yes(0.85) ? ALL_FEATURES : { ...ALL_FEATURES, combine: false },
    today: TODAY,
    now: NOW,
  };
}

const subtotalOf = (m: DiscountInput) => toFils(m.lines.reduce((n, l) => n + l.qty * l.price, 0));
/* what is paid, in fils, as the cart and placeStoreOrder add it up (a fee still to be confirmed is not in it) */
const totalOf = (m: DiscountInput, r: DiscountResult) => subtotalOf(m) - toFils(r.discount) + (r.freeDelivery || !m.delivery ? 0 : toFils(m.fee ?? 0));

describe("priceDiscounts: random mixes", () => {
  it("a code that gives nothing changes nothing, the cart's total is the order's, never below 0, and the parts add up", () => {
    const seen = { waits: 0, refused: 0, gives: 0, keptAnother: 0, together: 0 };
    for (let seed = 1; seed <= MIXES; seed++) {
      const m = mixOf(seed);
      const cart = priceDiscounts(m);
      const order = priceDiscounts({ ...m, placing: true });
      const none = priceDiscounts({ ...m, code: undefined });
      const say = `mix ${seed}`;

      /* the same money, line by line, in the cart and in the order */
      expect(totalOf(m, order), say).toBe(totalOf(m, cart));
      expect(order.lineOff, say).toEqual(cart.lineOff);
      expect(order.refusal, say).toBe(cart.refusal);

      const mine = cart.coupon ? cart.applied.find((a) => a.id === cart.coupon?.id) : undefined;
      if (m.code && (!mine || cart.waits)) {
        /* refused, or waiting: exactly what the cart gets with no code */
        expect(cart.discount, say).toBe(none.discount);
        expect(cart.freeDelivery, say).toBe(none.freeDelivery);
        expect(totalOf(m, cart), say).toBe(totalOf(m, none));
        expect(order.applied, say).toEqual(none.applied);
        expect(order.coupon, say).toBeNull();
        expect(!!cart.refusal, say).toBe(!cart.waits);
        if (cart.waits) expect(mine?.amount, say).toBe(0);
        seen[cart.waits ? "waits" : "refused"]++;
        if (none.applied.length) seen.keptAnother++;
      }
      if (mine && !cart.waits) {
        seen.gives++;
        if (cart.applied.length > 1) seen.together++;
        /* a code said to be applied really gives something: an amount, or a fee still to be confirmed */
        expect(mine.amount > 0 || (mine.dtype === "ship" && m.fee === null), say).toBe(true);
        expect(order.coupon?.id, say).toBe(cart.coupon?.id);
      }

      /* never below 0, and the parts are the whole */
      for (const r of [cart, order, none]) {
        expect(totalOf(m, r), say).toBeGreaterThanOrEqual(0);
        expect(toFils(r.productOff) + toFils(r.orderOff), say).toBe(toFils(r.discount));
        const byName = (ship: boolean) => r.applied.filter((a) => (a.dtype === "ship") === ship).reduce((n, a) => n + toFils(a.amount), 0);
        expect(byName(false), say).toBe(toFils(r.discount));
        expect(byName(true), say).toBe(r.freeDelivery ? toFils(m.fee ?? 0) : 0);
        expect(r.lineOff.reduce((n, x) => n + toFils(x), 0), say).toBe(toFils(r.productOff));
        r.lineOff.forEach((x, i) => {
          expect(x, say).toBeGreaterThanOrEqual(0);
          expect(toFils(x), say).toBeLessThanOrEqual(toFils(m.lines[i].qty * m.lines[i].price));
        });
      }
    }
    /* the mixes really reach each case */
    for (const [k, n] of Object.entries(seen)) expect(n, k).toBeGreaterThan(50);
  }, 60_000);
});
