import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

/* the statement is made from the Wallet's own functions over a store's rows: no database here, the rows are given */
vi.mock("./settings", () => ({ readSettings: async () => ({ commission: SETTING_DEFAULTS.commission }) }));
vi.mock("./db", () => ({ db: async () => ({ query: async () => ({ rows: [] }) }) }));

import { commissionStatementOf } from "./commissionStatement";
import { ledger, type OrderRow, type Q } from "./commission";
import { toFils } from "@/components/commissionStatement";

const at = (day: string, hm = "12:00") => new Date(`${day}T${hm}:00+03:00`).toISOString();

/* the store's orders as store_orders gives them (ordersOf's columns) */
const ORDERS = [
  /* delivered 2 Dec: 100 at 2.5% = 2.500 */
  { id: "1", number: 1001, status: "delivered", payment_method: "cash", payment_status: "unpaid", subtotal: "100.000", discount: "0.000", total: "103.000", commission_bp: 250, commission_hours: 72, created_at: at("2026-12-01"), delivered: at("2026-12-02") },
  /* delivered 15 Dec: 55 − 5.5 = 49.500 at 3% = 1.485 */
  { id: "2", number: 1002, status: "delivered", payment_method: "cliq", payment_status: "paid", subtotal: "55.000", discount: "5.500", total: "52.500", commission_bp: 300, commission_hours: 72, created_at: at("2026-12-14"), delivered: at("2026-12-15") },
  /* delivered 16 Dec, waived by Bastah's answer */
  { id: "3", number: 1003, status: "delivered", payment_method: "cash", payment_status: "unpaid", subtotal: "40.000", discount: "0.000", total: "42.000", commission_bp: 250, commission_hours: 72, created_at: at("2026-12-15"), delivered: at("2026-12-16") },
  /* delivered 18 Dec, objection open (set aside) */
  { id: "4", number: 1004, status: "delivered", payment_method: "cash", payment_status: "unpaid", subtotal: "33.333", discount: "0.000", total: "36.333", commission_bp: 250, commission_hours: 72, created_at: at("2026-12-17"), delivered: at("2026-12-18", "23:30") },
  /* delivered 20 Dec: after the period */
  { id: "5", number: 1005, status: "delivered", payment_method: "cash", payment_status: "unpaid", subtotal: "10.000", discount: "0.000", total: "13.000", commission_bp: 250, commission_hours: 72, created_at: at("2026-12-19"), delivered: at("2026-12-20") },
  /* on its way and refunded: no commission */
  { id: "6", number: 1006, status: "shipping", payment_method: "cash", payment_status: "unpaid", subtotal: "20.000", discount: "0.000", total: "23.000", commission_bp: 250, commission_hours: 72, created_at: at("2026-12-16"), delivered: null },
  { id: "7", number: 1007, status: "refunded", payment_method: "cash", payment_status: "unpaid", subtotal: "20.000", discount: "0.000", total: "23.000", commission_bp: 250, commission_hours: 72, created_at: at("2026-12-10"), delivered: null },
];
const PAYMENTS = [
  { day: "2026-12-05", amount: "2.000", method: "cliq", reference: "TX-1" },
  { day: "2026-12-17", amount: "1.000", method: "bank", reference: "TX-2" },
  { day: "2026-12-21", amount: "0.500", method: "cash", reference: "" },
];
const HELD = [
  { order_id: "3", objection_id: 7, covered: "0", decision: "waive", fee: "0", status: "answered", reason: "returned", corrected: null, created_at: at("2026-12-16"), reviewed_at: at("2026-12-17") },
  { order_id: "4", objection_id: 8, covered: "0", decision: null, fee: null, status: "open", reason: "wrong_amount", corrected: null, created_at: at("2026-12-19"), reviewed_at: null },
];

const fake: Q = {
  query: async (sql: string) => {
    if (sql.includes("FROM shop_commission")) return { rows: [] };
    /* the Wallet's card (commissionSummary): no CliQ kept, its delivered count */
    if (sql.includes("cliq_kept")) return { rows: [] };
    if (sql.includes("count(*)")) return { rows: [{ n: 5 }] };
    if (sql.includes("COALESCE(sum(amount)")) return { rows: [{ paid: PAYMENTS.reduce((n, p) => n + Number(p.amount), 0) }] };
    if (sql.includes("FROM store_orders o")) return { rows: ORDERS };
    if (sql.includes("FROM payments")) return { rows: PAYMENTS };
    if (sql.includes("oo.reason")) return { rows: HELD };
    if (sql.includes("commission_objection_orders oo")) return { rows: HELD };
    throw new Error(`unexpected query: ${sql}`);
  },
};

