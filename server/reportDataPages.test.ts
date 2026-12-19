/* GET /api/orders?all=1 is read page by page (components/useStoreOrders.ts). Each page reads only its own orders' status
   history and refunds, and the orders he keeps himself (their history and the seen-orders list) only with the first
   page: never the whole account's history once per page (R32). */
import { describe, expect, it } from "vitest";
import { orderFactsFor } from "./reportData";

type Call = { sql: string; args: unknown[] };
function client() {
  const calls: Call[] = [];
  const at = new Date("2026-12-01T10:00:00+03:00");
  const c = {
    query: async (sql: string, args: unknown[]) => {
      calls.push({ sql, args });
      if (sql.includes("order_status_history")) {
        return { rows: [{ order_no: 5, store_order_id: "101", source: "store", field: "status", from_value: "pending", to_value: "delivered", changed_at: at }] };
      }
      return { rows: [] };
    },
  };
  return { c, calls };
}

describe("orderFactsFor a page of store orders (R32)", () => {
  const page = [{ serverId: "101", status: "delivered" as const }, { serverId: "102", status: "pending" as const }];
  it("a later page reads only its own orders' history and refunds, and never the seen-orders list", async () => {
    const { c, calls } = client();
    const got = await orderFactsFor(c as never, "7", page, false);
    const hist = calls.find((x) => x.sql.includes("order_status_history"))!;
    const refunds = calls.find((x) => x.sql.includes("order_refunds"))!;
    for (const q of [hist, refunds]) {
      expect(q.sql).toMatch(/store_order_id = ANY\(\$2::bigint\[\]\)/);
      expect(q.sql).not.toMatch(/'hand'/);
      expect(q.args).toEqual(["7", ["101", "102"]]);
    }
    expect(calls.some((x) => x.sql.includes("store_data"))).toBe(false);
    expect(got.store.get("101")?.soldAt).toBe(new Date("2026-12-01T10:00:00+03:00").getTime());
  });
  it("the first page also reads the orders he keeps himself, once", async () => {
    const { c, calls } = client();
    await orderFactsFor(c as never, "7", page, true);
    const hist = calls.find((x) => x.sql.includes("order_status_history"))!;
    expect(hist.sql).toMatch(/source = 'hand' OR/);
    expect(hist.sql).toMatch(/store_order_id = ANY\(\$2::bigint\[\]\)/);
    expect(calls.filter((x) => x.sql.includes("store_data"))).toHaveLength(1);
  });
  it("a later page with no orders reads nothing", async () => {
    const { c, calls } = client();
    await orderFactsFor(c as never, "7", [], false);
    expect(calls).toEqual([]);
  });
});
