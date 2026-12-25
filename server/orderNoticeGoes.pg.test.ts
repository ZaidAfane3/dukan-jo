/* The confirm box's line about the customer's email follows the sending's own rule, and a page of orders brings when each
   got its status, on a real Postgres:
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_goes_test npx vitest run server/orderNoticeGoes.pg.test.ts */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const sent: string[] = [];
vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async (m: { subject: string }) => void sent.push(m.subject), sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("whether a move emails the customer", () => {
  let pool: import("pg").Pool;
  let so: typeof import("./storeOrders");
  let no: typeof import("./orderNotices");
  let id = "";
  const slug = `goes-${Date.now() % 1_000_000_000}`;
  const place = async (product: number, customer: object) => {
    const r = await so.placeStoreOrder(slug, { lines: [{ id: product, qty: 1 }], customer: { name: "Sara Test", phone: "0791112223", pay: "cash", email: "sara@example.com", city: "Amman", address: "Street 1", ...customer }, lang: "en" });
    expect(r.body).toMatchObject({ result: "ok" });
    const n = (r.body as { order: { number: number } }).order.number;
    return String((await pool.query(`SELECT id FROM store_orders WHERE account_id = $1 AND number = $2`, [id, n])).rows[0].id);
  };
  const diwan = (v: object) => pool.query(`INSERT INTO platform_settings (key, value) VALUES ('order_notices', $1) ON CONFLICT (key) DO UPDATE SET value = $1`, [JSON.stringify({ received: true, confirmed: true, shipping: true, delivered: true, refund: true, perDay: 100, ...v })]);

  beforeAll(async () => {
    pool = (await (await import("./db")).db()) as import("pg").Pool;
    so = await import("./storeOrders");
    no = await import("./orderNotices");
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, '+962790000001', 'none') RETURNING id`, [`${slug}@example.test`]);
    id = String(rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen", city: "Amman", address: "Street 1" }, pays: ["cash"] };
    const products = [{ id: 1, name: "Code", price: 10, quantity: 99, kind: "service", shipping: false }, { id: 2, name: "Oud", price: 10, quantity: 99, kind: "standard" }];
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-storefront", {}]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
  }, 60_000);
  afterAll(async () => {
    await pool?.query(`DELETE FROM platform_settings WHERE key = 'order_notices'`);
    await new Promise((r) => setTimeout(r, 200));
    await pool?.end();
  });

  it("by the step, the way it goes and whose order it is", async () => {
    const [home, pickup, code] = [await place(2, { fulfil: "delivery" }), await place(2, { fulfil: "pickup" }), await place(1, { fulfil: "delivery" })];
    expect(await no.orderNoticeGoes(id, home, "shipping")).toBe(true);
    for (const o of [pickup, code]) {
      expect(await no.orderNoticeGoes(id, o, "shipping")).toBe(false);
      expect(await no.orderNoticeGoes(id, o, "processing")).toBe(true);
    }
    for (const s of ["cancelled", "pending", "", "constructor"]) expect(await no.orderNoticeGoes(id, home, s)).toBe(false);
    /* starts off until he turns it on */
    expect(await no.orderNoticeGoes(id, home, "refunded")).toBe(false);
    expect(await no.orderNoticeGoes("0", home, "processing")).toBe(false);
    expect(await no.orderNoticeGoes(id, "x", "processing")).toBe(false);
  }, 30_000);

  it("by the merchant's switch, Diwan's switch and a suspended store", async () => {
    const o = await place(2, { fulfil: "delivery" });
    await no.saveOrderNotice(id, { step: "confirmed", on: false });
    expect(await no.orderNoticeGoes(id, o, "processing")).toBe(false);
    await no.saveOrderNotice(id, { step: "confirmed", on: true });
    expect(await no.orderNoticeGoes(id, o, "processing")).toBe(true);
    await diwan({ confirmed: false });
    expect(await no.orderNoticeGoes(id, o, "processing")).toBe(false);
    expect(await no.orderNoticeGoes(id, o, "shipping")).toBe(true);
    await diwan({});
    expect(await no.orderNoticeGoes(id, o, "processing")).toBe(true);
    await pool.query(`UPDATE shops SET status = 'suspended' WHERE account_id = $1`, [id]);
    expect(await no.orderNoticeGoes(id, o, "processing")).toBe(false);
    await pool.query(`UPDATE shops SET status = 'active' WHERE account_id = $1`, [id]);
  }, 30_000);

  it("no longer once that step went; asking sends and counts nothing", async () => {
    const o = await place(2, { fulfil: "delivery" });
    await new Promise((r) => setTimeout(r, 300));
    sent.length = 0;
    for (let i = 0; i < 5; i++) expect(await no.orderNoticeGoes(id, o, "processing")).toBe(true);
    expect(sent).toEqual([]);
    expect(await so.setStoreOrderStatus(id, o, "processing", "pending")).toMatchObject({ result: "ok" });
    await vi.waitFor(() => expect(sent.length).toBeGreaterThan(0));
    await so.setStoreOrderStatus(id, o, "pending", "processing");
    expect(await no.orderNoticeGoes(id, o, "processing")).toBe(false);
    expect(await no.orderNoticeGoes(id, o, "shipping")).toBe(true);
  }, 30_000);

  it("a page of orders says when each got its status, not when it was placed", async () => {
    const o = await place(2, { fulfil: "delivery" });
    await pool.query(`UPDATE store_orders SET created_at = now() - interval '6 hours' WHERE id = $1`, [o]);
    await pool.query(`UPDATE order_status_history SET changed_at = now() - interval '6 hours' WHERE store_order_id = $1`, [o]);
    await so.setStoreOrderStatus(id, o, "processing", "pending");
    const lists = [(await so.listStoreOrders(id)).orders, (await so.findStoreOrders(id, "", "processing")).orders, (await so.findStoreOrders(id, "Sara", null)).orders];
    for (const l of lists) {
      const x = l.find((r) => r.serverId === o);
      expect(Date.now() - (x?.created ?? 0)).toBeGreaterThan(5 * 3_600_000);
      expect(Date.now() - (x?.statusAt ?? 0)).toBeLessThan(60_000);
    }
    /* older than the history: no time, never a wrong one */
    await pool.query(`DELETE FROM order_status_history WHERE store_order_id = $1`, [o]);
    expect((await so.listStoreOrders(id)).orders.find((r) => r.serverId === o)?.statusAt).toBeUndefined();
  }, 30_000);
});
