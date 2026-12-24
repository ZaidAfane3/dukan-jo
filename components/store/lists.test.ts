/* The discounts as a list saved one change at a time: its fields, the names of his categories in it, and the uses an order
   of his store preview counts. (Every list op by itself: ops.test.ts. On a real Postgres: server/store/discounts.pg.test.ts.) */
import { beforeEach, describe, expect, it } from "vitest";
import { usesCounted, usesMoved } from "../discounts";
import { cleanCoupon, cleanOrder, type Coupon, type Order } from "../records";
import type { CategoryItem } from "../storefront/categories";
import { LIST, rowsToSend } from "./categories";
import { readKind, rowsOf, type Row } from "./kinds";
import { holdOver, itemDiff, itemOnTop, opRule, readOp, runOps, type Op } from "./ops";

const NOW = Date.UTC(2026, 11, 24, 22, 30);
const DAY = 24 * 60 * 60_000;
const KEY = "seen-coupons";
const [A, B, C] = ["naaaaaaaa", "nbbbbbbbb", "ncccccccc"];

let saved: string | null;
async function ask(ops: Record<string, unknown>[], now = NOW) {
  const read = (JSON.parse(JSON.stringify(ops)) as unknown[]).map(readOp);
  if (read.some((o) => !o)) return "not an op";
  const held = holdOver(async () => saved, now);
  const r = await runOps(held, read as Op[], { now, facts: {} });
  if ("no" in r) return r.no;
  const out = await held.written();
  for (const w of out) saved = w.text;
  return out.length ? "written" : "same";
}
const op = (o: string, id: string, more: object = {}): Row & { op: string } => ({ op: o, kind: "discounts", id, ...more });
const list = () => readKind("discounts", saved);
const one = (id: string) => list().find((c) => c.id === id) as Coupon;
const code = (v: string, more: object = {}) => ({ type: 0, dtype: "order", code: v, kind: "percent", value: 10, minOrder: 0, ...more });
const edit = (id: string, to: object) => {
  const d = itemDiff("discounts", one(id), { ...one(id), ...to });
  return op("set", id, d ?? { was: {}, set: {} });
};

beforeEach(async () => {
  saved = null;
  for (const [id, v] of [[C, "CCC"], [B, "BBB"], [A, "AAA"]]) await ask([op("add", id, { value: code(v) })], NOW - 1000);
});

