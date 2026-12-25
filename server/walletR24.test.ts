/* The live Wallet, round 3 (owner's rule R24, 20 Dec 2026), over a fake database. Each case failed before the fix.
   - #7/#16/#25: "Collected on delivery: cash not delivered yet" is Reports' Payments "Still to collect" (one rule,
     storeNumbers collectInPeriod): a cash sale moved back in the same period is in "Your sales", never also to collect.
   - #39: the Wallet writes money to the fils (never cut to 2 decimals). */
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
  if (sql.includes("customer_name FROM store_orders")) return { rows: [] };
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
import { factsOf, type HistoryRow } from "@/components/orderHistory";
import { paymentsReport, type CountedOrder } from "@/components/storeNumbers";
import { dayNumberOfKey, dayNumberStart } from "@/components/jordanTime";
import { merchantMoney as money } from "@/components/moneyText";

const row = (id: string, o: Record<string, unknown>) => ({
  id, number: 1000 + Number(id), payment_method: "cash", payment_status: "unpaid", total: "52.500", delivered: null, ...o,
});
type H = [field: "status" | "payment", from: string | null, to: string, at: number];
const hist = (id: string, list: H[]) => list.map(([field, from, to, at]) => ({ store_order_id: id, field, from_value: from, to_value: to, changed_at: iso(at) }));
const at = (when: number) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(when));
};
afterEach(() => {
  vi.useRealTimers();
  data.orders = [];
  data.hist = [];
});
const span = (from: string, to: string) => ({ from: dayNumberStart(dayNumberOfKey(from) as number), to: dayNumberStart((dayNumberOfKey(to) as number) + 1) });

/* Reports' Payments for one store cash order and its history (the merchant's rows, as storeOrders gives them) */
const payments = (o: { total: number; delivery: number; status: string; created: number }, list: H[], from: string, to: string) => {
  const rows: HistoryRow[] = list.map(([field, f, to2, a]) => ({ field, from: f, to: to2, at: a }));
  const payment = (o.status === "delivered" ? "paid" : "test") as CountedOrder["payment"];
  const facts = factsOf({ status: o.status as CountedOrder["status"], channel: 1, pay: "cash", payment, created: o.created }, rows, [], true);
  const order = { id: 1, customer: "c", phone: "", total: o.total, delivery: o.delivery, items: [{ name: "x", qty: 1, price: o.total - o.delivery }], status: o.status, channel: 1, pay: "cash", payment, created: o.created, store: true, facts } as unknown as CountedOrder;
  return paymentsReport([order], span(from, to)).cash;
};

describe("#7/#16/#25: cash still to collect is Reports' rule (a sale moved back is not counted twice)", () => {
  it("#1046: 52.500, delivered 5 Dec, moved back 8 Dec, still out: a December sale, nothing still to collect", async () => {
    const list: H[] = [
      ["status", null, "pending", t("2026-12-03")],
      ["status", "pending", "delivered", t("2026-12-05")],
      ["payment", "test", "paid", t("2026-12-05")],
      ["status", "delivered", "shipping", t("2026-12-08")],
      ["payment", "paid", "test", t("2026-12-08")],
    ];
    data.orders = [row("46", { number: 1046, status: "shipping", payment_status: "test", created_at: iso(t("2026-12-03")), delivered: iso(t("2026-12-05")) })];
    data.hist = hist("46", list);
    at(t("2026-12-19"));
    const w = await walletOf("9", "2026-12-01", "2026-12-31");
    const pr = payments({ total: 52.5, delivery: 2.5, status: "shipping", created: t("2026-12-03") }, list, "2026-12-01", "2026-12-31");
    expect(w.period.byPay.cash).toBe(52.5);
    expect(pr.received).toBe(52.5);
    expect(w.period.cashToCollect).toBe(pr.toCollect);
    expect(w.period.cashToCollect).toBe(0);
  });

  it("#2005: 22.500, delivered 6 Dec, moved back 9 Dec, Wallet made 5 Jan: 22.500 shown once", async () => {
    const list: H[] = [
      ["status", null, "pending", t("2026-12-02")],
      ["status", "pending", "delivered", t("2026-12-06")],
      ["status", "delivered", "shipping", t("2026-12-09")],
    ];
    data.orders = [row("5", { number: 2005, status: "shipping", payment_status: "test", total: "22.500", created_at: iso(t("2026-12-02")), delivered: iso(t("2026-12-06")) })];
    data.hist = hist("5", list);
    at(t("2027-01-05"));
    const w = await walletOf("9", "2026-12-01", "2026-12-31");
    const pr = payments({ total: 22.5, delivery: 2.5, status: "shipping", created: t("2026-12-02") }, list, "2026-12-01", "2026-12-31");
    expect([w.period.byPay.cash, w.period.cashToCollect]).toEqual([22.5, 0]);
    expect(w.period.cashToCollect).toBe(pr.toCollect);
  });

  it("control: a cash order never delivered, still out: to collect on both screens", async () => {
    const list: H[] = [
      ["status", null, "pending", t("2026-12-03")],
      ["status", "pending", "shipping", t("2026-12-04")],
    ];
    data.orders = [row("47", { status: "shipping", payment_status: "test", created_at: iso(t("2026-12-03")) })];
    data.hist = hist("47", list);
    at(t("2026-12-19"));
    const w = await walletOf("9", "2026-12-01", "2026-12-31");
    const pr = payments({ total: 52.5, delivery: 2.5, status: "shipping", created: t("2026-12-03") }, list, "2026-12-01", "2026-12-31");
    expect(w.period.cashToCollect).toBe(52.5);
    expect(pr.toCollect).toBe(52.5);
  });
});

describe("#39: the Wallet's money to the fils", () => {
  it("never cut to 2 decimals", () => {
    expect(money(0.234)).toBe("0.234");
    expect(money(0.004)).toBe("0.004");
    expect(money(14.475)).toBe("14.475");
    expect(money(2459.92)).toBe("2,459.92");
    expect(money(22)).toBe("22.00");
    expect(money(0)).toBe("0.00");
  });
});
