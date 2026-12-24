/* Lists that were cut without a word: the products and categories of a discount, the products left out of returns, orders
   moved to the archive in batches, and a Diwan list whose rows move while it grows. */
import { describe, expect, it } from "vitest";
import { moreRows } from "./diwan/moreRows";
import { ALL_FEATURES, priceDiscounts, sentDiscounts } from "./discounts";
import { blank, validate } from "./discountDraft";
import { discountWords } from "./discountsContent";
import { ARCHIVE_BATCH, archiveInBatches } from "./orderArchive";
import { PLAN_NUMBER_MAX } from "./plans";
import { CATEGORY_LIST_MAX, cleanCoupon, PICKS_MAX, type Coupon } from "./records";
import { cleanStoreReturns, RETURN_EXCEPT_MAX } from "./returnRules";
import { publicDiscounts } from "@/server/storeOrders";

const ids = (n: number, from = 1) => Array.from({ length: n }, (_, i) => i + from);
const cats = (n: number) => ids(n).map((i) => `Category ${i}`);
const auto = (i: number, x: object = {}): Coupon =>
  cleanCoupon({ id: `a${i}`, type: 0, name: `Auto ${i}`, code: "", kind: "fixed", value: 0.1, active: true, method: "auto", dtype: "prod", applies: "prods", picks: [i], comb: { prod: true, order: true, ship: true }, ...x }) as Coupon;

describe("automatic discounts the cart hears of", () => {
  it.each([99, 100, 101, 300])("%i of them: the cart takes off what the server does", (n) => {
    const list = ids(n).map((i) => auto(i));
    const input = { lines: ids(n).map((id) => ({ id, qty: 1, price: 1 })), delivery: false, fee: null, customer: null };
    const cart = priceDiscounts({ ...input, list: sentDiscounts(JSON.parse(JSON.stringify(publicDiscounts(list, ALL_FEATURES)))) });
    expect(cart.applied).toHaveLength(n);
    expect(cart).toEqual(priceDiscounts({ ...input, list }));
  });
});

describe("what one discount can be for", () => {
  it("has the plans' and the category list's own limits", () => {
    expect(PICKS_MAX).toBe(PLAN_NUMBER_MAX.products);
    expect(RETURN_EXCEPT_MAX).toBe(PLAN_NUMBER_MAX.products);
  });
  it.each([499, 500, 501, 600, PICKS_MAX])("%i products are all kept, in every list", (n) => {
    const picks = ids(n);
    expect(auto(1, { picks }).picks).toEqual(picks);
    const x = auto(1, { dtype: "bxgy", buyBy: "qty", buyQty: 1, getQty: 1, getKind: "free", buyPicks: picks, getPicks: picks });
    expect(x.buyPicks).toEqual(picks);
    expect(x.getPicks).toEqual(picks);
  });
  it.each([49, 50, 51, 60, CATEGORY_LIST_MAX])("%i categories are all kept", (n) => {
    expect(auto(1, { applies: "cats", picks: [], cats: cats(n) }).cats).toEqual(cats(n));
  });
  it("past a limit the form says the number, in both languages", () => {
    for (const lang of ["ar", "en"] as const) {
      const w = discountWords[lang];
      const prod = { ...blank("prod"), code: "SAVE10", value: "5" };
      expect(validate({ ...prod, applies: "prods", picks: ids(PICKS_MAX) }, [], w).picks).toBeUndefined();
      expect(validate({ ...prod, applies: "prods", picks: ids(PICKS_MAX + 1) }, [], w).picks).toContain("20,000");
      expect(validate({ ...prod, applies: "cats", cats: cats(CATEGORY_LIST_MAX) }, [], w).cats).toBeUndefined();
      expect(validate({ ...prod, applies: "cats", cats: cats(CATEGORY_LIST_MAX + 1) }, [], w).cats).toContain("100");
      const both = validate({ ...blank("bxgy"), code: "SAVE10", buyPicks: ids(PICKS_MAX + 1), getPicks: ids(PICKS_MAX + 1) }, [], w);
      expect([both.buyPicks, both.getPicks]).toEqual([w.errPicksMax, w.errPicksMax]);
    }
  });
  it("products left out of returns: the limit is taken, one more is refused, never cut", () => {
    const s = (n: number) => cleanStoreReturns({ ask: true, days: 7, except: ids(n), digital: false });
    expect(s(2_001)?.except).toHaveLength(2_001);
    expect(s(RETURN_EXCEPT_MAX)?.except).toHaveLength(RETURN_EXCEPT_MAX);
    expect(s(RETURN_EXCEPT_MAX + 1)).toBeNull();
  });
});

describe("archiveInBatches", () => {
  const all = (n: number) => ids(n).map(String);
  it.each([[1, 1], [500, 1], [501, 2], [1_001, 3]])("%i orders go in %i requests, each once", async (n, calls) => {
    const sent: string[][] = [];
    expect(await archiveInBatches(all(n), async (p) => !!sent.push(p))).toEqual([]);
    expect(sent).toHaveLength(calls);
    expect(sent.every((p) => p.length <= ARCHIVE_BATCH)).toBe(true);
    expect(sent.flat()).toEqual(all(n));
  });
  it("a batch refused or lost gives back exactly its own orders", async () => {
    let k = 0;
    expect(await archiveInBatches(all(1_001), async () => ++k !== 2)).toEqual(all(1_001).slice(500, 1_000));
    k = 0;
    const lost = await archiveInBatches(all(1_001), async () => {
      if (++k === 3) throw new Error("offline");
      return true;
    });
    expect(lost).toEqual(["1001"]);
  });
});

describe("moreRows", () => {
  type Row = { id: number };
  const server = (rows: Row[], size = 3) => async (q: string) => {
    const p = Number(q.slice(5));
    return { rows: rows.slice((p - 1) * size, p * size), total: rows.length };
  };
  const list = ids(9).map((id) => ({ id }));
  const next = async (rows: Row[], shown: Row[], q = "page=2") => ((await moreRows(server(rows), q, shown)) as { rows: Row[] }).rows.map((r) => r.id);

  it("nothing moved: the next page only", async () => expect(await next(list, list.slice(0, 3))).toEqual([4, 5, 6]));
  it("a row above left the list: the one that moved up is not skipped", async () => expect(await next(list.slice(1), list.slice(0, 3))).toEqual([4, 5, 6, 7]));
  it("a whole page left: still nothing skipped", async () => expect(await next(list.slice(3), list.slice(0, 6), "page=3")).toEqual([7, 8, 9]));
  it("more than a page left: the pages before are read until a row already shown", async () => {
    const many = ids(20).map((id) => ({ id }));
    expect(await next(many.filter((r) => r.id < 3 || r.id > 9), many.slice(0, 9), "page=4")).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  });
  it("a new row on top is added once, and a repeated one never twice", async () => {
    const got = await next([{ id: 99 }, ...list], list.slice(0, 3));
    expect(got).toEqual([99, 3, 4, 5]);
  });
  it("a list read by its last row asks once", async () => {
    const asked: string[] = [];
    await moreRows(async (q) => (asked.push(q), { rows: [] }), "before=12", list);
    expect(asked).toEqual(["before=12"]);
  });
  it("a failed or signed-out read of either page is given on", async () => {
    expect(await moreRows(async (q) => (q === "page=1" ? null : { rows: [] }), "page=2", list)).toBeNull();
    expect(await moreRows(async () => "signin" as const, "page=2", list)).toBe("signin");
  });
});
