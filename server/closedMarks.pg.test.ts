/* The closed months' watermarks on a real Postgres (closed months, owner 20 Dec 2026, C2): server/closedMarks.ts
   readMarks / markBook / bookOf, the rule through the real readers (server/reportData.ts orderFactsFor)
   and server/closedMonths.ts closedMonths saving the marks, settling 30 minutes, and a hand order saved after the closing counted once, in the later
   month. Run only on a developer's machine with LOCAL_PG=1 and a DATABASE_URL on this computer (127.0.0.1 / localhost,
   from .env.local); never any other database. Everything happens inside one transaction, on temporary tables that hide
   the real ones, and is rolled back: nothing is written. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("./settings", () => ({ readSettings: async () => ({}), readSetting: async () => ({ on: true, hours: 48 }) }));
vi.mock("./storeVisits", () => ({ visitStats: async () => null, monthVisitDays: async () => [] }));
/* no store orders; his own orders' facts from the real reader (orderFactsFor, with the closing's marks) */
vi.mock("./storeOrders", () => ({
  allStoreOrders: async (accountId: string, _max: number, q: never, _before: string | null, book?: unknown) => {
    const { orderFactsFor } = await import("./reportData");
    const f = await (orderFactsFor as (...a: unknown[]) => ReturnType<typeof orderFactsFor>)(q, accountId, [], true, book);
    return { orders: [], hand: Object.fromEntries(f.hand), next: null };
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
/* a Jordan moment (ms) and its timestamp text */
const t = (day: string, hms = "12:00:00") => Date.parse(`${day}T${hms}+03:00`);
const ts = (day: string, hms = "12:00:00") => `${day}T${hms}+03:00`;
const ms = (v: unknown) => new Date(v as string).getTime();

/* every table the readers and the closing read (server/schema.ts columns), hiding the real ones */
const TABLES = `
  CREATE TEMP TABLE accounts (id BIGINT PRIMARY KEY, created_at TIMESTAMPTZ) ON COMMIT DROP;
  CREATE TEMP TABLE store_data (account_id BIGINT, key TEXT, value TEXT) ON COMMIT DROP;
  CREATE TEMP TABLE closed_months (account_id BIGINT NOT NULL, month TEXT NOT NULL, closed_at TIMESTAMPTZ NOT NULL DEFAULT now(), data TEXT NOT NULL, marks TEXT, UNIQUE (account_id, month)) ON COMMIT DROP;
  CREATE TEMP TABLE closed_month_files (account_id BIGINT NOT NULL, month TEXT NOT NULL, part TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (account_id, month, part)) ON COMMIT DROP;
  CREATE TEMP TABLE order_status_history (id BIGSERIAL PRIMARY KEY, account_id BIGINT, order_no INTEGER, store_order_id BIGINT, source TEXT, field TEXT DEFAULT 'status', from_value TEXT, to_value TEXT, actor TEXT DEFAULT 'merchant', changed_at TIMESTAMPTZ DEFAULT now()) ON COMMIT DROP;
  CREATE TEMP TABLE order_refunds (id BIGSERIAL PRIMARY KEY, account_id BIGINT, order_no INTEGER, store_order_id BIGINT, source TEXT, amount NUMERIC(12, 3), lines JSONB, actor TEXT DEFAULT 'merchant', refunded_at TIMESTAMPTZ DEFAULT now(), undone_at TIMESTAMPTZ) ON COMMIT DROP;
  CREATE TEMP TABLE order_returns (id BIGSERIAL PRIMARY KEY, account_id BIGINT, order_no INTEGER, store_order_id BIGINT, source TEXT, status TEXT, full_return BOOLEAN DEFAULT false, refunded_at TIMESTAMPTZ) ON COMMIT DROP;
  CREATE TEMP TABLE stock_history (id BIGSERIAL PRIMARY KEY, account_id BIGINT, product_id BIGINT, size TEXT DEFAULT '', colour TEXT DEFAULT '', change INTEGER, stock_after INTEGER, reason TEXT, order_no INTEGER, store_order_id BIGINT, changed_at TIMESTAMPTZ DEFAULT now(), from_unlimited BOOLEAN NOT NULL DEFAULT false) ON COMMIT DROP;
`;

/* one test's own connection and transaction, rolled back at the end */
async function inTx(run: (c: import("pg").Client) => Promise<void>): Promise<void> {
  const { Client } = await import("pg");
  const c = new Client({ connectionString: URL_ as string });
  await c.connect();
  try {
    await c.query("BEGIN");
    await c.query(TABLES);
    await run(c);
  } finally {
    await c.query("ROLLBACK").catch(() => {});
    await c.end();
  }
}

const id = async (c: import("pg").Client, sql: string, p: unknown[]): Promise<number> => Number((await c.query(`${sql} RETURNING id`, p)).rows[0].id);

describe.skipIf(!URL_)("closed months' watermarks on a local Postgres (rolled back)", () => {
  it("readMarks: the store's own highest ids and refunds undone inside the month; markBook / bookOf read the saved marks", async () => {
    await inTx(async (c) => {
      const { readMarks, markBook, bookOf } = await import("./closedMarks");
      const A = 990_101;
      const B = 990_102;
      const H = `INSERT INTO order_status_history (account_id, order_no, source, from_value, to_value, changed_at) VALUES ($1, 1, 'hand', NULL, 'pending', $2)`;
      const R = `INSERT INTO order_refunds (account_id, order_no, source, amount, refunded_at, undone_at) VALUES ($1, 1, 'hand', 1, $2, $3)`;
      /* a store with nothing: every mark 0, no lists */
      expect(await readMarks(A, "2026-11", c)).toEqual({ h: 0, r: 0, u: [] });

      const h1 = await id(c, H, [A, ts("2026-11-03")]);
      const h2 = await id(c, H, [A, ts("2026-12-05")]);
      await id(c, H, [B, ts("2026-11-04")]);
      /* A's refunds: undone on 1 Nov 00:00 (in), on 10 Nov (in), on 1 Dec 00:00 (the next month: out), not undone */
      const r1 = await id(c, R, [A, ts("2026-10-20"), ts("2026-11-01", "00:00:00")]);
      const r2 = await id(c, R, [A, ts("2026-11-05"), ts("2026-11-10")]);
      const r3 = await id(c, R, [A, ts("2026-11-06"), ts("2026-12-01", "00:00:00")]);
      const r4 = await id(c, R, [A, ts("2026-11-07"), null]);
      /* another store's refund undone in November: never A's */
      await id(c, R, [B, ts("2026-11-08"), ts("2026-11-11")]);
      await id(c, H, [B, ts("2026-11-30")]);

      const m = await readMarks(A, "2026-11", c);
      /* (the lists' order is not kept: markedAt only asks whether an id is in them) */
      expect({ ...m, u: [...m.u].sort((x, y) => x - y) }).toEqual({ h: h2, r: r4, u: [r1, r2].sort((x, y) => x - y) });
      /* sanity: B's rows really were above A's marks (B's ids ignored, not just smaller) */
      expect((await c.query(`SELECT max(id)::int AS m FROM order_status_history`)).rows[0].m).toBeGreaterThan(h2);
      /* October: none of November's undone refunds */
      const oct = await readMarks(A, "2026-10", c);
      expect(oct.u).toEqual([]);
      /* the id marks are the store's highest whatever the month (h1 is November's, h2 December's) */
      expect(h2).toBeGreaterThan(h1);
      expect(oct.h).toBe(h2);
      expect(m.u).not.toContain(r3);

      /* the book: months saved with marks, oldest first; a month saved without marks (or with marks that are not right)
         moves nothing; another store's months are not A's */
      const Q = `INSERT INTO closed_months (account_id, month, closed_at, data, marks) VALUES ($1, $2, $3, 'x', $4)`;
      await c.query(Q, [A, "2026-11", ts("2026-12-01", "00:30:00"), JSON.stringify(m)]);
      await c.query(Q, [A, "2026-09", ts("2026-10-01", "00:30:00"), null]);
      await c.query(Q, [A, "2026-08", ts("2026-09-01", "00:30:00"), "not json"]);
      await c.query(Q, [A, "2026-07", ts("2026-08-01", "00:30:00"), JSON.stringify({ h: 1 })]);
      await c.query(Q, [A, "2026-10", ts("2026-11-01", "00:31:00"), JSON.stringify(oct)]);
      await c.query(Q, [B, "2026-11", ts("2026-12-01", "00:30:00"), JSON.stringify(m)]);
      const book = await markBook(A, c);
      expect(book).toEqual([
        { month: "2026-10", closedAt: t("2026-11-01", "00:31:00"), marks: oct },
        { month: "2026-11", closedAt: t("2026-12-01", "00:30:00"), marks: m },
      ]);
      expect(await bookOf(A, c)).toEqual(book);
      /* a book given is used as it is (nothing read) */
      const given = [{ month: "2026-01", closedAt: 1, marks: m }];
      const none = { query: async () => { throw new Error("read"); } };
      expect(await bookOf(A, none as never, given)).toBe(given);
      expect(await markBook(990_999, c)).toEqual([]);
    });
  });

  it("the rule through the readers: a change stamped inside a closed month but above its mark counts at the closing (the later month); one at or below it keeps its time", async () => {
    await inTx(async (c) => {
      const A = 990_201;
      const closedAt = t("2026-12-01", "00:30:00");
      const H = `INSERT INTO order_status_history (account_id, order_no, store_order_id, source, field, from_value, to_value, changed_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`;
      const store = (n: number, sid: number, field: string, from: string | null, to: string, at: string) => id(c, H, [A, n, sid, "store", field, from, to, at]);
      const R = `INSERT INTO order_refunds (account_id, order_no, store_order_id, source, amount, refunded_at, undone_at) VALUES ($1, $2, $3, 'store', $4, $5, $6)`;

      /* ---- what November's closing saw ---- */
      /* 12: delivered 25 Nov; 13: placed 29 Nov (delivered later, after the closing, see below) */
      await store(1012, 12, "status", null, "pending", ts("2026-11-20"));
      const h12 = await store(1012, 12, "status", "pending", "delivered", ts("2026-11-25"));
      await store(1013, 13, "status", null, "pending", ts("2026-11-29"));
      /* 14: delivered 21 Nov, refunded at 23:59:30 after the closing (below); 15: refunded 5 Nov, undone after the closing;
         16: refunded 6 Nov, undone 7 Nov (the closing saw it undone) */
      await store(1014, 14, "status", null, "pending", ts("2026-11-20"));
      await store(1014, 14, "status", "pending", "delivered", ts("2026-11-21"));
      await store(1015, 15, "status", null, "delivered", ts("2026-11-02"));
      await store(1015, 15, "status", "delivered", "refunded", ts("2026-11-05"));
      const r15 = await id(c, R, [A, 1015, 15, 4, ts("2026-11-05"), null]);
      await store(1016, 16, "status", null, "delivered", ts("2026-11-03"));
      await store(1016, 16, "status", "delivered", "refunded", ts("2026-11-06"));
      const r16 = await id(c, R, [A, 1016, 16, 6, ts("2026-11-06"), ts("2026-11-07")]);
      await store(1016, 16, "status", "refunded", "delivered", ts("2026-11-07"));
      /* his own order 6: made 30 Nov 23:00, its first save at 23:00:05, seen by the closing */
      const h6 = await id(c, H, [A, 6, null, "hand", "status", null, "delivered", ts("2026-11-30", "23:00:05")]);

      /* November closed at 00:30 on 1 Dec with the marks of all that (written as server/closedMonths.ts writes them) */
      const max = async (tb: string) => Number((await c.query(`SELECT COALESCE(max(id), 0) AS m FROM ${tb} WHERE account_id = $1`, [A])).rows[0].m);
      const marks = { h: await max("order_status_history"), r: await max("order_refunds"), u: [r16] };
      await c.query(`INSERT INTO closed_months (account_id, month, closed_at, data, marks) VALUES ($1, '2026-11', $2, 'x', $3)`, [A, new Date(closedAt), JSON.stringify(marks)]);

      /* ---- committed after the closing, stamped inside November (a transaction begun before midnight) ---- */
      const h13 = await store(1013, 13, "status", "pending", "delivered", ts("2026-11-30", "23:59:59"));
      expect(h13).toBeGreaterThan(marks.h);
      await store(1014, 14, "status", "delivered", "refunded", ts("2026-11-30", "23:59:30"));
      const r14 = await id(c, R, [A, 1014, 14, 5, ts("2026-11-30", "23:59:30"), null]);
      expect(r14).toBeGreaterThan(marks.r);
      await store(1015, 15, "status", "refunded", "delivered", ts("2026-11-30", "23:59:50"));
      await c.query(`UPDATE order_refunds SET undone_at = $2 WHERE id = $1`, [r15, ts("2026-11-30", "23:59:50")]);
      /* his own order 7, made 30 Nov 23:59:58 and first saved then, committed after the closing */
      await c.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-orders', $2)`, [
        A,
        JSON.stringify([
          { id: 6, customer: "H6", phone: "0791111111", total: 10, status: "delivered", channel: 0, pay: "cash", created: t("2026-11-30", "23:00:00") },
          { id: 7, customer: "H7", phone: "0792222222", total: 12, status: "delivered", channel: 0, pay: "cash", created: t("2026-11-30", "23:59:58") },
        ]),
      ]);
      const h7 = await id(c, H, [A, 7, null, "hand", "status", null, "delivered", ts("2026-11-30", "23:59:58")]);
      expect(h6).toBeLessThanOrEqual(marks.h);
      expect(h7).toBeGreaterThan(marks.h);
      /* a December change above the mark: December is not closed, it keeps its time */
      await store(1012, 12, "payment", "test", "paid", ts("2026-12-05"));
      expect(h12).toBeLessThanOrEqual(marks.h);

      /* ---- order facts (server/reportData.ts orderFactsFor) ---- */
      const { orderFactsFor } = await import("./reportData");
      const { monthOf } = await import("@/components/closedMonths");
      const f = await orderFactsFor(c, A, [
        { serverId: "12", status: "delivered", pay: "cash", payment: "paid" },
        { serverId: "13", status: "delivered", pay: "cash", payment: "test" },
        { serverId: "14", status: "refunded", pay: "cash", payment: "test" },
        { serverId: "15", status: "delivered", pay: "cash", payment: "test" },
        { serverId: "16", status: "delivered", pay: "cash", payment: "test" },
      ]);
      /* at or below the mark: its own time */
      expect(f.store.get("12")?.soldAt).toBe(t("2026-11-25"));
      expect(f.store.get("16")?.refunds).toMatchObject([{ amount: 6, at: t("2026-11-06"), undoneAt: t("2026-11-07") }]);
      /* above it: at the closing, so in December, never in November */
      expect(f.store.get("13")?.soldAt).toBe(closedAt);
      expect(monthOf(f.store.get("13")?.soldAt as number)).toBe("2026-12");
      expect(f.store.get("14")?.refunds).toMatchObject([{ amount: 5, at: closedAt, undoneAt: null }]);
      expect(f.store.get("14")?.refundedAt).toBe(closedAt);
      /* refund 15: its refund (seen) keeps 5 Nov, its undoing (not in the closing's list) counts at the closing */
      expect(f.store.get("15")?.refunds).toMatchObject([{ amount: 4, at: t("2026-11-05"), undoneAt: closedAt }]);
      /* his own orders: 6 seen (dated at its own time, 23:00), 7 saved after the closing: at the closing */
      expect(f.hand.get(6)?.soldAt).toBe(t("2026-11-30", "23:00:00"));
      expect(f.hand.get(7)?.soldAt).toBe(closedAt);
      expect(f.hand.get(7)?.steps?.[0]?.at).toBe(closedAt);
    });
  });

  it("closedMonths: closes only 30 minutes after the month's end, saves the marks with it, and a hand order first saved after the closing is counted in the later month, never both", async () => {
    await inTx(async (c) => {
      const { isSealed, open } = await import("./crypto");
      /* as server/db.ts reads: sealed texts opened */
      const q = { query: async (sql: string, p?: unknown[]) => ({ rows: (await c.query(sql, p)).rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, isSealed(v) ? open(v) : v]))) }) };
      const { closedMonths, storeInputs } = await import("./closedMonths");
      const { closable, monthSpan, SETTLE_MS } = await import("@/components/closedMonths");
      const A = "990301";
      const B = "990302";
      await c.query(`INSERT INTO accounts (id, created_at) VALUES ($1, $2), ($3, $2)`, [A, ts("2026-11-05"), B]);
      const order1 = { id: 1, customer: "Rana", phone: "0791111111", total: 20, status: "delivered", channel: 0, pay: "cash", created: t("2026-11-10") };
      const order2 = { id: 2, customer: "Lina", phone: "0793333333", total: 9, status: "delivered", channel: 0, pay: "cash", created: t("2026-11-30", "23:59:59") };
      const setOwn = async (list: unknown[]) => {
        await c.query(`DELETE FROM store_data WHERE account_id = $1`, [A]);
        await c.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-orders', $2), ($1, 'seen-products', $3)`, [A, JSON.stringify(list), JSON.stringify([{ id: 1, name: "Oud", price: 20, quantity: 5 }])]);
      };
      const H = `INSERT INTO order_status_history (account_id, order_no, source, from_value, to_value, changed_at) VALUES ($1, $2, 'hand', NULL, 'delivered', $3)`;
      await setOwn([order1]);
      const h1 = await id(c, H, [A, 1, ts("2026-11-10", "12:00:05")]);
      /* another store's row, with a higher id: never in A's marks */
      await id(c, H, [B, 1, ts("2026-11-11")]);
      const count = async () => Number((await c.query(`SELECT count(*)::int AS n FROM closed_months WHERE account_id = $1`, [A])).rows[0].n);

      /* settling: not closed until 30 minutes after midnight (Jordan time) */
      const end = monthSpan("2026-11").to;
      expect(end).toBe(t("2026-12-01", "00:00:00"));
      expect(SETTLE_MS).toBe(30 * 60_000);
      expect(closable("2026-11", end + SETTLE_MS - 1)).toBe(false);
      expect(closable("2026-11", end + SETTLE_MS)).toBe(true);
      expect((await closedMonths(A, ["2026-11"], end + 60_000, q)).has("2026-11")).toBe(false);
      expect((await closedMonths(A, ["2026-11"], end + SETTLE_MS - 1, q)).has("2026-11")).toBe(false);
      expect(await count()).toBe(0);
      const closeAt = end + SETTLE_MS;
      const nov = (await closedMonths(A, ["2026-11"], closeAt, q)).get("2026-11");
      expect(nov).toBeTruthy();
      expect(nov?.figures.o.all).toBe(1);
      expect(nov?.figures.sum.figures.net).toBe(20);
      /* saved with its marks: what the closing saw of A (h: order 1's first save), at the moment it closed */
      const row = (await c.query(`SELECT closed_at, marks FROM closed_months WHERE account_id = $1 AND month = '2026-11'`, [A])).rows[0];
      expect(ms(row.closed_at)).toBe(closeAt);
      expect(JSON.parse(row.marks)).toEqual({ h: h1, r: 0, u: [] });

      /* order 2, made 30 Nov 23:59:59: its first save stamped then but committed after the closing (id above the mark) */
      await setOwn([order1, order2]);
      const h2 = await id(c, H, [A, 2, ts("2026-11-30", "23:59:59")]);
      expect(h2).toBeGreaterThan(h1);
      /* November never moves */
      const again = await closedMonths(A, ["2026-11"], t("2026-12-10"), q);
      expect(JSON.stringify(again.get("2026-11"))).toBe(JSON.stringify(nov));
      /* the open month's input dates it at the closing (December), its own time kept as `placed` */
      const base = await storeInputs(A, q as never);
      const o2 = base.orders.find((o) => o.id === 2) as (typeof base.orders)[number] & { placed?: number };
      expect(o2.created).toBe(closeAt);
      expect(o2.placed).toBe(t("2026-11-30", "23:59:59"));
      expect(base.orders.find((o) => o.id === 1)?.created).toBe(t("2026-11-10"));

      /* December closes on 1 Jan: order 2 is in it, once; November still only order 1 */
      const jan = await closedMonths(A, ["2026-11", "2026-12"], t("2027-01-01", "01:00:00"), q);
      expect(jan.get("2026-12")?.figures.o.all).toBe(1);
      expect(jan.get("2026-12")?.figures.sum.figures.net).toBe(9);
      expect(JSON.stringify(jan.get("2026-11"))).toBe(JSON.stringify(nov));
      const both = (jan.get("2026-11")?.figures.o.all ?? 0) + (jan.get("2026-12")?.figures.o.all ?? 0);
      expect(both).toBe(2);
      const decMarks = JSON.parse((await c.query(`SELECT marks FROM closed_months WHERE account_id = $1 AND month = '2026-12'`, [A])).rows[0].marks);
      expect(decMarks.h).toBe(h2);
    });
  });

  it("writerOpenSince: another connection's open write transaction that began before the cut holds the closing back; a reading one, or once it ends, does not", async () => {
    const { Client } = await import("pg");
    const { writerOpenSince } = await import("./closedMonths");
    const other = new Client({ connectionString: URL_ as string });
    const me = new Client({ connectionString: URL_ as string });
    await other.connect();
    await me.connect();
    try {
      const later = Date.now() + 3_600_000;
      /* other test files on this database may be writing at the same moment: the "nothing open" checks only count when
         nothing else was open */
      const quiet = async () => !(await writerOpenSince(me as never, later));
      await other.query("BEGIN");
      await other.query("SELECT 1");
      /* open but has written nothing: no transaction id */
      if (await quiet()) expect(await writerOpenSince(me as never, later)).toBe(false);
      await other.query("CREATE TEMP TABLE w (n INT) ON COMMIT DROP");
      await other.query("INSERT INTO w VALUES (1)");
      expect(await writerOpenSince(me as never, later)).toBe(true);
      /* it began after the cut: it cannot hold a change stamped before it */
      expect(await writerOpenSince(me as never, Date.now() - 3_600_000)).toBe(false);
      /* its own connection never counts */
      const others = await writerOpenSince(other as never, later);
      await other.query("ROLLBACK");
      if (await quiet()) expect(others).toBe(false);
    } finally {
      await other.query("ROLLBACK").catch(() => {});
      await other.end();
      await me.end();
    }
  });
});
