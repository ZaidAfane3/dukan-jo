/* "Stock at period end" (server/reportData.ts stockAt) for a product that had no limit then and was given a count later:
   the first change after the moment started from unlimited, so the stock then was "No limit" (null), not 0. The move
   is marked when it is made (components/reportFacts.ts stockMoves fromUnlimited, kept by noteStockMoves as
   stock_history.from_unlimited); older rows without the mark keep the count rule. */
import { describe, expect, it, vi } from "vitest";
vi.mock("@/server/db", () => ({ db: async () => ({}) }));
import { stockMoves } from "@/components/reportFacts";
import { noteStockMoves, stockAt } from "./reportData";

const t = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
type Row = { id: number; product_id: number; size: string; colour: string; change: number; stock_after: number | null; reason: string; from_unlimited?: boolean; changed_at: Date };

/* a stand-in for Postgres: the two DISTINCT ON reads of stock_history and the saved products */
function fakeDb(history: Row[], productsNow: unknown) {
  return {
    query: async (sql: string, values: unknown[]) => {
      if (/FROM store_data/.test(sql) && values[1] === "seen-products") return { rows: [{ value: JSON.stringify(productsNow) }] };
      const at = (values[1] as Date).getTime();
      const before = /changed_at < \$2/.test(sql);
      const pick = history.filter((r) => (before ? r.changed_at.getTime() < at : r.changed_at.getTime() >= at)).sort((a, b) => (before ? b.id - a.id : a.id - b.id));
      const seen = new Set<string>();
      return { rows: pick.filter((r) => { const k = `${r.product_id}|${r.size}|${r.colour}`; if (seen.has(k)) return false; seen.add(k); return true; }) };
    },
  };
}

const P = (o: Record<string, unknown>) => ({ id: 5, name: "Oud", price: 10, ...o });

