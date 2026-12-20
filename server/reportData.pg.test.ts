/* The report readers' SQL on a real Postgres (server/reportData.ts orderFactsFor and stockAt, server/commissionStatement.ts
   commissionStatementOf): run only on a developer's machine with LOCAL_PG=1 and a DATABASE_URL on this computer
   (127.0.0.1 / localhost, from .env.local); never any other database. Everything happens inside one transaction, on
   temporary tables that hide the real ones, and is rolled back: nothing is written. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { SETTING_DEFAULTS } from "@/components/diwan/platformSettings";

vi.mock("./settings", () => ({ readSettings: async () => ({ commission: SETTING_DEFAULTS.commission }), readSetting: async () => ({ on: true, hours: 48 }) }));

function localUrl(): string | null {
  if (process.env.LOCAL_PG !== "1") return null;
  let url = process.env.DATABASE_URL ?? "";
  if (!url) {
    try {
      url = readFileSync(path.resolve(__dirname, "../.env.local"), "utf8").match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim() ?? "";
    } catch {
      return null;
    }
  }
  try {
    const host = new URL(url).hostname;
    return host === "127.0.0.1" || host === "localhost" ? url : null;
  } catch {
    return null;
  }
}

const URL_ = localUrl();
const at = (day: string, hm = "12:00") => `${day}T${hm}:00+03:00`;

describe.skipIf(!URL_)("report readers on a local Postgres (rolled back)", () => {
  it("order facts, stock at a moment and the commission statement", async () => {
    const { Client } = await import("pg");
    const c = new Client({ connectionString: URL_ as string });
    await c.connect();
    try {
      await c.query("BEGIN");
      /* temporary tables with the columns the readers use (server/schema.ts), hiding the real ones */
      await c.query(`
        CREATE TEMP TABLE order_status_history (id BIGSERIAL PRIMARY KEY, account_id BIGINT, order_no INTEGER, store_order_id BIGINT, source TEXT, field TEXT DEFAULT 'status', from_value TEXT, to_value TEXT, actor TEXT, changed_at TIMESTAMPTZ DEFAULT now()) ON COMMIT DROP;
        CREATE TEMP TABLE order_refunds (id BIGSERIAL PRIMARY KEY, account_id BIGINT, order_no INTEGER, store_order_id BIGINT, source TEXT, amount NUMERIC(12, 3), actor TEXT, refunded_at TIMESTAMPTZ DEFAULT now(), undone_at TIMESTAMPTZ) ON COMMIT DROP;
        CREATE TEMP TABLE store_data (account_id BIGINT, key TEXT, value TEXT) ON COMMIT DROP;
        CREATE TEMP TABLE stock_history (id BIGSERIAL PRIMARY KEY, account_id BIGINT, product_id BIGINT, size TEXT DEFAULT '', colour TEXT DEFAULT '', change INTEGER, stock_after INTEGER, reason TEXT, order_no INTEGER, store_order_id BIGINT, changed_at TIMESTAMPTZ DEFAULT now(), from_unlimited BOOLEAN NOT NULL DEFAULT false) ON COMMIT DROP;
        CREATE TEMP TABLE shop_commission (account_id BIGINT, rate_bp INTEGER, pay_hours INTEGER, grace_days INTEGER) ON COMMIT DROP;
        CREATE TEMP TABLE store_orders (id BIGINT, account_id BIGINT, number INTEGER, status TEXT, payment_method TEXT, payment_status TEXT, subtotal NUMERIC(12, 3), discount NUMERIC(12, 3), total NUMERIC(12, 3),
          commission_bp INTEGER, commission_hours INTEGER, commission_grace_days INTEGER, created_at TIMESTAMPTZ, first_delivered_at TIMESTAMPTZ, delivered_at TIMESTAMPTZ, ship_at TIMESTAMPTZ, updated_at TIMESTAMPTZ) ON COMMIT DROP;
        CREATE TEMP TABLE payments (id BIGSERIAL PRIMARY KEY, account_id BIGINT, purpose TEXT, paid_on DATE, amount NUMERIC(12, 3), method TEXT, reference TEXT, created_at TIMESTAMPTZ DEFAULT now()) ON COMMIT DROP;
        CREATE TEMP TABLE payment_edits (id BIGSERIAL PRIMARY KEY, payment_id BIGINT, account_id BIGINT, at TIMESTAMPTZ DEFAULT now(), staff_id BIGINT,
          old_amount NUMERIC(10, 3), old_method TEXT, old_reference TEXT, old_paid_on DATE, old_purpose TEXT, new_amount NUMERIC(10, 3), new_method TEXT, new_reference TEXT, new_paid_on DATE, new_purpose TEXT) ON COMMIT DROP;
        CREATE TEMP TABLE commission_objections (id BIGINT, account_id BIGINT, status TEXT, created_at TIMESTAMPTZ, reviewed_at TIMESTAMPTZ) ON COMMIT DROP;
        CREATE TEMP TABLE commission_objection_orders (objection_id BIGINT, order_id BIGINT, reason TEXT, decision TEXT, corrected NUMERIC(12, 3), covered NUMERIC(12, 3)) ON COMMIT DROP;
        CREATE TEMP TABLE closed_months (account_id BIGINT, month TEXT, closed_at TIMESTAMPTZ, data TEXT, marks TEXT, UNIQUE (account_id, month)) ON COMMIT DROP;
      `);
      const A = 990_001;
      /* a card store order delivered 4 Dec, paid 8 Dec; one of his own orders sold 1 Dec; a deleted one of his (not in his list) */
      await c.query(
        `INSERT INTO order_status_history (account_id, order_no, store_order_id, source, field, from_value, to_value, actor, changed_at) VALUES
          ($1, 1002, 12, 'store', 'status', NULL, 'pending', 'customer', $2), ($1, 1002, 12, 'store', 'status', 'pending', 'delivered', 'merchant', $3), ($1, 1002, 12, 'store', 'payment', 'test', 'paid', 'merchant', $4),
          ($1, 1, NULL, 'hand', 'status', NULL, 'pending', 'merchant', $5), ($1, 1, NULL, 'hand', 'status', 'pending', 'processing', 'merchant', $6),
          ($1, 9, NULL, 'hand', 'status', NULL, 'processing', 'merchant', $5)`,
        [A, at("2026-12-03"), at("2026-12-04"), at("2026-12-08"), at("2026-11-30"), at("2026-12-01")],
      );
      await c.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-orders', $2), ($1, 'seen-products', $3)`, [
        A,
        JSON.stringify([{ id: 1, customer: "H1", phone: "0791111111", total: 12.345, status: "processing", channel: 0, pay: "cash", created: Date.parse(at("2026-11-30")) }]),
        JSON.stringify([{ id: 5, name: "Oud", price: 40, quantity: 7 }, { id: 6, name: "Musk", price: 25, quantity: 2 }]),
      ]);
      const { orderFactsFor, stockAt } = await import("./reportData");
      const facts = await orderFactsFor(c, A, [{ serverId: "12", status: "delivered", pay: "card", payment: "paid" }]);
      expect(facts.store.get("12")).toMatchObject({ soldAt: Date.parse(at("2026-12-08")), paidAt: Date.parse(at("2026-12-08")) });
      expect(facts.hand.get(1)).toMatchObject({ soldAt: Date.parse(at("2026-12-01")) });
      /* the deleted order's rows are in the history but belong to no order */
      expect(facts.hand.has(9)).toBe(false);
      /* a later ?all=1 page (R32): only its own store orders' rows, no hand orders; the bigint[] filter on real Postgres */
      await c.query(
        `INSERT INTO order_status_history (account_id, order_no, store_order_id, source, field, from_value, to_value, actor, changed_at) VALUES
          ($1, 1003, 13, 'store', 'status', NULL, 'pending', 'customer', $2), ($1, 1003, 13, 'store', 'status', 'pending', 'delivered', 'merchant', $3)`,
        [A, at("2026-12-05"), at("2026-12-06")],
      );
      await c.query(`INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, actor, refunded_at) VALUES ($1, 1003, 13, 'store', 7.5, 'merchant', $2)`, [A, at("2026-12-07")]);
      const later = await orderFactsFor(c, A, [{ serverId: "13", status: "refunded", pay: "cash", payment: "test" }], false);
      expect(later.store.get("13")).toMatchObject({ soldAt: Date.parse(at("2026-12-06")) });
      expect(later.store.get("13")?.refunds).toMatchObject([{ amount: 7.5, at: Date.parse(at("2026-12-07")), undoneAt: null }]);
      expect(later.store.has("12")).toBe(false);
      expect(later.hand.size).toBe(0);

      /* Oud: 10 on 1 Dec, sold 3 on 10 Dec (7 now); Musk: added 15 Dec with 2 */
      await c.query(
        `INSERT INTO stock_history (account_id, product_id, size, colour, change, stock_after, reason, changed_at) VALUES
          ($1, 5, '', '', 10, 10, 'new', $2), ($1, 5, '', '', -3, 7, 'sale', $3), ($1, 6, '', '', 2, 2, 'new', $4)`,
        [A, at("2026-12-01"), at("2026-12-10"), at("2026-12-15")],
      );
      expect(await stockAt(c, A, Date.parse(at("2026-12-05")))).toEqual({ 5: 10, 6: 0 });
      expect(await stockAt(c, A, Date.parse(at("2026-12-12")))).toEqual({ 5: 7, 6: 0 });
      expect(await stockAt(c, A, Date.parse(at("2026-12-20")))).toEqual({ 5: 7, 6: 2 });

      /* the statement: two delivered orders, a payment after the period, an objection answered after it */
      await c.query(
        `INSERT INTO store_orders (id, account_id, number, status, payment_method, payment_status, subtotal, discount, total, commission_bp, commission_hours, commission_grace_days, created_at, first_delivered_at) VALUES
          (21, $1, 2001, 'delivered', 'cash', 'paid', 100, 0, 103, 250, 72, 7, $2, $3), (22, $1, 2002, 'delivered', 'cash', 'paid', 40, 0, 43, 250, 72, 7, $2, $4)`,
        [A, at("2026-12-01"), at("2026-12-02"), at("2026-12-05")],
      );
      /* each recorded on its paid-on day, except the second: 2.000 recorded 15 Dec, corrected to 2.500 on 16 Dec (R15) */
      const pays = await c.query(
        `INSERT INTO payments (account_id, purpose, paid_on, amount, method, reference, created_at) VALUES ($1, 'commission', '2026-12-03', 1, 'cliq', 'A', $2), ($1, 'commission', '2026-12-15', 2.5, 'bank', 'B', $3) RETURNING id`,
        [A, at("2026-12-03"), at("2026-12-15")],
      );
      await c.query(
        `INSERT INTO payment_edits (payment_id, account_id, at, old_amount, old_method, old_reference, old_paid_on, old_purpose, new_amount, new_method, new_reference, new_paid_on, new_purpose)
         VALUES ($1, $2, $3, 2, 'bank', 'B', '2026-12-15', 'commission', 2.5, 'bank', 'B', '2026-12-15', 'commission')`,
        [pays.rows[1].id, A, at("2026-12-16")],
      );
      await c.query(`INSERT INTO commission_objections (id, account_id, status, created_at, reviewed_at) VALUES (77, $1, 'answered', $2, $3)`, [A, at("2026-12-06"), at("2026-12-18")]);
      await c.query(`INSERT INTO commission_objection_orders (objection_id, order_id, reason, decision, corrected, covered) VALUES (77, 22, 'returned', 'waive', NULL, 0)`);
      const { commissionStatementOf } = await import("./commissionStatement");
      const a = await commissionStatementOf(String(A), "2026-12-01", "2026-12-10", c);
      /* 2.500 + 1.000 − 1.000 paid by then; the objection open then: order 2002 set aside */
      expect(a).toMatchObject({ opening: 0, commission: 3.5, paid: 1, closing: 2.5, adjusted: 0 });
      expect(a.orders.map((o) => [o.n, o.covered, o.left, o.state])).toEqual([
        [2001, 1, 1.5, "late"],
        [2002, 0, 1, "held"],
      ]);
      const b = await commissionStatementOf(String(A), "2026-12-11", "2026-12-18", c);
      expect(b).toMatchObject({ opening: 2.5, commission: 0, adjusted: -1, paid: 2.5, closing: -1 });
      expect(b.payments.map((p) => [p.day, p.paidOn, p.amount, p.entry])).toEqual([
        ["2026-12-15", "2026-12-15", 2, "paid"],
        ["2026-12-16", "2026-12-15", -2, "reversed"],
        ["2026-12-16", "2026-12-15", 2.5, "corrected"],
      ]);
    } finally {
      await c.query("ROLLBACK").catch(() => {});
      await c.end();
    }
  });
});
