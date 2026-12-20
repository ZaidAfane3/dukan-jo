/* The live Wallet's period figures (server/commission.ts walletOf), round 2 (owner's rules R15–R17, 19 Dec 2026), over a
   fake database. Each case failed before the fix.
   - R17: "Collected on delivery: cash orders not delivered yet" is Reports' "Still to collect" rule (storeNumbers
     stillToCollect): open statuses only; a refunded or cancelled order never.
   - #33: the commission in the period is dated by the order's moves in and out of owing (the statement's rule), so a
     closed Wallet month never changes later.
   - R15: commission paid in the period counts each payment on the day Bastah recorded it (the statement's rule).
   - R16: a CliQ order marked paid after delivery is due counting from the paid moment, never late at once. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

const t = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
const iso = (ms: number) => new Date(ms).toISOString();

type Db = { orders: Record<string, unknown>[]; hist: Record<string, unknown>[]; payments: Record<string, unknown>[] };
const data: Db = { orders: [], hist: [], payments: [] };
const query = async (sql: string, params?: unknown[]) => {
  if (sql.includes("FROM order_status_history")) {
    const ids = Array.isArray(params?.[1]) ? (params[1] as string[]).map(String) : null;
    return { rows: data.hist.filter((h) => !ids || ids.includes(String(h.store_order_id))) };
  }
  if (sql.includes("FROM store_orders o") && sql.includes("o.status <> 'cancelled'"))
    return { rows: data.orders.filter((o) => o.status !== "cancelled" && !((o.payment_method === "card" || o.payment_method === "cliq") && o.payment_status !== "paid")).map((o) => ({ ...o, delivered: o.status === "delivered" ? o.delivered : null })) };
  if (sql.includes("FROM store_orders o") && sql.includes("count(*)")) return { rows: [{ n: 0 }] };
  if (sql.includes("FROM store_orders o")) return { rows: data.orders };
  if (sql.includes("customer_name FROM store_orders")) return { rows: [] };
  if (sql.includes("FROM shops")) return { rows: [{ name: "S", store_number: 1 }] };
  if (sql.includes("COALESCE(sum(amount), 0)")) return { rows: [{ paid: data.payments.reduce((n, p) => n + Number(p.amount), 0) }] };
  if (sql.includes("FROM payments p")) return { rows: data.payments };
  return { rows: [] };
};
vi.mock("@/server/db", () => ({ db: async () => ({ query }) }));
vi.mock("@/server/settings", () => ({
  readSettings: async () => ({
    commission: { ...SETTING_DEFAULTS.commission, rateBp: 250, payHours: 72, graceDays: 7 },
    commission_payee: {},
    payment_methods: { cod: { on: true }, cliq: { on: true }, card: { on: true } },
    commission_objection: { on: true, reviewDays: 7 },
  }),
}));
vi.mock("@/server/storeNumber", () => ({ giveStoreNumber: async () => 1, storeNumberText: () => "1" }));

import { walletOf } from "@/server/commission";

const row = (id: string, o: Record<string, unknown>) => ({
  id, number: 1000 + Number(id), payment_method: "cash", payment_status: "unpaid", subtotal: "50.000", discount: "0.000", total: "52.500", commission_bp: 250, commission_hours: 72, commission_grace_days: 7, delivered: null, ...o,
});
const st = (id: string, from: string | null, to: string, at: number) => ({ store_order_id: id, field: "status", from_value: from, to_value: to, changed_at: iso(at) });
const pay = (id: string, from: string, to: string, at: number) => ({ store_order_id: id, field: "payment", from_value: from, to_value: to, changed_at: iso(at) });
const at = (when: number) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(when));
};
afterEach(() => {
  vi.useRealTimers();
  data.orders = [];
  data.hist = [];
  data.payments = [];
});

describe("R17: cash still to collect = Reports' rule", () => {
  it("refunded cash orders (before or after delivery) are never still to collect", async () => {
    data.orders = [
      /* refunded before delivery */
      row("1", { status: "refunded", payment_status: "test", created_at: iso(t("2026-12-03")) }),
      /* delivered 6 Dec, refunded 9 Dec */
      row("2", { status: "refunded", payment_status: "test", subtotal: "20.000", total: "22.500", created_at: iso(t("2026-12-05")), delivered: iso(t("2026-12-06")) }),
      /* still out for delivery */
      row("3", { status: "shipping", subtotal: "30.000", total: "33.000", created_at: iso(t("2026-12-07")) }),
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

