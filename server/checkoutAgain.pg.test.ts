/* A checkout sent again with corrected details after its answer was lost, through the real order route on a real Postgres:
   LOCAL_PG=1 DATABASE_URL=postgres://.../bastah_again_test npx vitest run server/checkoutAgain.pg.test.ts */
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mails: { to: string; text: string }[] = [];
vi.mock("./email", async (real) => ({ ...(await real<typeof import("./email")>()), emailOn: () => true, sendEmail: async (m: { to: string; receipt?: unknown }) => void mails.push({ to: m.to, text: JSON.stringify(m.receipt ?? "") }), sendEmailSoon: () => {}, sendEmailBatch: async () => 200 }));

const ok = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return process.env.LOCAL_PG === "1" && ["127.0.0.1", "localhost"].includes(u.hostname) && u.pathname.endsWith("_test");
  } catch {
    return false;
  }
})();
const HOST = "localhost:3999";

describe.skipIf(!ok)("a checkout sent again after a lost answer", () => {
  let pool: import("pg").Pool;
  let slug = "", id = "", key = "", first: Record<string, unknown>;
  let n = Date.now() % 1_000_000_000;
  const FAST = { id: "o1", name: { en: "Fast", ar: "سريع" }, price: 5, time: { en: "", ar: "" }, on: true };
  const save = (k: string, v: unknown) => pool.query(`INSERT INTO store_data (account_id, key, value) VALUES ($1, $2, $3) ON CONFLICT (account_id, key) DO UPDATE SET value = $3`, [id, k, JSON.stringify(v)]);
  /* his own courier, approved, with a fee (or none), and a faster option */
  async function store(fee?: number) {
    const k = ++n;
    slug = `again-${k}`;
    id = String((await pool.query(`INSERT INTO accounts (name, email, phone, password_hash) VALUES ('T', $1, $2, 'none') RETURNING id`, [`g${k}@example.test`, `+9627${k}`])).rows[0].id);
    await pool.query(`INSERT INTO shops (account_id, name, slug, setup_done, published, plan) VALUES ($1, $2, $2, 9, true, 'pro') ON CONFLICT (account_id) DO UPDATE SET name = $2, slug = $2, published = true, plan = 'pro'`, [id, slug]);
    await pool.query(`INSERT INTO documents (account_id, kind, name, status) VALUES ($1, 'courier_proof', 'x', 'approved')`, [id]);
    await save("seen-setup", { name: slug, slug, pickup: true, pickupAddress: { city: "Amman", address: "Street 1" }, shipping: { mode: "own", kind: 1, name: "Ali", phone: "0791234567", proofs: [], options: [FAST], ...(fee === undefined ? {} : { fee }) }, pays: ["cash"] });
    await save("seen-products", [{ id: 1, name: "Oud", price: 10, quantity: 9, kind: "standard" }]);
    await save("seen-storefront", {});
  }
  const post = async (body: object) => {
    const { POST } = await import("@/app/api/public/store/[slug]/orders/route");
    const r = await POST(new NextRequest(`http://${HOST}/x`, { method: "POST", headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json", "x-forwarded-for": `2001:db8:${(++n % 65_000).toString(16)}:7::1` }, body: JSON.stringify(body) }), { params: Promise.resolve({ slug }) });
    return { status: r.status, body: (await r.json()) as { result: string; total?: number; terms?: { notFor?: string[] }; order?: Record<string, unknown> } };
  };
  const newKey = () => `checkout-key-${++n}-abcdef`;
  const send = (details: object, more: object = {}) => post({ lines: [{ id: 1, qty: 1 }], customer: { ...first, ...details }, lang: "en", attempt: newKey(), ...more });
  /* the send whose answer never came back, then the corrected one */
  const lost = async (more: object = {}) => expect(await send({}, { attempt: key, ...more })).toMatchObject({ status: 200, body: { order: { number: 1001 } } });
  const again = (details: object, more: object = {}) => send(details, { previous: [key], ...more });
  const order = async () => {
    const { rows } = await pool.query(`SELECT * FROM store_orders WHERE account_id = $1`, [id]);
    expect(rows).toHaveLength(1);
    const { open } = await import("./crypto");
    return { ...rows[0], address: open(rows[0].address), phone: open(rows[0].customer_phone), email: open(rows[0].customer_email), total: Number(rows[0].total) };
  };
  const settled = () => new Promise((r) => setTimeout(r, 300));

  beforeAll(async () => void (pool = (await (await import("./db")).db()) as import("pg").Pool), 60_000);
  beforeEach(() => {
    mails.length = 0;
    key = newKey();
    /* (each test's own person: one inbox gets a few of these emails a day, one mobile a few orders an hour) */
    first = { name: "Sara Test", phone: `079${String(1_000_000 + (++n % 8_999_999))}`, email: `sara${n}@gmial.test`, pay: "cash", fulfil: "delivery", city: "Amman", address: "Street 5" };
  });
  afterAll(async () => void (await settled(), await pool?.end()));

  it("the order takes them; its email goes to the right address and the bell says the new total", async () => {
    await store(2);
    await lost({ expect: 12 });
    await vi.waitFor(() => expect(mails).toHaveLength(1));
    const right = { address: "Street 7", phone: "0792222222", email: `right${n}@gmail.test`, name: "Sara Ali", speed: FAST.id };
    const r = await again(right, { expect: 15 });
    expect(r).toMatchObject({ status: 200, body: { result: "ok", order: { number: 1001, delivery: 5, total: 15 } } });
    expect(r.body.order).not.toHaveProperty("contact");
    expect(await order()).toMatchObject({ address: "Street 7", phone: "+962792222222", email: right.email, total: 15 });
    await vi.waitFor(() => expect(mails.map((m) => m.to)).toEqual([first.email, right.email]));
    const bell = (await pool.query(`SELECT params FROM notifications WHERE account_id = $1 AND kind = 'orderPlaced'`, [id])).rows;
    const { open } = await import("./crypto");
    expect(bell.map((b) => [b.params.total, open(b.params.name)])).toEqual([["15.000", "Sara Ali"]]);
    /* the same details again say nothing new: no third email */
    expect((await again(right, { expect: 15 })).status).toBe(200);
    await settled();
    expect(mails).toHaveLength(2);
  }, 30_000);

  /* the product as he had it on his page, as it was when the first send got in, and as it is at the second */
  const SHIRT = { id: 1, name: "Shirt", price: 10, quantity: 9, kind: "clothing" };
  const sized = (name: string, was?: string[]) => ({ ...SHIRT, sizes: [{ name, quantity: 9, ...(was ? { was } : {}) }] });
  const coloured = { ...SHIRT, kind: "standard", colours: [{ id: "c1", ar: "أحمر", en: "Red", hex: "#ff0000", quantity: 9 }] };
  const plain = { ...SHIRT, kind: "standard" };
  const [M, RED] = [{ size: "M" }, { colour: "c1" }];
  it.each([
    ["renamed before the first send", sized("Medium", ["M"]), sized("Medium", ["M"]), M, M],
    ["renamed after it, the page refreshed", sized("M"), sized("Medium", ["M"]), M, { size: "Medium" }],
    ["only its capitals", sized("M"), sized("M"), { size: "m" }, { size: "m" }],
    ["sizes removed before the first send", plain, plain, M, M],
    ["sizes removed after it", sized("M"), plain, M, {}],
    ["colours removed before the first send", plain, plain, RED, RED],
    ["colours removed after it", coloured, plain, RED, RED],
  ])("a size or colour changed meanwhile still takes them (%s)", async (_, before, after, first, then) => {
    for (const quick of [false, true]) {
      await store(2);
      key = newKey();
      await save("seen-products", [before]);
      await lost({ lines: [{ id: 1, qty: 1, ...first }], expect: 12, ...(quick ? { quick } : {}) });
      await save("seen-products", [after]);
      const right = { address: "Street 7", speed: FAST.id };
      expect(await again(right, { lines: [{ id: 1, qty: 1, ...then }], expect: 15, ...(quick ? { quick } : {}) })).toMatchObject({ status: 200, body: { result: "ok", order: { number: 1001, total: 15 } } });
      expect(await order()).toMatchObject({ address: "Street 7", total: 15 });
    }
  }, 30_000);

  it("another size of it is still another order's lines: the one that got in stays as it was", async () => {
    await store(2);
    await save("seen-products", [{ ...SHIRT, sizes: [{ name: "Medium", quantity: 9, was: ["M"] }, { name: "L", quantity: 9 }] }]);
    await lost({ lines: [{ id: 1, qty: 1, size: "M" }] });
    expect(await again({ address: "Street 7" }, { lines: [{ id: 1, qty: 1, size: "L" }] })).toMatchObject({ status: 200, body: { order: { number: 1001, total: 12 } } });
    expect((await order()).address).toBe("Street 5");
  }, 30_000);

  it("the store changed its link meanwhile: the order that got in is still answered on the old one", async () => {
    await store(2);
    await lost();
    const old = slug;
    await pool.query(`UPDATE shops SET slug = $2 WHERE account_id = $1`, [id, `${slug}-new`]);
    await pool.query(`INSERT INTO slug_holds (slug, account_id, until) VALUES ($1, $2, now() + interval '10 days')`, [old, id]);
    expect(await again({})).toMatchObject({ status: 200, body: { result: "ok", order: { number: 1001 } } });
    /* nothing was ever placed with this key */
    expect(await send({})).toMatchObject({ status: 404, body: { result: "none" } });
    expect((await order()).number).toBe(1001);
  }, 30_000);

  it("a total that moved meanwhile is said, and the next press takes them", async () => {
    await store(2);
    await lost({ expect: 12 });
    await save("seen-products", [{ id: 1, name: "Oud", price: 9, quantity: 9, kind: "standard" }]);
    const right = { address: "Street 7", phone: "0793333333" };
    expect(await again(right, { expect: 12 })).toMatchObject({ status: 409, body: { result: "changed", total: 11 } });
    expect(await order()).toMatchObject({ address: "Street 5", total: 12 });
    expect(await again(right, { expect: 11 })).toMatchObject({ status: 200, body: { order: { number: 1001, total: 11 } } });
    expect(await order()).toMatchObject({ address: "Street 7", phone: "+962793333333", total: 11 });
  }, 30_000);

  it("one that can't be taken: the order as it is, with who it reaches (what he didn't type partly hidden)", async () => {
    await store(2);
    await lost();
    const kept = { result: "ok", order: { number: 1001, total: 12, contact: { phone: `+962 7• ••• •${String(first.phone).slice(-3)}`, email: first.email } } };
    /* sold out since: he can't have it by pressing again, his order stays */
    await save("seen-products", [{ id: 1, name: "Oud", price: 10, quantity: 0, kind: "standard" }]);
    expect(await again({ phone: "0794444444" })).toMatchObject({ status: 200, body: kept });
    await save("seen-products", [{ id: 1, name: "Oud", price: 10, quantity: 9, kind: "standard" }]);
    /* the store closed since */
    await pool.query(`UPDATE shops SET published = false WHERE account_id = $1`, [id]);
    expect(await again({ phone: "0794444444" })).toMatchObject({ status: 200, body: kept });
    await pool.query(`UPDATE shops SET published = true WHERE account_id = $1`, [id]);
    /* the merchant works on it already, whoever holds the key */
    await pool.query(`UPDATE store_orders SET status = 'processing' WHERE account_id = $1`, [id]);
    expect(await again({ phone: "0794444444" })).toMatchObject({ status: 200, body: kept });
    expect((await again({ phone: first.phone, email: "other@example.test" })).body.order?.contact).toEqual({ phone: first.phone, email: expect.stringMatching(/^sa\*\*\*@gmial\.test$/) });
    expect(await order()).toMatchObject({ address: "Street 5", email: first.email });
    /* a reloaded page asks with what it holds now */
    expect((await post({ lookup: key, customer: { phone: "0794444444", email: first.email } })).body).toMatchObject(kept);
    expect((await post({ lookup: key, customer: first })).body.order).not.toHaveProperty("contact");
  }, 30_000);

  it("corrections past what one mobile may order in an hour: his order, never a refusal", async () => {
    await store(2);
    await lost();
    for (let i = 0; i < 6; i++) expect(await again({ address: `Street ${i}` })).toMatchObject({ status: 200, body: { order: { number: 1001 } } });
    expect((await order()).address).toBe("Street 3");
  }, 30_000);

  it.each([["new customers only", { who: "new" }], ["once per customer", { oneEach: true }]])("delivery shown free that isn't for him is said, with no fee set too (%s)", async (_, rule) => {
    await store();
    await save("seen-coupons", [{ id: "f1", code: "", type: 0, dtype: "ship", value: 0, method: "auto", active: true, limit: 0, used: 0, start: "", end: "", name: "Free delivery", ...rule }]);
    expect(await send({}, { expect: 10, feeOpen: false })).toMatchObject({ status: 200, body: { order: { feeOpen: false } } });
    expect(await send({}, { expect: 10, feeOpen: false })).toMatchObject({ status: 409, body: { result: "changed", total: 10, terms: { notFor: ["f1"] } } });
    expect(await order()).toMatchObject({ total: 10 });
    expect(await send({}, { expect: 10, feeOpen: true })).toMatchObject({ status: 200, body: { order: { feeOpen: true, total: 10 } } });
  }, 30_000);
});
