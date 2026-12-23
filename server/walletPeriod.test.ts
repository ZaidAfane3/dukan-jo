/* The live Wallet's period figures and its payments table (server/wallet.ts walletOf), over a fake database.
   - R17 (owner, 19 Dec 2026): "Collected on delivery: cash orders not delivered yet" is Reports' "Still to collect" rule
     (storeNumbers stillToCollect): open statuses only; a refunded or cancelled order never.
   - The table: the orders sold in the period (on their sale day) and its cash still to collect (marked `due`), newest
     first, so its rows add up to the two figures; one cancelled before it was sold, or a card/CliQ order nobody marked
     paid, never; a refunded one is marked returned. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";
import { noPaymentsText, rowsCutText } from "@/components/walletRows";

const t = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
const iso = (ms: number) => new Date(ms).toISOString();

type Db = { orders: Record<string, unknown>[]; hist: Record<string, unknown>[]; refunds?: Record<string, unknown>[] };
const data: Db = { orders: [], hist: [] };
const query = async (sql: string) => {
  if (sql.includes("FROM order_status_history")) return { rows: data.hist };
  if (sql.includes("FROM store_orders o") && sql.includes("count(*)")) return { rows: [{ n: 0 }] };
  if (sql.includes("FROM store_orders o")) return { rows: data.orders };
  if (sql.includes("customer_name FROM store_orders")) return { rows: data.orders.map((o) => ({ id: o.id, customer_name: `Customer ${o.id}` })) };
  if (sql.includes("FROM order_refunds")) return { rows: data.refunds ?? [] };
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
  data.refunds = [];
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
  /* the table's rows beside the figures above it: they add up exactly */
  const sums = (w: Awaited<ReturnType<typeof walletOf>>) => {
    const add = (due: boolean) => w.rows.filter((r) => !!r.due === due).reduce((n, r) => n + Math.round(r.amount * 1000), 0) / 1000;
    expect([add(false), add(true)]).toEqual([w.period.sales, w.period.cashToCollect]);
  };
  it("lists what was sold in the period and the cash still to collect, and adds up to the figures", async () => {
    data.orders = [
      row("1", { status: "delivered", payment_status: "paid", created_at: iso(t("2026-12-02")), delivered: iso(t("2026-12-04")) }),
      row("2", { status: "refunded", total: "20.000", created_at: iso(t("2026-12-05")), delivered: iso(t("2026-12-06")) }),
      row("3", { status: "pending", payment_method: "cliq", payment_status: "paid", total: "10.250", created_at: iso(t("2026-12-07")) }),
      /* placed in November, sold in December */
      row("6", { status: "delivered", payment_status: "paid", total: "7.125", created_at: iso(t("2026-11-29")), delivered: iso(t("2026-12-01")) }),
      /* not delivered yet */
      row("7", { status: "shipping", total: "33.000", created_at: iso(t("2026-12-08")) }),
      /* sold, then cancelled, and sold, then moved back: still in "Your sales" */
      row("8", { status: "cancelled", total: "5.000", created_at: iso(t("2026-12-09")), delivered: iso(t("2026-12-10")) }),
      row("9", { status: "shipping", total: "6.000", created_at: iso(t("2026-12-09")), delivered: iso(t("2026-12-11")) }),
      /* sold, some of it given back */
      row("10", { status: "delivered", payment_status: "paid", total: "30.000", created_at: iso(t("2026-12-11")), delivered: iso(t("2026-12-12")) }),
      /* never listed: cancelled before it was sold, a CliQ order nobody marked paid, and one of another month */
      row("4", { status: "cancelled", created_at: iso(t("2026-12-08")) }),
      row("5", { status: "pending", payment_method: "cliq", payment_status: "test", created_at: iso(t("2026-12-09")) }),
      row("11", { status: "delivered", payment_status: "paid", created_at: iso(t("2026-11-20")), delivered: iso(t("2026-11-22")) }),
    ];
    data.hist = [
      st("2", null, "pending", t("2026-12-05")), st("2", "pending", "delivered", t("2026-12-06")), st("2", "delivered", "refunded", t("2026-12-09")),
      st("4", null, "pending", t("2026-12-08")), st("4", "pending", "cancelled", t("2026-12-09")),
      st("8", null, "pending", t("2026-12-09")), st("8", "pending", "delivered", t("2026-12-10")), st("8", "delivered", "cancelled", t("2026-12-11")),
      st("9", null, "pending", t("2026-12-09")), st("9", "pending", "delivered", t("2026-12-11")), st("9", "delivered", "shipping", t("2026-12-12")),
    ];
    data.refunds = [{ store_order_id: "10", n: "12.500" }];
    at(t("2026-12-19"));
    const w = await walletOf("9", "2026-12-01", "2026-12-31");
    expect(w.rows).toEqual([
      { n: 1010, customer: "Customer 10", pay: "cash", amount: 30, part: 12.5, at: t("2026-12-12") },
      { n: 1009, customer: "Customer 9", pay: "cash", amount: 6, off: "shipping", at: t("2026-12-11") },
      { n: 1008, customer: "Customer 8", pay: "cash", amount: 5, off: "cancelled", at: t("2026-12-10") },
      { n: 1007, customer: "Customer 7", pay: "cash", amount: 33, due: true, at: t("2026-12-08") },
      { n: 1003, customer: "Customer 3", pay: "cliq", amount: 10.25, at: t("2026-12-07") },
      { n: 1002, customer: "Customer 2", pay: "cash", amount: 20, back: true, at: t("2026-12-06") },
      { n: 1001, customer: "Customer 1", pay: "cash", amount: 52.5, at: t("2026-12-04") },
      { n: 1006, customer: "Customer 6", pay: "cash", amount: 7.125, at: t("2026-12-01") },
    ]);
    expect(w.rowsCut).toBe(0);
    sums(w);
  });
  it("an order still out at a month's end is to collect in that month and a sale in the next", async () => {
    data.orders = [row("1", { status: "refunded", created_at: iso(t("2026-11-28")), delivered: iso(t("2026-12-02")) })];
    data.hist = [st("1", null, "pending", t("2026-11-28")), st("1", "pending", "delivered", t("2026-12-02")), st("1", "delivered", "refunded", t("2026-12-05"))];
    at(t("2026-12-19"));
    const nov = await walletOf("9", "2026-11-01", "2026-11-30");
    const dec = await walletOf("9", "2026-12-01", "2026-12-31");
    expect(nov.rows).toEqual([{ n: 1001, customer: "Customer 1", pay: "cash", amount: 52.5, due: true, at: t("2026-11-28") }]);
    expect(dec.rows).toEqual([{ n: 1001, customer: "Customer 1", pay: "cash", amount: 52.5, back: true, at: t("2026-12-02") }]);
    sums(nov);
    sums(dec);
  });
  it("past 300 orders the oldest are left out and counted", async () => {
    data.orders = Array.from({ length: 305 }, (_, i) => row(String(i + 1), { status: "pending", created_at: iso(t("2026-12-02") + i * 60_000) }));
    at(t("2026-12-19"));
    const w = await walletOf("9", "2026-12-01", "2026-12-31");
    expect([w.rows.length, w.rowsCut, w.rows[0].n, w.rows[299].n]).toEqual([300, 5, 1305, 1006]);
  });
  it("counts the ones left out of each way to pay, and each tab says its own", async () => {
    /* the 7 oldest: 3 by CliQ, 4 cash */
    data.orders = Array.from({ length: 307 }, (_, i) =>
      row(String(i + 1), { ...(i < 3 ? { payment_method: "cliq", payment_status: "paid" } : {}), status: "pending", created_at: iso(t("2026-12-02") + i * 60_000) }),
    );
    at(t("2026-12-19"));
    const w = await walletOf("9", "2026-12-01", "2026-12-31");
    expect([w.rowsCut, w.rowsCutBy]).toEqual([7, { cash: 4, cliq: 3, card: 0 }]);
    expect(w.rows.some((r) => r.pay === "cliq")).toBe(false);
    expect(rowsCutText(w, "all", "ar")).toBe("لا يظهر هنا 7 طلبات من أوائل هذه الفترة.");
    expect(rowsCutText(w, "cliq", "ar")).toBe("لا يظهر هنا 3 طلبات عبر كليك من أوائل هذه الفترة.");
    expect(rowsCutText(w, "cliq", "en")).toBe("3 CliQ orders from earlier in this period aren't shown here.");
    expect(rowsCutText({ rowsCut: 1, rowsCutBy: { cash: 1, cliq: 0, card: 0 } }, "cash", "en")).toBe("1 cash on delivery order from earlier in this period isn't shown here.");
    expect(rowsCutText({ rowsCut: 1, rowsCutBy: { cash: 1, cliq: 0, card: 0 } }, "cliq", "en")).toBeNull();
    /* an answer from a server before the counts by way */
    expect([rowsCutText({ rowsCut: 7 }, "all", "en"), rowsCutText({ rowsCut: 7 }, "cliq", "en")]).toEqual(["7 orders from earlier in this period aren't shown here.", null]);
  });
  it("an empty tab names its way and its period", () => {
    expect((["day", "month", "date", "range"] as const).map((k) => noPaymentsText("all", k, "ar"))).toEqual(["لا دفعات اليوم بعد.", "لا دفعات هذا الشهر بعد.", "لا دفعات في هذا اليوم.", "لا دفعات في هذه الفترة."]);
    expect((["day", "month", "date", "range"] as const).map((k) => noPaymentsText("cliq", k, "en"))).toEqual(["No CliQ payments today yet.", "No CliQ payments this month yet.", "No CliQ payments on this day.", "No CliQ payments in this period."]);
    expect(noPaymentsText("cash", "day", "ar")).toBe("لا دفعات نقدًا عند الاستلام اليوم بعد.");
  });
});
