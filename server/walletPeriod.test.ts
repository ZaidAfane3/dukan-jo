/* The live Wallet's period figures and its payments table (server/wallet.ts walletOf), over a fake database.
   - R17 (owner, 19 Dec 2026): "Collected on delivery: cash orders not delivered yet" is Reports' "Still to collect" rule
     (storeNumbers stillToCollect): open statuses only; a refunded or cancelled order never.
   - The table: the period's orders that count, newest first; a cancelled order or a card/CliQ order nobody marked paid
     never; a refunded one is marked returned. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

const t = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
const iso = (ms: number) => new Date(ms).toISOString();

type Db = { orders: Record<string, unknown>[]; hist: Record<string, unknown>[] };
const data: Db = { orders: [], hist: [] };
const query = async (sql: string) => {
  if (sql.includes("FROM order_status_history")) return { rows: data.hist };
  if (sql.includes("FROM store_orders o") && sql.includes("count(*)")) return { rows: [{ n: 0 }] };
  if (sql.includes("FROM store_orders o")) return { rows: data.orders };
  if (sql.includes("customer_name FROM store_orders")) return { rows: data.orders.map((o) => ({ id: o.id, customer_name: `Customer ${o.id}` })) };
  if (sql.includes("FROM shops")) return { rows: [{ name: "S", store_number: 1 }] };
  return { rows: [] };
};
vi.mock("@/server/db", () => ({ db: async () => ({ query }) }));
vi.mock("@/server/settings", () => ({
  readSettings: async () => ({
    bastah_card: SETTING_DEFAULTS.bastah_card,
    payment_methods: { cod: { on: true }, cliq: { on: true }, card: { on: true } },
  }),
}));
vi.mock("@/server/storeNumber", () => ({ giveStoreNumber: async () => 1, storeNumberText: () => "1" }));

import { walletOf } from "@/server/wallet";

const row = (id: string, o: Record<string, unknown>) => ({
  id, number: 1000 + Number(id), payment_method: "cash", payment_status: "unpaid", total: "52.500", delivered: null, ...o,
});
const st = (id: string, from: string | null, to: string, at: number) => ({ store_order_id: id, field: "status", from_value: from, to_value: to, changed_at: iso(at) });
const at = (when: number) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(when));
};
afterEach(() => {
  vi.useRealTimers();
  data.orders = [];
  data.hist = [];
});

describe("R17: cash still to collect = Reports' rule", () => {
  it("refunded cash orders (before or after delivery) are never still to collect", async () => {
    data.orders = [
      /* refunded before delivery */
      row("1", { status: "refunded", payment_status: "test", created_at: iso(t("2026-12-03")) }),
      /* delivered 6 Dec, refunded 9 Dec */
      row("2", { status: "refunded", payment_status: "test", total: "22.500", created_at: iso(t("2026-12-05")), delivered: iso(t("2026-12-06")) }),
      /* still out for delivery */
      row("3", { status: "shipping", total: "33.000", created_at: iso(t("2026-12-07")) }),
    ];
    data.hist = [
      st("1", null, "pending", t("2026-12-03")), st("1", "pending", "refunded", t("2026-12-04")),
      st("2", null, "pending", t("2026-12-05")), st("2", "pending", "delivered", t("2026-12-06")), st("2", "delivered", "refunded", t("2026-12-09")),
      st("3", null, "pending", t("2026-12-07")), st("3", "pending", "shipping", t("2026-12-08")),
    ];
    at(t("2026-12-19"));
    const w = await walletOf("9", "2026-12-01", "2026-12-31");
    expect(w.period.cashToCollect).toBe(33);
    /* the refunded-after-delivery one stays a December sale (R1) */
    expect(w.period.byPay.cash).toBe(22.5);
  });
  it("a closed period counts the cash orders still on their way at its end", async () => {
    /* placed 28 Nov, delivered 2 Dec: on its way at the end of November */
    data.orders = [row("1", { status: "delivered", payment_status: "paid", created_at: iso(t("2026-11-28")), delivered: iso(t("2026-12-02")) })];
    data.hist = [st("1", null, "pending", t("2026-11-28")), st("1", "pending", "delivered", t("2026-12-02"))];
    at(t("2026-12-19"));
    expect((await walletOf("9", "2026-11-01", "2026-11-30")).period.cashToCollect).toBe(52.5);
    expect((await walletOf("9", "2026-12-01", "2026-12-31")).period.cashToCollect).toBe(0);
  });
});

describe("the payments table", () => {
  it("the period's orders that count, newest first; a refunded one marked returned", async () => {
    data.orders = [
      row("1", { status: "delivered", payment_status: "paid", created_at: iso(t("2026-12-02")), delivered: iso(t("2026-12-04")) }),
      row("2", { status: "refunded", total: "20.000", created_at: iso(t("2026-12-05")), delivered: iso(t("2026-12-06")) }),
      row("3", { status: "pending", payment_method: "cliq", payment_status: "paid", total: "10.250", created_at: iso(t("2026-12-07")) }),
      /* never listed: cancelled, a CliQ order nobody marked paid, and one placed in another month */
      row("4", { status: "cancelled", created_at: iso(t("2026-12-08")) }),
      row("5", { status: "pending", payment_method: "cliq", payment_status: "test", created_at: iso(t("2026-12-09")) }),
      row("6", { status: "delivered", payment_status: "paid", created_at: iso(t("2026-11-20")), delivered: iso(t("2026-11-22")) }),
    ];
    at(t("2026-12-19"));
    const w = await walletOf("9", "2026-12-01", "2026-12-31");
    expect(w.rows).toEqual([
      { n: 1003, customer: "Customer 3", pay: "cliq", amount: 10.25, at: t("2026-12-07") },
      { n: 1002, customer: "Customer 2", pay: "cash", amount: 20, back: true, at: t("2026-12-05") },
      { n: 1001, customer: "Customer 1", pay: "cash", amount: 52.5, at: t("2026-12-02") },
    ]);
    expect(w.rowsCut).toBe(0);
  });
  it("past 300 orders the oldest are left out and counted", async () => {
    data.orders = Array.from({ length: 305 }, (_, i) => row(String(i + 1), { status: "pending", created_at: iso(t("2026-12-02") + i * 60_000) }));
    at(t("2026-12-19"));
    const w = await walletOf("9", "2026-12-01", "2026-12-31");
    expect([w.rows.length, w.rowsCut, w.rows[0].n, w.rows[299].n]).toEqual([300, 5, 1305, 1006]);
  });
});