describe("a discount", () => {
  it("add, set, remove and restore: the second time changes nothing", async () => {
    const make = op("add", "nnnnnnnnn", { value: code("NEW1") });
    const change = edit(A, { value: 25 });
    for (const x of [make, change, op("remove", B), op("restore", B)]) {
      expect(await ask([x]), x.op).toBe("written");
      const after = saved;
      expect(await ask([x], NOW + 5), x.op).toBe("same");
      expect(saved).toBe(after);
    }
    expect(list().map((c) => c.code)).toEqual(["NEW1", "AAA", "BBB", "CCC"]);
  });

  it("new: on, with no use, made now; a next-order one counts its days from today in Jordan", async () => {
    await ask([op("add", "nnnnnnnnn", { value: code("NEXT", { type: 3, validDays: 30 }) })]);
    expect(one("nnnnnnnnn")).toMatchObject({ active: true, used: 0, created: NOW, from: "2026-12-25", validDays: 30 });
    expect(one(A).from).toBeUndefined();
  });

  it("the server's own fields are never taken from a page, nor half a group", async () => {
    for (const f of ["used", "created", "from", "removed", "id"]) expect(await ask([op("add", "nnnnnnnnn", { value: { ...code("NEW1"), [f]: 1 } })]), f).toBe("not an op");
    for (const f of ["used", "created", "from", "removed"]) expect(await ask([op("set", A, { was: { [f]: 0 }, set: { [f]: 1 } })]), f).toBe("not an op");
    expect(await ask([op("set", A, { was: { value: 10 }, set: { value: 20 } })])).toBe("not an op");
    /* what one that is taken back was may name its uses: used since, it stays */
    const was = one(A);
    saved = JSON.stringify(usesCounted(rowsOf(saved), [{ ids: [A], by: 1 }]));
    expect(await ask([op("remove", A, { was })])).toBe("changed");
    expect(await ask([op("remove", A, { was: one(A) })])).toBe("written");
  });

  it("changed elsewhere in the same group: refused; in another group both stay, also its switch and its uses", async () => {
    const his = edit(A, { value: 25 });
    await ask([edit(A, { active: false })]);
    saved = JSON.stringify(usesCounted(rowsOf(saved), [{ code: "aaa", by: 1 }]));
    expect(await ask([his])).toBe("written");
    expect(one(A)).toMatchObject({ value: 25, active: false, used: 1 });
    const late = op("set", A, { was: his.was, set: { ...(his.set as Row), value: 30 } });
    expect(await ask([late])).toBe("changed");
    expect(one(A).value).toBe(25);
  });

  it("an emptied field is empty, the kind it takes off included", async () => {
    await ask([edit(A, { end: "2027-01-01", endT: "10:00", applies: "cats", cats: ["Shoes"], who: "new", oneEach: true, comb: { ship: true }, cap: 3, cities: ["Amman"] })]);
    expect(one(A)).toMatchObject({ end: "2027-01-01", cats: ["Shoes"], who: "new", comb: { ship: true } });
    const { endT: _t, applies: _a, cats: _c, who: _w, oneEach: _o, comb: _m, cap: _p, cities: _i, dtype: _d, ...bare } = one(A);
    const d = itemDiff("discounts", one(A), { ...bare, end: "" });
    expect(await ask([op("set", A, d ?? {})])).toBe("written");
    expect(one(A)).toEqual({ ...bare, end: "" });
  });

  it("what would be kept as something else is refused", async () => {
    for (const to of [{ value: 150 }, { value: "abc" }, { dtype: "nothing" }]) expect(await ask([edit(A, to)]), JSON.stringify(to)).toBe("invalid");
    for (const to of [{ code: "a b" }, { code: "" }]) expect(await ask([edit(A, to)]), JSON.stringify(to)).toBe("invalid");
    for (const to of [{ start: "2026-13-40" }, { cities: ["Nowhere"] }, { limit: -2 }, { picks: Array.from({ length: 21_000 }, (_, i) => i + 1) }]) expect(await ask([edit(A, to)]), JSON.stringify(to).slice(0, 60)).toBe("invalid");
  });

  it("deleted: no reader sees it; back within a day at its place with its uses, then it is gone", async () => {
    saved = JSON.stringify(usesCounted(rowsOf(saved), [{ ids: [B], by: 1 }]));
    const before = list();
    await ask([op("remove", B)]);
    expect(list().map((c) => c.id)).toEqual([A, C]);
    expect(rowsOf(saved).map(cleanCoupon)[1]).toBeNull();
    await ask([op("restore", B)]);
    expect(list()).toEqual(before);
    await ask([op("remove", B)]);
    await ask([edit(A, { value: 11 })], NOW + DAY + 1);
    expect(rowsOf(saved)).toHaveLength(2);
    expect(await ask([op("restore", B)], NOW + DAY + 1)).toBe("changed");
  });

  it("deleted elsewhere while he edited it: back with his words in one request", async () => {
    const his = edit(B, { value: 40 });
    await ask([op("remove", B)]);
    expect(await ask([his])).toBe("changed");
    expect(await ask([op("restore", B), his])).toBe("written");
    expect(list().map((c) => c.value)).toEqual([10, 40, 10]);
  });

  it("his Save met a newer one: his next Save keeps what the other tab changed in other fields", async () => {
    const base = one(A);
    await ask([edit(A, { value: 20, limit: 5 })]);
    const mine = { ...base, value: 30 };
    expect(await ask([op("set", A, itemDiff("discounts", base, mine) ?? {})])).toBe("changed");
    const now = itemOnTop("discounts", base, mine, one(A));
    expect(await ask([op("set", A, itemDiff("discounts", one(A), now) ?? {})])).toBe("written");
    expect(one(A)).toMatchObject({ value: 30, limit: 5 });
  });
});

