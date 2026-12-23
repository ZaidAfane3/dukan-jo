/* An order the merchant added himself, refunded by a return whose answer was lost (components/handRefunds.ts) */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanFacts } from "./orderFacts";
import { allBackOf, markHandRefunded } from "./handRefunds";
import { handFactsOf } from "./storeOrderRows";

const order = (id: number, x: object = {}) => ({ id, customer: "H", phone: "0790000000", status: "delivered", channel: 0, pay: "cash", created: 1_760_000_000_000, total: 10, items: [{ id: 1, name: "Oud", qty: 1, price: 10 }], ...x });
let kept: string | null = null;
let writes = 0;
const list = () => JSON.parse(kept ?? "[]") as Record<string, unknown>[];

beforeEach(() => {
  writes = 0;
  vi.stubGlobal("localStorage", { getItem: () => kept, setItem: (_k: string, v: string) => ((kept = v), writes++) });
});
afterEach(() => vi.unstubAllGlobals());

describe("markHandRefunded", () => {
  it("marks only the delivered ones asked for, without the archive's marks, and once", () => {
    kept = JSON.stringify([order(1, { boardAt: 5, doneAt: 4 }), order(2), order(3, { channel: 1 })]);
    expect(markHandRefunded([1, 3])).toBe(true);
    expect(list().map((x) => x.status)).toEqual(["refunded", "delivered", "delivered"]);
    expect(list()[0]).not.toHaveProperty("boardAt");
    expect(list()[0]).not.toHaveProperty("doneAt");
    expect(markHandRefunded([1, 3])).toBe(false);
    expect(writes).toBe(1);
  });

  it("leaves one he has moved himself, and writes nothing with nothing to do", () => {
    kept = JSON.stringify([order(1, { status: "cancelled" })]);
    expect(markHandRefunded([1])).toBe(false);
    expect(markHandRefunded([])).toBe(false);
    kept = null;
    expect(markHandRefunded([1])).toBe(false);
    expect(writes).toBe(0);
  });

  it("the server's mark comes through the facts, only when it is true", () => {
    expect(allBackOf(handFactsOf({ 7: { allBack: true }, 8: { allBack: "yes", soldAt: 5 }, 9: { soldAt: 5 } }))).toEqual([7]);
    expect(cleanFacts({ allBack: 1 })).toBeUndefined();
  });
});
