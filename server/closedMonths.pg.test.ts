/* Closed months on a real Postgres (server/closedMonths.ts closedMonths, periodStatement; table closed_months): run only
   on a developer's machine with LOCAL_PG=1 and a DATABASE_URL on this computer (127.0.0.1 / localhost, from .env.local);
   never any other database. Everything happens inside one transaction, on temporary tables that hide the real ones, and
   is rolled back: nothing is written. The store's orders, visits, stock and statements come from stand-ins; what is
   tested here is the closing itself: once, sealed, read back, never worked out again, and the statement chain. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { CommissionStatement } from "@/components/commissionStatement";

/* the store as it stands: changed by the test between closings */
const store = { orders: [] as unknown[], commission: { "2026-10": 1.5, "2026-11": 2, "2026-12": 3 } as Record<string, number>, cut: false, visitsFail: false };

/* `cut`: more store orders than can be read (every page says there is a next one) */
vi.mock("./storeOrders", () => ({ allStoreOrders: async () => ({ orders: [], hand: {}, next: store.cut ? "1" : null }) }));
vi.mock("./storeVisits", () => ({
  visitStats: async () => {
    if (store.visitsFail) throw new Error("visits not read");
    return null;
  },
  monthVisitDays: async () => {
    if (store.visitsFail) throw new Error("visits not read");
    return [];
  },
}));
vi.mock("./reportData", () => ({ stockAt: async () => ({}) }));
/* how many months before the store were worked out (closeBefore): a statement never goes through them (r2 PR #47) */
const spied = vi.hoisted(() => ({ before: 0 }));
vi.mock("@/components/closedMonths", async (orig) => {
  const m = await orig<typeof import("@/components/closedMonths")>();
  return { ...m, closeBefore: (x: string) => (spied.before++, m.closeBefore(x)) };
});
vi.mock("./commission", () => ({ storeCommission: async () => ({ rateBp: 250, payHours: 72, graceDays: 7 }) }));
vi.mock("./commissionStatement", () => ({
  /* each month's own commission, opening on 0 (the chain is closedMonths' job) */
  commissionStatementOf: async (_a: string, from: string, to: string): Promise<CommissionStatement> => {
    const fee = store.commission[from.slice(0, 7)] ?? 0;
    const asOf = Date.parse(`${to}T23:59:59+03:00`);
    /* one delivered order carrying the month's commission (a quarter adds its months' orders up) */
    return { from, to, asOf, opening: 0, commission: fee, adjusted: 0, back: 0, paid: 0, closing: fee, orders: fee ? [{ n: 1, placed: asOf - 2, delivered: asOf - 1, base: fee * 40, bp: 250, fee, dueAt: asOf, state: "due", covered: 0, left: fee, objection: null } as never] : [], payments: [] };
  },
}));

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
const t = (day: string, hm = "12:00") => Date.parse(`${day}T${hm}:00+03:00`);