describe("his categories renamed or deleted (the categories' own change, categories.ts)", () => {
  const cat = (id: string, en: string): CategoryItem => ({ id, ar: "", en, made: true });
  const [women, kids] = [cat("c1", "Women"), cat("c2", "Kids")];
  let categories: string;
  /* the window's Save: the same change writes the list and every discount that names one */
  async function save(before: CategoryItem[], after: (CategoryItem & { gone?: boolean })[]) {
    const read = readOp(JSON.parse(JSON.stringify({ op: "list", kind: "categories", id: LIST, rows: rowsToSend(before, after) })));
    const held = holdOver(async (key) => (key === KEY ? saved : key === "seen-categories" ? categories : null), NOW);
    const r = await runOps(held, [read as Op], { now: NOW, facts: {} });
    if ("no" in r) return r.no;
    const out = await held.written();
    for (const w of out) if (w.key === KEY) saved = w.text;
    for (const w of out) if (w.key === "seen-categories") categories = w.text;
    return out.map((w) => w.key).sort();
  }
  beforeEach(async () => {
    categories = JSON.stringify([women, kids]);
    await ask([edit(A, { applies: "cats", cats: ["Women", "Kids"] }), edit(B, { applies: "cats", cats: ["Kids"] })]);
    await ask([op("remove", B)]);
  });

  it("changes every discount, a deleted one too", async () => {
    expect(await save([women, kids], [{ ...women, en: "Ladies" }, { ...kids, gone: true }])).toEqual(["seen-categories", KEY]);
    expect(one(A).cats).toEqual(["Ladies"]);
    await ask([op("restore", B)]);
    expect(one(B).cats).toBeUndefined();
  });

  it("two names swapped are swapped once: it is never sent again as a new change", async () => {
    await save([women, kids], [{ ...women, en: "Kids" }, { ...kids, en: "Women" }]);
    expect(one(A).cats).toEqual(["Kids", "Women"]);
    expect(opRule("categories", "list")?.once).toBe(true);
  });

  it("no discount takes them as a change of its own", async () => {
    expect(await ask([op("categories", "categories", { renames: [["women", null]] })])).toBe("not an op");
  });
});

describe("the uses his own orders count (usesMoved)", () => {
  const order = (id: number, status: string, more: object = {}): Order => cleanOrder({ id, status, channel: 1, total: 5, created: 1, discounts: [A, B], ...more }) as Order;
  const [on, off] = [order(1001, "pending"), order(1001, "cancelled")];

  it("one that is new, cancelled, refunded or back", () => {
    expect(usesMoved([], [on])).toEqual([{ ids: [A, B], by: 1 }]);
    expect(usesMoved([on], [on])).toEqual([]);
    expect(usesMoved([on], [order(1001, "delivered", { total: 9 })])).toEqual([]);
    expect(usesMoved([on], [off])).toEqual([{ ids: [A, B], by: -1 }]);
    expect(usesMoved([on], [order(1001, "refunded")])).toEqual([{ ids: [A, B], by: -1 }]);
    expect(usesMoved([off], [order(1001, "refunded")])).toEqual([]);
    expect(usesMoved([off], [on])).toEqual([{ ids: [A, B], by: 1 }]);
  });

  it("one that was cancelled when it came, one gone from the list, one he added by hand, one with no discount: nothing", () => {
    expect(usesMoved([], [off])).toEqual([]);
    expect(usesMoved([on], [])).toEqual([]);
    expect(usesMoved([], [order(1002, "pending", { channel: 0 })])).toEqual([]);
    expect(usesMoved([], [order(1003, "pending", { discounts: [], coupon: { code: "AAA", discount: 1 } })])).toEqual([]);
    expect(usesMoved([], [order(1004, "pending", { discounts: undefined })])).toEqual([]);
  });

  it("one from before discounts were kept: by its code", () => {
    expect(usesMoved([], [order(1003, "pending", { discounts: undefined, coupon: { code: "AAA", discount: 1 } })])).toEqual([{ code: "AAA", by: 1 }]);
  });

  it("kept as whole objects before and as ids after, or the other way: the same", () => {
    const whole = order(1001, "pending", { discounts: [{ id: A, code: "AAA" }, { id: B }] });
    expect(usesMoved([whole], [on])).toEqual([]);
    expect(usesMoved([], [whole])).toEqual(usesMoved([], [on]));
    expect(usesMoved([whole], [off])).toEqual([{ ids: [A, B], by: -1 }]);
  });

  it("counted: never below none, an unknown one counts nothing, a deleted one keeps its count for when it is back", async () => {
    await ask([op("remove", B)]);
    const rows = usesCounted(rowsOf(saved), [{ ids: [A, B, "unknown"], by: 1 }, { ids: [A], by: -1 }, { ids: [A], by: -1 }]) as Row[];
    expect(rows.map((r) => r.used)).toEqual([0, 1, 0]);
  });
});
