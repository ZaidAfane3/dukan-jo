/* "Buy it now" and the carts kept on the server, on a real Postgres: it ends a cart by email or mobile only when all of it
   is in the order (server/storeCarts.ts cartsRecovered). It writes rows, so it runs only with LOCAL_PG=1 and a
   DATABASE_URL given in the environment (never read from .env.local) of a database on this computer whose name ends in
   _test, made for it. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { cartInOrder } from "./storeCarts";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => {}, sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

describe("a kept cart inside an order", () => {
  const red = { id: "c1", ar: "أحمر", en: "Red" };
  it("every product, size and colour, at least as many", () => {
    const cartIn = (cart: unknown, order: Parameters<typeof cartInOrder>[1]) => cartInOrder(cart, order, []);
    const order = [{ id: 1, qty: 2, size: "M", colour: red }, { id: 2, qty: 1 }];
    expect(cartIn([{ id: 1, qty: 1, size: "M", colour: red }], order)).toBe(true);
    expect(cartIn([{ id: 1, qty: 2, size: "M", colour: red }, { id: 2, qty: 1 }], order)).toBe(true);
    for (const not of [[{ id: 1, qty: 3, size: "M", colour: red }], [{ id: 1, qty: 1, size: "L", colour: red }], [{ id: 1, qty: 1, size: "M" }], [{ id: 2, qty: 1 }, { id: 3, qty: 1 }], [{ id: 2, qty: 1 }, { id: 2, qty: 1 }], [], null]) expect(cartIn(not, order)).toBe(false);
  });
});

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();

describe.skipIf(!ok)("Buy it now and the kept carts", () => {
  let pool: import("pg").Pool;
  let n = Date.now() % 1_000_000_000;
  beforeAll(async () => void (pool = await (await import("./db")).db()), 120_000);
  afterAll(async () => void (await pool?.end()));

  async function store() {
    const k = ++n;
    const { rows } = await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`b${k}@example.test`, `+9627${k}`]);
    const id = String(rows[0].id);
    const slug = `buynow-${k}`;
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "seen" }, pays: ["cash"] };
    const products = [1, 2].map((i) => ({ id: i, name: `P${i}`, price: 10, quantity: 50, kind: "standard" }));
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-storefront", {}]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
    return { id, slug, phone: `079${1_000_000 + (++n * 7919) % 8_999_999}` };
  }
  type Shop = Awaited<ReturnType<typeof store>>;
  type Line = { id: number; qty: number; size?: string; colour?: string };
  const saveCart = async (s: Shop, key: string, lines: Line[]) => (await import("./storeCarts")).saveStoreCart(s.slug, { key, lines, phone: s.phone, name: "Sara", lang: "en" });
  const keep = async (s: Shop, lines: Line[]) => {
    const key = `cartkey${++n}`.padEnd(24, "x");
    const r = await saveCart(s, key, lines);
    expect(r.status, JSON.stringify(r)).toBe(200);
    return key;
  };
  const sell = (s: Shop, product: object) => pool.query(`UPDATE store_data SET value = $2 WHERE account_id = $1 AND key = 'seen-products'`, [s.id, JSON.stringify([{ id: 1, name: "P1", price: 10, quantity: 50, kind: "standard", ...product }])]);
  const buy = async (s: Shop, lines: Line[], more: Record<string, unknown> = {}) => {
    const r = await (await import("./storeOrders")).placeStoreOrder(s.slug, { lines, customer: { name: "Sara Test", phone: s.phone, pay: "cash", fulfil: "pickup" }, lang: "en", ...more });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  };
  const open = async (s: Shop) => Number((await pool.query(`SELECT count(*) AS n FROM store_carts WHERE account_id = $1 AND recovered_at IS NULL`, [s.id])).rows[0].n);

  it("a cart of other products, or of more, stays open; one it holds all of ends", async () => {
    const s = await store();
    await keep(s, [{ id: 1, qty: 1 }, { id: 2, qty: 1 }]);
    await buy(s, [{ id: 2, qty: 1 }], { quick: true });
    expect(await open(s)).toBe(1);
    await buy(s, [{ id: 1, qty: 1 }, { id: 2, qty: 3 }], { quick: true });
    expect(await open(s)).toBe(0);
  });
  const sized = (name: string, was?: string[]) => ({ kind: "clothing", sizes: [{ name, quantity: 50, ...(was ? { was } : {}) }, { name: "L", quantity: 50 }] });
  const red = { colours: [{ id: "c1", ar: "أحمر", en: "Red", hex: "#ff0000", quantity: 50 }] };
  it.each([
    ["renamed", sized("M"), sized("Medium", ["M"]), { size: "M" }, { size: "Medium" }],
    ["renamed, bought on a page that has the old name", sized("M"), sized("Medium", ["M"]), { size: "M" }, { size: "M" }],
    ["sizes removed", sized("M"), {}, { size: "M" }, {}],
    ["colours removed", red, {}, { colour: "c1" }, {}],
  ])("a cart kept before its size or colour changed ends too (%s), and its basket is not kept again", async (_, before, after, kept, bought) => {
    const s = await store();
    await sell(s, before);
    const key = await keep(s, [{ id: 1, qty: 1, ...kept }]);
    await sell(s, after);
    await buy(s, [{ id: 1, qty: 1, ...bought }], { quick: true });
    expect(await open(s)).toBe(0);
    expect(await saveCart(s, key, [{ id: 1, qty: 1, ...bought }])).toMatchObject({ status: 409, body: { result: "ended", bought: true } });
  });
  it("another size of it leaves the cart open", async () => {
    const s = await store();
    await sell(s, sized("M"));
    await keep(s, [{ id: 1, qty: 1, size: "M" }]);
    await sell(s, sized("Medium", ["M"]));
    await buy(s, [{ id: 1, qty: 1, size: "L" }], { quick: true });
    expect(await open(s)).toBe(1);
  });
  it("an ordinary order, and a page that says nothing or something else, end it as before", async () => {
    for (const more of [{}, { quick: false }, { quick: "true" }]) {
      const s = await store();
      await keep(s, [{ id: 1, qty: 1 }]);
      await buy(s, [{ id: 2, qty: 1 }], more);
      expect(await open(s)).toBe(0);
    }
  });
});
