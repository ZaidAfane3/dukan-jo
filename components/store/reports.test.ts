/* The reports he made: how a saved one is read, and what one change of them does */
import { describe, expect, it } from "vitest";
import { FILES } from "../reportColumns";
import { holdOver, runOps, type Op } from "./ops";
import { cleanReport, REPORT_TYPES, reportList } from "./reports";

const NOW = Date.UTC(2026, 11, 24, 9);
const one = (id: number, more: object = {}) => ({ id, name: `R${id}`, section: 0, range: 2, format: 0, ...more });
const run = async (list: object[], op: object) => {
  const held = holdOver(async () => JSON.stringify(list), NOW);
  const r = await runOps(held, [{ kind: "reports", ...op } as Op], { now: NOW, facts: {} });
  const [w] = await held.written();
  return { r, list: w ? (JSON.parse(w.text) as { id: number; name: string }[]) : null };
};
const value = { name: "Month", section: 7, range: 2, format: 1 };

it("there is a file for each type", () => expect(Object.keys(FILES)).toHaveLength(REPORT_TYPES));

it("one that can't be read is left out, one of an old period reads as this month", () => {
  expect(cleanReport(one(1, { range: 0 }))).toEqual(one(1));
  expect(cleanReport(one(1, { columns: ["total", "total", "<b>", 5] }))).toEqual(one(1, { columns: ["total"] }));
  for (const bad of [{ id: "1" }, { name: "x" }, { section: REPORT_TYPES }, { range: 3 }, { range: 3, period: { kind: "year", year: 2026 } }]) expect(cleanReport(one(1, bad)), JSON.stringify(bad)).toBeNull();
});

describe("one change", () => {
  it("a new one is the first, dated by when it was made even beside one of that moment", async () => {
    expect((await run([one(5)], { op: "add", id: "nabcdefgh1", value })).list?.map((x) => x.id)).toEqual([NOW, 5]);
    expect((await run([one(NOW), one(5)], { op: "add", id: "nabcdefgh1", value })).list?.map((x) => x.id)).toEqual([NOW + 1, NOW, 5]);
  });

  it("the fifty-first takes the oldest one's place", async () => {
    const { list } = await run(Array.from({ length: 50 }, (_, i) => one(100 - i)), { op: "add", id: "nabcdefgh1", value });
    expect([list?.length, list?.at(-1)?.id]).toEqual([reportList.most, 52]);
  });
});
