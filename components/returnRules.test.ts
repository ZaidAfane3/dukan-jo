import { describe, expect, it } from "vitest";
import { jordanDayStart } from "./jordanTime";
import type { PartBack } from "./orderFacts";
import type { Order } from "./records";
import { cleanReturnLines, cleanStoreReturns, lineReturnable, piecesLeft, returnAmount, returnMost, returnPart, returnSplit, returnUntil, returnUsed } from "./returnRules";
import { profitIn, summaryFigures } from "./sectionNumbers";
import { backEntries, refundsIn, type CountedOrder } from "./storeNumbers";

const DAY = 86_400_000;
const T = jordanDayStart(2026, 11, 10);
const order = (x: Partial<Order> = {}) =>
  ({ id: 1, customer: "S", phone: "", status: "delivered", channel: 1, pay: "cash", created: T, total: 32.5, delivery: 2.5, discount: 10, items: [
    { id: 1, name: "A", qty: 3, price: 10, cost: 4, vatBp: 1600 },
    { id: 2, name: "B", qty: 1, price: 10, cost: 5, vatBp: 1600 },
  ], ...x }) as Order;
const facts = (parts: PartBack[], moves: { at: number; on: boolean }[] = []) => ({ facts: { soldAt: T, moves, parts } }) as Partial<Order>;
const all = { from: T, to: T + 60 * DAY };
/* gives back `lines` for `amount` the way the server does (server/returns.ts refundReturn) */
const part = (o: Order, before: PartBack[], at: number, lines: { i: number; q: number; b?: number }[], amount?: number): PartBack => {
  const a = amount ?? returnAmount(o, before, lines);
  return { at, amount: a, lines: returnPart(o, before, lines, a).map((l, k) => ({ ...l, b: lines[k].b ?? l.b })) };
};

describe("what a return gives back", () => {
  it("each piece keeps its own price: a return paid back lower never makes the next offer higher", () => {
    const two = order({ total: 20, delivery: 0, discount: 0, items: [{ id: 1, name: "A", qty: 2, price: 10 }] } as Partial<Order>);
    for (const paid of [7, 0, 10]) expect(returnAmount(two, [part(two, [], T, [{ i: 0, q: 1 }], paid)], [{ i: 0, q: 1 }])).toBe(10);
    /* 10 JOD over 3 pieces, one by one: exactly the line */
    const three = order({ total: 10, delivery: 0, discount: 20, items: [{ id: 1, name: "A", qty: 3, price: 10 }] } as Partial<Order>);
    const done: PartBack[] = [];
    for (let k = 0; k < 3; k++) done.push(part(three, done, T, [{ i: 0, q: 1 }]));
    expect(done.reduce((n, p) => n + Math.round(p.amount * 1000), 0)).toBe(10_000);
  });
  it("is what the pieces were sold for after discounts, without delivery", () => {
    /* 40 of products less 10: 7.5 a piece */
    expect(returnAmount(order(), [], [{ i: 0, q: 1 }])).toBe(7.5);
    expect(returnAmount(order(), [], [{ i: 0, q: 3 }, { i: 1, q: 1 }])).toBe(30);
    expect(returnMost(order(), [])).toBe(32.5);
  });
  it("piece by piece adds up to the line to the fils", () => {
    const o = order({ total: 10, delivery: 0, discount: 0, items: [{ id: 1, name: "A", qty: 3, price: 3.333 }] });
    const parts: PartBack[] = [];
    for (let k = 0; k < 3; k++) parts.push(part(o, parts, T + k * DAY, [{ i: 0, q: 1 }]));
    expect(parts.reduce((n, p) => n + p.lines[0].n, 0)).toBe(10_000);
    expect(returnMost(o, parts)).toBe(0);
  });
  it("an amount he lowered is shared over the returned lines; a higher one gives back all of them", () => {
    expect(returnSplit(3, [4000, 2000])).toEqual([2000, 1000]);
    expect(returnSplit(8, [4000, 2000])).toEqual([4000, 2000]);
  });
});

