import { describe, expect, it } from "vitest";
import { deletionsUndone, marksOf, mergeList } from "./listMerge";
import { inArchive } from "./orderArchive";
import { cleanOrder } from "./records";

/* An order changed on two devices: its status, the archive's marks and the reason it was deleted go together, from one
   side (STATE_FIELDS), so an order is never live and marked «محذوف» at once */
const T = 1_796_000_000_000;
const base = { id: 1001, customer: "Ali", phone: "0791234567", total: 10, status: "pending", channel: 0, created: T };
const deleted = { ...base, status: "cancelled", archived: T + 5, deletedWhy: "test order" };
const merge = (b: object, mine: object, theirs: object) =>
  JSON.parse(mergeList("seen-orders", marksOf(JSON.stringify([b]))!, JSON.stringify([mine]), JSON.stringify([theirs]))!)[0];

describe("an order deleted on one device and moved on another", () => {
  for (const status of ["processing", "delivered"]) {
    const moved = { ...base, status, ...(status === "delivered" ? { doneAt: T + 9 } : {}) };
    it(`moved to ${status}, saved second: live, with no trace of the delete`, () => {
      const out = merge(base, moved, deleted);
      expect(out).toEqual(moved);
      expect(inArchive(out, { on: true, hours: 48 }, T + 10)).toBe(false);
    });
    it(`deleted second, over ${status}: deleted, whole`, () => expect(merge(base, deleted, moved)).toEqual(deleted));
  }
  it("a note typed here does not bring the order back", () => expect(merge(base, { ...base, note: "call" }, deleted)).toEqual({ ...deleted, note: "call" }));
  it("put back on one device, a note on the other: put back", () => {
    const back = { ...base, status: "cancelled", boardAt: T + 9 };
    expect(merge(deleted, { ...deleted, note: "x" }, back)).toEqual({ ...back, note: "x" });
  });
});

describe("the archive's marks never beat a real change", () => {
  const done = { ...base, status: "delivered", doneAt: T };
  const archived = { ...done, archived: T + 5 };
  const refunded = { ...base, status: "refunded" };
  it("archived here, refunded there (either saved second): refunded", () => {
    expect(merge(done, archived, refunded)).toEqual(refunded);
    expect(merge(done, refunded, archived)).toEqual(refunded);
  });
  it("only the marks changed: kept, whichever side has them", () => {
    expect(merge(done, { ...done, note: "x" }, archived)).toEqual({ ...archived, note: "x" });
    expect(merge(done, archived, { ...done, note: "x" })).toEqual({ ...archived, note: "x" });
  });
});

describe("what goes with it", () => {
  it("deletionsUndone: only the deleted orders that are live in the merged list", () => {
    const two = { ...deleted, id: 1002 };
    expect(deletionsUndone(JSON.stringify([deleted, two]), JSON.stringify([base, two]))).toEqual([1001]);
    expect(deletionsUndone(null, "[]")).toEqual([]);
  });
  it("cleanOrder: a row mixed before this loses the reason and the archive's mark; a deleted one keeps both", () => {
    const mixed = cleanOrder({ ...deleted, status: "delivered", doneAt: T })!;
    expect(mixed.deletedWhy).toBeUndefined();
    expect(mixed.archived).toBeUndefined();
    expect(cleanOrder({ ...deleted })).toMatchObject({ status: "cancelled", archived: T + 5, deletedWhy: "test order" });
    expect(cleanOrder({ ...base, status: "delivered", archived: T })!.archived).toBe(T);
  });
});

describe("a new order the server gave another number, its answer lost", () => {
  const added = { ...base, id: 1005, customer: "Huda", total: 20, created: T + 50 };
  const kept = { ...added, id: 1006 };
  const both = (mine: object[], theirs: object[], from: object[] = [base]) =>
    JSON.parse(mergeList("seen-orders", marksOf(JSON.stringify(from))!, JSON.stringify(mine), JSON.stringify(theirs))!);
  it("is one order, under the server's number", () => expect(both([added, base], [kept, base])).toEqual([kept, base]));
  it("keeps what was done to it here since", () => expect(both([{ ...added, status: "processing" }, base], [kept, base])).toEqual([{ ...kept, status: "processing" }, base]));
  it("also when the server's copy was already heard, and when its first number is another order there", () => {
    expect(both([{ ...added, status: "processing" }, base], [kept, base], [kept, base])).toEqual([{ ...kept, status: "processing" }, base]);
    const other = { ...base, id: 1005, customer: "Omar", created: T + 7 };
    expect(both([added], [other, kept])).toEqual([other, kept]);
  });
  it("two different orders are never joined, nor one with two of them", () => {
    for (const x of [{ created: T + 51 }, { channel: 1 }, { customer: "Omar" }, { phone: "0780000000" }, { total: 21 }])
      expect(both([added], [{ ...kept, ...x }])).toHaveLength(2);
    expect(both([{ ...added, created: 0 }], [{ ...kept, created: 0 }])).toHaveLength(2);
    expect(both([added, { ...added, id: 1004 }], [kept]).map((x: { id: number }) => x.id)).toEqual([1006, 1004]);
  });
});
