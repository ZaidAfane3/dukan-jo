import { describe, expect, it } from "vitest";
import { jordanDayStart } from "./jordanTime";
import type { PartBack } from "./orderFacts";
import type { Order } from "./records";
import { cleanReturnLines, cleanStoreReturns, lineReturnable, piecesLeft, returnAmount, returnMost, returnNets, returnSplit, returnUntil } from "./returnRules";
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
  const nets = returnNets(o, before, lines);
  const a = amount ?? returnAmount(o, before, lines);
  const n = returnSplit(a, nets);
  return { at, amount: a, lines: lines.map((l, k) => ({ i: l.i, q: l.q, b: l.b ?? l.q, n: n[k] })) };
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
  it("an amount he lowered is shared over the lines; a higher one never counts as sales", () => {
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
  it("an order with no returns counts as before", () => {
    const x = order({ status: "refunded", facts: { soldAt: T, moves: [{ at: T + DAY, on: false }] } } as Partial<Order>);
    expect(backEntries(x)).toEqual([{ at: T + DAY, k: 1, count: 1, total: 32_500, net: 30_000, cogs: 17_000, vat: 4_138 }]);
  });
});

describe("who and what", () => {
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
