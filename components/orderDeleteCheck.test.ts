/* «حذف» in the Orders delete dialog reads the order's history again before deleting (orderDeleteRule.ts
   afterDeleteCheck). On a slow line that read takes seconds; if he closes the dialog («إلغاء», Escape, a click outside)
   or opens it again for another order meanwhile, the order must not be deleted when the read comes back (r3 PR #47:
   it was, with his old reason). Orders.tsx numbers each opening (deleteTurn) and passes it here. */
import { describe, expect, it } from "vitest";
import { afterDeleteCheck } from "./orderDeleteRule";

/* a history read that answers when the test says so */
function slowRead<T>() {
  let answer!: (v: T | null) => void;
  const read = new Promise<T | null>((r) => (answer = r));
  return { read: () => read, answer };
}

describe("the delete dialog deletes only for the opening he pressed «حذف» in (r3 PR #47)", () => {
  it("closed while the history was being read: nothing is deleted", async () => {
    let turn = 1;
    const r = slowRead<Map<number, unknown>>();
    const got = afterDeleteCheck(turn, () => turn, r.read);
    turn += 1; // «إلغاء»
    r.answer(new Map());
    expect((await got).kind).toBe("gone");
  });

  it("closed and opened again (for another order) meanwhile: nothing is deleted", async () => {
    let turn = 4;
    const r = slowRead<Map<number, unknown>>();
    const got = afterDeleteCheck(turn, () => turn, r.read);
    turn += 2; // closed, then opened again
    r.answer(new Map());
    expect((await got).kind).toBe("gone");
  });

  it("still open: the facts come back to delete with, or 'failed' when the read did not come", async () => {
    const turn = 7;
    const facts = new Map([[1042, { sale: false }]]);
    expect(await afterDeleteCheck(turn, () => turn, async () => facts)).toEqual({ kind: "ok", facts });
    expect(await afterDeleteCheck(turn, () => turn, async () => null)).toEqual({ kind: "failed" });
  });

  it("closed while a read that fails was on its way: 'gone', not the failure words on a closed dialog", async () => {
    let turn = 2;
    const r = slowRead<Map<number, unknown>>();
    const got = afterDeleteCheck(turn, () => turn, r.read);
    turn += 1;
    r.answer(null);
    expect((await got).kind).toBe("gone");
  });
});