describe("commissionStatementOf (the Wallet's ledger over the period)", () => {
  /* today is after every row of the sample: each period is over */
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-05T12:00:00+03:00"));
  });
  afterAll(() => vi.useRealTimers());

  it("lists the orders delivered in the period, with opening and closing balances that close to the fils", async () => {
    const s = await commissionStatementOf("9", "2026-12-13", "2026-12-19", fake);
    expect(s.orders.map((o) => o.n)).toEqual([1002, 1003, 1004]);
    expect(s.orders[0]).toMatchObject({ base: 49.5, bp: 300, fee: 1.485 });
    expect(s.orders[1]).toMatchObject({ fee: 0, bp: null, state: "waived", objection: { n: 7, reason: "returned", decision: "waive", corrected: null } });
    expect(s.orders[2]).toMatchObject({ fee: 0.833, state: "held", objection: { n: 8, reason: "wrong_amount", decision: null } });
    /* opening: 2.500 (delivered 2 Dec) − 2.000 (paid 5 Dec) = 0.500 */
    expect(s.opening).toBe(0.5);
    /* the period: 1.485 + 0 + 0.833 = 2.318; paid 1.000 */
    expect(s.commission).toBe(2.318);
    expect(s.paid).toBe(1);
    expect(s.closing).toBe(1.818);
    expect(s.adjusted).toBe(0);
    expect(toFils(s.opening) + toFils(s.commission) + toFils(s.adjusted) - toFils(s.paid)).toBe(toFils(s.closing));
    expect(s.payments).toEqual([{ day: "2026-12-17", amount: 1, method: "bank", reference: "TX-2" }]);
    /* as it stood at the end of 19 December */
    expect(s.asOf).toBe(Date.parse("2026-12-20T00:00:00+03:00"));
  });

  it("its commission is the Wallet's: the ledger's fees of the orders delivered in the period", async () => {
    const s = await commissionStatementOf("9", "2026-12-01", "2026-12-31", fake);
    const rows: OrderRow[] = ORDERS.map((r) => ({
      id: r.id, number: r.number, status: r.status, pay: r.payment_method as OrderRow["pay"], payment: r.payment_status, subtotal: Number(r.subtotal), discount: Number(r.discount), total: Number(r.total),
      bp: r.commission_bp, hours: r.commission_hours, grace: null, placed: Date.parse(r.created_at), delivered: r.delivered ? Date.parse(r.delivered) : null,
    }));
    const held = new Map([
      ["3", { open: false, covered: 0, decision: "waive" as const, fee: 0, pausedMs: 0 }],
      ["4", { open: true, covered: 0, decision: null, fee: null, pausedMs: 0 }],
    ]);
    const l = ledger(rows, SETTING_DEFAULTS.commission, 3.5, Date.now(), held);
    expect(s.commission).toBe(l.total);
    expect(s.opening).toBe(0);
    expect(s.paid).toBe(3.5);
    expect(s.closing).toBe(Math.round((l.total - 3.5) * 1000) / 1000);
    /* paid on each order and left to pay: the ledger's, oldest due first */
    expect(s.orders.map((o) => [o.n, o.covered, o.left])).toEqual([
      [1001, 2.5, 0],
      [1002, 1, 0.485],
      [1003, 0, 0],
      [1004, 0, 0.833],
      [1005, 0, 0.25],
    ]);
  });

  it("the next period opens on this one's closing", async () => {
    const a = await commissionStatementOf("9", "2026-12-01", "2026-12-15", fake);
    const b = await commissionStatementOf("9", "2026-12-16", "2026-12-31", fake);
    expect(b.opening).toBe(a.closing);
  });

  it("paid on it, left to pay and the state are as they stood at the period's end, not today", async () => {
    /* 1–15 Dec: order 1001 (2.500) and 1002 (1.485, due 18 Dec); paid by 15 Dec: 2.000 (5 Dec) */
    const s = await commissionStatementOf("9", "2026-12-01", "2026-12-15", fake);
    expect(s.orders.map((o) => [o.n, o.covered, o.left, o.state])).toEqual([
      [1001, 2, 0.5, "late"],
      [1002, 0, 1.485, "due"],
    ]);
    expect(s.closing).toBe(1.985);
  });

  it("an objection answered after the period: open (set aside) in it, the answer shows in the next period as an adjustment", async () => {
    /* order 1003 (40 at 2.5% = 1.000) was objected to on 16 Dec and waived on 17 Dec */
    const a = await commissionStatementOf("9", "2026-12-13", "2026-12-16", fake);
    expect(a.orders.find((o) => o.n === 1003)).toMatchObject({ fee: 1, state: "held", objection: { n: 7, decision: null } });
    const b = await commissionStatementOf("9", "2026-12-17", "2026-12-19", fake);
    expect(b.opening).toBe(a.closing);
    expect(b.adjusted).toBe(-1);
    expect(toFils(b.opening) + toFils(b.commission) + toFils(b.adjusted) - toFils(b.paid)).toBe(toFils(b.closing));
  });

  it("the closing balance of a period running to today is the Wallet's balance now (owed − paid)", async () => {
    const { commissionSummary } = await import("./commission");
    const w = await commissionSummary("9", fake);
    const s = await commissionStatementOf("9", "2026-12-01", "2027-01-05", fake);
    expect(toFils(s.closing)).toBe(toFils(w.owed) - toFils(w.paid));
    /* the Wallet's own split of it: due now + set aside (no credit here) */
    expect(toFils(s.closing)).toBe(toFils(w.due) + toFils(w.held));
  });
});
