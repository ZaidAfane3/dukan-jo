/* The Abandoned carts file reads every page of carts (audit round 3, finding 35): it used to stop at 40 pages (4,000
   carts) with nothing said. Past the safety cap it says so above the table, in Arabic and English. */
import { beforeEach, describe, expect, it, vi } from "vitest";

let calls = 0;
let pages = 0;
vi.mock("./merchantApi", () => ({
  onServer: () => true,
  merchantCall: async () => {
    calls++;
    const carts = Array.from({ length: 100 }, (_, i) => ({ name: `N${calls}-${i}`, lines: [{ name: "A", qty: 1 }], total: 5, updatedAt: "2026-12-18T10:00:00Z", reminders: 0, remindedAt: null, recovered: false, order: null, recoveredAt: null }));
    return { status: 200, data: { result: "ok", carts, next: calls < pages ? `c${calls}` : null } };
  },
}));

import { CART_PAGES_MAX, reportTable } from "./reportFiles";

const make = async (lang: "ar" | "en") => {
  const t = await reportTable({ id: 1, name: "Carts", section: 4, range: 1, format: 0, columns: ["customer", "total"] } as never, { lang, orders: [], products: [], visits: null, signedIn: true, storeName: "S", now: new Date("2026-12-19T12:00:00+03:00") } as never);
  if (!t) throw new Error("no file");
  return t;
};

describe("the Abandoned carts file reads every page", () => {
  beforeEach(() => {
    calls = 0;
  });

  it("4,200 carts (42 pages of 100): all of them, no note", async () => {
    pages = 42;
    const t = await make("en");
    expect(calls).toBe(42);
    expect(t.rows.length - 1).toBe(4200);
    expect(t.meta.find(([k]) => k === "Note")).toBeUndefined();
  });

  it("past the safety cap: the newest carts, and a line above the table says so (English)", async () => {
    pages = CART_PAGES_MAX + 5;
    const t = await make("en");
    const n = CART_PAGES_MAX * 100;
    expect(calls).toBe(CART_PAGES_MAX);
    expect(t.rows.length - 1).toBe(n);
    expect(Object.fromEntries(t.meta).Note).toBe(`This file shows only the newest ${n.toLocaleString("en-US")} abandoned carts`);
  });

  it("past the safety cap, in Arabic", async () => {
    pages = CART_PAGES_MAX + 1;
    const t = await make("ar");
    expect(Object.fromEntries(t.meta)["ملاحظة"]).toBe(`يعرض هذا الملف أحدث ${(CART_PAGES_MAX * 100).toLocaleString("en-US")} سلة متروكة فقط`);
  });

  it("exactly at the cap with no next page: no note", async () => {
    pages = CART_PAGES_MAX;
    const t = await make("en");
    expect(Object.fromEntries(t.meta).Note).toBeUndefined();
  });
});
