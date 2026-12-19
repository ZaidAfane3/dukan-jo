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
      if (/seen-products/.test(sql)) return { rows: [{ value: JSON.stringify(productsNow) }] };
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