describe.skipIf(!URL_)("closed months on a local Postgres (rolled back)", () => {
  it("closed once (twice at once saves one row), sealed, read back unchanged after later events; the statement chains", async () => {
    const { Client } = await import("pg");
    const { isSealed, open } = await import("./crypto");
    const c = new Client({ connectionString: URL_ as string });
    await c.connect();
    /* as server/db.ts reads: sealed texts opened */
    const q = { query: async (sql: string, p?: unknown[]) => ({ rows: (await c.query(sql, p)).rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, isSealed(v) ? open(v) : v]))) }) };
    try {
      await c.query("BEGIN");
      await c.query(`
        CREATE TEMP TABLE accounts (id BIGINT PRIMARY KEY, created_at TIMESTAMPTZ) ON COMMIT DROP;
        CREATE TEMP TABLE store_data (account_id BIGINT, key TEXT, value TEXT) ON COMMIT DROP;
        CREATE TEMP TABLE closed_months (
          account_id BIGINT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
          month TEXT NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
          closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          data TEXT NOT NULL,
          marks TEXT,
          UNIQUE (account_id, month)
        ) ON COMMIT DROP;
        CREATE TEMP TABLE order_status_history (id BIGSERIAL PRIMARY KEY, account_id BIGINT) ON COMMIT DROP;
        CREATE TEMP TABLE order_refunds (id BIGSERIAL PRIMARY KEY, account_id BIGINT, undone_at TIMESTAMPTZ) ON COMMIT DROP;
        CREATE TEMP TABLE payments (id BIGSERIAL PRIMARY KEY, account_id BIGINT) ON COMMIT DROP;
        CREATE TEMP TABLE payment_edits (id BIGSERIAL PRIMARY KEY, account_id BIGINT) ON COMMIT DROP;
        CREATE TEMP TABLE commission_objections (id BIGSERIAL PRIMARY KEY, account_id BIGINT, reviewed_at TIMESTAMPTZ) ON COMMIT DROP;
      `);
      const A = "990002";
      await c.query(`INSERT INTO accounts (id, created_at) VALUES ($1, $2)`, [A, new Date(t("2026-10-05"))]);
      /* his own orders: two in October, one in November (delivered), one on 30 Nov 20:00 */
      const own = [
        { id: 1, customer: "Rana", phone: "0791111111", total: 20, status: "delivered", channel: 0, pay: "cash", created: t("2026-10-10"), items: [{ id: 1, name: "Oud", qty: 1, price: 20, cost: 8 }] },
        { id: 2, customer: "Omar", phone: "0792222222", total: 15, status: "processing", channel: 0, pay: "cash", created: t("2026-10-20") },
        { id: 3, customer: "Rana", phone: "0791111111", total: 40, status: "delivered", channel: 0, pay: "cash", created: t("2026-11-12"), items: [{ id: 1, name: "Oud", qty: 2, price: 20, cost: 8 }] },
      ];
      const setOwn = (list: unknown[]) => c.query(`DELETE FROM store_data WHERE account_id = $1`, [A]).then(() => c.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-orders', $2), ($1, 'seen-products', $3)`, [A, JSON.stringify(list), JSON.stringify([{ id: 1, name: "Oud", price: 20, quantity: 5 }])]));
      await setOwn(own);
      store.orders = own;

      const { closedMonths, periodStatement, keepKey, storeInputs } = await import("./closedMonths");
      const { closeMonth, closedVisits, CLOSED_CARTS_NOTE } = await import("@/components/closedMonths");
      const now1 = t("2026-12-02");
      const count = async () => (await c.query(`SELECT count(*)::int AS n FROM closed_months WHERE account_id = $1`, [A])).rows[0].n as number;
      /* never closed from data that is not whole: not every order read, or the visits not read. Nothing saved; the
         month is served live (not in the answer) with the note; a later request closes it */
      store.cut = true;
      expect((await storeInputs(A, q as never)).cutBefore).not.toBeNull();
      expect((await closedMonths(A, ["2026-11"], now1, q)).has("2026-11")).toBe(false);
      expect(await count()).toBe(0);
      store.cut = false;
      store.visitsFail = true;
      expect((await closedMonths(A, ["2026-11"], now1, q)).has("2026-11")).toBe(false);
      expect(await count()).toBe(0);
      store.visitsFail = false;
      expect((await storeInputs(A, q as never)).cutBefore).toBeNull();
      /* two requests closing November at the same moment: one row per month (October closed first for the chain) */
      const [a, b] = await Promise.all([closedMonths(A, ["2026-11"], now1, q), closedMonths(A, ["2026-11"], now1, q)]);
      const rows = await c.query(`SELECT month, data FROM closed_months WHERE account_id = $1 ORDER BY month`, [A]);
      expect(rows.rows.map((r) => r.month)).toEqual(["2026-10", "2026-11"]);
      /* sealed in the table: never a customer's name or phone in plain text */
      for (const r of rows.rows) {
        expect(isSealed(r.data)).toBe(true);
        expect(r.data).not.toContain("Rana");
      }
      const nov = a.get("2026-11");
      expect(nov).toBeTruthy();
      /* the request that lost a month's race never closes the months after it from its own snapshot: it has what the
         other saved, or serves them live until a later request reads them */
      if (b.has("2026-11")) expect(JSON.stringify(b.get("2026-11"))).toBe(JSON.stringify(nov));
      expect(JSON.stringify((await closedMonths(A, ["2026-11"], now1, q)).get("2026-11"))).toBe(JSON.stringify(nov));
      expect(nov?.figures.sum.figures.net).toBe(40);
      expect(nov?.figures.o.all).toBe(1);
      /* never a phone, only the server's keyed fingerprint */
      expect(JSON.stringify(nov)).not.toContain("0791111111");
      /* what was saved is exactly the shared closing function's answer from the server's data (the tour closes with it too) */
      const base = await storeInputs(A, q as never);
      const want = closeMonth("2026-11", { orders: base.orders, products: base.products, visits: closedVisits("2026-11", []), carts: null, cartsNote: CLOSED_CARTS_NOTE, stockAtEnd: {}, statement: (await (await import("./commissionStatement")).commissionStatementOf(A, "2026-11-01", "2026-11-30", q as never)), rateBp: 250, now: now1 }, { hashKey: keepKey, openingFils: 1500 });
      expect(JSON.stringify(nov)).toBe(JSON.stringify(JSON.parse(JSON.stringify(want))));
      /* the statement chain: November opens on October's closing */
      const oct = (await closedMonths(A, ["2026-10"], now1, q)).get("2026-10");
      expect(oct?.statement).toMatchObject({ opening: 0, commission: 1.5, closing: 1.5 });
      expect(nov?.statement).toMatchObject({ opening: 1.5, commission: 2, closing: 3.5 });

      /* later: November's order refunded, October's cancelled, an order he saved late (made 30 Nov, saved now), and
         October's commission answered: November and October never move */
      await setOwn([{ ...own[0], status: "cancelled" }, own[1], { ...own[2], status: "refunded" }, { id: 4, customer: "Lina", phone: "0793333333", total: 9, status: "delivered", channel: 0, pay: "cash", created: t("2026-11-30", "20:00") }]);
      store.commission["2026-10"] = 0;
      const now2 = t("2026-12-20");
      const again = await closedMonths(A, ["2026-10", "2026-11"], now2, q);
      expect(JSON.stringify(again.get("2026-11"))).toBe(JSON.stringify(nov));
      expect(JSON.stringify(again.get("2026-10"))).toBe(JSON.stringify(oct));
      expect((await c.query(`SELECT count(*)::int AS n FROM closed_months WHERE account_id = $1`, [A])).rows[0].n).toBe(2);
      /* the open month's statement opens on the last closing; a quarter = the months chained */
      const dec = await periodStatement(A, "2026-12-01", "2026-12-20", now2, q as never);
      expect(dec).toMatchObject({ opening: 3.5, commission: 3, closing: 6.5 });
      const q4 = await periodStatement(A, "2026-10-01", "2026-12-20", now2, q as never);
      expect(q4).toMatchObject({ opening: 0, commission: 6.5, closing: 6.5 });
      /* a far start (some 12,000 months before the store was made) skips them all: none worked out, the same figures */
      spied.before = 0;
      const started = Date.now();
      const far = await periodStatement(A, "1000-01-01", "2026-12-20", now2, q as never);
      expect(spied.before).toBe(0);
      expect(Date.now() - started).toBeLessThan(2000);
      expect(far).toMatchObject({ opening: 0, commission: 6.5, closing: 6.5 });
      /* a month not ended is never saved; one before the store was made is empty and never saved either */
      const sep = await closedMonths(A, ["2026-09", "2026-12"], now2, q);
      expect(sep.get("2026-09")?.figures.sum.figures.net).toBe(0);
      expect(sep.has("2026-12")).toBe(false);
      expect((await c.query(`SELECT count(*)::int AS n FROM closed_months WHERE account_id = $1`, [A])).rows[0].n).toBe(2);
      /* December closes on 1 Jan, its statement opening on November's closing */
      await c.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-orders'`, [A, JSON.stringify([own[0], own[1], { ...own[2], status: "refunded" }, { id: 4, customer: "Lina", phone: "0793333333", total: 9, status: "delivered", channel: 0, pay: "cash", created: t("2026-11-30", "20:00") }])]);
      const jan = await closedMonths(A, ["2026-12"], t("2027-01-01", "09:00"), q);
      expect(jan.get("2026-12")?.statement).toMatchObject({ opening: 3.5, commission: 3, closing: 6.5 });
    } finally {
      await c.query("ROLLBACK").catch(() => {});
      await c.end();
    }
  });
});
