/* An order with nothing to deliver, placed by a customer who had picked pickup, and the server's time in a "changed"
   answer, on a real Postgres:
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_nothing_test npx vitest run server/nothingToDeliver.pg.test.ts */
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

describe.skipIf(!ok)("an order with nothing to deliver", () => {
  let pool: import("pg").Pool;
  let so: typeof import("./storeOrders");
  let id = "";
  const slug = `nothing-${Date.now() % 1_000_000_000}`;
  const place = (product: number, customer: object, more: object = {}) =>
    so.placeStoreOrder(slug, { lines: [{ id: product, qty: 1 }], customer: { name: "Sara Test", phone: "0791112223", pay: "cash", ...customer }, lang: "en", ...more });

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    so = await import("./storeOrders");
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, '+962790000001', 'none') RETURNING id`, [`${slug}@example.test`]);
    id = String(rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen", city: "Amman", address: "Street 1" }, pays: ["cash"] };
    const products = [{ id: 1, name: "Code", price: 10, quantity: 9, kind: "service", shipping: false }, { id: 2, name: "Oud", price: 10, quantity: 9, kind: "standard" }];
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-storefront", {}]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
  }, 60_000);
  afterAll(async () => void (await new Promise((r) => setTimeout(r, 200)), await pool?.end()));

  it("is kept and told as nothing to deliver, never a pickup; a real pickup stays one", async () => {
    for (const [product, fulfil, kept, way, told] of [[1, "pickup", "delivery", "none", "none"], [1, "delivery", "delivery", "none", "none"], [2, "pickup", "pickup", "pickup", "pickup"]] as const) {
      const r = await place(product, { fulfil });
      expect(r.body).toMatchObject({ result: "ok", order: { fulfil: kept, delivery: 0 } });
      const number = (r.body as { order: { number: number } }).order.number;
      expect((await pool.query(`SELECT fulfil, ship_by FROM store_orders WHERE account_id = $1 AND number = $2`, [id, number])).rows[0]).toEqual({ fulfil: kept, ship_by: way });
      const bell = (await pool.query(`SELECT * FROM notifications WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [id])).rows[0];
      expect(JSON.stringify(bell)).toContain(`"fulfil":"${told}"`);
    }
  }, 30_000);
  it("its phone or email is asked for as before, whichever way was picked", async () => {
    for (const fulfil of ["pickup", "delivery"]) {
      expect((await place(1, { fulfil, phone: "", email: "sara@example.com" })).body).toMatchObject({ result: "ok" });
      expect((await place(1, { fulfil, phone: "", email: "" })).body).toMatchObject({ result: "invalid", fields: ["phone"] });
      expect((await place(1, { fulfil, phone: "", email: "", contact: "email" })).body).toMatchObject({ result: "invalid", fields: ["email"] });
    }
  });
  it("a changed answer brings the server's Jordan time", async () => {
    const { jordanWall } = await import("@/components/jordanTime");
    const r = await place(1, { fulfil: "delivery" }, { expect: 7 });
    expect(r.body).toMatchObject({ result: "changed" });
    expect(Math.abs((r.body as unknown as { clock: number }).clock - jordanWall())).toBeLessThan(5_000);
  });
});