describe("#33: the Wallet's commission in the period, by the moves in and out of owing", () => {
  /* card 49.500 at 2.5% = 1.238: delivered 30 Nov 10:00, payment marked received 1 Dec 09:00 */
  const card = () => {
    data.orders = [row("1", { payment_method: "card", payment_status: "paid", status: "delivered", subtotal: "55.000", discount: "5.500", total: "52.500", created_at: iso(t("2026-11-29")), delivered: iso(t("2026-11-30", "10:00")) })];
    data.hist = [st("1", null, "pending", t("2026-11-29")), st("1", "pending", "delivered", t("2026-11-30", "10:00")), pay("1", "test", "paid", t("2026-12-01", "09:00"))];
  };
  it("November stays 0 after the payment is marked on 1 Dec; December has it", async () => {
    card();
    at(t("2026-12-19"));
    expect((await walletOf("9", "2026-11-01", "2026-11-30")).period.commission).toBe(0);
    expect((await walletOf("9", "2026-12-01", "2026-12-31")).period.commission).toBe(1.238);
  });
  it("a refund in a later month takes it off there, never from the month it began to owe", async () => {
    card();
    data.orders[0] = { ...data.orders[0], status: "refunded", payment_status: "test" };
    data.hist.push(st("1", "delivered", "refunded", t("2027-01-04")));
    at(t("2027-01-19"));
    expect((await walletOf("9", "2026-12-01", "2026-12-31")).period.commission).toBe(1.238);
    expect((await walletOf("9", "2027-01-01", "2027-01-31")).period.commission).toBe(-1.238);
  });
});

describe("R15: commission paid in the period, by the day Bastah recorded it", () => {
  it("confirmed on 2 Dec with paid-on 28 Nov counts in December", async () => {
    data.orders = [row("1", { status: "delivered", payment_status: "paid", created_at: iso(t("2026-11-09")), delivered: iso(t("2026-11-10")) })];
    data.payments = [{ id: "5", paid_on: "2026-11-28", amount: "1.250", method: "cliq", reference: "", purpose: "commission", created_at: iso(t("2026-12-02")) }];
    at(t("2026-12-19"));
    expect((await walletOf("9", "2026-11-01", "2026-11-30")).period.commissionPaid).toBe(0);
    expect((await walletOf("9", "2026-12-01", "2026-12-31")).period.commissionPaid).toBe(1.25);
  });
});

describe("R16: a CliQ order marked paid after delivery", () => {
  it("an hour after it was marked paid it is due (71 hours left), not late with no grace", async () => {
    /* CliQ 40.000 (1.000), delivered 12 Nov, payment marked received 3 Dec 12:00 */
    data.orders = [row("1", { payment_method: "cliq", payment_status: "paid", status: "delivered", subtotal: "40.000", total: "42.500", created_at: iso(t("2026-11-11")), delivered: iso(t("2026-11-12")) })];
    data.hist = [st("1", null, "pending", t("2026-11-11")), st("1", "pending", "delivered", t("2026-11-12")), pay("1", "test", "paid", t("2026-12-03"))];
    at(t("2026-12-03", "13:00"));
    const w = await walletOf("9", "2026-12-01", "2026-12-31");
    expect(w.rows[0]).toMatchObject({ state: "due", hoursLeft: 71 });
    expect([w.due.amount, w.due.late, w.due.payBy]).toEqual([1, 0, t("2026-12-06")]);
  });
});
