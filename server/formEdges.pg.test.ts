/* The public store's own routes on a real Postgres, with what a form can hold at its edges: a NUL, half a character, an
   odd size name, a price at the limit. It writes rows, so it runs only with LOCAL_PG=1 and a DATABASE_URL given in the
   environment (never read from .env.local) of a database on this computer whose name ends in _test, made for it:
     LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_forms_test npx vitest run server/formEdges.pg.test.ts */
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => false, sendEmail: async () => {}, sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));
const now = vi.hoisted(() => ({ ip: "" }));
vi.mock("next/headers", async (real) => ({ ...(await real<object>()), headers: async () => new Headers({ "x-forwarded-for": now.ip }) }));

const url = process.env.DATABASE_URL ?? "";
const ok = (() => {
  try {
    const u = new URL(url);
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";
const HALF = "\ud83d";
const NUL = "\u0000";

describe.skipIf(!ok)("the store's forms on a local Postgres", () => {
  let pool: import("pg").Pool;
  let id = "";
  const slug = `forms-${Date.now() % 1_000_000_000}`;
  let n = 0;
  type Post = (req: NextRequest, ctx: { params: Promise<{ slug: string }> }) => Promise<Response>;
  const post = async (route: Post, what: string, body: unknown) => {
    now.ip = `10.3.0.${++n}`;
    const res = await route(new NextRequest(`http://${HOST}/api/public/store/${slug}/${what}`, { method: "POST", headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json", "x-forwarded-for": now.ip }, body: JSON.stringify(body) }), { params: Promise.resolve({ slug }) });
    return { status: res.status, body: await res.json() };
  };
  const place = async (lines: unknown[], customer: Record<string, unknown> = {}) =>
    post((await import("@/app/api/public/store/[slug]/orders/route")).POST as Post, "orders", {
      lines, customer: { name: "Sara Test", phone: `079${1_000_000 + ++n}`, email: `c${n}@example.test`, fulfil: "pickup", pay: "cash", ...customer }, lang: "en", attempt: crypto.randomUUID(),
    });
  const last = async () => (await pool.query(`SELECT id, items, total FROM store_orders WHERE account_id = $1 ORDER BY id DESC LIMIT 1`, [id])).rows[0] as { id: string; items: { name: string; size?: string }[]; total: string };
  const product = async (pid: number) => (JSON.parse((await pool.query(`SELECT value FROM store_data WHERE account_id = $1 AND key = 'seen-products'`, [id])).rows[0].value) as Record<string, unknown>[]).find((p) => p.id === pid) as Record<string, unknown>;

  beforeAll(async () => {
    pool = await (await import("./db")).db();
    id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, '+962790000001', 'none') RETURNING id`, [`${slug}@example.test`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    const products = [
      { id: 1, name: `Shirt${NUL}${HALF}`, price: 10, kind: "clothing", quantity: 14, sizes: [{ name: `4${NUL}2`, quantity: 5 }, { name: `abcdefghijk${HALF}`, quantity: 5 }, { name: "<44", quantity: 4 }] },
      { id: 2, name: "Land", price: 1_000_000, quantity: 3, kind: "standard" },
      { id: 3, name: "Car", price: 120_000, quantity: 9_999, kind: "standard" },
    ];
    const setup = { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, pays: { cash: true } };
    for (const [key, value] of [["seen-setup", setup], ["seen-products", products], ["seen-storefront", {}]] as const) await pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3)`, [id, key, JSON.stringify(value)]);
  }, 120_000);
  afterAll(async () => void (await pool?.end()));

  it("products whose name and sizes hold a NUL, half a character or < are ordered, and their stock moves exactly", async () => {
    for (const [size, kept, left] of [[`4${NUL}2`, "42", 3], [`abcdefghijk${HALF}`, "abcdefghijk", 3], ["44", "44", 2]] as const) {
      const r = await place([{ id: 1, qty: 2, size }]);
      expect(r).toMatchObject({ status: 200, body: { result: "ok" } });
      const o = await last();
      expect(o.items[0]).toMatchObject({ name: "Shirt", size: kept });
      const { setStoreOrderStatus } = await import("./storeOrders");
      const { productSizes } = await import("@/components/safeOrder");
      const stock = async () => productSizes(await product(1)).find((z) => z.name === kept)?.quantity;
      expect(await setStoreOrderStatus(id, o.id, "processing")).toMatchObject({ result: "ok" });
      expect(await stock()).toBe(left);
      expect(await setStoreOrderStatus(id, o.id, "cancelled")).toMatchObject({ result: "ok", notBack: [] });
      expect(await stock()).toBe(left + 2);
    }
  });

  it("a customer's own words with a NUL or half a character never fail the order", async () => {
    expect((await place([{ id: 3, qty: 1 }], { name: `Sara${NUL} ${HALF}`, note: `hi${HALF}${NUL}` })).status).toBe(200);
  });

  it("a price at the limit is sold, and more than one order can be is said, never a server error", async () => {
    expect((await place([{ id: 2, qty: 1 }])).body.result).toBe("ok");
    expect(Number((await last()).total)).toBe(1_000_000);
    expect(await place([{ id: 2, qty: 2 }])).toMatchObject({ status: 409, body: { result: "too-big" } });
    expect(await place([{ id: 3, qty: 9 }])).toMatchObject({ status: 409, body: { result: "too-big" } });
  });

  it("the cart, the contact form, the newsletter and back in stock answer clearly", async () => {
    const at = { cart: await import("@/app/api/public/store/[slug]/cart/route"), contact: await import("@/app/api/public/store/[slug]/contact/route"), newsletter: await import("@/app/api/public/store/[slug]/newsletter/route"), stock: await import("@/app/api/public/store/[slug]/back-in-stock/route"), coupon: await import("@/app/api/public/store/[slug]/coupon/route") };
    const cart = (lines: unknown[]) => post(at.cart.POST as Post, "cart", { key: crypto.randomUUID(), lines, email: `k${++n}@example.test`, name: `Sara${HALF}${NUL}`, lang: "en" });
    for (const lines of [[{ id: 1, qty: 1, size: `abcdefghijk${HALF}` }], [{ id: 3, qty: 9_999 }]]) expect((await cart(lines)).status).toBe(200);
    /* the one that can be ordered is kept, the one over an order's most is not */
    expect((await pool.query(`SELECT subtotal FROM store_carts WHERE account_id = $1`, [id])).rows.map((r) => Number(r.subtotal))).toEqual([10]);
    const others = [
      await post(at.contact.POST as Post, "contact", { name: `Sara${NUL}${HALF}`, email: `m${++n}@example.test`, message: `Hello there${NUL}${HALF} how are you`, lang: "en" }),
      await post(at.newsletter.POST as Post, "newsletter", { email: `a${HALF}${NUL}@example.test`, lang: "en" }),
      await post(at.stock.POST as Post, "back-in-stock", { email: `b${++n}@example.test`, product: 1, size: `4${NUL}2${HALF}`, lang: "en" }),
      await post(at.coupon.POST as Post, "coupon", { code: `A${NUL}${HALF}`, lines: [{ id: 3, qty: 1 }] }),
    ];
    for (const r of others) expect(r.status).toBeLessThan(500);
  });

  it("back in stock from an older page: a product, size or colour gone since is said, never a wrong email", async () => {
    const stock = (await import("@/app/api/public/store/[slug]/back-in-stock/route")).POST as Post;
    const ask = (more: object, email = `g${++n}@example.test`) => post(stock, "back-in-stock", { email, lang: "en", ...more });
    for (const more of [{ product: 1, size: "99" }, { product: 1, colour: "gone1" }, { product: 77 }]) expect(await ask(more)).toEqual({ status: 409, body: { result: "gone" } });
    expect(await ask({ product: 1, size: "44" })).toEqual({ status: 409, body: { result: "in-stock" } });
    expect(await ask({ product: 1, size: "44" }, "not an email")).toEqual({ status: 400, body: { result: "invalid" } });
  });
});
