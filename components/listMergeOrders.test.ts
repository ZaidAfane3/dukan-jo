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
