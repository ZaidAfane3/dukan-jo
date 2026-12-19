/* An order keeps the commission terms it was placed with (owner, 19 Dec 2026: "if we change the commission today, last
   week's commission and data must never change, and the dashboard must not get ruined"): its rate, hours to pay and
   grace days. Changing Diwan's values after orders were placed leaves the old orders' commission, due time, late state
   and grace, and the reports' numbers, exactly as they were; orders placed after use the new values. */
import { describe, expect, it } from "vitest";
import { keepOrderTerms, ledger, termsChanged, type OrderRow } from "./commission";
import { merchantRow } from "./storeOrders";
import { commissionIn, summaryFigures } from "@/components/sectionNumbers";
import { serverRows } from "@/components/useStoreOrders";
import { SETTING_DEFAULTS, type CommissionSettings } from "@/components/diwan/platformSettings";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const placed = Date.UTC(2026, 11, 1, 8);
const delivered = Date.UTC(2026, 11, 8, 8);

const before: CommissionSettings = { ...SETTING_DEFAULTS.commission, rateBp: 250, payHours: 72, graceDays: 7 };
const after: CommissionSettings = { ...SETTING_DEFAULTS.commission, rateBp: 500, payHours: 24, graceDays: 1 };

/* an order as the ledger reads it, with the terms it was placed with */
const order = (id: string, terms: CommissionSettings, subtotal = 123.457, discount = 3.21): OrderRow => ({
  id, number: 1000 + Number(id), status: "delivered", pay: "cash", payment: "paid", subtotal, discount, total: subtotal - discount + 3,
  bp: terms.rateBp, hours: terms.payHours, grace: terms.graceDays, placed, delivered,
});

describe("old orders keep their commission terms when Diwan's change", () => {
  const old = order("1", before);
  /* a time when the old order is late (past its 72 hours) but still in its 7 grace days */
  const now = delivered + 72 * HOUR + 2 * DAY;

  it("commission, due time, late state and pay-by are the same under the old and the new settings", () => {
    const a = ledger([old], before, 0, now);
    const b = ledger([old], after, 0, now);
    expect(b.owed).toEqual(a.owed);
    expect(b.total).toBe(a.total);
    expect(b.late).toBe(a.late);
    expect(b.payBy).toBe(a.payBy);
    /* 2.5% of 120.247, to the fils, half up */
    expect(a.total).toBe(3.006);
    expect(a.owed[0].dueAt).toBe(delivered + 72 * HOUR);
    /* late, with its own 7 grace days: pay by the end of them (the new 1 day would have ended already) */
    expect(a.late).toBe(3.006);
    expect(a.payBy).toBe(delivered + 72 * HOUR + 7 * DAY);
  });

  it("a new order placed after the change uses the new values", () => {
    const fresh = order("2", after);
    const l = ledger([old, fresh], after, 0, now);
    const x = l.owed.find((o) => o.id === "2");
    expect(x?.fee).toBe(6.012);
    expect(x?.dueAt).toBe(delivered + 24 * HOUR);
    expect(x?.graceDays).toBe(1);
    expect(l.owed.find((o) => o.id === "1")).toMatchObject({ fee: 3.006, dueAt: delivered + 72 * HOUR, graceDays: 7 });
  });

  it("the reports and the dashboard count the old orders at their own rate whatever the store's rate is now", () => {
    const row = {
      id: "1", number: 1001, created_at: new Date(placed).toISOString(), status: "delivered", items: [{ id: 1, name: "A", qty: 1, price: 123.457 }],
      subtotal: "123.457", discount: "3.210", delivery_fee: "3.000", total: "123.247", fulfil: "delivery", customer_name: "A", customer_phone: "0790000001",
      payment_method: "cash", payment_status: "paid", ship_by: "own", commission_bp: 250, commission_at: new Date(delivered).toISOString(), commission_fixed: null,
    };
    const orders = serverRows(JSON.parse(JSON.stringify([merchantRow(row)])));
    const span = { from: placed - DAY, to: delivered + DAY };
    expect(commissionIn(orders, span, before.rateBp).fee).toBe(3.006);
    expect(commissionIn(orders, span, after.rateBp).fee).toBe(3.006);
    expect(summaryFigures(orders, [], span, after.rateBp).commission.fee).toBe(summaryFigures(orders, [], span, before.rateBp).commission.fee);
  });
});

describe("keepOrderTerms (orders without kept terms get today's, before a change)", () => {
  it("a change of the rate, the hours or the grace days alone is a change of terms; the card levels are not", () => {
    expect(termsChanged(before, { ...before, graceDays: 8 })).toBe(true);
    expect(termsChanged(before, { ...before, payHours: 48 })).toBe(true);
    expect(termsChanged(before, { ...before, rateBp: 300 })).toBe(true);
    expect(termsChanged(before, { ...before, silver: 99 })).toBe(false);
  });

  it("fills the grace days with the rate and hours, only where an order has none, for one store or every store", async () => {
    const asked: { sql: string; values: unknown[] }[] = [];
    const q = { query: async (sql: string, values: unknown[] = []) => (asked.push({ sql, values }), { rows: [] }) };
    await keepOrderTerms(q, before);
    await keepOrderTerms(q, before, "7");
    expect(asked[0].sql).toMatch(/commission_grace_days = COALESCE\(o\.commission_grace_days, \(SELECT s\.grace_days FROM shop_commission s WHERE s\.account_id = o\.account_id\), \$3\)/);
    expect(asked[0].sql).toMatch(/o\.commission_grace_days IS NULL/);
    expect(asked[0].values).toEqual([250, 72, 7]);
    expect(asked[1].values).toEqual([250, 72, 7, "7"]);
    expect(asked[1].sql).toMatch(/o\.account_id = \$4/);
  });
});