describe("stock at a moment for a product unlimited then", () => {
  it("unlimited until 20 Jan, then 5: December's stock at the end is No limit", async () => {
    const before = [P({ unlimited: true, quantity: 0 })];
    const after = [P({ unlimited: false, quantity: 5 })];
    const moves = stockMoves(before, after);
    expect(moves).toEqual([{ productId: 5, size: "", colour: "", change: 5, after: 5, added: false, fromUnlimited: true }]);
    /* what noteStockMoves writes */
    const asked: unknown[][] = [];
    await noteStockMoves({ query: async (_sql: string, v: unknown[]) => (asked.push(v), { rows: [] }) } as never, 1, moves, "edit");
    expect(asked[0][9]).toEqual([true]);
    const history: Row[] = moves.map((m, i) => ({ id: i + 1, product_id: m.productId, size: m.size, colour: m.colour, change: m.change, stock_after: m.after, reason: "edit", from_unlimited: (asked[0][9] as boolean[])[i], changed_at: new Date(t("2027-01-20")) }));
    const got = await stockAt(fakeDb(history, after) as never, 1, t("2027-01-01", "00:00"));
    expect(got[5]).toBeNull();
  });

  /* the unlimited leaf taken away (colours or sizes given, or put in the bin) is marked too, so the product's stock
     then is No limit, not 0 */
  let nextId = 100;
  const written = async (before: unknown, after: unknown, at: number): Promise<Row[]> => {
    const moves = stockMoves(before, after);
    const asked: unknown[][] = [];
    await noteStockMoves({ query: async (_sql: string, v: unknown[]) => (asked.push(v), { rows: [] }) } as never, 1, moves, "edit");
    const v = asked[0] ?? [];
    return moves.map((m, i) => ({ id: nextId++, product_id: m.productId, size: m.size, colour: m.colour, change: m.change, stock_after: m.after, reason: (v[8] as string[])[i], from_unlimited: (v[9] as boolean[])[i], changed_at: new Date(at) }));
  };
  const END_DEC = t("2027-01-01", "00:00");

  it("unlimited all December, given colours on 10 Jan: December's stock at the end is No limit", async () => {
    const before = [P({ unlimited: true, quantity: 0 })];
    const after = [P({ unlimited: false, quantity: 10, colours: [{ id: "blk", ar: "أسود", en: "Black", hex: "#000000", quantity: 4 }, { id: "gld", ar: "ذهبي", en: "Gold", hex: "#ffd700", quantity: 6 }] })];
    expect(stockMoves(before, after)).toContainEqual({ productId: 5, size: "", colour: "", change: 0, after: 0, added: false, fromUnlimited: true });
    const rows = await written(before, after, t("2027-01-10"));
    expect((await stockAt(fakeDb(rows, after) as never, 1, END_DEC))[5]).toBeNull();
    /* and from 10 Jan on, the colours' count */
    expect((await stockAt(fakeDb(rows, after) as never, 1, t("2027-01-11")))[5]).toBe(10);
  });

  it("unlimited all December, given sizes on 10 Jan: No limit", async () => {
    const before = [P({ id: 6, kind: "clothing", unlimited: true, quantity: 0 })];
    const after = [P({ id: 6, kind: "clothing", unlimited: false, quantity: 7, sizes: [{ name: "S", quantity: 3 }, { name: "M", quantity: 4 }] })];
    const rows = await written(before, after, t("2027-01-10"));
    expect((await stockAt(fakeDb(rows, after) as never, 1, END_DEC))[6]).toBeNull();
  });

  it("unlimited, put in the bin on 5 Jan and restored on 10 Jan: December is No limit", async () => {
    const live = [P({ id: 7, unlimited: true, quantity: 0 })];
    const binned = [{ ...live[0], deletedAt: t("2027-01-05") }];
    const rows = [...(await written(live, binned, t("2027-01-05"))), ...(await written(binned, live, t("2027-01-10")))];
    expect((await stockAt(fakeDb(rows, live) as never, 1, END_DEC))[7]).toBeNull();
  });

  it("a counted product given colours later keeps its count then", async () => {
    const before = [P({ id: 8, quantity: 3 })];
    const after = [P({ id: 8, quantity: 10, colours: [{ id: "blk", ar: "أسود", en: "Black", hex: "#000000", quantity: 10 }] })];
    const rows = await written(before, after, t("2027-01-10"));
    expect((await stockAt(fakeDb(rows, after) as never, 1, END_DEC))[8]).toBe(3);
  });

  /* r2 PR #47: an unlimited product with colours and no sizes keeps its colours' old numbers (0 or a hidden count);
     the store sells it without a count, so its stock is No limit, never their sum */
  it("an unlimited product with colours and no sizes is No limit, never its colours' numbers", async () => {
    const colours = (b: number, g: number) => [{ id: "blk", ar: "أسود", en: "Black", hex: "#000000", quantity: b }, { id: "gld", ar: "ذهبي", en: "Gold", hex: "#ffd700", quantity: g }];
    for (const [b, g] of [[0, 0], [4, 6]]) {
      const now = [P({ id: 9, unlimited: true, quantity: 0, colours: colours(b, g) })];
      expect((await stockAt(fakeDb([], now) as never, 1, END_DEC))[9]).toBeNull();
    }
    /* given counted colours on 10 Jan: December is No limit, from then the colours' count */
    const before = [P({ id: 9, unlimited: true, quantity: 0, colours: colours(0, 0) })];
    const after = [P({ id: 9, unlimited: false, quantity: 10, colours: colours(4, 6) })];
    const rows = await written(before, after, t("2027-01-10"));
    expect((await stockAt(fakeDb(rows, after) as never, 1, END_DEC))[9]).toBeNull();
    expect((await stockAt(fakeDb(rows, after) as never, 1, t("2027-01-11")))[9]).toBe(10);
    /* counted colours made unlimited on 10 Jan: December keeps the count, from then No limit */
    const rows2 = await written(after, before, t("2027-01-10"));
    expect((await stockAt(fakeDb(rows2, before) as never, 1, END_DEC))[9]).toBe(10);
    expect((await stockAt(fakeDb(rows2, before) as never, 1, t("2027-01-11")))[9]).toBeNull();
    /* a product in sizes is always counted, whatever its flag says */
    const sized = [P({ id: 10, kind: "clothing", unlimited: true, quantity: 0, sizes: [{ name: "M", quantity: 2 }], colours: [{ id: "blk", ar: "أسود", en: "Black", hex: "#000000", sizes: { M: 2 } }] })];
    expect((await stockAt(fakeDb([], sized) as never, 1, END_DEC))[10]).toBe(2);
  });

  it("a count changed later still gives the count it started from; an old row without the mark keeps that rule", async () => {
    const before = [P({ quantity: 3 })];
    const after = [P({ quantity: 5 })];
    const moves = stockMoves(before, after);
    expect(moves[0].fromUnlimited).toBeUndefined();
    const row = (from_unlimited?: boolean): Row => ({ id: 1, product_id: 5, size: "", colour: "", change: 2, stock_after: 5, reason: "edit", ...(from_unlimited === undefined ? {} : { from_unlimited }), changed_at: new Date(t("2027-01-20")) });
    expect((await stockAt(fakeDb([row(false)], after) as never, 1, t("2027-01-01", "00:00")))[5]).toBe(3);
    expect((await stockAt(fakeDb([row()], after) as never, 1, t("2027-01-01", "00:00")))[5]).toBe(3);
  });
});
