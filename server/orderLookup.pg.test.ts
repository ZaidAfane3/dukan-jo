/* The order a checkout's key placed, as the customer's page gets it back after a reload or a lost answer, on a real
   Postgres: LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_lookup_test npx vitest run server/orderLookup.pg.test.ts */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => {}, sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("an order found again by its checkout's key", () => {
  let pool: import("pg").Pool;
  let so: typeof import("./storeOrders");
  let n = Date.now() % 1_000_000_000;
  /* his own courier, approved, with a fee or none */
  async function store(fee?: number): Promise<string> {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`l${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id), slug = `look-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    await pool.query(`INSERT INTO documents (account_id, kind, name, status) VALUES ($1, 'courier_proof', 'x', 'approved')`, [id]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "own", kind: 1, name: "Ali", phone: "0791234567", proofs: [], ...(fee === undefined ? {} : { fee }) }, pays: ["cash"] };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", [{ id: 1, name: "Oud", price: 10, quantity: 9, kind: "standard" }]], ["seen-storefront", {}]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return slug;
  }
  /* a delivery option of his own beside it */
  const OPTION = { id: "o1", name: { en: "Fast", ar: "سريع" }, price: 5, time: { en: "", ar: "" }, on: true };
  const place = (slug: string, attempt: string, fulfil: "delivery" | "pickup", previous?: string[], qty = 1, details: Record<string, unknown> = {}, more: Record<string, unknown> = {}) =>
    so.placeStoreOrder(slug, { ...more, lines: [{ id: 1, qty }], customer: { name: "Sara Test", phone: `079${1_000_000 + (++n % 8_999_999)}`, pay: "cash", fulfil, city: "Amman", address: "Street 5", ...details }, lang: "en", attempt, ...(previous ? { previous } : {}) });

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    so = await import("./storeOrders");
  }, 60_000);
  afterAll(async () => void (await new Promise((r) => setTimeout(r, 200)), await pool?.end()));

  it.each([[undefined, "delivery", true], [undefined, "pickup", false], [2, "delivery", false], [0, "delivery", false]] as const)("fee %s, %s: the fee is still the store's to confirm: %s", async (fee, fulfil, open) => {
    const slug = await store(fee);
    const key = `lookup-key-${++n}-abcdef`;
    const placed = await place(slug, key, fulfil);
    expect(placed.body).toMatchObject({ result: "ok", order: { feeOpen: open, delivery: fulfil === "delivery" ? fee ?? 0 : 0 } });
    expect((await so.findStoreAttempt(slug, key)).body).toMatchObject({ result: "ok", order: { feeOpen: open, pay: "cash" } });
  }, 30_000);

  it("details corrected after an answer that was lost are written on that order: one order, one bell, its discount counted once", async () => {
    const slug = await store(2);
    const { open } = await import("./crypto");
    const id = String((await pool.query(`SELECT account_id FROM shops WHERE slug = $1`, [slug])).rows[0].account_id);
    await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, 'seen-coupons', $2)`, [id, JSON.stringify([{ id: "c1", code: "OUD1", type: 0, value: 10, method: "code", active: true, limit: 1, used: 0, oneEach: true, start: "", end: "", name: "" }])]);
    const [k1, k2, k3, k4] = [1, 2, 3, 4].map((i) => `lookup-key-${++n}-send${i}`);
    const first = await place(slug, k1, "delivery", undefined, 1, { phone: "0791111111" }, { coupon: "OUD1" });
    expect(first.body).toMatchObject({ result: "ok", order: { coupon: "OUD1" } });
    const total = (first.body as { order: { total: number } }).order.total;
    const right = { address: "Street 7, gate 2", phone: "0792222222", city: "Irbid" };
    const again = await place(slug, k2, "delivery", [k1], 1, right, { coupon: "OUD1", expect: total });
    expect(again.body).toEqual(first.body);
    const order = async () => (await pool.query(`SELECT o.* FROM store_orders o WHERE account_id = $1`, [id])).rows;
    const [o, ...none] = await order();
    expect([none, open(o.address), open(o.city), open(o.customer_phone), o.attempt_key, o.status]).toEqual([[], "Street 7, gate 2", "Irbid", "+962792222222", k1, "pending"]);
    expect(JSON.parse((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-coupons'`, [id])).rows[0].value)[0].used).toBe(1);
    expect(Number((await pool.query(`SELECT count(*) FROM notifications WHERE account_id = $1 AND kind = 'orderPlaced'`, [id])).rows[0].count)).toBe(1);
    /* what can't be placed changes nothing of it, and he is told which field to fix */
    expect((await place(slug, k3, "delivery", [k1, k2], 1, { address: "" }, { coupon: "OUD1" })).body).toMatchObject({ result: "invalid", fields: ["address"] });
    expect(open((await order())[0].address)).toBe("Street 7, gate 2");
    /* confirmed: the merchant works on it as it is */
    await pool.query(`UPDATE store_orders SET status = 'processing' WHERE account_id = $1`, [id]);
    expect((await place(slug, k4, "delivery", [k1], 1, { address: "Street 9" }, { coupon: "OUD1" })).body).toMatchObject({ result: "ok", order: { number: o.number } });
    expect((await order()).map((x) => open(x.address))).toEqual(["Street 7, gate 2"]);
    expect(JSON.parse((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-coupons'`, [id])).rows[0].value)[0].used).toBe(1);
  }, 30_000);

  it("another speed after a lost answer: the order has it, at its price", async () => {
    const slug = await store(2);
    await pool.query(`UPDATE store_data d SET value = jsonb_set(d.value::jsonb, '{shipping,options}', $2::jsonb)::text FROM shops s WHERE s.account_id = d.account_id AND s.slug = $1 AND d.key = 'seen-setup'`, [slug, JSON.stringify([OPTION])]);
    const [k1, k2] = [`lookup-key-${++n}-first1`, `lookup-key-${++n}-second`];
    expect((await place(slug, k1, "delivery")).body).toMatchObject({ order: { delivery: 2, total: 12 } });
    expect((await place(slug, k2, "delivery", [k1], 1, { speed: OPTION.id }, { expect: 15 })).body).toMatchObject({ result: "ok", order: { delivery: 5, total: 15, speed: OPTION.id } });
  }, 30_000);

  it("an edited order sent after one whose answer was lost gets that order, never a second", async () => {
    const slug = await store(2);
    const [k1, k2] = [`lookup-key-${++n}-first1`, `lookup-key-${++n}-second`];
    await place(slug, k1, "pickup");
    const again = await place(slug, k2, "pickup", [k1], 3);
    expect(again.body).toMatchObject({ result: "ok", order: { items: [{ id: 1, qty: 1 }] } });
    expect(Number((await pool.query(`SELECT count(*) FROM store_orders o JOIN shops s USING (account_id) WHERE s.slug = $1`, [slug])).rows[0].count)).toBe(1);
  }, 30_000);
});
