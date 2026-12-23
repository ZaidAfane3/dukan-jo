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
  const place = (slug: string, attempt: string, fulfil: "delivery" | "pickup", previous?: string[], qty = 1) =>
    so.placeStoreOrder(slug, { lines: [{ id: 1, qty }], customer: { name: "Sara Test", phone: `079${1_000_000 + (++n % 8_999_999)}`, pay: "cash", fulfil, city: "Amman", address: "Street 5" }, lang: "en", attempt, ...(previous ? { previous } : {}) });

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

  it("an edited order sent after one whose answer was lost gets that order, never a second", async () => {
    const slug = await store(2);
    const [k1, k2] = [`lookup-key-${++n}-first1`, `lookup-key-${++n}-second`];
    await place(slug, k1, "pickup");
    const again = await place(slug, k2, "pickup", [k1], 3);
    expect(again.body).toMatchObject({ result: "ok", order: { items: [{ id: 1, qty: 1 }] } });
    expect(Number((await pool.query(`SELECT count(*) FROM store_orders o JOIN shops s USING (account_id) WHERE s.slug = $1`, [slug])).rows[0].count)).toBe(1);
  }, 30_000);
});
