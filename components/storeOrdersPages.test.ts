/* Reports, the dashboard and every file read every store order a period needs (round 3, R26): GET /api/orders?all=1 is
   read page by page until "next" is null; past the most pages read, every page and file says which orders were not
   read (and their later sales, refunds and commission), never a silent cut. */
import { describe, expect, it, vi } from "vitest";
vi.mock("./merchantApi", () => ({ onServer: () => true, merchantCall: async () => null }));
import { fetchStoreOrders, STORE_ORDERS_PAGES } from "./useStoreOrders";
import { reportTable, type ReportInputs, type SavedReport } from "./reportFiles";

const J = (iso: string) => new Date(`${iso}+03:00`).getTime();
const row = (id: number, created: number) => ({ serverId: String(id), id, customer: "A", phone: "", total: 10, status: "delivered", channel: 1, pay: "cash", payment: "unpaid", created });

/* a server with `n` store orders, `per` a page, newest first */
function server(n: number, per: number) {
  const asked: string[] = [];
  const get = (async (url: string) => {
    asked.push(url);
    const before = Number(new URL(url, "http://x").searchParams.get("before") ?? n + 1);
    const ids = Array.from({ length: n }, (_, i) => n - i).filter((id) => id < before).slice(0, per);
    const next = ids.length === per && ids[ids.length - 1] > 1 ? String(ids[ids.length - 1]) : null;
    return { ok: true, json: async () => ({ orders: ids.map((id) => row(id, J("2026-01-01T10:00:00") + id * 60_000)), handFacts: {}, next }) };
  }) as unknown as typeof fetch;
  return { get, asked };
}

describe("every store order, page by page (R26)", () => {
  it("reads every page until there is no next one", async () => {
    const s = server(25, 10);
    const got = await fetchStoreOrders(new AbortController().signal, s.get);
    expect(got.rows.length).toBe(25);
    expect(s.asked).toEqual(["/api/orders?all=1", "/api/orders?all=1&before=16", "/api/orders?all=1&before=6"]);
    expect(got.cutBefore).toBeNull();
  });
  it("past the most pages read, says from when the figures are complete", async () => {
    const s = server(STORE_ORDERS_PAGES * 2 + 5, 2);
    const got = await fetchStoreOrders(new AbortController().signal, s.get);
    expect(got.rows.length).toBe(STORE_ORDERS_PAGES * 2);
    expect(got.cutBefore).toBe(Math.min(...got.rows.map((o) => o.created)));
  });
  it("a file whose period starts before the oldest order read says so above its table", async () => {
    const report: SavedReport = { id: J("2026-12-01T10:00:00"), name: "Sales", section: 0, range: 0, columns: ["day", "net"] } as SavedReport;
    const input: ReportInputs = { lang: "en", orders: [], products: [], visits: null, signedIn: false, storeName: "S", now: new Date(J("2026-12-19T12:00:00")), rateBp: 250, cutBefore: J("2026-12-15T09:00:00") };
    const t = await reportTable(report, input);
    expect(t?.meta.some(([k, v]) => k === "Note: orders" && v.includes("15 Dec 2026"))).toBe(true);
    const whole = await reportTable(report, { ...input, cutBefore: null });
    expect(whole?.meta.some(([k]) => k === "Note: orders")).toBe(false);
  });
});

/* R32: a cut list can miss an unread older order's later sale, refund or commission in ANY period, so every page and file
   built from it says so, whatever the period; and big stores (200,000 orders and more) are read whole */
describe("the cut note on every period, and the cap (R32)", () => {
  const Z = { visitors: 0, visits: 0, views: 0 };
  const visits = { lastHour: Z, today: Z, yesterday: Z, week: Z, days30: Z, month: Z, minutes: [], hours: [], days: [], sources: [], products: [], history: [] };
  it("a period wholly after the cut says so in every file built from the orders, Visitors included", async () => {
    const now = new Date(J("2026-12-19T12:00:00"));
    const input: ReportInputs = { lang: "en", orders: [], products: [], visits: visits as never, signedIn: false, storeName: "S", now, rateBp: 250, cutBefore: J("2026-06-01T09:00:00") };
    for (const section of [0, 1, 2, 3, 5, 6, 7]) {
      const report = { id: J("2026-12-01T10:00:00"), name: "x", section, range: 3, format: 0, period: { kind: "month", year: 2026, month: 12 }, columns: ["day"] } as SavedReport;
      const t = await reportTable(report, input);
      const note = t?.meta.find(([k]) => k === "Note: orders")?.[1] ?? "";
      expect([section, note]).toEqual([section, expect.stringContaining("1 Jun 2026, 09:00")]);
      expect(note).toMatch(/later sales, refunds and commission, are not counted/);
    }
    const ar = await reportTable({ id: J("2026-12-01T10:00:00"), name: "x", section: 3, range: 3, format: 0, period: { kind: "month", year: 2026, month: 12 }, columns: ["day"] } as SavedReport, { ...input, lang: "ar" });
    expect(ar?.meta.find(([k]) => k === "ملاحظة: الطلبات")?.[1]).toMatch(/بيع واسترجاع وعمولة، غير محسوبة/);
  });
  it("a store with 250,000 orders is read whole at the server's page size", async () => {
    const { ALL_ORDERS_PAGE, STORE_ORDERS_CAP } = await import("./orderCut");
    expect(STORE_ORDERS_CAP).toBeGreaterThanOrEqual(200_000);
    const s = server(250_000, ALL_ORDERS_PAGE);
    const t0 = performance.now();
    const got = await fetchStoreOrders(new AbortController().signal, s.get);
    const ms = performance.now() - t0;
    expect(got.rows.length).toBe(250_000);
    expect(got.cutBefore).toBeNull();
    /* linear, not quadratic: a quarter of a million rows in a few seconds at most */
    expect(ms).toBeLessThan(15_000);
  }, 60_000);
});
