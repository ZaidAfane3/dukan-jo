/* Limits that used to cut or refuse without a word, on a real Postgres: many automatic discounts, a store of more than
   2,000 products, orders archived in batches, and an open return older than the newest page. It writes rows, so it runs
   only with LOCAL_PG=1 and a DATABASE_URL given in the environment (never read from .env.local) of a database on this
   computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_limits_test npx vitest run server/listLimits.pg.test.ts */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { priceDiscounts, sentDiscounts } from "@/components/discounts";
import { ARCHIVE_BATCH, archiveInBatches } from "@/components/orderArchive";
import type { PublicStoreOpen } from "@/components/publicStore";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => undefined, sendEmailSoon: () => undefined, sendEmailBatch: async () => 200 }));

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe.skipIf(!ok)("list limits on a local Postgres", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  const store = async (data: Record<string, unknown>) => {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`l${k}@example.test`, `+9628${k}`]);
    const id = String(rows[0].id), slug = `lim-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    const all = { "seen-setup": { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } }, "seen-storefront": {}, ...data };
    for (const [key, value] of Object.entries(all)) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, slug };
  };
  const goods = (many: number) => ids(many).map((id) => ({ id, name: `P${id}`, price: 1, quantity: 50, kind: "standard" }));
  const shown = async (slug: string) => (await (await import("./publicStore")).publicStore(slug)) as PublicStoreOpen;

  beforeAll(async () => {
    pool = await (await import("./db")).db();
  }, 60_000);

  it.each([99, 100, 101, 250])("%i automatic discounts: the cart's total is the one the order is taken at", async (many) => {
    /* the last discount in the list is on the product bought */
    const s = await store({ "seen-products": goods(3), "seen-coupons": ids(many).map((i) => ({ id: `a${i}`, type: 0, name: `Auto ${i}`, code: "", kind: "fixed", value: 0.1, minOrder: 0, start: "", end: "", limit: 0, validDays: 0, used: 0, active: true, method: "auto", dtype: "prod", applies: "prods", picks: [i === many ? 1 : 900 + i] })) });
    const lines = [{ id: 1, qty: 10 }];
    const cart = priceDiscounts({ list: sentDiscounts(JSON.parse(JSON.stringify((await shown(s.slug)).discounts))), lines: [{ id: 1, qty: 10, price: 1 }], delivery: false, fee: null, customer: null });
    expect(cart.applied.map((x) => x.id)).toEqual([`a${many}`]);
    const r = await (await import("./storeOrders")).placeStoreOrder(s.slug, { lines, expect: 10 - cart.discount, customer: { name: "Sara Test", phone: "0791234567", email: "c@example.test", fulfil: "pickup", pay: "cash" }, lang: "en" });
    expect(r.status).toBe(200);
  }, 30_000);

  it("a store of 2,001 products sends every one", async () => {
    const s = await store({ "seen-products": goods(2_001) });
    const got = (await shown(s.slug)).products;
    expect(got).toHaveLength(2_001);
    expect(got[2_000]).toMatchObject({ id: 2_001 });
  }, 30_000);

  it("1,001 orders go to the archive in batches; an order moved off Delivered meanwhile stays and comes back as it is, the others move", async () => {
    const { archiveStoreOrders } = await import("./storeOrders");
    const s = await store({ "seen-products": goods(1) });
    const { rows } = await pool.query(
      `INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, payment_method, delivered_at)
       SELECT $1, g, 'delivered', '[]', 1, 1, 'pickup', 'T', '0791234567', 'cash', now() FROM generate_series(1, 1001) g RETURNING id`,
      [s.id],
    );
    const all = rows.map((r) => String(r.id));
    expect(await archiveStoreOrders(s.id, all.slice(0, ARCHIVE_BATCH + 1), true)).toEqual({ result: "invalid" });
    await pool.query(`UPDATE store_orders SET status = 'processing' WHERE id = $1`, [all[700]]);
    const stayed: { serverId: string; number: number; status: string }[] = [];
    const send = async (part: string[]) => {
      const r = await archiveStoreOrders(s.id, part, true);
      if (r.result === "ok") stayed.push(...(r.stayed as unknown as typeof stayed));
      return r.result === "ok";
    };
    expect(await archiveInBatches(all, send)).toEqual([]);
    expect(stayed).toHaveLength(1);
    expect(stayed[0]).toMatchObject({ serverId: all[700], status: "processing" });
    const kept = await pool.query(`SELECT id FROM store_orders WHERE account_id = $1 AND archived_at IS NULL`, [s.id]);
    expect(kept.rows.map((r) => String(r.id))).toEqual([all[700]]);
    /* put back meanwhile elsewhere: said the same way, and nothing else of the store moves */
    expect(await archiveStoreOrders(s.id, [all[700]], false)).toMatchObject({ result: "ok", moved: 0, stayed: [{ serverId: all[700] }] });
    /* another store's order refuses them all */
    const other = await store({ "seen-products": goods(1) });
    expect(await archiveStoreOrders(other.id, all.slice(0, 2), true)).toEqual({ result: "invalid" });
  }, 60_000);

  it("301 returns with the oldest still open: it comes first, and the pages reach every one once", async () => {
    const { returnsOf, RETURNS_LISTED } = await import("./returns");
    const s = await store({ "seen-products": goods(1) });
    const { rows } = await pool.query(
      `WITH o AS (INSERT INTO store_orders (account_id, number, status, items, subtotal, total, fulfil, customer_name, customer_phone, payment_method, delivered_at)
         SELECT $1, g, 'delivered', '[{"id":1,"name":"P1","qty":1,"price":1}]', 1, 1, 'pickup', 'T', '0791234567', 'cash', now() FROM generate_series(1, 301) g RETURNING id, number)
       INSERT INTO order_returns (account_id, order_no, store_order_id, source, opened_by, status, lines, reason)
       SELECT $1, number, id, 'store', 'customer', CASE WHEN number = 1 THEN 'requested' ELSE 'refused' END, '[{"i":0,"q":1}]', 'damaged' FROM o ORDER BY number RETURNING id, order_no`,
      [s.id],
    );
    const oldest = String(rows.find((r) => r.order_no === 1).id);
    const one = await returnsOf(s.id);
    expect(one).toMatchObject({ total: 301 });
    expect(one.list).toHaveLength(RETURNS_LISTED);
    expect(String(one.list[0].id)).toBe(oldest);
    const two = await returnsOf(s.id, undefined, undefined, undefined, one.next ?? "");
    expect(two.next).toBeNull();
    expect(new Set([...one.list, ...two.list].map((r) => r.id)).size).toBe(301);
    /* answered between the two pages: every other one still comes, and none is lost */
    await pool.query(`UPDATE order_returns SET status = 'refused' WHERE id = $1`, [oldest]);
    const late = await returnsOf(s.id, undefined, undefined, undefined, one.next ?? "");
    expect(new Set([...one.list, ...late.list].map((r) => r.id)).size).toBe(301);
    /* small pages, and a mark that is no page's */
    const seen: string[] = [];
    for (let next: string | null | undefined; next !== null; ) {
      const p = await returnsOf(s.id, 50, undefined, undefined, next);
      seen.push(...p.list.map((r) => String(r.id)));
      next = p.next;
    }
    expect([seen.length, new Set(seen).size]).toEqual([301, 301]);
    expect((await returnsOf(s.id, 5, undefined, undefined, "1; DROP")).list).toHaveLength(5);
    expect(await returnsOf(s.id, undefined, undefined, "received")).toEqual({ list: [], total: 0, next: null });
  }, 60_000);
});
