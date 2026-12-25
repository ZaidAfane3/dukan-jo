/* What a store with many orders costs the others, on a real Postgres: the two indexes a deletion and the start-up job
   need, and the clean-up of unused pictures reading each address once. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL
   given in the environment of a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_big_test npx vitest run server/bigStore.pg.test.ts */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("a store with many orders", () => {
  let pool: import("pg").Pool;
  beforeAll(async () => void (pool = await (await import("./db")).db()), 60_000);
  afterAll(async () => void (await pool?.end()));

  it("a deleted order's stock history, and the orders with no shopper yet, are found by an index", async () => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      /* (the tables here are nearly empty: read whole unless told not to) */
      await c.query("SET LOCAL enable_seqscan = off");
      const plan = async (sql: string) => (await c.query(`EXPLAIN ${sql}`)).rows.map((r) => r["QUERY PLAN"]).join("\n");
      expect(await plan(`DELETE FROM stock_history WHERE store_order_id = 5`)).toContain("stock_history_store");
      expect(await plan(`SELECT id FROM store_orders WHERE shopper_hash IS NULL AND id > 5 ORDER BY id LIMIT 500`)).toContain("store_orders_no_shopper");
    } finally {
      await c.query("ROLLBACK");
      c.release();
    }
  });

  it("the pictures in 400 orders are kept, and read as two addresses, not as the lines of every order", async () => {
    const k = Date.now() % 1_000_000_000;
    const id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`b${k}@example.test`, `+9627${k}`])).rows[0].id);
    const pic = (n: number) => `${String(n).repeat(3)}${k}`.padEnd(24, "x");
    for (const n of [1, 2, 3])
      await pool.query(`INSERT INTO media (id, account_id, sha256, kind, mime, bytes, backend, created_at, unused_since) VALUES ($1, $2, $1, 'product', 'image/png', 1, 'disk', now() - interval '9 days', now() - interval '9 days')`, [pic(n), id]);
    /* a line with no picture, one with another site's, and an order with no lines are nothing to keep */
    const order = (n: number) => JSON.stringify(n % 50 === 0 ? [] : [{ id: 1, name: "Oud", qty: 1, price: 5, image: `https://x.test/media/${pic(1)}` }, { id: 2, name: "Musk", qty: 1, price: 5, ...(n % 2 ? { image: `/media/${pic(2)}` } : n % 3 ? { image: "https://x.test/a.png" } : {}) }]);
    for (let n = 1; n <= 400; n++)
      await pool.query(`INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, payment_method) VALUES ($1, $2, 'pending', $3, 10, 10, 'pickup', 'T', '0790000000', 'cash')`, [id, 1000 + n, order(n)]);
    const { sweepUnusedMedia } = await import("./media");
    let rows = 0;
    const counted = {
      connect: async () => {
        const c = await pool.connect();
        return {
          query: async (...a: Parameters<typeof c.query>) => {
            const r = (await c.query(...a)) as unknown as { rows: unknown[] };
            if (String(a[0]).includes("store_orders")) rows += r.rows.length;
            return r;
          },
          release: () => c.release(),
        };
      },
    };
    expect(await sweepUnusedMedia(counted as never, id)).toBe(1);
    expect((await pool.query(`SELECT id FROM media WHERE account_id = $1 ORDER BY id`, [id])).rows.map((r) => r.id)).toEqual([pic(1), pic(2)]);
    expect(rows).toBe(2);
  });
});