describe("the reports after a return", () => {
  const o = order();
  it("take off only what came back, on its own day", () => {
    const p = part(o, [], T + 5 * DAY, [{ i: 0, q: 1 }]);
    const x = order(facts([p])) as CountedOrder;
    expect(refundsIn([x], { from: T, to: T + DAY })).toMatchObject({ count: 0, amount: 0 });
    expect(refundsIn([x], { from: T + 5 * DAY, to: T + 6 * DAY })).toMatchObject({ count: 1, amount: 7.5, net: 7.5, cogs: 4, byPay: { cash: 7.5 } });
    const s = summaryFigures([x], [], all);
    expect(s.figures.net).toBe(30);
    expect(s.afterRefunds).toBe(22.5);
    expect(s.afterRefunds - s.unknownCost - s.costs).toBeCloseTo(s.profit, 9);
  });
  it("a piece not put back in the stock stays a cost", () => {
    const x = order(facts([part(o, [], T + DAY, [{ i: 0, q: 2, b: 0 }])])) as CountedOrder;
    expect(profitIn([x], all)).toMatchObject({ cogs: 17_000, cogsBack: 0 });
  });
  it("a refund of the rest after a return never takes a piece off twice", () => {
    const p = part(o, [], T + DAY, [{ i: 0, q: 2 }]);
    const x = order({ status: "refunded", ...facts([p], [{ at: T + 2 * DAY, on: false }]) }) as CountedOrder;
    expect(refundsIn([x], all)).toMatchObject({ count: 2, amount: 32.5, net: 30, cogs: 17 });
    expect(profitIn([x], all).profit).toBe(0);
  });
  it("the same refund undone puts back only the rest", () => {
    const p = part(o, [], T + DAY, [{ i: 0, q: 2 }]);
    const x = order(facts([p], [{ at: T + 2 * DAY, on: false }, { at: T + 3 * DAY, on: true }])) as CountedOrder;
    expect(refundsIn([x], all)).toMatchObject({ count: 1, amount: 15, net: 15, cogs: 8 });
  });
  it("every piece back through returns: its own move to refunded takes off nothing more, and the delivery stays", () => {
    const p = part(o, [], T + DAY, [{ i: 0, q: 3 }, { i: 1, q: 1 }]);
    const x = order({ status: "refunded", ...facts([p], [{ at: T + DAY, on: false }]) }) as CountedOrder;
    expect(refundsIn([x], all)).toMatchObject({ count: 1, amount: 30, net: 30, cogs: 17 });
    expect(refundsIn([x], all).vat).toBeCloseTo(summaryFigures([x], [], all).figures.vat ?? 0, 9);
    expect(summaryFigures([x], [], all).profit).toBe(0);
  });
  it("money he kept stays in the sales", () => {
    const x = order(facts([part(o, [], T + DAY, [{ i: 1, q: 1 }], 5)])) as CountedOrder;
    expect(refundsIn([x], all)).toMatchObject({ amount: 5, net: 5, cogs: 5 });
  });
  /* 2 x 10 with 16% tax inside, cost 4 each, no delivery; one piece back */
  const two = (delivery = 0) => order({ total: 20 + delivery, delivery, discount: 0, items: [{ id: 1, name: "A", qty: 2, price: 10, cost: 4, vatBp: 1600 }] });
  const gave15 = [part(two(), [], T + DAY, [{ i: 0, q: 1 }], 15)];
  it("money above the returned piece comes off the pieces left, with its tax", () => {
    const x = { ...two(), ...facts(gave15) } as CountedOrder;
    const s = summaryFigures([x], [], all);
    expect([s.refunds.amount, s.refunds.net, s.afterRefunds, s.vat, s.profit, s.cogs]).toEqual([15, 15, 5, 0.69, 0.31, 4]);
    expect(s.afterRefunds - s.unknownCost - s.costs).toBeCloseTo(s.profit, 9);
    /* the next offer is never more than is left */
    expect(returnAmount(x, gave15, [{ i: 0, q: 1 }])).toBe(5);
  });
  it("the delivery fee given back is still no part of the sales", () => {
    const after = (amount: number) => summaryFigures([{ ...two(2), ...facts([part(two(2), [], T + DAY, [{ i: 0, q: 1 }], amount)]) } as CountedOrder], [], all).afterRefunds;
    expect([10, 12, 13, 22].map(after)).toEqual([10, 10, 9, 0]);
  });
  it("all of an order's money given back for some of its pieces leaves nothing in the sales", () => {
    const o4 = order({ total: 14.949, delivery: 3, discount: 8.991, items: [[0.333, 4], [1, 4], [4.607, 1], [3.736, 3]].map(([price, qty], i) => ({ id: i + 1, name: `P${i}`, price, qty, vatBp: [1600, 400, 0, 1600][i] })) } as Partial<Order>);
    const x = { ...o4, ...facts([part(o4, [], T + DAY, [{ i: 0, q: 1 }, { i: 1, q: 3 }, { i: 3, q: 3 }], 14.949)]) } as CountedOrder;
    const s = summaryFigures([x], [], all);
    expect([s.refunds.amount, s.afterRefunds, s.vat]).toEqual([14.949, 0, 0]);
  });
  it("any returns, for any amount up to the most: the sales left are the money left less the delivery left", () => {
    let seed = 7;
    const r = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
    for (let k = 0; k < 1500; k++) {
      const items = Array.from({ length: 1 + r(4) }, (_, i) => ({ id: i + 1, name: `P${i}`, qty: 1 + r(4), price: (1 + r(9000)) / 1000, cost: r(2000) / 1000, vatBp: [1600, 400, 0][r(3)] }));
      const gross = items.reduce((n, l) => n + Math.round(l.price * 1000) * l.qty, 0);
      const [discount, delivery] = [r(3) ? 0 : r(gross + 1), r(2) ? 0 : r(4000)];
      const o = order({ total: (gross - discount + delivery) / 1000, discount: discount / 1000, delivery: delivery / 1000, items } as Partial<Order>);
      const parts: PartBack[] = [];
      const q = items.map((l) => l.qty);
      let [left, net, fee] = [gross - discount + delivery, gross - discount, delivery];
      for (let j = 0; j < 3; j++) {
        const lines = q.flatMap((n, i) => (n && r(2) ? [{ i, q: 1 + r(n) }] : []));
        if (!lines.length) continue;
        const [offer, most] = [returnAmount(o, parts, lines), returnMost(o, parts)].map((x) => Math.round(x * 1000));
        expect(offer).toBeLessThanOrEqual(net);
        const amount = [offer, most, r(most + 1)][r(3)];
        parts.push(part(o, parts, T + (j + 1) * DAY, lines, amount / 1000));
        for (const l of lines) q[l.i] -= l.q;
        const over = Math.max(0, amount - offer);
        const off = Math.min(over, fee);
        [left, net, fee] = [left - amount, net - Math.min(amount, offer) - (over - off), fee - off];
        const s = summaryFigures([{ ...o, ...facts(parts) } as CountedOrder], [], all);
        expect([s.figures.charged - s.refunds.amount, s.afterRefunds].map((x) => Math.round(x * 1000))).toEqual([left, net]);
        expect(net).toBeGreaterThanOrEqual(0);
        expect(s.vat).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it("then the rest refunded, undone or cancelled still adds up", () => {
    const moved = (status: Order["status"], moves: { at: number; on: boolean }[]) => {
      const s = summaryFigures([{ ...two(), status, ...facts(gave15, moves) } as CountedOrder], [], all);
      return [s.refunds.amount, s.afterRefunds, s.vat, s.profit, s.cogs];
    };
    const out = { at: T + 2 * DAY, on: false };
    for (const st of ["refunded", "cancelled"] as const) expect(moved(st, [out])).toEqual([20, 0, 0, 0, 0]);
    expect(moved("delivered", [out, { at: T + 3 * DAY, on: true }])).toEqual([15, 5, 0.69, 0.31, 4]);
  });
  it("an order with no returns counts as before", () => {
    const x = order({ status: "refunded", facts: { soldAt: T, moves: [{ at: T + DAY, on: false }] } } as Partial<Order>);
    expect(backEntries(x)).toEqual([{ at: T + DAY, k: 1, count: 1, total: 32_500, net: 30_000, cogs: 17_000, vat: 4_138 }]);
  });
});

describe("who and what", () => {
  it("one return per order: a refusal leaves the merchant's own, a closed one uses up nothing", () => {
    const used = (...s: Parameters<typeof returnUsed>[0][number]["status"][]) => (["customer", "merchant"] as const).map((by) => returnUsed(s.map((status) => ({ status })), by));
    expect(used()).toEqual([false, false]);
    expect(used("closed", "closed")).toEqual([false, false]);
    expect(used("refused")).toEqual([true, false]);
    expect(used("closed", "refused")).toEqual([true, false]);
    for (const s of ["requested", "accepted", "received", "refunded"] as const) expect(used("closed", s)).toEqual([true, true]);
  });
  it("the last day is a whole Jordan day", () => {
    expect(returnUntil(T + 15 * 3_600_000, 7)).toBe(T + 8 * DAY);
  });
  it("chosen products, digital products and services stay out", () => {
    const s = { except: [5], digital: false };
    expect(lineReturnable(s, { id: 5 }, "standard")).toBe(false);
    expect(lineReturnable(s, { id: 6 }, "clothing")).toBe(true);
    expect(lineReturnable(s, { id: 6 }, "digital")).toBe(false);
    expect(lineReturnable({ ...s, digital: true }, { id: 6 }, "service")).toBe(true);
    expect(lineReturnable(s, {}, undefined)).toBe(true);
  });
  it("lines and settings are checked, never guessed", () => {
    expect(cleanReturnLines([{ i: 0, q: 1 }, { i: 0, q: 1 }])).toBeNull();
    expect(cleanReturnLines([{ i: 0, q: 0 }])).toBeNull();
    expect(cleanReturnLines([{ i: 2, q: 1, stock: true, x: 1 }])).toEqual([{ i: 2, q: 1, stock: true }]);
    expect(cleanStoreReturns({ ask: true, days: 0, except: [], digital: false })).toBeNull();
    expect(cleanStoreReturns({ ask: true, days: 14, except: [3, 3], digital: false })).toEqual({ ask: true, days: 14, except: [3], digital: false });
    expect(piecesLeft([{ qty: 3 }, { qty: 1 }], [[{ i: 0, q: 2 }], [{ i: 1, q: 1 }]])).toEqual([1, 0]);
  });
});
