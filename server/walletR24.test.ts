/* The live Wallet, round 3 (owner's rule R24, 20 Dec 2026), over a fake database. Each case failed before the fix.
   - #7/#16/#25: "Collected on delivery: cash not delivered yet" is Reports' Payments "Still to collect" (one rule,
     storeNumbers collectInPeriod): a cash sale moved back in the same period is in "Your sales", never also to collect.
   - #8: an order that begins to owe again (refund undone, moved back to Delivered) gets a fresh time to pay from then,
     at its own kept hours and grace, never late at once; the Wallet and the commission statement agree.
   - #9: past its grace period the Wallet sends the amount past grace, and never a "Pay by" already past.
   - #11: the Wallet names the rates the period's orders were charged at (each keeps its own), not only today's.
   - #39: the Wallet and its objection page write money to the fils (never cut to 2 decimals). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

const HOUR = 3_600_000;
const t = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).getTime();
const iso = (ms: number) => new Date(ms).toISOString();

type Db = { orders: Record<string, unknown>[]; hist: Record<string, unknown>[]; rateBp: number | null };
const data: Db = { orders: [], hist: [], rateBp: null };
const query = async (sql: string, params?: unknown[]) => {
  if (sql.includes("FROM shop_commission")) return { rows: data.rateBp === null ? [] : [{ rate_bp: data.rateBp, pay_hours: null, grace_days: null }] };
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
  if (sql.includes("COALESCE(sum(amount), 0)")) return { rows: [{ paid: 0 }] };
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

import { ledger, stateOf, walletOf, type OrderRow, type Q } from "@/server/commission";
import { commissionStatementOf } from "@/server/commissionStatement";
import { factsOf, type HistoryRow } from "@/components/orderHistory";
import { paymentsReport, type CountedOrder } from "@/components/storeNumbers";
import { dayNumberOfKey, dayNumberStart } from "@/components/jordanTime";
import { money } from "@/components/walletBits";

const row = (id: string, o: Record<string, unknown>) => ({
  id, number: 1000 + Number(id), payment_method: "cash", payment_status: "unpaid", subtotal: "50.000", discount: "0.000", total: "52.500", commission_bp: 250, commission_hours: 72, commission_grace_days: 7, delivered: null, ...o,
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
  data.rateBp = null;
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
    data.orders = [row("5", { number: 2005, status: "shipping", payment_status: "test", subtotal: "20.000", total: "22.500", created_at: iso(t("2026-12-02")), delivered: iso(t("2026-12-06")) })];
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

describe("#8: an order that owes again gets a fresh time to pay from then (never late at once)", () => {
  /* #1001: products 100.000 at 2.5% = 2.500, 72 h, 7 grace days. Delivered 1 Oct 10:00, refunded 2 Oct 10:00, delivered
     again 20 Nov 10:00; looked at 20 Nov 10:01 */
  for (const pay of ["cash", "cliq"] as const) {
    it(`${pay}: due 23 Nov 10:00 on the Wallet and on the November statement; October closes at 0`, async () => {
      const cash = pay === "cash";
      const list: H[] = [
        ["status", null, "pending", t("2026-09-30", "10:00")],
        ...(cash ? [] : ([["payment", "unpaid", "paid", t("2026-09-30", "10:05")]] as H[])),
        ["status", "pending", "delivered", t("2026-10-01", "10:00")],
        ["status", "delivered", "refunded", t("2026-10-02", "10:00")],
        ["status", "refunded", "delivered", t("2026-11-20", "10:00")],
      ];
      data.orders = [
        row("1", { number: 1001, status: "delivered", payment_method: pay, payment_status: "paid", subtotal: "100.000", total: "100.000", created_at: iso(t("2026-09-30", "10:00")), delivered: iso(t("2026-10-01", "10:00")) }),
      ];
      data.hist = hist("1", list);
      at(t("2026-11-20", "10:01"));
      const fresh = t("2026-11-20", "10:00") + 72 * HOUR;
      const w = await walletOf("9", "2026-11-01", "2026-11-20");
      expect([w.due.amount, w.due.late, w.due.pastGrace, w.due.payBy]).toEqual([2.5, 0, 0, fresh]);
      expect(w.rows.map((r) => [r.state, r.hoursLeft])).toEqual([["due", 72]]);
      const c = { query } as Q;
      const oct = await commissionStatementOf("9", "2026-10-01", "2026-10-31", c);
      expect(oct.closing).toBe(0);
      const nov = await commissionStatementOf("9", "2026-11-01", "2026-11-20", c);
      expect(nov.orders.map((r) => [r.dueAt, r.state])).toEqual([[fresh, "due"]]);
      /* October's closed statement keeps its own stint's due time (1 Oct + 72 h), whatever happened after */
      expect(oct.orders.map((r) => r.dueAt)).toEqual([t("2026-10-04", "10:00")]);
    });
  }
});

describe("#9: past the grace period", () => {
  const S = { ...SETTING_DEFAULTS.commission, rateBp: 250, payHours: 72, graceDays: 7 };
  const o = (id: string, delivered: number): OrderRow => ({ id, number: Number(id), status: "delivered", pay: "cash", payment: "paid", subtotal: 100, discount: 0, total: 100, bp: 250, hours: 72, grace: 7, placed: delivered - 24 * HOUR, delivered });

  it("the ledger: the amount past grace, and no deadline already past", () => {
    const now = t("2026-12-19");
    /* delivered 1 Dec: due 4 Dec, grace ended 11 Dec. Delivered 15 Dec: due 18 Dec, in grace until 25 Dec */
    const one = ledger([o("1", t("2026-12-01"))], S, 0, now);
    expect([one.late, one.pastGrace, one.nextPayBy]).toEqual([2.5, 2.5, null]);
    expect(stateOf(o("1", t("2026-12-01")), one.owed[0], S, now)).toMatchObject({ state: "late", graceLeft: 0 });
    const two = ledger([o("1", t("2026-12-01")), o("2", t("2026-12-15"))], S, 0, now);
    expect([two.late, two.pastGrace, two.nextPayBy]).toEqual([5, 2.5, t("2026-12-25")]);
  });

  it("the Wallet: due.pastGrace sent, payBy never a time already past", async () => {
    data.orders = [row("1", { status: "delivered", payment_status: "paid", subtotal: "100.000", total: "100.000", created_at: iso(t("2026-11-30")), delivered: iso(t("2026-12-01")) })];
    at(t("2026-12-19"));
    const w = await walletOf("9", "2026-12-01", "2026-12-19");
    expect([w.due.amount, w.due.late, w.due.pastGrace, w.due.payBy]).toEqual([2.5, 2.5, 2.5, null]);
    expect(w.rows.map((r) => [r.state, r.graceLeft])).toEqual([["late", 0]]);
  });
});

describe("#11: the rates the period's orders were charged at", () => {
  it("November orders at 2.5%, the store at 3% now: the Wallet names 2.5% for November", async () => {
    data.rateBp = 300;
    data.orders = [row("1", { status: "delivered", payment_status: "paid", subtotal: "100.000", total: "100.000", created_at: iso(t("2026-11-10")), delivered: iso(t("2026-11-11")) })];
    at(t("2026-12-19"));
    const w = await walletOf("9", "2026-11-01", "2026-11-30");
    expect(w.settings.rateBp).toBe(300);
    expect(w.period.commission).toBe(2.5);
    expect(w.period.rates).toEqual([250]);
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
