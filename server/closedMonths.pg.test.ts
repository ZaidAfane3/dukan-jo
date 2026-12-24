/* Closed months on a real Postgres (server/closedMonths.ts closedMonths; table closed_months): run only
   on a developer's machine with LOCAL_PG=1 and a DATABASE_URL on this computer (127.0.0.1 / localhost, from .env.local);
   never any other database. Everything happens inside one transaction, on temporary tables that hide the real ones, and
   is rolled back: nothing is written. The store's orders, visits and stock come from stand-ins; what is
   tested here is the closing itself: once, sealed, read back, never worked out again. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

/* the store as it stands: changed by the test between closings */
const store = { orders: [] as unknown[], cut: false, visitsFail: false };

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
  it("closed once (twice at once saves one row), sealed, read back unchanged after later events", async () => {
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
        CREATE TEMP TABLE closed_month_files (account_id BIGINT NOT NULL, month TEXT NOT NULL, part TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (account_id, month, part)) ON COMMIT DROP;
        CREATE TEMP TABLE order_status_history (id BIGSERIAL PRIMARY KEY, account_id BIGINT) ON COMMIT DROP;
        CREATE TEMP TABLE order_refunds (id BIGSERIAL PRIMARY KEY, account_id BIGINT, undone_at TIMESTAMPTZ) ON COMMIT DROP;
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

      const { closedMonths, keepKey, storeInputs } = await import("./closedMonths");
      const { closeMonth, closedVisits, CLOSED_CARTS_NOTE, CLOSED_VERSION } = await import("@/components/closedMonths");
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
      /* two requests closing November at the same moment: one row per month (October, earlier and not closed yet, closed too) */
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
      const want = closeMonth("2026-11", { orders: base.orders, products: base.products, visits: closedVisits("2026-11", []), carts: null, cartsNote: CLOSED_CARTS_NOTE, stockAtEnd: {}, now: now1 }, { hashKey: keepKey });
      expect(JSON.stringify(nov)).toBe(JSON.stringify(JSON.parse(JSON.stringify(want))));
      const oct = (await closedMonths(A, ["2026-10"], now1, q)).get("2026-10");
      expect(oct?.figures.sum.figures.net).toBe(35);

      /* its files are in rows of their own, sealed too; what is asked for is all that is read: none for the figures, one
         for a file */
      const files = await c.query(`SELECT part, data FROM closed_month_files WHERE account_id = $1 AND month = '2026-11' ORDER BY part`, [A]);
      expect(files.rows.filter((r) => /^(ar|en):[0-7]$/.test(r.part))).toHaveLength(16);
      expect(files.rows.every((r) => isSealed(r.data))).toBe(true);
      let opened = 0;
      const watched = { query: (sql: string, p?: unknown[]) => (/SELECT data FROM closed_month_files/.test(sql) && opened++, q.query(sql, p)) };
      const figures = (await closedMonths(A, ["2026-11"], now1, watched, "figures")).get("2026-11");
      expect(opened).toBe(0);
      expect(JSON.stringify(figures?.figures)).toBe(JSON.stringify(nov?.figures));
      const one = (await closedMonths(A, ["2026-11"], now1, watched, { section: 2, lang: "en" })).get("2026-11");
      expect(opened).toBe(1);
      expect(JSON.stringify(one?.files.en[2])).toBe(JSON.stringify(nov?.files.en[2]));

      /* later: November's order refunded, October's cancelled, an order he saved late (made 30 Nov, saved now):
         November and October never move */
      await setOwn([{ ...own[0], status: "cancelled" }, own[1], { ...own[2], status: "refunded" }, { id: 4, customer: "Lina", phone: "0793333333", total: 9, status: "delivered", channel: 0, pay: "cash", created: t("2026-11-30", "20:00") }]);
      const now2 = t("2026-12-20");
      const again = await closedMonths(A, ["2026-10", "2026-11"], now2, q);
      expect(JSON.stringify(again.get("2026-11"))).toBe(JSON.stringify(nov));
      expect(JSON.stringify(again.get("2026-10"))).toBe(JSON.stringify(oct));
      expect((await c.query(`SELECT count(*)::int AS n FROM closed_months WHERE account_id = $1`, [A])).rows[0].n).toBe(2);
      /* a month not ended is never saved; one before the store was made is empty and never saved either */
      const sep = await closedMonths(A, ["2026-09", "2026-12"], now2, q);
      expect(sep.get("2026-09")?.figures.sum.figures.net).toBe(0);
      expect(sep.has("2026-12")).toBe(false);
      expect((await c.query(`SELECT count(*)::int AS n FROM closed_months WHERE account_id = $1`, [A])).rows[0].n).toBe(2);
      /* December closes on 1 Jan; November stays as saved */
      await c.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-orders'`, [A, JSON.stringify([own[0], own[1], { ...own[2], status: "refunded" }, { id: 4, customer: "Lina", phone: "0793333333", total: 9, status: "delivered", channel: 0, pay: "cash", created: t("2026-11-30", "20:00") }])]);
      const jan = await closedMonths(A, ["2026-12"], t("2027-01-01", "09:00"), q);
      expect(jan.has("2026-12")).toBe(true);
      expect(JSON.stringify((await closedMonths(A, ["2026-11"], t("2027-01-01", "09:00"), q)).get("2026-11"))).toBe(JSON.stringify(nov));
      /* a row kept in a shape no longer read is not closed: worked out again and written over, its marks and closing
         time as they were */
      const before = (await c.query(`SELECT closed_at, marks FROM closed_months WHERE account_id = $1 AND month = '2026-10'`, [A])).rows[0];
      for (const odd of [{ v: 1, month: "2026-10", closedAt: 1, figures: {}, files: { ar: [], en: [] }, aux: {} }, "not a month"]) {
        await c.query(`UPDATE closed_months SET data = $2 WHERE account_id = $1 AND month = '2026-10'`, [A, JSON.stringify(odd)]);
        const redone = (await closedMonths(A, ["2026-10", "2026-11"], t("2027-01-02"), q)).get("2026-10");
        expect(redone?.v).toBe(CLOSED_VERSION);
        expect(redone?.closedAt).toBe(t("2027-01-02"));
        const row = (await c.query(`SELECT closed_at, marks, data FROM closed_months WHERE account_id = $1 AND month = '2026-10'`, [A])).rows[0];
        expect(isSealed(row.data)).toBe(true);
        expect([row.closed_at, row.marks]).toEqual([before.closed_at, before.marks]);
        /* and read as saved from then on */
        expect(JSON.stringify((await closedMonths(A, ["2026-10"], t("2027-01-03"), q)).get("2026-10"))).toBe(JSON.stringify(redone));
      }
      /* one saved before the files had rows of their own holds them itself: read as it was */
      await c.query(`DELETE FROM closed_month_files WHERE account_id = $1 AND month = '2026-11'`, [A]);
      await c.query(`UPDATE closed_months SET data = $2 WHERE account_id = $1 AND month = '2026-11'`, [A, JSON.stringify(nov)]);
      expect(JSON.stringify((await closedMonths(A, ["2026-11"], t("2027-01-04"), q)).get("2026-11"))).toBe(JSON.stringify(nov));
      /* one whose file is gone is worked out again, never given with a hole in it */
      await c.query(`DELETE FROM closed_month_files WHERE account_id = $1 AND month = '2026-10' AND part = 'ar:3'`, [A]);
      const mended = (await closedMonths(A, ["2026-10"], t("2027-01-05"), q)).get("2026-10");
      expect(mended?.files.ar[3]).toBeTruthy();
      expect(mended?.closedAt).toBe(t("2027-01-05"));
    } finally {
      await c.query("ROLLBACK").catch(() => {});
      await c.end();
    }
  });
});
