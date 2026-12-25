/* The rule asked for each changed item of a list (change.ts itemRule), when very many are changed at once */
import { afterEach, describe, expect, it, vi } from "vitest";
import { LISTS, type Lists, type Row } from "@/components/store/kinds";
import { holdOver } from "@/components/store/ops";
import { itemRule, type Tx } from "./change";

const MOST = 300;
const row = (id: number, name = `R${id}`): Row => ({ id, name, amount: 1, unit: 0, channel: 0, discount: 0, active: true });
const names = (list: readonly Row[]) => list.map((r) => r.name);

async function changed(n: number) {
  const held = holdOver(async () => JSON.stringify(Array.from({ length: MOST }, (_, i) => row(i + 1))), Date.now());
  const rows = await held.rows("reminders");
  held.setRows("reminders", rows.map((r, i) => (i < n ? { ...r, active: false } : r)));
  return { held, t: { held, touched: held.touched } as unknown as Tx };
}
afterEach(() => vi.restoreAllMocks());

describe("itemRule", () => {
  it("reads the list once, and writes it once, however many are changed", async () => {
    const { held, t } = await changed(MOST);
    const clean = vi.spyOn(LISTS.reminders, "clean");
    const write = vi.spyOn(held, "setRows");
    expect(await itemRule("reminders", async (_, { next }) => ({ ...next, discount: 5 }))(t)).toBeNull();
    /* each item as it was, as it is now, and in the list */
    expect(clean.mock.calls.length).toBeLessThanOrEqual(3 * MOST);
    expect(write).toHaveBeenCalledTimes(1);
    expect((await held.rows("reminders")).every((r) => r.discount === 5)).toBe(true);
  });

  it("the others are the list as it is, with what the rule made of the ones before", async () => {
    const { held, t } = await changed(2);
    const seen: string[][] = [];
    const rule = itemRule("reminders", async (_, { next, others }) => {
      seen.push(names(others as Lists["reminders"][] as unknown as Row[]).slice(0, 3) as string[]);
      return { ...next, name: `${next.name}!` };
    });
    expect(await rule(t)).toBeNull();
    expect(seen).toEqual([["R2", "R3", "R4"], ["R1!", "R3", "R4"]]);
    expect(names(await held.rows("reminders")).slice(0, 3)).toEqual(["R1!", "R2!", "R3"]);
  });
});
